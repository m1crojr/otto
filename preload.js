const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  stats: () => ipcRenderer.invoke('stats'),
  widget: () => ipcRenderer.send('widget'),
  restore: () => ipcRenderer.send('restore'),
  widgetState: s => ipcRenderer.send('widget-state', s),
  onWidgetState: f => ipcRenderer.on('widget-state', (_e, s) => f(s)),
  dragStart: () => ipcRenderer.send('drag-start'),
  dragMove: () => ipcRenderer.send('drag-move'),
  dragEnd: () => ipcRenderer.send('drag-end'),
  claudeStatus: () => ipcRenderer.invoke('claude-status'),
  claudeLogin: () => ipcRenderer.send('claude-login'),
  run: t => ipcRenderer.send('run', t),
  answer: a => ipcRenderer.send('answer', a),
  stop: id => ipcRenderer.send('stop', id),
  onTask: f => ipcRenderer.on('task', (_e, m) => f(m)),
  talk: m => ipcRenderer.send('talk', m),
  onTalk: f => ipcRenderer.on('talk', (_e, m) => f(m)),
  voice: m => ipcRenderer.send('voice', m),
  onVoice: f => ipcRenderer.on('voice-event', (_e, m) => f(m)),
  openFolder: () => ipcRenderer.send('open-folder')
});
