import { describe, expect, it, vi } from 'vitest';

import type { VendorApplication, VendorApplicationDocument } from '@/core/database/schema/index.js';
import type { StorageProvider } from '@/integrations/storage/index.js';
import { VendorApplicationMapper } from '@/modules/vendor-applications/vendor-application.mapper.js';

const application = {
  id: 'app-1',
  legalRepCccd: '001203000001',
} as unknown as VendorApplication;

const document: VendorApplicationDocument = {
  id: 'doc-1',
  applicationId: 'app-1',
  documentType: 'CCCD_FRONT',
  storageKey: 'vendor-applications/app-1/CCCD_FRONT-1.png',
  fileName: 'cccd.png',
  mimeType: 'image/png',
  fileSizeBytes: 1024,
  uploadedAt: new Date('2026-10-22T00:00:00Z'),
};

function mapperWith(generateSignedDownloadUrl: StorageProvider['generateSignedDownloadUrl']) {
  // Only the one method the mapper calls; the rest of the provider is unused.
  const storage = { generateSignedDownloadUrl } as unknown as StorageProvider;
  return new VendorApplicationMapper(storage);
}

describe('VendorApplicationMapper documents', () => {
  it('returns the read URL as `signedUrl`, the name the contract and both clients read', async () => {
    const mapper = mapperWith(vi.fn().mockResolvedValue('https://bucket.test/signed'));

    const result = await mapper.toResponse(application, [document], [], { maskPii: true });

    expect(result.documents[0]?.signedUrl).toBe('https://bucket.test/signed');
    expect(result.documents[0]).not.toHaveProperty('downloadUrl');
  });

  it("signs the applicant's URL for ten minutes and the reviewer's for an hour", async () => {
    const sign = vi.fn().mockResolvedValue('https://bucket.test/signed');
    const mapper = mapperWith(sign);

    await mapper.toResponse(application, [document], [], { maskPii: true });
    await mapper.toResponse(application, [document], [], { maskPii: false });

    expect(sign).toHaveBeenNthCalledWith(1, document.storageKey, 600);
    expect(sign).toHaveBeenNthCalledWith(2, document.storageKey, 3600);
  });

  it('answers null when signing fails, so one bad object does not fail the read', async () => {
    const mapper = mapperWith(vi.fn().mockRejectedValue(new Error('storage down')));

    const result = await mapper.toResponse(application, [document], [], { maskPii: true });

    expect(result.documents[0]?.signedUrl).toBeNull();
  });
});
