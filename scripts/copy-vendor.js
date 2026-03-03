const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const vendorDir = path.join(projectRoot, 'vendor');
if (!fs.existsSync(vendorDir)) fs.mkdirSync(vendorDir, { recursive: true });

const copies = [
  {
    from: path.join(projectRoot, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js'),
    to: path.join(vendorDir, 'xlsx.full.min.js')
  },
  {
    from: path.join(projectRoot, 'node_modules', 'jspdf', 'dist', 'jspdf.umd.min.js'),
    to: path.join(vendorDir, 'jspdf.umd.min.js')
  }
];

copies.forEach(({from, to}) => {
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, to);
    console.log(`Copied ${path.basename(from)} to vendor/`);
  } else {
    console.warn(`Missing source file: ${from}`);
  }
});

console.log('Vendor copy complete.');
