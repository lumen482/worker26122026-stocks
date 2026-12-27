// Sandbox entrypoint for predicted-stocks-week-01 (program/v1, Node 22, stdlib only).
// Copies PREDICTED.json from the repository root (/bot) to /output/PREDICTED.json.
// Live trading runs on the entrant's own machine using node/bot.mjs (EMA momentum);
// this sandbox runs offline with no network and env_secrets: false.

import { copyFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(OUTPUT_DIR, { recursive: true });
const source = join(BOT_DIR, 'PREDICTED.json');
if (!existsSync(source)) {
  console.error(`PREDICTED.json not found at ${source}`);
  process.exit(1);
}
const bound = JSON.parse(readFileSync(source, 'utf8'));
copyFileSync(source, join(OUTPUT_DIR, 'PREDICTED.json'));
console.log(`PREDICTED.json copied to /output/PREDICTED.json (agent ${bound.handle}, bind order ${bound.order?.id ?? 'n/a'})`);