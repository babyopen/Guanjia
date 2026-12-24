import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const androidDir = path.join(process.cwd(), 'capacitor-android');
if (!fs.existsSync(androidDir)) {
  console.log('Adding Capacitor Android platform in capacitor-android/ ...');
  execSync('npx cap add android', { stdio: 'inherit' });
} else {
  console.log('capacitor-android/ already exists, skipping cap add.');
}
