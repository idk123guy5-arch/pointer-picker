// Root-check self-test: loads app/index.html with a fake PalmServiceBridge per case and checks status + lock + apply.
// usage: node test-rootcheck.js app   (needs playwright)
const { chromium } = require('playwright'); const path = require('path'); const assert = require('assert');
const app = require('url').pathToFileURL(path.resolve(process.argv[2], 'index.html')).href;
// [name, reply, locked, status regex, reply delay in ms]
const cases = [
  ['rooted', { returnValue: true, stdoutString: '0\nhand\nmounted\n' }, false, /^$/, 10],
  ['not root', { returnValue: true, stdoutString: '1000\n' }, true, /isn.t running as root \(user id 1000\)/, 10],
  ['no hbchannel', { returnValue: false, errorText: 'Unknown service' }, true, /isn.t installed.*Unknown service/, 10],
  ['no bridge', null, true, /isn.t installed.*ReferenceError/, 10],
  // slow service start: the timeout fires first, the late answer must still unlock the app
  ['late answer', { returnValue: true, stdoutString: '0\nhand\nmounted\n' }, false, /^$/, 20000],
];
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [name, reply, locked, re, delay] of cases) {
    const p = await b.newPage();
    await p.clock.install();
    await p.addInitScript(([reply, delay]) => {
      window.calls = [];
      if (reply) window.PalmServiceBridge = function () { const self = this;
        this.call = (u, a) => { window.calls.push(JSON.parse(a).command); setTimeout(() => self.onservicecallback(JSON.stringify(reply)), delay); }; };
    }, [reply, delay]);
    await p.goto(app); await p.waitForTimeout(300);
    if (delay > 15000) {
      await p.clock.runFor(16000);
      assert.match(await p.$eval('#status', (e) => e.textContent), /hasn.t answered yet/, name + ': timeout message');
    }
    await p.clock.runFor(delay + 100);
    const st = await p.$eval('#status', (e) => e.textContent), cls = await p.$eval('body', (e) => e.className);
    await p.keyboard.press('Enter'); await p.clock.runFor(100);
    const applied = await p.evaluate(() => (window.calls || []).some((c) => /apply\.sh/.test(c)));
    assert.strictEqual(cls === 'locked', locked, name + ': lock'); assert.match(st, re, name + ': status');
    assert.strictEqual(applied, !locked, name + ': apply allowed');
    if (!locked) assert.match(await p.$eval('#grid', (e) => e.innerHTML), /in use/, name + ': badge');
    console.log('ok', name, '|', st || '(no message)'); await p.close();
  }
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
