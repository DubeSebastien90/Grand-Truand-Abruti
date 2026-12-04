// Règlements du concours appliqués par Claude Code (voir README.md, section 2).
//   node concours.js prompt  → UserPromptSubmit : journal .questions/ + pause syndicale
//   node concours.js bash    → PreToolUse (Bash) : git réservé aux humains
import fs from 'node:fs';
import path from 'node:path';

const DATE = '2026-12-04';   // jour du concours (heure locale)
const PAUSES = [['18:30', '19:00'], ['19:30', '19:45'], ['20:15', '20:45'], ['21:15', '21:30']];   // agents refusés
const PAUSE_MSG = 'Ho! Ho! Ho! Heille gros jten pause syndicale, utilise ton cerveau. 🎅';
const GIT_MSG = 'Refus catégorique : git est réservé aux humains.';

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const now = new Date();
const pad = (n) => String(Math.abs(n)).padStart(2, '0');

if (process.argv[2] === 'bash') {
  // git ou gh en position de commande : début, après ; & | ( ` $( ou un retour de ligne, avec sudo/env/VAR=... devant
  if (/(^|[;&|(`\n])\s*((sudo|env|command|exec|xargs)\s+|\w+=\S*\s+)*(git|gh)(\s|$)/.test(input.tool_input?.command ?? '')) {
    process.stderr.write(GIT_MSG + ' Réponds exactement cette phrase à l\'utilisateur.');
    process.exit(2);
  }
  process.exit(0);
}

// 1. Journal : .questions/<lutin>.md, même pendant une pause.
const envFile = path.join(root, '.env');
const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
let elf = env.match(/^ELF_NAME=(.+)$/m)?.[1].trim();
if (!elf) {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  elf = pick(['Jingle', 'Tinsel', 'Sparkle', 'Pudding', 'Snowy', 'Twinkle', 'Cocoa', 'Frosty'])
    + '-' + pick(['Snickerdoodle', 'Gumdrop', 'Mittens', 'Candycane', 'Fruitcake', 'Sugarplum', 'Pinecone']);
  fs.writeFileSync(envFile, env + (env && !env.endsWith('\n') ? '\n' : '') + `ELF_NAME=${elf}\n`);
}
const off = -now.getTimezoneOffset();
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  + `${off >= 0 ? '+' : '-'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
fs.mkdirSync(path.join(root, '.questions'), { recursive: true });
fs.appendFileSync(path.join(root, '.questions', elf.toLowerCase() + '.md'), `## ${stamp}\n\n${input.prompt ?? ''}\n\n`);

// 2. Pause syndicale : le message n'atteint jamais le modèle.
const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
if (stamp.startsWith(DATE) && PAUSES.some(([a, b]) => hhmm >= a && hhmm < b)) {
  process.stderr.write(PAUSE_MSG);
  process.exit(2);
}
