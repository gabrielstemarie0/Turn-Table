import html,json,re,sys
SRC="/tmp/claude-0/-home-user/fcf0bef1-280d-5b38-a64c-347372be01f7/scratchpad/src/"
def rows(f):
    h=open(SRC+f,encoding="utf-8",errors="replace").read()
    out=[]
    for r in re.findall(r"<tr.*?</tr>",h,re.S):
        cells=[html.unescape(re.sub(r"<[^>]+>","",c)).strip() for c in re.findall(r"<td.*?</td>",r,re.S)]
        cells=[c for c in cells if c]
        if len(cells)>=2 and re.fullmatch(r"[\d,]+",cells[1]): out.append((cells[0],int(cells[1].replace(",",""))))
    return out
def norm(s):
    s=s.lower()
    s=re.sub(r"\(.*?\)|\[.*?\]","",s)
    s=re.sub(r"\b(ft|feat|featuring)\b\.?.*$","",s)
    s=re.sub(r"[^a-z0-9 ]"," ",s)
    return re.sub(r"\s+"," ",s).strip()
sp=rows("spotify.html"); yt=rows("yt.html")
ytn=[(norm(t),t,v) for t,v in yt]
matches=[]
for name,streams in sp:
    if " - " not in name: continue
    artist,title=name.split(" - ",1)
    a=norm(re.split(r",|&| x | and ",artist)[0]); t=norm(title)
    if len(t)<2 or not a: continue
    for n,orig,v in ytn:
        if n.startswith(a) and t in n and not re.search(r"lyric|audio|live|cover|remix|karaoke|reaction|slowed|sped|acoustic|instrumental|visualizer|performance|version",orig.lower()):
            matches.append(dict(artist=artist,title=re.sub(r"\s*\(.*?\)","",title).strip(),streams=streams,views=v,spotify_name=name,yt_name=orig)); break
json.dump(matches,open("matches.json","w"),ensure_ascii=False,indent=0)
print(len(sp),"spotify rows,",len(yt),"yt rows ->",len(matches),"matched")
for m in matches[:12]: print(f'{m["artist"]} - {m["title"]} | {m["streams"]/1e6:.0f}M streams | {m["views"]/1e6:.0f}M views')
