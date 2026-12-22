/* Écrit des paquets Opus dans un flux Ogg (RFC 3533 et 7845). Chaque page est autonome : on peut envoyer le fichier au fil de l'eau. */
const CRC = new Uint32Array(256).map((_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
function crc(bytes) { let c = 0; for (const b of bytes) c = ((c << 8) ^ CRC[((c >>> 24) ^ b) & 255]) >>> 0; return c; }
const ascii = s => Uint8Array.from(s, ch => ch.charCodeAt(0));

export function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export class OggOpus {
  constructor(preSkip = 312) { this.preSkip = preSkip; this.serial = (Math.random() * 2 ** 32) >>> 0; this.seq = 0; this.granule = 0; this.packets = []; }

  /** Durée écrite, en secondes. */
  get time() { return Math.max(0, this.granule - this.preSkip) / 48000; }

  /** Les deux pages d'en-tête, à placer au début du fichier. */
  head() {
    const id = new Uint8Array(19), v = new DataView(id.buffer);
    id.set(ascii('OpusHead')); id[8] = 1; id[9] = 1; v.setUint16(10, this.preSkip, true); v.setUint32(12, 16000, true);
    const vendor = ascii('cours-studio'), tags = new Uint8Array(8 + 4 + vendor.length + 4);
    tags.set(ascii('OpusTags')); new DataView(tags.buffer).setUint32(8, vendor.length, true); tags.set(vendor, 12);
    return concat([this.page([id], 2, 0), this.page([tags], 0, 0)]);
  }

  /** Ajoute un paquet ; durée en microsecondes. */
  add(packet, micros) { this.packets.push(packet); this.granule += Math.round(micros * 48 / 1000); }

  /** Ferme la page en cours (« last » : fin du fichier) et renvoie ses octets. */
  flush(last = false) {
    if (!this.packets.length && !last) return new Uint8Array(0);
    const out = this.page(this.packets, last ? 4 : 0, this.granule); this.packets = [];
    return out;
  }

  page(packets, type, granule) {
    const lacing = [];
    for (const p of packets) { for (let n = p.length; n >= 255; n -= 255) lacing.push(255); lacing.push(p.length % 255); }
    if (lacing.length > 255) throw new Error('Page Ogg trop longue');
    const head = new Uint8Array(27 + lacing.length), v = new DataView(head.buffer);
    head.set(ascii('OggS')); head[5] = type; v.setBigUint64(6, BigInt(granule), true); v.setUint32(14, this.serial, true); v.setUint32(18, this.seq++, true);
    head[26] = lacing.length; head.set(lacing, 27);
    const out = concat([head, ...packets]);
    new DataView(out.buffer).setUint32(22, crc(out), true);
    return out;
  }
}
