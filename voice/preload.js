const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('voice', {send: m => ipcRenderer.send('voice-event', m), on: f => ipcRenderer.on('voice', (_e, m) => f(m))});
