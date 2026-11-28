import { Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  sessions,
  userOauthAccounts,
  users,
  type NewAuditLog,
  type NewSession,
  type NewUser,
  type NewUserOauthAccount,
  type OAuthProvider,
  type Session,
  type User,
  type UserOauthAccount,
} from '@/core/database/schema/index.js';

/**
 * Data access for auth. Every method takes the `tx` its caller opened —
 * the transaction boundary belongs to the service, so that "verify the token,
 * mark it used and issue its replacement" is one atomic unit
 * (docs/rules/02-backend-nestjs.md D2).
 *
 * Never exported from the module's index: repositories are not a public
 * contract (docs/rules/02-backend-nestjs.md F2).
 */
@Injectable()
export class AuthRepository {
  async findUserByEmail(tx: Tx, email: string): Promise<User | undefined> {
    const [row] = await tx
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .limit(1);

    return row;
  }

  /** Includes soft-deleted rows so OAuth provisioning can reject rather than hit uq_users_email. */
  async findUserByEmailIncludingDeleted(tx: Tx, email: string): Promise<User | undefined> {
    const [row] = await tx.select().from(users).where(eq(users.email, email)).limit(1);

    return row;
  }

  async findUserByIdIncludingDeleted(tx: Tx, id: string): Promise<User | undefined> {
    const [row] = await tx.select().from(users).where(eq(users.id, id)).limit(1);

    return row;
  }

  async findActiveUserByEmail(tx: Tx, email: string): Promise<User | undefined> {
    const [row] = await tx
      .select()
      .from(users)
      .where(and(eq(users.email, email), eq(users.isActive, true), isNull(users.deletedAt)))
      .limit(1);

    return row;
  }

  async findActiveUserById(tx: Tx, id: string): Promise<User | undefined> {
    const [row] = await tx
      .select()
      .from(users)
      .where(and(eq(users.id, id), eq(users.isActive, true), isNull(users.deletedAt)))
      .limit(1);

    return row;
  }

  // Register User
  async createUser(tx: Tx, values: NewUser): Promise<User> {
    const [row] = await tx.insert(users).values(values).returning();
    if (row === undefined) throw new Error('Unable to create a new account.');
    return row;
  }

  async updateUnverifiedUser(
    tx: Tx,
    userId: string,
    values: Pick<NewUser, 'fullName' | 'phoneNumber' | 'passwordHash'>,
  ): Promise<User> {
    const [row] = await tx
      .update(users)
      .set({
        fullName: values.fullName,
        phoneNumber: values.phoneNumber,
        passwordHash: values.passwordHash,
        updatedAt: sql`now()`,
      })
      .where(and(eq(users.id, userId), eq(users.isEmailVerified, false), isNull(users.deletedAt)))
      .returning();

    if (row === undefined) throw new Error('Not found accout unverified to update');
    return row;
  }

  async verifyUserEmail(tx: Tx, email: string): Promise<User> {
    const [row] = await tx
      .update(users)
      .set({
        isEmailVerified: true,
        isActive: true,
        updatedAt: sql`now()`,
      })
      .where(and(eq(users.email, email), isNull(users.deletedAt)))
      .returning();

    if (row === undefined) throw new Error('Not found account to verify email.');
    return row;
  }

  async updateUserPassword(tx: Tx, userId: string, passwordHash: string): Promise<void> {
    await tx
      .update(users)
      .set({ passwordHash, updatedAt: sql`now()` })
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));
  }

  async insertSession(tx: Tx, values: NewSession): Promise<Session> {
    const [row] = await tx.insert(sessions).values(values).returning();
    if (row === undefined) throw new Error('session insert returned no row');
    return row;
  }

  async findSessionByTokenHash(tx: Tx, tokenHash: string): Promise<Session | undefined> {
    const [row] = await tx
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);

    return row;
  }

  async markSessionUsed(tx: Tx, id: string): Promise<void> {
    await tx
      .update(sessions)
      .set({ usedAt: sql`now()`, updatedAt: sql`now()` })
      .where(eq(sessions.id, id));
  }

  /** Revokes one login. Used both on logout and on reuse detection. */
  async revokeFamily(tx: Tx, familyId: string): Promise<void> {
    await tx
      .update(sessions)
      .set({ revokedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)));
  }

  /** Revokes every login of a user — "sign out on all devices". */
  async revokeAllForUser(tx: Tx, userId: string): Promise<void> {
    await tx
      .update(sessions)
      .set({ revokedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }

  async findOauthAccount(
    tx: Tx,
    provider: OAuthProvider,
    providerAccountId: string,
  ): Promise<UserOauthAccount | undefined> {
    const [row] = await tx
      .select()
      .from(userOauthAccounts)
      .where(
        and(
          eq(userOauthAccounts.provider, provider),
          eq(userOauthAccounts.providerAccountId, providerAccountId),
        ),
      )
      .limit(1);

    return row;
  }

  async insertOauthAccount(tx: Tx, values: NewUserOauthAccount): Promise<UserOauthAccount> {
    const [row] = await tx.insert(userOauthAccounts).values(values).returning();
    if (row === undefined) throw new Error('Unable to link OAuth account.');
    return row;
  }

  async touchOauthAccountUsage(tx: Tx, id: string, providerEmail: string): Promise<void> {
    await tx
      .update(userOauthAccounts)
      .set({
        providerEmail,
        lastUsedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(eq(userOauthAccounts.id, id));
  }

  /**
   * Claims an unverified account for Google OAuth, explicitly clearing any
   * unverified `passwordHash` to prevent Pre-Account Takeover.
   */
  async claimUnverifiedUserForOauth(
    tx: Tx,
    userId: string,
    values: { fullName: string; avatarUrl: string | null },
  ): Promise<User> {
    const [row] = await tx
      .update(users)
      .set({
        passwordHash: null,
        fullName: values.fullName,
        avatarUrl: values.avatarUrl,
        isEmailVerified: true,
        isActive: true,
        updatedAt: sql`now()`,
      })
      .where(and(eq(users.id, userId), eq(users.isEmailVerified, false), isNull(users.deletedAt)))
      .returning();

    if (row === undefined) throw new Error('Unable to claim unverified account for OAuth.');
    return row;
  }

  async fillAvatarIfMissing(tx: Tx, userId: string, avatarUrl: string): Promise<User | undefined> {
    const [row] = await tx
      .update(users)
      .set({ avatarUrl, updatedAt: sql`now()` })
      .where(and(eq(users.id, userId), isNull(users.avatarUrl), isNull(users.deletedAt)))
      .returning();

    return row;
  }

  async insertAuditLog(tx: Tx, values: NewAuditLog): Promise<void> {
    await tx.insert(auditLogs).values(values);
  }
}
