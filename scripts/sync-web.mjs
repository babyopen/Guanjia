import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'www');
const itemsToCopy = ['index.html', 'manifest.json', 'css', 'js', 'vendor'];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const item of itemsToCopy) {
  const src = path.join(rootDir, item);
  const dest = path.join(outDir, item);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required web asset: ${item}`);
  }
  fs.cpSync(src, dest, { recursive: true });
}

console.log(`Synced web assets to ${outDir}`);
