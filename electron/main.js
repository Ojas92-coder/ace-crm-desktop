const { app, BrowserWindow, shell, ipcMain, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');

const isDev = !app.isPackaged;
let mainWindow = null;
let tray = null;
let isQuitting = false;

if (isDev) {
  const devCacheRoot = path.resolve(
    process.env.ACE_CRM_ELECTRON_CACHE || path.join(__dirname, '..', '..', '.electron-cache', 'ace-crm-desktop')
  );
  try {
    const diskCachePath = path.join(devCacheRoot, 'Cache');
    const gpuCachePath = path.join(devCacheRoot, 'GPUCache');
    fs.mkdirSync(diskCachePath, { recursive: true });
    fs.mkdirSync(gpuCachePath, { recursive: true });
    app.setPath('cache', diskCachePath);
    app.commandLine.appendSwitch('disk-cache-dir', diskCachePath);
    app.commandLine.appendSwitch('gpu-disk-cache-dir', gpuCachePath);
  } catch (error) {
    console.warn('[ElectronDevCacheWarning]', error.message);
  }
}

const APP_ICON_PATH = path.join(
  __dirname,
  '..',
  'build',
  process.platform === 'win32' ? 'icon.ico' : 'icon.png'
);
const APP_PNG_ICON_PATH = path.join(__dirname, '..', 'build', 'icon.png');

// Fallback 16x16 indigo PNG icon for Windows System Tray background mode
const TRAY_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAWklEQVR42mNgGDbgP3L4z8DAwMDAxMDAwMTAxMjIyMDAxMDEwMTExMjIwMTExMjIwMTExMjIwMTExMjIwMTExMjIwMTExMjIwMTExMjIwMTExMjIwMTExMjIAADE8Q31V4fG0AAAAABJRU5ErkJggg==';

function showMainWindow() {
  if (!mainWindow) {
    createMainWindow();
    return;
  }
  if (!mainWindow.isVisible()) mainWindow.show();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
  if (!mainWindow.isDestroyed()) mainWindow.webContents.focus();
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: 'Ace OS — Ace Marketing Solutions',
    icon: APP_ICON_PATH,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  if (process.platform === 'win32') {
    const winIcon = nativeImage.createFromPath(APP_ICON_PATH);
    if (!winIcon.isEmpty()) mainWindow.setIcon(winIcon);
  }

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Keep running in System Tray when user closes the window so device push notifications still arrive
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('focus', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.focus();
    }
  });

  mainWindow.on('show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.focus();
      mainWindow.webContents.focus();
    }
  });
}

ipcMain.on('ace:focus-webcontents', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.webContents.focus();
  }
});

ipcMain.on('ace:get-version', (event) => {
  event.returnValue = app.getVersion();
});

ipcMain.handle('ace:install-update', async (_event, payload = {}) => {
  const { downloadUrl, fileName } = payload;
  if (!downloadUrl) throw new Error('Download URL is required');
  const safeName = String(fileName || 'Ace-OS-Setup.exe').replace(/[^a-zA-Z0-9._-]/g, '_');
  const destPath = path.join(app.getPath('temp'), `${Date.now()}-${safeName}`);

  const sendProgress = (data) => {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('ace:update-progress', data);
      }
    } catch {}
  };

  sendProgress({ status: 'downloading', pct: 0 });

  await new Promise((resolve, reject) => {
    const doRequest = (targetUrl, redirects = 0) => {
      if (redirects > 5) return reject(new Error('Too many redirects'));
      const client = targetUrl.startsWith('https') ? https : http;
      const req = client.get(targetUrl, (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
          res.resume();
          return doRequest(res.headers.location, redirects + 1);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Download failed with HTTP ${res.statusCode}`));
        }
        const totalBytes = Number(res.headers['content-length'] || 0);
        let downloadedBytes = 0;
        const fileStream = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          downloadedBytes += chunk.length;
          const pct = totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 50;
          sendProgress({ status: 'downloading', pct, downloadedBytes, totalBytes });
        });
        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(() => resolve());
        });
        fileStream.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      });
      req.on('error', reject);
    };
    doRequest(String(downloadUrl));
  });

  sendProgress({ status: 'installing', pct: 100 });

  try {
    const child = spawn(destPath, [], { detached: true, stdio: 'ignore' });
    child.unref();
  } catch {
    await shell.openPath(destPath);
  }

  setTimeout(() => {
    isQuitting = true;
    app.quit();
  }, 1200);

  return { ok: true, filePath: destPath };
});

ipcMain.on('ace:notify', (_event, payload = {}) => {
  if (!Notification.isSupported()) return;
  const notif = new Notification({
    title: String(payload.title || 'Ace OS'),
    body: String(payload.body || ''),
  });
  notif.on('click', () => {
    showMainWindow();
    if (mainWindow && payload.route) {
      mainWindow.webContents.send('ace:notification-click', {
        id: payload.id || null,
        route: payload.route,
      });
    }
  });
  notif.show();
});

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('in.acemarketing.aceos');
  }
  createMainWindow();

  try {
    const loadedIcon = nativeImage.createFromPath(APP_PNG_ICON_PATH);
    const icon = !loadedIcon.isEmpty()
      ? loadedIcon.resize({ width: 16, height: 16 })
      : nativeImage.createFromDataURL(TRAY_ICON_DATA_URL);
    tray = new Tray(icon);
    tray.setToolTip('Ace OS — Running in background for live notifications');
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Open Ace OS', click: () => showMainWindow() },
      { type: 'separator' },
      {
        label: 'Quit Ace OS',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(contextMenu);
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
  } catch {
    // Ignore tray init errors on unsupported environments
  }

  app.on('activate', () => {
    showMainWindow();
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (isQuitting && process.platform !== 'darwin') {
    app.quit();
  }
});
