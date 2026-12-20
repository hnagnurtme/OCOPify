const STORAGE_KEY = 'guest_session_id';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface SessionStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export function createGuestSessionStore(storage: SessionStorage, randomUUID: () => string) {
  let pending: Promise<string> | undefined;
  const persistNewId = async () => {
    const id = randomUUID();
    await storage.setItem(STORAGE_KEY, id);
    return id;
  };
  const track = (operation: Promise<string>) => {
    pending = operation.catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
  const getId = (): Promise<string> => {
    if (pending) return pending;
    return track(
      (async () => {
        const stored = await storage.getItem(STORAGE_KEY);
        return stored && UUID_V4.test(stored) ? stored : persistNewId();
      })(),
    );
  };
  const renewId = async (expiredId: string): Promise<string> => {
    const previous = getId();
    const current = await previous;
    if (current !== expiredId || pending !== previous) return getId();
    return track(persistNewId());
  };
  return { getId, renewId };
}

// Load native dependencies only when the app needs persistence.
let provider: Promise<ReturnType<typeof createGuestSessionStore>> | undefined;
function getProvider() {
  provider ??= Promise.all([
    import('@react-native-async-storage/async-storage'),
    import('expo-crypto'),
  ])
    .then(([storage, crypto]) => createGuestSessionStore(storage.default, crypto.randomUUID))
    .catch((error: unknown) => {
      provider = undefined;
      throw error;
    });
  return provider;
}

export const guestSession = {
  getId: async () => (await getProvider()).getId(),
  renewId: async (expiredId: string) => (await getProvider()).renewId(expiredId),
};
