import { describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { MailService } from '@/core/mail/mail.service.js';
import type { ApplicationBrandingService } from '@/modules/vendor-applications/application-branding.service.js';
import type { ApplicationProductSeedingService } from '@/modules/vendor-applications/application-product-seeding.service.js';
import { VendorApplicationIncompleteError } from '@/modules/vendor-applications/errors/index.js';
import { VendorApplicationReviewService } from '@/modules/vendor-applications/vendor-application-review.service.js';
import type { VendorApplicationMapper } from '@/modules/vendor-applications/vendor-application.mapper.js';
import type { VendorApplicationsRepository } from '@/modules/vendor-applications/vendor-applications.repository.js';

const APP_ID = 'app-1';
const ADMIN = 'admin-1';
const VENDOR = { id: 'vendor-1', slug: 'htx-a', displayName: 'HTX A', name: 'HTX A' };

/** A query builder where every call returns itself and awaiting yields `rows`. */
function chain(rows: unknown[]) {
  const builder: Record<string, unknown> = {};
  for (const method of ['from', 'where', 'limit', 'values', 'returning']) {
    builder[method] = () => builder;
  }
  builder['then'] = (resolve: (value: unknown[]) => unknown) => resolve(rows);
  return builder;
}

function fakeTx() {
  return {
    select: () => chain([]),
    insert: () => chain([VENDOR]),
  };
}

function build(
  seeding: Partial<Record<'seedForAcceptance' | 'discardCopies', ReturnType<typeof vi.fn>>>,
  overrides: { findApplicantContact?: ReturnType<typeof vi.fn> } = {},
) {
  const application = {
    id: APP_ID,
    status: 'SUBMITTED',
    applicantUserId: 'user-1',
    taxId: '0312345678',
    legalName: 'HTX A',
    brandName: null,
    entityType: 'COOPERATIVE',
    bankCode: null,
    bankAccountNumber: null,
    bankAccountHolder: null,
  };
  const repo = {
    findByIdForUpdate: vi.fn().mockResolvedValue(application),
    update: vi.fn().mockResolvedValue({ ...application, status: 'ACCEPTED' }),
    insertEvent: vi.fn().mockResolvedValue(undefined),
    findApplicantContact: overrides.findApplicantContact ?? vi.fn().mockResolvedValue(undefined),
  };
  const txManager = {
    runAsAdmin: (_reason: string, work: (tx: unknown) => Promise<unknown>) => work(fakeTx()),
  };
  const productSeeding = {
    seedForAcceptance: seeding.seedForAcceptance ?? vi.fn(),
    discardCopies: seeding.discardCopies ?? vi.fn().mockResolvedValue(undefined),
    resolveProvinceId: vi.fn().mockResolvedValue(null),
  };
  const branding = {
    seedForAcceptance: vi
      .fn()
      .mockResolvedValue({ logoAssetId: null, coverAssetId: null, publishedStorageKeys: [] }),
    discardCopies: vi.fn().mockResolvedValue(undefined),
  };
  const service = new VendorApplicationReviewService(
    txManager as unknown as TransactionManager,
    repo as unknown as VendorApplicationsRepository,
    { toResponse: vi.fn().mockResolvedValue({ id: APP_ID }) } as unknown as VendorApplicationMapper,
    { sendNotificationMail: vi.fn() } as unknown as MailService,
    { appName: 'OCOPify' } as unknown as AppConfig,
    productSeeding as unknown as ApplicationProductSeedingService,
    branding as unknown as ApplicationBrandingService,
  );
  return { service, repo, productSeeding, application };
}

describe('acceptApplication seeds products (DR-0055 §1)', () => {
  it('seeds in the same transaction, for the new vendor and the approving admin', async () => {
    const seedForAcceptance = vi
      .fn()
      .mockResolvedValue({ seededCount: 2, skipped: [], copiedStorageKeys: ['k1', 'k2'] });
    const { service, productSeeding, application } = build({ seedForAcceptance });

    const result = await service.acceptApplication(APP_ID, ADMIN);

    expect(result.vendor).toEqual(VENDOR);
    expect(seedForAcceptance).toHaveBeenCalledWith(expect.anything(), {
      application,
      vendorId: VENDOR.id,
      adminUserId: ADMIN,
    });
    expect(productSeeding.discardCopies).not.toHaveBeenCalled();
  });

  it('refuses to accept when a row is incomplete, and leaves no copy behind', async () => {
    const seedForAcceptance = vi
      .fn()
      .mockRejectedValue(
        new VendorApplicationIncompleteError(['Sản phẩm "A": thiếu số quyết định']),
      );
    const { service, productSeeding } = build({ seedForAcceptance });

    await expect(service.acceptApplication(APP_ID, ADMIN)).rejects.toBeInstanceOf(
      VendorApplicationIncompleteError,
    );
    // Nothing was copied (the seeder failed before returning), so nothing to delete.
    expect(productSeeding.discardCopies).toHaveBeenCalledWith([]);
  });

  it('deletes the copied objects when the transaction fails after seeding', async () => {
    const seedForAcceptance = vi
      .fn()
      .mockResolvedValue({ seededCount: 1, skipped: [], copiedStorageKeys: ['k1'] });
    const findApplicantContact = vi.fn().mockRejectedValue(new Error('db down'));
    const { service, productSeeding } = build({ seedForAcceptance }, { findApplicantContact });

    await expect(service.acceptApplication(APP_ID, ADMIN)).rejects.toThrow('db down');

    expect(productSeeding.discardCopies).toHaveBeenCalledWith(['k1']);
  });
});
