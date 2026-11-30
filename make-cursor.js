// Renders the Pointer Picker's arrow styles over LG's drop-shaped pointer. For every cursorTypeA*.png in <src>
// (LG's /usr/share/im, except starwars/), each style gets an image of the same size with the arrow's tip on the
// drop's sharp corner (its click point). Identical images are stored once:
//   <out>/<style>/<sha1>.png, <out>/<style>/manifest.txt ("<sha1> <relative name>" per line), <out>/<style>/preview.png
// usage: node make-cursor.js <src dir> <out dir>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const STYLES = require('./styles.json');

const [src, out] = process.argv.slice(2);
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) { if (f.name !== 'starwars') walk(p); } else if (/^cursorTypeA.*\.png$/.test(f.name)) files.push(path.relative(src, p));
  }
})(src);

// name: cursorTypeAsz{S,M,L}st{orient N|H|Q|T, none = N}{P = pressed}{animation suffix}.png
function meta(rel) {
  const m = path.basename(rel).match(/^cursorTypeAsz([SML])st([NHQT]?)(P?)(.*)\.png$/);
  if (!m) return null;
  return { base: path.join(path.dirname(rel), `cursorTypeAsz${m[1]}st${m[2] || 'N'}.png`), pressed: m[3] === 'P' || /^P\d/.test(m[4]) };
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<canvas id=c></canvas>');
  // image styles ("images": {normal, pressed} files next to this script, on a white background): key out the white
  // around the outline (flood fill from the border), crop, and shrink to 160 px tall. Click point = top of the normal image.
  for (const S of STYLES.filter((s) => s.images)) {
    for (const k of ['normal', 'pressed']) {
      const url = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(__dirname, S.images[k])).toString('base64');
      S.images[k] = await page.evaluate(async (url) => {
        const i = new Image(); i.src = url; await i.decode();
        const W = i.width, H = i.height, c = document.createElement('canvas'); c.width = W; c.height = H;
        const g = c.getContext('2d'); g.drawImage(i, 0, 0); const im = g.getImageData(0, 0, W, H), d = im.data;
        const light = (p) => d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2] > 600, seen = new Uint8Array(W * H), st = [];
        let clear = false; for (let p = 3; p < d.length; p += 4) if (d[p] < 255) { clear = true; break; }
        // a picture with its own transparency (a PNG cursor) is kept as it is: keying would eat its white outline
        if (!clear) for (let x = 0; x < W; x++) st.push(x, (H - 1) * W + x);
        if (!clear) for (let y = 0; y < H; y++) st.push(y * W, y * W + W - 1);
        while (st.length) {
          const p = st.pop(); if (seen[p] || !light(p)) continue; seen[p] = 1; d[p * 4 + 3] = 0;
          const x = p % W; if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (p >= W) st.push(p - W); if (p < W * (H - 1)) st.push(p + W);
        }
        // soften the jaggy edge: outline pixels next to the keyed area get partial alpha by brightness
        for (let p = 0; p < W * H; p++) if (!seen[p] && d[p * 4 + 3]) {
          const x = p % W, nb = (x > 0 && seen[p - 1]) || (x < W - 1 && seen[p + 1]) || seen[p - W] || seen[p + W];
          if (nb) d[p * 4 + 3] = 255 - Math.min(255, (d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2]) / 3);
        }
        g.putImageData(im, 0, 0);
        let x0 = W, y0 = H, x1 = 0, y1 = 0, tipx = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 128) {
          if (y < y0) { y0 = y; tipx = x; } else if (y === y0) tipx = (tipx + x) / 2;
          x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
        }
        const k = 160 / (y1 - y0 + 1), o = document.createElement('canvas');
        o.width = Math.round((x1 - x0 + 1) * k); o.height = 160;
        const og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, o.width, o.height);
        return { url: o.toDataURL(), w: o.width, h: o.height, tipx: (tipx - x0) * k };
      }, url);
    }
  }
  const b64 = (rel) => 'data:image/png;base64,' + fs.readFileSync(path.join(src, rel)).toString('base64');
  const manifests = Object.fromEntries(STYLES.map((s) => [s.id, []]));
  for (const s of STYLES) fs.mkdirSync(path.join(out, s.id), { recursive: true });
  let n = 0;
  for (const rel of files) {
    const m = meta(rel);
    if (!m || !fs.existsSync(path.join(src, m.base))) { console.warn('skipped', rel); continue; }
    const pngs = await page.evaluate(async ({ img, base, pressed, styles }) => {
      const load = async (s) => { const i = new Image(); i.src = s; await i.decode(); return i; };
      const alpha = (im) => { const k = document.createElement('canvas'); k.width = im.width; k.height = im.height;
        const g = k.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
      // LG's drop: its sharp corner is the opaque pixel farthest from the shape's centre
      const corner = (drop) => {
        const d = alpha(drop); let cx = 0, cy = 0, n = 0;
        for (let y = 0; y < drop.height; y++) for (let x = 0; x < drop.width; x++) if (d[(y * drop.width + x) * 4 + 3] > 200) { cx += x; cy += y; n++; }
        cx /= n; cy /= n;
        let tip = [cx, cy], far = 0;
        for (let y = 0; y < drop.height; y++) for (let x = 0; x < drop.width; x++) if (d[(y * drop.width + x) * 4 + 3] > 200) {
          const r = Math.hypot(x - cx, y - cy); if (r > far) { far = r; tip = [x, y]; }
        }
        return { cx, cy, tip, far, ang: Math.atan2(tip[1] - cy, tip[0] - cx) };
      };
      const frame = await load(img), { tip, far, ang } = corner(await load(base));
      const W = frame.width, H = frame.height, c = document.getElementById('c'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      const fa = alpha(frame); let any = false; for (let i = 3; i < fa.length; i += 4) if (fa[i] > 20) { any = true; break; }
      // classic arrow, tip at (0,0), drawn pointing up-left; units ~ 20 tall
      const P = [[0, 0], [0, 17.5], [4.2, 13.6], [7.1, 20], [10, 18.8], [7.2, 12.6], [12.6, 12.4]];
      const imgs = {};
      for (const S of styles) if (S.images) imgs[S.id] = { n: await load(S.images.normal.url), p: await load(S.images.pressed.url) };
      return styles.map((S) => {
        g.clearRect(0, 0, W, H);
        if (!any) return c.toDataURL().split(',')[1]; // an empty animation frame stays empty
        const I = S.images, nm = I && I.normal; // image units: normal image 20 tall, click point at (0,0)
        const u = I && 20 / nm.h, B = I && [[-nm.tipx * u, 0], [(nm.w - nm.tipx) * u, 0], [(nm.w - nm.tipx) * u, 20], [-nm.tipx * u, 20]];
        const rot = ang - Math.atan2(-11, -5); // drop centre->corner vs arrow body->tip; the hand tilts like the arrow so its thumb clears the image edge
        let s = (far * 1.7 * (S.scale || 1)) / 20;
        const place = (sc) => (I ? B : P).map(([x, y]) => [tip[0] + sc * (x * Math.cos(rot) - y * Math.sin(rot)), tip[1] + sc * (x * Math.sin(rot) + y * Math.cos(rot))]);
        const fits = (pts, pad) => pts.every(([x, y]) => x >= pad && y >= pad && x <= W - pad && y <= H - pad);
        while (s > 0.5 && !fits(place(s), I ? 1 : s * 1.2)) s *= 0.95; // keep it (and its shadow) inside the image
        g.lineJoin = 'round'; g.lineCap = 'round';
        g.shadowColor = S.shadow || 'rgba(0,0,0,0.5)'; g.shadowBlur = s * 1.6; g.shadowOffsetX = s * 0.3; g.shadowOffsetY = s * 0.5;
        g.fillStyle = pressed ? S.pressed : S.fill; g.strokeStyle = S.outline;
        if (I && S.upright) {
          // upright and as big as LG's image allows: fingertip on the click point where it fits, else pushed inside
          // (the thumb sits left of the finger, so near LG's top-left click point the hand shifts right a little)
          g.shadowColor = 'transparent'; g.imageSmoothingQuality = 'high';
          const pad = 2, ar = nm.w / nm.h;
          // sized from the frame's long side: the edge frames are turned (125x90), and the pointer shouldn't shrink there
          let h = (Math.max(W, H) - 2 * pad) * (S.fill || 0.95), w = h * ar;
          if (h > H - 2 * pad) { h = H - 2 * pad; w = h * ar; }
          if (w > W - 2 * pad) { w = W - 2 * pad; h = w / ar; }
          const k = h / nm.h;
          const x0 = Math.min(Math.max(tip[0] - nm.tipx * k, pad), W - pad - w), y0 = Math.min(Math.max(tip[1], pad), H - pad - h);
          if (pressed) { const pr = I.pressed, hp = (pr.h * w) / pr.w; g.drawImage(imgs[S.id].p, x0, y0 + h - hp, w, hp); }
          else g.drawImage(imgs[S.id].n, x0, y0, w, h);
          return c.toDataURL().split(',')[1];
        }
        if (I) {
          g.setTransform(s * Math.cos(rot), s * Math.sin(rot), -s * Math.sin(rot), s * Math.cos(rot), tip[0], tip[1]);
          g.imageSmoothingQuality = 'high';
          g.shadowColor = "transparent"; // has its own black outline; the margin a shadow needs would shrink the hand
          const wn = nm.w * u, x0 = -nm.tipx * u, pr = I.pressed, hp = (pr.h * wn) / pr.w;
          if (pressed) g.drawImage(imgs[S.id].p, x0, 20 - hp, wn, hp); // fist: same width, same bottom as the pointing hand
          else g.drawImage(imgs[S.id].n, x0, 0, wn, 20);
          g.setTransform(1, 0, 0, 1, 0, 0);
          return c.toDataURL().split(',')[1];
        }
        const pts = place(s);
        g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
        g.fill();
        g.shadowColor = 'transparent';
        g.lineWidth = Math.max(1.5, s * 0.9); g.stroke();
        return c.toDataURL().split(',')[1];
      });
    }, { img: b64(rel), base: b64(m.base), pressed: m.pressed, styles: STYLES });
    STYLES.forEach((s, i) => {
      const buf = Buffer.from(pngs[i], 'base64'), h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
      const f = path.join(out, s.id, h + '.png');
      if (!fs.existsSync(f)) fs.writeFileSync(f, buf);
      manifests[s.id].push(h + ' ' + rel.split(path.sep).join('/'));
      if (rel === 'cursorTypeAszLstN.png') fs.copyFileSync(f, path.join(out, s.id, 'preview.png'));
    });
    n++;
  }
  for (const s of STYLES) fs.writeFileSync(path.join(out, s.id, 'manifest.txt'), manifests[s.id].join('\n') + '\n');
  console.log('rendered', n, 'pointer images x', STYLES.length, 'styles');
  await browser.close();
})();
