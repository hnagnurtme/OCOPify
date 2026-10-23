import { describe, expect, it, vi } from 'vitest';

import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { StorageProvider } from '@/integrations/storage/index.js';
import { InvalidVendorDocumentError } from '@/modules/vendor-applications/errors/index.js';
import type { VendorApplicationMapper } from '@/modules/vendor-applications/vendor-application.mapper.js';
import type { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';
import { VendorApplicationsService } from '@/modules/vendor-applications/vendor-applications.service.js';

const USER = 'user-1';
const APP = 'app-1';

const certificate = {
  productName: 'Cà phê Robusta',
  starRating: 4,
  issuedDate: '2026-01-01',
  expiresAt: '2029-01-01',
};

function serviceWith(document: { applicationId: string; documentType: string } | undefined) {
  const repo = {
    findById: vi.fn().mockResolvedValue({ id: APP, applicantUserId: USER, status: 'DRAFT' }),
    findDocumentById: vi.fn().mockResolvedValue(document),
    insertProduct: vi.fn().mockResolvedValue({ id: 'product-1' }),
  };
  const txManager = {
    runAsCustomer: (_user: string, work: (tx: unknown) => Promise<unknown>) => work({}),
  };

  const service = new VendorApplicationsService(
    txManager as unknown as TransactionManager,
    repo as unknown as VendorApplicationsRepository,
    {} as unknown as VendorApplicationMapper,
    {} as unknown as StorageProvider,
  );
  return { service, repo };
}

describe('addProduct documentFileId (DR-0023)', () => {
  it('links an OCOP decision of the same hồ sơ', async () => {
    const { service, repo } = serviceWith({ applicationId: APP, documentType: 'OCOP_CERTIFICATE' });

    await service.addProduct(APP, USER, { ...certificate, documentFileId: 'doc-1' });

    expect(repo.insertProduct).toHaveBeenCalledWith(
      expect.objectContaining({ documentFileId: 'doc-1' }),
      expect.anything(),
    );
  });

  it("refuses another hồ sơ's document, so an id cannot reach someone else's CCCD", async () => {
    const { service, repo } = serviceWith({
      applicationId: 'app-2',
      documentType: 'OCOP_CERTIFICATE',
    });

    await expect(
      service.addProduct(APP, USER, { ...certificate, documentFileId: 'doc-9' }),
    ).rejects.toBeInstanceOf(InvalidVendorDocumentError);
    expect(repo.insertProduct).not.toHaveBeenCalled();
  });

  it('refuses a document of the right hồ sơ but the wrong type', async () => {
    const { service } = serviceWith({ applicationId: APP, documentType: 'CCCD_FRONT' });

    await expect(
      service.addProduct(APP, USER, { ...certificate, documentFileId: 'doc-2' }),
    ).rejects.toBeInstanceOf(InvalidVendorDocumentError);
  });

  it('still saves a certificate with no decision attached', async () => {
    const { service, repo } = serviceWith(undefined);

    await service.addProduct(APP, USER, certificate);

    expect(repo.findDocumentById).not.toHaveBeenCalled();
    expect(repo.insertProduct).toHaveBeenCalled();
  });
});
