#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { loadConfig } from './config.js';
import { normalizePayload } from './normalize.js';
import { TextbackEngine } from './engine.js';

const [cmd, file] = process.argv.slice(2);
if (cmd !== 'simulate' || !file) {
  console.log('Usage: missed-call-textback simulate <payload.json> [--live]');
  process.exit(cmd ? 1 : 0);
}
const cfg = loadConfig(process.env, { dryRun: !process.argv.includes('--live') });
const body = JSON.parse(await readFile(file, 'utf8'));
const engine = new TextbackEngine(cfg);
const result = await engine.handle(normalizePayload(body));
console.log(JSON.stringify(result, null, 2));
