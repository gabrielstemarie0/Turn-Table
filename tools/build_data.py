import json,os,re
ms=json.load(open("matches.json")); yr=json.load(open("years_itunes.json"))
pv=json.load(open("previews.json")) if os.path.exists("previews.json") else {}
ar=json.load(open("art.json")) if os.path.exists("art.json") else {}
# Hand corrections where Apple's date is a later reissue / album date. Key: (title, first word of artist) -> release year.
OVERRIDES={("Have You Ever Seen The Rain","Creedence"):1970,("Crazy","Gnarls"):2006,("Hips Don't Lie","Shakira"):2006,("Chasing Cars","Snow"):2006,
("Lost on You","LP"):2015,("Con Calma","Daddy"):2019,("Moves Like Jagger","Maroon"):2011,("Timber","Pitbull"):2013,("Girls Like You","Maroon"):2018,
("Lucid Dreams","Juice"):2018,("Heart Attack","Demi"):2013,("I Don't Want to Miss a Thing","Aerosmith"):1998,("Eye of the Tiger","Survivor"):1982,
("Sweet Dreams","Eurythmics"):1983,("Total Eclipse of the Heart","Bonnie"):1983}
out=[];skipped=0
for m in ms:
    ys=yr.get(m["spotify_name"])
    if not isinstance(ys,list): continue
    # earliest year that at least two releases agree on (within 1 year); a lone early outlier is ignored
    y=next((c for c in ys if sum(1 for z in ys if c<=z<=c+1)>=2),(ys[0] if len(ys)==1 else None))
    if y is None or y<1950: skipped+=1; continue
    title=re.sub(r"\s+"," ",m["title"]).strip()
    y=OVERRIDES.get((title,m["artist"].split()[0]),y)
    p=pv.get(m["spotify_name"]); p=p if isinstance(p,str) and p.startswith("https://") else ""
    a=ar.get(m["spotify_name"]); a=a if isinstance(a,str) and a.startswith("https://") else ""
    out.append([title,m["artist"],y,round(m["streams"]/1e6),round(m["views"]/1e6),p,a])
# One entry per song: the same song can sit under several Spotify tracks (single, album, remix). Keep the one with the most streams.
best={}
for r in out:
    k=(r[0].lower(),r[1].lower())
    if k not in best or r[3]>best[k][3]: best[k]=r
dropped=len(out)-len(best)
out=[r for r in out if best[(r[0].lower(),r[1].lower())] is r]
print(dropped,"duplicate entries removed")
open("../data.js","w").write("// [title, artist, release year, Spotify streams (millions), YouTube views (millions), 30s preview URL, album artwork URL]\n// Streams and views: all-time totals from kworb.net, rounded. Years: Apple iTunes Search (earliest matching release).\nwindow.TURNTABLE="+json.dumps(out,ensure_ascii=False,separators=(",",":"))+";\n")
print(len(out),"songs written,",sum(1 for r in out if r[5]),"with previews,",sum(1 for r in out if r[6]),"with cover art;",skipped,"skipped (no usable year)")
