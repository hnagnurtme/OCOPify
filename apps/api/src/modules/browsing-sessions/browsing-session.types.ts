export interface BrowsingSessionRecord {
  id: string;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  updatedAt: Date;
}

export interface BrowsingSessionMetadata {
  id: string;
  expiresAt: string;
}

export interface BrowsingSessionCookieDirective {
  name: string;
  value: string;
  maxAgeMs: number;
  path: string;
  httpOnly: boolean;
}

/**
 * Encapsulates the response payload along with instructions for cookie header management,
 * avoiding direct injection of Express Response into Controllers.
 */
export class BrowsingSessionActionResult<T = unknown> {
  constructor(
    readonly body: T,
    readonly cookieDirective?: BrowsingSessionCookieDirective,
    readonly clearCookieName?: string,
    readonly isNewSession?: boolean,
  ) {}
}
