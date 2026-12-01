// Création de compte depuis l'écran d'accueil : la passerelle écrit directement dans la base des comptes
// (account_zf.account), avec le même hachage que Comet.Account : sha256(mot de passe + sel) en hexadécimal.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';

const USER_RE = /^[A-Za-z0-9]{4,15}$/;
const PASS_RE = /^[\x21-\x7e]{6,15}$/;   // ASCII imprimable sans espace : le client d'origine n'envoie que 16 octets
const perIp = new Map();                  // limite : 3 comptes par adresse et par heure

function dbConfig(file) {
  const c = JSON.parse(fs.readFileSync(file, 'utf8')).Database;
  return { host: c.Hostname, schema: c.Schema, user: c.Username, pass: c.Password };
}

function sql(db, query) {
  return new Promise((resolve, reject) => {
    // Mot de passe par variable d'environnement (invisible dans la liste des processus).
    execFile('mariadb', ['-h', db.host, '-u', db.user, '-N', '-B', db.schema, '-e', query],
      { env: { ...process.env, MYSQL_PWD: db.pass }, timeout: 10000 },
      (err, out, errOut) => (err ? reject(new Error(String(errOut || err.message).trim())) : resolve(out.trim())));
  });
}

export async function createAccount({ configFile, username, password, ip }) {
  if (process.env.SIGNUP === 'off') throw new Error('La création de comptes est désactivée sur ce serveur.');
  username = String(username ?? ''); password = String(password ?? '');
  if (!USER_RE.test(username)) throw new Error('Nom de compte : 4 à 15 lettres ou chiffres, sans accent ni espace.');
  if (!PASS_RE.test(password)) throw new Error('Mot de passe : 6 à 15 caractères, sans espace ni accent.');
  const now = Date.now(), hits = (perIp.get(ip) ?? []).filter((t) => now - t < 3600e3);
  if (hits.length >= 3) throw new Error('Trop de comptes créés depuis cette connexion : réessaie dans une heure.');
  const db = dbConfig(configFile);
  if (await sql(db, `SELECT COUNT(*) FROM account WHERE LOWER(Username) = LOWER('${username}')`) !== '0')
    throw new Error('Ce nom de compte est déjà pris.');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(password + salt, 'latin1').digest('hex');
  // Joueur (AuthorityID 1), compte actif (StatusID 1). Nom et hachage déjà validés : aucune apostrophe possible.
  await sql(db, `INSERT INTO account (Username, Password, Salt, AuthorityID, StatusID) VALUES ('${username}', '${hash}', '${salt}', 1, 1)`);
  hits.push(now); perIp.set(ip, hits);
  console.log(`[bridge] compte créé : ${username} (${ip})`);
}

export const defaultAccountConfig = (ratesFile) => path.join(path.dirname(ratesFile), 'server', 'Comet.Account.config');
