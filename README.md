# Cours Studio

Écoute un cours (Zoom ou replay) → transcription en direct → Claude fait résumé, points clés, fiches, quiz, mindmap et graphe de connaissances.

- **Transcription** : Whisper tourne dans ton navigateur (Chrome/Edge), gratuit. Le VPS ne fait aucun calcul lourd.
- **Audio sauvegardé** : le son est compressé dans le navigateur puis envoyé à ton serveur toutes les 5 secondes, en privé.
- **Analyse** : le CLI `claude` dans le conteneur, avec ton abonnement Claude (pas d'API payante).

## Installation sur le VPS

1. Sur **ton PC**, génère un jeton Claude : `claude setup-token` (copie le jeton affiché).
2. Sur le VPS : copie ce dossier, puis `cp .env.example .env` et remplis `APP_PASSWORD`, `DOMAIN`, `CLAUDE_CODE_OAUTH_TOKEN`.
3. Fais pointer ton domaine (enregistrement DNS A) vers l'IP du VPS.
4. `docker compose -f extras/docker-compose.yml up -d --build` (les fichiers compose et le Caddyfile sont dans `extras/`, pour un VPS sans panneau).

   **Avec un panneau comme DockPanel :** utilise « Git Deploy » sur ce dépôt (Dockerfile à la racine, port 8000, volume `/data`, variables `APP_PASSWORD` et `CLAUDE_CODE_OAUTH_TOKEN`). Il ne doit pas y avoir de fichier compose à la racine du dépôt.
5. Ouvre `https://ton-domaine`. HTTPS est obligatoire : sans lui le navigateur refuse la capture audio.

Sans domaine : laisse `DOMAIN=localhost`, puis depuis ton PC `ssh -L 8000:localhost:8000 user@vps` et ouvre http://localhost:8000 (localhost compte comme sécurisé).

## Utilisation

Le menu a trois groupes : **Apprendre** (Mes modules, Réviser, Graphe), **Créer** (Enregistrer un cours, Mes enregistrements) et **Gérer** (Organiser, Mon compte).

**Enregistrer un cours** suit quatre étapes :

1. **Préparation** : choisis un module existant ou crées-en un. Le numéro suivant et le professeur habituel sont déjà remplis. Choisis ensuite la source : Zoom, micro, fichier ou notes.
2. **Écoute** : pour Zoom ou un replay dans un onglet, coche **Partager l'audio de l'onglet** ; pour l'appli Zoom, choisis « Écran entier » et l'audio du système.
3. **Transcription** : le texte apparaît au fil du cours.
4. **Analyse** : à l'arrêt, le résumé, les fiches, la mindmap et le quiz sont générés automatiquement.

**Importer un cours déjà enregistré** : « Enregistrer un cours », puis « Fichier audio ou vidéo » (ou glisse-le dans l'atelier d'un cours) : mp3, m4a, wav, ogg, mp4, webm… Le fichier est décodé et transcrit dans ton navigateur, plus vite que le temps réel avec une carte graphique, puis analysé automatiquement. Une version compressée du son est gardée sur ton serveur ; la vidéo et le fichier d'origine restent sur ton PC.

**Régler l'affichage** : le contenu occupe toute la largeur de la fenêtre. Glisse la barre entre le cours et le panneau du module, ou le bord droit du menu, pour changer leur largeur ; un double-clic rétablit la taille d'origine. Le réglage est gardé dans ton navigateur.

## Glossaire des termes arabes

La transcription est réglée sur le français : les termes arabes y sont souvent déformés. Pour chaque cours rangé dans un module, Claude relève ces termes (lettres latines, arabe, sens, formes mal entendues) et les ajoute au glossaire du module.

- **À vérifier** : les termes dont Claude n'est pas sûr. Valide-les, modifie-les ou retire-les. Un terme retiré n'est plus proposé.
- Les termes validés sont transmis à Claude lors des analyses suivantes, et ce que tu as écrit n'est jamais remplacé.
- **Corriger les termes** : dans l'atelier d'un cours, ce bouton remplace les formes mal entendues par le bon terme. Tu choisis lesquelles.

Le glossaire et les chapitres ajoutent une seule demande à Claude par analyse. Un cours sans module n'a pas de glossaire. Code : `server/glossary.js`, `public/terms.js`.

## Chapitres et examen

- **Chapitres** : l'analyse découpe chaque cours. Dans « Résumé », un clic lance le son au bon moment. Sans audio, il ouvre le passage de la transcription ou de la note importée. Pour un cours analysé avant cette version, clique sur « Créer les chapitres » : le résumé et les fiches ne changent pas.
- **Examen** : dans la page d'un module, « Préparer un examen » demande à Claude 10 à 30 questions sur tous les cours analysés, y compris ceux faits seulement de notes. Chaque erreur renvoie au chapitre à revoir.
- **Scores** : ceux des examens et des quiz sont conservés.

**Choix technique** : un chapitre garde le repère de temps et le début de son passage, pas sa position. Il reste donc valable quand tu corriges le texte.

## Révision et préparation

- **Dose du jour** : 20 fiches par jour au départ, réglable dans « Réviser ». Les fiches ratées passent en premier, puis celles en retard, puis les nouvelles. Relancer une analyse garde la progression des fiches dont la question n'a pas changé.
- **Jours de cours** : choisis-les dans la page du module. La veille et le jour même, l'accueil te le rappelle et les fiches de ce module passent devant. Le rappel s'affiche dans l'appli : il n'y a pas de notification sur le téléphone ni d'e-mail.
- **Prochain cours** : « Préparer le prochain cours » demande à Claude un rappel du dernier cours, tes points fragiles (fiches ratées, erreurs d'examen, passages pas compris) et des questions à poser au professeur.
- **Marqueurs** : pendant l'écoute, « Important » et « Pas compris » notent l'instant exact. Tu retrouves ces moments dans l'atelier, avec le son, et Claude en tient compte dans l'analyse.

## Graphe des notions

Chaque couleur est une **famille** : des notions très reliées entre elles. La famille porte le nom de sa notion la plus reliée, et un clic sur ce nom dans la légende la met en avant. Un anneau signale une notion présente dans plusieurs cours. Le fond suit le thème clair ou sombre.

Les familles sont calculées dans le navigateur à partir des liens (`public/graph.js`), sans demande à Claude. Elles peuvent donc changer quand un cours s'ajoute.

## Mon compte

- **Créer le compte** : entre avec `APP_PASSWORD`, ouvre « Mon compte », puis choisis ton nom, ton e-mail et un mot de passe. Ensuite, `APP_PASSWORD` ne permet plus d'entrer.
- **Changer le mot de passe** déconnecte tes autres appareils.
- **Mot de passe oublié** : change `APP_PASSWORD`, redéploie, puis entre avec sa nouvelle valeur. Le compte attend alors un nouveau mot de passe ; tes cours ne bougent pas.
- **Connexion à Claude** : « Tester la connexion » vérifie que Claude répond. Le jeton reste dans la variable `CLAUDE_CODE_OAUTH_TOKEN` du serveur : pour le changer, lance `claude setup-token` sur ton PC, remplace la variable et redéploie.

**Choix technique** : un seul compte (`server/account.js`, fichier `/data/account.json`, mot de passe haché avec scrypt), sans invitations, car l'appli n'a qu'un utilisateur. Le jeton Claude n'est jamais saisi dans l'appli : Anthropic interdit de collecter les jetons d'abonnement d'autres personnes.

## Enregistrements audio

- **Pendant le cours**, la pastille « Audio sauvegardé » confirme que le son arrive sur le serveur. Si le réseau coupe, le son attend dans l'onglet et part dès le retour de la connexion.
- **Onglet fermé, PC trop lent ou Whisper en panne** : rouvre le cours et clique sur **Reprendre**. La transcription repart de là où elle s'était arrêtée. Après une coupure brutale, attends environ une minute avant que le bouton apparaisse.
- **Réécouter** : chaque passage commence par son heure, par exemple `[12:34]`. Dans l'atelier, « Réécouter » lance le son à cet endroit. Garde les repères quand tu corriges le texte ; ils sont ignorés par l'analyse et le compte de mots.
- **Mes enregistrements** : écouter, télécharger (`.ogg`, lisible avec VLC, Chrome ou Edge) ou supprimer le son en gardant le texte.
- **Place** : environ 15 Mo par heure, dans `/data/audio/<cours>/`. Supprimer un cours supprime aussi son audio.

Préviens ton professeur et demande son accord avant d'enregistrer.

**Limites** : il faut Chrome ou Edge à jour ; sinon la transcription marche, mais « Audio non sauvegardé » s'affiche. Fermer l'onglet pendant une coupure réseau perd le son pas encore envoyé (la page te prévient). Les cours faits avant cette version n'ont pas d'audio.

**Choix technique** : Opus dans un fichier Ogg écrit au fil de l'eau (`public/recorder.js`, `public/ogg.js`, `server/audio.js`), plutôt que `MediaRecorder` en WebM. Un WebM en cours d'écriture ne permet pas de relire un extrait seul, ce dont la reprise a besoin, et `ffmpeg` alourdirait le serveur.

## Développement

Il faut Node 22 ou plus. Le serveur n'a pas besoin de `npm install` : seul le CLI `claude` sert à l'analyse, et `test/fake-claude.js` le remplace en local.

```bash
APP_PASSWORD=test DATA_DIR=./test/data CLAUDE_BIN="node $PWD/test/fake-claude.js" npm start   # http://localhost:8000
npm test                                                                                      # tests automatiques
```

## Dépannage

| Message | Que faire |
|---|---|
| Audio non sauvegardé | Survole la pastille pour voir la raison : navigateur trop ancien, serveur injoignable… |
| Le disque du serveur est plein | Supprime d'anciens sons dans « Mes enregistrements » : l'envoi reprend tout seul. |
| Transcription incomplète | Clique sur « Reprendre ». Sur un PC lent, choisis le modèle « Rapide ». |
| Envoi refusé derrière un proxy | Autorise des requêtes d'au moins 4 Mo (`client_max_body_size 4m;` avec Nginx). |

## Notes

- Le premier lancement télécharge le modèle Whisper (≈250 Mo, mis en cache ensuite).
- Données : volume Docker `data` (cours, audio et connexion Claude). Sauvegarde-le.
- Si l'analyse dit « Claude n'est pas connecté » : vérifie `CLAUDE_CODE_OAUTH_TOKEN`.
