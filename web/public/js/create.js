// Écran de création de personnage du client d'origine (Conquer 2.0 « New Dynasty / Invasion of Pirates ») :
// parchemin à l'encre, héros en sépia qui défilent, le héros choisi en couleur sur des étincelles dorées, bandeau
// du nom, description d'origine, « Back / Next ». Images extraites de characterInAndOut.swf (tools/export_create.py).
const U = (n) => `/ui/create/${n}.webp`;

const CSS = `
#cx { position: fixed; inset: 0; background: #000; display: flex; align-items: center; justify-content: center; z-index: 5; }
#cx .stage { position: relative; width: 1000px; height: 600px; overflow: hidden; transform-origin: center; flex: none;
  font-family: Georgia, 'Times New Roman', serif; color: #e9dcbf; user-select: none; }
#cx .paper { position: absolute; left: 0; right: 0; top: 56px; height: 448px; background: #d9c7a0 url(${U('bg')}) 0 50% / auto 112% repeat-x;
  transition: background-position .6s ease; }
#cx .paper::after { content: ''; position: absolute; inset: 0; box-shadow: inset 0 0 60px rgba(60, 40, 10, .45); pointer-events: none; }
#cx .bar { position: absolute; left: 0; right: 0; background: #0b0907 center / 100% 100%; }
#cx .bar.top { top: 0; height: 60px; background-image: url(${U('bar-top')}); }
#cx .bar.bottom { bottom: 0; height: 100px; background-image: url(${U('bar-bottom')}); }
#cx .dragon { position: absolute; left: 50%; top: -6px; width: 420px; transform: translateX(-50%); pointer-events: none; z-index: 6; }
#cx .orn { position: absolute; left: 50%; bottom: 70px; width: 250px; transform: translateX(-50%); pointer-events: none; z-index: 6; }
#cx .logo { position: absolute; right: 96px; top: 4px; height: 54px; z-index: 6; }
#cx .choose { position: absolute; left: 26px; top: 92px; width: 92px; z-index: 5; }
#cx .roller { position: absolute; right: -62px; top: 48px; height: 470px; z-index: 7; pointer-events: none; filter: drop-shadow(-4px 0 6px rgba(0,0,0,.5)); }
#cx .hero { position: absolute; left: 50%; bottom: 96px; transform-origin: 50% 100%; transition: transform .55s ease, opacity .55s ease, filter .55s;
  cursor: pointer; z-index: 2; }
#cx .hero img { display: block; height: 100%; width: auto; pointer-events: none; }
#cx .hero .c { position: absolute; inset: 0; opacity: 0; transition: opacity .5s; }
#cx .hero.on { cursor: default; z-index: 4; }
#cx .hero.on .c { opacity: 1; }
#cx .spark { position: absolute; left: 50%; bottom: 96px; width: 340px; height: 520px; transform: translateX(-50%); z-index: 3;
  background: center bottom / 100% 100% no-repeat; pointer-events: none; mix-blend-mode: screen; opacity: .9; }
#cx .label { position: absolute; left: 50%; top: 112px; transform: translateX(-50%); height: 40px; z-index: 5; transition: opacity .3s; }
#cx .desc { position: absolute; left: 230px; right: 230px; bottom: 8px; height: 50px; text-align: center; font-size: 13px; line-height: 16px;
  color: #e4d6b4; z-index: 8; display: flex; align-items: center; justify-content: center; }
#cx .btn { position: absolute; bottom: 22px; width: 104px; height: 28px; z-index: 8; cursor: pointer; border: 1px solid #a88b4a;
  background: linear-gradient(#24414d, #0f2229); color: #e9e1c8; font: 15px Georgia, serif; letter-spacing: 1px; border-radius: 2px;
  box-shadow: inset 0 0 0 1px #000, 0 0 4px #000; }
#cx .btn:hover { background: linear-gradient(#2f5868, #163039); color: #fff; }
#cx .btn.back { left: 36px; } #cx .btn.next { right: 60px; }
#cx .arrow { position: absolute; top: 260px; width: 40px; height: 70px; z-index: 6; cursor: pointer; color: rgba(70, 45, 15, .55);
  font: 54px Georgia, serif; line-height: 70px; text-align: center; }
#cx .arrow:hover { color: rgba(70, 45, 15, .9); }
#cx .arrow.l { left: 120px; } #cx .arrow.r { right: 110px; }
#cx .form { position: absolute; right: 150px; bottom: 150px; width: 260px; z-index: 9; display: none;
  padding: 14px 18px 12px; background: rgba(20, 14, 8, .86); border: 1px solid #a88b4a; box-shadow: 0 0 18px #000; text-align: center; }
#cx.step2 .form { display: block; }
#cx .form .t { font-size: 15px; color: #f0d98a; margin-bottom: 8px; letter-spacing: 1px; }
#cx .form input { width: 100%; box-sizing: border-box; padding: 6px 8px; background: #f3e8cc; color: #2b1d0c; border: 1px solid #a88b4a;
  font: 15px Georgia, serif; text-align: center; }
#cx .form .bodies { display: flex; gap: 8px; margin: 9px 0 2px; }
#cx .form .bodies div { flex: 1; padding: 5px 0; border: 1px solid #6b5632; cursor: pointer; font-size: 13px; color: #cdbb93; }
#cx .form .bodies div.on { border-color: #f0d98a; color: #fff3cf; background: rgba(240, 217, 138, .12); }
#cx .form .err { min-height: 16px; margin-top: 6px; font-size: 12px; color: #ff8a7a; }
`;

export class CreateScreen {
  /** onCreate(name, body, profession) ; onBack() : retour à l'écran de connexion. */
  constructor({ onCreate, onBack }) {
    Object.assign(this, { onCreate, onBack });
    this.idx = 0;
    this.body = 0;
  }

  /** Charge la liste des héros ; false si les images d'origine n'ont pas été exportées (ancien formulaire). */
  async load() {
    try {
      const r = await fetch(U('create').replace('.webp', '.json'));
      if (!r.ok) return false;
      this.data = await r.json();
    } catch { return false; }
    if (!this.data?.heroes?.length) return false;
    // Ordre du défilement : Trojan, Warrior, Archer, Ninja, Monk, Pirate, Taoist (homme puis femme).
    this.heroes = this.data.heroes;
    this.idx = Math.floor(Math.random() * this.heroes.length);
    this.body = [1004, 2002].includes(this.heroes[this.idx].bodies[0]) ? 1 : 0;
    this.build();
    return true;
  }

  build() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const el = this.el = document.createElement('div');
    el.id = 'cx';
    el.innerHTML = `<div class="stage">
      <div class="paper"></div>
      ${this.heroes.map((h, i) => `<div class="hero" data-i="${i}"><img src="${U(`${h.key}-s`)}" alt=""><img class="c" src="${U(`${h.key}-c`)}" alt=""></div>`).join('')}
      <div class="spark"></div>
      <img class="label" alt="">
      <img class="choose" src="${U('choose')}" alt="">
      <div class="arrow l" title="Précédent">‹</div><div class="arrow r" title="Suivant">›</div>
      <div class="bar top"></div><div class="bar bottom"></div>
      <img class="dragon" src="${U('dragon-top')}" alt=""><img class="orn" src="${U('ornament-bottom')}" alt="">
      <img class="logo" src="${U('logo')}" alt=""><img class="roller" src="${U('roller')}" alt="">
      <div class="desc"></div>
      <button class="btn back" type="button">Back</button><button class="btn next" type="button">Next</button>
      <form class="form" autocomplete="off">
        <div class="t">Nom du personnage</div>
        <input id="cx-name" maxlength="15" required pattern="[A-Za-z0-9_]{3,15}" title="3 à 15 lettres, chiffres ou _" spellcheck="false">
        <div class="bodies"><div data-b="slim">Silhouette élancée</div><div data-b="big">Silhouette robuste</div></div>
        <div class="err" id="cx-err"></div>
      </form>
    </div>`;
    const $ = (s) => el.querySelector(s);
    this.$ = $;
    // Les images d'origine sont « sépia » à gauche et à droite ; le héros choisi passe en couleur.
    el.addEventListener('click', (e) => {
      const h = e.target.closest('.hero');
      if (h && !el.classList.contains('step2')) this.go(Number(h.dataset.i) - this.idx);
    });
    $('.arrow.l').onclick = () => this.go(-1);
    $('.arrow.r').onclick = () => this.go(1);
    $('.btn.back').onclick = () => (el.classList.contains('step2') ? this.step(1) : this.onBack?.());
    $('.btn.next').onclick = () => (el.classList.contains('step2') ? this.submit() : this.step(2));
    $('.form').onsubmit = (e) => { e.preventDefault(); this.submit(); };
    for (const b of el.querySelectorAll('.bodies div')) b.onclick = () => { this.body = b.dataset.b === 'slim' ? 0 : 1; this.renderBodies(); };
    el.addEventListener('wheel', (e) => { if (!el.classList.contains('step2')) { e.preventDefault(); this.go(Math.sign(e.deltaY)); } }, { passive: false });
    this.onKey = (e) => {
      if (!el.isConnected || el.offsetParent === null) return;
      if (!el.classList.contains('step2') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) this.go(e.key === 'ArrowLeft' ? -1 : 1);
      else if (e.key === 'Enter' && !el.classList.contains('step2')) this.step(2);
      else if (e.key === 'Escape' && el.classList.contains('step2')) this.step(1);
    };
    addEventListener('keydown', this.onKey);
    this.fit = () => { const k = Math.min(innerWidth / 1000, innerHeight / 600); $('.stage').style.transform = `scale(${k})`; };
    addEventListener('resize', this.fit);
    this.fit();
    // Étincelles dorées (30 images en boucle) sous le héros choisi.
    let f = 0;
    this.sparkTimer = setInterval(() => { $('.spark').style.backgroundImage = `url(${U(`spark${String(f).padStart(2, '0')}`)})`; f = (f + 1) % 30; }, 66);
    for (let i = 0; i < 30; i++) new Image().src = U(`spark${String(i).padStart(2, '0')}`);
    this.render();
  }

  mount(parent) { parent.replaceChildren(this.el); this.fit(); setTimeout(() => this.render(), 0); }

  go(d) {
    if (!d) return;
    const n = this.heroes.length;
    this.idx = (this.idx + d + n) % n;
    this.body = [1004, 2002].includes(this.heroes[this.idx].bodies[0]) ? 1 : 0;   // silhouette du dessin par défaut
    this.render();
  }

  step(s) {
    this.el.classList.toggle('step2', s === 2);
    if (s === 2) { this.renderBodies(); setTimeout(() => this.$('#cx-name').focus(), 50); }
    this.$('.btn.next').textContent = s === 2 ? 'Create' : 'Next';
    this.render();
  }

  /** Corps 1003 / 2001 : élancé ; 1004 / 2002 : robuste. this.body = 0 (élancé) ou 1 (robuste). */
  renderBodies() {
    for (const b of this.el.querySelectorAll('.bodies div')) b.classList.toggle('on', (b.dataset.b === 'slim' ? 0 : 1) === this.body);
  }

  bodyOf(h) {
    const slim = h.bodies.find((v) => v % 1000 <= 1 || v === 1003), big = h.bodies.find((v) => v !== slim);
    return this.body === 0 ? slim : big;
  }

  render() {
    const n = this.heroes.length, h = this.heroes[this.idx];
    const step2 = this.el.classList.contains('step2');
    for (const e of this.el.querySelectorAll('.hero')) {
      const i = Number(e.dataset.i);
      let d = ((i - this.idx) % n + n) % n;
      if (d > n / 2) d -= n;
      const H = this.heroes[i];
      // Hauteur à l'écran : le héros choisi en grand, les voisins plus petits et plus pâles ; au-delà de ±2, caché.
      const ad = Math.abs(d), height = ad === 0 ? 440 : ad === 1 ? 380 : 340;
      const w = H.w * (height / H.h);
      const x = d * (ad === 1 ? 250 : 215) + (ad > 1 ? Math.sign(d) * 70 : 0);
      e.style.height = `${height}px`;
      e.style.width = `${w}px`;
      e.style.marginLeft = `${-w / 2}px`;
      e.style.transform = `translateX(${x}px)${step2 && ad === 0 ? ' translateY(-10px)' : ''}`;
      e.style.opacity = ad > 2 ? 0 : ad === 2 ? 0.55 : ad === 1 ? 0.85 : 1;
      e.style.pointerEvents = ad > 2 ? 'none' : '';
      e.style.zIndex = 4 - ad;
      e.classList.toggle('on', ad === 0);
    }
    const label = this.$('.label');
    label.src = U(`${h.key}-n`);
    this.$('.desc').textContent = this.data.info?.[h.prof] ?? '';
    this.$('.paper').style.backgroundPosition = `${-this.idx * 70}px 50%`;
  }

  submit() {
    const name = this.$('#cx-name').value.trim(), err = this.$('#cx-err');
    if (!/^[A-Za-z0-9_]{3,15}$/.test(name)) { err.textContent = 'Nom : 3 à 15 lettres, chiffres ou _.'; return; }
    err.textContent = '';
    const h = this.heroes[this.idx];
    this.$('.btn.next').disabled = true;
    this.onCreate?.(name, this.bodyOf(h) ?? h.bodies[0], h.prof);
  }

  /** Réponse du serveur (nom pris, invalide…) : on réaffiche le formulaire. */
  error(msg) {
    this.step(2);
    this.$('#cx-err').textContent = msg;
    this.$('.btn.next').disabled = false;
  }
}
