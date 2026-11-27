import { Inject, Injectable } from '@nestjs/common';

import type { ClientInfo } from '@/common/index.js';
import type { User } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  InvalidCredentialsError,
  OAuthAccountDisabledError,
  OAuthAdminAutoLinkDeniedError,
  OAuthEmailNotVerifiedError,
  PasswordAlreadySetError,
  ResourceConflictError,
  ResourceNotFoundError,
} from '@/core/errors/index.js';
import type { GoogleIdentityProfile } from '@/integrations/google-oauth/index.js';

import { AuthRepository } from './auth.repository.js';
import type { GoogleResolutionResult, PublicUser } from './auth.types.js';
import { CredentialsService } from './credentials.service.js';
import type { LoginDto, RegisterDto } from './dto/index.js';

const PG_UNIQUE_VIOLATION = '23505';

export interface OAuthOnlyAttemptInfo {
  email: string;
  fullName: string;
}

/**
 * User lookups for the auth flow.
 *
 * Every query runs in 'admin' mode with an explicit reason, because at login
 * time there is no session to derive a vendor from — the lookup is
 * cross-vendor by definition. The reason string is what keeps that visible in
 * the logs instead of convenient and silent.
 */
@Injectable()
export class UserDirectory {
  constructor(
    @Inject(TransactionManager) private readonly transactions: TransactionManager,
    @Inject(AuthRepository) private readonly repository: AuthRepository,
    @Inject(CredentialsService) private readonly credentials: CredentialsService,
  ) {}

  async authenticate(
    dto: LoginDto,
    onOAuthOnlyAttempt?: (info: OAuthOnlyAttemptInfo) => void,
  ): Promise<PublicUser> {
    await this.credentials.assertAttemptsRemaining(dto.email);

    const user = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:login' },
      async (tx) => this.repository.findActiveUserByEmail(tx, dto.email),
    );

    const verified = await this.credentials.matches(user?.passwordHash ?? undefined, dto.password);
    if (!verified || user === undefined) {
      if (user?.passwordHash === null) {
        onOAuthOnlyAttempt?.({ email: user.email, fullName: user.fullName });
      }
      throw new InvalidCredentialsError();
    }

    await this.credentials.clearAttempts(dto.email);
    return toPublicUser(user);
  }

  async findActive(userId: string): Promise<PublicUser | undefined> {
    const user = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:profile' },
      async (tx) => this.repository.findActiveUserById(tx, userId),
    );

    return user === undefined ? undefined : toPublicUser(user);
  }

  async findByEmail(email: string): Promise<User | undefined> {
    return this.transactions.run(
      { accessMode: 'admin', reason: 'auth:find-by-email' },
      async (tx) => this.repository.findUserByEmail(tx, email),
    );
  }

  /**
   * Account register flow
   * 1. Check email exist:
   * - If email exists and is verified => throw Conflict error
   * - If email exists but is not verified => update existing account
   * - If email does not exist => create new account
   */
  async registerUser(dto: RegisterDto): Promise<PublicUser> {
    const passwordHash = await this.credentials.hash(dto.password);

    const user = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:register-user' },
      async (tx) => {
        const existing = await this.repository.findUserByEmail(tx, dto.email);

        if (existing !== undefined) {
          if (existing.isEmailVerified) {
            throw new ResourceConflictError('**This email address is already registered.');
          }

          return this.repository.updateUnverifiedUser(tx, existing.id, {
            fullName: dto.fullName,
            phoneNumber: dto.phoneNumber,
            passwordHash,
          });
        }

        return this.repository.createUser(tx, {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
          phoneNumber: dto.phoneNumber,
          role: 'CUSTOMER',
          isActive: false,
          isEmailVerified: false,
        });
      },
    );

    return toPublicUser(user);
  }

  /** Activate account by email. */
  async activateEmail(email: string): Promise<PublicUser> {
    const user = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:activate-email' },
      async (tx) => {
        const existing = await this.repository.findUserByEmail(tx, email);
        if (!existing) {
          throw new ResourceNotFoundError('Account', email);
        }
        if (existing.isEmailVerified) {
          throw new ResourceConflictError('Account is already verified.');
        }

        return this.repository.verifyUserEmail(tx, email);
      },
    );

    return toPublicUser(user);
  }

  /** Reset password for an account (called after OTP is verified). */
  async resetPassword(email: string, newPassword: string): Promise<string> {
    const user = await this.findByEmail(email);
    if (!user) {
      throw new ResourceNotFoundError('Account', email);
    }

    const passwordHash = await this.credentials.hash(newPassword);

    await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:reset-password' },
      async (tx) => this.repository.updateUserPassword(tx, user.id, passwordHash),
    );

    return user.id;
  }

  /** Change password for currently authenticated user who already has one. */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:change-password-check' },
      async (tx) => this.repository.findActiveUserById(tx, userId),
    );

    if (!user) throw new ResourceNotFoundError('Account');

    const isMatched = await this.credentials.matches(
      user.passwordHash ?? undefined,
      currentPassword,
    );
    if (!isMatched) {
      throw new InvalidCredentialsError();
    }

    const newPasswordHash = await this.credentials.hash(newPassword);

    await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:change-password-save' },
      async (tx) => this.repository.updateUserPassword(tx, userId, newPasswordHash),
    );
  }

  /**
   * Ensures an active OAuth-only user does not yet have a password configured,
   * returning their email and name for the OTP verification step.
   */
  async findPasswordlessActive(userId: string): Promise<PublicUser> {
    const user = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:set-password-check' },
      async (tx) => this.repository.findActiveUserById(tx, userId),
    );

    if (user === undefined) throw new ResourceNotFoundError('Account');
    if (user.passwordHash !== null) throw new PasswordAlreadySetError();

    return toPublicUser(user);
  }

  /**
   * Sets the first password on an OAuth-only account after OTP verification.
   */
  async setInitialPassword(
    userId: string,
    newPassword: string,
    client: ClientInfo,
  ): Promise<PublicUser> {
    const passwordHash = await this.credentials.hash(newPassword);

    const updated = await this.transactions.run(
      { accessMode: 'admin', reason: 'auth:set-initial-password' },
      async (tx) => {
        const user = await this.repository.findActiveUserById(tx, userId);
        if (user === undefined) throw new ResourceNotFoundError('Account');
        if (user.passwordHash !== null) throw new PasswordAlreadySetError();

        await this.repository.updateUserPassword(tx, user.id, passwordHash);
        await this.repository.insertAuditLog(tx, {
          actorId: user.id,
          vendorId: user.vendorId,
          action: 'AUTH_INITIAL_PASSWORD_SET',
          resourceType: 'user',
          resourceId: user.id,
          ipAddress: client.ipAddress ?? null,
          beforeState: { hasPassword: false },
          afterState: { hasPassword: true },
        });

        return { ...user, passwordHash };
      },
    );

    return toPublicUser(updated);
  }

  /**
   * Hybrid Google OAuth2 identity resolution (all 8 security matrix branches).
   * Retries once if a concurrent sign-in hits a unique constraint (`23505`).
   */
  async resolveGoogleIdentity(
    profile: GoogleIdentityProfile,
    client: ClientInfo,
  ): Promise<GoogleResolutionResult> {
    if (!profile.emailVerified) {
      throw new OAuthEmailNotVerifiedError();
    }

    try {
      return await this.runGoogleIdentityTransaction(profile, client);
    } catch (error: unknown) {
      if (isUniqueViolation(error)) {
        return this.runGoogleIdentityTransaction(profile, client);
      }
      throw error;
    }
  }

  private async runGoogleIdentityTransaction(
    profile: GoogleIdentityProfile,
    client: ClientInfo,
  ): Promise<GoogleResolutionResult> {
    return this.transactions.run(
      { accessMode: 'admin', reason: 'auth:oauth-google' },
      async (tx) => {
        // Branch 2 & 3: Existing OAuth link by immutable Google `sub`.
        const linked = await this.repository.findOauthAccount(tx, 'GOOGLE', profile.sub);
        if (linked !== undefined) {
          const user = await this.repository.findUserByIdIncludingDeleted(tx, linked.userId);
          if (user === undefined || !user.isActive || user.deletedAt !== null) {
            throw new OAuthAccountDisabledError();
          }

          await this.repository.touchOauthAccountUsage(tx, linked.id, profile.email);
          return { user: toPublicUser(user), outcome: 'existing_link' };
        }

        // Branch 4..7: Lookup by verified Google email (including soft-deleted rows).
        const existing = await this.repository.findUserByEmailIncludingDeleted(tx, profile.email);
        if (existing !== undefined) {
          if (existing.deletedAt !== null) {
            throw new OAuthAccountDisabledError();
          }

          // Branch 6: Pre-Account Takeover protection — wipe any unverified passwordHash.
          if (!existing.isEmailVerified) {
            const claimed = await this.repository.claimUnverifiedUserForOauth(tx, existing.id, {
              fullName: profile.fullName,
              avatarUrl: profile.avatarUrl,
            });
            await this.repository.insertOauthAccount(tx, {
              userId: claimed.id,
              provider: 'GOOGLE',
              providerAccountId: profile.sub,
              providerEmail: profile.email,
            });
            await this.repository.insertAuditLog(tx, {
              actorId: claimed.id,
              vendorId: claimed.vendorId,
              action: 'AUTH_OAUTH_UNVERIFIED_CLAIMED',
              resourceType: 'user',
              resourceId: claimed.id,
              ipAddress: client.ipAddress ?? null,
              beforeState: { isEmailVerified: false, hadPassword: existing.passwordHash !== null },
              afterState: { isEmailVerified: true, hasPassword: false, provider: 'GOOGLE' },
            });
            return { user: toPublicUser(claimed), outcome: 'claimed_unverified' };
          }

          // Branch 7: Verified user is disabled/banned — never reactivate via OAuth.
          if (!existing.isActive) {
            throw new OAuthAccountDisabledError();
          }

          // Branch 4: Never auto-link PLATFORM_ADMIN accounts.
          if (existing.role === 'PLATFORM_ADMIN') {
            throw new OAuthAdminAutoLinkDeniedError();
          }

          // Branch 5: Verified active CUSTOMER / VENDOR_* — safe Hybrid Auto-Link.
          await this.repository.insertOauthAccount(tx, {
            userId: existing.id,
            provider: 'GOOGLE',
            providerAccountId: profile.sub,
            providerEmail: profile.email,
          });

          let resolvedUser = existing;
          if (existing.avatarUrl === null && profile.avatarUrl !== null) {
            const withAvatar = await this.repository.fillAvatarIfMissing(
              tx,
              existing.id,
              profile.avatarUrl,
            );
            if (withAvatar !== undefined) resolvedUser = withAvatar;
          }

          await this.repository.insertAuditLog(tx, {
            actorId: existing.id,
            vendorId: existing.vendorId,
            action: 'AUTH_OAUTH_AUTO_LINKED',
            resourceType: 'user',
            resourceId: existing.id,
            ipAddress: client.ipAddress ?? null,
            beforeState: { providerLinked: false },
            afterState: { provider: 'GOOGLE', providerEmail: profile.email },
          });

          return { user: toPublicUser(resolvedUser), outcome: 'auto_linked' };
        }

        // Branch 8: Brand new email — auto-provision passwordless CUSTOMER account.
        const created = await this.repository.createUser(tx, {
          email: profile.email,
          passwordHash: null,
          fullName: profile.fullName,
          avatarUrl: profile.avatarUrl,
          role: 'CUSTOMER',
          isActive: true,
          isEmailVerified: true,
        });
        await this.repository.insertOauthAccount(tx, {
          userId: created.id,
          provider: 'GOOGLE',
          providerAccountId: profile.sub,
          providerEmail: profile.email,
        });
        await this.repository.insertAuditLog(tx, {
          actorId: created.id,
          vendorId: null,
          action: 'AUTH_OAUTH_ACCOUNT_CREATED',
          resourceType: 'user',
          resourceId: created.id,
          ipAddress: client.ipAddress ?? null,
          beforeState: null,
          afterState: { provider: 'GOOGLE', email: created.email, role: created.role },
        });

        return { user: toPublicUser(created), outcome: 'created' };
      },
    );
  }
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === PG_UNIQUE_VIOLATION) return true;
  if (typeof record.cause === 'object' && record.cause !== null) {
    return (record.cause as { code?: unknown }).code === PG_UNIQUE_VIOLATION;
  }
  return false;
}

/**
 * Built by whitelist rather than by deleting fields from the row: a column
 * added next year would otherwise leak by default
 * (docs/rules/06-api-design.md C6).
 */
function toPublicUser(user: {
  id: string;
  email: string;
  fullName: string;
  role: string;
  vendorId: string | null;
  avatarUrl?: string | null | undefined;
  passwordHash: string | null;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role as PublicUser['role'],
    vendorId: user.vendorId ?? undefined,
    avatarUrl: user.avatarUrl ?? null,
    hasPassword: user.passwordHash !== null,
  };
}
