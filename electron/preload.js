const { contextBridge, ipcRenderer } = require('electron');
const os = require('os');

const deviceFingerprint = `${os.hostname()}-${os.platform()}-${os.arch()}`;
let appVersion = '1.0.0';
try {
  appVersion = ipcRenderer.sendSync('ace:get-version') || '1.0.0';
} catch {
  appVersion = '1.0.0';
}

contextBridge.exposeInMainWorld('aceDesktop', {
  platform: process.platform,
  appVersion,
  deviceFingerprint,
  deviceLabel: `${os.hostname()} (${os.platform()})`,
  refocusWindow: () => ipcRenderer.send('ace:focus-webcontents'),
  notify: (title, body, route = '', id = null) => ipcRenderer.send('ace:notify', { title, body, route, id }),
  onNotificationClick: (callback) => {
    const listener = (_event, data) => callback && callback(data);
    ipcRenderer.on('ace:notification-click', listener);
    return () => ipcRenderer.removeListener('ace:notification-click', listener);
  },
  installAppUpdate: (payload) => ipcRenderer.invoke('ace:install-update', payload),
  onUpdateProgress: (callback) => {
    const listener = (_event, data) => callback && callback(data);
    ipcRenderer.on('ace:update-progress', listener);
    return () => ipcRenderer.removeListener('ace:update-progress', listener);
  },
});
