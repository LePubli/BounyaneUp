/* Sauvegarde du son : encode en Opus dans le navigateur (WebCodecs) et envoie le fichier au serveur au fil du cours. */
import { OggOpus, concat } from './ogg.js';

const RATE = 16000, BITRATE = 32000;      // environ 15 Mo par heure
const PAGE_SEC = 1, SEND_SEC = 5;         // une page Ogg par seconde, un envoi toutes les 5 secondes
const FATAL = [400, 404, 409, 413];       // inutile de réessayer
const CONFIG = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: BITRATE };

async function call(url, opt) {
  const r = await fetch(url, { credentials: 'same-origin', ...opt }), j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Erreur ' + r.status), { status: r.status });
  return j;
}

export class AudioSaver {
  /** Crée l'enregistrement sur le serveur. Échoue si le navigateur ne sait pas encoder ou si le serveur est injoignable. */
  static async open(courseId, kind, name = '') {
    const ok = typeof AudioEncoder !== 'undefined' && (await AudioEncoder.isConfigSupported(CONFIG).catch(() => ({}))).supported;
    if (!ok) throw new Error('ce navigateur ne sait pas enregistrer le son (utilise Chrome ou Edge à jour)');
    const url = '/api/courses/' + courseId + '/audio';
    const info = await call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, name }) });
    return new AudioSaver(url + '/' + info.id, info);
  }

  constructor(url, info) {
    this.url = url; this.id = info.id; this.base = info.base;
    this.error = ''; this.stalled = ''; this.closed = false;
    this.ogg = new OggOpus(); this.samples = 0; this.sent = 0; this.savedTo = 0;
    this.pages = []; this.from = 0; this.pageFrom = 0;
    this.queue = [{ bytes: this.ogg.head(), from: 0, to: 0 }]; this.running = null;
    this.encoder = new AudioEncoder({ output: c => this.packet(c), error: e => this.fail(e.message) });
    this.encoder.configure(CONFIG);
    this.pump();
  }

  /** Secondes de son pas encore reçues par le serveur. */
  get waiting() { return Math.max(0, this.samples / RATE - this.savedTo); }

  fail(msg) { this.error = this.error || msg; this.queue = []; }

  push(pcm) {
    if (this.error || this.closed) return;
    const data = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: pcm.length, numberOfChannels: 1, timestamp: Math.round(this.samples / RATE * 1e6), data: pcm });
    this.samples += pcm.length;
    this.encoder.encode(data); data.close();
  }

  /** Encode d'un coup un son déjà décodé (import de fichier). */
  async pushAll(pcm, stop = () => false) {
    for (let i = 0; i < pcm.length && !this.error && !stop(); i += RATE) {
      this.push(pcm.slice(i, i + RATE));
      while (this.encoder.state === 'configured' && this.encoder.encodeQueueSize > 30) await new Promise(r => setTimeout(r, 5));
    }
  }

  packet(chunk) {
    const bytes = new Uint8Array(chunk.byteLength); chunk.copyTo(bytes);
    this.ogg.add(bytes, chunk.duration || 20000);
    if (this.ogg.time - this.pageFrom >= PAGE_SEC) this.endPage(false);
  }

  endPage(last) {
    this.pages.push(this.ogg.flush(last)); this.pageFrom = this.ogg.time;
    if (!last && this.ogg.time - this.from < SEND_SEC) return;
    this.queue.push({ bytes: concat(this.pages), from: this.from, to: this.ogg.time });
    this.pages = []; this.from = this.ogg.time; this.pump();
  }

  /** Envoie les morceaux dans l'ordre ; en cas de coupure, réessaie jusqu'au retour du réseau. */
  pump() {
    this.running = this.running || (async () => {
      let wait = 1000;
      while (this.queue.length && !this.error) {
        const p = this.queue[0];
        try {
          await call(`${this.url}?offset=${this.sent}&from=${p.from}&to=${p.to}`, { method: 'POST', headers: { 'Content-Type': 'audio/ogg' }, body: p.bytes });
          this.queue.shift(); this.sent += p.bytes.length; this.savedTo = p.to; this.stalled = ''; wait = 1000;
        } catch (e) {
          if (FATAL.includes(e.status)) this.fail(e.message);
          else { this.stalled = e.status ? e.message : 'Réseau coupé'; await new Promise(r => setTimeout(r, wait)); wait = Math.min(15000, wait * 2); }
        }
      }
      this.running = null;
    })();
    return this.running;
  }

  /** Termine le fichier et attend que tout soit reçu. Renvoie true si l'audio est complet sur le serveur. */
  async finish() {
    this.closed = true;
    try {
      if (!this.error) { await this.encoder.flush(); this.endPage(true); }
      while (this.running) await this.running;
      if (this.encoder.state !== 'closed') this.encoder.close();
      if (!this.error) { this.savedTo = this.samples / RATE; await call(this.url, { method: 'PATCH' }); }
    } catch (e) { this.fail(e.message); }
    return !this.error;
  }
}

/** Relit un extrait [from, to] (secondes) d'un enregistrement et le rend en mono 16 kHz, prêt pour Whisper. */
export async function readSlice(courseId, recId, from, to) {
  const r = await fetch(`/api/courses/${courseId}/audio/${recId}/slice?from=${from}&to=${to}`, { credentials: 'same-origin' });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Audio illisible');
  const start = +r.headers.get('X-Slice-Start');
  const buf = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await r.arrayBuffer());
  return buf.getChannelData(0).slice(Math.max(0, Math.round((from - start) * RATE)), Math.round((to - start) * RATE));
}
