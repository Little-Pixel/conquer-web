// Quiz Show (04:00, 14:00 et 21:00, heure du serveur) : 20 questions de 30 s, expérience à la clé, jouable seul.
import { T, msgQuiz } from './packets.js';

const CSS = `
#quiz { left: 50%; top: 90px; transform: translateX(-50%); width: min(440px, 96vw); display: none; }
#quiz .q { padding: 10px 12px; line-height: 1.45; }
#quiz .a { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 12px 10px; }
#quiz .a button { width: 100%; margin: 0; text-align: left; white-space: normal; }
#quiz .a button.picked { outline: 2px solid var(--gold); }
#quiz .meta { display: flex; justify-content: space-between; padding: 0 12px 8px; color: #b9a77e; font-size: 12px; }
`;
const esc = (s) => String(s ?? '').replace(/~/g, ' ').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Quiz {
  constructor({ send, chat }) {
    Object.assign(this, { send, chat });
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    this.el = Object.assign(document.createElement('div'), { id: 'quiz', className: 'soc' });
    document.body.append(this.el);
    this.el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'quit') { this.send(msgQuiz({ action: 8 })); this.hide('Tu as quitté le Quiz Show.'); }
      if (b.dataset.a === 'close') this.hide();
      if (b.dataset.r && this.cur && !this.cur.answered) {
        this.cur.answered = Number(b.dataset.r);
        this.send(msgQuiz({ action: 3, p1: this.cur.idx, p2: this.cur.answered }));
        b.classList.add('picked');
      }
    };
    setInterval(() => this.tick(), 500);
  }

  hide(msg) { this.el.style.display = 'none'; this.cur = null; if (msg) this.chat(msg, 'sys'); }

  onPacket(q) {
    const [p1, p2, p3, p4, p5, p6] = q.p;
    if (q.action === 1) {   // début
      this.until = Date.now() + p1 * 1000; this.total = p2; this.per = p3;
      this.el.style.display = 'block';
      this.el.innerHTML = `<h4>Quiz Show <span data-a="close">✕</span></h4><div class="q">Le Quiz Show commence dans <b id="qz-t">${p1}</b> s :
        ${p2} questions de ${p3} s. De l'expérience pour tous les participants, davantage pour le podium.</div>
        <div class="meta"><span></span><button data-a="quit">Ne pas participer</button></div>`;
      this.el.querySelector('[data-a=close]').onclick = () => this.hide();
    } else if (q.action === 2) {   // question
      const [question, ...answers] = q.strings;
      if (this.cur && p2 === 1 && this.cur.answered) this.chat('Quiz : bonne réponse !', 'sys');
      this.cur = { idx: p1, answered: 0 };
      this.until = Date.now() + (this.per || 30) * 1000;
      this.el.style.display = 'block';
      this.el.innerHTML = `<h4>Quiz Show — question ${p1}/${this.total || 20} <span data-a="quit" style="cursor:pointer">✕</span></h4>
        <div class="q">${esc(question)}</div>
        <div class="a">${answers.map((a, i) => a ? `<button data-r="${i + 1}">${esc(a)}</button>` : '').join('')}</div>
        <div class="meta"><span>Score ${p5} · Exp ${p3}</span><span><b id="qz-t"></b> s</span></div>`;
    } else if (q.action === 5) {   // fin
      this.cur = null; this.until = 0;
      this.el.style.display = 'block';
      this.el.innerHTML = `<h4>Quiz Show terminé <span data-a="close" style="cursor:pointer">✕</span></h4>
        <div class="q">Ton rang : <b>${p1 || '—'}</b> · Score ${p4} · Temps ${p3} s<br>${q.scores.map((s, i) => `${i + 1}. ${esc(s.name)} — ${s.score} pts`).join('<br>')}</div>`;
      this.el.querySelector('[data-a=close]').onclick = () => this.hide();
    }
  }

  tick() {
    const t = this.el.querySelector('#qz-t');
    if (t && this.until) t.textContent = Math.max(0, Math.ceil((this.until - Date.now()) / 1000));
  }
}
