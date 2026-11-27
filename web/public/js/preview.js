// Aperçu du personnage dans la fiche (onglet Équipement), comme le client d'origine :
// le modèle 3D du héros avec son équipement, ses auras, en attente, qu'on peut faire tourner.
import * as THREE from '../vendor/three.module.js';
import { Actor, ACT } from './actor.js';

export class CharPreview {
  constructor(canvas) {
    this.canvas = canvas;
    // Fond opaque (le décor du panneau) : les effets d'origine se mélangent avec l'alpha de destination,
    // qui doit valoir 1 comme dans le jeu, sinon les auras apparaissent dans un rectangle noir.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    const bg = new THREE.TextureLoader().load('/ui/DialogQuery_Mission.webp');
    bg.colorSpace = THREE.SRGBColorSpace;
    // Le canvas occupe x 38→138, y 4→252 du panneau (image 256 × 512).
    bg.repeat.set(100 / 256, 248 / 512); bg.offset.set(38 / 256, 1 - 252 / 512);
    this.scene.background = bg;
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
