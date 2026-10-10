import { Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';

import { AppConfig } from '@/config/index.js';
import { AccessTokenService } from '@/core/auth/access-token.service.js';
import { parseAuthorizationHeader } from '@/core/auth/parse-authorization-header.js';
import { UnauthenticatedError } from '@/core/errors/index.js';

import { BrowsingSessionsService } from './browsing-sessions.service.js';
import type { BrowsingSubject } from './browsing-subject.types.js';

@Injectable()
export class BrowsingSubjectResolver {
  constructor(
    @Inject(AccessTokenService) private readonly accessTokens: AccessTokenService,
    @Inject(BrowsingSessionsService) private readonly sessionsService: BrowsingSessionsService,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {}

  /**
   * Phân giải chủ thể gọi request cho browsing & personalization.
   *
   * Ma trận phân giải:
   * 1. Có Bearer Token:
   *    - Hợp lệ -> USER { userId: payload.sub }
   *    - Không hợp lệ / hết hạn / bị thu hồi -> Ném UnauthenticatedError (HTTP 401).
   *      Tuyệt đối KHÔNG âm thầm hạ cấp xuống VISITOR hoặc ANONYMOUS.
   * 2. Không có Bearer Token:
   *    - Có cookie visitor_session hợp lệ trong DB -> VISITOR { sessionId, rawToken }
   *    - Không có cookie hoặc cookie hết hạn/bị thu hồi -> ANONYMOUS
   */
  async resolve(request: Request): Promise<BrowsingSubject> {
    const headers = request.headers as unknown as Record<string, string | string[] | undefined>;
    const parsed = parseAuthorizationHeader(headers['authorization']);

    if (parsed.status === 'malformed') {
      throw new UnauthenticatedError(parsed.error);
    }

    if (parsed.status === 'bearer') {
      const payload = await this.accessTokens.verify(parsed.token);
      if (!payload) {
        throw new UnauthenticatedError('Access token is invalid or expired');
      }
      return { type: 'USER', userId: payload.sub };
    }

    const cookieName = this.config.cookie.browsingSessionName;
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const rawToken = cookies?.[cookieName];

    if (rawToken && rawToken.trim().length > 0) {
      const session = await this.sessionsService.findActiveSession(rawToken);
      if (session) {
        return {
          type: 'VISITOR',
          sessionId: session.id,
          rawToken,
        };
      }
    }

    return { type: 'ANONYMOUS' };
  }
}
