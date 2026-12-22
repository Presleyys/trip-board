import test from 'node:test';
import { execFileSync } from 'node:child_process';
test('the offline copy lists every app file (run "npm run stamp" if this fails)', () => {
  execFileSync(process.execPath, ['tools/stamp.mjs', '--check']);
});
