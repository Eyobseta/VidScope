// VidScope Content Script v2.1 - UPDATED FOR CURRENT YOUTUBE
// Injects the VidScope analysis panel directly into YouTube's sidebar

const API_BASE = "https://www.googleapis.com/youtube/v3";
const DEFAULT_API_KEY = "AIzaSyCt654ZlHq3NLgzf4H0vl2q7iYtlgkltqE";

const CPM_RANGES = {
  finance:       { min: 8,  max: 25 },
  tech:          { min: 5,  max: 15 },
  education:     { min: 4,  max: 12 },
  gaming:        { min: 2,  max: 8  },
  entertainment: { min: 1,  max: 5  },
  beauty:        { min: 3,  max: 10 },
  fitness:       { min: 3,  max: 9  },
  food:          { min: 2,  max: 7  },
  travel:        { min: 3,  max: 10 },
  news:          { min: 4,  max: 12 },
  default:       { min: 2,  max: 6  },
};

const NICHE_KEYWORDS = {
  finance:       ["stock","invest","crypto","bitcoin","money","finance","trading","portfolio","dividend","etf","forex"],
  tech:          ["programming","code","developer","software","hardware","ai","machine learning","gadget","smartphone","laptop","tutorial"],
  gaming:        ["gaming","gameplay","walkthrough","esports","twitch","steam","playstation","xbox","nintendo","game"],
  beauty:        ["makeup","skincare","beauty","haul","foundation","lipstick","eyeshadow","moisturizer"],
  fitness:       ["workout","exercise","gym","fitness","yoga","running","cardio","diet","weight loss","muscle"],
  food:          ["recipe","cooking","food","restaurant","baking","vegan","keto","meal","chef","cuisine"],
  travel:        ["travel","destination","hotel","flight","trip","vacation","explore","adventure"],
  education:     ["learn","explain","how to","science","history","math","physics","chemistry","biology","lecture"],
  entertainment: ["funny","comedy","prank","reaction","challenge","celebrity","music","dance"],
  news:          ["news","breaking","politics","government","election","president","economy","report"],
};

// ─── Algorithms ───────────────────────────────────────────────────────────────

function classifyNiche(title, desc, tags) {
  const text = `${title} ${desc} ${(tags||[]).join(" ")}`.toLowerCase();
  const scores = {};
  for (const [n, kws] of Object.entries(NICHE_KEYWORDS)) {
    scores[n] = kws.filter(k => text.includes(k)).length;
  }
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : "default";
}

function engagementRate(l, c, v) { return v ? ((l + c) / v) * 100 : 0; }
function revenueEstimate(v, cpm)  { return { lo: (v/1000)*cpm.min, hi: (v/1000)*cpm.max }; }
function outlierScore(vv, avg)    { return avg ? vv / avg : 1; }

function outlierClass(s) {
  if (s > 10)  return { label:"BREAKOUT",        color:"#FF5252" };
  if (s > 5)   return { label:"VIRAL",           color:"#FF9800" };
  if (s > 2)   return { label:"STRONG",          color:"#00C853" };
  if (s > 0.5) return { label:"AVERAGE",         color:"#90A4AE" };
  return               { label:"UNDERPERFORMING",color:"#546E7A" };
}

function nicheScore(er, trend, cpmMid) {
  const e = Math.min(er * 10, 100);
  const t = Math.min(Math.max(trend / 1000, 0), 100);
  const c = Math.min((cpmMid / 25) * 100, 100);
  return (e * 0.4) + (t * 0.4) + (c * 0.2);
}

function extractKeywords(text, n = 7) {
  const stop = new Set(["the","and","for","with","this","that","from","have","will",
    "your","are","was","not","but","they","video","watch","youtube","channel","more"]);
  const freq = {};
  text.toLowerCase().replace(/[^a-z0-9\s]/g,"").split(/\s+/).forEach(w => {
    if (w.length > 3 && !stop.has(w)) freq[w] = (freq[w]||0) + 1;
  });
  return Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([w])=>w);
}

// ─── API with Error Handling ──────────────────────────────────────────────────

async function getKey() {
  return new Promise((resolve) => {
    chrome.storage.local.get("apiKey", (data) => {
      if (data.apiKey && data.apiKey.startsWith('AIza')) {
        resolve(data.apiKey);
      } else {
        resolve(DEFAULT_API_KEY);
      }
    });
  });
}

async function apiFetch(path) {
  const key = await getKey();
  if (!key) {
    throw new Error("NO_API_KEY");
  }
  
  const res = await fetch(`${API_BASE}${path}&key=${key}`);
  
  if (res.status === 403) {
    throw new Error("API_KEY_INVALID");
  }
  if (res.status === 429) {
    throw new Error("QUOTA_EXCEEDED");
  }
  if (!res.ok) {
    throw new Error(`API_ERROR_${res.status}`);
  }
  
  return res.json();
}

async function analyzeVideo(videoId) {
  const vData = await apiFetch(`/videos?part=snippet,statistics,contentDetails&id=${videoId}`);
  if (!vData.items?.length) throw new Error("Video not found");
  const v   = vData.items[0];
  const sn  = v.snippet    || {};
  const st  = v.statistics || {};

  const views    = parseInt(st.viewCount    || 0);
  const likes    = parseInt(st.likeCount    || 0);
  const comments = parseInt(st.commentCount || 0);

  const niche  = classifyNiche(sn.title||"", sn.description||"", sn.tags||[]);
  const cpm    = CPM_RANGES[niche] || CPM_RANGES.default;
  const cpmMid = (cpm.min + cpm.max) / 2;
  const er     = engagementRate(likes, comments, views);
  const rev    = revenueEstimate(views, cpm);

  const chData = await apiFetch(`/channels?part=snippet,statistics&id=${sn.channelId}`);
  const ch     = chData.items?.[0];

  const srchData = await apiFetch(`/search?part=id&channelId=${sn.channelId}&type=video&order=date&maxResults=20`);
  const vids     = srchData.items?.map(i => i.id.videoId).filter(Boolean) || [];

  let avgViews = 0, bestVideo = null, postFreq = "Unknown";

  if (vids.length) {
    const bulk = await apiFetch(`/videos?part=statistics,snippet&id=${vids.join(",")}`);
    const bv   = bulk.items || [];
    const vc   = bv.map(x => parseInt(x.statistics?.viewCount || 0));
    avgViews   = vc.reduce((a,b)=>a+b,0) / (vc.length||1);
    bestVideo  = [...bv].sort((a,b) => parseInt(b.statistics?.viewCount||0) - parseInt(a.statistics?.viewCount||0))[0];

    if (bv.length >= 2) {
      const dates = bv.map(x => new Date(x.snippet?.publishedAt)).sort((a,b)=>b-a);
      const avg   = (dates[0] - dates[dates.length-1]) / (1000*60*60*24) / (bv.length-1);
      postFreq    = avg < 2 ? "Daily" : avg < 5 ? "Every few days" : avg < 10 ? "Weekly" : avg < 20 ? "Bi-weekly" : "Monthly";
    }
  }

  const os   = outlierScore(views, avgViews);
  const oc   = outlierClass(os);
  const days = Math.max((Date.now() - new Date(sn.publishedAt)) / (1000*60*60*24), 1);
  const tpd  = views / days;
  const ns   = nicheScore(er, tpd, cpmMid);
  const kws  = extractKeywords(`${sn.title} ${sn.description}`);

  return { views, likes, comments, er, rev, cpm, niche, os, oc, ns, tpd, kws,
    channel: {
      name: sn.channelTitle,
      subs: parseInt(ch?.statistics?.subscriberCount||0),
      totalVideos: parseInt(ch?.statistics?.videoCount||0),
      avgViews: Math.round(avgViews),
      postFreq,
      best: bestVideo ? {
        title: bestVideo.snippet?.title,
        views: parseInt(bestVideo.statistics?.viewCount||0),
        id:    bestVideo.id,
      } : null,
    },
    engLabel: er > 5 ? "Excellent" : er > 2 ? "Good" : er > 0.5 ? "Average" : "Low",
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(n) {
  if (!n && n !== 0) return "—";
  if (n >= 1e6) return (n/1e6).toFixed(1)+"M";
  if (n >= 1e3) return (n/1e3).toFixed(1)+"K";
  return n.toString();
}
function fmtMoney(n) {
  if (!n && n !== 0) return "—";
  if (n >= 1e6) return "$"+(n/1e6).toFixed(1)+"M";
  if (n >= 1e3) return "$"+(n/1e3).toFixed(1)+"K";
  return "$"+n.toFixed(0);
}
function clamp(v,a,b){ return Math.min(Math.max(v,a),b); }

// ─── UI Builder ───────────────────────────────────────────────────────────────

function findSidebar() {
  // Try all possible YouTube sidebar selectors
  const selectors = [
    "#secondary",
    "#secondary-inner",
    "ytd-watch-next-secondary-results-renderer",
    "ytd-watch-next-secondary-results-renderer#secondary",
    "#related",
    "div#secondary",
    "ytd-engagement-panel-section-list-renderer"
  ];
  
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el) {
      console.log("[VidScope] Found sidebar with:", selector);
      return el;
    }
  }
  
  // Fallback: Find any element that contains the recommendations
  const allElements = document.querySelectorAll("#contents, ytd-item-section-renderer");
  for (const el of allElements) {
    if (el.closest("#secondary") || el.innerHTML.includes("recommendations")) {
      console.log("[VidScope] Found fallback sidebar element");
      return el;
    }
  }
  
  return null;
}

function buildPanel() {
  const wrap = document.createElement("div");
  wrap.id = "vidscope-panel";
  wrap.innerHTML = `
    <div class="vs-header">
      <span class="vs-logo">◈ VidScope</span>
      <button class="vs-collapse" id="vs-toggle" title="Collapse">−</button>
    </div>
    <div class="vs-body" id="vs-body">
      <div class="vs-loading" id="vs-loading">
        <div class="vs-spinner"></div>
        <span>Analyzing video…</span>
      </div>
      <div class="vs-error hidden" id="vs-error"></div>
      <div class="vs-content hidden" id="vs-content"></div>
    </div>
  `;
  return wrap;
}

function renderContent(d) {
  return `
    <div class="vs-stat-row">
      <div class="vs-stat"><div class="vs-stat-val">${fmt(d.views)}</div><div class="vs-stat-lbl">Views</div></div>
      <div class="vs-stat"><div class="vs-stat-val">${fmt(d.likes)}</div><div class="vs-stat-lbl">Likes</div></div>
      <div class="vs-stat"><div class="vs-stat-val">${fmt(d.comments)}</div><div class="vs-stat-lbl">Comments</div></div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-head">
        <span class="vs-sec-title">Engagement Rate</span>
        <span class="vs-badge">${d.engLabel}</span>
      </div>
      <div class="vs-bar-row">
        <div class="vs-bar"><div class="vs-bar-fill" style="width:${clamp(d.er*10,0,100)}%"></div></div>
        <span class="vs-bar-val">${d.er.toFixed(2)}%</span>
      </div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-head">
        <span class="vs-sec-title">Est. Revenue</span>
        <span class="vs-badge vs-niche">${d.niche}</span>
      </div>
      <div class="vs-rev-row">
        <span class="vs-rev-lo">${fmtMoney(d.rev.lo)}</span>
        <span class="vs-rev-sep">→</span>
        <span class="vs-rev-hi">${fmtMoney(d.rev.hi)}</span>
      </div>
      <div class="vs-note">CPM $${d.cpm.min}–$${d.cpm.max} (${d.niche} niche)</div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-head">
        <span class="vs-sec-title">Viral Score</span>
        <span class="vs-viral-badge" style="color:${d.oc.color};background:${d.oc.color}22">${d.oc.label}</span>
      </div>
      <div class="vs-bar-row">
        <div class="vs-bar"><div class="vs-bar-fill vs-bar-red" style="width:${clamp((d.os/12)*100,0,100)}%"></div></div>
        <span class="vs-bar-val">${d.os.toFixed(1)}×</span>
      </div>
      <div class="vs-note">${d.os.toFixed(1)}× this channel's average views</div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-head">
        <span class="vs-sec-title">Niche Score</span>
        <span class="vs-bar-val vs-green">${d.ns.toFixed(1)}/100</span>
      </div>
      <div class="vs-bar-row">
        <div class="vs-bar"><div class="vs-bar-fill" style="width:${clamp(d.ns,0,100)}%"></div></div>
      </div>
      <div class="vs-note">Engagement 40% · Trend 40% · CPM 20%</div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-head">
        <span class="vs-sec-title">Trend</span>
        <span class="vs-bar-val">${fmt(Math.round(d.tpd))} views/day</span>
      </div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-title" style="margin-bottom:6px">Keywords</div>
      <div class="vs-kws">
        ${d.kws.map(k=>`<span class="vs-kw">${k}</span>`).join("")}
      </div>
    </div>

    <div class="vs-section">
      <div class="vs-sec-title" style="margin-bottom:8px">Channel Snapshot</div>
      <div class="vs-ch-grid">
        <div class="vs-ch-cell"><div class="vs-ch-val">${fmt(d.channel.subs)}</div><div class="vs-ch-lbl">Subscribers</div></div>
        <div class="vs-ch-cell"><div class="vs-ch-val">${fmt(d.channel.avgViews)}</div><div class="vs-ch-lbl">Avg Views</div></div>
        <div class="vs-ch-cell"><div class="vs-ch-val">${fmt(d.channel.totalVideos)}</div><div class="vs-ch-lbl">Videos</div></div>
        <div class="vs-ch-cell"><div class="vs-ch-val">${d.channel.postFreq}</div><div class="vs-ch-lbl">Frequency</div></div>
      </div>
      ${d.channel.best ? `
      <div class="vs-best">
        <div class="vs-ch-lbl">Best video</div>
        <a class="vs-best-link" href="https://www.youtube.com/watch?v=${d.channel.best.id}" target="_blank">
          ${d.channel.best.title} <span class="vs-note">(${fmt(d.channel.best.views)} views)</span>
        </a>
      </div>` : ""}
    </div>

    <div class="vs-footer">VidScope · Free Forever · Privacy-First</div>
  `;
}

// ─── Styles ────────────────────────────────────────────────────────────────────

function injectStyles() {
  if (document.getElementById("vidscope-styles")) return;
  const style = document.createElement("style");
  style.id = "vidscope-styles";
  style.textContent = `
    #vidscope-panel {
      background: #0B0F1A;
      border: 1px solid #1e2d45;
      border-radius: 10px;
      margin: 12px;
      overflow: hidden;
      font-family: -apple-system, 'Segoe UI', system-ui, sans-serif;
      font-size: 12px;
      color: #e2e8f0;
    }
    .vs-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 14px;
      background: #111827;
      border-bottom: 1px solid #1e2d45;
    }
    .vs-logo {
      font-family: 'Courier New', monospace;
      font-size: 13px;
      font-weight: 700;
      color: #00C853;
      letter-spacing: -0.3px;
    }
    .vs-collapse {
      background: none;
      border: 1px solid #1e2d45;
      color: #64748b;
      border-radius: 5px;
      width: 22px; height: 22px;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
      display: flex; align-items: center; justify-content: center;
      transition: border-color .2s, color .2s;
    }
    .vs-collapse:hover { border-color: #00C853; color: #00C853; }
    .vs-body { transition: max-height .3s ease, opacity .3s ease; }
    .vs-body.vs-collapsed { max-height: 0 !important; overflow: hidden; opacity: 0; padding:0; margin:0; }
    .vs-loading {
      display: flex; align-items: center; gap: 10px;
      padding: 18px 14px;
      color: #64748b;
      font-family: 'Courier New', monospace;
      font-size: 11px;
      letter-spacing: .5px;
    }
    .vs-spinner {
      width: 18px; height: 18px;
      border: 2px solid #1e2d45;
      border-top-color: #00C853;
      border-radius: 50%;
      animation: vs-spin .8s linear infinite;
      flex-shrink: 0;
    }
    @keyframes vs-spin { to { transform: rotate(360deg); } }
    .vs-error {
      padding: 14px;
      color: #FF5252;
      font-size: 11px;
      font-family: 'Courier New', monospace;
    }
    .vs-content { padding: 10px 12px 4px; }
    .vs-stat-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-bottom: 10px;
    }
    .vs-stat {
      background: #111827;
      border: 1px solid #1e2d45;
      border-radius: 7px;
      padding: 8px 6px;
      text-align: center;
    }
    .vs-stat-val {
      font-family: 'Courier New', monospace;
      font-size: 14px;
      font-weight: 700;
      color: #e2e8f0;
    }
    .vs-stat-lbl {
      font-size: 9px;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: .5px;
      margin-top: 2px;
    }
    .vs-section {
      background: #111827;
      border: 1px solid #1e2d45;
      border-radius: 7px;
      padding: 9px 11px;
      margin-bottom: 6px;
    }
    .vs-sec-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 7px;
    }
    .vs-sec-title {
      font-family: 'Courier New', monospace;
      font-size: 9px;
      letter-spacing: .8px;
      text-transform: uppercase;
      color: #64748b;
    }
    .vs-badge {
      font-size: 10px;
      font-weight: 600;
      font-family: 'Courier New', monospace;
      padding: 2px 7px;
      border-radius: 4px;
      background: rgba(0,200,83,.15);
      color: #00C853;
    }
    .vs-niche {
      background: rgba(100,116,139,.2);
      color: #94a3b8;
      text-transform: capitalize;
    }
    .vs-viral-badge {
      font-family: 'Courier New', monospace;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: .8px;
      padding: 2px 7px;
      border-radius: 4px;
    }
    .vs-bar-row { display: flex; align-items: center; gap: 8px; }
    .vs-bar {
      flex: 1;
      height: 4px;
      background: #1a2235;
      border-radius: 3px;
      overflow: hidden;
    }
    .vs-bar-fill {
      height: 100%;
      background: #00C853;
      border-radius: 3px;
      transition: width .6s cubic-bezier(.4,0,.2,1);
    }
    .vs-bar-fill.vs-bar-red { background: #FF5252; }
    .vs-bar-val {
      font-family: 'Courier New', monospace;
      font-size: 11px;
      color: #e2e8f0;
      white-space: nowrap;
    }
    .vs-green { color: #00C853; }
    .vs-rev-row {
      display: flex; align-items: center; gap: 8px;
      margin-bottom: 3px;
    }
    .vs-rev-lo { font-family: 'Courier New',monospace; font-size:15px; font-weight:700; color:#64748b; }
    .vs-rev-hi { font-family: 'Courier New',monospace; font-size:15px; font-weight:700; color:#00C853; }
    .vs-rev-sep { color: #334155; font-size: 12px; }
    .vs-note { font-size: 10px; color: #334155; margin-top: 3px; }
    .vs-kws { display: flex; flex-wrap: wrap; gap: 4px; }
    .vs-kw {
      background: #1a2235;
      border: 1px solid #1e2d45;
      border-radius: 4px;
      padding: 2px 7px;
      font-family: 'Courier New', monospace;
      font-size: 10px;
      color: #64748b;
    }
    .vs-ch-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      margin-bottom: 8px;
    }
    .vs-ch-val {
      font-family: 'Courier New', monospace;
      font-size: 12px;
      font-weight: 700;
      color: #e2e8f0;
    }
    .vs-ch-lbl {
      font-size: 9px;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: .4px;
    }
    .vs-best { border-top: 1px solid #1e2d45; padding-top: 7px; }
    .vs-best-link {
      display: block;
      color: #00C853;
      text-decoration: none;
      font-size: 11px;
      margin-top: 3px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .vs-best-link:hover { text-decoration: underline; }
    .vs-footer {
      text-align: center;
      font-size: 9px;
      color: #1e2d45;
      font-family: 'Courier New', monospace;
      padding: 8px 0 10px;
    }
    .hidden { display: none !important; }
  `;
  document.head.appendChild(style);
}

// ─── Main Logic ────────────────────────────────────────────────────────────────

function getVideoId() {
  return new URLSearchParams(window.location.search).get("v");
}

let currentVideoId  = null;
let panelInjected   = false;
let analysisRunning = false;

function show(id)  { document.getElementById(id)?.classList.remove("hidden"); }
function hide(id)  { document.getElementById(id)?.classList.add("hidden"); }

async function runAnalysis(videoId) {
  if (analysisRunning) return;
  analysisRunning = true;

  show("vs-loading");
  hide("vs-error");
  hide("vs-content");

  try {
    const data = await analyzeVideo(videoId);
    hide("vs-loading");
    const content = document.getElementById("vs-content");
    if (content) {
      content.innerHTML = renderContent(data);
      show("vs-content");
    }
  } catch (err) {
    hide("vs-loading");
    const errEl = document.getElementById("vs-error");
    if (errEl) {
      let errorMsg = "";
      if (err.message === "API_KEY_INVALID") {
        errorMsg = "⚠️ API key issue. Click extension icon → Options to add your own free key.";
      } else if (err.message === "QUOTA_EXCEEDED") {
        errorMsg = "⚠️ Daily API quota exceeded. Add your own free API key in Options.";
      } else {
        errorMsg = "⚠️ " + (err.message || "Analysis failed");
      }
      errEl.textContent = errorMsg;
      show("vs-error");
    }
  } finally {
    analysisRunning = false;
  }
}

function injectPanel() {
  if (document.getElementById("vidscope-panel")) {
    console.log("[VidScope] Panel already exists");
    return;
  }

  const sidebar = findSidebar();
  if (!sidebar) {
    console.log("[VidScope] Sidebar not found, will retry...");
    return false;
  }

  console.log("[VidScope] Injecting panel into sidebar");
  injectStyles();
  const panel = buildPanel();
  sidebar.prepend(panel);
  panelInjected = true;

  const toggleBtn = document.getElementById("vs-toggle");
  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const body = document.getElementById("vs-body");
      const btn = document.getElementById("vs-toggle");
      const isOpen = !body.classList.contains("vs-collapsed");
      body.classList.toggle("vs-collapsed", isOpen);
      btn.textContent = isOpen ? "+" : "−";
    });
  }

  const videoId = getVideoId();
  if (videoId) {
    currentVideoId = videoId;
    runAnalysis(videoId);
  }
  
  return true;
}

// SPA Navigation - Performance optimized
let lastUrl = location.href;
let injectionAttempts = 0;
const maxAttempts = 10;

function checkPage() {
  const videoId = getVideoId();
  if (!videoId) return;

  // Try to inject if not done yet
  if (!document.getElementById("vidscope-panel")) {
    panelInjected = false;
    const success = injectPanel();
    
    if (!success && injectionAttempts < maxAttempts) {
      injectionAttempts++;
      console.log(`[VidScope] Retry ${injectionAttempts}/${maxAttempts}`);
      setTimeout(() => checkPage(), 1000);
      return;
    }
  }

  // New video loaded
  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    const loading = document.getElementById("vs-loading");
    const content = document.getElementById("vs-content");
    const errEl   = document.getElementById("vs-error");
    if (loading) loading.classList.remove("hidden");
    if (content) content.classList.add("hidden");
    if (errEl)   errEl.classList.add("hidden");
    runAnalysis(videoId);
  }
}

// Watch for URL changes
new MutationObserver(() => {
  const url = location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    if (url.includes('/watch?v=')) {
      injectionAttempts = 0;
      setTimeout(() => checkPage(), 500);
    }
  }
}).observe(document, { subtree: true, childList: true });

// YouTube navigation event
document.addEventListener("yt-navigate-finish", () => {
  injectionAttempts = 0;
  setTimeout(checkPage, 500);
});

// Initial boot
setTimeout(checkPage, 1000);