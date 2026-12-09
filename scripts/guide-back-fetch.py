# Download the Show & Tell tile photos (480 px webp) for the guide's back cover; write temp/back-tiles.json
import json, urllib.request, urllib.parse, os
t = json.load(open("temp/mlk-tree.json"))["tree"]
kids = {c["slug"]: c for c in t["children"]}
order = t["childOrder"] + [s for s in kids if s not in t["childOrder"]]
out = []
for slug in order:
    c = kids[slug]; cv = c.get("coverItem")
    if not cv: print("no cover", slug); continue
    url = "https://makerlabkids.com/showandtell/thumbs/480/" + urllib.parse.quote(cv["path"]) + ".webp?v=" + cv["v"]
    dst = "img/guide-back/%s.webp" % slug
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    open(dst, "wb").write(urllib.request.urlopen(req, timeout=20).read())
    out.append({"slug": slug, "title": c["title"], "img": "/" + dst, "alt": cv.get("caption") or cv.get("alt") or c["title"]})
json.dump(out, open("temp/back-tiles.json", "w"), indent=1)
print(len(out), "tiles")
