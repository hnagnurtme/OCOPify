import * as SecureStore from 'expo-secure-store';

const KEYCHAIN_SERVICE = 'ocopify.auth';

const DEFAULT_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainService: KEYCHAIN_SERVICE,
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const STORAGE_KEYS = {
  REFRESH_TOKEN: 'refresh_token',
} as const;

export async function isSecureStoreAvailable(): Promise<boolean> {
  return SecureStore.isAvailableAsync();
}

export async function getSecret(key: string): Promise<string | null> {
  if (!(await isSecureStoreAvailable())) return null;
  return SecureStore.getItemAsync(key, DEFAULT_OPTIONS);
}

export async function setSecret(key: string, value: string): Promise<void> {
  if (!(await isSecureStoreAvailable())) return;
  await SecureStore.setItemAsync(key, value, DEFAULT_OPTIONS);
}

export async function deleteSecret(key: string): Promise<void> {
  if (!(await isSecureStoreAvailable())) return;
  await SecureStore.deleteItemAsync(key, DEFAULT_OPTIONS);
}

export async function getRefreshToken(): Promise<string | null> {
  return getSecret(STORAGE_KEYS.REFRESH_TOKEN);
}

export async function setRefreshToken(token: string): Promise<void> {
  await setSecret(STORAGE_KEYS.REFRESH_TOKEN, token);
}

export async function clearRefreshToken(): Promise<void> {
  await deleteSecret(STORAGE_KEYS.REFRESH_TOKEN);
}
