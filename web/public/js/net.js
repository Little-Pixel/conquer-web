// WebSocket connection to the bridge.
import { parse } from './packets.js';

export class Connection extends EventTarget {
  constructor(url) {
    super();
    this.url = url;
  }

  login(username, password) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      let settled = false;
      ws.onopen = () => ws.send(JSON.stringify({ op: 'login', username, password }));
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          const msg = JSON.parse(ev.data);
          if (msg.op === 'login_ok') { settled = true; resolve(msg); }
          else if (msg.op === 'error') { settled = true; reject(new Error(msg.message)); }
          else this.dispatchEvent(Object.assign(new Event('json'), { msg }));
          return;
        }
        const pkt = parse(ev.data);
        this.dispatchEvent(Object.assign(new Event('packet'), { packet: pkt, raw: ev.data }));
      };
      ws.onclose = () => {
        if (!settled) reject(new Error('Connexion au serveur impossible'));
        this.dispatchEvent(new Event('close'));
      };
    });
  }

  send(buf) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(buf);
  }

  sendJson(obj) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  close() { this.ws?.close(); }
}
