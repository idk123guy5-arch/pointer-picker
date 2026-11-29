// Pointer Picker icons: a white arrow over a row of style colours, on a dark rounded square.
// usage: node make-icon.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<body></body>');
  for (const [name, size] of [['icon.png', 80], ['largeIcon.png', 130], ['icon-preview.png', 400]]) {
    const data = await p.evaluate((s) => {
      const c = document.createElement('canvas'); c.width = c.height = s;
      const g = c.getContext('2d'), r = s * 0.22;
      const bg = g.createLinearGradient(0, 0, s, s); bg.addColorStop(0, '#1f2633'); bg.addColorStop(1, '#0d1016');
      g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, s, s, r); g.fill();
      // the styles' colours, as dots along the bottom
      const dots = ['#ffffff', '#3b82f6', '#4cc38a', '#ff7a45', '#b197fc', '#ffe066'];
      dots.forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(s * (0.2 + i * 0.12), s * 0.8, s * 0.045, 0, 7); g.fill(); });
      // the arrow
      const P = [[0, 0], [0, 17.5], [4.2, 13.6], [7.1, 20], [10, 18.8], [7.2, 12.6], [12.6, 12.4]], k = s / 33, ox = s * 0.33, oy = s * 0.13;
      g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(ox + x * k, oy + y * k) : g.moveTo(ox + x * k, oy + y * k))); g.closePath();
      g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = s * 0.05; g.shadowOffsetY = s * 0.015;
      g.fillStyle = '#fff'; g.fill(); g.shadowColor = 'transparent';
      g.lineJoin = 'round'; g.lineWidth = Math.max(1.5, k * 0.8); g.strokeStyle = '#14171c'; g.stroke();
      return c.toDataURL('image/png').split(',')[1];
    }, size);
    const dest = name === 'icon-preview.png' ? path.join(__dirname, name) : path.join(__dirname, 'app', name);
    fs.writeFileSync(dest, Buffer.from(data, 'base64'));
  }
  await b.close(); console.log('icons written');
})();
