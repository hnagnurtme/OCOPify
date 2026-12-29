// Expo inlines `EXPO_PUBLIC_*` variables at build time, but only when they are
// read with dot notation (`process.env.EXPO_PUBLIC_API_URL`). Declaring them here
// lets that form pass `noPropertyAccessFromIndexSignature`.
declare namespace NodeJS {
  interface ProcessEnv {
    readonly EXPO_PUBLIC_API_URL?: string;
    readonly EXPO_PUBLIC_APP_ENV?: string;
    readonly EXPO_PUBLIC_DEMO_NOTICE?: string;
    readonly EXPO_PUBLIC_GOONG_MAPTILES_KEY?: string;
    readonly EXPO_PUBLIC_GOONG_API_KEY?: string;
  }
}
