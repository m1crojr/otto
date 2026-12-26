const {BrowserWindow, session} = require('electron'), path = require('node:path'), fs = require('node:fs'), {Readable} = require('node:stream');
const ROOT = path.join(__dirname, 'voice'), HOME = 'https://otto.local/';
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json'};

// Every web address this window asks for is answered from the app's own folder, so it has no internet access
async function serve(req) {
  const url = new URL(req.url), model = url.pathname.match(/^\/(onnx-community\/[\w.-]+)\/resolve\/main\/(.+)$/);
  const file = path.resolve(ROOT, url.host === 'otto.local' ? '.' + decodeURIComponent(url.pathname) : url.host === 'huggingface.co' && model ? `models/${model[1]}/${model[2]}` : 'none');
  if (!file.startsWith(ROOT + path.sep)) return new Response('', {status: 404});
  try {
    const {size} = await fs.promises.stat(file); // not net.fetch: it cannot open paths over 259 characters
    return new Response(Readable.toWeb(fs.createReadStream(file)), {headers: {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'access-control-allow-origin': '*', 'content-length': String(size)}});
  } catch { return new Response('', {status: 404}); }
}
function openVoice() {
  const ses = session.fromPartition('voice');
  if (!ses.protocol.isProtocolHandled('https')) {
    ses.protocol.handle('https', serve);
    ses.webRequest.onBeforeRequest((d, done) => done({cancel: /^(http|ws|wss|ftp):/.test(d.url)}));
    const micOnly = (wc, permission, details) => permission === 'media' && wc?.getURL().startsWith(HOME) && !(details.mediaTypes || [details.mediaType]).includes('video');
    ses.setPermissionRequestHandler((wc, p, done, details) => done(micOnly(wc, p, details)));
    ses.setPermissionCheckHandler((wc, p, _o, details) => micOnly(wc, p, details));
  }
  const win = new BrowserWindow({show: false, webPreferences: {session: ses, preload: path.join(ROOT, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required'}});
  win.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadURL(HOME + 'index.html');
  return win;
}
module.exports = {openVoice};
