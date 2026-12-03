#!/usr/bin/env node
// Dependency-free dev runner: starts the API and web dev servers together.
// Cross-platform (no shell-specific syntax); Ctrl+C stops both.
import { spawn } from 'node:child_process';

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const targets = [
  { name: 'api', script: 'dev:api' },
  { name: 'web', script: 'dev:web' },
];

let shuttingDown = false;
const children = [];

function prefixStream(stream, name, out) {
  let buffer = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) out.write(`[${name}] ${line}\n`);
  });
  stream.on('end', () => {
    if (buffer.length > 0) out.write(`[${name}] ${buffer}\n`);
  });
}

function shutdown(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null && !child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(exitCode), 300).unref();
}

for (const { name, script } of targets) {
  const child = spawn(npmBin, ['run', script], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
    env: process.env,
  });
  children.push(child);
  prefixStream(child.stdout, name, process.stdout);
  prefixStream(child.stderr, name, process.stderr);
  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    console.log(`[${name}] exited (${signal ?? code})`);
    shutdown(code ?? 1);
  });
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
