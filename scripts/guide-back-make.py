# Write scripts/guide-src/12-back.html from temp/back-tiles.json (the Show & Tell tiles, no counts)
import json, html
tiles = json.load(open("temp/back-tiles.json"))
# the user's changes to the Show & Tell tiles (2026-12-09); they survive a refresh
CHANGES = {
    "golf-ball-launcher": {"title": "Charity Tournament Golf Ball Launcher"},
    "events-and-booths": {"slug": "birthday-parties", "title": "Birthday Parties", "img": "/img/guide-back/birthday-parties.webp",
                          "alt": "Liquid nitrogen Cheetos"},  # Show & Tell science-demos/liquid-nitrogen-cheetos.avif
}
tiles = [dict(t, **CHANGES.get(t["slug"], {})) for t in tiles]
rows = "\n".join('  <figure class="mtile"><img src="%s" alt="%s" width="480" height="360" loading="eager"><figcaption>%s</figcaption></figure>'
                 % (t["img"], html.escape(t["alt"]), html.escape(t["title"])) for t in tiles)
open("scripts/guide-src/12-back.html", "w").write('''<section-meta kind="back">
<!-- The back cover: what else Maker Lab Kids teaches. The tiles are the Show & Tell page's
     (https://makerlabkids.com/showandtell/, tree.json), photo and title only, no item counts.
     Refresh: python3 -I scripts/guide-back-fetch.py (needs temp/mlk-tree.json, the page's tree.json) then scripts/guide-back-make.py. -->
<page id="back-cover" title="More from Maker Lab Kids">
<div class="back-head">
  <img class="lockup" src="/img/lockup.png" alt="Maker Lab Kids" width="300" height="99">
  <div>
    <h1>There is more to make</h1>
    <p class="sub">This robot is one of our programs. Maker Lab Kids brings hands-on STEM workshops to schools, camps, libraries and afterschool programs. Kids use real tools, do real science and go home with something they built.</p>
  </div>
</div>
<div class="mtiles">
%s
</div>
<div class="back-foot">
  <qr url="https://makerlabkids.com/catalog/flipbook">
  <p>Our catalog shows every program with its photos and its lessons for each grade. You can scan the code or visit <b class="url">makerlabkids.com/catalog</b>. Bookings and prices are at <b class="url">makerlabkids.com</b>.</p>
</div>
</page>
''' % rows)
print(len(tiles), "tiles written")
