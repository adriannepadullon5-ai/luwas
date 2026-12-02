import test from 'node:test';
import assert from 'node:assert/strict';
import { matchedSosPhrase, matchesSosPhrase } from '../src/lib/voiceSos';

test('matches supported English help phrases case-insensitively', () => {
  for (const phrase of ['help', 'HELP', 'help me', 'SOS', 'emergency']) {
    assert.equal(matchesSosPhrase(phrase), true, phrase);
  }
});

test('matches Filipino help phrases', () => {
  for (const phrase of ['tulong', 'TULONG!', 'saklolo', 'Tabang']) {
    assert.equal(matchesSosPhrase(phrase), true, phrase);
  }
});

test('ignores punctuation and surrounding words', () => {
  assert.equal(matchesSosPhrase('Please help!'), true);
  assert.equal(matchesSosPhrase('Help, me!!'), true);
  assert.equal(matchesSosPhrase('s.o.s.'), true);
  assert.equal(matchesSosPhrase('may I ask for tulong?'), true);
  assert.equal(matchesSosPhrase('"),'), false);
});

test('requires whole words, so similar words do not trigger an SOS', () => {
  for (const phrase of ['helpful', 'helper', 'helpless', 'sosal', 'emergencyy', 'tulongko']) {
    assert.equal(matchesSosPhrase(phrase), false, phrase);
  }
  assert.equal(matchesSosPhrase(''), false);
  assert.equal(matchesSosPhrase('   ...   '), false);
});

test('returns the canonical phrase so repeat detection can compare like with like', () => {
  assert.equal(matchedSosPhrase('  HELP, me! '), 'help');
  assert.equal(matchedSosPhrase('s.o.s'), 'sos');
  assert.equal(matchedSosPhrase('TULONG!'), 'tulong');
  assert.equal(matchedSosPhrase('a helpful person'), null);
});
