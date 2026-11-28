import { Inject, Injectable } from '@nestjs/common';

import { otpChannelFor, OtpChallengeService, type OtpChannel } from '@/core/otp/index.js';

/*
 * The Redis prefixes are kept exactly as they were before the mechanism moved
 * to `core/otp`, so a code issued by the previous deploy still verifies.
 */
const EMAIL_OTP_CHANNEL: OtpChannel = {
  codePrefix: 'auth:email-otp:',
  cooldownPrefix: 'auth:email-otp-cooldown:',
  attemptsPrefix: 'auth:email-otp-attempts:',
  invalidMessage: 'OTP code is invalid or expired.',
  tooManyAttemptsMessage: 'Too many invalid attempts. Please try again later.',
};

/** The reset flow has never counted wrong guesses; that stays as it was. */
const RESET_OTP_CHANNEL: OtpChannel = {
  codePrefix: 'auth:reset-otp:',
  cooldownPrefix: 'auth:reset-otp-cooldown:',
  invalidMessage: 'Invalid or expired verification code.',
};

/** Dedicated channel for OAuth-only users setting their initial password (07-security.md D7). */
const SET_PASSWORD_OTP_CHANNEL: OtpChannel = {
  ...otpChannelFor('set-password'),
  invalidMessage: 'Invalid or expired verification code.',
  tooManyAttemptsMessage: 'Too many invalid attempts. Please request a new verification code.',
};

/**
 * The email-keyed codes of the auth flows (account activation, password reset).
 *
 * A thin layer over `OtpChallengeService`: the mechanism lives in `core/otp`
 * so other purposes can use it without sharing these two Redis slots.
 */
@Injectable()
export class OtpService {
  constructor(@Inject(OtpChallengeService) private readonly challenge: OtpChallengeService) {}

  /** Generate a random 6-digit OTP code, save its hash in Redis and start the cooldown. */
  async generateAndStoreOtp(email: string): Promise<string> {
    const { code } = await this.challenge.issue(EMAIL_OTP_CHANNEL, email);
    return code;
  }

  /** Verify an activation code; five wrong guesses delete it. */
  async verifyOtp(email: string, candidateOtp: string): Promise<boolean> {
    await this.challenge.verify(EMAIL_OTP_CHANNEL, email, candidateOtp);
    return true;
  }

  async generateResetPasswordOtp(email: string): Promise<string> {
    const { code } = await this.challenge.issue(RESET_OTP_CHANNEL, email);
    return code;
  }

  async verifyResetPasswordOtp(email: string, candidateOtp: string): Promise<boolean> {
    await this.challenge.verify(RESET_OTP_CHANNEL, email, candidateOtp);
    return true;
  }

  /** Generate a 6-digit OTP to authorize initial password setup on an OAuth-only account. */
  async generateSetPasswordOtp(email: string): Promise<string> {
    const { code } = await this.challenge.issue(SET_PASSWORD_OTP_CHANNEL, email);
    return code;
  }

  /** Verify an initial password setup code; five wrong guesses delete it. */
  async verifySetPasswordOtp(email: string, candidateOtp: string): Promise<boolean> {
    await this.challenge.verify(SET_PASSWORD_OTP_CHANNEL, email, candidateOtp);
    return true;
  }

  /** Clears any pending registration OTP when Google OAuth safely claims an unverified account. */
  async clearRegistrationOtp(email: string): Promise<void> {
    await this.challenge.revoke(EMAIL_OTP_CHANNEL, email);
  }

  /** Check the cooldown allows another activation code. */
  async assertCanResend(email: string): Promise<void> {
    await this.challenge.assertCanIssue(EMAIL_OTP_CHANNEL, email);
  }
}
