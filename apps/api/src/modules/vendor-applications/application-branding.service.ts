import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import type { VendorApplicationDocument } from '@/core/database/schema/vendor-application-documents.js';
import { vendors } from '@/core/database/schema/vendors.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';

import { VendorApplicationsRepository } from './vendor-applications.repository.js';

export interface BrandingSeedOutcome {
  logoAssetId: string | null;
  coverAssetId: string | null;
  /** Hand to `discardCopies` if the caller's transaction rolls back after `seed`. */
  publishedStorageKeys: string[];
}

type BrandingDocumentType = 'STORE_LOGO' | 'STORE_COVER';

/**
 * Carries the identity an applicant filled in (logo, cover) onto the shop that
 * accepting the application creates. Both files arrive as private application
 * documents; the shop's branding must be a `PUBLIC` + `PUBLISHED` media asset
 * owned by the shop, so each is decoded and re-published to the public bucket.
 *
 * Best effort: a missing or undecodable file leaves that field empty and never
 * blocks the acceptance — the shop can upload branding itself afterwards.
 */
@Injectable()
export class ApplicationBrandingService {
  private readonly logger = new Logger(ApplicationBrandingService.name);

  constructor(
    @Inject(VendorApplicationsRepository) private readonly repo: VendorApplicationsRepository,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async seedForAcceptance(
    tx: Tx,
    params: {
      applicationId: string;
      vendorId: string;
      applicantUserId: string;
      /** Backfill: a field the vendor already has is left alone. Both default to `true`. */
      needsLogo?: boolean;
      needsCover?: boolean;
    },
  ): Promise<BrandingSeedOutcome> {
    const documents = await this.repo.findDocumentsByApplicationId(params.applicationId, tx);
    const publishedStorageKeys: string[] = [];

    const logoAssetId =
      params.needsLogo === false
        ? null
        : await this.publish('STORE_LOGO', documents, params, tx, publishedStorageKeys);
    const coverAssetId =
      params.needsCover === false
        ? null
        : await this.publish('STORE_COVER', documents, params, tx, publishedStorageKeys);

    if (logoAssetId !== null || coverAssetId !== null) {
      await tx
        .update(vendors)
        .set({
          ...(logoAssetId === null ? {} : { logoAssetId }),
          ...(coverAssetId === null ? {} : { coverAssetId }),
        })
        .where(eq(vendors.id, params.vendorId));
    }

    return { logoAssetId, coverAssetId, publishedStorageKeys };
  }

  /** Best-effort removal of published copies whose rows never committed. Never throws. */
  async discardCopies(storageKeys: readonly string[]): Promise<void> {
    for (const key of storageKeys) {
      try {
        await this.storage.deleteObject(key);
      } catch (error: unknown) {
        this.logger.warn(
          `Could not delete orphaned branding copy ${key}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  private async publish(
    type: BrandingDocumentType,
    documents: readonly VendorApplicationDocument[],
    params: { vendorId: string; applicantUserId: string },
    tx: Tx,
    publishedStorageKeys: string[],
  ): Promise<string | null> {
    // Oldest first: a replaced file is a new row, and the last one wins.
    const document = [...documents].reverse().find((row) => row.documentType === type);
    if (document === undefined) return null;

    let verified;
    try {
      verified = await this.storage.publishImageFromObject(document.storageKey);
    } catch (error: unknown) {
      this.logger.warn(
        `Skipped ${type} of application document ${document.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
    publishedStorageKeys.push(verified.storageKey);

    const [asset] = await tx
      .insert(mediaAssets)
      .values({
        storageKey: verified.storageKey,
        originalFileName: document.fileName,
        mimeType: verified.mimeType,
        sizeBytes: verified.sizeBytes,
        width: verified.width,
        height: verified.height,
        visibility: 'PUBLIC',
        status: 'PUBLISHED',
        vendorId: params.vendorId,
        createdByUserId: params.applicantUserId,
      })
      .returning({ id: mediaAssets.id });
    return asset?.id ?? null;
  }
}
