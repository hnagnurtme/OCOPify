import { Module } from '@nestjs/common';

import { OtpChallengeService } from './otp-challenge.service.js';

/** Redis comes from the global `CoreModule`; this only provides the challenge service. */
@Module({
  providers: [OtpChallengeService],
  exports: [OtpChallengeService],
})
export class OtpModule {}
