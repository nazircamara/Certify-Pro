# CertifyPro Electron App

 This repository was prepared to run as an offline desktop app using Electron and to produce installers using `electron-builder`.
 
 Setup & usage
 
 1. Install dependencies:
 
 ```bash
 npm install
 ```
 
 2. Copy your `icon.ico` into the project root (next to `index.html`). Then run:
 
 ```bash
 npm run prepare-icon
 ```
 
 3. Start the app for development:
 
 ```bash
 npm start
 ```
 
4. Build distributables (Windows/macOS/Linux):

```bash
# Windows (from Windows machine):
npm run dist:win

# macOS (from macOS machine):
npm run dist:mac

# Linux (from Linux machine):
npm run dist:linux
```

Notes
- The packager expects the icon at `build/icon.ico`. The `prepare-icon` script will copy `./icon.ico` to `./build/icon.ico`.
- For macOS app icons provide `icon.icns` under `build/` (electron-builder does not generate .icns automatically).
- Replace `icon.ico` / `icon.icns` with your provided icon files before building.
- Fonts: local fonts are included in `fonts/`. If you prefer different fonts, add TTF/WOFF files into `fonts/` and declare them in `fonts/fonts.css`.
- Building macOS apps requires running the build on macOS; building Windows installers is easiest on Windows.
- The repository includes `vendor/` and `fonts/` for fully offline operation; `npm install` still requires internet unless you vendor node_modules.

Quick run (development):

```bash
npm install
npm start
```

Quick build (create installers):

```bash
npm install --production
npm run dist
```
