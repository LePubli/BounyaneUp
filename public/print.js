/* Impression et export PDF : le contenu est placé dans #print, seul visible à l'impression (voir @media print dans theme.css).
   Le navigateur propose « Enregistrer en PDF » dans sa fenêtre d'impression. */
export function printDoc(title, sub, nodes) {
  document.getElementById('print')?.remove();
  const box = document.createElement('div'), h1 = document.createElement('h1'), p = document.createElement('p');
  box.id = 'print'; box.dir = 'auto'; h1.textContent = title; p.textContent = sub; p.className = 'psub';
  box.append(h1, p, ...nodes.filter(Boolean)); document.body.append(box);
  const old = document.title; document.title = title.replace(/[\\/:*?"<>|]+/g, ' '); // nom proposé pour le fichier PDF
  addEventListener('afterprint', () => { document.title = old; box.remove(); }, { once: true });
  print();
}
