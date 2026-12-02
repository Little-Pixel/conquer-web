// Barre de vie des boss, en haut de l'écran, avec les graphismes du client 5611 (ui/x/boss_*).
// S'affiche pour un vrai boss (voir isBoss) que le héros attaque ou qui prend des coups
// à l'écran ; disparaît à sa mort, s'il quitte l'écran ou après 20 s sans combat.

const BOSS_LIFE = 500000;   // au-delà : forcément un boss (les monstres ordinaires plafonnent bien plus bas)
const BOSSES = new Set(['BloodyWing', 'TeratoDragon', 'SnowBanshee', 'ThrillingSpook', 'SwordMaster', 'LavaBeast', 'NemesisTyrant',
  'Ganoderma', 'Titan', 'GuildBeast', 'CleansingDevil']);
const IDLE_MS = 20000;

export class BossBar {
  constructor(state) {
    this.state = state;
    this.boss = null;
    this.seen = 0;
    const el = this.el = document.createElement('div');
    el.id = 'bossbar';
    el.innerHTML = '<div class="bb-name"></div><div class="bb-bar"><div class="bb-fill"></div><div class="bb-light"></div></div><div class="bb-hp"></div>';
    document.body.appendChild(el);
    const css = document.createElement('style');
    css.textContent = `
#bossbar { position: fixed; top: 54px; left: 50%; transform: translateX(-50%); width: min(720px, 86vw); z-index: 14;
  display: none; pointer-events: none; text-align: center; font: bold 13px Arial, sans-serif; color: #fff; text-shadow: 0 0 3px #000, 1px 1px 0 #000; }
#bossbar .bb-name { display: inline-block; min-width: 230px; height: 25px; line-height: 24px; padding: 0 26px; color: #ffe9a8;
  background: url(/ui/x/boss_showbossbbg.webp) center / 100% 100% no-repeat; }
#bossbar .bb-bar { position: relative; height: 24px; margin-top: 2px; background: url(/ui/x/boss_bossbloodbg.webp) center / 100% 100% no-repeat; }
#bossbar .bb-fill { position: absolute; left: 2.2%; top: 21%; height: 58%; width: 96.6%; transform-origin: left center;
  background: url(/ui/x/boss_bossbloodpic.webp) left center / 100% 100% no-repeat; transition: clip-path .25s; }
#bossbar .bb-light { position: absolute; top: 18%; height: 64%; width: 90px; margin-left: -70px;
  background: url(/ui/x/boss_bloodlightpic.webp) center / 100% 100% no-repeat; transition: left .25s; }
#bossbar .bb-hp { margin-top: 1px; font-size: 11px; }
#bossbar.small .bb-bar { background-image: url(/ui/x/boss_bossbloodsbg.webp); }
#bossbar.small .bb-fill { background-image: url(/ui/x/boss_bossbloodspic.webp); }
body.touch #bossbar { top: 40px; width: min(520px, 62vw); font-size: 11px; }
body.touch #bossbar .bb-bar { height: 18px; }
body.touch #bossbar .bb-name { height: 20px; line-height: 19px; min-width: 170px; }`;
    document.head.appendChild(css);
    setInterval(() => this.update(), 250);
  }

  static isBoss(a) {
    // Vrais boss seulement : les rois de chaque zone (…King, EvilLord, HawkBoss, BloodyWing) et les boss d'événement.
    // Les monstres renforcés (BirdmanL88), les Messagers, les Aides, Tombat, BloodyBat ou RedDevil n'en sont pas.
    if (!a || a.kind !== 'monster') return false;
    const n = String(a.name ?? '');
    return /King$|Lord$|Boss$/.test(n) || BOSSES.has(n) || (a.maxHp ?? 0) >= BOSS_LIFE;
  }

  /** Le héros cible ce monstre (attaque ou compétence). */
  focus(a) {
    if (!BossBar.isBoss(a)) return;
    this.boss = a;
    this.seen = performance.now();
    this.update();
  }

  /** Un acteur prend des coups : la barre se fixe sur le boss touché (sauf si un autre est déjà suivi). */
  onHit(a) {
    if (!BossBar.isBoss(a)) return;
    if (!this.boss || this.boss === a || this.gone(this.boss)) this.boss = a;
    if (this.boss === a) this.seen = performance.now();
    this.update();
  }

  gone(a) {
    return !a || a.dead || !this.state.entities.has(a.id) || performance.now() - this.seen > IDLE_MS;
  }

  update() {
    const a = this.boss;
    if (this.gone(a)) {
      this.boss = null;
      this.el.style.display = 'none';
      return;
    }
    const pct = Math.max(0, Math.min(1, a.hp / a.maxHp));
    this.el.classList.toggle('small', innerWidth < 900);
    this.el.querySelector('.bb-name').textContent = a.name;
    this.el.querySelector('.bb-fill').style.clipPath = `inset(0 ${((1 - pct) * 100).toFixed(1)}% 0 0)`;
    this.el.querySelector('.bb-light').style.left = `${(2.2 + 96.6 * pct).toFixed(1)}%`;
    this.el.querySelector('.bb-hp').textContent = `${Math.max(0, Math.round(a.hp)).toLocaleString('fr-FR')} / ${a.maxHp.toLocaleString('fr-FR')}`;
    this.el.style.display = 'block';
  }
}
