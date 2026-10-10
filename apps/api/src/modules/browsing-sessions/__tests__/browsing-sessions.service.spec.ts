import { randomUUID } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppConfig } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { BrowsingSessionsPurgeService } from '@/modules/browsing-sessions/browsing-sessions-purge.service.js';
import type { BrowsingSessionsRepository } from '@/modules/browsing-sessions/browsing-sessions.repository.js';
import { BrowsingSessionsService } from '@/modules/browsing-sessions/browsing-sessions.service.js';

describe('BrowsingSessionsService (Unit)', () => {
  let service: BrowsingSessionsService;
  let purgeService: BrowsingSessionsPurgeService;
  let mockTxManager: Partial<TransactionManager>;
  let mockRepository: Partial<BrowsingSessionsRepository>;
  let mockConfig: Partial<AppConfig>;

  const dummyTx = {} as unknown as Tx;

  beforeEach(() => {
    mockTxManager = {
      run: vi
        .fn()
        .mockImplementation((_context, callback: (tx: Tx) => Promise<unknown>) =>
          callback(dummyTx),
        ),
    };

    mockRepository = {
      findActiveByTokenHash: vi.fn(),
      create: vi.fn(),
      revokeByTokenHash: vi.fn(),
    };

    mockConfig = {
      cookie: {
        domain: undefined,
        secure: false,
        csrfName: 'csrf_token',
        browsingSessionName: 'visitor_session',
      },
    };

    service = new BrowsingSessionsService(
      mockTxManager as TransactionManager,
      mockRepository as BrowsingSessionsRepository,
      mockConfig as AppConfig,
    );

    purgeService = new BrowsingSessionsPurgeService(mockTxManager as TransactionManager);
  });

  describe('resolveOrCreateSession', () => {
    it('creates a new session when no rawToken is provided', async () => {
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + 30 * 86_400_000);

      vi.mocked(mockRepository.create!).mockResolvedValue({
        id: sessionId,
        createdAt: new Date(),
        expiresAt,
      });

      const result = await service.resolveOrCreateSession();

      expect(result.isNewSession).toBe(true);
      expect(result.body.id).toBe(sessionId);
      expect(result.cookieDirective).toBeDefined();
      expect(result.cookieDirective?.name).toBe('visitor_session');
      expect(result.cookieDirective?.value).toHaveLength(64);
      expect(mockRepository.create).toHaveBeenCalledOnce();
    });

    it('creates a new session when provided rawToken is expired or not found', async () => {
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + 30 * 86_400_000);

      vi.mocked(mockRepository.findActiveByTokenHash!).mockResolvedValue(null);
      vi.mocked(mockRepository.create!).mockResolvedValue({
        id: sessionId,
        createdAt: new Date(),
        expiresAt,
      });

      const result = await service.resolveOrCreateSession('a'.repeat(64));

      expect(result.isNewSession).toBe(true);
      expect(result.body.id).toBe(sessionId);
      expect(mockRepository.findActiveByTokenHash).toHaveBeenCalledOnce();
      expect(mockRepository.create).toHaveBeenCalledOnce();
    });

    it('reuses existing active session and returns remaining maxAge without mutating DB', async () => {
      const sessionId = randomUUID();
      const createdAt = new Date(Date.now() - 5 * 86_400_000);
      const currentExpiresAt = new Date(Date.now() + 25 * 86_400_000);

      vi.mocked(mockRepository.findActiveByTokenHash!).mockResolvedValue({
        id: sessionId,
        tokenHash: 'mock-hash',
        createdAt,
        expiresAt: currentExpiresAt,
        revokedAt: null,
        updatedAt: createdAt,
      });

      const rawToken = 'b'.repeat(64);
      const result = await service.resolveOrCreateSession(rawToken);

      expect(result.isNewSession).toBe(false);
      expect(result.body.id).toBe(sessionId);
      expect(result.body.expiresAt).toBe(currentExpiresAt.toISOString());
      expect(result.cookieDirective?.value).toBe(rawToken);
      expect(mockRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('revokeCurrentSession', () => {
    it('revokes session in DB and issues cookie clear directive', async () => {
      vi.mocked(mockRepository.revokeByTokenHash!).mockResolvedValue(randomUUID());

      const result = await service.revokeCurrentSession('c'.repeat(64));

      expect(result.clearCookieName).toBe('visitor_session');
      expect(mockRepository.revokeByTokenHash).toHaveBeenCalledOnce();
    });

    it('returns cookie clear directive even if rawToken is absent (idempotent)', async () => {
      const result = await service.revokeCurrentSession();

      expect(result.clearCookieName).toBe('visitor_session');
      expect(mockRepository.revokeByTokenHash).not.toHaveBeenCalled();
    });
  });

  describe('BrowsingSessionsPurgeService', () => {
    it('executes purge with clamped batch size', async () => {
      const mockTx = {
        execute: vi.fn().mockResolvedValue([{ deleted_interactions: '5', deleted_sessions: '2' }]),
      };
      vi.mocked(mockTxManager.run!).mockImplementation(
        (_context, cb: (tx: Tx) => Promise<unknown>) => cb(mockTx as unknown as Tx),
      );

      const result = await purgeService.purge(500);

      expect(result).toEqual({ deletedInteractions: 5, deletedSessions: 2 });
    });
  });
});
