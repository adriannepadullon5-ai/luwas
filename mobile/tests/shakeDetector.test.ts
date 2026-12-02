import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createShakeDetector } from '../src/lib/shakeDetector';

const REST = { x: 0, y: 0, z: 1 }; // phone lying still: 1 g
const HARD = { x: 2.5, y: 0.5, z: 1 }; // sharp movement: well over 1 g from rest

test('a phone at rest never triggers', () => {
  const feed = createShakeDetector();
  for (let t = 0; t < 60_000; t += 90) assert.equal(feed(REST, t), false);
});

test('walking-level movement does not trigger', () => {
  const feed = createShakeDetector();
  const walking = { x: 0.3, y: 0.4, z: 1.2 };
  for (let t = 0; t < 30_000; t += 90) assert.equal(feed(walking, t), false);
});

test('one or two hard movements are not enough', () => {
  const feed = createShakeDetector();
  assert.equal(feed(HARD, 1_000), false);
  assert.equal(feed(HARD, 1_090), false);
  assert.equal(feed(REST, 1_180), false);
});

test('three hard movements inside the window trigger exactly once', () => {
  const feed = createShakeDetector();
  assert.equal(feed(HARD, 1_000), false);
  assert.equal(feed(HARD, 1_180), false);
  assert.equal(feed(HARD, 1_360), true);
});

test('three movements spread over more than the window do not trigger', () => {
  const feed = createShakeDetector();
  assert.equal(feed(HARD, 1_000), false);
  assert.equal(feed(HARD, 2_000), false);
  assert.equal(feed(HARD, 3_000), false);
});

test('cooldown stops a continued shake from sending repeat alerts', () => {
  const feed = createShakeDetector();
  let triggers = 0;
  // Shake continuously for 4 seconds.
  for (let t = 1_000; t < 5_000; t += 90) if (feed(HARD, t)) triggers += 1;
  assert.equal(triggers, 1);
});

test('after the cooldown a new shake triggers again', () => {
  const feed = createShakeDetector();
  feed(HARD, 1_000);
  feed(HARD, 1_090);
  assert.equal(feed(HARD, 1_180), true);
  feed(HARD, 7_000);
  feed(HARD, 7_090);
  assert.equal(feed(HARD, 7_180), true);
});

test('gentle drops below the threshold are ignored even if frequent', () => {
  const feed = createShakeDetector();
  const bump = { x: 0.9, y: 0.9, z: 1.3 }; // ~1.8 g, excess < 1.15
  for (let t = 0; t < 10_000; t += 90) assert.equal(feed(bump, t), false);
});
