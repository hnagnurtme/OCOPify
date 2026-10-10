import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Pool } from 'pg';
import sharp from 'sharp';

import { loadEnvFile, validateEnv } from '@/config/index.js';

interface MediaAssetRow {
  id: string;
  storage_key: string;
  original_file_name: string | null;
}

interface WorkerResult {
  id: string;
  success: boolean;
  error?: string;
  sizeBytes?: number;
}

async function run(): Promise<void> {
  loadEnvFile();
  const env = validateEnv(process.env);

  const dbUrl = env.MIGRATION_DATABASE_URL;
  const pool = new Pool({ connectionString: dbUrl });

  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  const bucketName = env.R2_BUCKET_NAME;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    process.stderr.write(
      'Lỗi: Chưa cấu hình đầy đủ biến môi trường Cloudflare R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME).\n',
    );
    process.exit(1);
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  // Đọc tham số dòng lệnh --limit
  let limit: number | null = null;
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--limit=')) {
      const parsed = parseInt(arg.replace('--limit=', ''), 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        limit = parsed;
      }
    }
  }

  process.stdout.write('=======================================================\n');
  process.stdout.write('   TIẾN TRÌNH UPLOAD HÌNH ẢNH LÊN CLOUDFLARE R2        \n');
  process.stdout.write('=======================================================\n');

  try {
    const query = limit
      ? 'SELECT id, storage_key, original_file_name FROM media_assets WHERE storage_key LIKE $1 ORDER BY created_at ASC LIMIT $2'
      : 'SELECT id, storage_key, original_file_name FROM media_assets WHERE storage_key LIKE $1 ORDER BY created_at ASC';

    const params = limit ? ['http%', limit] : ['http%'];
    const { rows } = await pool.query<MediaAssetRow>(query, params);

    const total = rows.length;
    if (total === 0) {
      process.stdout.write('Không tìm thấy hình ảnh nào có storage_key URL ngoài internet.\n');
      process.stdout.write('Tất cả hình ảnh đã ở trên R2 hoặc media_assets trống!\n');
      return;
    }

    process.stdout.write(`Đã tìm thấy ${String(total)} ảnh ngoài CDN cần tải và đẩy lên R2.\n`);
    process.stdout.write(`Bucket mục tiêu: ${bucketName}\n`);
    process.stdout.write(`Độ tương tranh đồng thời: 6 kết nối\n\n`);

    let completed = 0;
    let succeeded = 0;
    let failed = 0;
    let totalBytesUploaded = 0;

    const concurrency = 6;
    let currentIndex = 0;

    const processItem = async (item: MediaAssetRow): Promise<WorkerResult> => {
      try {
        const resp = await fetch(item.storage_key, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)',
          },
          signal: AbortSignal.timeout(20000),
        });

        if (!resp.ok) {
          throw new Error(`HTTP ${String(resp.status)}: ${resp.statusText}`);
        }

        const arrayBuffer = await resp.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const { data, info } = await sharp(buffer)
          .rotate()
          .webp({ quality: 85 })
          .toBuffer({ resolveWithObject: true });

        const r2Key = `media/public/${item.id}.webp`;

        await s3.send(
          new PutObjectCommand({
            Bucket: bucketName,
            Key: r2Key,
            Body: data,
            ContentType: 'image/webp',
          }),
        );

        await pool.query(
          `UPDATE media_assets
           SET storage_key = $1,
               mime_type = 'image/webp',
               size_bytes = $2,
               width = $3,
               height = $4,
               updated_at = NOW()
           WHERE id = $5`,
          [r2Key, data.byteLength, info.width, info.height, item.id],
        );

        return { id: item.id, success: true, sizeBytes: data.byteLength };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        return { id: item.id, success: false, error: errMsg };
      }
    };

    const runWorker = async (): Promise<void> => {
      while (currentIndex < rows.length) {
        const index = currentIndex++;
        const item = rows[index];
        if (!item) break;

        const res = await processItem(item);
        completed++;

        if (res.success) {
          succeeded++;
          totalBytesUploaded += res.sizeBytes ?? 0;
          process.stdout.write(
            `[${String(completed)}/${String(total)}] ✓ ${item.id} -> R2 (${(
              (res.sizeBytes ?? 0) / 1024
            ).toFixed(1)} KB)\n`,
          );
        } else {
          failed++;
          process.stderr.write(
            `[${String(completed)}/${String(total)}] ✗ ${item.id} (Lỗi: ${res.error ?? 'Unknown'})\n`,
          );
        }
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, rows.length) }, () => runWorker());
    await Promise.all(workers);

    process.stdout.write('\n=======================================================\n');
    process.stdout.write('   KẾT QUẢ ĐẨY ẢNH LÊN CLOUDFLARE R2                   \n');
    process.stdout.write('=======================================================\n');
    process.stdout.write(`- Tổng số ảnh xử lý : ${String(total)}\n`);
    process.stdout.write(`- Thành công        : ${String(succeeded)}\n`);
    process.stdout.write(`- Bỏ qua / Lỗi mạng : ${String(failed)}\n`);
    process.stdout.write(
      `- Tổng dung lượng   : ${(totalBytesUploaded / (1024 * 1024)).toFixed(2)} MB\n`,
    );
    process.stdout.write('=======================================================\n');
  } finally {
    await pool.end();
  }
}

run().catch((err: unknown) => {
  const message = err instanceof Error ? (err.stack ?? err.message) : String(err);
  process.stderr.write(`Lỗi thực thi upload R2: ${message}\n`);
  process.exit(1);
});
