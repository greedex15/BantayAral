import { readdir, readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

const forbiddenVariable = /(?:API[_-]?KEY|SECRET|PRIVATE|PASSWORD|DATABASE|JWT|HMAC|CLIENT_SECRET|ACCESS_TOKEN|SERVICE[_-]?ROLE)/i;
const clientRoots = ['src', 'public', 'dist'];
const clientFiles = ['index.html', 'vite.config.ts'];
const textExtensions = new Set(['.html', '.js', '.json', '.mjs', '.svg', '.ts', '.tsx', '.txt', '.webmanifest']);
const findings = [];

for (const key of Object.keys(process.env)) {
  if (key.startsWith('VITE_') && forbiddenVariable.test(key)) {
    findings.push(`Build environment variable ${key} is not safe for client exposure.`);
  }
}

async function collectFiles(path) {
  let entries;
  try {
    entries = await readdir(path, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const files = [];
  for (const entry of entries) {
    const entryPath = resolve(path, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(entryPath));
    else if (textExtensions.has(extname(entry.name))) files.push(entryPath);
  }
  return files;
}

const files = [
  ...clientFiles.map((file) => resolve(file)),
  ...(await Promise.all(clientRoots.map((root) => collectFiles(resolve(root))))).flat(),
];

for (const file of files) {
  const content = await readFile(file, 'utf8');
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(content)) {
    findings.push(`${file} contains a private-key block.`);
  }
  const unsafeClientVariable = content.match(/\bVITE_[A-Z0-9_]*(?:API[_-]?KEY|SECRET|PRIVATE|PASSWORD|DATABASE|JWT|HMAC|CLIENT_SECRET|ACCESS_TOKEN|SERVICE[_-]?ROLE)[A-Z0-9_]*\b/gi);
  if (unsafeClientVariable) {
    findings.push(`${file} references sensitive client environment variable ${unsafeClientVariable[0]}.`);
  }
  const sensitiveAssignment = content.match(/\b(?:API_KEY|CLIENT_SECRET|JWT_SECRET|HMAC_SECRET|DATABASE_URL|POSTGRES_PASSWORD|TURNSTILE_SECRET_KEY)\b\s*(?::|=)\s*["'`][^"'`\r\n]{8,}/i);
  if (sensitiveAssignment) {
    findings.push(`${file} contains a sensitive server-secret assignment.`);
  }
  const sensitiveBuildReference = content.match(/\b(?:process\.env|import\.meta\.env)\.(?:API_KEY|CLIENT_SECRET|JWT_SECRET|HMAC_SECRET|DATABASE_URL|POSTGRES_PASSWORD|TURNSTILE_SECRET_KEY)\b/i);
  if (sensitiveBuildReference) {
    findings.push(`${file} exposes a server-only secret through client build configuration.`);
  }
}

if (findings.length) {
  console.error(`Client secret audit failed:\n${findings.map((finding) => `- ${finding}`).join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Client secret audit passed (${files.length} client files scanned).`);
}
