# One iTunes lookup per song -> release-year candidates AND a 30s preview link.
import json,os,re,time,urllib.parse,urllib.request
def norm(s): return re.sub(r"[^a-z0-9]+"," ",re.sub(r"\(.*?\)|\[.*?\]","",s.lower())).strip()
BADNAME=re.compile(r"\b(live|remix|karaoke|cover|tribute|instrumental|acoustic|demo)\b",re.I)
ms=json.load(open("matches.json"))
yf,pf,af="years_itunes.json","previews.json","art.json"
years=json.load(open(yf)) if os.path.exists(yf) else {}
prev=json.load(open(pf)) if os.path.exists(pf) else {}
art=json.load(open(af)) if os.path.exists(af) else {}
def query(artist,title):
    primary=re.split(r",|&| x | and ",artist)[0].strip()
    url="https://itunes.apple.com/search?"+urllib.parse.urlencode({"term":f"{primary} {title}","entity":"song","limit":25})
    for wait in (0,20,60):
        time.sleep(wait)
        try: d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"turntable-builder/0.1"}),timeout=30)); break
        except Exception: d=None
    if d is None: return None
    ys=[];best=None;first=None
    for r in d.get("results",[]):
        name=r.get("trackName","")
        if norm(name)!=norm(title) or BADNAME.search(name): continue
        if norm(primary) not in norm(r.get("artistName","")): continue
        ys.append(int(r["releaseDate"][:4]))
        if r.get("artworkUrl100") and (first is None or r["releaseDate"]<first["releaseDate"]): first=r
        if r.get("previewUrl") and (best is None or r["releaseDate"]<best["releaseDate"]): best=r
    return sorted(ys),(best["previewUrl"] if best else None),(first["artworkUrl100"] if first else None)
def save():
    json.dump(years,open(yf,"w")); json.dump(prev,open(pf,"w")); json.dump(art,open(af,"w"))
need=lambda m: not (isinstance(years.get(m["spotify_name"]),list) and m["spotify_name"] in prev and prev[m["spotify_name"]]!="error" and m["spotify_name"] in art)
todo=[m for m in ms if need(m)]
todo.sort(key=lambda m: 0 if isinstance(years.get(m["spotify_name"]),list) else 1)  # pool songs first (stable sort keeps popularity order)
print(len(todo),"songs to do",flush=True)
for i,m in enumerate(todo):
    k=m["spotify_name"]; r=query(m["artist"],m["title"])
    if r is not None: years[k],prev[k],art[k]=r
    time.sleep(3.2)
    if i%5==0: save(); print(i,len(todo),flush=True)
save(); print("done",flush=True)
