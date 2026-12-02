import test from 'node:test';
import assert from 'node:assert/strict';

// Mirror the small parser to keep tests dependency-free.
function parseSseBlock(block) {
  const lines = block.split(/\r?\n/);
  let eventName = '';
  const dataLines = [];
  for (const line of lines) {
    if (line.startsWith(':')) continue;
    if (line.startsWith('event:')) eventName = line.slice(6).trim();
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (eventName !== 'state' || dataLines.length === 0) return null;
  try {
    return JSON.parse(dataLines.join('\n'));
  } catch {
    return null;
  }
}

test('parses a state SSE block', () => {
  const block = 'event: state\ndata: {"updatedAt":"2026-01-01T00:00:00Z","alerts":[],"broadcasts":[]}';
  const state = parseSseBlock(block);
  assert.deepEqual(state, { updatedAt: '2026-01-01T00:00:00Z', alerts: [], broadcasts: [] });
});

test('ignores keepalive and malformed blocks', () => {
  assert.equal(parseSseBlock(': keepalive'), null);
  assert.equal(parseSseBlock('event: state\ndata: {not json}'), null);
  assert.equal(parseSseBlock('data: {"alerts":[],"broadcasts":[],"updatedAt":"x"}'), null);
});
