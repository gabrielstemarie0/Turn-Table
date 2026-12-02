# Turn Table

A daily music guessing game on a turntable. Five songs a day: guess each song's **release year**, **Spotify streams** and **YouTube views**. Each question is worth up to 1,000 points (15,000 a day) and the score drops with how far off you are, measured as a share of the slider's range. At any point you can tap the play button in the centre of the record to hear a 30-second preview, and the album cover sits beside the turntable as a picture-disc.

Plain HTML, CSS and JavaScript. No build step.

## Deploy (Cloudflare Pages)
- Framework preset: None
- Build command: (empty)
- Build output directory: `/`

## Data
`data.js` holds the songs: `[title, artist, year, Spotify streams (millions), YouTube views (millions), preview URL]`.

- Streams and views: all-time totals from [kworb.net](https://kworb.net) (Spotify and YouTube top lists), matched by title and artist. They are snapshots and grow every day, so refresh every few months.
- Release years and 30-second previews: Apple's iTunes Search API. A year counts only when at least two releases agree on it.
- Previews are courtesy of Apple.

### Rebuilding or growing the song list
Scripts live in `tools/` (Python 3, standard library only). Download the two kworb pages (`spotify/songs.html`, `youtube/topvideos.html`) into the folder set at the top of `tools/match.py`, then:

```
python3 tools/match.py        # songs that appear in both lists -> matches.json
python3 tools/enrich.py       # looks up year + preview for each (about 8 s per song, resumable)
python3 tools/build_data.py   # writes data.js from the results
```

`build_data.py` has an `OVERRIDES` table for hand-corrected years.

## Scoring
Each of the three questions: `1000 * (1 - miss / range)^3`. Year range is 1950 to now; streams and views run 100M to 10B on a log scale, and anything within 3% counts as exact. `EXACT_BAND` and the exponent are at the top of `game.js`.
