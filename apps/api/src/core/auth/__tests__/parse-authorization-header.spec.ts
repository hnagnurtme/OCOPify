import { describe, expect, it } from 'vitest';

import { parseAuthorizationHeader } from '@/core/auth/parse-authorization-header.js';

describe('parseAuthorizationHeader (RFC 9110 §11.1 & RFC 6750 §2.1)', () => {
  it('returns absent when header is undefined', () => {
    expect(parseAuthorizationHeader(undefined)).toEqual({ status: 'absent' });
  });

  it('returns malformed when header is empty string or only whitespace', () => {
    expect(parseAuthorizationHeader('')).toEqual({
      status: 'malformed',
      error: 'Empty authorization header',
    });
    expect(parseAuthorizationHeader('   ')).toEqual({
      status: 'malformed',
      error: 'Empty authorization header',
    });
  });

  it('parses valid Bearer token correctly with exact "Bearer" scheme', () => {
    const result = parseAuthorizationHeader('Bearer my-secret-token.123');
    expect(result).toEqual({ status: 'bearer', token: 'my-secret-token.123' });
  });

  it('supports case-insensitive scheme per RFC 9110 §11.1 (bearer, BEARER, BearEr)', () => {
    expect(parseAuthorizationHeader('bearer my-token')).toEqual({
      status: 'bearer',
      token: 'my-token',
    });
    expect(parseAuthorizationHeader('BEARER my-token')).toEqual({
      status: 'bearer',
      token: 'my-token',
    });
    expect(parseAuthorizationHeader('BearEr my-token')).toEqual({
      status: 'bearer',
      token: 'my-token',
    });
  });

  it('handles multiple spaces between scheme and token, and trims surrounding whitespace', () => {
    const result = parseAuthorizationHeader('  Bearer    token-with-spaces    ');
    expect(result).toEqual({ status: 'bearer', token: 'token-with-spaces' });
  });

  it('preserves exact casing of the token', () => {
    const result = parseAuthorizationHeader('Bearer token-MiXeD-CaSe');
    expect(result).toEqual({ status: 'bearer', token: 'token-MiXeD-CaSe' });
  });

  it('handles array header format (express headers)', () => {
    const result = parseAuthorizationHeader(['Bearer array-token']);
    expect(result).toEqual({ status: 'bearer', token: 'array-token' });
  });

  it('returns malformed when token is missing after Bearer scheme', () => {
    expect(parseAuthorizationHeader('Bearer')).toEqual({
      status: 'malformed',
      error: 'Missing bearer token',
    });
    expect(parseAuthorizationHeader('Bearer ')).toEqual({
      status: 'malformed',
      error: 'Missing bearer token',
    });
    expect(parseAuthorizationHeader('bearer    ')).toEqual({
      status: 'malformed',
      error: 'Missing bearer token',
    });
  });

  it('returns malformed for unsupported schemes (Basic, Digest, etc.)', () => {
    expect(parseAuthorizationHeader('Basic dXNlcjpwYXNz')).toEqual({
      status: 'malformed',
      error: 'Unsupported authorization scheme',
    });
    expect(parseAuthorizationHeader('Digest username="admin"')).toEqual({
      status: 'malformed',
      error: 'Unsupported authorization scheme',
    });
  });

  it('returns malformed for single words that are not bearer', () => {
    expect(parseAuthorizationHeader('invalid-single-word')).toEqual({
      status: 'malformed',
      error: 'Malformed authorization header',
    });
  });
});
