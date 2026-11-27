// Aperçu du personnage dans la fiche (onglet Équipement), comme le client d'origine :
// le modèle 3D du héros avec son équipement, ses auras, en attente, qu'on peut faire tourner.
import * as THREE from '../vendor/three.module.js';
import { Actor, ACT } from './actor.js';

export class CharPreview {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000);
    this.camera.position.z = 2000;
    this.actor = null;
    this.key = '';
    this.direction = 7;   // face à la caméra
    this.running = false;
  }

  /** Met à jour le modèle si l'apparence a changé. */
  async show(cat, look) {
    if (!cat || !look) return;
    const key = JSON.stringify(look);
    if (key === this.key && this.actor) return;
    this.key = key;
    const a = new Actor(cat, { id: 0, kind: 'player', name: '', x: 0, y: 0, direction: this.direction });
    try { await a.setPlayerLook(look); } catch { return; }
    if (this.key !== key) { a.dispose(); return; }
    if (this.actor) { this.scene.remove(this.actor.group); this.actor.dispose(); }
    this.actor = a;
    this.scene.add(a.group);
  }

  rotate(step) {
    this.direction = (this.direction + step + 8) % 8;
    if (this.actor) this.actor.direction = this.direction;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = (now) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      if (!this.canvas.isConnected || !this.canvas.offsetParent) return;
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      if (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio())) this.renderer.setSize(w, h, false);
      // Pieds en bas du cadre, personnage agrandi (~1,45×) pour remplir le panneau.
      const z = 1.45, foot = 22;
      this.camera.left = -w / 2 / z; this.camera.right = w / 2 / z;
      this.camera.top = (h - foot) / z; this.camera.bottom = -foot / z;
      this.camera.updateProjectionMatrix();
      if (this.actor) {
        this.actor.direction = this.direction;
        if (this.actor.action !== ACT.idle) this.actor.play(ACT.idle);
        this.actor.update(now, () => [0, 0]);
      }
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }
}
