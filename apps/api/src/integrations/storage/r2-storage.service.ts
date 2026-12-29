import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger } from '@nestjs/common';
import sharp from 'sharp';

import { AppConfig } from '@/config/index.js';

import type {
  VerifiedMedia,
  StorageProvider,
  StorageUploadOptions,
  StorageUploadResult,
} from './storage.interface.js';

function isAwsNotFoundError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  if ('name' in error && error.name === 'NotFound') {
    return true;
  }
  if (
    '$metadata' in error &&
    typeof error.$metadata === 'object' &&
    error.$metadata !== null &&
    'httpStatusCode' in error.$metadata
  ) {
    return error.$metadata.httpStatusCode === 404;
  }
  return false;
}

/** Keys under this prefix are vendor application documents (DR-0023). */
export const PRIVATE_DOCUMENT_PREFIX = 'vendor-applications/';

/**
 * Scans of food-safety and OCOP certificates a cooperative uploads. Same
 * reasoning as `vendor-applications/`: these are an organisation's legal
 * papers, so they live in the private bucket and are only ever read through a
 * signed URL (DR-0023, DR-0025 Q27).
 */
export const VENDOR_CERTIFICATION_PREFIX = 'vendor-certifications/';

@Injectable()
export class R2StorageService implements StorageProvider {
  private readonly logger = new Logger(R2StorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicDomain?: string | undefined;

  constructor(@Inject(AppConfig) private readonly config: AppConfig) {
    const storageConfig = this.config.storage;
    this.bucketName = storageConfig.bucketName;
    this.publicDomain = storageConfig.publicDomain;

    const accountId = storageConfig.accountId;
    /*
     * An explicit endpoint stands in for the account id: MinIO has no account,
     * so requiring one would make the local stack unusable.
     */
    const override = storageConfig.endpoint;
    const isConfigured = Boolean(
      (accountId ?? override) && storageConfig.accessKeyId && storageConfig.secretAccessKey,
    );

    if (!isConfigured) {
      this.logger.warn(
        'Cloudflare R2 credentials are not fully configured in environment. Storage operations will fail until configured.',
      );
    }

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: override ?? `https://${accountId ?? 'placeholder'}.r2.cloudflarestorage.com`,
      /*
       * From v3.729 the SDK computes a CRC32 for every upload by default. A
       * presigned PUT has no body at signing time, so it hashes an empty one
       * and hangs `x-amz-checksum-crc32=AAAAAA==` off the URL. R2 ignores it —
       * it is a query parameter, not one of the signed headers — so uploads
       * work either way, but the parameter describes a body nobody sent and
       * has already cost one debugging session. Emit a checksum only where an
       * API requires one.
       */
      requestChecksumCalculation: 'WHEN_REQUIRED',
      /*
       * MinIO serves `host/bucket/key`; R2 serves `bucket.host/key`. Without
       * this, a signed URL against MinIO resolves a bucket subdomain that has
       * no DNS entry and the upload fails with NoSuchBucket.
       */
      forcePathStyle: override !== undefined,
      credentials: {
        accessKeyId: storageConfig.accessKeyId ?? 'placeholder',
        secretAccessKey: storageConfig.secretAccessKey ?? 'placeholder',
      },
    });

    this.logger.log(
      override === undefined
        ? `Initialized Cloudflare R2 Storage Provider (Bucket: ${this.bucketName})`
        : `Initialized S3-compatible Storage Provider at ${override} (Bucket: ${this.bucketName})`,
    );
  }

  private ensureConfigured(): void {
    const storageConfig = this.config.storage;
    // Same substitution as the constructor: an endpoint stands in for the account.
    if (
      (!storageConfig.accountId && !storageConfig.endpoint) ||
      !storageConfig.accessKeyId ||
      !storageConfig.secretAccessKey
    ) {
      throw new Error(
        'Storage credentials are not fully configured: set R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and either R2_ACCOUNT_ID or R2_ENDPOINT.',
      );
    }
  }

  /**
   * Which bucket holds a key. Vendor application documents — ID cards, business
   * licences, OCOP decisions — go to the private bucket by their prefix, in all
   * four operations, so no caller has to remember to ask for it (DR-0023).
   */
  private bucketFor(storageKey: string): string {
    if (storageKey.startsWith('media/private/')) return this.mediaBuckets().privateBucket;
    /*
     * `finalizeMediaUpload` writes a normalized public image into the public
     * media bucket, so deleting one (a rejected product photo, DR-0055 §2) has
     * to look there and not in the shared `bucketName`.
     */
    if (storageKey.startsWith('media/public/')) return this.mediaBuckets().publicBucket;
    if (storageKey.startsWith(PRIVATE_DOCUMENT_PREFIX)) return this.privateDocumentBucket();
    if (storageKey.startsWith(VENDOR_CERTIFICATION_PREFIX)) return this.privateDocumentBucket();
    return this.bucketName;
  }

  /*
   * Fails rather than falling back: falling back to the shared bucket, which
   * serves objects without a signature, is the leak this exists to stop.
   */
  private privateDocumentBucket(): string {
    const { mediaPrivateBucketName } = this.config.storage;
    if (!mediaPrivateBucketName || mediaPrivateBucketName === this.bucketName) {
      throw new Error(
        'R2_MEDIA_PRIVATE_BUCKET_NAME must name a private bucket distinct from R2_BUCKET_NAME before vendor documents can be stored.',
      );
    }
    return mediaPrivateBucketName;
  }

  private mediaBuckets(): { privateBucket: string; publicBucket: string } {
    this.ensureConfigured();
    const { mediaPrivateBucketName, mediaPublicBucketName, publicDomain } = this.config.storage;
    if (
      !mediaPrivateBucketName ||
      !mediaPublicBucketName ||
      !publicDomain ||
      mediaPrivateBucketName === mediaPublicBucketName
    ) {
      throw new Error(
        'Configure distinct private/public media buckets and R2_PUBLIC_DOMAIN first.',
      );
    }
    return { privateBucket: mediaPrivateBucketName, publicBucket: mediaPublicBucketName };
  }

  async createMediaUpload(storageKey: string, mimeType: string): Promise<StorageUploadResult> {
    const { privateBucket } = this.mediaBuckets();
    const uploadUrl = await getSignedUrl(
      this.s3Client,
      new PutObjectCommand({
        Bucket: privateBucket,
        Key: storageKey,
        ContentType: mimeType,
      }),
      { expiresIn: 900 },
    );
    return { storageKey, uploadUrl };
  }

  async finalizeMediaUpload(storageKey: string, isPublic: boolean): Promise<VerifiedMedia> {
    const { privateBucket } = this.mediaBuckets();
    if (!storageKey.startsWith('media/staging/')) {
      throw new Error('Only staged media uploads can be finalized.');
    }
    return this.normalizeImage(privateBucket, storageKey, isPublic);
  }

  /**
   * Decodes an image that already sits in storage under any key and writes a
   * normalized copy to the public media bucket. For an application's logo and
   * cover, which were uploaded as private documents and become the shop's
   * public branding when the application is accepted.
   */
  async publishImageFromObject(sourceKey: string): Promise<VerifiedMedia> {
    this.mediaBuckets();
    return this.normalizeImage(this.bucketFor(sourceKey), sourceKey, true);
  }

  private async normalizeImage(
    sourceBucket: string,
    sourceKey: string,
    isPublic: boolean,
  ): Promise<VerifiedMedia> {
    const { privateBucket, publicBucket } = this.mediaBuckets();
    const response = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: sourceBucket,
        Key: sourceKey,
      }),
    );
    const maxBytes = 10 * 1024 * 1024;
    if (!(response.Body instanceof Readable) || (response.ContentLength ?? 0) > maxBytes) {
      throw new Error('Missing or oversized uploaded image.');
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const rawChunk of response.Body) {
      const chunk: unknown = rawChunk;
      if (!(chunk instanceof Uint8Array)) throw new Error('Invalid image stream.');
      size += chunk.byteLength;
      if (size > maxBytes) throw new Error('Uploaded image exceeds 10 MiB.');
      chunks.push(chunk);
    }
    const input = Buffer.concat(chunks);
    const decoder = sharp(input, { limitInputPixels: 40_000_000, failOn: 'warning' });
    const metadata = await decoder.metadata();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages ?? 1) !== 1) {
      throw new Error('Only static JPEG, PNG and WebP images are supported.');
    }
    // Decode all pixels and re-encode without EXIF. Never publish client-controlled bytes.
    const { data, info } = await decoder
      .rotate()
      .webp({ quality: 90 })
      .toBuffer({ resolveWithObject: true });
    if (data.byteLength > maxBytes) throw new Error('Normalized image exceeds 10 MiB.');
    const key = `media/${isPublic ? 'public' : 'private'}/${randomUUID()}.webp`;
    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: isPublic ? publicBucket : privateBucket,
        Key: key,
        Body: data,
        ContentType: 'image/webp',
      }),
    );
    return {
      storageKey: key,
      mimeType: 'image/webp',
      sizeBytes: data.byteLength,
      width: info.width,
      height: info.height,
    };
  }

  async generatePresignedUploadUrl(options: StorageUploadOptions): Promise<StorageUploadResult> {
    this.ensureConfigured();
    let storageKey = options.path.replace(/^\/+|\/+$/g, '');
    // Nếu path là thư mục prefix và có originalFileName, tự sinh unique filename kèm extension
    if (options.originalFileName && !/\.[a-zA-Z0-9]+$/.exec(storageKey)) {
      const fileExt = options.originalFileName.includes('.')
        ? (options.originalFileName.split('.').pop() ?? '')
        : '';
      const ext = fileExt ? `.${fileExt}` : '';
      storageKey = `${storageKey}/${randomUUID()}${ext}`;
    }
    if (
      !storageKey ||
      storageKey.split('/').some((segment) => segment === '.' || segment === '..')
    ) {
      throw new Error('Storage key must be a normalized object key.');
    }

    const command = new PutObjectCommand({
      Bucket: this.bucketFor(storageKey),
      Key: storageKey,
      ContentType: options.mimeType,
      Metadata: {
        'uploaded-at': new Date().toISOString(),
      },
    });

    const expiresIn = options.expiresInSeconds ?? 600; // 10 phút
    const uploadUrl = await getSignedUrl(this.s3Client, command, { expiresIn });

    let publicUrl: string | undefined;
    if (options.isPublic && this.publicDomain) {
      publicUrl = `${this.publicDomain.replace(/\/$/, '')}/${storageKey}`;
    }

    return {
      storageKey,
      uploadUrl,
      publicUrl,
    };
  }

  async generateSignedDownloadUrl(storageKey: string, expiresInSeconds = 900): Promise<string> {
    this.ensureConfigured();
    const command = new GetObjectCommand({
      Bucket: this.bucketFor(storageKey),
      Key: storageKey,
    });

    return getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
  }

  getPublicUrl(storageKey: string): string {
    if (storageKey.startsWith('http://') || storageKey.startsWith('https://')) {
      return storageKey;
    }

    if (!this.publicDomain) {
      throw new Error('R2_PUBLIC_DOMAIN is not configured');
    }

    return `${this.publicDomain.replace(/\/$/, '')}/${storageKey}`;
  }

  async checkObjectExists(storageKey: string): Promise<boolean> {
    this.ensureConfigured();
    try {
      await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.bucketFor(storageKey),
          Key: storageKey,
        }),
      );
      return true;
    } catch (error: unknown) {
      if (isAwsNotFoundError(error)) {
        return false;
      }
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;
      this.logger.error(`Error checking object existence: ${message}`, stack);
      return false;
    }
  }

  async deleteObject(storageKey: string): Promise<void> {
    this.ensureConfigured();
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketFor(storageKey),
        Key: storageKey,
      }),
    );
  }

  async putObject(storageKey: string, body: Buffer, mimeType: string): Promise<void> {
    this.ensureConfigured();
    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.bucketFor(storageKey),
        Key: storageKey,
        Body: body,
        ContentType: mimeType,
      }),
    );
  }

  async copyObject(sourceKey: string, targetKey: string): Promise<void> {
    this.ensureConfigured();
    const isNormalized = (key: string): boolean =>
      key !== '' &&
      key.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
    if (!isNormalized(sourceKey) || !isNormalized(targetKey)) {
      throw new Error('Storage keys must be normalized object keys.');
    }
    // `CopySource` is `bucket/key`, URL-encoded per path segment.
    const encodedKey = sourceKey.split('/').map(encodeURIComponent).join('/');
    await this.s3Client.send(
      new CopyObjectCommand({
        Bucket: this.bucketFor(targetKey),
        Key: targetKey,
        CopySource: `${this.bucketFor(sourceKey)}/${encodedKey}`,
      }),
    );
  }
}
