const {app, BrowserWindow, ipcMain, screen, globalShortcut, dialog, shell, session} = require('electron');
const os = require('node:os'), path = require('node:path'), fs = require('node:fs/promises'), {readFileSync, writeFileSync} = require('node:fs');
const {openVoice} = require('./voice-window.js');
const {createEngine, createTalk, findClaude, status, login, PERSONA} = require('./claude.js');

const ORB = 180;
let win, widget, quitting = false, drag = null, lastCpu = os.cpus();
const SYMBOLS = {office: '#e6f4fa', daily: '#fbf2e4'};
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');

// Always keeps the whole window on the given screen, so it can never get lost
function place(w, area, b) {
  const clamp = (v, lo, hi) => Math.round(Math.max(lo, Math.min(v, hi)));
  const width = Math.min(b.width, area.width), height = Math.min(b.height, area.height);
  w.setBounds({width, height, x: clamp(b.x, area.x, area.x + area.width - width), y: clamp(b.y, area.y, area.y + area.height - height)});
}
function showWidget() {
  const area = screen.getDisplayMatching(widget.getBounds()).workArea;
  place(widget, area, widget.getBounds()); widget.show(); win.hide();
  win.webContents.setBackgroundThrottling(false); // the hidden app still runs the tasks and the widget's mood
}
function summon() {
  if (win.isMinimized()) win.restore();
  win.show(); win.focus(); widget.hide(); win.webContents.setBackgroundThrottling(true);
}

function cpuLoad() {
  const cpus = os.cpus();
  let idle = 0, total = 0;
  cpus.forEach((c, i) => { for (const k in c.times) {
    const d = c.times[k] - lastCpu[i].times[k];
    total += d; if (k === 'idle') idle += d;
  } });
  lastCpu = cpus;
  return total ? Math.round(100 * (1 - idle / total)) : 0;
}

ipcMain.handle('stats', async () => {
  const disk = await fs.statfs(path.parse(os.homedir()).root).catch(() => null);
  return {cpu: cpuLoad(), memUsed: os.totalmem() - os.freemem(), memTotal: os.totalmem(),
    diskUsed: disk && (disk.blocks - disk.bfree) * disk.bsize, diskTotal: disk && disk.blocks * disk.bsize, uptime: os.uptime()};
});
ipcMain.on('widget', showWidget);
ipcMain.on('restore', summon);
ipcMain.on('widget-state', (_e, s) => { widget.webContents.send('widget-state', s); if (SYMBOLS[s.who]) win.setTitleBarOverlay({symbolColor: SYMBOLS[s.who]}); });
ipcMain.on('drag-start', () => { drag = {from: screen.getCursorScreenPoint(), bounds: widget.getBounds()}; });
ipcMain.on('drag-move', () => {
  if (!drag) return;
  const p = screen.getCursorScreenPoint();
  place(widget, screen.getDisplayNearestPoint(p).workArea, {...drag.bounds, x: drag.bounds.x + p.x - drag.from.x, y: drag.bounds.y + p.y - drag.from.y});
});
ipcMain.on('drag-end', () => { drag = null; });

const exe = findClaude();
let engine;
ipcMain.handle('claude-status', () => status(exe));
ipcMain.on('claude-login', () => exe && login(exe));
ipcMain.on('run', (_e, t) => { if (Object.hasOwn(PERSONA, t.persona) && typeof t.text === 'string') engine.run(t); });
ipcMain.on('answer', (_e, a) => engine.answer(a));
ipcMain.on('stop', (_e, id) => engine.stop(id));
const talks = {};
let voiceWin = null;
const isPersona = p => Object.hasOwn(PERSONA, p);
ipcMain.on('talk', (_e, m) => { if (exe && isPersona(m.persona) && typeof m.text === 'string') talks[m.persona].say(m); });
ipcMain.on('voice', (_e, m) => {
  if (m.type === 'listen' && m.on && isPersona(m.persona)) { if (exe) talks[m.persona].warm(m.persona); }
  if (!voiceWin) {
    if (m.type !== 'listen' || !m.on) return;
    voiceWin = openVoice();
    voiceWin.webContents.once('did-finish-load', () => voiceWin?.webContents.send('voice', m));
    voiceWin.webContents.on('render-process-gone', () => { const v = voiceWin; voiceWin = null; v?.destroy(); if (!win.isDestroyed()) win.webContents.send('voice-event', {type: 'error', text: 'Voice stopped unexpectedly. Turn it on again.'}); });
    return;
  }
  voiceWin.webContents.send('voice', m);
});
ipcMain.on('voice-event', (e, m) => { if (e.sender === voiceWin?.webContents && !win.isDestroyed()) win.webContents.send('voice-event', m); });
ipcMain.on('open-folder', async () => { await fs.mkdir(engine.root, {recursive: true}); shell.openPath(engine.root); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => win && summon());
  app.whenReady().then(() => {
    const root = path.join(os.homedir(), 'Otto'); // not Documents: Windows' ransomware protection blocks new apps there
    engine = {root, ...createEngine({exe, root, emit: e => {
      if (win.isDestroyed()) return;
      win.webContents.send('task', e);
      if ((e.type === 'ask' || e.type === 'end') && !win.isFocused()) (win.isVisible() ? win : widget).flashFrame(true);
    }})};
    for (const p in PERSONA) talks[p] = createTalk({exe, root: path.join(root, PERSONA[p].folder), emit: e => { if (!win.isDestroyed()) win.webContents.send('talk', {...e, persona: p}); }});
    session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false));
    const web = {preload: path.join(__dirname, 'preload.js')}, icon = path.join(__dirname, 'icon.ico');
    let saved = {}; try { saved = JSON.parse(readFileSync(boundsFile(), 'utf8')); } catch {} // first run, or an unreadable file
    win = new BrowserWindow({
      width: 1240, height: 780, minWidth: 480, minHeight: 380, show: false, title: 'Otto', icon, backgroundColor: '#071018',
      titleBarStyle: 'hidden', titleBarOverlay: {color: '#00000000', symbolColor: SYMBOLS.office, height: 44}, webPreferences: web
    });
    if (saved.bounds) place(win, screen.getDisplayMatching(saved.bounds).workArea, saved.bounds);
    const area = screen.getPrimaryDisplay().workArea;
    widget = new BrowserWindow({
      width: ORB, height: ORB, x: area.x + area.width - ORB - 24, y: area.y + area.height - ORB - 24, show: false, frame: false, transparent: true,
      resizable: false, maximizable: false, fullscreenable: false, hasShadow: false, alwaysOnTop: true, title: 'Otto', icon, webPreferences: web
    });
    widget.on('close', e => { if (!quitting) { e.preventDefault(); win.close(); } });
    widget.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
    widget.webContents.on('will-navigate', e => e.preventDefault());
    widget.loadFile('widget.html');
    win.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.on('focus', () => win.flashFrame(false));
    win.on('close', e => {
      const n = engine.count();
      if (n && dialog.showMessageBoxSync(win, {type: 'question', buttons: ['Keep working', 'Stop and close'], defaultId: 0, cancelId: 0,
        message: `${n} ${n === 1 ? 'task is' : 'tasks are'} still running.`, detail: 'Closing Otto stops them.'}) === 0) return e.preventDefault();
      quitting = true;
      try { writeFileSync(boundsFile(), JSON.stringify({bounds: win.getNormalBounds(), maximised: win.isMaximized()})); } catch {} // only the window position is lost
      engine.stopAll(); Object.values(talks).forEach(t => t.close()); voiceWin?.destroy(); voiceWin = null; widget.destroy();
    });
    win.once('ready-to-show', () => { if (saved.maximised) win.maximize(); win.show(); });
    win.loadFile('index.html');
    globalShortcut.register('Control+Alt+J', () => win.isVisible() && win.isFocused() ? win.minimize() : summon());
  });
  app.on('window-all-closed', () => app.quit());
}
