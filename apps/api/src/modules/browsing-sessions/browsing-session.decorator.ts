import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import { getEnv } from '@/config/index.js';

export const VisitorCookie = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const cookieName = data ?? getEnv().BROWSING_SESSION_COOKIE_NAME;
    return cookies?.[cookieName];
  },
);
