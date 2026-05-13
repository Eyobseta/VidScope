# VidScope v2.0 — YouTube Sidebar Intelligence

> **YouTube video intelligence panel injected directly into the YouTube sidebar.**  
> No popup, no clicks — just open any YouTube video and see the analysis instantly.

---

## ✨ What's New in v2.0

- **Sidebar Injection** — VidScope now lives **inside YouTube's recommendation sidebar** (right side of video player)
- **Always Visible** — No need to click an extension icon — analysis appears automatically when you load a video
- **Collapsible** — Click the **−** button to collapse the panel if you want more space
- **Zero Setup** — Your API key is baked in, works immediately after installation

---

## 🎯 Features

| Feature | Description |
|---|---|
| **Engagement Rate** | (Likes + Comments) / Views × 100 |
| **Revenue Estimate** | Views/1000 × niche CPM range (local config, no paid API) |
| **Viral Score** | Video views vs channel average (outlier detection) |
| **Niche Score** | Weighted: engagement (40%) + trend (40%) + CPM (20%) |
| **Keyword Extraction** | Client-side NLP — no external services |
| **Channel Snapshot** | Avg views, subscribers, post frequency, best video |
| **Trend** | Views per day since upload |

---

## 🚀 Installation

### 1. Unzip the extension
Extract `vidscope-extension.zip` to a folder on your computer.

### 2. Load into Chrome
1. Open Chrome
2. Go to `chrome://extensions/`
3. Toggle **Developer Mode** ON (top right corner)
4. Click **Load unpacked**
5. Select the extracted `vidscope/` folder

### 3. Done!
Navigate to any YouTube video — VidScope will appear at the top of the recommendations sidebar automatically.

---

## 🎨 How It Looks

```
YouTube Video Page Layout:

┌────────────────────────────┬─────────────────────┐
│                            │  ◈ VidScope         │ ← Injected here!
│   [Video Player]           │  ┌───────────────┐  │
│                            │  │ Engagement    │  │
│   [Title & Stats]          │  │ Revenue Est   │  │
│                            │  │ Viral Score   │  │
│   [Description]            │  │ Niche Score   │  │
│                            │  │ Keywords      │  │
│   [Comments]               │  │ Channel Info  │  │
│                            │  └───────────────┘  │
│                            │                     │
│                            │  [Recommendations]  │
└────────────────────────────┴─────────────────────┘
```

---

## 🔧 Tech Stack (Zero Budget)

- **HTML + CSS + JavaScript** — No frameworks
- **Chrome Manifest V3** — Modern extension architecture
- **YouTube Data API v3** — Free tier (10,000 units/day)
- **Content Script Injection** — Runs directly in YouTube's DOM
- **No backend** — All computation happens in your browser
- **No login** — No user tracking or data collection

---

## 📊 Algorithms

```javascript
Engagement Rate  = (Likes + Comments) / Views × 100
Revenue Estimate = Views / 1000 × CPM range
Outlier Score    = Video Views / Channel Avg Views
Trend Score      = Views / Days Since Upload
Niche Score      = (E × 0.4) + (T × 0.4) + (CPM × 0.2)
```

### CPM Ranges (local static config)

| Niche | CPM Min | CPM Max |
|---|---|---|
| Finance | $8 | $25 |
| Tech | $5 | $15 |
| Education | $4 | $12 |
| Gaming | $2 | $8 |
| Entertainment | $1 | $5 |
| Beauty | $3 | $10 |
| Fitness | $3 | $9 |
| Food | $2 | $7 |
| Travel | $3 | $10 |
| News | $4 | $12 |

---

## 🔐 Privacy

- ✅ No user accounts or login
- ✅ No personal data collected or stored
- ✅ API key stored locally in `chrome.storage.local`
- ✅ All computation runs in your browser
- ✅ No external tracking or analytics

---

## 🛠 Troubleshooting

### Panel doesn't appear?
1. Make sure you're on a YouTube **watch** page (URL contains `/watch?v=`)
2. Refresh the page
3. Check `chrome://extensions/` — make sure VidScope is enabled

### API errors?
The extension comes with a pre-configured API key. If you hit rate limits (10,000 units/day on free tier), you can:
1. Get your own free API key from [Google Cloud Console](https://console.developers.google.com/)
2. Open Chrome DevTools → Console
3. Run: `chrome.storage.local.set({apiKey: "YOUR_KEY_HERE"})`

### Panel taking too long to load?
The YouTube Data API fetches:
- Video stats (1 call)
- Channel info (1 call)
- Recent videos (2 calls)

First load takes 2-4 seconds. Subsequent videos are faster since the channel data is cached.

---

## 📦 Project Structure

```
vidscope/
├── manifest.json          ← Extension config
├── src/
│   └── content.js         ← Main logic + UI injection
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

---

## 🗺 Roadmap

- [x] Phase 1: Sidebar injection, all core metrics
- [x] Phase 2: Keyword extraction, niche scoring, viral detection
- [ ] Phase 3: Historical trend charts (views over time)
- [ ] Phase 4: Competitor comparison (side-by-side channel analysis)
- [ ] Phase 5: Chrome Web Store publish

---

## 📜 License

MIT License — Free to use, modify, and distribute.

---

*VidScope v1.0 · Free Forever · Privacy-First · Zero Backend*
