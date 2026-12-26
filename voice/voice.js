// Ears and mouth. Runs in a hidden window with no internet access; only text leaves it.
import {KokoroTTS, env as ttsEnv} from './vendor/kokoro.web.js';
import {AutoModel, Tensor, pipeline, env} from './vendor/transformers.min.js';
env.backends.onnx.wasm.wasmPaths = ttsEnv.wasmPaths = new URL('./vendor/', location.href).href;

const PIECE = 512, RATE = 16000, ms = n => Math.round(n * RATE / 1000 / PIECE);
const {send, on} = window.voice;
let tts, stt, vad, mic, ready;

function load() {
  return ready ??= (async () => {
    [vad, stt, tts] = await Promise.all([
      AutoModel.from_pretrained('onnx-community/silero-vad', {config: {model_type: 'custom'}, dtype: 'fp32', device: 'wasm'}),
      pipeline('automatic-speech-recognition', 'onnx-community/whisper-small.en', {device: 'webgpu', dtype: {encoder_model: 'fp16', decoder_model_merged: 'q4'}}),
      KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {dtype: 'fp32', device: 'webgpu'})
    ]);
    // The first run compiles for the graphics card, so do it before the user is waiting
    await stt(new Float32Array(RATE)); await tts.generate('Ready.', {voice: 'bm_george'});
  })();
}

// ---- Speaking ----
const out = new AudioContext({sampleRate: 24000});
let turn = 0, chain = Promise.resolve(), endsAt = 0, sources = new Set();
const speaking = () => out.currentTime < endsAt;
function speak({text, voice}) {
  const mine = turn;
  chain = chain.then(async () => {
    if (mine !== turn) return;
    const {audio} = await tts.generate(text, {voice});
    if (mine !== turn) return;
    const buffer = out.createBuffer(1, audio.length, 24000); buffer.copyToChannel(audio, 0);
    const s = out.createBufferSource(); s.buffer = buffer; s.connect(out.destination);
    const at = Math.max(out.currentTime + .02, endsAt); endsAt = at + buffer.duration;
    sources.add(s); s.onended = () => { sources.delete(s); if (!sources.size) send({type: 'speaking', on: false}); };
    s.start(at); send({type: 'speaking', on: true, text});
  }).catch(e => send({type: 'error', text: e.message}));
}
function hush() { turn++; endsAt = 0; for (const s of sources) s.stop(); }

// ---- Listening ----
let state, before = [], heard = null, loud = 0, quiet = 0, work = Promise.resolve();
const rate = new Tensor('int64', [BigInt(RATE)], []);
function reset() { state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]); before = []; heard = null; loud = quiet = 0; }

async function piece(pcm) {
  const r = await vad({input: new Tensor('float32', pcm, [1, PIECE]), sr: rate, state});
  state = r.stateN; const p = r.output.data[0], busy = speaking();
  if (!heard) {
    before.push(pcm); if (before.length > ms(500)) before.shift();
    loud = p > (busy ? .8 : .5) ? loud + 1 : 0;
    if (loud >= ms(busy ? 320 : 100)) { heard = [...before]; before = []; quiet = 0; if (busy) hush(); send({type: 'hearing', on: true}); }
    return;
  }
  heard.push(pcm); quiet = p < .35 ? quiet + 1 : 0;
  if (quiet < ms(750) && heard.length < ms(29000)) return;
  const said = heard; heard = null; loud = 0;
  send({type: 'hearing', on: false});
  const all = new Float32Array(said.length * PIECE); said.forEach((a, i) => all.set(a, i * PIECE));
  const {text} = await stt(all);
  const clean = text.replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim(); // drops notes such as [BLANK_AUDIO]
  send({type: 'heard', text: /[a-z0-9]/i.test(clean) ? clean : ''});
}
const feed = pcm => { work = work.then(() => mic && piece(pcm)).catch(e => send({type: 'error', text: e.message})); return work; };

let wanted = false;
async function listen(onoff) {
  wanted = onoff;
  if (!onoff) { mic?.stream.getTracks().forEach(t => t.stop()); mic?.ctx.close(); mic = null; hush(); return; }
  if (mic) return;
  try {
    send({type: 'loading'}); await load();
    const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
    if (!wanted || mic) return stream.getTracks().forEach(t => t.stop());
    const ctx = new AudioContext({sampleRate: RATE}); await ctx.audioWorklet.addModule('mic.js');
    const node = new AudioWorkletNode(ctx, 'mic'); node.port.onmessage = e => feed(e.data);
    ctx.createMediaStreamSource(stream).connect(node); reset(); mic = {stream, ctx};
    stream.getTracks()[0].onended = () => { if (mic?.stream === stream) { listen(false); send({type: 'error', text: 'The microphone was disconnected.'}); } };
    send({type: 'ready'});
  } catch (e) {
    wanted = false; if (!tts) ready = null;
    send({type: 'error', text: e.name === 'NotAllowedError' ? 'Windows is not letting me use the microphone. Check Settings, Privacy, Microphone.' : e.name === 'NotFoundError' ? 'I cannot find a microphone.' : `Voice could not start: ${e.message}`});
  }
}
on(m => m.type === 'listen' ? listen(m.on) : m.type === 'speak' ? speak(m) : m.type === 'hush' ? hush() : 0);

// Lets a test play a recording in place of the microphone
window.selfTest = {load, tts: () => tts, stt: a => stt(a), async hear(pcm) { mic ??= {stream: {getTracks: () => []}, ctx: {close() {}}}; reset(); for (let i = 0; i + PIECE <= pcm.length; i += PIECE) await feed(pcm.slice(i, i + PIECE)); }};
