# Rihla (رحلة)

Anciennement « Cours Studio ». Seul le nom affiché a changé : le dépôt, le conteneur, le dossier `cours-studio`, les sauvegardes `cours-studio-…`, les variables d'environnement et l'identifiant Android gardent l'ancien nom, pour ne perdre ni données, ni réglages, ni déploiement.

Écoute un cours (Zoom ou replay) → transcription en direct → l'IA fait résumé, points clés, fiches, quiz, mindmap et graphe de connaissances.

- **Transcription** : Whisper tourne dans ton navigateur (Chrome/Edge), gratuit. Le VPS ne fait aucun calcul lourd.
- **Audio sauvegardé** : le son est compressé dans le navigateur puis envoyé à ton serveur toutes les 5 secondes, en privé.
- **Analyse** : le CLI `claude` dans le conteneur, avec ton abonnement Claude (pas d'API payante). Une autre IA est possible, avec sa clé : voir « L'IA qui analyse ».

Dans ce guide, « Claude » désigne l'IA choisie, sauf pour l'abonnement et le jeton.

## Installation sur le VPS

1. Sur **ton PC**, génère un jeton Claude : `claude setup-token` (copie le jeton affiché).
2. Sur le VPS : copie ce dossier, puis `cp .env.example .env` et remplis `APP_PASSWORD`, `DOMAIN`, `CLAUDE_CODE_OAUTH_TOKEN`.
3. Fais pointer ton domaine (enregistrement DNS A) vers l'IP du VPS.
4. `docker compose -f extras/docker-compose.yml up -d --build` (les fichiers compose et le Caddyfile sont dans `extras/`, pour un VPS sans panneau).

   **Avec un panneau comme DockPanel :** utilise « Git Deploy » sur ce dépôt (Dockerfile à la racine, port 8000, volume `/data`, variables `APP_PASSWORD` et `CLAUDE_CODE_OAUTH_TOKEN`). Il ne doit pas y avoir de fichier compose à la racine du dépôt.
5. Ouvre `https://ton-domaine` et crée ton compte : la page demande la valeur d'`APP_PASSWORD`. HTTPS est obligatoire : sans lui le navigateur refuse la capture audio.

Sans domaine : laisse `DOMAIN=localhost`, puis depuis ton PC `ssh -L 8000:localhost:8000 user@vps` et ouvre http://localhost:8000 (localhost compte comme sécurisé).

## Utilisation

**Se repérer** : Mes matières > mes modules > nom du module > cours. Le chemin s'affiche en haut de chaque page, et chaque niveau est cliquable.

- **Accueil** : une seule action en avant selon le jour (enregistrer le cours, terminer un cours resté en plan, préparer celui de demain, réviser, cocher ta pratique), puis la suite et tes statistiques. L'ordre est fixé dans `public/today.js`.
- **Mes matières** : tes matières et leurs modules, avec **Mes enregistrements** et **Organiser** juste en dessous. **Mon compte**, **Élèves** et **Se déconnecter** s'ouvrent avec ton initiale, en haut à droite. Sur ordinateur, « Se déconnecter » est aussi en bas du menu.
- **Un module** : Cours, Prochain cours, Synthèse, Examen et glossaire.
- **Un cours** : un onglet par sujet (Résumé, Points clés, Chapitres, Carte, Notions, Pratique, Fiches, Quiz) et Source (son, texte, supports, notes). Avant l'analyse, seuls Résumé et Source s'affichent. Le lecteur reste en bas quand tu changes de page.
- **Pendant un enregistrement** : un écran épuré avec le temps, l'état du son, « Important », « Pas compris » et « Terminer le cours ». « Revenir à l'appli » n'arrête rien.
- **Sur téléphone** : la barre du bas donne Accueil, Matières, Enregistrer, Réviser et Demander. Le graphe s'ouvre depuis un module ou un cours.

**Enregistrer un cours** suit quatre étapes :

1. **Préparation** : choisis un module existant ou crées-en un. Le numéro suivant et le professeur habituel sont déjà remplis. Choisis ensuite la source : Zoom, micro, fichier ou notes.
2. **Écoute** : pour Zoom ou un replay dans un onglet, coche **Partager l'audio de l'onglet** ; pour l'appli Zoom, choisis « Écran entier » et l'audio du système.
3. **Transcription** : le texte apparaît au fil du cours.
4. **Analyse** : à l'arrêt, le résumé, les fiches, la mindmap et le quiz sont générés automatiquement.

**Supports du professeur** : dans l'onglet « Source » d'un cours, dépose les PDF (ou photos) donnés par ton professeur, puis lance l'analyse. Claude s'en sert comme référence, au même titre que la transcription. Ils se rouvrent depuis « Résumé » et depuis la page du module, et les chapitres et les réponses de « Demander » peuvent y renvoyer. Un PDF déjà importé dans tes notes devient un support : change son auteur en « Professeur (support) ». Limites : 40 Mo par fichier, 20 supports et notes par cours.

**Lecture d'un PDF** : jusqu'à 15 pages, Claude le lit lui-même, schémas compris. Au-delà, un PDF tapé sans arabe est repris tel quel (`pdftotext`), sans consommer ton abonnement pour la lecture. Un long PDF scanné ou avec de l'arabe est lu par Claude 15 pages à la fois, dans la limite de 150 pages : compte plusieurs minutes.

**Importer un cours déjà enregistré** : « Enregistrer un cours », puis « Fichier audio ou vidéo » (ou glisse-le dans l'onglet « Source » d'un cours) : mp3, m4a, wav, ogg, mp4, webm… Le fichier est décodé et transcrit dans ton navigateur, plus vite que le temps réel avec une carte graphique, puis analysé automatiquement. Une version compressée du son est gardée sur ton serveur ; la vidéo et le fichier d'origine restent sur ton PC.

**Régler l'affichage** : le contenu occupe toute la largeur de la fenêtre. Glisse la barre entre le cours et le panneau du module, ou le bord droit du menu, pour changer leur largeur ; un double-clic rétablit la taille d'origine. Le réglage est gardé dans ton navigateur.

## Glossaire des termes arabes

La transcription est réglée sur le français : les termes arabes y sont souvent déformés. Pour chaque cours rangé dans un module, Claude relève ces termes (lettres latines, arabe, sens, formes mal entendues) et les ajoute au glossaire du module.

- **À vérifier** : les termes dont Claude n'est pas sûr. Valide-les, modifie-les ou retire-les. Un terme retiré n'est plus proposé.
- Les termes validés sont transmis à Claude lors des analyses suivantes, et ce que tu as écrit n'est jamais remplacé.
- **Corriger les termes** : dans l'onglet « Source » d'un cours, ce bouton remplace les formes mal entendues par le bon terme. Tu choisis lesquelles.

Le glossaire et les chapitres ajoutent une seule demande à Claude par analyse. Un cours sans module n'a pas de glossaire. Code : `server/glossary.js`, `public/terms.js`.

## Corriger un mot partout

Dans l'onglet « Source » d'un cours, sélectionne un mot mal transcrit puis « Corriger un mot partout ». La correction s'applique aux transcriptions, notes importées, résumés, fiches, examens et synthèses de tous les cours, puis à chaque nouveau passage transcrit. L'aperçu dit combien de fois le mot apparaît : vérifie qu'il n'est jamais juste ailleurs. La liste se gère dans « Organiser », et retirer une ligne ne remet pas l'ancien texte.

**Différence avec le glossaire** : le glossaire propose des corrections, cours par cours et dans un module ; ici, la correction est immédiate et générale.

## Chapitres et examen

- **Chapitres** : l'analyse découpe chaque cours. Dans « Résumé », un clic lance le son au bon moment. Sans audio, il ouvre le passage de la transcription ou de la note importée. Pour un cours analysé avant cette version, clique sur « Créer les chapitres » : le résumé et les fiches ne changent pas.
- **Examen** : dans la page d'un module, « Préparer un examen » demande à Claude 10 à 30 questions sur tous les cours analysés, y compris ceux faits seulement de notes. Chaque erreur renvoie au chapitre à revoir.
- **Scores** : ceux des examens et des quiz sont conservés.

**Choix technique** : un chapitre garde le repère de temps et le début de son passage, pas sa position. Il reste donc valable quand tu corriges le texte.

## Révision et préparation

- **Dose du jour** : 20 fiches par jour au départ, réglable dans « Réviser ». Les fiches ratées passent en premier, puis celles en retard, puis les nouvelles. Relancer une analyse garde la progression des fiches dont la question n'a pas changé.
- **Tout repasser** : « Remettre à zéro » dans l'onglet « Fiches » ou « Quiz » d'un cours, ou pour tout un module dans son onglet « Cours ». Les fiches redeviennent nouvelles et les scores de quiz sont effacés, définitivement. Les questions, les scores d'examen et le compte de fiches du jour ne changent pas, et aucune analyse n'est relancée. Le bouton n'apparaît que s'il y a quelque chose à effacer. Un élève ne remet à zéro que sa propre progression.
- **Jours de cours** : choisis-les dans l'onglet « Prochain cours » du module. La veille et le jour même, l'accueil te le rappelle et les fiches de ce module passent devant. Le rappel s'affiche dans l'appli : il n'y a pas de notification sur le téléphone ni d'e-mail.
- **Prochain cours** : « Préparer le prochain cours » demande à Claude un rappel du dernier cours, tes points fragiles (fiches ratées, erreurs d'examen, passages pas compris) et des questions à poser au professeur.
- **Marqueurs** : pendant l'écoute, « Important » et « Pas compris » notent l'instant exact. Tu retrouves ces moments dans l'onglet « Source », avec le son, et Claude en tient compte dans l'analyse.

## Mise en pratique

À chaque analyse, Claude relève une ou deux actions concrètes dites ou clairement appelées par le cours, sans avis religieux de sa part. Tu peux retirer une action ou ajouter la tienne dans l'onglet « Pratique ». L'accueil montre celles du dernier cours de chaque module, avec les sept jours de la semaine à cocher. Relancer l'analyse garde les actions déjà cochées ou ajoutées à la main. Pour un cours analysé avant cette version : « Chercher des actions ».

## Graphe des notions

**Ma progression** colore chaque notion selon tes révisions : acquise (toutes ses fiches réussies au moins trois fois de suite), en cours, fragile (une fiche ratée, ou une question ratée au dernier examen), jamais révisée. Une fiche compte pour une notion quand elle contient son nom : une notion sans fiche reste donc « jamais révisée ». Touche un état dans la légende pour le mettre en avant.


Chaque couleur est une **famille** : des notions très reliées entre elles. La famille porte le nom de sa notion la plus reliée, et un clic sur ce nom dans la légende la met en avant. Un anneau signale une notion présente dans plusieurs cours. Le fond suit le thème clair ou sombre.

Les familles sont calculées dans le navigateur à partir des liens (`public/graph.js`), sans demande à Claude. Elles peuvent donc changer quand un cours s'ajoute.

## Demander à mes cours

Pose une question en français dans « Demander », sur tous tes cours ou sur un seul module. Le serveur choisit les extraits les plus proches (transcriptions, notes importées, résumés, notions), puis Claude répond avec ces extraits seulement. Sous la réponse, chaque passage utilisé s'ouvre d'un clic : le son s'il existe, sinon le texte.

- Si tes cours n'en parlent pas, la réponse le dit. Claude ne donne pas d'avis religieux et renvoie vers ton professeur.
- Chaque question est indépendante : Claude ne se souvient pas de la précédente. Les 100 dernières sont gardées.

**Choix technique** : une recherche par mots (`server/ask.js`), aidée par le glossaire du module, plutôt qu'une base de vecteurs. Elle ne coûte rien et reste légère, mais une question formulée avec d'autres mots que ceux du cours peut manquer un passage.

## Sauvegardes et PDF

**Copie automatique** : une par jour dans `/data/backups`, les 7 dernières sont gardées (cours, transcriptions, texte des notes, fiches, réglages, questions). Elle protège d'une erreur, pas d'une panne du serveur, car elle est sur le même disque.

**Sauvegarde complète** : dans « Mon compte », onglet Sauvegardes, télécharge-la de temps en temps sur ton PC. Elle ajoute les fichiers de notes importés et, si tu le choisis, les enregistrements. Le mot de passe, le jeton Claude, les clés des autres IA et la boîte d'envoi n'y sont jamais.

**Copie automatique sur ton PC** : au même endroit, choisis un dossier une seule fois (Chrome ou Edge). Chaque jour où tu ouvres l'appli sur ce PC, la sauvegarde y est copiée (7 gardées), avec les enregistrements terminés qui manquent. Si le navigateur redemande l'accès au dossier, choisis « Autoriser à chaque visite » ; sinon, l'accueil te propose de la copier. Supprimer un enregistrement dans l'appli ne le supprime pas du PC.

**Choix technique** : le navigateur écrit dans le dossier (`public/pcbackup.js`), plutôt qu'un script Windows planifié. Rien à installer et aucun mot de passe sur le PC, mais il n'y a pas de copie les jours où l'appli n'est pas ouverte.

**Restaurer** : l'archive remplace les fichiers du même nom et laisse les autres. Dans un terminal sur le serveur, avec le nom de ton conteneur à la place de `cours-studio` :

```bash
docker cp cours-studio-2026-12-22-complet.tar.gz cours-studio:/tmp/copie.tar.gz
docker exec cours-studio tar -xzf /tmp/copie.tar.gz -C /data
docker restart cours-studio
```

Pour une copie automatique, seule la deuxième commande change : `tar -xzf /data/backups/cours-studio-2026-12-22.tar.gz -C /data`, sans la première.

Pour remettre les enregistrements copiés sur le PC, copie le contenu de leur dossier `audio` dans `/data/audio` (`docker cp audio/. cours-studio:/data/audio/`). L'écoute remarche ; une transcription interrompue ne peut plus reprendre là où elle s'était arrêtée.

**PDF** : « Télécharger le PDF », en haut de la page d'un cours (son livret) ou d'un module (son livre), quel que soit l'onglet, dès qu'un cours est analysé. Les fiches seules sont dans l'onglet « Fiches », bouton « Fiches en PDF ». Ces boutons ouvrent la fenêtre d'impression du navigateur. Choisis « Enregistrer au format PDF » comme destination ; pour une impression sur papier, garde « Couleur ». Laisse « Graphiques d'arrière-plan » coché.

Le livret d'un cours contient la couverture, le résumé en cartes, la carte mentale en pleine page, les points clés, le glossaire, les chapitres, les notions, la mise en pratique, les fiches et le quiz avec ses réponses. Une partie sans contenu n'apparaît pas. Chaque branche de la carte mentale a sa couleur, reprise dans le résumé, les points clés, les notions et les fiches ; dans le livret d'un module, chaque cours a la sienne. Un texte qu'aucune branche ne réclame reste gris. Une carte trop dense se répartit sur plusieurs pages. L'appli Android ne sait pas créer de PDF : elle affiche un message qui renvoie vers Chrome.

**Livre du module** : bouton « Télécharger le PDF » en haut du module, proposé tout seul quand tu le clôtures. Le PDF contient un sommaire cliquable, la synthèse et la carte du module, un chapitre par cours, le glossaire et toutes les fiches. Trois ajouts sont à cocher, décochés à chaque ouverture : les notes personnelles, la transcription et les PDF du professeur (150 pages au plus par document, reproduites en images). La même fenêtre donne un PDF par cours, un clic par cours car le navigateur n'enregistre qu'un fichier par fenêtre d'impression, et un livret court sans le détail des cours. Un cours sans analyse n'est pas dans le livre.

Pour les élèves, une case par module dans « Élèves » ouvre le livre, sans les trois ajouts. Elle évite de proposer le livre, mais ne cache pas les cours : un élève les lit déjà dans l'appli et peut télécharger leurs livrets.

**Choix technique** : les pages A4 sont composées dans le navigateur (`public/print.js`, `public/print.css`) au lieu de laisser Chrome découper le texte. Chrome peut supprimer les marges selon le dernier réglage de sa fenêtre et couper une carte en deux. Une bibliothèque PDF aurait ajouté une dépendance et gère mal l'arabe. Seul un bloc plus haut qu'une page entière déborde sur la suivante.

**Couleurs par thème** : l'analyse ne dit pas à quelle branche appartient un point clé. `public/themes.js` le retrouve par les mots en commun. L'autre choix, le demander à l'IA, aurait obligé à relancer l'analyse des cours existants. En contrepartie, un rapprochement peut être approximatif.

**Carte en paysage** : elle est dessinée dans une page A4 en portrait, tournée d'un quart de tour, et `page-orientation` la remet droite à l'écran dans le PDF. Un format de page différent aurait pu perturber l'impression sur papier.

**Fichiers** : `public/booklet.js` (contenu), `public/modulebook.js` (fenêtre du livre), `server/pages.js` (pages des PDF en images, avec poppler), `public/print.js` et `public/print.css` (mise en page), `public/fonts/amiri.woff2` (calligraphie, licence OFL dans le même dossier).

**Bannières** : classe `.zel` dans `public/theme.css`, motif `public/icons/zellige.svg`. Les couleurs des modules sont dans `ZELLIGE` (`public/app.js`), une par module dans l'ordre de création, assez foncées pour un texte blanc.

**Nom et logo** : `public/brand.js` pour l'interface et les PDF. À changer avec lui : `public/index.html` (titre), `public/manifest.webmanifest` (site installé sur un téléphone ou un PC), `public/icons/` (les PNG sont des exports des SVG), `mobile/capacitor.config.json`, `mobile/www/index.html` et `mobile/res/` (icône et écran de démarrage Android). L'icône de l'onglet montre le livre seul : à 16 pixels, la calligraphie est illisible. La police arabe (Noto Naskh Arabic, licence OFL) est dans `public/fonts/`.

## Mon compte

- **Créer le compte principal** : à la première ouverture, choisis ton nom, ton e-mail et un mot de passe, et entre le code du serveur (`APP_PASSWORD`). Ce compte gère les cours. Ensuite, `APP_PASSWORD` ne permet ni d'entrer ni de s'inscrire : les élèves ont leurs propres comptes (voir « Élèves »).
- **Se connecter** : e-mail et mot de passe. « Rester connecté » garde la session 30 jours ; sinon elle s'arrête avec le navigateur, au plus tard après un jour.
- **Les paramètres** (ton initiale, en haut à droite) : Profil, Sécurité, Préférences, IA, E-mails et Sauvegardes. Un élève n'a que les trois premiers. Changer l'e-mail ou le mot de passe demande le mot de passe actuel. Changer le mot de passe, ou « Déconnecter les autres appareils », ferme les autres sessions.
- **Mot de passe oublié** : change `APP_PASSWORD`, redéploie, puis ouvre « Mot de passe oublié » pour entrer ce nouveau code et choisir un mot de passe. Tes cours ne bougent pas. Un code ne sert qu'une fois.
- **IA** : voir « L'IA qui analyse ».
- **E-mails** : voir « E-mails aux élèves ».

**Choix technique** : comptes maison (`server/password.js`, scrypt), dans deux fichiers séparés : `/data/account.json` pour le compte principal (`server/account.js`), `/data/members.json` pour les élèves (`server/members.js`). Un service de connexion externe aurait ajouté une dépendance et sorti les adresses du serveur. Le jeton Claude n'est jamais saisi dans l'appli : Anthropic interdit de collecter les jetons d'abonnement d'autres personnes.

## L'IA qui analyse

Claude est utilisé par défaut, avec ton abonnement. Dans « Mon compte », onglet IA, tu peux en connecter une autre et changer quand tu veux. Une seule sert à la fois, pour les prochaines demandes ; les cours déjà analysés ne bougent pas.

1. Clique sur « Connecter » à côté de l'IA, crée une clé sur le site indiqué et colle-la. Pour « Autre IA », donne aussi l'adresse, par exemple `http://ollama:11434/v1`.
2. Choisis un modèle, puis « Utiliser ». Un court essai vérifie qu'il répond avant de l'activer.
3. « Retirer » efface la clé du serveur. Si cette IA était utilisée, Claude reprend.

| IA | Coût (relevé le 23/12/2026) | À savoir |
|---|---|---|
| Claude | Compris dans ton abonnement | Jeton dans la variable `CLAUDE_CODE_OAUTH_TOKEN` : `claude setup-token` sur ton PC, puis redéploie. |
| DeepSeek | Payant à l'usage, crédit d'avance ([prix](https://api-docs.deepseek.com/quick_start/pricing)) | Données traitées et gardées en Chine. `deepseek-v4-pro` ne lit pas les images : garde `deepseek-flash` pour les notes en photo. |
| Gemini | Gratuit limité avec les modèles Flash ([conditions](https://ai.google.dev/gemini-api/terms)) | En gratuit, les cours servent à améliorer les produits de Google. En Europe, la formule payante est demandée pour une appli ouverte à d'autres personnes, et l'usage par des moins de 18 ans est interdit. |
| Mistral | Gratuit limité, formule « Experiment » | En gratuit, les cours peuvent servir à l'entraînement. |
| ChatGPT | Payant à l'usage | Facturé à part de l'abonnement ChatGPT. |
| OpenRouter | 50 demandes gratuites par jour avec les modèles « gratuit » | Une analyse en utilise 4 ou 5. |
| Autre IA | Selon le service | Tout service au format d'OpenAI, dont Ollama. |

L'IA reçoit la transcription, les notes et les supports du cours. Elle ne reçoit ni les comptes ni la progression des élèves. Avec une autre IA que Claude, un PDF scanné est envoyé sous forme d'images : il faut un modèle qui les lit.

**Choix technique** : un seul format pour toutes les autres IA, celui d'OpenAI (`server/ai.js`), plutôt qu'une bibliothèque par service. Une IA de plus se résume à un nom et une adresse. Les clés sont dans `/data/ai.json`, lisible par le serveur seul : elles ne reviennent jamais au navigateur, et ne sont pas dans les sauvegardes. Sur un serveur neuf, il faut donc les recoller.

## Élèves

Dans « Élèves », choisis d'abord la durée d'accès de chaque module : sans limite, de 1 semaine à 1 an, ou jusqu'à une date. Il y a ensuite quatre façons d'ouvrir un module :

| Façon | Ce que tu fais | Ce que fait la personne |
|---|---|---|
| **Créer le compte** | « Créer un compte élève » : nom, e-mail, module | Elle choisit son mot de passe avec un lien, valable une fois pendant 7 jours. |
| **Valider une demande** | L'accueil t'annonce la demande : choisis le module, puis « Valider » ou « Refuser » | Elle s'inscrit sur la page de connexion, sans code. Elle ne voit rien avant ta validation. |
| **Lien d'inscription** | Envoie-le à ta classe. Il marche 30 jours, pour plusieurs élèves | Elle crée son compte et entre tout de suite, sans validation. Avec un compte, elle se connecte et le module s'ajoute. |
| **Lien sans compte** | Envoie-le, choisis sa durée (30 jours au départ) | Elle lit le module sans s'inscrire. |

« Nouveau lien » annule l'ancien, « Arrêter » le ferme. Une case, en bas de la page, coupe les demandes sans invitation.

Une fois inscrit, l'élève apparaît dans la même page. « Donner un accès » lui ouvre un autre module, avec la durée de ton choix. « Retirer » le ferme, « Supprimer » efface son compte et sa progression.

- **Le lien sans compte** montre un seul module, avec les transcriptions et les supports PDF, à toute personne qui a l'adresse : ne le publie pas si le cours doit rester entre vous. Le son n'y est jamais, même ouvert aux élèves. Fiches, quiz et examen marchent, mais rien n'est gardé. « Arrêter » ferme aussi les pages déjà ouvertes.
- **La durée du module** compte à partir du jour où chaque élève le rejoint. La changer vaut aussi pour les élèves déjà inscrits, sauf ceux à qui tu as donné une durée à part.
- **La durée d'un élève** repart d'aujourd'hui à chaque changement.
- **À la fin**, le module se ferme pour l'élève, qui voit un message avec la date. Sa progression est gardée si tu rouvres l'accès. Le lien de la classe ne rouvre ni un accès terminé, ni un accès retiré. Le compte principal garde toujours l'accès à tout.
- **Ce qu'il voit** : les cours analysés de ses modules, avec résumé, transcription, supports du professeur, fiches, quiz, examen, glossaire et graphe. Un cours pas encore analysé reste invisible.
- **Ce qu'il ne voit pas** : tes notes personnelles, tes marqueurs, tes scores, « Demander », les réglages. L'analyse a lu tes notes : le résumé peut donc en reprendre des idées et citer leur auteur.
- **Le son** est fermé au départ. Une case l'ouvre à tous les élèves : demande d'abord l'accord du professeur.
- **Sa progression** (fiches, quiz, examens, jours cochés) est la sienne, et ne change pas la tienne.
- **Mot de passe oublié** : clique sur « Nouveau mot de passe » à côté de l'élève. Il reçoit le lien par e-mail si une boîte d'envoi est connectée ; sinon, envoie-le-lui. Il est valable une fois pendant 2 jours.
- **Ses notes** : dans l'onglet « Source » d'un cours, il propose ses notes en photo, en PDF ou en texte (20 Mo par fichier, 5 en attente par cours). Rien n'est ajouté sans ton accord : l'accueil et la page « Élèves » t'annoncent les notes à valider. « Accepter » les ajoute au cours à son nom, et la prochaine analyse s'en sert ; « Refuser » efface le fichier. Il voit ta réponse au même endroit.
- **Partir** : un élève peut effacer lui-même son compte et sa progression, dans « Mon compte », onglet Sécurité.

Vingt échecs par adresse IP ou trente par adresse e-mail en dix minutes bloquent les essais. La progression des élèves est dans les sauvegardes, pas leurs comptes : sur un serveur neuf, copie aussi `/data/members.json`, sinon ils devront se réinscrire.

**Choix technique** : un visiteur sans compte passe par les mêmes routes qu'un élève (`server/student.js`), avec une session signée par une clé propre au lien. Une page publique à part aurait doublé les règles de visibilité, donc les risques d'oubli.

**Choix technique** : la fin d'un accès est calculée à chaque requête (date de départ et durée), pas enregistrée ni contrôlée par une tâche. Changer la durée d'un module vaut ainsi pour tous, tout de suite. Un accès retiré garde une trace, sinon le lien de la classe le rouvrirait.

**Choix technique** : une note proposée est gardée à part dans le cours (`server/proposals.js`), et non parmi les notes avec une marque « en attente ». L'analyse, la recherche et « Demander » lisent toutes les notes : un oubli dans l'une d'elles aurait suffi à utiliser un texte pas encore validé.

**Choix technique** : les élèves ont leurs propres routes (`server/student.js`), et tout ce qui n'y figure pas leur est refusé. Vérifier le rôle dans chaque route existante aurait demandé moins de code, mais un oubli aurait ouvert un accès. Aucune de ces routes n'appelle l'IA : ton abonnement ne sert que tes propres demandes.

## E-mails aux élèves

Au départ, l'appli n'envoie aucun e-mail : elle te donne les liens à transmettre. Pour qu'ils partent seuls, connecte une boîte dans « Mon compte », onglet E-mails. Un essai part vers ton adresse, et le réglage n'est gardé que s'il réussit.

| Boîte | Coût (relevé le 28/12/2026) | Ce qu'il faut |
|---|---|---|
| Gmail | Gratuit, avec une limite d'envois par jour | La validation en deux étapes, puis un [mot de passe d'application](https://myaccount.google.com/apppasswords). |
| Brevo | Gratuit jusqu'à [300 e-mails par jour](https://www.brevo.com/free-smtp-server) | Un compte, une adresse d'expéditeur validée et une clé SMTP. |
| Autre boîte | Selon ton hébergeur | Serveur SMTP, port (465 ou 587), identifiant et mot de passe. |

Un e-mail part quand tu crées un compte, valides une demande ou envoies un nouveau mot de passe, et quand un élève s'inscrit avec une invitation. Toi, tu en reçois un à chaque demande de compte. Un envoi raté ne bloque rien : la page donne la raison et le lien à transmettre.

Les liens des e-mails reprennent l'adresse de l'appli au moment de la connexion de la boîte. Si tu changes de domaine, retire la boîte et reconnecte-la.

**Choix technique** : un petit client SMTP (`server/mail.js`) plutôt que `nodemailer`, car le serveur n'a aucune dépendance à installer. Il refuse toute connexion non chiffrée. Le réglage est dans `/data/mail.json`, lisible par le serveur seul, pour ne pas avoir à redéployer.

## Enregistrements audio

- **Pendant le cours**, la pastille « Audio sauvegardé » confirme que le son arrive sur le serveur. Si le réseau coupe, le son attend dans l'onglet et part dès le retour de la connexion.
- **Onglet fermé, PC trop lent ou Whisper en panne** : rouvre le cours et clique sur **Reprendre**. La transcription repart de là où elle s'était arrêtée. Après une coupure brutale, attends environ une minute avant que le bouton apparaisse.
- **Réécouter** : chaque passage commence par son heure, par exemple `[12:34]`. Dans l'onglet « Source », « Réécouter » lance le son à cet endroit. Garde les repères quand tu corriges le texte ; ils sont ignorés par l'analyse et le compte de mots.
- **Télécharger le son** : bouton dans l'onglet « Source » du cours, ou dans « Mes enregistrements ». Le fichier est un `.ogg`, lisible avec VLC, Chrome ou Edge. Dans l'appli Android, il arrive dans le dossier « Téléchargements » du téléphone.
- **Mes enregistrements** (dans « Mes matières ») : écouter, télécharger ou supprimer le son en gardant le texte.
- **Importer un fichier** : le son est lu par petits morceaux et envoyé sur ton serveur, puis transcrit. Dès que « Transcription » s'affiche, tu peux fermer la page et cliquer sur « Reprendre » plus tard, même sur un autre appareil.
- **Au micro sur un téléphone** : garde Rihla au premier plan. L'écran reste allumé tout seul, car Android coupe le micro d'une appli passée en arrière-plan. Si le téléphone transcrit trop lentement (10 minutes de retard), le texte s'arrête, le son continue d'être sauvegardé, et la suite est transcrite à la fin.
- **Place** : environ 15 Mo par heure, dans `/data/audio/<cours>/`. Supprimer un cours supprime aussi son audio.

Préviens ton professeur et demande son accord avant d'enregistrer.

**Limites** : il faut Chrome ou Edge à jour ; sinon la transcription marche, mais « Audio non sauvegardé » s'affiche. Fermer l'onglet pendant une coupure réseau perd le son pas encore envoyé (la page te prévient). Les cours faits avant cette version n'ont pas d'audio.

**Choix technique** : Opus dans un fichier Ogg écrit au fil de l'eau (`public/recorder.js`, `public/ogg.js`, `server/audio.js`), plutôt que `MediaRecorder` en WebM. Un WebM en cours d'écriture ne permet pas de relire un extrait seul, ce dont la reprise a besoin, et `ffmpeg` alourdirait le serveur.

**Choix technique** : à l'import, `public/decode.js` lit le fichier au fil de l'eau avec [Mediabunny](https://github.com/Vanilagy/mediabunny) 1.66.8 (licence MPL-2.0, copie non modifiée dans `public/vendor/`, chargée seulement à l'import) et WebCodecs. `decodeAudioData` décompresse tout d'un coup : pour une heure de MP3 stéréo, la page montait à 2,5 Go de mémoire, contre environ 400 Mo maintenant. Il ne sert plus que pour les formats que WebCodecs ne lit pas.

## Appli Android

`mobile/` ne contient que ce qui est propre à Rihla ; `.github/workflows/android.yml` crée le projet Android avec Capacitor, y copie `mobile/res/` et `mobile/android-src/`, puis construit l'APK. Sur une pull request, l'APK est construit sans être publié.

- `RihlaPlugin.java` confie les téléchargements à Android (une WebView les ignore) et garde l'écran allumé pendant un enregistrement. Côté page : `public/native.js`.
- Une appli installée avant ce module affiche un message au lieu de télécharger : il faut la réinstaller depuis « Mon compte », dans Chrome.
- Limite : les exports de texte (transcription, Anki, Obsidian) et l'impression restent à faire dans le navigateur.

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
| Cette version de l'application ne sait pas télécharger | Dans Chrome, ouvre Rihla puis « Mon compte », désinstalle l'ancienne appli et installe la nouvelle. |
| Transcription incomplète | Clique sur « Reprendre ». Sur un PC lent, choisis le modèle « Rapide ». |
| Le serveur d'envoi ne répond pas | Ton hébergeur bloque peut-être le port : essaie 587 au lieu de 465 avec « Autre boîte », ou demande-lui de l'ouvrir. |
| Envoi refusé derrière un proxy | Autorise des requêtes d'au moins 4 Mo (`client_max_body_size 4m;` avec Nginx). |

## Notes

- Le premier lancement télécharge le modèle Whisper (≈250 Mo, mis en cache ensuite).
- Données : volume Docker `data` (cours, audio, comptes, clés des IA et boîte d'envoi). Voir « Sauvegardes et PDF ».
- Si l'analyse dit « Claude n'est pas connecté » : vérifie `CLAUDE_CODE_OAUTH_TOKEN`, puis « Tester la connexion » dans l'onglet IA.
