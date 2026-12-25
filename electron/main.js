const { app, BrowserWindow, shell, ipcMain, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');

const isDev = !app.isPackaged;
let mainWindow = null;
let tray = null;
let isQuitting = false;

// 16x16 indigo PNG icon for Windows System Tray background mode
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
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: 'Ace OS — Operations & Client Management',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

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
}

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
    const iconPath = path.join(__dirname, 'icon.png');
    const icon = nativeImage.createFromPath(iconPath);
    tray = new Tray(icon.isEmpty() ? nativeImage.createFromDataURL(TRAY_ICON_DATA_URL) : icon);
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
