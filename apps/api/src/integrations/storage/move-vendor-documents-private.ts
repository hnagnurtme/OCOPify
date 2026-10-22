import {
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';

import { loadEnvFile, validateEnv } from '@/config/index.js';

import { PRIVATE_DOCUMENT_PREFIX } from './r2-storage.service.js';

/**
 * Moves vendor application documents out of the shared bucket (DR-0023).
 *
 * Before DR-0023 they were written to `R2_BUCKET_NAME`, which serves objects
 * without a signature: an ID card was one known key away from anyone. The API
 * now reads them from `R2_MEDIA_PRIVATE_BUCKET_NAME`, so until this runs, the
 * documents written before it are unreadable to the app as well.
 *
 * Lists by default. `--apply` copies each object, checks the copy is there, and
 * only then deletes the original. Safe to run again: an object already in the
 * private bucket is not copied twice, only removed from the shared one.
 *
 *   pnpm --filter @repo/api storage:move-vendor-docs            # list
 *   pnpm --filter @repo/api storage:move-vendor-docs --apply    # move
 */
async function run(): Promise<void> {
  loadEnvFile();
  const env = validateEnv(process.env);
  const isApply = process.argv.includes('--apply');

  const source = env.R2_BUCKET_NAME;
  const target = env.R2_MEDIA_PRIVATE_BUCKET_NAME;
  if (!source || !target || source === target) {
    process.stderr.write(
      'R2_BUCKET_NAME and R2_MEDIA_PRIVATE_BUCKET_NAME must both be set, and differ.\n',
    );
    process.exit(1);
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint: env.R2_ENDPOINT ?? `https://${env.R2_ACCOUNT_ID ?? ''}.r2.cloudflarestorage.com`,
    // MinIO serves `host/bucket/key`; R2 serves `bucket.host/key`.
    forcePathStyle: env.R2_ENDPOINT !== undefined,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID ?? '',
      secretAccessKey: env.R2_SECRET_ACCESS_KEY ?? '',
    },
  });

  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({
        Bucket: source,
        Prefix: PRIVATE_DOCUMENT_PREFIX,
        ContinuationToken: token,
      }),
    );
    for (const object of page.Contents ?? []) {
      if (object.Key !== undefined) keys.push(object.Key);
    }
    token = page.IsTruncated === true ? page.NextContinuationToken : undefined;
  } while (token !== undefined);

  process.stdout.write(
    `${String(keys.length)} object(s) under ${PRIVATE_DOCUMENT_PREFIX} in ${source}.\n`,
  );
  if (!isApply) {
    for (const key of keys) process.stdout.write(`  ${key}\n`);
    process.stdout.write('Nothing moved. Run again with --apply to move them.\n');
    return;
  }

  const exists = async (key: string): Promise<boolean> => {
    try {
      await s3.send(new HeadObjectCommand({ Bucket: target, Key: key }));
      return true;
    } catch {
      return false;
    }
  };

  let moved = 0;
  let failed = 0;
  for (const key of keys) {
    try {
      if (!(await exists(key))) {
        await s3.send(
          new CopyObjectCommand({
            Bucket: target,
            Key: key,
            CopySource: `${source}/${key.split('/').map(encodeURIComponent).join('/')}`,
          }),
        );
      }
      // The original goes only once the copy is confirmed.
      if (!(await exists(key))) throw new Error('copy not found after CopyObject');
      await s3.send(new DeleteObjectCommand({ Bucket: source, Key: key }));
      moved += 1;
    } catch (error) {
      failed += 1;
      process.stderr.write(
        `  failed ${key}: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
  }

  process.stdout.write(`Moved ${String(moved)}, failed ${String(failed)}.\n`);
  if (failed > 0) process.exit(1);
}

void run();
