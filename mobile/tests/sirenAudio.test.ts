import assert from 'node:assert/strict';
import { before, beforeEach, mock, test } from 'node:test';

const starts: boolean[] = [];
let stops = 0;

mock.module('../modules/alarm-player', {
  defaultExport: {
    start: async (raiseAlarmVolume: boolean) => {
      starts.push(raiseAlarmVolume);
    },
    stop: () => {
      stops += 1;
    },
  },
});

type SirenApi = typeof import('../src/lib/sirenAudio.android');
let siren: SirenApi;

before(async () => {
  siren = await import('../src/lib/sirenAudio.android');
});

beforeEach(() => {
  starts.length = 0;
  stops = 0;
});

test('Android siren starts on the alarm stream with the raise-volume option', async () => {
  await siren.startSiren({ raiseAlarmVolume: true });
  assert.deepEqual(starts, [true]);
});

test('stopSiren delegates to native stop, which releases and restores the alarm volume', () => {
  siren.stopSiren();
  assert.equal(stops, 1);
});

test('the raise-volume setting can be turned off', async () => {
  await siren.startSiren({ raiseAlarmVolume: false });
  assert.deepEqual(starts, [false]);
});
