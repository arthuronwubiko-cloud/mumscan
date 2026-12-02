const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mumDesktop', {
  isElectron: true,
  platform: process.platform,
  openExternal: (url) => ipcRenderer.invoke('mum:open-external', url),
  readClipboardImage: () => ipcRenderer.invoke('mum:read-clipboard-image'),
  onClipboardScanShortcut: (callback) => {
    if (typeof callback !== 'function') {
      return () => {};
    }
    const listener = () => callback();
    ipcRenderer.on('mum:trigger-clipboard-scan', listener);
    return () => {
      ipcRenderer.removeListener('mum:trigger-clipboard-scan', listener);
    };
  },
});
