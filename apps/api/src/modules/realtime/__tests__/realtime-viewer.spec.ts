import { describe, expect, it } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { viewerFor } from '@/modules/realtime/realtime-viewer.js';

const user = (overrides: Partial<AuthContext>): AuthContext => ({
  id: 'user-1',
  email: 'user-1@example.test',
  jti: 'jti-1',
  role: 'CUSTOMER',
  ...overrides,
});

const member = { activeVendorId: 'vendor-1', activeVendorRole: 'OWNER' } as const;

describe('viewerFor', () => {
  it.each([
    ['khách', user({}), false],
    ['chủ HTX', user({ role: 'VENDOR_ADMIN', ...member }), false],
    ['nhân viên HTX', user({ role: 'VENDOR_STAFF', ...member, activeVendorRole: 'STAFF' }), false],
    ['admin toàn quyền', user({ role: 'PLATFORM_ADMIN' }), true],
    ['bàn tài chính', user({ role: 'PLATFORM_ADMIN', platformDesk: 'FINANCE' }), true],
    ['bàn khiếu nại', user({ role: 'PLATFORM_ADMIN', platformDesk: 'DISPUTE' }), true],
    ['bàn tuân thủ', user({ role: 'PLATFORM_ADMIN', platformDesk: 'COMPLIANCE' }), false],
  ])('%s', (_name, who, seesAll) => {
    expect(viewerFor(who).seesAll).toBe(seesAll);
  });

  it('lấy gian hàng đã kiểm trong DB, bỏ qua vendorId của token', () => {
    expect(viewerFor(user({ vendorId: 'claimed', ...member })).vendorId).toBe('vendor-1');
    expect(viewerFor(user({ vendorId: 'claimed' })).vendorId).toBeUndefined();
  });
});
