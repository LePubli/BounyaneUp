# Cours Studio

Écoute un cours (Zoom ou replay) → transcription en direct → Claude fait résumé, points clés, fiches, quiz, mindmap et graphe de connaissances.

- **Transcription** : Whisper tourne dans ton navigateur (Chrome/Edge), gratuit. Le VPS ne fait aucun calcul lourd.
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

Nouveau cours → « Onglet ou ordinateur » → choisis l'onglet Zoom/replay et coche **Partager l'audio de l'onglet** (appli Zoom : « Écran entier » + audio du système). À l'arrêt, tout est généré automatiquement.

**Importer un cours déjà enregistré** : dans l'atelier, « Importer un fichier » (ou glisse-le sur la page) : mp3, m4a, wav, ogg, mp4, webm… Le fichier est décodé et transcrit dans ton navigateur, plus vite que le temps réel avec une carte graphique, puis analysé automatiquement. Il reste sur ton PC.

## Notes

- Le premier lancement télécharge le modèle Whisper (≈250 Mo, mis en cache ensuite).
- Données : volume Docker `data` (cours + connexion Claude). Sauvegarde-le.
- Si l'analyse dit « Claude n'est pas connecté » : vérifie `CLAUDE_CODE_OAUTH_TOKEN`.
