export function isVendorSession(accessToken: string | null, role: string | undefined): boolean {
  return Boolean(accessToken) && role === 'VENDOR_ADMIN';
}

export function getSessionHome(accessToken: string | null, role: string | undefined) {
  if (!accessToken) return '/login';
  return isVendorSession(accessToken, role) ? '/(vendor)' : '/home';
}
