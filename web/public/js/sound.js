// Music regions (MusicRegion.ini) and a few sound effects from the original client.
export class Sound {
  constructor() {
    this.enabled = true;
    this.sfx = 1;          // volume des sons (Options)
    this.data = null;
    this.music = new Audio();
    this.music.loop = true;
    this.music.volume = 0.35;
    this.track = '';
    fetch('/sound/sounds.json').then((r) => r.json()).then((d) => { this.data = d; }).catch(() => {});
  }

  toggle() {
    this.enabled = !this.enabled;
    if (!this.enabled) this.music.pause(); else if (this.track) this.music.play().catch(() => {});
    return this.enabled;
  }

  /** Pick the music of the region containing the hero. */
  updateMusic(mapId, x, y) {
    if (!this.data) return;
    const r = this.data.music.find((m) => m.map === mapId && x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h)
      ?? this.data.music.find((m) => m.map === mapId);
    const track = r ? `/${r.tracks[0]}` : '';
    if (track === this.track) return;
    this.track = track;
    if (!track) { this.music.pause(); return; }
    this.music.src = track;
    if (this.enabled) this.music.play().catch(() => {});
  }

  play(file, volume = 0.6) {
    if (!this.enabled || !file) return;
    // Les sons exportés sont en minuscules (MagicType.dat écrit « sound/Health.wav ») : le serveur web est sensible à la casse.
    const a = new Audio((file.startsWith('/') ? file : `/${file}`).toLowerCase());
    a.volume = Math.max(0, Math.min(1, volume * this.sfx));
    a.play().catch(() => {});
  }

  /** Sound for a body/weapon/action triple from ActionSound.ini, if any. */
  action(body, weapon, action) {
    const a = this.data?.actions;
    if (!a) return;
    const f = a[`${body}.${weapon}.${action}`] ?? a[`${body}.999.${action}`];
    if (f) this.play(f, 0.5);
  }
}
