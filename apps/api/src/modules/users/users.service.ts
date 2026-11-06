import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { ResourceNotFoundError } from '@/core/errors/app.error.js';
import { AuthService } from '@/modules/auth/index.js';

import type {
  QueryAdminUsersDto,
  UpdateUserDeskDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/index.js';
import {
  LastPlatformAdminError,
  UserDeskTargetError,
  UserRoleTransitionError,
  UserSelfActionError,
} from './errors/user.errors.js';
import { isAllowedRoleTransition } from './user-rules.js';
import { toAdminUserDetail, toAdminUserSummary } from './user.mapper.js';
import { UsersRepository, type UserWriteTarget } from './users.repository.js';
import type { AdminUserDetail, AdminUserSummary, RevealedPhone } from './users.response.js';

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

/**
 * Admin-side user management (DR-0011). Every method runs in an `admin`-mode
 * transaction with a reason that says what it is for, since `users` is
 * cross-vendor by definition and the reason is the only trace in the log.
 *
 * Audit rows carry only the columns an action changed. Never the email or the
 * phone number: an audit table holding those would be a second copy of the PII
 * with no expiry.
 */
@Injectable()
export class UsersService {
  constructor(
    @Inject(UsersRepository) private readonly repo: UsersRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  async list(query: QueryAdminUsersDto): Promise<PaginatedResult<AdminUserSummary>> {
    return this.txManager.runAsAdmin('admin-users:list', async (tx) => {
      const { items, total } = await this.repo.findPage(query, tx);
      return {
        items: items.map(toAdminUserSummary),
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      };
    });
  }

  async getById(id: string): Promise<AdminUserDetail> {
    return this.txManager.runAsAdmin('admin-users:detail', (tx) => this.loadDetail(id, tx));
  }

  async updateStatus(
    id: string,
    actorId: string,
    dto: UpdateUserStatusDto,
  ): Promise<AdminUserDetail> {
    return this.txManager.runAsAdmin('admin-users:update-status', async (tx) => {
      const target = await this.lockWritableTarget(id, tx);
      if (id === actorId && !dto.isActive) throw new UserSelfActionError();

      if (target.isActive !== dto.isActive) {
        if (!dto.isActive) await this.assertNotLastFullAdmin(target, tx);

        await this.repo.setActive(id, dto.isActive, tx);
        // Same transaction (Q-U6): a deactivated user must not keep a live refresh token.
        if (!dto.isActive) await this.repo.revokeSessions(id, tx);
        await this.repo.audit(
          {
            actorId,
            userId: id,
            action: 'USER_STATUS_UPDATED',
            beforeState: { isActive: target.isActive },
            afterState: { isActive: dto.isActive, reason: dto.reason },
          },
          tx,
        );
      }

      return this.loadDetail(id, tx);
    });
  }

  async updateRole(id: string, actorId: string, dto: UpdateUserRoleDto): Promise<AdminUserDetail> {
    return this.txManager.runAsAdmin('admin-users:update-role', async (tx) => {
      const target = await this.lockWritableTarget(id, tx);
      if (id === actorId) throw new UserSelfActionError();
      if (!isAllowedRoleTransition(target.role, dto.role)) {
        throw new UserRoleTransitionError(target.role, dto.role);
      }
      if (target.role === 'PLATFORM_ADMIN') await this.assertNotLastFullAdmin(target, tx);

      // Demotion always clears the desk; promotion takes the one the admin chose (DR-0049).
      const platformDesk = dto.role === 'PLATFORM_ADMIN' ? (dto.platformDesk ?? null) : null;

      await this.repo.setRole(id, dto.role, platformDesk, tx);
      await this.repo.revokeSessions(id, tx);
      await this.repo.audit(
        {
          actorId,
          userId: id,
          action: 'USER_ROLE_UPDATED',
          beforeState: {
            role: target.role,
            vendorId: target.vendorId,
            platformDesk: target.platformDesk,
          },
          afterState: { role: dto.role, vendorId: null, platformDesk, reason: dto.reason },
        },
        tx,
      );

      return this.loadDetail(id, tx);
    });
  }

  /**
   * Moves a platform admin between desks and the full admin (DR-0049). The
   * ability is built from `platform_desk`, so every session is revoked in the
   * same transaction. Same value as now writes nothing, like `updateStatus`.
   */
  async updateDesk(id: string, actorId: string, dto: UpdateUserDeskDto): Promise<AdminUserDetail> {
    return this.txManager.runAsAdmin('admin-users:update-desk', async (tx) => {
      const target = await this.lockWritableTarget(id, tx);
      if (id === actorId) throw new UserSelfActionError();
      if (target.role !== 'PLATFORM_ADMIN') throw new UserDeskTargetError(target.role);

      if (target.platformDesk !== dto.platformDesk) {
        if (dto.platformDesk !== null) await this.assertNotLastFullAdmin(target, tx);

        await this.repo.setDesk(id, dto.platformDesk, tx);
        await this.repo.revokeSessions(id, tx);
        await this.repo.audit(
          {
            actorId,
            userId: id,
            action: 'USER_DESK_UPDATED',
            beforeState: { platformDesk: target.platformDesk },
            afterState: { platformDesk: dto.platformDesk, reason: dto.reason },
          },
          tx,
        );
      }

      return this.loadDetail(id, tx);
    });
  }

  /** One audited call per reveal; the number never goes into the audit row. */
  async revealPhone(id: string, actorId: string): Promise<RevealedPhone> {
    return this.txManager.runAsAdmin('admin-users:reveal-phone', async (tx) => {
      await this.lockWritableTarget(id, tx);
      const phoneNumber = await this.repo.findPhone(id, tx);
      await this.repo.audit(
        { actorId, userId: id, action: 'USER_PHONE_REVEALED', beforeState: null, afterState: null },
        tx,
      );
      return { phoneNumber };
    });
  }

  /**
   * Starts the ordinary forgot-password flow for the user: the mail goes to the
   * account holder, who sets the password. The admin never sees one. The flow
   * itself answers the same whether or not the account is eligible
   * (docs/rules/07-security.md D5), so this does too.
   */
  async triggerPasswordReset(id: string, actorId: string): Promise<void> {
    const email = await this.txManager.runAsAdmin('admin-users:password-reset', async (tx) => {
      await this.lockWritableTarget(id, tx);
      const found = await this.repo.findEmail(id, tx);
      await this.repo.audit(
        {
          actorId,
          userId: id,
          action: 'USER_PASSWORD_RESET_TRIGGERED',
          beforeState: null,
          afterState: null,
        },
        tx,
      );
      return found;
    });

    // After the commit: the mail is a side effect outside the database.
    if (email !== undefined) await this.auth.forgotPassword({ email });
  }

  private async loadDetail(id: string, tx: Tx): Promise<AdminUserDetail> {
    const row = await this.repo.findById(id, tx);
    if (row === undefined) throw new ResourceNotFoundError('User', id);

    return toAdminUserDetail(row, await this.repo.findMemberships(id, tx));
  }

  /** A soft-deleted row answers 404 to every write, like one that never existed. */
  private async lockWritableTarget(id: string, tx: Tx): Promise<UserWriteTarget> {
    const target = await this.repo.lockTarget(id, tx);
    if (target?.deletedAt !== null) {
      throw new ResourceNotFoundError('User', id);
    }
    return target;
  }

  /**
   * Only a full admin (`platform_desk IS NULL`) holds `manage all`; a desk
   * staff member does not, so they do not count as a way back in.
   */
  private async assertNotLastFullAdmin(target: UserWriteTarget, tx: Tx): Promise<void> {
    const isActiveFullAdmin =
      target.role === 'PLATFORM_ADMIN' && target.platformDesk === null && target.isActive;
    if (!isActiveFullAdmin) return;

    if ((await this.repo.countOtherActiveFullAdmins(target.id, tx)) === 0) {
      throw new LastPlatformAdminError();
    }
  }
}
