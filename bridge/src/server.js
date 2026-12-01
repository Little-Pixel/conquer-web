// WebSocket bridge between the browser client and the Conquer 5187 servers.
//
// Browser protocol:
//   1. text frame  {"op":"login","username":"...","password":"..."}
//      -> text frame {"op":"login_ok"} or {"op":"error","message":"..."}
//   2. then binary frames in both directions = plaintext game packets
//      ([u16 length][u16 type][body]); the bridge handles framing, footers and encryption.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { accountLogin, GameSession } from './session.js';
import { createAccount, defaultAccountConfig } from './signup.js';

const cfg = {
  listen: Number(process.env.BRIDGE_PORT ?? 8080),
  accountHost: process.env.ACCOUNT_HOST ?? '127.0.0.1',
  accountPort: Number(process.env.ACCOUNT_PORT ?? 9958),
  realm: process.env.REALM ?? 'Pixel',
  staticDir: process.env.STATIC_DIR ?? '',
  clientDir: process.env.CLIENT_DIR ?? '',
  admins: (process.env.ADMIN_USERS ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean),
  ratesFile: process.env.RATES_FILE ?? '/opt/conquer/rates.conf',
  prefsDir: process.env.PREFS_DIR ?? '',
  accountConfig: process.env.ACCOUNT_CONFIG ?? '',
  exporter: process.env.C3_EXPORTER ?? path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../tools/export_c3.py'),
};

// C3 assets are converted on first request, then served from disk.
const pending = new Map();
function exportC3(kind, id) {
  const key = `${kind}:${id}`;
  if (!pending.has(key)) {
    // PNJ de décor (portes de la GuildArea…) : export_map.py ; le reste : export_c3.py.
    const script = kind === 'tnpc' ? path.join(path.dirname(cfg.exporter), 'export_map.py') : cfg.exporter;
    pending.set(key, new Promise((resolve) => {
      execFile('python3', [script, cfg.clientDir, cfg.staticDir, kind, String(id)], { timeout: 60000 }, (err) => {
        pending.delete(key);
        resolve(!err);
      });
    }));
  }
  return pending.get(key);
}

// ---- rates.conf (panneau admin) : lignes « CLE = valeur  # commentaire »
const RATE_LINE = /^\s*([A-Za-z_][A-Za-z0-9_]{0,31})\s*=\s*([^#]*?)\s*(#.*)?$/;
function readRates() {
  let text = '';
  try { text = fs.readFileSync(cfg.ratesFile, 'utf8'); } catch { return []; }
  return text.split('\n').map((l) => RATE_LINE.exec(l)).filter(Boolean)
    .map((m) => ({ key: m[1].toUpperCase(), value: Number(m[2].replace(',', '.')), comment: (m[3] ?? '').replace(/^#\s*/, '') }));
}
function writeRates(values) {
  let lines = [];
  try { lines = fs.readFileSync(cfg.ratesFile, 'utf8').split('\n'); } catch { /* nouveau fichier */ }
  for (const [rawKey, rawVal] of Object.entries(values ?? {})) {
    const key = String(rawKey).toUpperCase(), val = Number(rawVal);
    if (!/^[A-Z_][A-Z0-9_]{0,31}$/.test(key) || !Number.isFinite(val) || val < 0 || val > 10000) continue;
    const i = lines.findIndex((l) => RATE_LINE.exec(l)?.[1].toUpperCase() === key);
    if (i < 0) { lines.push(`${key} = ${val}`); continue; }
    const m = RATE_LINE.exec(lines[i]);
    lines[i] = `${m[1]} = ${val}`.padEnd(20) + (m[3] ? ` ${m[3]}` : '');
  }
  fs.writeFileSync(cfg.ratesFile, lines.join('\n'));
}

const MIME = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webp': 'image/webp', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

const httpServer = http.createServer((req, res) => {
  if (!cfg.staticDir) { res.writeHead(200).end('conquer-bridge ok'); return; }
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(cfg.staticDir, path.normalize(rel === '/' ? '/index.html' : rel));
  if (!file.startsWith(path.resolve(cfg.staticDir))) { res.writeHead(403).end(); return; }
  const serve = (retry) => fs.readFile(file, async (err, data) => {
    if (!err) {
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': /\.(js|html|json)$/.test(file) ? 'no-cache' : 'public, max-age=3600' }).end(data);
      return;
    }
    const m = retry && cfg.clientDir && (rel.match(/^\/c3\/(obj|mot|tex|eff)\/(\d{1,10})\.(json|webp)$/) ?? rel.match(/^\/(icon|mapicon)\/(\d{1,10})\.(webp)$/) ?? rel.match(/^\/maps\/(tnpc)\/(\d{1,6})\.(json)$/));
    if (m && await exportC3(m[1], m[2])) return serve(false);
    res.writeHead(404).end('not found');
  });
  serve(true);
});

const wss = new WebSocketServer({ server: httpServer, maxPayload: 64 * 1024 });

wss.on('connection', (ws, req) => {
  // Derrière Caddy, l'adresse réelle du joueur est dans X-Forwarded-For (sinon tout le monde serait 127.0.0.1).
  const local = /^(::ffff:)?127\.0\.0\.1$|^::1$/.test(req.socket.remoteAddress ?? '');
  const who = (local && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket.remoteAddress;
  let game = null;
  let token = 0n;
  let isAdmin = false;
  let account = '';

  const fail = (message) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ op: 'error', message })); ws.close(); };

  ws.on('message', async (data, isBinary) => {
    if (isBinary) {
      if (!game) return fail('Non connecté');
      const pkt = Buffer.from(data);
      if (pkt.length < 4 || pkt.readUInt16LE(0) !== pkt.length) return fail('Paquet invalide');
      // MsgRegister must carry the login token, which only the bridge knows.
      if (pkt.readUInt16LE(2) === 1001 && pkt.length >= 60) pkt.writeUInt32LE(Number(token & 0xffffffffn), 56);
      game.send(pkt);
      return;
    }
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { return fail('Message invalide'); }
    if (msg.op === 'ping') { ws.send(JSON.stringify({ op: 'pong', t: msg.t })); return; }
    // Réglages du joueur (barre F1–F10, options, chasse auto) : un petit fichier JSON par compte, pour les retrouver partout.
    if (msg.op === 'prefs_get' || msg.op === 'prefs_set') {
      if (!game || !account) return;
      const file = path.join(cfg.prefsDir || path.join(path.dirname(cfg.ratesFile), 'prefs'), `${account}.json`);
      let prefs = {};
      try { prefs = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* premier enregistrement */ }
      if (msg.op === 'prefs_set' && /^co-[\w-]{1,60}$/.test(String(msg.key ?? '')) && JSON.stringify(msg.value ?? null).length < 8000) {
        if (msg.value == null) delete prefs[msg.key]; else prefs[msg.key] = msg.value;
        try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(prefs)); } catch (e) { console.log(`[bridge] prefs : ${e.message}`); }
      } else if (msg.op === 'prefs_get') ws.send(JSON.stringify({ op: 'prefs', prefs }));
      return;
    }
    if (msg.op === 'signup') {
      try {
        await createAccount({ configFile: cfg.accountConfig || defaultAccountConfig(cfg.ratesFile), username: msg.username, password: msg.password, ip: who });
        ws.send(JSON.stringify({ op: 'signup_ok' }));
      } catch (e) { ws.send(JSON.stringify({ op: 'signup_error', message: e.message })); }
      return;
    }
    if (msg.op !== 'login') {
      if (!isAdmin) return;
      try {
        if (msg.op === 'rates_set') writeRates(msg.values);
        if (msg.op === 'rates_get' || msg.op === 'rates_set') ws.send(JSON.stringify({ op: 'rates', rates: readRates(), file: cfg.ratesFile }));
      } catch (e) { ws.send(JSON.stringify({ op: 'rates', error: e.message, rates: readRates() })); }
      return;
    }
    if (game) return;
    try {
      const auth = await accountLogin({
        host: cfg.accountHost, port: cfg.accountPort, realm: cfg.realm,
        username: String(msg.username ?? '').slice(0, 15), password: String(msg.password ?? '').slice(0, 15),
      });
      token = auth.token;
      game = new GameSession({ host: auth.ip === '127.0.0.1' ? cfg.accountHost : auth.ip, port: auth.port });
      game.on('packet', (p) => ws.readyState === ws.OPEN && ws.send(p, { binary: true }));
      game.on('close', () => ws.close());
      game.on('error', () => ws.close());
      await game.connect(auth.token);
      isAdmin = cfg.admins.includes(String(msg.username ?? '').toLowerCase());
      account = String(msg.username ?? '').toLowerCase().replace(/[^a-z0-9_]/g, '');
      ws.send(JSON.stringify({ op: 'login_ok', admin: isAdmin }));
      // Le serveur coupe une connexion silencieuse au bout de 30 s : la passerelle envoie un « ping » de jeu
      // (MsgItem action 27) toutes les 10 s, même quand l'onglet du navigateur est en arrière-plan.
      const keepAlive = setInterval(() => {
        const ping = Buffer.alloc(28);
        ping.writeUInt16LE(28, 0); ping.writeUInt16LE(1009, 2); ping.writeUInt32LE(27, 12);
        ping.writeUInt32LE(Date.now() >>> 0, 16);
        try { game.send(ping); } catch { clearInterval(keepAlive); }
      }, 10000);
      ws.on('close', () => clearInterval(keepAlive));
      console.log(`[bridge] ${who} connecté en tant que ${msg.username}`);
    } catch (e) {
      console.log(`[bridge] ${who} échec : ${e.message}`);
      fail(e.message);
    }
  });

  ws.on('close', () => game?.close());
});

httpServer.listen(cfg.listen, () => console.log(`[bridge] écoute sur :${cfg.listen} (royaume ${cfg.realm})`));
