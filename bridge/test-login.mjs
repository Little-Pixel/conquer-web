import { accountLogin, GameSession, parseTalk, MSG } from './src/session.js';
const auth = await accountLogin({ host: '127.0.0.1', port: 9958, username: 'pixel', password: 'test1234', realm: 'Pixel' });
console.log('ACCOUNT OK', auth);
const g = new GameSession({ host: '127.0.0.1', port: auth.port });
g.on('packet', (p) => {
  const type = p.readUInt16LE(2);
  console.log('<-', type, p.length, type === MSG.MsgTalk ? JSON.stringify(parseTalk(p)) : '');
});
g.on('close', () => { console.log('closed'); process.exit(0); });
await g.connect(auth.token);
setTimeout(() => process.exit(0), 4000);
