export interface StorageUploadOptions {
  path: string;
  mimeType: string;
  maxSizeBytes: number;
  originalFileName?: string | undefined;
  isPublic?: boolean | undefined;
  expiresInSeconds?: number | undefined;
}

export interface StorageUploadResult {
  uploadUrl: string;
  storageKey: string;
  publicUrl?: string | undefined;
}

export interface VerifiedMedia {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface StorageProvider {
  createMediaUpload(storageKey: string, mimeType: string): Promise<StorageUploadResult>;
  finalizeMediaUpload(storageKey: string, isPublic: boolean): Promise<VerifiedMedia>;
  /**
   * Normalizes an image stored under any key and publishes the copy to the
   * public media bucket. The source object is left untouched.
   */
  publishImageFromObject(sourceKey: string): Promise<VerifiedMedia>;

  generatePresignedUploadUrl(options: StorageUploadOptions): Promise<StorageUploadResult>;
  generateSignedDownloadUrl(storageKey: string, expiresInSeconds?: number): Promise<string>;
  getPublicUrl(storageKey: string): string;
  checkObjectExists(storageKey: string): Promise<boolean>;
  deleteObject(storageKey: string): Promise<void>;
  /** Writes bytes the server itself produced. Client files use a presigned upload. */
  putObject(storageKey: string, body: Buffer, mimeType: string): Promise<void>;
  /**
   * Server-side copy of one object to a new key, each key routed to its own
   * bucket. Used where two rows must not share one object because their
   * lifecycles differ (DR-0055 §1: an application document versus the
   * certificate scan a shop owns).
   */
  copyObject(sourceKey: string, targetKey: string): Promise<void>;
}

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
