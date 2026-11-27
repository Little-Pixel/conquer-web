// One player session: account-server login, then game-server key exchange.
// After `connect()` resolves, `send(packet)` / 'packet' events carry plaintext
// game packets ([u16 length][u16 type][body], footer stripped).
import net from 'node:net';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { TQCipher, RC5, scanCodeEncode, Blowfish, modPow, bigToBytes } from './crypto.js';

export const MSG = {
  MsgRegister: 1001, MsgTalk: 1004, MsgUserInfo: 1006, MsgConnect: 1052,
  MsgConnectEx: 1055, MsgEncryptCode: 1059, MsgAccount: 1086,
};

const CLIENT_FOOTER = Buffer.from('TQClient', 'ascii');
const FOOTER_LEN = 8;

function readFixedString(buf, off, len) {
  const s = buf.subarray(off, off + len);
  const z = s.indexOf(0);
  return s.subarray(0, z < 0 ? len : z).toString('latin1');
}

function once(emitter, ...events) {
  return new Promise((resolve, reject) => {
    const cleanup = () => events.forEach((e) => emitter.off(e, handlers[e]));
    const handlers = {};
    for (const e of events) handlers[e] = (v) => { cleanup(); e === 'error' ? reject(v) : resolve([e, v]); };
    events.forEach((e) => emitter.once(e, handlers[e]));
  });
}

/** Account server: returns { token, ip, port } or throws with the rejection code. */
export async function accountLogin({ host, port, username, password, realm }) {
  const sock = net.connect({ host, port });
  const cipher = new TQCipher();
  let pending = Buffer.alloc(0);
  const packets = new EventEmitter();
  sock.on('data', (chunk) => {
    pending = Buffer.concat([pending, cipher.decrypt(chunk)]);
    while (pending.length >= 4) {
      const len = pending.readUInt16LE(0);
      if (pending.length < len) break;
      packets.emit('packet', pending.subarray(0, len));
      pending = pending.subarray(len);
    }
  });
  sock.on('error', (e) => packets.emit('error', e));
  sock.on('close', () => packets.emit('close'));

  try {
    let [ev, pkt] = await once(packets, 'packet', 'error', 'close');
    if (ev !== 'packet' || pkt.readUInt16LE(2) !== MSG.MsgEncryptCode) throw new Error('MsgEncryptCode attendu');
    const seed = pkt.readUInt32LE(4);

    const msg = Buffer.alloc(276);
    msg.writeUInt16LE(276, 0);
    msg.writeUInt16LE(MSG.MsgAccount, 2);
    msg.write(username, 4, 16, 'latin1');
    new RC5(seed).encrypt(scanCodeEncode(username, password)).copy(msg, 132, 0, 16);
    msg.write(realm, 260, 16, 'latin1');
    sock.write(cipher.encrypt(msg));

    [ev, pkt] = await once(packets, 'packet', 'error', 'close');
    if (ev !== 'packet' || pkt.readUInt16LE(2) !== MSG.MsgConnectEx) throw new Error('Connexion refusée par le serveur de compte');
    const token = pkt.readBigUInt64LE(4);
    if (token === 0n || pkt.length < 30) {
      const code = pkt.readUInt32LE(8);
      const err = new Error(code === 1 ? 'Identifiant ou mot de passe incorrect' : code === 10 ? 'Serveur de jeu indisponible' : `Connexion refusée (code ${code})`);
      err.code = code; throw err;
    }
    return { token, ip: readFixedString(pkt, 12, 16), port: pkt.readUInt32LE(28) };
  } finally {
    sock.destroy();
  }
}

export class GameSession extends EventEmitter {
  constructor({ host, port }) {
    super();
    this.host = host; this.port = port;
    this.cipher = new Blowfish();
    this.buf = Buffer.alloc(0);
    this.exchanged = false;
  }

  async connect(token) {
    this.sock = net.connect({ host: this.host, port: this.port });
    this.sock.setNoDelay(true);
    this.sock.on('data', (c) => this.onData(c));
    this.sock.on('close', () => this.emit('close'));
    this.sock.on('error', (e) => this.emit('error', e));
    await once(this, 'exchanged', 'error', 'close').then(([ev]) => { if (ev !== 'exchanged') throw new Error('Échange de clés échoué'); });

    const m = Buffer.alloc(28);
    m.writeUInt16LE(28, 0); m.writeUInt16LE(MSG.MsgConnect, 2);
    m.writeBigUInt64LE(token, 4);
    m.writeUInt16LE(5187, 12);
    m.write('En', 14, 2, 'ascii');
    crypto.randomBytes(8).copy(m, 16);
    m.writeInt32LE(0, 24);
    this.send(m);
  }

  onData(chunk) {
    this.buf = Buffer.concat([this.buf, this.cipher.decrypt(chunk)]);
    if (!this.exchanged) {
      if (this.buf.length < 15) return;
      const total = this.buf.readUInt32LE(11) + 11;
      if (this.buf.length < total) return;
      this.handshake(this.buf.subarray(0, total));
      this.buf = this.buf.subarray(total);
    }
    while (this.buf.length >= 4) {
      const len = this.buf.readUInt16LE(0);
      if (this.buf.length < len + FOOTER_LEN) break;
      this.emit('packet', Buffer.from(this.buf.subarray(0, len)));
      this.buf = this.buf.subarray(len + FOOTER_LEN);
    }
  }

  handshake(h) {
    let o = 11 + 4;
    const junk = h.readUInt32LE(o); o += 4 + junk;
    const take = () => { const n = h.readUInt32LE(o); const v = h.subarray(o + 4, o + 4 + n); o += 4 + n; return v; };
    const serverEncIV = Buffer.from(take());
    const serverDecIV = Buffer.from(take());
    const p = BigInt('0x' + take().toString('ascii'));
    const g = BigInt('0x' + take().toString('ascii'));
    const serverKey = BigInt('0x' + take().toString('ascii'));

    const priv = BigInt('0x' + crypto.randomBytes(32).toString('hex'));
    const pubHex = modPow(g, priv, p).toString(16).toUpperCase();
    const shared = modPow(serverKey, priv, p);

    const pad = crypto.randomBytes(7), junkBytes = crypto.randomBytes(12);
    const body = Buffer.concat([
      Buffer.alloc(4), u32(junkBytes.length), junkBytes, u32(pubHex.length), Buffer.from(pubHex, 'ascii'), CLIENT_FOOTER,
    ]);
    body.writeUInt32LE(body.length, 0);
    this.sock.write(this.cipher.encrypt(Buffer.concat([pad, body])));

    this.cipher.setKey(bigToBytes(shared));
    this.cipher.setIVs(serverDecIV, serverEncIV);
    this.exchanged = true;
    this.emit('exchanged');
  }

  /** Send a plaintext packet; the length header is rewritten and the footer appended. */
  send(packet) {
    const out = Buffer.concat([packet, CLIENT_FOOTER]);
    out.writeUInt16LE(packet.length, 0);
    this.sock.write(this.cipher.encrypt(out));
  }

  close() { this.sock?.destroy(); }
}

function u32(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }

export function parseTalk(pkt) {
  // [len][type][u32 color][u16 channel][u16 style][u32 charId][u32 recvMesh][u32 sendMesh][u8 count][strings]
  let o = 24;
  const n = pkt[o++], strs = [];
  for (let i = 0; i < n; i++) { const l = pkt[o++]; strs.push(pkt.subarray(o, o + l).toString('latin1')); o += l; }
  return { channel: pkt.readUInt16LE(8), sender: strs[0], recipient: strs[1], suffix: strs[2], message: strs[3] };
}
