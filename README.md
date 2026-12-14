# Conquer 5187 — serveur privé + client navigateur

Serveur privé Conquer Online (patch 5187, World Conquer / Comet) jouable dans le navigateur.

- `bridge/` : passerelle Node.js WebSocket ↔ serveurs de jeu (chiffrements TQ, RC5, Blowfish, Diffie-Hellman), sert aussi le client.
- `web/public/` : client navigateur (Three.js) — cartes isométriques, personnages 3D C3, combat, PNJ, inventaire, boutiques, mini-carte, sons.
- `tools/` : conversion des fichiers du client officiel (cartes, modèles, textures, sons, données) en formats web.
- `deploy/` : installation automatique sur Ubuntu 24.04.

Aucun fichier du jeu n'est inclus : l'installation télécharge le client officiel 5156 et ses patchs depuis
l'archive TQ Digital (archive.org) et assemble le 5187 sur le serveur.

## Installation sur un VPS Ubuntu 24.04 (root)

```bash
git clone <ce dépôt> conquer && bash conquer/deploy/install.sh
```

Le script demande un nom de compte et un mot de passe, puis installe tout (30 à 60 minutes).
À la fin il affiche l'adresse `https://<ip>.sslip.io` à ouvrir dans le navigateur.

Commandes utiles :

```bash
systemctl status conquer-account conquer-game conquer-bridge
journalctl -u conquer-bridge -f
```

Voir NOTICE.md pour les crédits.

## Réglages et mises à jour (sur le VPS)

- **Taux** (XP, drops, argent, Météores, Dragonballs…) : `sudo nano /opt/conquer/rates.conf`, puis on enregistre.
  C'est pris en compte en quelques secondes, sans redémarrage.
- **Mise à jour** (nouveau code poussé sur GitHub) : `sudo conquer-update`.
  Cette commande ne touche ni aux personnages ni aux taux.
- **Mises à jour automatiques** : le VPS vérifie GitHub toutes les 5 minutes et lance `conquer-update` tout seul
  s'il y a du nouveau. Le journal est dans `/var/log/conquer-update.log`.
  Pour désactiver : `sudo systemctl disable --now conquer-autoupdate.timer`.

## Sauvegarde, mise en sommeil, restauration

Le code est sur GitHub et le client 5187 se re-télécharge à l'installation : seuls les comptes, les personnages
et les réglages du serveur sont à sauvegarder.

1. **Sauvegarder** : `sudo bash /opt/conquer/deploy/backup.sh --lien`
   Crée `/root/conquer-sauvegarde-AAAAMMJJ-HHMM.tar.gz` (bases `account_zf` et `zf`, fichiers `.config`,
   `rates.conf`) et affiche un lien de téléchargement valable 30 minutes. Sans `--lien`, récupérer l'archive par
   SFTP. L'archive contient les mots de passe : ne jamais la publier.
2. **Mettre en sommeil** : `sudo bash /opt/conquer/deploy/stop.sh` arrête et désactive les services et les mises à
   jour automatiques sans rien effacer. `stop.sh --suppr` efface aussi `/opt/conquer` et les bases (après avoir
   récupéré la sauvegarde !).
3. **Reprendre** sur un serveur neuf : installer (`deploy/install.sh`, voir plus haut), envoyer l'archive sur le
   serveur, puis `sudo bash /opt/conquer/deploy/restore.sh /root/conquer-sauvegarde-….tar.gz`.

## Création de comptes

Les joueurs créent leur compte depuis l'écran d'accueil (« Créer un compte ») : compte joueur normal,
3 créations au plus par adresse IP et par heure. Pour désactiver la création de comptes, ajouter `SIGNUP=off`
à la ligne `Environment=` de `/etc/systemd/system/conquer-bridge.service`, puis
`systemctl daemon-reload && systemctl restart conquer-bridge`.

