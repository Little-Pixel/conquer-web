// Réglages du joueur gardés dans le navigateur ET sur le serveur (par compte), pour les retrouver
// d'un appareil à l'autre : barre F1–F10, options, chasse auto, taille du chat.
let conn = null;

export const prefs = {
  get(key) { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage indisponible */ }
    conn?.sendJson({ op: 'prefs_set', key, value });
  },
  /** Après connexion : demande les réglages du compte. */
  attach(c) { conn = c; c.sendJson({ op: 'prefs_get' }); },
  /** Réponse du serveur : il fait foi ; s'il n'a encore rien, on lui envoie ce que ce navigateur connaît. */
  receive(server) {
    const keys = Object.keys(server ?? {});
    if (!keys.length) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k?.startsWith('co-')) conn?.sendJson({ op: 'prefs_set', key: k, value: this.get(k) });
        }
      } catch { /* stockage indisponible */ }
      return false;
    }
    for (const k of keys) try { localStorage.setItem(k, JSON.stringify(server[k])); } catch { /* idem */ }
    return true;
  },
};
