const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const src = path.join(projectRoot, 'icon.ico');
const destDir = path.join(projectRoot, 'build');
const dest = path.join(destDir, 'icon.ico');

if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

if (fs.existsSync(src)) {
  fs.copyFileSync(src, dest);
  console.log('Copied icon.ico to build/icon.ico');
} else {
  console.warn('No icon.ico found at project root. Place your icon at ./icon.ico and re-run `npm run prepare-icon`.');
}
