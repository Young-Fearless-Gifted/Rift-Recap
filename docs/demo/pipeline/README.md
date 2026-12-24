# Demo video pipeline

Builds three cuts of the same walkthrough, from one shot list:

| Cut | Length | File | Covers |
| --- | --- | --- | --- |
| `full` | ~2:00 | `rift-recap-demo.mp4` | every post and eight commands, full captions |
| `short` | ~1:00 | `rift-recap-demo-60s.mp4` | the story beats plus five commands |
| `teaser` | ~0:28 | `rift-recap-demo-30s.mp4` | report, card, recap, two commands, awards |

Each also gets a `-720p` copy at roughly half the size.

**Nothing here invents a message.** It reads what `npm run preview` writes into
`preview/` and renders it with a reconstruction of Discord's dark theme, so the
messages in the video are exactly what Discord is sent. `*.picture.json` is a message
that is a picture, with the PNG beside it, and `*.container.json` is one in words. The
item, rune and spell icons are the bot's own uploaded application emoji, loaded from
Discord's emoji CDN — the same assets the real messages use. The players and their
numbers are made up, in `web/lib/sampleViews.ts`.

It is a reconstruction of the Discord client, not a screen recording of it. That is
the trade: it needs no screen-recording permission, covers surfaces that have never
fired live (a pentakill, the year in review), and reruns identically after a
restyle.

## Rebuilding

```bash
npm run preview                      # refresh preview/ from current code
cd docs/demo/pipeline
npm init -y && npm install playwright && npx playwright install chromium
node build.js                        # preview JSON -> demo.html

node record.js full   && ./encode.sh full   ..
node record.js short  && ./encode.sh short  ..
node record.js teaser && ./encode.sh teaser ..
```

`record.js` writes `video/<cut>/marks.json` alongside the webm: `head` is the moment
the opening title card went up, `tail` the last frame of the closing card. `encode.sh`
reads those, so the image warm-up at the start and the flash of chat at the end are
cut exactly, with no hand-tuned offsets.

`node shot.js <surface> [...]` renders any surface to `shot.png` for a still, and its
last message alone to `message.png` — that is where the README screenshot comes from.

## Files

| File | Does |
| --- | --- |
| `cards.js` | Components V2 JSON (types 1, 2, 3, 9, 10, 11, 12, 14, 17, 24) → DOM, plus the Discord markdown subset the bot emits |
| `styles.css` | Discord dark theme, title cards, lower-third captions |
| `build.js` | reads every message in `preview/`, emits `demo.html` with a `window.D` driver API |
| `record.js` | the shot list: `CUTS` holds the three cuts' timings and scene selection, `CMD` the per-command caption and surface |
| `encode.sh` | `./encode.sh <cut> [outdir]` — trims on `marks.json`, adds fades, encodes H.264 at 1600x900 and 720p |
| `shot.js` | one-off PNG of any surface |

To retime a cut, edit its entry in `CUTS` at the top of `record.js` — `intro`,
`report`, `alerts`, `recap`, `commands`, `awards` and `outro` are all per-cut, and
`captions: false` drops the lower thirds entirely. A cut with `capLead: 0` shows each
caption as its card lands rather than ahead of it, which is what keeps the 30s cut
legible. If you add a surface to `scripts/preview.ts` it appears in `demo.html`
automatically, but still needs a beat adding to `record.js`.
