import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { StorageProvider } from '@/integrations/storage/index.js';
import { ApplicationBrandingService } from '@/modules/vendor-applications/application-branding.service.js';
import type { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

const PARAMS = { applicationId: 'app-1', vendorId: 'vendor-1', applicantUserId: 'user-1' };

function doc(id: string, documentType: string, storageKey: string) {
  return { id, documentType, storageKey, fileName: `${id}.png` };
}

function build(documents: ReturnType<typeof doc>[], publish = vi.fn()) {
  const inserted: unknown[] = [];
  const updated: unknown[] = [];
  let counter = 0;
  const tx = {
    insert: () => ({
      values: (value: unknown) => {
        inserted.push(value);
        counter += 1;
        return { returning: () => Promise.resolve([{ id: `asset-${String(counter)}` }]) };
      },
    }),
    update: () => ({
      set: (value: unknown) => {
        updated.push(value);
        return { where: () => Promise.resolve() };
      },
    }),
  } as unknown as Tx;
  const repo = { findDocumentsByApplicationId: vi.fn().mockResolvedValue(documents) };
  const storage = { publishImageFromObject: publish, deleteObject: vi.fn() };
  const service = new ApplicationBrandingService(
    repo as unknown as VendorApplicationsRepository,
    storage as unknown as StorageProvider,
  );
  return { service, tx, inserted, updated, storage };
}

const verified = (key: string) => ({
  storageKey: key,
  mimeType: 'image/webp',
  sizeBytes: 10,
  width: 100,
  height: 100,
});

describe('ApplicationBrandingService', () => {
  it('publishes the latest logo and cover and links them to the vendor', async () => {
    const publish = vi.fn((key: string) => Promise.resolve(verified(`media/public/${key}`)));
    const { service, tx, inserted, updated } = build(
      [
        doc('old-logo', 'STORE_LOGO', 'vendor-applications/old'),
        doc('logo', 'STORE_LOGO', 'vendor-applications/logo'),
        doc('cover', 'STORE_COVER', 'vendor-applications/cover'),
      ],
      publish,
    );

    const outcome = await service.seedForAcceptance(tx, PARAMS);

    expect(publish).toHaveBeenCalledWith('vendor-applications/logo');
    expect(publish).not.toHaveBeenCalledWith('vendor-applications/old');
    expect(inserted).toHaveLength(2);
    expect(inserted[0]).toMatchObject({
      visibility: 'PUBLIC',
      status: 'PUBLISHED',
      vendorId: 'vendor-1',
    });
    expect(updated).toEqual([{ logoAssetId: 'asset-1', coverAssetId: 'asset-2' }]);
    expect(outcome.publishedStorageKeys).toHaveLength(2);
  });

  it('leaves the field empty instead of blocking when an image cannot be published', async () => {
    const publish = vi.fn().mockRejectedValue(new Error('not an image'));
    const { service, tx, updated } = build(
      [doc('logo', 'STORE_LOGO', 'vendor-applications/x')],
      publish,
    );

    const outcome = await service.seedForAcceptance(tx, PARAMS);

    expect(outcome).toEqual({ logoAssetId: null, coverAssetId: null, publishedStorageKeys: [] });
    expect(updated).toHaveLength(0);
  });

  it('writes nothing when the application has no branding documents', async () => {
    const { service, tx, inserted, updated } = build([]);
    await service.seedForAcceptance(tx, PARAMS);
    expect(inserted).toHaveLength(0);
    expect(updated).toHaveLength(0);
  });
});
