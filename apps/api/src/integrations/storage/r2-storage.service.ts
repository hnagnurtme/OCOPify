import { randomUUID } from 'node:crypto';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig } from '@/config/index.js';

import type {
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
    if (!accountId || !storageConfig.accessKeyId || !storageConfig.secretAccessKey) {
      throw new Error('Cloudflare R2 credentials are not fully configured in environment.');
    }

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: storageConfig.accessKeyId,
        secretAccessKey: storageConfig.secretAccessKey,
      },
    });

    this.logger.log(`Initialized Cloudflare R2 Storage Provider (Bucket: ${this.bucketName})`);
  }

  async generatePresignedUploadUrl(options: StorageUploadOptions): Promise<StorageUploadResult> {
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
      Bucket: this.bucketName,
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
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
    });

    return getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
  }

  getPublicUrl(storageKey: string): string {
    if (!this.publicDomain) {
      throw new Error('R2_PUBLIC_DOMAIN is not configured');
    }

    return `${this.publicDomain.replace(/\/$/, '')}/${storageKey}`;
  }

  async checkObjectExists(storageKey: string): Promise<boolean> {
    try {
      await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.bucketName,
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
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: storageKey,
      }),
    );
  }
}
