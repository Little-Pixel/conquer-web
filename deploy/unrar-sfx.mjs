import { createExtractorFromData } from 'node-unrar-js';
import fs from 'fs';
const [,, sfx, out] = process.argv;
const b = fs.readFileSync(sfx); const i = b.indexOf(Buffer.from('Rar!\x1a\x07'));
const data = b.buffer.slice(b.byteOffset + i, b.byteOffset + b.length);
const ex = await createExtractorFromData({ data });
const r = ex.extract();
let n=0; for (const f of r.files) { if (f.fileHeader.flags.directory) continue; const p = out+'/'+f.fileHeader.name.replace(/\\/g,'/'); fs.mkdirSync(p.replace(/\/[^/]*$/,''),{recursive:true}); fs.writeFileSync(p, f.extraction); n++; }
console.log(n);
