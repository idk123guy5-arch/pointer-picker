// .cur (32 bpp BMP inside) -> PNG with its alpha, scaled up S times nearest-neighbour.  usage: node cur2png.js in.cur out.png [S]
const fs = require('fs'), zlib = require('zlib');
const [inp, out, S = 8] = process.argv.slice(2), b = fs.readFileSync(inp);
const off = b.readUInt32LE(18), w = b.readInt32LE(off + 4), h = b.readInt32LE(off + 8) / 2, bpp = b.readUInt16LE(off + 14);
if (bpp !== 32) throw new Error('only 32 bpp .cur, got ' + bpp);
const px = off + b.readUInt32LE(off), W = w * S, H = h * S, raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) { raw[y * (W * 4 + 1)] = 0;
  for (let x = 0; x < W; x++) { const s = px + ((h - 1 - Math.floor(y / S)) * w + Math.floor(x / S)) * 4, d = y * (W * 4 + 1) + 1 + x * 4;
    raw[d] = b[s + 2]; raw[d + 1] = b[s + 1]; raw[d + 2] = b[s]; raw[d + 3] = b[s + 3]; } }
const crc = (buf) => { let c, t = -1; for (const v of buf) { c = (t ^ v) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t = (t >>> 8) ^ c; } return (t ^ -1) >>> 0; };
const chunk = (type, data) => { const l = Buffer.alloc(4), tc = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); l.writeUInt32BE(data.length); c.writeUInt32BE(crc(tc)); return Buffer.concat([l, tc, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
// self-check: the hotspot pixel row (top) has an opaque pixel
let top = -1; for (let y = 0; y < h && top < 0; y++) for (let x = 0; x < w; x++) if (b[px + ((h - 1 - y) * w + x) * 4 + 3] > 128) { top = y; console.log(out, w + 'x' + h, 'first opaque row', y, 'at x', x); break; }
