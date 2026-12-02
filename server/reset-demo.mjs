#!/usr/bin/env node
/**
 * Back up server/data.json to a dated file, then clear it so the next start
 * reseeds the demo state. The original is never deleted without a backup.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = process.env.LUWAS_DATA_DIR
  ? path.resolve(process.env.LUWAS_DATA_DIR)
  : path.dirname(fileURLToPath(import.meta.url));
const dataFile = path.join(dir, 'data.json');

if (!fs.existsSync(dataFile)) {
  console.log(`No data file at ${dataFile}; nothing to reset.`);
  process.exit(0);
}

const stamp = new Date().toISOString().slice(0, 10);
let backup = `${dataFile}.${stamp}.bak`;
if (fs.existsSync(backup)) {
  backup = `${dataFile}.${stamp}-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.bak`;
}
fs.copyFileSync(dataFile, backup);
fs.rmSync(dataFile);
console.log(`Backed up to ${backup}`);
console.log('data.json cleared; the next server start will reseed the demo data.');
