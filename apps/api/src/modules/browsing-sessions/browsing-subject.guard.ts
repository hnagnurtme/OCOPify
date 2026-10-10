import {
  Inject,
  Injectable,
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

import { BrowsingSubjectResolver } from './browsing-subject.resolver.js';
import type { BrowsingSubject } from './browsing-subject.types.js';

export const BROWSING_SUBJECT_KEY = 'browsingSubject';

@Injectable()
export class BrowsingSubjectGuard implements CanActivate {
  constructor(
    @Inject(BrowsingSubjectResolver) private readonly resolver: BrowsingSubjectResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { [BROWSING_SUBJECT_KEY]?: BrowsingSubject }>();
    const subject = await this.resolver.resolve(request);
    request[BROWSING_SUBJECT_KEY] = subject;
    return true;
  }
}

/**
 * Parameter decorator lấy BrowsingSubject đã được giải quyết bởi BrowsingSubjectGuard.
 */
export const CurrentSubject = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): BrowsingSubject | undefined => {
    const request = ctx
      .switchToHttp()
      .getRequest<Request & { [BROWSING_SUBJECT_KEY]?: BrowsingSubject }>();
    return request[BROWSING_SUBJECT_KEY];
  },
);
