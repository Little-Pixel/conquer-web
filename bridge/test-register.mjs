import WebSocket from 'ws';
const pk = (type, len) => { const b = Buffer.alloc(len); b.writeUInt16LE(len, 0); b.writeUInt16LE(type, 2); return b; };
function session(onPacket) {
  return new Promise((res) => {
    const ws = new WebSocket('ws://127.0.0.1:8080');
    ws.on('open', () => ws.send(JSON.stringify({ op: 'login', username: 'pixel', password: 'test1234' })));
    ws.on('message', (d, bin) => { if (!bin) return console.log('txt', d.toString()); onPacket(ws, d); });
    ws.on('close', res);
    setTimeout(() => ws.close(), 4000);
  });
}
const talk = (p) => { let o = 24; const n = p[o++], s = []; for (let i = 0; i < n; i++) { const l = p[o++]; s.push(p.subarray(o, o + l).toString()); o += l; } return s[3]; };
await session((ws, p) => {
  const t = p.readUInt16LE(2);
  console.log('<-', t, t === 1004 ? talk(p) : '');
  if (t === 1004 && talk(p) === 'NEW_ROLE') {
    const r = pk(1001, 60); r.write('pixel', 4); r.write('Pixel', 20); r.writeUInt16LE(1003, 52); r.writeUInt16LE(10, 54);
    ws.send(r);
  }
});
await session((ws, p) => {
  const t = p.readUInt16LE(2);
  if (t === 1006) { console.log('UserInfo hex', p.toString('hex')); const a = pk(10010, 36); a.writeUInt32LE(p.readUInt32LE(4), 4); a.writeUInt16LE(74, 20); ws.send(a); }
  else if (t === 10010) console.log('Action', p.readUInt16LE(20), 'cmd', p.readUInt32LE(8), 'x', p.readUInt16LE(24), 'y', p.readUInt16LE(26), 'map', p.readUInt32LE(28));
  else console.log('<-', t, p.length, t === 1004 ? talk(p) : '');
});
