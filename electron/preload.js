const { contextBridge, ipcRenderer } = require('electron');
const os = require('os');

const deviceFingerprint = `${os.hostname()}-${os.platform()}-${os.arch()}`;

contextBridge.exposeInMainWorld('aceDesktop', {
  platform: process.platform,
  deviceFingerprint,
  deviceLabel: `${os.hostname()} (${os.platform()})`,
  notify: (title, body, route = '', id = null) => ipcRenderer.send('ace:notify', { title, body, route, id }),
  onNotificationClick: (callback) => {
    const listener = (_event, data) => callback && callback(data);
    ipcRenderer.on('ace:notification-click', listener);
    return () => ipcRenderer.removeListener('ace:notification-click', listener);
  },
});
