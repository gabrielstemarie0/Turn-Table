# One iTunes lookup per song -> release-year candidates AND a 30s preview link.
import json,os,re,time,urllib.parse,urllib.request
def norm(s): return re.sub(r"[^a-z0-9]+"," ",re.sub(r"\(.*?\)|\[.*?\]","",s.lower())).strip()
BADNAME=re.compile(r"\b(live|remix|karaoke|cover|tribute|instrumental|acoustic|demo)\b",re.I)
ms=json.load(open("matches.json"))
yf,pf="years_itunes.json","previews.json"
years=json.load(open(yf)) if os.path.exists(yf) else {}
prev=json.load(open(pf)) if os.path.exists(pf) else {}
def query(artist,title):
    primary=re.split(r",|&| x | and ",artist)[0].strip()
    url="https://itunes.apple.com/search?"+urllib.parse.urlencode({"term":f"{primary} {title}","entity":"song","limit":25})
    for wait in (0,20,60):
        time.sleep(wait)
        try: d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"turntable-builder/0.1"}),timeout=30)); break
        except Exception: d=None
    if d is None: return None
    ys=[];best=None
    for r in d.get("results",[]):
        name=r.get("trackName","")
        if norm(name)!=norm(title) or BADNAME.search(name): continue
        if norm(primary) not in norm(r.get("artistName","")): continue
        ys.append(int(r["releaseDate"][:4]))
        if r.get("previewUrl") and (best is None or r["releaseDate"]<best["releaseDate"]): best=r
    return sorted(ys),(best["previewUrl"] if best else None)
def save():
    json.dump(years,open(yf,"w")); json.dump(prev,open(pf,"w"))
todo=[m for m in ms if not (isinstance(years.get(m["spotify_name"]),list) and m["spotify_name"] in prev and prev[m["spotify_name"]]!="error")]
print(len(todo),"songs to do",flush=True)
for i,m in enumerate(todo):
    k=m["spotify_name"]; r=query(m["artist"],m["title"])
    if r is not None: years[k],prev[k]=r
    time.sleep(3.2)
    if i%5==0: save(); print(i,len(todo),flush=True)
save(); print("done",flush=True)
