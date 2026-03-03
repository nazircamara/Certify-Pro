// Disable Electron security warnings only in development/debug environments
if (process.env.NODE_ENV === 'development' || process.env.DEBUG) {
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
}
const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 1024,
    height: 768,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    },
    icon: path.join(__dirname, 'build', 'icon.ico')
  });

  win.loadFile(path.join(__dirname, 'index.html'));
  // Only open DevTools automatically when running in development mode
  try {
    if (process.env.NODE_ENV === 'development' || process.env.DEBUG) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  } catch (e) {
    // ignore if it fails in packaged environments
  }

  // Forward renderer console messages to the main process terminal
  win.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
