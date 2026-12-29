import { Client } from 'pg';

import type { AppConfig } from '@/config/index.js';

const CONNECTION_TIMEOUT_MS = 5_000;

/** The part of `pg.Client` the listener uses, so tests can stand in a fake. */
export interface ListenClient {
  connect(): Promise<unknown>;
  query(text: string): Promise<unknown>;
  end(): Promise<unknown>;
  on(event: 'notification', listener: (message: { payload?: string | undefined }) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  on(event: 'end', listener: () => void): unknown;
}

export type ListenClientFactory = () => ListenClient;

export const LISTEN_CLIENT_FACTORY = Symbol('LISTEN_CLIENT_FACTORY');

/**
 * A session of its own, outside the pool and `TransactionManager`: `LISTEN`
 * needs one that lives long. It reads and writes no table (DR-0069).
 */
export function pgListenClientFactory(config: AppConfig): ListenClientFactory {
  return () =>
    new Client({
      connectionString: config.database.url,
      application_name: `${config.telemetry.serviceName}-listen`,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      // An idle socket dropped by the network would otherwise go unnoticed.
      keepAlive: true,
    });
}
