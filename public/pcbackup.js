/* Copie de la sauvegarde dans un dossier de l'ordinateur, sans rien installer : le navigateur garde l'accès au dossier choisi
   (File System Access, Chrome et Edge) et l'appli y écrit une archive par jour quand elle est ouverte.
     <dossier>/cours-studio-AAAA-MM-JJ-complet.tar.gz    les 7 dernières
     <dossier>/audio/<cours>/<enregistrement>.ogg        chaque enregistrement, copié une seule fois */
const KEEP = 7, NAME = /^cours-studio-\d{4}-\d{2}-\d{2}-complet\.tar\.gz$/, RIGHTS = { mode: 'readwrite' };
export const supported = 'showDirectoryPicker' in window;

const db = () => new Promise((ok, ko) => { const r = indexedDB.open('cs-pc', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
async function store(mode, fn) { const d = await db(); try { return await new Promise((ok, ko) => { const t = d.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ko(t.error); }); } finally { d.close(); } }

/** { dir, at } enregistré sur cet appareil, ou null ; « ready » dit si l'accès au dossier est déjà permis. */
export async function state() {
  if (!supported) return null;
  const s = await store('readonly', k => k.get('dir')).catch(() => null);
  return s ? { ...s, ready: await s.dir.queryPermission(RIGHTS) === 'granted' } : null;
}
export async function choose() { const dir = await window.showDirectoryPicker({ id: 'cours-studio', ...RIGHTS }); await store('readwrite', k => k.put({ dir, at: 0 }, 'dir')); }
/** À appeler depuis un clic : le navigateur peut demander confirmation. */
export const allow = async s => await s.dir.requestPermission(RIGHTS) === 'granted';
export const forget = () => store('readwrite', k => k.delete('dir'));

async function save(dir, name, url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Le serveur n’a pas donné le fichier (' + r.status + ').');
  const file = await dir.getFileHandle(name, { create: true }), out = await file.createWritable();
  try { await r.body.pipeTo(out); } // le fichier n'est remplacé qu'à la fin : une coupure ne l'abîme pas
  catch (e) { if (!(await file.getFile()).size) await dir.removeEntry(name).catch(() => {}); throw e; }
}

/** Écrit l'archive du jour et les enregistrements manquants : [{ course, id, size, url }]. Renvoie le nombre d'enregistrements copiés. */
export async function run(s, day, sounds) {
  await save(s.dir, 'cours-studio-' + day + '-complet.tar.gz', '/api/backups/full');
  let copied = 0;
  if (sounds.length) {
    const root = await s.dir.getDirectoryHandle('audio', { create: true });
    for (const x of sounds) {
      const d = await root.getDirectoryHandle(x.course, { create: true }), name = x.id + '.ogg';
      const old = await d.getFileHandle(name).then(f => f.getFile()).catch(() => null);
      if (!old || old.size !== x.size) { await save(d, name, x.url); copied++; }
    }
  }
  const names = []; for await (const n of s.dir.keys()) if (NAME.test(n)) names.push(n);
  for (const n of names.sort().reverse().slice(KEEP)) await s.dir.removeEntry(n);
  await store('readwrite', k => k.put({ dir: s.dir, at: Date.now() }, 'dir'));
  return copied;
}
