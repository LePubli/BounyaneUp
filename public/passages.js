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

/** Texte sans les repères. */
export const plain = text => String(text || '').replace(new RegExp(MARK.source, 'gm'), '');
