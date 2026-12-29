import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

interface RequestWithExpiry {
  accessTokenExpiresAt?: number;
}

/**
 * When the verified access token stops being valid, in epoch milliseconds, for
 * a response that outlives the request check. `0` (already expired) if the
 * guard verified no token.
 */
export const AccessTokenExpiry = createParamDecorator(
  (_data: unknown, context: ExecutionContext): number =>
    context.switchToHttp().getRequest<RequestWithExpiry>().accessTokenExpiresAt ?? 0,
);
