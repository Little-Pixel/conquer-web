// Guide de progression : selon le niveau, la classe et l'équipement, indique la prochaine étape
// (promotion, sorts à apprendre, zone de chasse, qualité / niveau / +1 / gemmes, renaissance) et y emmène.
// Les données viennent du serveur (data/game.json : hunt, masters) ; les PNJ et portails sont ceux de la base.

const MAPS = { 1002: 'Twin City', 1004: 'Centre de promotion', 1011: 'Phoenix Castle', 1020: 'Ape Mountain', 1000: 'Desert City',
  1015: 'Bird Island', 1001: 'Mystic Castle', 1036: 'Marché' };

// Comment rejoindre une carte depuis Twin City (portails de la carte ou Conductress, 100 argent).
const ROUTE = {
  1004: { map: 1002, x: 401, y: 387, how: 'Portail du Centre de promotion, dans Twin City' },
  1011: { map: 1002, x: 435, y: 440, how: 'Conductress de Twin City → Phoenix Castle' },
  1020: { map: 1002, x: 435, y: 440, how: 'Conductress de Twin City → Ape Mountain' },
  1000: { map: 1002, x: 435, y: 440, how: 'Conductress de Twin City → Desert City' },
  1015: { map: 1002, x: 435, y: 440, how: 'Conductress de Twin City → Bird Island' },
  1036: { map: 1002, x: 435, y: 440, how: 'Conductress de Twin City → Market' },
  1001: { map: 1000, x: 77, y: 319, how: 'Portail ouest de Desert City' },
};

// Pour revenir à Twin City depuis une autre carte.
const EXIT = {
  1004: { x: 51, y: 73, how: 'Portail de sortie du Centre de promotion → Twin City' },
  1036: { x: 215, y: 220, how: 'Mark.Controller te ramène gratuitement à Twin City' },
  1011: { x: 228, y: 255, how: 'Conductress de Phoenix Castle → Twin City' },
  1020: { x: 566, y: 622, how: 'Conductress d\'Ape Mountain → Twin City' },
  1015: { x: 789, y: 566, how: 'Conductress de Bird Island → Twin City' },
  1000: { x: 478, y: 631, how: 'Conductress de Desert City → Twin City' },
};

// Maîtres de classe (Centre de promotion) : profession // 10 → PNJ.
const MASTER = { 1: ['TrojanStar', 44, 33], 2: ['WarriorGod', 33, 65], 4: ['ArcherGod', 33, 53], 5: ['WindSage', 33, 41], 10: ['TaoistMoon', 56, 33], 13: ['TaoistMoon', 56, 33], 14: ['TaoistMoon', 56, 33] };
const PROMO_LEVELS = [15, 40, 70, 100, 110];
const FIRE_ONLY = new Set(['1125', '1150', '1120', '1180']);
const WATER_ONLY = new Set(['1055', '1075', '1085', '1090', '1095', '1100', '1175', '1170', '1280', '1050']);

const SLOTS = { 1: 'casque', 2: 'collier', 3: 'armure', 4: 'arme', 6: 'anneau', 8: 'bottes' };
const QUALITY = ['', '', '', 'Normal', 'Normal', 'Normal', 'Raffiné', 'Unique', 'Élite', 'Super'];
const DRAGONBALL = 1088000, METEOR = 1088001;

const CSS = `
#guide { left: 10px; top: 104px; width: 250px; z-index: 24; max-height: calc(100vh - 116px); overflow-y: auto; }
#guide h4 { cursor: pointer; }
#guide .g { padding: 6px 10px; border-bottom: 1px solid #3a2e1c; line-height: 1.4; }
#guide .g b { color: var(--gold); font-weight: normal; }
#guide .g small { color: #b9a77e; display: block; }
#guide .g button { margin: 4px 0 0; }
#guide.min .g:not(:first-of-type) { display: none; }
#soc-team { top: 200px !important; }
`;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Guide {
  /** api : { state, travel([x, y]), chat, openWindow(id) } */
  constructor(api) {
    this.api = api;
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.el = Object.assign(document.createElement('div'), { id: 'guide', className: 'soc min' });
    document.body.append(this.el);
    let hidden = false;
    try { hidden = localStorage.getItem('co-guide') === 'off'; } catch { /* stockage indisponible */ }
    this.el.style.display = hidden ? 'none' : 'block';
    this.el.onclick = (e) => {
      if (e.target.closest('h4')) { this.el.classList.toggle('min'); return; }
      const b = e.target.closest('button[data-i]'); if (!b) return;
      this.go(this.steps[Number(b.dataset.i)]);
    };
    setInterval(() => this.render(), 3000);
  }

  toggle() {
    const on = this.el.style.display === 'none';
    this.el.style.display = on ? 'block' : 'none';
    try { localStorage.setItem('co-guide', on ? 'on' : 'off'); } catch { /* idem */ }
    this.render();
  }

  /** Va vers une étape : même carte → on marche ; sinon on mène au portail ou à la Conductress. */
  go(step) {
    const w = step?.where; if (!w) return;
    const here = this.api.state.mapId;
    if (w.map === here) return this.api.travel([w.x, w.y]);
    const r = ROUTE[w.map];
    if (r && r.map === here) { this.api.chat(`${r.how}.`, 'sys'); return this.api.travel([r.x, r.y]); }
    const exit = EXIT[here];
    if (exit && here !== 1002) { this.api.chat(`D'abord : ${exit.how}.`, 'sys'); return this.api.travel([exit.x, exit.y]); }
    this.api.chat(`Destination : ${MAPS[w.map] ?? w.map} (${w.x}, ${w.y})${r ? ` — ${r.how}` : ''}.`, 'sys');
  }

  compute() {
    const st = this.api.state, u = st.user, data = st.data, ui = st.ui;
    if (!u || !data || !ui) return [];
    const out = [];
    const lv = u.level, prof = u.profession, base = Math.floor(prof / 10);
    const items = [...ui.items.values()];
    const bag = items.filter((i) => i.position === 0);
    const count = (t) => bag.filter((i) => i.itemtype === t).reduce((n, i) => n + Math.max(1, i.amount || 1), 0);
    const master = MASTER[base];

    // 1. Promotion
    const taoist = base >= 10;
    const stage = taoist ? (prof === 100 ? 0 : prof === 101 ? 1 : (prof % 10)) : prof % 10;
    if (master && stage < 5 && lv >= PROMO_LEVELS[stage]) {
      out.push({ k: 'promo', title: 'Promotion disponible',
        text: `Niveau ${PROMO_LEVELS[stage]} atteint : va voir <b>${master[0]}</b> au Centre de promotion pour ta ${stage + 1}<sup>e</sup> promotion${taoist && stage === 1 ? ' (choix Eau ou Feu)' : ''}. Certaines promotions demandent un objet : le maître te le dira.`,
        where: { map: 1004, x: master[1], y: master[2] } });
    }

    // 2. Sorts à apprendre
    const names = [];
    const teachers = taoist ? (prof <= 101 ? ['Taoist'] : ['Taoist', 'TaoistMoon']) : master ? [master[0]] : [];
    for (const t of teachers) {
      for (const [id, need] of Object.entries(data.masters?.[t] ?? {})) {
        if (!need || need > lv || ui.skills.has(Number(id)) || !data.magic[id]) continue;
        if (taoist && Math.floor(prof / 10) === 13 && FIRE_ONLY.has(id)) continue;
        if (taoist && Math.floor(prof / 10) === 14 && WATER_ONLY.has(id)) continue;
        names.push(`${data.magic[id].n} (niv. ${need})`);
      }
    }
    if (names.length && master) {
      const who = teachers.includes('Taoist') && prof <= 101 ? ['Taoist', 60, 33] : master;
      out.push({ k: 'skills', title: 'Nouveaux sorts', text: `À apprendre auprès de <b>${who[0]}</b> : ${names.slice(0, 4).join(', ')}${names.length > 4 ? '…' : ''}.`,
        where: { map: 1004, x: who[1], y: who[2] } });
    }

    // 3. Zone de chasse : monstres de ton niveau (un peu au-dessus rapporte plus).
    const hunt = (data.hunt ?? []).filter(([, , l]) => l >= lv - 4 && l <= lv + 3)
      .sort((a, b) => Math.abs(a[2] - lv - 1) - Math.abs(b[2] - lv - 1));
    const best = hunt[0] ?? (data.hunt ?? []).filter(([, , l]) => l <= lv).pop();
    if (best) {
      const alt = hunt.slice(1, 3).map(([m, n, l]) => `${n} (${l}, ${MAPS[m] ?? m})`).join(', ');
      out.push({ k: 'hunt', title: 'Où chasser', text: `<b>${best[1]}</b> (niv. ${best[2]}) — ${MAPS[best[0]] ?? best[0]} (${best[3]}, ${best[4]}).${alt ? `<small>Aussi : ${alt}</small>` : ''}`,
        where: { map: best[0], x: best[3], y: best[4] } });
    }

    // 4. Équipement
    const eq = Object.fromEntries(items.filter((i) => i.position > 0 && i.position < 10).map((i) => [i.position, i]));
    const missing = Object.entries(SLOTS).filter(([p]) => !eq[p]).map(([, n]) => n);
    if (missing.length && lv >= 5) out.push({ k: 'gear', title: 'Équipement incomplet', text: `Il te manque : ${missing.join(', ')}. Boutiques de Twin City (forgeron, armurier, bijoutier) ou butin des monstres.` });
    const old = Object.values(eq).filter((i) => (data.items[i.itemtype]?.lv ?? lv) + 15 <= lv && SLOTS[i.position]);
    if (old.length) {
      out.push({ k: 'meteor', title: 'Équipement en retard',
        text: `${old.map((i) => esc(data.items[i.itemtype]?.n)).slice(0, 3).join(', ')} : monte son niveau avec des <b>Météores</b> (fenêtre Amélioration → Niveau) ou remplace-le. Tu as ${count(METEOR)} Météore(s).`,
        win: 'imp' });
    }
    const low = Object.values(eq).filter((i) => SLOTS[i.position] && i.itemtype % 10 < 7);
    if (lv >= 30 && low.length) {
      const it = low[0];
      out.push({ k: 'quality', title: 'Qualité Unique',
        text: `Ton ${SLOTS[it.position]} est ${QUALITY[it.itemtype % 10] || 'Normal'}. Les DragonBalls font monter la qualité (Normal → Raffiné → Unique → Élite → Super) : fenêtre Amélioration → Qualité. Tu as ${count(DRAGONBALL)} DragonBall(s). Les objets Uniques tombent aussi parfois des monstres.`,
        win: 'imp' });
    }
    if (lv >= 40 && Object.values(eq).every((i) => !i.plus)) {
      out.push({ k: 'plus', title: 'Objets +1',
        text: 'Les monstres lâchent parfois des objets +1 et des pierres +1. Dans la Forge, ajoute-les à un équipement du même type pour le monter en +1, +2… (les + augmentent attaque et défense).',
        win: 'craft' });
    }
    const w = eq[4];
    if (w && lv >= 50) {
      const gems = bag.filter((i) => Math.floor(i.itemtype / 1000) === 700);
      if (w.gem1 === 0) {
        out.push({ k: 'socket', title: 'Trou dans l\'arme',
          text: `<b>ArtisanOu</b> (Bird Island, 756, 545) perce le 1<sup>er</sup> trou d'une arme contre 1 DragonBall. Tu pourras y sertir une gemme (Dragon : attaque, Phénix : magie, Fureur : précision…).`,
          where: { map: 1015, x: 756, y: 545 } });
      } else if ((w.gem1 === 255 || w.gem2 === 255)) {
        out.push({ k: 'gem', title: 'Sertir une gemme',
          text: gems.length ? `Tu as ${gems.length} gemme(s). Déséquipe l'arme, ouvre Amélioration, clique l'arme puis « Sertir ».`
            : 'Ton arme a un trou vide. Les gemmes tombent des monstres et des mines ; <b>JewelerLau</b> (Marché, 240, 256) en compose de meilleures (Normale → Raffinée → Super).',
          where: gems.length ? null : { map: 1036, x: 240, y: 256 }, win: gems.length ? 'imp' : null });
      }
    }

    // Ticket débutant (dernier pack débutant) : à échanger contre une arme Super.
    if (bag.some((i) => i.itemtype === 723788 || i.itemtype === 723789)) {
      out.unshift({ k: 'ticket', title: 'Beginner Ticket', text: 'Échange-le chez <b>MasterLi</b> (Marché, 319, 232) contre une <b>arme Super</b> de ton choix.',
        where: { map: 1036, x: 319, y: 232 } });
    }

    // 5. Renaissance (1re chez Eternity, 2e chez RebirthMaster) et sorts de renaissance (MightyTao).
    const top = taoist ? prof % 10 === 5 && prof >= 130 : prof % 10 === 5;
    const need = prof >= 130 && prof < 140 ? 110 : 120;
    const reborn = u.reborn ?? 0;
    if (reborn < 2 && lv >= need && !top) {
      out.push({ k: 'reborn', title: 'Renaissance', text: `Pour renaître il faut d'abord la dernière promotion de ta classe (niveau ${need} déjà atteint) : va voir <b>${master?.[0] ?? 'ton maître de classe'}</b>.`,
        where: master ? { map: 1004, x: master[1], y: master[2] } : null });
    } else if (reborn === 0 && lv >= need) {
      out.push({ k: 'reborn', title: '1re renaissance', text: `<b>Eternity</b> (Marché, 298, 217) te fait renaître contre une <b>CelestialStone</b> (Boutique CPs, ou 7 gemmes normales + 1 CleanWater chez Celestine, Twin City 365, 92). Tu repars au niveau 15 avec des points à répartir librement, tu choisis ta nouvelle classe et gardes certains sorts.${count(721259) ? ' <small>Tu as la CelestialStone.</small>' : ''}`,
        where: { map: 1036, x: 298, y: 217 } });
    } else if (reborn === 1 && lv >= 120) {
      const token = count(723701);
      out.push({ k: 'reborn2', title: '2e renaissance', text: token
        ? 'Utilise ton <b>Exemption Token</b> (inventaire), puis parle au <b>RebirthMaster</b> (Marché, 293, 220) → « 2nd Rebirth ». Tu y gagnes le sort <b>Bless</b> et une aura.'
        : 'Achète un <b>Exemption Token</b> à la Boutique CPs, utilise-le, puis parle au <b>RebirthMaster</b> (Marché, 293, 220) → « 2nd Rebirth ». Tu y gagnes le sort <b>Bless</b> et une aura.',
        where: token ? { map: 1036, x: 293, y: 220 } : null, win: token ? null : 'mall' });
    }
    if (reborn >= 1 && lv >= 15 && !ui.skills.has(4000)) {
      const ore = count(1072031);
      out.push({ k: 'guard', title: 'Sort de renaissance : SummonGuard', text: `<b>MightyTao</b> (Centre de promotion, 66, 33) enseigne <b>SummonGuard</b> (un garde qui combat à tes côtés) contre un <b>EuxeniteOre</b>${ore ? ' — tu en as un' : ' (minerai des mines)'}. Dès le niveau 40, il enseigne aussi l'invocation propre à ta classe.`,
        where: { map: 1004, x: 66, y: 33 } });
    }
    return out;
  }

  render() {
    if (this.el.style.display === 'none') return;
    this.steps = this.compute();
    const min = this.el.classList.contains('min');
    this.el.innerHTML = `<h4>📜 Guide ${this.steps.length ? `(${this.steps.length})` : ''} <span>${min ? '▸' : '▾'}</span></h4>` +
      (this.steps.map((s, i) => `<div class="g"><b>${s.title}</b><br>${s.text}
        ${s.where ? `<br><button data-i="${i}">${s.where.map === this.api.state.mapId ? 'Y aller' : 'Itinéraire'}</button>` : ''}
        ${s.win ? `<br><button data-w="${s.win}">Ouvrir</button>` : ''}</div>`).join('') || '<div class="g">Rien de particulier : continue de chasser !</div>');
    this.el.querySelectorAll('button[data-w]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); this.api.openWindow(b.dataset.w); }; });
  }
}
