#!/usr/bin/env node
// Maintain the content fingerprint in PROJECT_MEMORY.md.
// The token is a cache key for AI sessions, not a secret.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const memoryPath = path.resolve(import.meta.dirname, '../PROJECT_MEMORY.md');
const tokenLine = /^memory_token:[^\n]*$/m;
const storedToken = /^memory_token:\s*['"]?([^'"\s]+)['"]?\s*$/m;

const content = await readFile(memoryPath, 'utf8');

if (!tokenLine.test(content)) {
  throw new Error(`No memory_token line found in ${memoryPath}`);
}

// Normalize the token line before hashing so the hash is stable.
const normalized = content.replace(tokenLine, 'memory_token:');
const token = `sha256:${createHash('sha256').update(normalized).digest('hex').slice(0, 16)}`;

if (process.argv.includes('--check')) {
  const current = content.match(storedToken)?.[1];
  if (current !== token) {
    console.error(`Memory token is stale. Expected ${token}, found ${current ?? 'none'}.`);
    console.error('Run: npm run memory:update');
    process.exitCode = 1;
  } else {
    console.log(`Memory token OK: ${token}`);
  }
} else {
  const updated = content.replace(tokenLine, `memory_token: ${token}`);
  await writeFile(memoryPath, updated);
  console.log(`Memory token updated: ${token}`);
}
