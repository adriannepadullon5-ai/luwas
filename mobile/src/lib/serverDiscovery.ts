import * as Network from 'expo-network';
import { DEMO_ENABLED } from './config';
import { isAllowedServerUrl, normalizeServerUrl } from './api';

export const SERVER_HEALTH_PATH = '/api/health';
export const DISCOVERY_PORT = 8787;
export const SCAN_CONCURRENCY = 30;
export const SCAN_TIMEOUT_MS = 700;
export const SCAN_MAX_HOSTS = 254;

export type ServerDiscoverySource = 'saved' | 'build-default' | 'scan' | 'manual';
export type ServerDiscoveryStatus = 'found' | 'unavailable';

export interface ServerDiscoveryResult {
  status: ServerDiscoveryStatus;
  url: string | null;
  source: ServerDiscoverySource;
}

export type LocalServerScanStatus = 'searching' | 'found' | 'not-found' | 'cancelled';

export interface LocalServerScanResult {
  status: LocalServerScanStatus;
  url: string | null;
  checkedCount: number;
}

export interface LocalServerScanOptions {
  signal?: AbortSignal;
  onStatus?: (status: LocalServerScanStatus, checkedCount: number) => void;
  getIpAddress?: () => Promise<string>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  concurrency?: number;
  maxHosts?: number;
  demoEnabled?: boolean;
}

export interface FindServerOptions {
  savedServerUrl: string;
  configuredServerUrl?: string;
  manualServerUrl?: string;
  demoEnabled?: boolean;
  signal?: AbortSignal;
  getIpAddress?: () => Promise<string>;
  fetchImpl?: typeof fetch;
  onScanStatus?: (status: LocalServerScanStatus, checkedCount: number) => void;
}

function shouldScanLocalNetwork(input: { demoEnabled?: boolean }): boolean {
  return input.demoEnabled ?? DEMO_ENABLED;
}

/** All host addresses in the phone's /24 except the phone itself. */
export function localNetworkHosts(ip: string, count = SCAN_MAX_HOSTS): string[] {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || !parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    return [];
  }
  const base = `${parts[0]}.${parts[1]}.${parts[2]}.`;
  const ownHost = parts[3];
  const hosts: string[] = [];
  for (let host = 1; host <= 255 && hosts.length < count; host += 1) {
    if (host === ownHost) continue;
    hosts.push(`${base}${host}`);
  }
  return hosts;
}

async function healthCheck(
  url: string,
  options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {},
): Promise<boolean> {
  const normalized = normalizeServerUrl(url);
  if (!normalized || !isAllowedServerUrl(normalized)) return false;

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);
  try {
    const response = await options.fetchImpl?.(`${normalized}${SERVER_HEALTH_PATH}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response?.ok) return false;
    const body = (await response.json()) as { ok?: boolean; service?: string };
    return body?.ok === true && body?.service === 'luwas-sync';
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener?.('abort', onAbort);
  }
}

export async function scanLocalServer(options: LocalServerScanOptions = {}): Promise<LocalServerScanResult> {
  let result: LocalServerScanResult = { status: 'not-found', url: null, checkedCount: 0 };
  let settled = false;

  const finish = (value: LocalServerScanResult) => {
    if (settled) return;
    settled = true;
    result = value;
  };

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? SCAN_TIMEOUT_MS);

  const getIpAddress = options.getIpAddress ?? Network.getIpAddressAsync;
  const scan = async () => {
    if (!shouldScanLocalNetwork({ demoEnabled: options.demoEnabled })) {
      finish({ status: 'not-found', url: null, checkedCount: 0 });
      return;
    }

    const ip = await getIpAddress();
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
      finish({ status: 'not-found', url: null, checkedCount: 0 });
      return;
    }

    const hosts = localNetworkHosts(ip, options.maxHosts);
    const workerCount = Math.min(options.concurrency ?? SCAN_CONCURRENCY, Math.max(hosts.length, 1));
    const workers = Array.from({ length: workerCount }, async () => {
      let index = 0;
      let checkedCount = 0;
      while (index < hosts.length) {
        if (controller.signal.aborted) {
          finish({ status: 'cancelled', url: null, checkedCount });
          return;
        }
        const host = hosts[index];
        index += 1;
        const reachable = await healthCheck(`http://${host}:${DISCOVERY_PORT}`, {
          signal: controller.signal,
          fetchImpl: options.fetchImpl,
        });
        checkedCount += 1;
        options.onStatus?.('searching', checkedCount);
        if (controller.signal.aborted) {
          finish({ status: 'cancelled', url: null, checkedCount });
          return;
        }
        if (reachable) {
          const url = `http://${host}:${DISCOVERY_PORT}`;
          finish({ status: 'found', url, checkedCount });
          return;
        }
      }
      if (!controller.signal.aborted) {
        finish({ status: 'not-found', url: null, checkedCount });
      }
    });

    await Promise.all(workers);
    if (controller.signal.aborted && !settled) {
      finish({ status: 'cancelled', url: null, checkedCount: 0 });
    }
    if (!settled) {
      finish({ status: 'not-found', url: null, checkedCount: 0 });
    }
  };

  try {
    await scan();
  } catch {
    if (!settled) finish({ status: 'not-found', url: null, checkedCount: 0 });
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener?.('abort', onAbort);
  }

  return result;
}

export async function findServerForLiveLogin(options: FindServerOptions): Promise<ServerDiscoveryResult> {
  const saved = options.savedServerUrl.trim();
  const configured = (options.configuredServerUrl ?? '').trim();
  const manual = (options.manualServerUrl ?? '').trim();
  const healthOptions = { signal: options.signal, fetchImpl: options.fetchImpl };

  if (saved) {
    const savedReachable = await healthCheck(saved, healthOptions);
    if (savedReachable) {
      return { status: 'found', url: normalizeServerUrl(saved), source: 'saved' };
    }
  }

  if (configured && configured !== saved) {
    const configuredReachable = await healthCheck(configured, healthOptions);
    if (configuredReachable) {
      return { status: 'found', url: normalizeServerUrl(configured), source: 'build-default' };
    }
  }

  const scan = await scanLocalServer({
    signal: options.signal,
    fetchImpl: options.fetchImpl,
    getIpAddress: options.getIpAddress,
    onStatus: options.onScanStatus,
    demoEnabled: options.demoEnabled,
  });
  if (scan.status === 'found' && scan.url) {
    return { status: 'found', url: scan.url, source: 'scan' };
  }

  if (manual) {
    const manualReachable = await healthCheck(manual, healthOptions);
    if (manualReachable) {
      return { status: 'found', url: normalizeServerUrl(manual), source: 'manual' };
    }
  }

  return { status: 'unavailable', url: null, source: 'manual' };
}
