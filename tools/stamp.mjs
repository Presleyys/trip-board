// Lists every app file in sw.js and gives the set a version. Run it after any
// change in app/, otherwise installed copies will not notice the update.
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = fileURLToPath(new URL('../app/', import.meta.url));
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).filter(f => f !== 'sw.js').sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
const sw = join(root, 'sw.js'), old = readFileSync(sw, 'utf8');
const next = old.replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
  .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(['./', ...files])};`);
if (process.argv.includes('--check')) process.exit(next === old ? 0 : 1);
writeFileSync(sw, next);
console.log(next === old ? 'Already up to date' : 'Offline copy list updated');
