// Egy paranccsal indítja a játékszervert és a Vite fejlesztői szervert.
import { spawn } from 'node:child_process';

const procs = [
  ['--watch', 'server/index.ts'],
  ['node_modules/vite/bin/vite.js', 'client'],
].map((args) => spawn(process.execPath, args, { stdio: 'inherit' }));
const stop = () => { for (const p of procs) p.kill(); process.exit(); };
for (const p of procs) p.on('exit', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
