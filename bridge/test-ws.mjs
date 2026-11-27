import WebSocket from 'ws';
const run = (password) => new Promise((res) => {
  const ws = new WebSocket('ws://127.0.0.1:8080');
  const got = [];
  ws.on('open', () => ws.send(JSON.stringify({ op: 'login', username: 'pixel', password })));
  ws.on('message', (d, bin) => got.push(bin ? `pkt ${d.readUInt16LE(2)} (${d.length}o)` : d.toString()));
  ws.on('close', () => res(got));
  setTimeout(() => { ws.close(); }, 3000);
});
console.log('mauvais mot de passe ->', await run('mauvais1'));
console.log('bon mot de passe     ->', await run('test1234'));
