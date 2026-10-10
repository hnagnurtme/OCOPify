import { randomBytes } from 'node:crypto';

import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { map, type Observable } from 'rxjs';

import { AppConfig } from '@/config/index.js';

import { BrowsingSessionActionResult } from './browsing-session.types.js';

@Injectable()
export class BrowsingSessionCookieInterceptor implements NestInterceptor {
  constructor(@Inject(AppConfig) private readonly config: AppConfig) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    return next.handle().pipe(
      map((result: unknown) => {
        if (!(result instanceof BrowsingSessionActionResult)) return result;
        const typed = result as BrowsingSessionActionResult;

        // Set hoặc làm mới cookie phiên
        if (typed.cookieDirective) {
          response.cookie(typed.cookieDirective.name, typed.cookieDirective.value, {
            ...this.baseOptions(),
            httpOnly: typed.cookieDirective.httpOnly,
            path: typed.cookieDirective.path,
            maxAge: typed.cookieDirective.maxAgeMs,
          });

          // Cấp hoặc duy trì CSRF cookie (httpOnly: false) để JS client đọc và gửi x-csrf-token
          const csrfName = this.config.cookie.csrfName;
          const cookies = request.cookies as Record<string, string | undefined> | undefined;
          const existingCsrf = cookies?.[csrfName];
          const csrfToken = existingCsrf ?? randomBytes(32).toString('hex');
          response.cookie(csrfName, csrfToken, {
            ...this.baseOptions(),
            httpOnly: false,
            path: '/',
            maxAge: typed.cookieDirective.maxAgeMs,
          });
        }

        // Xóa cookie phiên khi revoke (giữ nguyên CSRF cookie dùng chung cho client/auth)
        if (typed.clearCookieName) {
          response.clearCookie(typed.clearCookieName, {
            ...this.baseOptions(),
            path: '/',
          });
        }

        // Tự động gán HTTP 201 + header Location cho session mới, hoặc 200 cho reuse
        if (typed.isNewSession === true) {
          response.status(201);
          response.setHeader('Location', '/api/v1/browsing-sessions/current');
        } else if (typed.isNewSession === false) {
          response.status(200);
        }

        return typed.body;
      }),
    );
  }

  private baseOptions(): CookieOptions {
    const options: CookieOptions = {
      secure: this.config.cookie.secure,
      sameSite: 'lax',
    };
    if (this.config.cookie.domain !== undefined) {
      options.domain = this.config.cookie.domain;
    }
    return options;
  }
}
