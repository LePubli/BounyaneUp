// Faux "claude -p" pour les tests : lit le prompt sur stdin, renvoie un JSON plausible.
let p = '';
process.stdin.on('data', d => p += d).on('end', () => {
  setTimeout(() => {
    if (process.env.FAKE_LOG) require('fs').appendFileSync(process.env.FAKE_LOG, '--- ' + process.argv.slice(2).join(' ') + '\n' + p.slice(0, 1500) + '\n');
    if (p.includes('"sources"')) {
      const parts = p.split('EXTRAITS :')[1].trim().split(/\n\n(?=\[\d+\])/), found = !p.includes('QUESTION : Introuvable');
      console.log(JSON.stringify({ found, answer: found ? 'D’après le cours, voici **la réponse**.\n\nDétail.' : 'Tes cours n’en parlent pas.', sources: found ? [parts.findIndex(x => x.includes('détachement')) + 1, 1, 1, 999] : [] }));
    } else if (p.includes('"terms"')) {
      console.log(JSON.stringify({ actions: ['Remercier chaque soir pour trois bienfaits de la journée.', 'Relire le passage sur la patience.', 'En trop'], chapters: [{ at: 1, title: 'Introduction', gist: 'Le sujet est posé.' }, { at: Math.max(2, (p.match(/^\[#\d+\]/gm) || []).length), title: 'Conclusion', gist: 'La fin du cours.' }, { at: 9999, title: 'Hors texte' }], terms: [{ fr: 'qanâ’a', ar: 'قناعة', def: 'Se contenter de ce que l’on a.', heard: ['canaa', 'la cana'], sure: true }, { fr: 'zuhd', ar: 'زهد', def: 'Détachement.', heard: ['zoude'], sure: false }] }));
    } else if (p.includes('"recap"')) {
      const part = (a, b) => p.split(a)[1].split(b)[0].trim().split('\n').filter(x => x.startsWith('- '));
      console.log(JSON.stringify({ recap: 'Rappel du dernier cours.\n\nSuite du rappel.', weak: part("examen) :", 'PASSAGES').map(x => ({ point: x.slice(2, 40), help: 'À revoir.' })), questions: part('PAS COMPRIS » :', '§').map(x => 'Peux-tu réexpliquer ce passage ? ' + x.slice(2, 60)).concat(['Quelle est la suite ?']) }));
    } else if (p.includes('"exam"')) {
      const n = (p.match(/^COURS \d+ — /gm) || []).length;
      console.log(JSON.stringify({ exam: Array.from({ length: 4 }, (_, i) => ({ q: 'Question d’examen ' + (i + 1) + ' ?', choices: ['Faux 1', 'Juste', 'Faux 2', 'Faux 3'], answer: 1, explain: 'Expliqué dans le cours.', course: i % n + 1, chapter: 2 })).concat([{ q: 'Réponse hors choix', choices: ['a', 'b'], answer: 7 }]) }));
    } else if (p.includes('Retranscris tout le contenu')) {
      const f = require('fs').readdirSync('.').find(x => x.startsWith('note.'));
      console.log(f ? 'Notes retranscrites depuis ' + f + ' (' + require('fs').statSync(f).size + ' octets) : la membrane plasmique est une bicouche lipidique ; les protéines assurent le transport.' : 'FICHIER ABSENT');
    } else if (p.includes('MODULE de formation')) {
      const final = p.includes('CLÔTURÉ');
      console.log(JSON.stringify({ overview: 'Synthèse du module (' + (p.match(/COURS /g) || []).length + ' cours) : les cours s’enchaînent autour d’un même **fil conducteur**.\n\nLe module part des **bases** puis approfondit chaque **notion** d’un cours à l’autre, en gardant les mêmes **mots-clés**.\n\nCe qui est acquis : la **terminologie** et les **grandes idées**.', progression: (p.match(/^COURS [^\n]+/gm) || []).filter(x => !x.includes('DU MODULE')).map(x => ({ course: x.replace(/^COURS /, ''), gist: 'Ce cours apporte un élément du module.' })), keyPoints: ['Point cumulé 1', 'Point cumulé 2'], themes: [{ name: 'Fil rouge', text: 'Ce thème traverse plusieurs cours.' }], retain: ['À retenir 1'], conclusion: final ? 'Bilan final : le module est terminé et l’essentiel est acquis.' : '', next: final ? '' : 'Approfondir les prochains cours.' }));
    } else if (p.includes('"flashcards"')) {
      console.log('```json\n' + JSON.stringify({
        title: 'La photosynthèse', summary: 'La **photosynthèse** est le processus par lequel les plantes convertissent la **lumière** en énergie chimique. Elle fournit presque toute l’énergie utilisable par les êtres vivants.\n\nElle se déroule dans les **chloroplastes** et comporte deux grandes étapes : la **phase claire** et le **cycle de Calvin**. Chacune a son lieu et ses acteurs.\n\nLa **chlorophylle** capte la lumière et déclenche la production d’**ATP** et de **NADPH**, qui alimentent ensuite la fixation du **CO2**.',
        keyPoints: ['La **chlorophylle** capte la lumière', 'La **phase claire** produit ATP et NADPH', 'Le **cycle de Calvin** fixe le CO2', 'Le **dioxygène** est un déchet de la réaction'],
        flashcards: [{ q: 'Où a lieu la photosynthèse ?', a: 'Dans les chloroplastes.' }, { q: 'Que produit la phase claire ?', a: 'ATP, NADPH et O2.' }, { q: 'Que fixe le cycle de Calvin ?', a: 'Le CO2.' }],
        quiz: [{ q: 'Quel gaz est rejeté ?', choices: ['CO2', 'O2', 'N2', 'H2'], answer: 1, explain: 'L’eau est photolysée et libère du dioxygène.' }]
      }) + '\n```');
    } else if (p.includes('"mindmap"')) {
      console.log(JSON.stringify({
        mindmap: { t: 'Photosynthèse', c: [{ t: 'Phase claire', c: [{ t: 'Thylakoïdes', c: [] }, { t: 'ATP + NADPH', c: [] }] }, { t: 'Cycle de Calvin', c: [{ t: 'Stroma', c: [] }, { t: 'Fixation du CO2', c: [] }] }, { t: 'Acteurs', c: [{ t: 'Chlorophylle', c: [] }, { t: 'Lumière', c: [] }] }] },
        concepts: [
          { name: 'Photosynthèse', def: 'Conversion de la lumière en énergie chimique.', links: [{ to: 'Chloroplaste', rel: 'a lieu dans' }, { to: 'Cycle de Calvin', rel: 'comprend' }] },
          { name: 'Chloroplaste', def: 'Organite des cellules végétales.', links: [{ to: 'Chlorophylle', rel: 'contient' }] },
          { name: 'Chlorophylle', def: 'Pigment vert qui capte la lumière.', links: [{ to: 'Lumière', rel: 'absorbe' }] },
          { name: 'Cycle de Calvin', def: 'Fixation du CO2 en sucres.', links: [{ to: 'ATP', rel: 'consomme' }] },
          { name: 'ATP', def: 'Molécule porteuse d’énergie.', links: [] }, { name: 'Lumière', def: 'Source d’énergie.', links: [] }]
      }));
    } else console.log('Notes : ' + p.slice(0, 60));
  }, 400);
});
