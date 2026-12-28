/* Lit un fichier audio ou vidéo par petits blocs, en mono 16 kHz.
   decodeAudioData décompresse tout le fichier d'un coup : environ 2,5 Go de mémoire pour une heure de MP3 stéréo, et un téléphone ferme la page.
   vendor/mediabunny.js (chargé seulement à l'import) sépare le son du conteneur et le décode au fil de l'eau avec WebCodecs. */
const RATE = 16000, HALF = 8;             // HALF : demi-largeur du filtre, en échantillons de sortie
const gcd = (a, b) => b ? gcd(b, a % b) : a;

/** Rééchantillonne un son mono reçu par blocs vers 16 kHz. Le filtre passe-bas évite le repliement des aigus sur la voix. */
export class Resampler {
  constructor(rate) {
    const g = gcd(rate, RATE), ratio = Math.max(1, rate / RATE);
    this.step = rate / g; this.den = RATE / g;                  // un échantillon de sortie avance de step/den échantillons d'entrée
    this.half = Math.ceil(HALF * ratio); this.taps = 2 * this.half;
    this.table = Array.from({ length: this.den }, (_, phase) => {
      const k = Float32Array.from({ length: this.taps }, (_, i) => {
        const x = (i - this.half + 1 - phase / this.den) / ratio; if (Math.abs(x) >= HALF) return 0;
        return (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * (.5 + .5 * Math.cos(Math.PI * x / HALF));
      });
      const sum = k.reduce((a, b) => a + b, 0); return k.map(v => v / sum);
    });
    this.buf = new Float32Array(this.half - 1); this.at = 0; this.phase = 0;   // le silence ajouté au début aligne la sortie sur l'entrée
  }

  push(pcm) {
    const buf = new Float32Array(this.buf.length + pcm.length); buf.set(this.buf); buf.set(pcm, this.buf.length);
    const out = new Float32Array(Math.max(0, Math.ceil((buf.length - this.at) * this.den / this.step) + 1)); let n = 0;
    while (this.at + this.taps <= buf.length) {
      const k = this.table[this.phase]; let v = 0;
      for (let i = 0; i < this.taps; i++) v += buf[this.at + i] * k[i];
      out[n++] = v;
      this.phase += this.step; this.at += Math.floor(this.phase / this.den); this.phase %= this.den;
    }
    const cut = Math.min(this.at, buf.length); this.buf = buf.slice(cut); this.at -= cut;
    return out.subarray(0, n);
  }

  /** Dernier bloc : le filtre a besoin d'un peu de silence après la fin. */
  end() { return this.push(new Float32Array(this.half)); }
}

function mono(sample) {
  const n = sample.numberOfFrames, ch = sample.numberOfChannels, out = new Float32Array(n), one = new Float32Array(n);
  for (let c = 0; c < ch; c++) { sample.copyTo(one, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < n; i++) out[i] += one[i] / ch; }
  return out;
}

/** Ouvre le fichier et renvoie { duration, blocks() } ; blocks() donne des blocs d'environ une seconde. Renvoie null si ce format ne se lit pas par morceaux. */
export async function openSound(file) {
  if (typeof AudioDecoder === 'undefined') return null;
  const { Input, BlobSource, AudioSampleSink, ALL_FORMATS } = await import('./vendor/mediabunny.js');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack().catch(() => null);
  if (!track || !await track.canDecode()) { input.dispose(); return null; }
  return { duration: await track.computeDuration(), async *blocks() {
    let rs = null, rate = 0, parts = [], len = 0;
    const take = () => { const out = new Float32Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } parts = []; len = 0; return out; };
    const add = pcm => { if (pcm.length) { parts.push(pcm); len += pcm.length; } };
    try {
      for await (const s of new AudioSampleSink(track).samples()) {
        try {
          if (s.sampleRate !== rate) { if (rs) add(rs.end()); rate = s.sampleRate; rs = new Resampler(rate); }
          add(rs.push(mono(s)));
        } finally { s.close(); }
        if (len >= RATE) yield take();
      }
      if (rs) add(rs.end());
      if (len) yield take();
    } finally { input.dispose(); }
  } };
}
