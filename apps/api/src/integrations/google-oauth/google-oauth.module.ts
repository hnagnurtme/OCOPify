import { Module } from '@nestjs/common';

import { GoogleOAuthClient } from './google-oauth.client.js';

@Module({
  providers: [GoogleOAuthClient],
  exports: [GoogleOAuthClient],
})
export class GoogleOAuthModule {}
