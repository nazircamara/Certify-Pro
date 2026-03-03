/* download-fonts.js — removed

This one-off script was used to download Google Fonts into ./fonts/ during setup.
Local font files are already present in ./fonts/. The script is no longer necessary and
its content has been removed to keep the repository clean. You can safely delete this
file if you prefer.
*/

module.exports = {};

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetch(res.headers.location));
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(body));
    }).on('error', reject);
  });
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (res) => {
      if (res.statusCode !== 200) return reject(new Error('Failed to download ' + url + ' status ' + res.statusCode));
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
    }).on('error', (err) => {
      fs.unlink(dest, () => reject(err));
    });
  });
}

(async () => {
  try {
    console.log('Fetching Google Fonts CSS...');
    const css = await fetch(googleCssUrl);
    // find all font URLs (any remote font file)
    const urlRegex = /url\((https:\/\/[^)]+)\)/g;
    const matches = new Set();
    let m;
    while ((m = urlRegex.exec(css)) !== null) matches.add(m[1]);

    const mapping = {}; // remote -> local filename
    for (const url of matches) {
      const filename = path.basename(new URL(url).pathname);
      const dest = path.join(fontsDir, filename);
      console.log('Downloading', filename);
      await downloadFile(url, dest);
      mapping[url] = filename;
    }

    // Replace remote urls in css with local relative paths and write to fonts/fonts.css
    let localCss = css.replace(/url\((https:\/\/[^)]+)\)/g, (m, p1) => {
      const fname = mapping[p1];
      if (fname) return `url('./${fname}')`;
      return m;
    });

    // Save to fonts/fonts.css (prepend notice)
    const header = '/* Auto-downloaded Google Fonts css - local copy */\n';
    fs.writeFileSync(path.join(fontsDir, 'fonts.css'), header + localCss, 'utf8');
    console.log('Fonts downloaded and fonts/fonts.css written.');
  } catch (e) {
    console.error('Error downloading fonts:', e);
    process.exit(1);
  }
})();
