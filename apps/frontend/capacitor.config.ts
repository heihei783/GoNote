import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor shell configuration.
 *
 * `webDir` points at the Vite output, so the exact same React app that used to
 * talk to the Go API is now bundled into the Android/iOS binary and talks to
 * the on-device SQLite vault instead.
 *
 * Generate the native projects once with:
 *   npx cap add android
 *   npx cap add ios
 * then `npm run cap:android` / `npm run cap:ios` for every rebuild.
 */
const config: CapacitorConfig = {
  appId: 'app.gonote.mobile',
  appName: 'GoNote',
  webDir: 'dist',
  android: {
    backgroundColor: '#101122',
    allowMixedContent: false,
    captureInput: true,
  },
  ios: {
    contentInset: 'always',
    backgroundColor: '#101122',
  },
  plugins: {
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
