import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Generates the Luwas emergency siren. It is synthesized here (two plain sine
 * tones with click-free fades), so it is royalty-free and reproducible:
 *   node scripts/generate-siren.mjs
 */
const sampleRate = 22_050;
const seconds = 2;
const total = sampleRate * seconds;
const samples = Buffer.alloc(total * 2);

for (let i = 0; i < total; i += 1) {
  const t = i / sampleRate;
  const halfSecond = (t % 0.5) / 0.5;
  const frequency = Math.floor(t * 2) % 2 === 0 ? 880 : 660;
  const envelope = Math.min(1, halfSecond * 8, (1 - halfSecond) * 8);
  const value = Math.sin(2 * Math.PI * frequency * t) * envelope * 0.9;
  samples.writeInt16LE(Math.round(value * 32_767), i * 2);
}

const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + samples.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(sampleRate, 24);
header.writeUInt32LE(sampleRate * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(samples.length, 40);

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/siren.wav');
fs.writeFileSync(out, Buffer.concat([header, samples]));
console.log(`Wrote ${out}`);
