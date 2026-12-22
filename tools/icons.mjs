// Draws the app icon (white ticket on blue) without any image software.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
const white = (x, y) => {
  if (x < .24 || x > .76 || y < .35 || y > .65) return false;
  if (Math.hypot(x - .24, y - .5) < .055 || Math.hypot(x - .76, y - .5) < .055) return false;
  return !(Math.abs(x - .6) < .009 && Math.floor(y / .03) % 2 === 0);
};
for (const n of [192, 512]) {
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let hit = 0;
    for (let i = 0; i < 9; i++) hit += white((x + (i % 3 + .5) / 3) / n, (y + (Math.floor(i / 3) + .5) / 3) / n);
    [0x2F, 0x5B, 0xD3].forEach((c, k) => { raw[y * (n * 3 + 1) + 1 + x * 3 + k] = Math.round(c + (255 - c) * hit / 9); });
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2;
  writeFileSync(new URL(`../app/icons/icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
