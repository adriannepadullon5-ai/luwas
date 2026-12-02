import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { ConfigContext } from 'expo/config';
import appConfig from '../app.config';

function contextFor(projectRoot: string): ConfigContext {
  return {
    projectRoot,
    staticConfigPath: null,
    packageJsonPath: null,
    config: {
      name: 'Luwas',
      slug: 'luwas',
      extra: { eas: { projectId: 'test-project' } },
    },
  };
}

function withPushSetting<T>(value: string | undefined, run: () => T): T {
  const previous = process.env.LUWAS_REQUIRE_PUSH;
  if (value === undefined) delete process.env.LUWAS_REQUIRE_PUSH;
  else process.env.LUWAS_REQUIRE_PUSH = value;
  try {
    return run();
  } finally {
    if (previous === undefined) delete process.env.LUWAS_REQUIRE_PUSH;
    else process.env.LUWAS_REQUIRE_PUSH = previous;
  }
}

test('push-required local builds fail clearly when google-services.json is missing', () => {
  const projectRoot = mkdtempSync(path.join(tmpdir(), 'luwas-config-'));
  try {
    withPushSetting(undefined, () => {
      assert.throws(
        () => appConfig(contextFor(projectRoot)),
        /Push notifications require \.\/google-services\.json/,
      );
    });
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});

test('LUWAS_REQUIRE_PUSH=false omits the Firebase file even when it exists', () => {
  const projectRoot = mkdtempSync(path.join(tmpdir(), 'luwas-config-'));
  try {
    writeFileSync(path.join(projectRoot, 'google-services.json'), '{}');
    const config = withPushSetting('false', () => appConfig(contextFor(projectRoot)));
    assert.equal(config.android?.googleServicesFile, undefined);
    assert.equal(config.extra?.pushConfigured, false);
  } finally {
    rmSync(projectRoot, { recursive: true, force: true });
  }
});
