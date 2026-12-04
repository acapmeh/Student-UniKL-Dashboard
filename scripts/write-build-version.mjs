import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const buildIdPath = path.join(rootDir, '.next', 'BUILD_ID');
const outDir = path.join(rootDir, 'out');

if (!fs.existsSync(buildIdPath) || !fs.existsSync(outDir)) {
  console.warn('Skipping build version stamp: .next/BUILD_ID or out/ not found.');
  process.exit(0);
}

const buildId = fs.readFileSync(buildIdPath, 'utf8').trim();
const versionPayload = {
  buildId,
  builtAt: new Date().toISOString(),
};

fs.writeFileSync(
  path.join(outDir, 'version.json'),
  `${JSON.stringify(versionPayload, null, 2)}\n`,
  'utf8'
);

const outSwPath = path.join(outDir, 'sw.js');
if (fs.existsSync(outSwPath)) {
  const swContent = fs.readFileSync(outSwPath, 'utf8');
  const stamped = `${swContent.trimEnd()}\n// build-id: ${buildId}\n`;
  fs.writeFileSync(outSwPath, stamped, 'utf8');
}

console.log(`Stamped out/version.json and out/sw.js with buildId=${buildId}`);
