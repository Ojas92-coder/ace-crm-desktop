const { app, BrowserWindow, shell, ipcMain, Notification } = require('electron');
const path = require('path');

const isDev = !app.isPackaged;
let mainWindow = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    title: 'Ace OS — Operations & Client Management',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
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
}

ipcMain.on('ace:notify', (_event, payload = {}) => {
  if (!Notification.isSupported()) return;
  const notif = new Notification({
    title: String(payload.title || 'Ace OS'),
    body: String(payload.body || ''),
  });
  notif.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (payload.route) {
        mainWindow.webContents.send('ace:notification-click', {
          id: payload.id || null,
          route: payload.route,
        });
      }
    }
  });
  notif.show();
});

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('in.acemarketing.aceos');
  }
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
