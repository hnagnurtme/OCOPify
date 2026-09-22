const SCHEME_HOST_PORT = /^(https?:\/\/)[^/:]+(:\d+)?(.*)$/;

export function hostFromHostUri(hostUri: string): string | undefined {
  const withoutScheme = hostUri.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  const hostPort = withoutScheme.split('/')[0] ?? '';
  const host = hostPort.split(':')[0] ?? '';
  return host.length > 0 ? host : undefined;
}

/**
 * On a physical device `localhost` points at the phone, not the dev machine.
 * During local development we re-derive the API host from the Expo dev-server
 * URL the device already used to load the app (`Constants.expoConfig.hostUri`,
 * e.g. `192.168.1.35:8081`). Preview/production URLs are always authoritative.
 */
export function resolveApiUrl(configured: string, appEnv: string, hostUri?: string): string {
  if (appEnv !== 'development') return configured;
  if (typeof hostUri !== 'string' || hostUri.length === 0) return configured;

  const host = hostFromHostUri(hostUri);
  if (host === undefined || host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return configured;
  }

  const match = SCHEME_HOST_PORT.exec(configured);
  if (!match) return configured;
  const scheme = match[1] ?? '';
  const port = match[2] ?? '';
  const rest = match[3] ?? '';
  return `${scheme}${host}${port}${rest}`;
}
