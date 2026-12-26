// Downloads the speech models (about 740 MB) and checks each file is exactly the one Otto was built with
const fs = require('node:fs'), path = require('node:path'), {createHash} = require('node:crypto'), {pipeline} = require('node:stream/promises'), {Readable} = require('node:stream');
const FILES = `
df34b4f930b23447cd4dc410fabfb42eb3f24e803e6c3f97d618fb359380a36f Kokoro-82M-v1.0-ONNX/config.json
8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb Kokoro-82M-v1.0-ONNX/onnx/model.onnx
77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34 Kokoro-82M-v1.0-ONNX/tokenizer.json
be1cb066d6ef6b074b3f15e6a6dd21ac88ff3cdaedf325f0aaed686c70f75d20 Kokoro-82M-v1.0-ONNX/tokenizer_config.json
d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b Kokoro-82M-v1.0-ONNX/voices/af_heart.bin
c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc Kokoro-82M-v1.0-ONNX/voices/bm_george.bin
a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808 silero-vad/onnx/model.onnx
8825c4174cb86f94d9fa67614942f8aa17bfbbdf2fae5426d4adfd0bc5893c43 whisper-small.en/config.json
5490747ca976d6b3765280a0697d66489020c2afa6e754244d9cd093e1639331 whisper-small.en/generation_config.json
86a8c61d69876771dda2717b6f7037deb4f55dbc54fac9d6c13520036e4ba88f whisper-small.en/onnx/decoder_model_merged_q4.onnx
719a2f2d4450fef5bba1cf9df585336ddd1fddcf2ed0011a274d89609b25ccd2 whisper-small.en/onnx/encoder_model_fp16.onnx
a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d whisper-small.en/preprocessor_config.json
5eb60cec1e77aeeb6869a2bb5a8e01a84c3fe5d072d75369343021fe6f5310d0 whisper-small.en/tokenizer.json
93879c3dccdd4b976f709acd85b44778873f30c275e67026f30ca1e4c975230c whisper-small.en/tokenizer_config.json
`.trim().split('\n').map(l => l.split(' '));

async function hash(file) {
  const h = createHash('sha256');
  await pipeline(fs.createReadStream(file), h);
  return h.digest('hex');
}
async function get([sum, name]) {
  const file = path.join(__dirname, 'voice', 'models', 'onnx-community', name), [repo, ...rest] = name.split('/');
  if (fs.existsSync(file) && await hash(file) === sum) return console.log('have ', name);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const r = await fetch(`https://huggingface.co/onnx-community/${repo}/resolve/main/${rest.join('/')}`);
  if (!r.ok) throw Error(`${name}: download failed (${r.status})`);
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(file + '.part'));
  if (await hash(file + '.part') !== sum) { fs.rmSync(file + '.part'); throw Error(`${name}: the file online has changed, so it was not used`); }
  fs.renameSync(file + '.part', file);
  console.log('got  ', name);
}
Promise.all(FILES.map(get)).then(() => console.log('Speech models ready.'), e => { console.error(e.message); process.exit(1); });
