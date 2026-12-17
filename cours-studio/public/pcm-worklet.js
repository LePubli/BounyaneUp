// Récupère l'audio (mono, 16 kHz) et l'envoie au thread principal par paquets.
class PCM extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const inp = inputs[0];
    if (inp && inp.length) {
      const len = inp[0].length;
      for (let k = 0; k < len; k++) {
        let v = 0;
        for (let c = 0; c < inp.length; c++) v += inp[c][k];
        this.buf[this.n++] = v / inp.length;
        if (this.n === this.buf.length) {
          const out = this.buf;
          this.port.postMessage(out, [out.buffer]);
          this.buf = new Float32Array(2048);
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('pcm', PCM);
