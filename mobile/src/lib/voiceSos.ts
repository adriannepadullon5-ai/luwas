/** Words that must be said clearly to trigger Voice SOS. */
export const SOS_PHRASES = [
  'help',
  'help me',
  'sos',
  'emergency',
  'tulong',
  'saklolo',
  'tabang',
] as const;

function normalize(transcript: string): { words: string[]; compact: string } {
  const plain = transcript
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim();
  const words = plain ? plain.split(/\s+/) : [];
  return { words, compact: words.join('') };
}

/**
 * Returns the canonical phrase that was heard, or null. Punctuation and case are
 * ignored, but whole words are required: "helper" and "helpful" are not a cry for help.
 */
export function matchedSosPhrase(transcript: string): string | null {
  if (typeof transcript !== 'string') return null;
  const { words, compact } = normalize(transcript);
  if (!words.length) return null;

  for (const phrase of SOS_PHRASES) {
    const phraseWords = phrase.split(' ');
    const byWords = words.some((_, index) =>
      phraseWords.every((word, offset) => words[index + offset] === word),
    );
    // Also catch recognisers that emit "s.o.s" instead of "sos".
    const byCompact = compact === phraseWords.join('');
    if (byWords || byCompact) return phrase;
  }
  return null;
}

export function matchesSosPhrase(transcript: string): boolean {
  return matchedSosPhrase(transcript) !== null;
}
