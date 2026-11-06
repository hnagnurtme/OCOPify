/** `location` is typed `{...} | unknown` by the contract, so narrow it before reading. */
export function provinceNameOf(location: unknown): string {
  if (
    location &&
    typeof location === 'object' &&
    'provinceName' in location &&
    typeof location.provinceName === 'string'
  ) {
    return location.provinceName;
  }
  return 'Việt Nam';
}
