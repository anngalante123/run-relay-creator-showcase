# Run Relay Creator Showcase — Handoff

A TikTok-style vertical reel feed that showcases real local creators at real local businesses. Built to be sent in outbound marketing emails to prospective local-business customers. Everything autoplays inline, is semantically searchable, and always surfaces the "get featured for free" offer.

**Live URL:** `https://run-relay-creator-showcase.vercel.app`
**Production deploy:** Vercel, project `run-relay-creator-showcase` in the `ringfire` team
**Primary file:** `index.html` (single-file SPA, ~2,000 lines, ~76 KB)

---

## What's in the box

```
run-relay-creator-showcase/
├── index.html              # The whole app (markup + CSS + JS)
├── api/
│   └── search.js           # Vercel serverless function (Gemini embedding search)
├── embeddings.json         # Pre-computed 3072-dim vectors, one per reel (~3.4 MB)
├── reel_texts.json         # Source text used to generate embeddings
├── videos/                 # 59 MP4 files, 540p / CRF 28 / faststart (~238 MB total)
├── thumbs/                 # 59 matching JPG posters
├── .vercel/                # Vercel project linking (don't hand-edit)
└── .env.local              # GEMINI_API_KEY for local dev
```

Vercel env var required in prod: **`GEMINI_API_KEY`**.

---

## Features delivered

### Content & media
- **59 inline MP4 reels** (filtered from 81 total — only ones with a downloaded MP4 are shown so every slide autoplays)
- Each video: 540p max, H.264 / AAC, `+faststart`, ~4 MB average, 13 MB worst case. Transcoded from the 585 MB Instagram originals (60% size cut).
- Matching JPG posters so the first frame shows before the video buffers
- Category filter: Food & Drink, Beauty, Experience, Fitness, Fashion, Product, Places, Pet
- City filter: All Cities / PGH / Tampa (hidden on ≤899px)

### Search (semantic, not keyword)
- **Gemini Embedding 2 Preview** (`gemini-embedding-2-preview`, 3072-dim). The model Theo recommended.
- Query → `/api/search?q=...` → Google embedding API → cosine similarity against cached vectors → top 12 results
- Results reorder in the DOM so scrolling down = walking the ranked list in order
- Playful loading state: rotating messages (`Reading the vibes…`, `Matching 59 reels…`, `Ranking by relevance…`, `Pulling your best matches…`, `Almost there…`) on a shimmering purple pill with bouncing lime dots
- Enter key, click icon, or paste-and-enter all fire it

### Product-delight touches
- **Floating CTA chip** on every reel (top-center): pulsing purple pill `Your first is free →` with animated lime dot — links to pricing with UTMs
- **Tap-to-unmute** on videos, with a `Tap for sound` hint overlay
- **Back-to-start breadcrumb** (top-right, lime pill) on every reel and the outro slide
- **Progress dots** on the right edge, one per visible slide
- **Tiles pop** when tapped — lime flash, brief scale animation, then scroll-to-first-reel

### Intro slide
- Relay logo (top-left, always visible)
- Headline: `WATCH REAL CREATORS AT REAL LOCAL BUSINESSES.`
- Value promise row: `1 Reel or TikTok · 3 photos · 1 review · $99 value, free`
- Social-proof chip: `4.8★ avg · First match in 48hrs`
- Search input with dynamic placeholder (shorter on narrow phones)
- Category tiles: Restaurants, Salons & Spas, Gyms & Studios, Events, Boutiques, Shops
- Primary CTA: `Get featured for free →` (links to pricing page with UTM)

### Final CTA slide (outro)
Aligned to the pricing page voice:
- Headline: **`YOUR FIRST CREATOR FEATURE IS FREE.`** ("FREE" highlighted in lime)
- Hero: `We're so sure you'll love it, we're giving it away. And if you don't, you keep everything anyway.`
- Detail: `A vetted local creator visits your business, posts a Reel, Stories, and a Google review. You keep the photos.`
- Primary button: **`Get featured for free →`** → `/pricing?utm_source=creator-showcase&utm_medium=outbound&utm_campaign=get-featured-outro`
- Secondary button: **`Schedule a call`** → same pricing page with UTM `schedule-call`
- Trust line: `Card on file · Cancel anytime · Keep everything`

### Mobile optimization (≤430px)
- `justify-content: flex-start` on intro (fixes content overflowing behind the Relay chip)
- 110px top padding clears the Relay chip
- Headline `clamp(24px, 7.5vw, 30px)` — reads punchy, doesn't overflow
- Search input `font-size: 14px` (prevents iOS zoom-on-focus at 16px)
- 2-col tile grid instead of 3-col at narrow widths
- Placeholder swaps to `Describe your business` (short form) so it doesn't truncate

---

## Brand tokens

```css
:root {
  --purple: #AB35EE;        /* primary, matches logo SVG */
  --purple-deep: #9525D6;
  --lime: #D4FF3D;          /* accent, highlight, CTA */
  --ink: #0A0A0A;           /* text + dark pills */
  --cream: #FAF8F3;         /* page background off-purple */
  --paper: #FFFFFF;
}
```

Fonts loaded from Google Fonts:
- **Unbounded** (display, headline)
- **DM Sans** (body, buttons, labels)

Logo SVG (inline, fill `white` or `#AB35EE` depending on background):
```
/Users/annamariegalante/Downloads/Relay Logo_Square.svg
```

---

## UTM tracking on all outbound links

Every link to the pricing page carries a surface-specific UTM so conversion can be attributed:

| Surface | Campaign |
|---|---|
| Intro `Get featured for free` button | `get-featured` |
| Floating chip on reels | `get-featured-chip` |
| Outro primary button | `get-featured-outro` |
| Outro secondary (Schedule a call) | `schedule-call` |

Base URL: `https://www.run-relay.com/pricing?utm_source=creator-showcase&utm_medium=outbound&utm_campaign=<campaign>`

---

## The serverless API — `api/search.js`

```js
const fs = require('fs');
const path = require('path');

let embeddingsCache = null;

function loadEmbeddings() {
  if (embeddingsCache) return embeddingsCache;
  const raw = fs.readFileSync(path.join(__dirname, '..', 'embeddings.json'), 'utf8');
  embeddingsCache = JSON.parse(raw);
  return embeddingsCache;
}

function cosine(a, b) {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const query = req.query.q || '';
  if (!query.trim()) return res.status(400).json({ error: 'Missing ?q= parameter' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'GEMINI_API_KEY not configured' });

  try {
    const embedRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2-preview:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/gemini-embedding-2-preview',
          content: { parts: [{ text: query }] }
        })
      }
    );

    const embedData = await embedRes.json();
    if (!embedData.embedding) {
      return res.status(500).json({ error: 'Embedding failed', detail: embedData });
    }

    const queryVec = embedData.embedding.values;
    const reels = loadEmbeddings();

    const scored = reels
      .filter(r => r.embedding && r.embedding.length > 0)
      .map(r => ({
        slug: r.slug,
        creator: r.creator,
        business: r.business,
        city: r.city,
        category: r.category,
        url: r.url,
        score: cosine(queryVec, r.embedding)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    return res.status(200).json({ query, results: scored });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
```

---

## Key JavaScript in `index.html`

### The reel data array
`REELS` is a flat JS array near the top of the `<script>` block. Each entry:
```js
{ creator: "...", business: "...", city: "Pittsburgh"|"Tampa", category: "food|beauty|...", url: "https://www.instagram.com/reel/<slug>/" }
```

### The MP4 inventory filter
```js
const MP4_SLUGS = new Set(['DO9olsaDn4r', ...]);  // 59 slugs
const VISIBLE_REELS = REELS.filter(r => MP4_SLUGS.has(getSlug(r.url)));
```
Only reels with a matching MP4 file are rendered. Adding new reels requires adding both (a) the entry to `REELS` and (b) the slug to `MP4_SLUGS` after downloading the MP4 + thumb.

### Bulletproof autoplay
```js
function handleVideoPlayback(slide, playing) {
  const video = slide.querySelector('.reel-video');
  if (!video) return;
  if (playing) {
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';
    if (video.readyState === 0) { try { video.load(); } catch(e) {} }
    const tryPlay = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
    tryPlay();
    video.addEventListener('loadedmetadata', tryPlay, { once: true });
    video.addEventListener('canplay', tryPlay, { once: true });
  } else {
    video.pause();
  }
}
```
Triple-retry covers iOS Safari's three autoplay blocking paths. Always `muted` + `playsinline` at the property level (attributes alone are not enough on iOS).

### IntersectionObserver drives everything
```js
const io = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    const slide = entry.target;
    const i = slideEls.indexOf(slide);
    if (entry.isIntersecting && entry.intersectionRatio > 0.5) {
      setActive(i);
      handleVideoPlayback(slide, true);
    } else {
      handleVideoPlayback(slide, false);
    }
    // preload active slide + 1 neighbor in each direction
    if (entry.isIntersecting) {
      [-1, 0, 1].forEach(offset => {
        const neighbor = slideEls[i + offset];
        const vid = neighbor?.querySelector('.reel-video');
        if (vid) vid.preload = 'auto';
      });
    }
  });
}, { root: feed, threshold: [0.5], rootMargin: '0px' });
slideEls.forEach(s => io.observe(s));
```

### Search handler (DOM reorder by rank)
```js
async function doSearch(query) {
  if (!query.trim()) return;
  searchBtn.style.display = 'none';
  searchInput.style.visibility = 'hidden';
  searchLoading.style.display = '';
  searchInput.disabled = true;
  cycleSearchLoadingMsg();

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    if (data.results && data.results.length) {
      const matchSlugs = new Set(data.results.map(r => r.slug));
      activeCategory = 'all';
      activeCity = 'all';
      // reset filter UI...
      const visibleReels = [];
      slideEls.forEach(s => {
        if (s.dataset.type === 'intro' || s.dataset.type === 'cta') { s.style.display = ''; return; }
        const slug = getSlug(s.dataset.url);
        const match = matchSlugs.has(slug);
        s.style.display = match ? '' : 'none';
        if (match) visibleReels.push(s);
      });

      // sort visibleReels by rank
      const rankedSlugs = data.results.map(r => r.slug);
      visibleReels.sort((a, b) =>
        rankedSlugs.indexOf(getSlug(a.dataset.url)) -
        rankedSlugs.indexOf(getSlug(b.dataset.url))
      );

      // reorder DOM so scroll walks the ranking
      const ctaEl = feed.querySelector('.slide.cta');
      visibleReels.forEach(r => feed.insertBefore(r, ctaEl));

      // scroll to top result, disabling scroll-snap briefly
      setTimeout(() => {
        feed.style.scrollSnapType = 'none';
        visibleReels[0].scrollIntoView({ behavior: 'auto', block: 'start' });
        setTimeout(() => { feed.style.scrollSnapType = 'y mandatory'; }, 100);
      }, 80);
    }
  } catch (err) { console.error(err); }
  finally {
    stopSearchLoadingMsg();
    searchBtn.style.display = '';
    searchInput.style.visibility = '';
    searchLoading.style.display = 'none';
    searchInput.disabled = false;
  }
}
```

### Window keydown hijack exclusion
Don't intercept keys while user is typing — this was the space-bar bug:
```js
window.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable) return;
  if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
    e.preventDefault(); nextSlide();
  } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
    e.preventDefault(); prevSlide();
  }
  // ...
});
```

---

## Deployment

```bash
# from run-relay-creator-showcase/ directory
vercel --prod --yes
```

Env var on Vercel project:
- `GEMINI_API_KEY` — Google AI Studio key with access to `gemini-embedding-2-preview`

Cache busting: append `?v=<anything>` to the URL to force-fetch. Vercel edges cache for ~60s.

---

## Adding new reels

1. Append the reel entry to `REELS` array in `index.html` (near line 1300). Categories: `food|beauty|experience|fitness|fashion|product|places|pet`. City: `"Pittsburgh"` or `"Tampa"`.
2. Download the MP4:
   - Run the Apify Instagram Reels Downloader actor with the new reel URL(s). Export JSON.
   - In the JSON, the video URL is at `result.medias[0].url` (progressive MP4, not the DASH variant).
   - Download with a desktop User-Agent:
     ```bash
     curl -sfL -A "Mozilla/5.0 ..." -o videos/<slug>.mp4 "<video_url>"
     curl -sfL -A "Mozilla/5.0 ..." -o thumbs/<slug>.jpg "<thumbnail_url>"
     ```
3. Transcode for the web (dramatic size reduction, plays fast on mobile):
   ```bash
   ffmpeg -y -i videos/<slug>.mp4 \
     -vf "scale='min(540,iw)':-2" \
     -c:v libx264 -preset veryfast -crf 28 -maxrate 1200k -bufsize 2400k \
     -c:a aac -b:a 80k \
     -movflags +faststart \
     videos/<slug>_x.mp4 && mv videos/<slug>_x.mp4 videos/<slug>.mp4
   ```
4. Add the slug to `MP4_SLUGS` set in `index.html`.
5. Regenerate embeddings (optional — only needed if you want the new reel to be searchable):
   - Build a text blob: `"{category} · {business} · {city} · {creator} · {description}"`
   - Call Gemini embedding API with the text
   - Append `{slug, creator, business, city, category, url, embedding}` to `embeddings.json`
6. `vercel --prod --yes`

---

## Session changelog (what got fixed and why)

**Root-cause bugs**
- JS crash from dead DOM references (`industryGrid`, `suggestionChips`) — broke every button and autoplay until fixed
- Space bar couldn't be typed in search — window-level keydown handler was hijacking space for `nextSlide()`; fixed by ignoring input/textarea targets
- Videos "took forever to load" — 585 MB of unnecessary 1080p originals; transcoded to 238 MB (540p / CRF 28 / faststart)
- Relay logo overlapped headline on narrow phones — `justify-content: center` was pushing centered content upward past the top padding; switched to `flex-start` with 110px top padding
- Search placeholder truncated on mobile — added viewport-aware placeholder swap in JS
- Search results jumped mid-feed after query — the rank order existed only in JS; DOM was still original order. Now DOM is re-sorted before scrolling to top result.

**Copy / positioning updates**
- Value promise matches pricing-page deliverables: `1 Reel or TikTok · 3 photos · 1 review · $99 value, free`
- Social proof: `4.8★ avg · First match in 48hrs`
- Floating chip: `Your first is free →` (was a muddled "Your business here?" question)
- Outro aligned to pricing voice: `YOUR FIRST CREATOR FEATURE IS FREE.` + "we're so sure you'll love it" hero line + `Card on file · Cancel anytime · Keep everything` trust
- Secondary CTA: `Schedule a call` (was `Or email us`)
- Tile labels: industry-speak (`Restaurants · Salons & Spas · Gyms & Studios · Events · Boutiques · Shops`) rather than abstract (`Food · Beauty · Fitness · Events · Fashion · Product`)

**UX polish**
- Loading state during search: shimmering purple pill with rotating messages and bouncing lime dots
- Tiles pop on tap instead of sticking to a "selected" lime state
- Filter bar anchored left on mobile, offset from city toggle on desktop — no more overlap
- Back-to-start breadcrumb on reel slides AND the outro CTA slide
- `Tap for sound` hint on every video

---

## The actual HTML

Full source is at `/Users/annamariegalante/run-relay-creator-showcase/index.html` (~76 KB, ~2,000 lines). It is a single-file SPA: one `<style>` block, one `<body>` with `<main class="feed">` and `<section class="slide">` children, and one `<script>` block at the bottom.

**To use on the main Relay site:**

Option A — mount under a subpath (recommended, cleanest):
- Put the `run-relay-creator-showcase/` folder under a subdomain like `see.run-relay.com` and point it at the Vercel deployment. Outbound emails link to `see.run-relay.com`. Keeps the showcase isolated and easy to iterate.

Option B — embed the full-page experience in an iframe on the main site:
```html
<iframe src="https://run-relay-creator-showcase.vercel.app"
        style="width:100%; height:100vh; border:0;" allow="autoplay"></iframe>
```

Option C — port the HTML into the main site's framework:
- The entire app is self-contained; no external JS dependencies except Google Fonts and the Instagram embed script.
- `/api/search.js` needs Node 20+ runtime on Vercel (or equivalent) and the `GEMINI_API_KEY` env var.
- `embeddings.json` is the only large data dependency (3.4 MB). Store it in the deployment or behind an edge cache.

Copy the full contents of `index.html` to grab the markup, CSS, and JS wholesale.

---

## Contact points to keep in sync

- **Pricing page** at `run-relay.com/pricing` — showcase copy mirrors this page's offer. If pricing changes, update the value promise line and the outro CTA slide.
- **Gemini API key** — rotate in Vercel env vars; no code change needed.
- **Apify Instagram Reels Downloader** — original source for new MP4s. URLs expire, so download on the same day.
