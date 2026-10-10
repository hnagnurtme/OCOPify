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

  generatePresignedUploadUrl(options: StorageUploadOptions): Promise<StorageUploadResult>;
  generateSignedDownloadUrl(storageKey: string, expiresInSeconds?: number): Promise<string>;
  getPublicUrl(storageKey: string): string;
  checkObjectExists(storageKey: string): Promise<boolean>;
  deleteObject(storageKey: string): Promise<void>;
}

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');
