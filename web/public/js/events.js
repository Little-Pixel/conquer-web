// Agenda des événements (heure de Paris, comme le serveur) : prochaine séance, compte à rebours, « Y aller »,
// et rappel en bandeau 5 minutes avant le début des événements hebdomadaires / quotidiens.

const CSS = `
#ev { right: 140px; top: 110px; width: min(400px, 96vw); max-height: calc(100vh - 170px); overflow-y: auto; display: none; }
#ev .e { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; padding: 7px 12px; border-top: 1px solid #3a2c14; }
#ev .e b { color: #ffe08a; } #ev .e small { color: #b9a77e; grid-column: 1 / -1; line-height: 1.35; }
#ev .e .t { color: #9fe39f; font-variant-numeric: tabular-nums; text-align: right; }
#ev .e.now .t { color: #ff9f6a; font-weight: bold; }
#ev .e button { grid-column: 1 / -1; justify-self: start; margin: 2px 0 0; padding: 2px 10px; }
`;

// days : jours de la semaine (0 = dimanche) ; hours : [h, m] de début ; dur : minutes pendant lesquelles on peut y aller.
export const EVENTS = [
  { k: 'pk', name: 'Tournoi PK hebdomadaire', days: [6], hours: [[20, 0]], dur: 20, remind: true,
    info: 'Inscriptions de 20:00 à 20:19 auprès de GeneralBravery, combat à 20:20 : le dernier debout gagne 1 DragonBall + 1 000 CPs (2e : 5 Meteors, 3e : 2).',
    where: { map: 1002, x: 444, y: 248 } },
  { k: 'dis', name: 'Dis City', days: [1, 3, 5], hours: [[20, 0]], dur: 5, remind: true,
    info: 'Niveau 110+. Entrée de 20:00 à 20:05 par SolarSaint (Ape City 532,480) : HellGate (5 SoulStones), HellHall, HellCloister puis UltimatePluto. Gros gains d\'expérience.',
    where: { map: 1020, x: 530, y: 482 } },
  { k: 'quiz', name: 'Quiz Show', days: null, hours: [[4, 0], [14, 0], [21, 0]], dur: 15, remind: true,
    info: '20 questions, jouable de partout : de l\'expérience pour tous, davantage pour le podium.' },
  { k: 'gano', name: 'Boss : Ganoderma (niv. 72)', hourly: 15, dur: 30,
    info: 'Apparaît toutes les heures à la minute 15 dans la forêt de Phoenix Castle.', where: { map: 1011, x: 655, y: 768 } },
  { k: 'titan', name: 'Boss : Titan (niv. 77)', hourly: 16, dur: 30,
    info: 'Apparaît toutes les heures à la minute 16 dans le canyon d\'Ape City.', where: { map: 1020, x: 393, y: 585 } },
  { k: 'gw', name: 'Guerre de guilde', days: [1], hours: [[12, 0]], dur: 6 * 1440 + 180,
    info: 'Le poteau de la GuildArea (GuildController de Twin City) s\'attaque du lundi 12:00 au dimanche 15:00.' },
];

/** Prochaine séance { start, end } (Date) d'un événement, ou celle en cours. */
export function nextRun(ev, now = new Date()) {
  const cands = [];
  if (ev.hourly != null) {
    for (let h = -1; h <= 1; h++) {
      const d = new Date(now); d.setHours(now.getHours() + h, ev.hourly, 0, 0); cands.push(d);
    }
  } else {
    for (let day = -7; day <= 7; day++) {
      const d0 = new Date(now); d0.setDate(now.getDate() + day);
      if (ev.days && !ev.days.includes(d0.getDay())) continue;
      for (const [h, m] of ev.hours) { const d = new Date(d0); d.setHours(h, m, 0, 0); cands.push(d); }
    }
  }
  const runs = cands.map((start) => ({ start, end: new Date(+start + ev.dur * 60000) })).sort((a, b) => a.start - b.start);
  return runs.find((r) => r.end > now);
}

const fmt = (ms) => {
  const m = Math.ceil(ms / 60000);
  if (m < 60) return `dans ${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `dans ${h} h ${String(m % 60).padStart(2, '0')}` : `dans ${Math.floor(h / 24)} j`;
};
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

export class Events {
  /** api : { travel(where), announce(text) } */
  constructor(api) {
    this.api = api;
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.el = Object.assign(document.createElement('div'), { id: 'ev', className: 'soc' });
    document.body.append(this.el);
    this.el.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'close') this.toggle(false);
      if (b.dataset.a === 'go') { const ev = EVENTS.find((x) => x.k === b.dataset.k); if (ev?.where) this.api.travel(ev.where); }
    };
    this.reminded = new Set();
    setInterval(() => this.tick(), 15000);
  }

  toggle(open = this.el.style.display !== 'block') {
    this.el.style.display = open ? 'block' : 'none';
    if (open) this.render();
  }

  tick() {
    const now = new Date();
    for (const ev of EVENTS) {
      if (!ev.remind) continue;
      const r = nextRun(ev, now), left = r.start - now, key = `${ev.k}@${+r.start}`;
      if (left > 0 && left <= 5 * 60000 && !this.reminded.has(key)) {
        this.reminded.add(key);
        this.api.announce(`${ev.name} ${fmt(left)} !`);
      }
    }
    if (this.el.style.display === 'block') this.render();
  }

  render() {
    const now = new Date();
    const rows = EVENTS.map((ev) => ({ ev, r: nextRun(ev, now) })).sort((a, b) => a.r.start - b.r.start);
    this.el.innerHTML = `<h4>Événements <span data-a="close" style="cursor:pointer">✕</span></h4>` + rows.map(({ ev, r }) => {
      const live = r.start <= now;
      const when = live ? 'en cours' : fmt(r.start - now);
      const at = ev.hourly != null ? `chaque heure à :${ev.hourly}` : `${ev.days ? ev.days.map((d) => DAYS[d]).join(' ') : 'tous les jours'} ${ev.hours.map(([h, m]) => `${h}:${String(m).padStart(2, '0')}`).join(', ')}`;
      return `<div class="e${live ? ' now' : ''}"><b>${ev.name}</b><span class="t">${when}</span>
        <small>${at} — ${ev.info}</small>${ev.where ? `<button data-a="go" data-k="${ev.k}">Y aller</button>` : ''}</div>`;
    }).join('') + '<small style="display:block;padding:6px 12px;opacity:.7">Heures de Paris. Un rappel s\'affiche 5 minutes avant les événements.</small>';
  }
}
