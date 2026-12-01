# Pointr

I got tired of the Magic Remote's blobby drop pointer, so I made a little app that swaps it out.
You get a macOS-style arrow, proper arrows in 7 colours, a Wii-style hand if you miss 2008 like I do, or LG's own Bean Bird (right- or left-handed).
Pick one on the TV with the remote, and switch back to LG's pointer whenever you want.

There's a page with previews of every style: https://idk123guy5-arch.github.io/pointr/

![The Wii hand pointing at a tile on the TV's home screen](img/home-wii-hand.png)
![Pointr on the TV](img/picker-wii-hand.png)

<sub>Screenshots from my TV. TV screenshots never show the pointer, so I added the hand in afterwards,
at its real size and in the spot it clicks.</sub>

## You'll need

- An LG TV that's **rooted**, with the [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel) on it.
  The app needs root to swap the pointer, and it gets that through the Homebrew Channel.
- I've only tried it on my own TV (webOS 10.3.1). It might work on other versions, but no promises.

## Installing

1. Grab `com.idk.pointer_1.0.15_all.ipk` from [Releases](https://github.com/idk123guy5-arch/pointr/releases/latest) (it's also in `release/`).
2. Install it however you normally do: webOS Dev Manager, `ares-install`, or over SSH:
   `luna-send -n 1 luna://com.webos.appInstallService/dev/install '{"id":"com.idk.pointer","ipkUrl":"/tmp/pointer.ipk","subscribe":true}'`
3. Open **Pointr**, pick one, press OK. It checks for root first, and tells you if something is missing.

The screen goes black for a few seconds after you pick. That's normal: the TV has to restart the part that
draws the screen (`surface-manager`) before it picks up the new pointer.

### Making it stick after a reboot

It survives standby, but a full reboot brings LG's pointer back. If you want yours back automatically,
copy `75-cursor` to `/var/lib/webosbrew/init.d/` on the TV and `chmod +x` it.
You'll get the same few seconds of black screen on each full boot. If something goes wrong there,
the script puts LG's pointer back on its own, so you won't end up with a broken screen.

## Going back to LG's pointer

Pick **LG original** in the app. If you added `75-cursor`, delete it and restart the TV.

Nothing in LG's own files gets changed. The new pointer is just laid over the top of them.

## How it works

LG keeps about 1000 pointer images in `/usr/share/im`: three sizes, four versions for the screen edges
(the pointer turns when you get close to one), plus pressed and animation frames.
`make-cursor.js` draws each style into every one of them, with the tip in the exact spot LG's pointer clicks,
so you click where you'd expect.

On the TV, `app/apply.sh` copies the style into a writable folder, mounts it over `/usr/share/im`,
and restarts `surface-manager-daemon.service`.

## Building it yourself

```sh
npm install playwright && npx playwright install chromium
# first copy LG's pointer folder off your TV:  scp -r root@<tv>:/usr/share/im ./lg-im
node make-cursor.js ./lg-im app/styles
cp styles.json app/styles.json
ares-package app
```

Want your own style? Add it to `styles.json`. Arrows take `fill`, `pressed`, `outline` and an optional `scale`.
For a picture, use `images: { normal, pressed }`, like the Wii hand does.

## The fine print

This is a fan project. It isn't made or approved by LG or Nintendo.
The Wii hand pictures are Nintendo's, not mine. The Classic arrow is from antiden's
[macOS cursors for Windows](https://github.com/antiden/macOS-cursors-for-Windows) (MIT, see `macos/LICENSE.md`). The Bean Bird cursors are by adrenochromedream on
[rw-designer](https://www.rw-designer.com/cursor-detail/111159), released to the public domain; Bean Bird is LG's mascot. Rooting your TV is on you, so be careful.

## License

The code is MIT (see `LICENSE`), so do what you like with it.
That doesn't cover the Wii hand pictures in `wii/` and `app/styles/hand/`, since those belong to Nintendo.
