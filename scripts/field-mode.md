# Robot soccer with no internet: field mode

When the building's internet is down, the class can still play robot soccer fairly: a laptop
runs the whole site and the referee's game on a small Wi-Fi router of our own, and every phone
connects to that Wi-Fi. Nothing needs the internet during the game.

## Why it takes a real name and https

Phones drive the robots with Web Bluetooth, and Chrome only allows Web Bluetooth on a secure
(https) page. A page opened as plain http://192.168.8.10 has no Bluetooth, so the field server
answers https with a real certificate for the name **field.robotics.makerlabkids.com**, and the
router tells the phones that this name is the laptop.

## What you need

- A small travel router (a GL.iNet router works well; any router that lets you add a local DNS
  name will do). It does not need to be connected to the internet.
- A laptop with Node.js and this repository on it.
- The certificate, made at home with internet (below). It lasts 90 days.

## At home, once (and again every 60 days or so)

1. Install acme.sh: `curl https://get.acme.sh | sh`
2. Put a Cloudflare API token with Zone > DNS > Edit for makerlabkids.com in `/workspace/.env`
   as `CF_Token=...`.
3. Run `sh scripts/field-cert.sh`. It writes `field-cert/fullchain.pem` and
   `field-cert/privkey.pem` (not in git).
4. While online, open https://robotics.makerlabkids.com/robot#/sticks on each phone once, so
   the app is kept on the phone (the service worker, sw.js). Installing it as an app (Add to
   Home screen) is optional.

## Setting up the router (once)

1. Give the laptop a fixed address on the router's Wi-Fi (GL.iNet: Network > LAN > Address
   Reservation), for example 192.168.8.10.
2. Add a local DNS name: field.robotics.makerlabkids.com -> 192.168.8.10 (GL.iNet: Network >
   DNS, or in LuCI: Network > DHCP and DNS > Hostnames). If the router has DNS rebind
   protection, allow this name.

## At the field

1. Turn on the router, connect the laptop to its Wi-Fi.
2. On the laptop, in the repository folder (port 443 needs sudo on Linux and Mac):
   ```
   sudo node scripts/serve.js 443 --cert field-cert/fullchain.pem --key field-cert/privkey.pem --http 80
   ```
3. Every phone joins the router's Wi-Fi and opens **https://field.robotics.makerlabkids.com/sticks**.
   - Android says "this Wi-Fi has no internet": choose to stay connected, and turn off mobile
     data, or the phone leaves the Wi-Fi.
   - Android "Private DNS" set to a provider name stops the router's name from working: set it
     to Automatic or Off.
4. The referee opens the same page, Referee, code as always. Players tap Robot soccer.

The game on the field server is its own game: the online game at robotics.makerlabkids.com is a
different one, so everybody must be on the field address.

## Fair starts and stops (online and on the field)

Start counts down 3 seconds and every robot goes at the same moment on the server's clock; Pause
and Stop take effect 1 second after the referee presses them, on every phone at once. A phone
whose clock is wrong still goes at the right moment (soccer-e2e checks with a phone 7 s fast).

## Tests

- `node scripts/field-e2e.js`: https with a stand-in certificate, the game, http -> https, the
  service worker.
- `node scripts/offline-e2e.js`: pages from the phone's kept copies with the server gone.
- `node scripts/mecanum-sim/soccer-e2e.js`: the countdown and the together-start and stop.
