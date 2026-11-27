// Ciphers used by the Conquer Online 5187 protocol (client side).
// Ported from the World Conquer / Comet server sources and inverted where the
// server only implements one direction.
import { SINIT } from './blowfish-sbox.js';

/* ------------------------------------------------------------------ TQCipher (account server) */
const KINIT = (() => {
  const k = new Uint8Array(0x200);
  const s = [0x9d, 0x0f, 0xfa, 0x13, 0x62, 0x79, 0x5c, 0x6d];
  for (let i = 0; i < 0x100; i++) {
    k[i] = s[0];
    k[i + 0x100] = s[4];
    s[0] = ((s[1] + s[0] * s[2]) * s[0] + s[3]) & 0xff;
    s[4] = ((s[5] - s[4] * s[6]) * s[4] + s[7]) & 0xff;
  }
  return k;
})();

const swap4 = (b) => ((b >> 4) | (b << 4)) & 0xff;

export class TQCipher {
  constructor() { this.enc = 0; this.dec = 0; }
  // inverse of the server's Decrypt
  encrypt(buf) {
    const out = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) {
      const x = (this.enc + i) & 0xffff;
      const v = buf[i] ^ KINIT[x & 0xff] ^ KINIT[(x >> 8) + 0x100];
      out[i] = swap4(v) ^ 0xab;
    }
    this.enc = (this.enc + buf.length) & 0xffff;
    return out;
  }
  // inverse of the server's Encrypt
  decrypt(buf) {
    const out = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) {
      const x = (this.dec + i) & 0xffff;
      const v = buf[i] ^ KINIT[x & 0xff] ^ KINIT[(x >> 8) + 0x100];
      out[i] = swap4(v) ^ 0xab;
    }
    this.dec = (this.dec + buf.length) & 0xffff;
    return out;
  }
}

/* ------------------------------------------------------------------ RC5 (password) */
const rotl = (v, c) => { const n = c % 32; return ((v << n) | (v >>> (32 - n))) >>> 0; };
const rotr = (v, c) => { const n = c % 32; return ((v >>> n) | (v << (32 - n))) >>> 0; };

export class RC5 {
  constructor(seed) {
    const seeds = Buffer.alloc(16);
    let s = seed >>> 0;
    for (let i = 0; i < 16; i++) {
      s = (Math.imul(s, 0x343fd) + 0x269ec3) >>> 0;
      seeds[i] = (s >>> 16) & 0x7fff & 0xff;
    }
    this.key = new Uint32Array(4);
    this.sub = new Uint32Array(26);
    for (let i = 0; i < 4; i++) this.key[i] = seeds.readUInt32LE(i * 4);
    this.sub[0] = 0xb7e15163;
    for (let i = 1; i < 26; i++) this.sub[i] = (this.sub[i - 1] - 0x61c88647) >>> 0;
    let a = 0, b = 0, i = 0, j = 0;
    for (let x = 0; x < 3 * 26; x++) {
      a = this.sub[i] = rotl((this.sub[i] + a + b) >>> 0, 3);
      b = this.key[j] = rotl((this.key[j] + a + b) >>> 0, ((a + b) >>> 0) | 0);
      i = (i + 1) % 26; j = (j + 1) % 4;
    }
  }
  encrypt(buf) {
    const len = Math.ceil(buf.length / 8) * 8;
    const out = Buffer.alloc(len); buf.copy(out);
    for (let w = 0; w < len / 8; w++) {
      let a = (out.readUInt32LE(8 * w) + this.sub[0]) >>> 0;
      let b = (out.readUInt32LE(8 * w + 4) + this.sub[1]) >>> 0;
      for (let r = 1; r <= 12; r++) {
        a = (rotl((a ^ b) >>> 0, b | 0) + this.sub[2 * r]) >>> 0;
        b = (rotl((b ^ a) >>> 0, a | 0) + this.sub[2 * r + 1]) >>> 0;
      }
      out.writeUInt32LE(a, 8 * w); out.writeUInt32LE(b, 8 * w + 4);
    }
    return out;
  }
  decrypt(buf) {
    const out = Buffer.from(buf);
    for (let w = 0; w < out.length / 8; w++) {
      let a = out.readUInt32LE(8 * w), b = out.readUInt32LE(8 * w + 4);
      for (let r = 12; r > 0; r--) {
        b = (rotr((b - this.sub[2 * r + 1]) >>> 0, a | 0) ^ a) >>> 0;
        a = (rotr((a - this.sub[2 * r]) >>> 0, b | 0) ^ b) >>> 0;
      }
      out.writeUInt32LE((a - this.sub[0]) >>> 0, 8 * w); out.writeUInt32LE((b - this.sub[1]) >>> 0, 8 * w + 4);
    }
    return out;
  }
}

/* ------------------------------------------------------------------ Scan-code password mapping */
const SCAN_KEY = Buffer.from([
  0x00,0x00,0x31,0x32,0x33,0x34,0x35,0x36,0x37,0x38,0x39,0x30,0x2D,0x00,0x00,0x00,0x71,0x77,0x65,0x72,0x74,0x79,0x75,0x69,
  0x6F,0x70,0x00,0x00,0x00,0x00,0x61,0x73,0x64,0x66,0x67,0x68,0x6A,0x6B,0x6C,0x00,0x00,0x00,0x00,0x00,0x7A,0x78,0x63,0x76,
  0x62,0x6E,0x6D,0x00,0x2E,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x37,
  0x38,0x39,0x00,0x34,0x35,0x36,0x00,0x31,0x32,0x33,0x30,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,
  0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,
  0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x21,0x40,0x23,0x24,0x25,0x5E,0x26,0x2A,0x28,0x29,0x5F,0x00,0x00,0x00,
  0x51,0x57,0x45,0x52,0x54,0x59,0x55,0x49,0x4F,0x50,0x00,0x00,0x00,0x00,0x41,0x53,0x44,0x46,0x47,0x48,0x4A,0x4B,0x4C,0x00,
  0x00,0x00,0x00,0x00,0x5A,0x58,0x43,0x56,0x42,0x4E,0x4D,0x00,0x3E,
]);

export function scanCodeEncode(username, password) {
  // Reproduces the server's ScanCodeCipher substitution table, then inverts it.
  let seed = 0;
  for (const ch of Buffer.from(username, 'latin1')) seed += ch;
  const seeds = Buffer.alloc(16);
  for (let i = 0; i < 16; i++) {
    seed = (Math.imul(seed, 0x343fd) + 0x269ec3) | 0;
    seeds[i] = (seed >> 16) & 0x7fff & 0xff;
  }
  const sub = new Uint8Array(0x200);
  for (let i = 1; i < 0x100; i++) { sub[i * 2] = i; sub[i * 2 + 1] = i ^ seeds[i & 15]; }
  for (let k = 1; k < 0x100; k++)
    for (let m = k + 1; m < 0x100; m++) {
      const a = m * 2, b = k * 2;
      if (sub[b + 1] < sub[a + 1]) {
        [sub[a], sub[b]] = [sub[b], sub[a]];
        [sub[a + 1], sub[b + 1]] = [sub[b + 1], sub[a + 1]];
      }
    }
  const reverse = new Map();
  for (let v = 1; v < 0x100; v++) {
    const ch = SCAN_KEY[sub[v * 2] % SCAN_KEY.length];
    if (ch && !reverse.has(ch)) reverse.set(ch, v);
  }
  const out = Buffer.alloc(16);
  const pw = Buffer.from(password, 'latin1');
  for (let i = 0; i < pw.length && i < 16; i++) {
    const v = reverse.get(pw[i]);
    if (v === undefined) throw new Error(`Caractère non supporté dans le mot de passe : ${String.fromCharCode(pw[i])}`);
    out[i] = v;
  }
  return out;
}

/* ------------------------------------------------------------------ Blowfish CFB64 (game server) */
export class Blowfish {
  constructor(key = Buffer.from('DR654dt34trg4UI6', 'ascii')) {
    this.encIV = Buffer.alloc(8); this.decIV = Buffer.alloc(8);
    this.encN = 0; this.decN = 0;
    this.setKey(key);
  }
  setKey(key) {
    if (key.length > 72) key = key.subarray(0, 72);
    this.P = Uint32Array.from([0x243f6a88,0x85a308d3,0x13198a2e,0x03707344,0xa4093822,0x299f31d0,0x082efa98,0xec4e6c89,0x452821e6,0x38d01377,0xbe5466cf,0x34e90c6c,0xc0ac29b7,0xc97c50dd,0x3f84d5b5,0xb5470917,0x9216d5d9,0x8979fb1b]);
    this.S = Uint32Array.from(SINIT);
    for (let i = 0, x = 0; i < 18; i++) {
      let rv = 0;
      for (let k = 0; k < 4; k++) { rv = ((rv << 8) | key[x]) >>> 0; x = (x + 1) % key.length; }
      this.P[i] = (this.P[i] ^ rv) >>> 0;
    }
    const blk = [0, 0];
    for (let i = 0; i < 18; i += 2) { this.encipher(blk); this.P[i] = blk[0]; this.P[i + 1] = blk[1]; }
    for (let i = 0; i < 1024; i += 2) { this.encipher(blk); this.S[i] = blk[0]; this.S[i + 1] = blk[1]; }
  }
  F(x) {
    const S = this.S;
    return ((((S[x >>> 24] + S[0x100 + ((x >>> 16) & 0xff)]) >>> 0) ^ S[0x200 + ((x >>> 8) & 0xff)]) + S[0x300 + (x & 0xff)]) >>> 0;
  }
  encipher(blk) {
    let l = blk[0], r = blk[1];
    l = (l ^ this.P[0]) >>> 0;
    for (let i = 1; i <= 16; i++) { r = (r ^ this.P[i] ^ this.F(l)) >>> 0; [l, r] = [r, l]; }
    r = (r ^ this.P[17]) >>> 0;
    blk[0] = r; blk[1] = l;
  }
  refill(iv) {
    const blk = [iv.readUInt32BE(0), iv.readUInt32BE(4)];
    this.encipher(blk);
    iv.writeUInt32BE(blk[0], 0); iv.writeUInt32BE(blk[1], 4);
  }
  setIVs(encIV, decIV) { this.encIV = Buffer.from(encIV); this.decIV = Buffer.from(decIV); this.encN = 0; this.decN = 0; }
  encrypt(buf) {
    const out = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) {
      if (this.encN === 0) this.refill(this.encIV);
      out[i] = buf[i] ^ this.encIV[this.encN];
      this.encIV[this.encN] = out[i];
      this.encN = (this.encN + 1) & 7;
    }
    return out;
  }
  decrypt(buf) {
    const out = Buffer.alloc(buf.length);
    for (let i = 0; i < buf.length; i++) {
      if (this.decN === 0) this.refill(this.decIV);
      const t = this.decIV[this.decN];
      this.decIV[this.decN] = buf[i];
      out[i] = buf[i] ^ t;
      this.decN = (this.decN + 1) & 7;
    }
    return out;
  }
}

/* ------------------------------------------------------------------ Diffie-Hellman helpers */
export function modPow(base, exp, mod) {
  let r = 1n; base %= mod;
  while (exp > 0n) { if (exp & 1n) r = (r * base) % mod; base = (base * base) % mod; exp >>= 1n; }
  return r;
}
export const bigToBytes = (n) => { let h = n.toString(16); if (h.length % 2) h = '0' + h; return Buffer.from(h, 'hex'); };
