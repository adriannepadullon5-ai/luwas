import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Local preview build for Luwas.
 *
 * This is machine setup only: it does not change the EAS link, eas.json, or
 * app.config.ts. Cleartext remains gated by LUWAS_ALLOW_CLEARTEXT_TRAFFIC=true.
 */

const mobileDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDir = path.resolve(mobileDir, '..');
const androidDir = path.join(mobileDir, 'android');
const finalApk = path.join(workspaceDir, 'luwas-preview-local.apk');

const jdkHome =
  process.env.LUWAS_JAVA_HOME || '/home/zy/.jdks/jdk-17.0.21.1+2';
const sdkDir =
  process.env.ANDROID_HOME || path.join(os.homedir(), 'Android');

const keystore =
  process.env.LUWAS_PREVIEW_KEYSTORE ||
  path.join(os.homedir(), '.android', 'luwas-preview-testing.jks');
const keyAlias = 'luwas-preview';
const keyPassword = 'luwas-preview';
const noPush =
  process.argv.includes('--no-push') || process.env.LUWAS_REQUIRE_PUSH === 'false';

const env = {
  ...process.env,
  ANDROID_HOME: sdkDir,
  ANDROID_SDK_ROOT: sdkDir,
  JAVA_HOME: jdkHome,
  PATH: `${jdkHome}/bin:${process.env.PATH ?? ''}`,
  LUWAS_ALLOW_CLEARTEXT_TRAFFIC: 'true',
  LUWAS_REQUIRE_PUSH: noPush ? 'false' : 'true',
  EXPO_NO_GIT_STATUS: '1',
};

const startedAt = Date.now();

function fail(message) {
  console.error(`\nERROR: ${message}`);
  process.exit(1);
}

function duration(ms) {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function run(command, args, options = {}) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, {
    cwd: mobileDir,
    env,
    stdio: 'inherit',
    ...options,
  });
  if (result.error) fail(result.error.message);
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function escapeProperty(value) {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

function setProperty(text, key, value) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const line = new RegExp(`^\\s*${escapedKey}\\s*=.*$`, 'm');
  const replacement = `${key}=${escapeProperty(value)}`;
  return line.test(text) ? text.replace(line, replacement) : `${text.trimEnd()}\n${replacement}\n`;
}

function findApk(dir) {
  if (!fs.existsSync(dir)) return null;
  const found = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.apk')) found.push(full);
    }
  };
  walk(dir);
  found.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
  return found[0] ?? null;
}

function newestBuildToolsDir() {
  const root = path.join(sdkDir, 'build-tools');
  if (!fs.existsSync(root)) fail(`Android build-tools not found at ${root}`);
  const versions = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, entry.name, 'apksigner')))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const newest = versions.at(-1);
  if (!newest) fail(`No apksigner found under ${root}`);
  return path.join(root, newest);
}

function checkPrerequisites() {
  if (!fs.existsSync(path.join(jdkHome, 'bin', 'java'))) {
    fail(`JDK 17 not found at ${jdkHome}. Set LUWAS_JAVA_HOME to the JDK 17 folder.`);
  }
  const javaVersion = spawnSync(path.join(jdkHome, 'bin', 'java'), ['-version'], {
    encoding: 'utf8',
  }).stderr;
  if (!/version "17\./.test(javaVersion ?? '')) {
    fail(`${jdkHome} is not JDK 17:\n${javaVersion}`);
  }
  if (!fs.existsSync(path.join(sdkDir, 'platform-tools', 'adb'))) {
    fail(`Android SDK not found at ${sdkDir}. Set ANDROID_HOME to the SDK folder.`);
  }
  console.log(`JDK 17:  ${jdkHome}`);
  console.log(`Android SDK: ${sdkDir}`);
  console.log(`Push: ${noPush ? 'opted out (no Firebase file)' : 'required'}`);
}

function prepareGeneratedAndroid() {
  const gradlePropertiesPath = path.join(androidDir, 'gradle.properties');
  let properties = fs.readFileSync(gradlePropertiesPath, 'utf8');
  properties = setProperty(properties, 'org.gradle.java.home', jdkHome);
  properties = setProperty(
    properties,
    'org.gradle.jvmargs',
    '-Xmx4096m -XX:MaxMetaspaceSize=1g -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8',
  );
  fs.writeFileSync(gradlePropertiesPath, properties);

  fs.writeFileSync(
    path.join(androidDir, 'local.properties'),
    `sdk.dir=${escapeProperty(sdkDir)}\n`,
  );

  const manifestPath = path.join(
    androidDir,
    'app',
    'src',
    'main',
    'AndroidManifest.xml',
  );
  const manifest = fs.readFileSync(manifestPath, 'utf8');
  if (!/android:usesCleartextTraffic="true"/.test(manifest)) {
    fail(`Cleartext HTTP was not enabled in ${manifestPath}. Check LUWAS_ALLOW_CLEARTEXT_TRAFFIC.`);
  }

  const buildGradle = fs.readFileSync(path.join(androidDir, 'build.gradle'), 'utf8');
  const versions = ['compileSdkVersion', 'targetSdkVersion', 'buildToolsVersion', 'ndkVersion']
    .map((key) => {
      const match = buildGradle.match(new RegExp(`${key}\\s*[= ]\\s*([^\\r\\n]+)`));
      return match ? `${key}=${match[1].trim()}` : null;
    })
    .filter(Boolean);
  console.log(`Generated Gradle: ${versions.join(', ') || 'see android/build.gradle'}`);
}

function signReleaseApk() {
  const releaseDir = path.join(
    androidDir,
    'app',
    'build',
    'outputs',
    'apk',
    'release',
  );
  const unsigned = findApk(releaseDir);
  if (!unsigned) fail(`No APK found in ${releaseDir}`);

  const tools = newestBuildToolsDir();
  const aligned = path.join(releaseDir, 'app-release-aligned.apk');
  fs.rmSync(aligned, { force: true });

  run(path.join(tools, 'zipalign'), ['-p', '-f', '4', unsigned, aligned], {
    cwd: androidDir,
  });

  if (!fs.existsSync(keystore)) {
    fs.mkdirSync(path.dirname(keystore), { recursive: true });
    run(
      path.join(jdkHome, 'bin', 'keytool'),
      [
        '-genkeypair',
        '-v',
        '-keystore',
        keystore,
        '-alias',
        keyAlias,
        '-keyalg',
        'RSA',
        '-keysize',
        '2048',
        '-validity',
        '10000',
        '-storepass',
        keyPassword,
        '-keypass',
        keyPassword,
        '-dname',
        'CN=Luwas preview (testing only), OU=Capstone, O=Luwas, L=Manila, ST=Metro Manila, C=PH',
      ],
    );
  }

  run(
    path.join(tools, 'apksigner'),
    [
      'sign',
      '--ks',
      keystore,
      '--ks-key-alias',
      keyAlias,
      '--ks-pass',
      `pass:${keyPassword}`,
      '--key-pass',
      `pass:${keyPassword}`,
      '--v1-signing-enabled',
      'true',
      '--v2-signing-enabled',
      'true',
      '--out',
      finalApk,
      aligned,
    ],
    { cwd: androidDir },
  );
  run(path.join(tools, 'apksigner'), ['verify', '--print-certs', finalApk], {
    cwd: androidDir,
  });
}

checkPrerequisites();

const prebuildStarted = Date.now();
const packageJsonPath = path.join(mobileDir, 'package.json');
const packageJsonOriginal = fs.readFileSync(packageJsonPath, 'utf8');
try {
  run('npx', [
    'expo',
    'prebuild',
    '--platform',
    'android',
    '--clean',
    '--skip-dependency-update',
    'react-native,react,expo',
  ]);
} finally {
  // Prebuild may rewrite scripts/dependencies; keep the committed package.json intact.
  fs.writeFileSync(packageJsonPath, packageJsonOriginal);
}
console.log(`Prebuild: ${duration(Date.now() - prebuildStarted)}`);

prepareGeneratedAndroid();

const gradleStarted = Date.now();
run(path.join(androidDir, 'gradlew'), ['assembleRelease'], { cwd: androidDir });
console.log(`Gradle assembleRelease: ${duration(Date.now() - gradleStarted)}`);

signReleaseApk();

const bytes = fs.readFileSync(finalApk);
const sha256 = createHash('sha256').update(bytes).digest('hex');
console.log(`\nAPK: ${finalApk}`);
console.log(`Size: ${bytes.length} bytes (${(bytes.length / 1024 / 1024).toFixed(1)} MiB)`);
console.log(`SHA-256: ${sha256}`);
console.log(`Preview keystore (TESTING ONLY, outside the repo): ${keystore}`);
console.log(`Total local build: ${duration(Date.now() - startedAt)}`);
