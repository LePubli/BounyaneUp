/* Repères de temps dans la transcription : chaque passage dicté commence par « [12:34] ». Le texte reste modifiable à la main. */
const MARK = /^\[(?:(\d+):)?(\d{1,2}):(\d{2})\][ \t]*/;

export const stamp = s => {
  s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');
};

/** Découpe la transcription en passages : { t: secondes ou null, text }. */
export function parsePassages(text) {
  return String(text || '').split(/\n(?=\[(?:\d+:)?\d{1,2}:\d{2}\])|\n{2,}/).map(p => p.trim()).filter(Boolean).map(p => {
    const m = MARK.exec(p);
    return m ? { t: (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3], text: p.slice(m[0].length).trim() } : { t: null, text: p };
  });
}

/** Ajoute un passage à sa place dans le temps (à la fin sans repère). Ignore une répétition du dernier passage. */
export function addPassage(text, t, add) {
  text = String(text || '').replace(/\s+$/, '');
  const list = parsePassages(text), last = list[list.length - 1];
  if (last && last.text.endsWith(add)) return text;
  const line = t == null ? add : '[' + stamp(t) + '] ' + add;
  if (t != null) {
    const re = /^\[(?:\d+:)?\d{1,2}:\d{2}\]/gm;
    for (let m; (m = re.exec(text));) if (parsePassages(m[0] + ' x')[0].t > t) return text.slice(0, m.index) + line + '\n\n' + text.slice(m.index);
  }
  return text ? text + '\n\n' + line : line;
}

/** Passages assez courts pour être montrés un par un : un texte sans repère de temps (notes, texte collé) est coupé en fin de phrase. */
export function readable(text, max = 90) {
  return parsePassages(text).flatMap(p => {
    if (p.text.split(/\s+/).length <= max * 1.5) return [p];
    const out = []; let cur = '', n = 0;
    for (const s of p.text.split(/(?<=[.!?…؟])\s+|\n+/)) { cur += (cur ? ' ' : '') + s; n += s.split(/\s+/).length; if (n >= max) { out.push(cur); cur = ''; n = 0; } }
    if (cur) out.push(cur);
    return out.map((x, i) => ({ t: i ? null : p.t, text: x }));
  });
}

/** Début d'un passage, qui sert à le retrouver même si le texte autour a changé. */
export const quoteOf = text => String(text || '').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Position dans la liste du passage visé par { t, quote }, ou -1. */
export function locate(list, { t = null, quote = '' }) {
  const i = quote ? list.findIndex(p => quoteOf(p.text) === quote) : -1;
  if (i >= 0 || t == null) return i;
  let at = -1; list.forEach((p, k) => { if (p.t != null && p.t <= t) at = k; });
  return at;
}

/** Texte dit autour d'un instant : le passage en cours, et le précédent s'il vient juste de finir. */
export function around(list, t) {
  const i = locate(list, { t }); if (i < 0) return '';
  return (i && t - list[i].t < 10 ? list[i - 1].text + ' ' : '') + list[i].text;
}

/** Texte sans les repères. */
export const plain = text => String(text || '').replace(new RegExp(MARK.source, 'gm'), '');
