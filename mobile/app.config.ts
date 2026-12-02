import fs from 'node:fs';
import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const GOOGLE_SERVICES_FILE = './google-services.json';

/**
 * Android blocks cleartext HTTP in release builds by default. The preview/demo APK
 * needs it to reach a LAN sync server over http://, so that build profile sets
 * LUWAS_ALLOW_CLEARTEXT_TRAFFIC=true in eas.json. Other profiles keep Android's
 * default, and the app still rejects public http:// servers in isAllowedServerUrl().
 */
export default ({ config, projectRoot }: ConfigContext): ExpoConfig => {
  const plugins: ExpoConfig['plugins'] = [...(config.plugins ?? []), 'expo-audio'];
  const requirePush = process.env.LUWAS_REQUIRE_PUSH !== 'false';
  const hasGoogleServices = fs.existsSync(path.join(projectRoot, GOOGLE_SERVICES_FILE));

  if (process.env.LUWAS_ALLOW_CLEARTEXT_TRAFFIC === 'true') {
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

  return {
    ...(config as ExpoConfig),
    android,
    extra,
    plugins,
  };
};
