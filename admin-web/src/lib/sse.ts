import type { SyncState } from '../types';

export function parseSseBlock(block: string): SyncState | null {
  const lines = block.split(/\r?\n/);
  let eventName = '';
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith(':')) continue;
    if (line.startsWith('event:')) eventName = line.slice(6).trim();
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (eventName !== 'state' || dataLines.length === 0) return null;
  try {
    return JSON.parse(dataLines.join('\n')) as SyncState;
  } catch {
    return null;
  }
}
