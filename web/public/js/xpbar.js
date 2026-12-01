// Jauge des compétences XP, comme le client d'origine : une rangée de blocs (vert → bleu → rouge, ani/effect.ani
// [XpBlock]) qui se vide pendant la durée de l'effet, avec une lueur de flammes. Elle sert aussi :
//  - à l'XP pleine : 20 s pour lancer une compétence XP avant que la jauge ne retombe à zéro ;
//  - à Oblivion (Moine) : une rangée d'orbes qui se remplissent à chaque monstre tué (plus d'orbes, plus d'XP à la fin) ;
//  - au vol (Fly) : bouton « Descendre ».
const BLOCKS = 20;

export class XpBar {
  constructor({ onLand } = {}) {
    this.onLand = onLand;
    const st = document.createElement('style');
    st.textContent = `
#xpbar { position: fixed; left: 50%; transform: translateX(-50%); bottom: calc(var(--cbar-h, 141px) + 92px); z-index: 23;
  display: none; flex-direction: column; align-items: center; gap: 3px; pointer-events: none; }
#xpbar .lbl { font: bold 11px Verdana; color: #ffe9a8; text-shadow: 1px 1px 0 #000, -1px -1px 0 #000, 0 0 6px #f60; }
#xpbar .row { position: relative; display: flex; gap: 2px; padding: 3px 4px; background: rgba(10,10,10,.6); border: 1px solid #c9a94a; border-radius: 3px; }
#xpbar .row::before { content: ''; position: absolute; inset: -14px -6px -2px; pointer-events: none; opacity: .55; mix-blend-mode: screen;
  background: url(/ui/light/firelight.webp) 0 0 / 800% 100% no-repeat; animation: xpfl 0.8s steps(8) infinite; }
@keyframes xpfl { from { background-position: 0 0; } to { background-position: 114.2857% 0; } }
#xpbar .b { width: 12px; height: 12px; background-size: 100% 100%; opacity: .18; }
#xpbar .b.on { opacity: 1; }
#xpbar .o { width: 10px; height: 10px; border-radius: 50%; border: 1px solid #b48cff; background: rgba(40,20,60,.8); }
#xpbar .o.on { background: radial-gradient(circle at 35% 35%, #fff, #c9a0ff 40%, #6b2fd0); box-shadow: 0 0 6px #b48cff; }
#xpland { position: fixed; right: 16px; bottom: calc(var(--cbar-h, 141px) + 12px); z-index: 23; display: none; pointer-events: auto;
  padding: 6px 12px; font: bold 12px Verdana; color: #fff; background: linear-gradient(#3a6aa8, #1d3d66); border: 1px solid #9cc4ff;
  border-radius: 4px; cursor: pointer; text-shadow: 1px 1px 0 #000; }
#xpland small { display: block; font-weight: normal; font-size: 10px; color: #cfe3ff; }`;
    document.head.append(st);
    this.el = Object.assign(document.createElement('div'), { id: 'xpbar' });
    this.el.innerHTML = '<div class="lbl"></div><div class="row"></div>';
    document.body.append(this.el);
    this.land = Object.assign(document.createElement('button'), { id: 'xpland' });
    this.land.onclick = () => this.onLand?.();
    document.body.append(this.land);
    this.timers = new Map();   // clé → { label, until, total, orbs?, max? }
    setInterval(() => this.render(), 250);
  }

  /** Démarre ou met à jour une jauge : `secs` restantes sur `total`. secs = 0 l'efface. */
  set(key, label, secs, total = secs, extra = {}) {
    if (!secs) this.timers.delete(key);
    else this.timers.set(key, { label, until: Date.now() + secs * 1000, total: Math.max(total, secs), ...extra });
    this.render();
  }

  clear(key) { this.timers.delete(key); this.render(); }

  render() {
    const now = Date.now();
    for (const [k, t] of this.timers) if (t.until <= now) this.timers.delete(k);
    // Priorité : Oblivion (orbes) > compétence active > XP prête.
    const t = this.timers.get('oblivion') ?? this.timers.get('skill') ?? this.timers.get('ready');
    const fly = this.timers.get('fly');
    this.land.style.display = fly ? 'block' : 'none';
    if (fly) this.land.innerHTML = `Descendre<small>Vol : ${Math.ceil((fly.until - now) / 1000)} s</small>`;
    if (!t) { this.el.style.display = 'none'; return; }
    const left = Math.max(0, (t.until - now) / 1000), frac = left / t.total;
    this.el.style.display = 'flex';
    this.el.querySelector('.lbl').textContent = `${t.label} · ${Math.ceil(left)} s`;
    const row = this.el.querySelector('.row');
    if (t.orbs != null) {
      const max = t.max ?? 30;
      if (row.childElementCount !== max || !row.firstElementChild?.classList.contains('o'))
        row.innerHTML = '<i class="o"></i>'.repeat(max);
      [...row.children].forEach((o, i) => o.classList.toggle('on', i < t.orbs));
      return;
    }
    if (row.childElementCount !== BLOCKS || !row.firstElementChild?.classList.contains('b')) row.innerHTML = '<i class="b"></i>'.repeat(BLOCKS);
    const on = Math.ceil(frac * BLOCKS), col = frac > 2 / 3 ? 'g' : frac > 1 / 3 ? 'b' : 'r';
    [...row.children].forEach((b, i) => { b.classList.toggle('on', i < on); b.style.backgroundImage = `url(/ui/xp/${col}.webp)`; });
  }
}
