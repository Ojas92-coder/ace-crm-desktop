const { contextBridge, ipcRenderer } = require('electron');
const os = require('os');

const deviceFingerprint = `${os.hostname()}-${os.platform()}-${os.arch()}`;

contextBridge.exposeInMainWorld('aceDesktop', {
  platform: process.platform,
  deviceFingerprint,
  deviceLabel: `${os.hostname()} (${os.platform()})`,
  notify: (title, body) => ipcRenderer.send('ace:notify', { title, body }),
});
