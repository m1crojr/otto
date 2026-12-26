// Hands the microphone over in the 512-sample pieces the speech detector expects
registerProcessor('mic', class extends AudioWorkletProcessor {
  buf = new Float32Array(512); n = 0;
  process([[ch]]) {
    if (ch) for (const v of ch) { this.buf[this.n++] = v; if (this.n === 512) { this.port.postMessage(this.buf); this.buf = new Float32Array(512); this.n = 0; } }
    return true;
  }
});
