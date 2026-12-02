import fs from 'node:fs';
import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const GOOGLE_SERVICES_FILE = './google-services.json';

/**
 * Android blocks cleartext HTTP in release builds by default. Local preview builds
 * need it to reach a LAN sync server over http://, so that build profile sets
 * LUWAS_ALLOW_CLEARTEXT_TRAFFIC=true. app.config.ts is the single source: it enables
 * the native manifest flag and exposes extra.allowCleartextTraffic, which the JS
 * URL check reads from expo-constants so manifest and runtime cannot disagree.
 */
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  const plugins: ExpoConfig['plugins'] = [...(config.plugins ?? []), 'expo-audio'];
  const requirePush = process.env.LUWAS_REQUIRE_PUSH !== 'false';
  const hasGoogleServices = fs.existsSync(path.join(projectRoot, GOOGLE_SERVICES_FILE));
  const allowCleartextTraffic = process.env.LUWAS_ALLOW_CLEARTEXT_TRAFFIC === 'true';

  if (allowCleartextTraffic) {
    plugins.push([
      'expo-build-properties',
      { android: { usesCleartextTraffic: true } },
    ]);
  }

  if (requirePush && !hasGoogleServices) {
    throw new Error(
      `Push notifications require ${GOOGLE_SERVICES_FILE} in the mobile project. ` +
        'Add the Firebase Android config file, or build with --no-push / LUWAS_REQUIRE_PUSH=false.',
    );
  }

  const pushConfigured = requirePush && hasGoogleServices;
  const android: NonNullable<ExpoConfig['android']> = {
    ...((config as ExpoConfig).android ?? {}),
  };
  if (pushConfigured) android.googleServicesFile = GOOGLE_SERVICES_FILE;
  else delete android.googleServicesFile;

  const extra = { ...((config as ExpoConfig).extra ?? {}) };
  extra.pushConfigured = pushConfigured;
  extra.allowCleartextTraffic = allowCleartextTraffic;

  return {
    ...(config as ExpoConfig),
    android,
    extra,
    plugins,
  };
};
