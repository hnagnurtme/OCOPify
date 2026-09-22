import AsyncStorage from '@react-native-async-storage/async-storage';

export const PREFERENCE_KEYS = {
  THEME: 'ocopify.theme',
  LOCALE: 'ocopify.locale',
  HAS_SEEN_ONBOARDING: 'ocopify.onboarding.seen',
} as const;

export function getPreference(key: string): Promise<string | null> {
  return AsyncStorage.getItem(key);
}

export function setPreference(key: string, value: string): Promise<void> {
  return AsyncStorage.setItem(key, value);
}

export function removePreference(key: string): Promise<void> {
  return AsyncStorage.removeItem(key);
}
