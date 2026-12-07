(() => {
  // SONGS: [title, artist, year, spotifyStreams (millions), youtubeViews (millions), previewUrl, artworkUrl]
  const SONGS = (window.TURNTABLE || []).map(([title, artist, year, streams, views, preview, art]) => ({ title, artist, year, streams: streams * 1e6, views: views * 1e6, preview: preview || "", art: art || "" }));
  // cover art: a bundled copy if the page has one (window.TT_ART), otherwise Apple's artwork URL at the size asked for
  const coverSrc = (s, size = 400) => (window.TT_ART && window.TT_ART[s.title + "|" + s.artist]) || (s.art ? s.art.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`) : "");
  const ROUNDS = 5, PER_METRIC = 1000;
  const THIS_YEAR = new Date().getFullYear(), MIN_YEAR = 1950;
  const LOG_MIN = 8, LOG_SPAN = 2; // sliders run 10^8 (100M) to 10^10 (10B)
  const $ = (id) => document.getElementById(id);
  const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  // ---- scoring ----
  // Points fall off with distance as a share of each question's whole slider range, so wide ranges forgive more.
  // 1000 * (1 - share)^3: a miss of 10% of the range keeps about 73%, 25% keeps about 42%, half the range keeps about 12%.
  const EXACT_BAND = Math.log10(1.03); // streams/views within 3% of the real number count as exact
  const forgiving = (share) => Math.round(PER_METRIC * Math.pow(Math.max(0, 1 - share), 3));
  const scoreYear = (g, a) => forgiving(Math.abs(g - a) / (THIS_YEAR - MIN_YEAR));
  const scoreLog = (g, a) => forgiving(Math.max(0, Math.abs(Math.log10(g / a)) - EXACT_BAND) / LOG_SPAN);
  const fromSlider = (v) => Math.pow(10, LOG_MIN + (v / 1000) * LOG_SPAN);
  const fmt = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : Math.round(n / 1e6).toLocaleString() + "M");
  const tone = (p) => (p >= 800 ? "g" : p >= 400 ? "m" : "b");
  const dot = (p) => (p >= 800 ? "🟩" : p >= 400 ? "🟨" : "🟥");

  // ---- score tiers (cutoffs set from a simulation of casual to expert players; see the README) ----
  const MAX_SCORE = ROUNDS * PER_METRIC * 3;
  const TIERS = [
    { name: "Gold", min: 0, cls: "gold", t: "t-gold" },
    { name: "Platinum", min: 9000, cls: "plat", t: "t-plat" },
    { name: "Multi-platinum", min: 10500, cls: "mplat", t: "t-mplat" },
    { name: "Diamond", min: 12500, cls: "dia", t: "t-dia" },
    { name: "Multi-diamond", min: 14000, cls: "mdia", t: "t-mdia" },
  ];
  const tierOf = (s) => TIERS.reduce((best, t, i) => (s >= t.min ? i : best), 0);
  // each tier gets an equal fifth of the bar, and a score sits at its place inside its own tier
  const tierPos = (s) => { const i = tierOf(s), lo = TIERS[i].min, hi = i < TIERS.length - 1 ? TIERS[i + 1].min : MAX_SCORE; return (i + Math.min(1, (s - lo) / (hi - lo))) / TIERS.length; };

  // ---- picking five songs ----
  function pick(seed, skip = new Set()) {
    const r = rng(seed);
    let best = null;
    for (let tries = 0; tries < 300; tries++) {
      const idx = [...SONGS.keys()];
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      const chosen = [], artists = new Set();
      for (const i of idx) {
        if (skip.has(i)) continue;
        const a = SONGS[i].artist.toLowerCase();
        if (artists.has(a)) continue;
        artists.add(a); chosen.push(i);
        if (chosen.length === ROUNDS) break;
      }
      const ys = chosen.map((i) => SONGS[i].year);
      best = chosen;
      if (Math.max(...ys) - Math.min(...ys) >= 25) break; // want a spread of eras
    }
    return best;
  }

  // Daily songs never repeat inside a 30-day window. A day's five are picked from its date seed, skipping every song
  // used on the 30 days before it. Days up to NOREPEAT_START keep the plain pick, so a day already in play doesn't change.
  const NOREPEAT_DAYS = 30, NOREPEAT_START = new Date(2026, 11, 4);
  const keyOf = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  // Days that were already played keep exactly the songs players saw (looked up by title, so list changes can't move them).
  const PINNED = { "2026-12-4": ["BIRDS OF A FEATHER", "Livin' On A Prayer", "Wild Ones", "Clocks", "Ride"] };
  const dayMemo = new Map();
  function dailyPick(d) {
    const key = keyOf(d);
    if (!dayMemo.has(key) && PINNED[key]) {
      const idx = PINNED[key].map((t) => SONGS.findIndex((s) => s.title === t)).filter((i) => i >= 0);
      if (idx.length === ROUNDS) dayMemo.set(key, idx);
    }
    if (!dayMemo.has(key)) {
      const skip = new Set();
      if (d > NOREPEAT_START) for (let k = 1; k <= NOREPEAT_DAYS; k++) dailyPick(new Date(d.getFullYear(), d.getMonth(), d.getDate() - k)).forEach((i) => skip.add(i));
      dayMemo.set(key, pick(hash("turntable-" + key), skip));
    }
    return dayMemo.get(key);
  }

  // ---- state ----
  let mode = "daily", songs = [], results = [], round = 0, revealed = false;
  const dayState = () => store.get("tt-daily");
  function saveDaily() { if (mode === "daily") store.set("tt-daily", { day: dayKey(), results }); }

  function start(m) {
    stopAudio(); mode = m;
    const chosen = m === "daily" ? dailyPick(new Date()) : pick(Math.floor(Math.random() * 2 ** 31));
    songs = chosen.map((i) => SONGS[i]); results = []; round = 0; revealed = false;
    $("end").hidden = true; document.body.classList.remove("ending"); clearInterval(cdTimer); $("status").textContent = "";
    if (m === "daily") {
      const sv = dayState();
      if (sv && sv.day === dayKey() && Array.isArray(sv.results)) results = sv.results.slice(0, ROUNDS);
    }
    round = results.length;
    if (round >= ROUNDS) return showEnd();
    showRound(false);
  }

  const REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, REDUCED ? 0 : ms));
  function drawDots() {
    const d = $("dots"); d.innerHTML = "";
    for (let i = 0; i < ROUNDS; i++) { const e = document.createElement("i"); e.className = i < round ? "done" : i === round ? "now" : ""; d.appendChild(e); }
  }
  function showRound(animate) {
    const s = songs[round]; revealed = false;
    $("label-num").textContent = round + 1; drawDots();
    const img = $("cover-img"), src = coverSrc(s), rec = $("record");
    rec.className = "record" + (src ? " pic" : "") + (animate ? " drop" : "");
    if (animate) rec.addEventListener("animationend", () => rec.classList.remove("drop"), { once: true });
    img.hidden = !src; img.onerror = () => { img.hidden = true; rec.classList.remove("pic"); }; img.onload = () => { img.hidden = false; rec.classList.add("pic"); };
    if (src) img.src = src; else img.removeAttribute("src");
    $("arm").classList.remove("down"); setTimeout(() => $("arm").classList.add("down"), animate ? 500 : 60);
    $("round").hidden = false; $("end").hidden = true; $("reveal").hidden = true;
    $("guess-form").hidden = false;
    animId++; $("guess-form").classList.remove("revealing"); $("lock").hidden = false;
    ["year", "streams", "views"].forEach((id) => $(id).removeAttribute("tabindex"));
    document.querySelectorAll("#guess-form .pts-badge").forEach((b) => b.remove());
    offerPreview(s);
    $("progress").textContent = `Song ${round + 1} of ${ROUNDS}`;
    $("song-title").textContent = s.title; $("song-artist").textContent = s.artist;
    const y = $("year"); y.min = MIN_YEAR; y.max = THIS_YEAR; y.value = MIN_YEAR; // every slider starts at the far left
    $("streams").value = 0; $("views").value = 0; syncOutputs();
  }
  function syncOutputs() {
    $("year-out").textContent = $("year").value;
    $("streams-out").textContent = fmt(fromSlider(+$("streams").value));
    $("views-out").textContent = fmt(fromSlider(+$("views").value));
  }

  let animId = 0;
  const toSlider = (n) => Math.max(0, Math.min(1000, ((Math.log10(n) - LOG_MIN) / LOG_SPAN) * 1000));
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  function tween(input, from, to, ms, onStep) {
    return new Promise((res) => {
      if (REDUCED) { input.value = to; onStep(1); return res(); }
      const t0 = performance.now();
      const step = (now) => { const k = Math.min(1, (now - t0) / ms), e = ease(k); input.value = from + (to - from) * e; onStep(e); if (k < 1) requestAnimationFrame(step); else res(); };
      requestAnimationFrame(step);
    });
  }
  async function lock() {
    if (revealed) return; revealed = true; const my = ++animId;
    const s = songs[round];
    const g = { year: +$("year").value, streams: fromSlider(+$("streams").value), views: fromSlider(+$("views").value) };
    const pts = { year: scoreYear(g.year, s.year), streams: scoreLog(g.streams, s.streams), views: scoreLog(g.views, s.views) };
    results.push({ g, pts }); saveDaily();
    const form = $("guess-form"); form.classList.add("revealing"); $("lock").hidden = true;
    ["year", "streams", "views"].forEach((id) => $(id).setAttribute("tabindex", "-1"));
    const yr = (v) => String(Math.round(v));
    const steps = [
      ["year", g.year, s.year, +$("year").value, s.year, yr, pts.year, true],
      ["streams", g.streams, s.streams, +$("streams").value, toSlider(s.streams), fmt, pts.streams, false],
      ["views", g.views, s.views, +$("views").value, toSlider(s.views), fmt, pts.views, false],
    ];
    for (const [id, gv, av, fromS, toS, f, p, linear] of steps) {
      await tween($(id), fromS, toS, 1400, (e) => {
        if (my !== animId) return;
        const cur = linear ? gv + (av - gv) * e : Math.pow(10, Math.log10(gv) + (Math.log10(av) - Math.log10(gv)) * e);
        $(id + "-out").textContent = `${f(gv)} → ${f(cur)}`;
      });
      if (my !== animId) return;
      const b = document.createElement("span"); b.className = "pts-badge " + tone(p); b.textContent = "+" + p; $(id + "-out").after(b);
      await wait(450); if (my !== animId) return;
    }
    const rows = [["Year", g.year, s.year, pts.year], ["Spotify streams", fmt(g.streams), fmt(s.streams), pts.streams], ["YouTube views", fmt(g.views), fmt(s.views), pts.views]];
    $("reveal-rows").innerHTML = "";
    rows.forEach(([label, you, actual, p]) => {
      const tr = document.createElement("tr");
      [label, you, actual].forEach((t) => { const td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
      const td = document.createElement("td"); td.className = "pts " + tone(p); td.textContent = "+" + p; tr.appendChild(td);
      $("reveal-rows").appendChild(tr);
    });
    $("reveal").hidden = false;
    const sum = pts.year + pts.streams + pts.views, rt = $("round-total"), t0 = performance.now();
    const tick = (now) => {
      if (my !== animId) return;
      const k = REDUCED ? 1 : Math.min(1, (now - t0) / 1000);
      rt.textContent = `Song ${round + 1} total: ${Math.round(sum * (1 - Math.pow(1 - k, 3))).toLocaleString()} / ${(PER_METRIC * 3).toLocaleString()}`;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const q = encodeURIComponent(`${s.title} ${s.artist}`);
    $("listen-sp").href = "https://open.spotify.com/search/" + q;
    $("listen-yt").href = "https://www.youtube.com/results?search_query=" + q;
    $("next").textContent = round === ROUNDS - 1 ? "See results" : "Next song";
    if (!audio || audio.paused) $("arm").classList.remove("down");
  }

  const total = (r) => r.pts.year + r.pts.streams + r.pts.views;
  // A disc in the colour of a tier. Diamond and Multi-diamond get extra shine; Multi-diamond also twinkles.
  function makeDisc(t) {
    const d = document.createElement("div"); d.className = "disc " + t.cls; d.setAttribute("role", "img"); d.setAttribute("aria-label", t.name + " disc");
    d.innerHTML = '<i class="sh"></i>' + (t.cls === "mdia" ? '<i class="sp a"></i><i class="sp b"></i><i class="sp c"></i><i class="sp d"></i>' : "");
    return d;
  }
  function showReward(ti) {
    const box = $("reward"); box.innerHTML = "";
    box.append(makeDisc(TIERS[ti]));
  }
  function buildTiers() {
    const row = $("tier-row"); row.innerHTML = "";
    TIERS.forEach((t) => {
      const d = document.createElement("div"); d.className = "tier " + t.cls;
      // the range number sits inside the bar: light text on the empty part, dark text on the filled part
      const num = t.min.toLocaleString() + (t.min ? "+" : "");
      d.innerHTML = '<i><s class="lo"></s><s class="hi"></s></i><b></b>'; d.querySelector("b").textContent = t.name;
      d.querySelectorAll("s").forEach((s) => (s.textContent = num));
      row.appendChild(d);
    });
  }
  function drawTiers(score) {
    const pos = tierPos(score), cur = tierOf(score);
    [...$("tier-row").children].forEach((d, i) => {
      d.style.setProperty("--f", Math.max(0, Math.min(1, pos * TIERS.length - i)) * 100 + "%");
      d.classList.toggle("reached", i <= cur); d.classList.toggle("here", i === cur);
    });
    $("tier-you").style.left = Math.min(92, Math.max(8, pos * 100)) + "%"; // keep the bubble on screen at the ends
  }
  // ---- how today's score compares ----
  // The comparison pool is every score handed in today, topped up to POOL_MIN with seeded scores so the first player of the
  // day still gets a real number. The seeded scores come from the day's own five songs, so everyone sees the same pool and a
  // hard day gives lower ones. As real scores arrive the seeded ones fall away until none are left.
  // SCORES_API: set to a URL that answers GET ?day=Y-M-D with {"scores":[...]} and accepts POST {day, score}. Empty = no server yet.
  const POOL_MIN = 20, SCORES_API = "";
  let lastBeaten = null;
  const SKILL_MIX = [[0.15, 28, 1.1, -0.4], [0.30, 13, 0.55, 0], [0.30, 8, 0.40, 0], [0.17, 5, 0.28, 0], [0.08, 2.5, 0.15, 0]]; // share, year error, size error (powers of ten), lean
  function seedScores(daySongs, key) {
    const r = rng(hash("pool-" + key)), gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x)), out = [];
    for (let i = 0; i < POOL_MIN; i++) {
      let q = (i + 0.5) / POOL_MIN + (r() - 0.5) * 0.04, acc = 0, mix = SKILL_MIX[SKILL_MIX.length - 1];
      for (const m of SKILL_MIX) { acc += m[0]; if (q <= acc) { mix = m; break; } }
      const [, sy, sl, lean] = mix; let tot = 0;
      for (const s of daySongs) {
        tot += scoreYear(clamp(Math.round(s.year + gauss() * sy), MIN_YEAR, THIS_YEAR), s.year);
        tot += scoreLog(clamp(s.streams * Math.pow(10, gauss() * sl + lean), 1e8, 1e10), s.streams);
        tot += scoreLog(clamp(s.views * Math.pow(10, gauss() * sl * 1.15 + lean), 1e8, 1e10), s.views);
      }
      out.push(tot);
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } // so dropping some drops a fair mix
    return out;
  }
  async function todaysScores(key) {
    if (!SCORES_API) return [];
    try { const d = await (await fetch(`${SCORES_API}?day=${encodeURIComponent(key)}`)).json(); return (d.scores || []).filter((n) => Number.isFinite(n) && n >= 0 && n <= MAX_SCORE); } catch { return []; }
  }
  function submitScore(key, sum) {
    store.set("tt-sub", { day: key, score: sum });
    if (!SCORES_API) return;
    try { fetch(SCORES_API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day: key, score: sum }) }).catch(() => {}); } catch {}
  }
  const beatenPct = (sum, pool) => Math.round((100 * pool.reduce((n, s) => n + (s < sum ? 1 : s === sum ? 0.5 : 0), 0)) / pool.length);
  async function showBeaten(sum, ti) {
    const el = $("beaten"), num = $("beaten-num"); el.hidden = true; lastBeaten = null;
    if (mode !== "daily") return;
    const key = dayKey(), mine = store.get("tt-sub"), real = await todaysScores(key);
    if (mine && mine.day === key) { const i = real.indexOf(mine.score); if (i >= 0) real.splice(i, 1); } // don't compare a score with itself
    else submitScore(key, sum);
    const pool = real.concat(seedScores(songs, key).slice(0, Math.max(0, POOL_MIN - real.length)));
    const pct = beatenPct(sum, pool); lastBeaten = pct;
    el.className = "beaten " + TIERS[ti].t; el.hidden = false;
    if (REDUCED) { num.textContent = pct + "%"; return; }
    const t0 = performance.now(), dur = 2800; num.textContent = "0%";
    const step = (now) => { const k = Math.min(1, (now - t0) / dur); num.textContent = Math.round(pct * (1 - Math.pow(1 - k, 3))) + "%"; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  function showEnd() {
    stopAudio();
    $("round").hidden = true; $("end").hidden = false; $("progress").textContent = ""; document.body.classList.add("ending");
    const sum = results.reduce((a, r) => a + total(r), 0), max = ROUNDS * PER_METRIC * 3;
    const ti = tierOf(sum), title = $("end-title");
    title.className = TIERS[ti].t; // the whole line takes the disc's colour
    title.textContent = TIERS[ti].name + (mode === "daily" ? " disc collected" : " disc (practice round)");
    showReward(ti);
    showBeaten(sum, ti);
    buildTiers();
    $("end-kicker").textContent = mode === "daily" ? "Your daily score" : "Your practice score";
    if (mode === "daily") recordDaily(sum);
    startCountdown();
    const out = $("end-score");
    const finalText = () => { out.textContent = ""; out.append(sum.toLocaleString(), " "); const m = document.createElement("small"); m.textContent = "/ " + max.toLocaleString(); out.appendChild(m); };
    out.setAttribute("aria-label", `${sum.toLocaleString()} out of ${max.toLocaleString()}`);
    if (REDUCED || sum === 0) { finalText(); drawTiers(sum); }
    else {
      const t0 = performance.now(), dur = 1500;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); // ease out
        out.textContent = ""; out.append(Math.round(sum * e).toLocaleString(), " ");
        const m = document.createElement("small"); m.textContent = "/ " + max.toLocaleString(); out.appendChild(m);
        drawTiers(Math.round(sum * e));
        if (k < 1) requestAnimationFrame(step); else { finalText(); drawTiers(sum); }
      };
      drawTiers(0); requestAnimationFrame(step);
    }
    const ol = $("end-list"); ol.innerHTML = "";
    results.forEach((r, i) => {
      const li = document.createElement("li"), s = songs[i];
      const a = document.createElement("span"); a.className = "t";
      const th = coverSrc(s, 100); if (th) { const im = document.createElement("img"); im.src = th; im.alt = ""; im.onerror = () => im.remove(); a.appendChild(im); }
      const nm = document.createElement("span"); nm.textContent = `${s.title} - ${s.artist}`; a.appendChild(nm);
      const b = document.createElement("span"); b.textContent = `${dot(r.pts.year)}${dot(r.pts.streams)}${dot(r.pts.views)} ${total(r).toLocaleString()}`;
      li.append(a, b); ol.appendChild(li);
    });
  }

  $("guess-form").addEventListener("submit", (e) => { e.preventDefault(); lock(); });
  ["year", "streams", "views"].forEach((id) => $(id).addEventListener("input", syncOutputs));
  // ---- 30-second preview player on the turntable ----
  let audio = null;
  const playBtn = $("play");
  function setPlaying(on) {
    playBtn.innerHTML = on ? "&#10074;&#10074;" : "&#9654;";
    playBtn.setAttribute("aria-label", (on ? "Pause" : "Play") + " preview of " + (songs[round] ? songs[round].title : "the song"));
    $("record").classList.toggle("spinning", on); // the disc turns only while a preview plays
    $("arm").classList.toggle("down", on || !revealed); // needle stays down while you guess, and while a preview plays
  }
  function stopAudio() {
    if (audio) { audio.pause(); audio.src = ""; audio = null; }
    playBtn.hidden = true; playBtn.style.setProperty("--p", "0deg"); setPlaying(false); $("audio-note").textContent = "";
  }
  function offerPreview(s) {
    stopAudio();
    if (!s.preview) { $("audio-note").textContent = "No preview available for this song."; return; }
    playBtn.hidden = false; setPlaying(false);
    playBtn.classList.remove("pop"); void playBtn.offsetWidth; playBtn.classList.add("pop");
    $("audio-note").textContent = "Tap play on the record to hear a 30-second preview.";
  }
  playBtn.addEventListener("click", async () => {
    const s = songs[round]; if (!s || !s.preview) return;
    if (!audio) {
      const a = (audio = new Audio(s.preview));
      audio.addEventListener("timeupdate", () => { if (audio === a && audio.duration) playBtn.style.setProperty("--p", (audio.currentTime / audio.duration) * 360 + "deg"); });
      audio.addEventListener("ended", () => { if (audio !== a) return; playBtn.style.setProperty("--p", "0deg"); setPlaying(false); audio = null; });
      audio.addEventListener("error", () => { if (audio !== a) return; $("audio-note").textContent = "The preview couldn't load. Try the Spotify or YouTube buttons."; setPlaying(false); audio = null; });
    }
    if (audio.paused) { try { await audio.play(); setPlaying(true); $("audio-note").textContent = "Preview courtesy of Apple."; } catch { $("audio-note").textContent = "The preview couldn't play. Try the Spotify or YouTube buttons."; setPlaying(false); } }
    else { audio.pause(); setPlaying(false); }
  });

  // ---- countdown to the next daily + local stats ----
  let cdTimer = null;
  function startCountdown() {
    clearInterval(cdTimer);
    const el = $("countdown");
    if (mode !== "daily") { el.textContent = "Practice round: it doesn't count toward your daily"; return; }
    const tick = () => {
      const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const s = Math.max(0, Math.floor((next - now) / 1000));
      el.textContent = `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m ${String(s % 60).padStart(2, "0")}s until next daily`;
    };
    tick(); cdTimer = setInterval(tick, 1000);
  }
  const prevDayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  function recordDaily(sum) {
    const s = store.get("tt-stats") || { played: 0, total: 0, best: 0, streak: 0, bestStreak: 0, lastDay: "" };
    if (s.lastDay === dayKey()) return; // already counted today (e.g. page reloaded)
    s.played++; s.total += sum; s.best = Math.max(s.best, sum);
    s.discs = s.discs || {}; const dk = TIERS[tierOf(sum)].cls; s.discs[dk] = (s.discs[dk] || 0) + 1; // lifetime disc tally
    s.streak = s.lastDay === prevDayKey() ? s.streak + 1 : 1; s.bestStreak = Math.max(s.bestStreak, s.streak); s.lastDay = dayKey();
    store.set("tt-stats", s);
  }
  function showStats() {
    const s = store.get("tt-stats") || { played: 0, total: 0, best: 0, streak: 0, bestStreak: 0 };
    const rows = [["Daily games played", s.played], ["Average score", s.played ? Math.round(s.total / s.played).toLocaleString() : "-"], ["Best score", s.best ? s.best.toLocaleString() : "-"], ["Current streak", s.streak + (s.streak === 1 ? " day" : " days")], ["Best streak", s.bestStreak + (s.bestStreak === 1 ? " day" : " days")]];
    const dl = $("stats-list"); dl.innerHTML = "";
    rows.forEach(([k, v]) => { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; dl.append(dt, dd); });
    const shelf = $("disc-shelf"); shelf.innerHTML = "";
    TIERS.forEach((t) => {
      const n = (s.discs && s.discs[t.cls]) || 0, slot = document.createElement("div"); slot.className = "slot" + (n ? "" : " none");
      const cnt = document.createElement("b"); cnt.textContent = "×" + n;
      const nm = document.createElement("small"); nm.textContent = t.name;
      slot.append(makeDisc(t), cnt, nm); shelf.appendChild(slot);
    });
    $("stats").showModal();
  }

  let turning = false;
  $("next").addEventListener("click", async () => {
    if (turning) return; turning = true; stopAudio();
    if (round + 1 >= ROUNDS) { round++; turning = false; return showEnd(); }
    $("platter").classList.add("turning"); $("record").classList.remove("drop", "spinning"); $("record").classList.add("eject");
    await wait(450); round++; showRound(true);
    await wait(500); $("platter").classList.remove("turning"); turning = false;
  });
  $("open-breakdown").addEventListener("click", () => $("breakdown").showModal());
  $("open-stats").addEventListener("click", showStats);
  $("share").addEventListener("click", async () => {
    const sum = results.reduce((a, r) => a + total(r), 0), max = ROUNDS * PER_METRIC * 3;
    const text = `Turn Table ${mode === "daily" ? dayKey() : "(practice)"} ${sum.toLocaleString()}/${max.toLocaleString()} · ${TIERS[tierOf(sum)].name}${lastBeaten != null ? ` · beat ${lastBeaten}% of today's scores` : ""}\n` +
      results.map((r) => dot(r.pts.year) + dot(r.pts.streams) + dot(r.pts.views)).join("\n") + "\nthedailystation.com/turntable";
    try { await navigator.clipboard.writeText(text); $("status").textContent = "Copied!"; } catch { $("status").textContent = text; }
  });

  if (SONGS.length < ROUNDS) { $("progress").textContent = "No songs are loaded yet."; return; }
  // one-time reset: clears saved daily progress once per player so everyone replays with the new design (same songs)
  const RESET = "2026-12-04-songs";
  if (store.get("tt-reset") !== RESET) { try { localStorage.removeItem("tt-daily"); } catch {} store.set("tt-reset", RESET); }
  start("daily");
})();
