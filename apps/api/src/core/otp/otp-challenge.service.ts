import { createHash, randomInt } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { InvalidOtpError, OtpCooldownActiveError } from '@/core/errors/app.error.js';
import { RedisService } from '@/core/redis/index.js';

export const OTP_TTL_SECONDS = 300;
export const OTP_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

/**
 * The Redis key families one kind of OTP lives in.
 *
 * `attemptsPrefix` is optional: the reset-password flow has never counted wrong
 * guesses, and keeping that is what lets `OtpService` stay byte-for-byte what
 * it was while sharing this mechanism.
 */
export interface OtpChannel {
  readonly codePrefix: string;
  readonly cooldownPrefix: string;
  readonly attemptsPrefix?: string;
  readonly invalidMessage?: string;
  readonly tooManyAttemptsMessage?: string;
}

export interface IssuedOtp {
  readonly code: string;
  readonly otpExpiresAt: Date;
  readonly resendAvailableAt: Date;
}

/**
 * Builds the channel for a new purpose. Keys read `otp:<purpose>:<sha256(subject)>`,
 * so two purposes never share a slot even when the subject is the same string
 * (DR-0053 §3: a bank-change code must not activate an email address).
 */
export function otpChannelFor(purpose: string): OtpChannel {
  return {
    codePrefix: `otp:${purpose}:`,
    cooldownPrefix: `otp-cooldown:${purpose}:`,
    attemptsPrefix: `otp-attempts:${purpose}:`,
  };
}

/**
 * A six-digit code kept in Redis as a SHA-256 hash, scoped to a channel and a
 * subject: TTL 300 s, 60 s resend cooldown, and at most five wrong guesses.
 *
 * A subject is whatever the code is bound to — an email for sign-up, the id of
 * a pending change request for a bank change. Revoking the subject kills the
 * code, which is how "cancel the change" really invalidates what was sent.
 */
@Injectable()
export class OtpChallengeService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async issue(channel: OtpChannel, subject: string): Promise<IssuedOtp> {
    const hashedSubject = hashKey(subject);
    const cooldownKey = `${channel.cooldownPrefix}${hashedSubject}`;

    if (await this.redis.exists(cooldownKey)) {
      throw new OtpCooldownActiveError(await this.cooldownSecondsLeft(cooldownKey));
    }

    const code = randomInt(100_000, 1_000_000).toString();

    await this.redis.setWithTtl(
      `${channel.codePrefix}${hashedSubject}`,
      hashKey(code),
      OTP_TTL_SECONDS,
    );
    await this.redis.setWithTtl(cooldownKey, '1', OTP_COOLDOWN_SECONDS);
    if (channel.attemptsPrefix !== undefined) {
      await this.redis.delete(`${channel.attemptsPrefix}${hashedSubject}`);
    }

    const now = Date.now();
    return {
      code,
      otpExpiresAt: new Date(now + OTP_TTL_SECONDS * 1000),
      resendAvailableAt: new Date(now + OTP_COOLDOWN_SECONDS * 1000),
    };
  }

  /** Resolves on a match and consumes the code; throws `InvalidOtpError` otherwise. */
  async verify(channel: OtpChannel, subject: string, candidate: string): Promise<void> {
    const hashedSubject = hashKey(subject);
    const codeKey = `${channel.codePrefix}${hashedSubject}`;
    const invalid = channel.invalidMessage ?? 'OTP code is invalid or expired.';

    const stored = await this.redis.get(codeKey);
    if (stored === null) throw new InvalidOtpError(invalid);

    const attemptsKey =
      channel.attemptsPrefix === undefined
        ? undefined
        : `${channel.attemptsPrefix}${hashedSubject}`;

    if (attemptsKey !== undefined) {
      const attempts = await this.redis.increment(attemptsKey);
      if (attempts === 1) await this.redis.expire(attemptsKey, OTP_TTL_SECONDS);

      if (attempts > OTP_MAX_ATTEMPTS) {
        await this.redis.delete(codeKey);
        await this.redis.delete(attemptsKey);
        throw new InvalidOtpError(
          channel.tooManyAttemptsMessage ?? 'Too many invalid attempts. Please try again later.',
        );
      }
    }

    if (hashKey(candidate) !== stored) throw new InvalidOtpError(invalid);

    await this.redis.delete(codeKey);
    if (attemptsKey !== undefined) await this.redis.delete(attemptsKey);
  }

  /** Drops the code, its cooldown and its attempt counter. */
  async revoke(channel: OtpChannel, subject: string): Promise<void> {
    const hashedSubject = hashKey(subject);
    await this.redis.delete(`${channel.codePrefix}${hashedSubject}`);
    await this.redis.delete(`${channel.cooldownPrefix}${hashedSubject}`);
    if (channel.attemptsPrefix !== undefined) {
      await this.redis.delete(`${channel.attemptsPrefix}${hashedSubject}`);
    }
  }

  /**
   * What is still live for a subject, so a page reload can redraw the
   * countdown. `null` means the code has expired, or the resend is allowed now.
   */
  async inspect(
    channel: OtpChannel,
    subject: string,
  ): Promise<{ otpExpiresAt: Date | null; resendAvailableAt: Date | null }> {
    const hashedSubject = hashKey(subject);
    const [codeTtl, cooldownTtl] = await Promise.all([
      this.redis.ttl(`${channel.codePrefix}${hashedSubject}`),
      this.redis.ttl(`${channel.cooldownPrefix}${hashedSubject}`),
    ]);
    const now = Date.now();
    return {
      otpExpiresAt: codeTtl > 0 ? new Date(now + codeTtl * 1000) : null,
      resendAvailableAt: cooldownTtl > 0 ? new Date(now + cooldownTtl * 1000) : null,
    };
  }

  async assertCanIssue(channel: OtpChannel, subject: string): Promise<void> {
    const cooldownKey = `${channel.cooldownPrefix}${hashKey(subject)}`;
    if (await this.redis.exists(cooldownKey)) {
      throw new OtpCooldownActiveError(await this.cooldownSecondsLeft(cooldownKey));
    }
  }

  private async cooldownSecondsLeft(cooldownKey: string): Promise<number> {
    const ttl = await this.redis.ttl(cooldownKey);
    return ttl > 0 ? ttl : OTP_COOLDOWN_SECONDS;
  }
}

function hashKey(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
