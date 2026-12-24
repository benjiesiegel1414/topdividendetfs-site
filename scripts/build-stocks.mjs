// Builds stocks/stocks.json for topdividendetfs.com/stocks (Top Dividend Stocks screener).
// Stock list: stocks/universe.csv (Symbol, Name, Sector, Tags, Years). Edit that file to add or remove stocks.
// "Years" = published years of consecutive dividend increases through BASE_YEAR (filled for Dividend Kings).
// Each later year the count goes up by 1 automatically if the company raised its dividend that year.
// When blank, it is estimated from the dividend history (and never shown below 25 for a Dividend Aristocrat).
// Tags: King, Aristocrat, REIT, BDC, MLP, Monthly, Foreign (pays in another currency, so FX moves are not read as cuts).
// Self-checks on every run:
//  - a dividend cut (or a full year with no raise) resets the streak and removes the King / Aristocrat badge
//  - a stock with no fresh price for 7+ days (delisted or merged) is dropped from the page
//  - if most stocks fail to load (data source outage), the run fails and the page keeps yesterday's data
//  - a bulk-added stock (no tags, no Years) that pays no regular dividend is left out, so the list stays dividend payers only
// Also writes one page per stock (stocks/<ticker>.html), stocks/directory.html and stocks/q.json (see the bottom of this file).
// Market data: Yahoo Finance daily history with dividend events (back to 1962).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UNIVERSE = path.join(ROOT, "stocks", "universe.csv");
const OUT = path.join(ROOT, "stocks", "stocks.json");
const DIR = path.join(ROOT, "stocks");
const DAY = 864e5, YEAR = 365.25 * DAY;
const BASE_YEAR = 2025;          // the published "Years" counts cover dividend raises through this calendar year
const STALE_DAYS = 7;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function parseCSV(t) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f.trim()); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f.trim()); if (row.some(Boolean)) rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f || row.length) { row.push(f.trim()); if (row.some(Boolean)) rows.push(row); }
  return rows;
}

async function chart(sym) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=-315619200&period2=9999999999&interval=1d&events=div,split`;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
      if (r.ok) return (await r.json()).chart?.result?.[0] || null;
      if (r.status === 404) return null;
    } catch {}
    await sleep(2000);
  }
  return null;
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const r1 = v => v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100;

// Mark special (one-off) payouts so they don't distort growth or the yield.
// Returns [time, amount, isSpecial] and sets .regimeStart to the time the current payout schedule began.
//  - A change in schedule (monthly to quarterly, quarterly to monthly...) is found first, and each schedule is checked on its own.
//  - An extra payout squeezed between regular ones (a supplemental) is dropped.
//  - A regular payout with a special bundled into it (0.16, 2.16, 0.16) is kept at the regular rate.
function tagSpecials(raw) {
  const out = raw.map(d => [d[0], d[1], false]);
  out.regimeStart = out.length ? out[0][0] : 0;
  if (out.length < 4) return out;
  const gapsAll = []; for (let i = 1; i < out.length; i++) gapsAll.push(out[i][0] - out[i - 1][0]);
  const cur = median(gapsAll.slice(-3));
  let start = 0;
  for (let i = out.length - 1; i >= 1; i--) {
    const g = gapsAll[i - 1];
    const wider = g > cur * 1.8;                                                                    // payouts used to be further apart
    const closer = g < cur * 0.6 && i >= 2 && gapsAll[i - 2] < cur * 0.6 && g + gapsAll[i - 2] < cur * 0.8;   // or closer together
    if (wider || closer) {
      // the payout at the boundary belongs to whichever side its amount matches
      start = i;
      if (i + 1 < out.length && Math.abs(out[i][1] - out[i - 1][1]) < Math.abs(out[i][1] - out[i + 1][1])) start = i + 1;
      break;
    }
  }
  if (out.length - start < 2) start = 0;
  out.regimeStart = out[start][0];
  const seg = (lo, hi) => {
    const n = hi - lo; if (n < 3) return;
    const a = []; for (let i = lo; i < hi; i++) a.push(out[i][1]);
    const flag = new Map();   // index -> regular rate to fall back to
    for (let k = 0; k < n; k++) {
      const nb = a.slice(Math.max(0, k - 4), k).concat(a.slice(k + 1, k + 5));
      if (nb.length >= 3 && a[k] > 1.6 * median(nb)) flag.set(lo + k, median(nb));
    }
    const gaps = []; for (let i = lo + 1; i < hi; i++) gaps.push(out[i][0] - out[i - 1][0]);
    const typ = median(gaps.slice(-24));
    if (typ >= 25 * DAY) {
      for (let i = lo + 1; i < hi; i++) {
        if (out[i][0] - out[i - 1][0] < typ * 0.6) {
          const m = median(a.slice(Math.max(0, i - lo - 6), i - lo + 6));
          const j = Math.abs(out[i][1] - m) >= Math.abs(out[i - 1][1] - m) ? i : i - 1;
          if (!flag.has(j)) flag.set(j, m);
        }
      }
    }
    // far above or below two matching neighbours
    for (let pass = 0; pass < 2; pass++) {
      const ix = []; for (let i = lo; i < hi; i++) if (!flag.has(i)) ix.push(i);
      for (let k = 1; k < ix.length - 1; k++) {
        const p = out[ix[k - 1]][1], c = out[ix[k]][1], nx = out[ix[k + 1]][1];
        if (Math.abs(p - nx) <= 0.25 * Math.max(p, nx) && (c > 1.4 * Math.max(p, nx) || c < 0.6 * Math.min(p, nx))) flag.set(ix[k], (p + nx) / 2);
      }
    }
    // the latest payout has nothing after it: treat it as a one-off only if this stock has a recent habit of them
    if (hi === out.length) {
      const ix = []; for (let i = lo; i < hi; i++) if (!flag.has(i)) ix.push(i);
      const habit = [...flag.keys()].some(i => i >= hi - 10);
      if (habit && ix.length >= 4 && ix[ix.length - 1] === hi - 1) {
        const base = median(ix.slice(-5, -1).map(i => out[i][1]));
        if (base > 0 && (out[hi - 1][1] > 1.4 * base || out[hi - 1][1] < 0.6 * base)) flag.set(hi - 1, out[ix[ix.length - 2]][1]);
      }
    }
    // drop the extras; keep on-schedule payouts that only had a special bundled in
    const reg = []; for (let i = lo; i < hi; i++) if (!flag.has(i)) reg.push(out[i][0]);
    const rg = []; for (let i = 1; i < reg.length; i++) rg.push(reg[i] - reg[i - 1]);
    const rtyp = median(rg) || typ;
    for (const [i, base] of flag) {
      const prev = i > lo ? out[i][0] - out[i - 1][0] : Infinity, next = i < hi - 1 ? out[i + 1][0] - out[i][0] : Infinity;
      if (out[i][1] > base && base > 0 && prev >= rtyp * 0.6 && next >= rtyp * 0.6) out[i][1] = Math.round(base * 10000) / 10000;   // bundled special
      else out[i][2] = true;
    }
  };
  seg(0, start); seg(start, out.length);
  return out;
}

// regular payouts grouped by calendar year
function byYearOf(divs) {
  const m = new Map();
  for (const [t, v, sp] of divs) { if (sp) continue; const y = new Date(t).getUTCFullYear(); if (!m.has(y)) m.set(y, []); m.get(y).push(v); }
  return m;
}
// did the dividend go up in year y versus y-1?  "up" | "flat" | "cut" | "none"
function yearChange(byYear, y) {
  const cy = byYear.get(y), py = byYear.get(y - 1);
  if (!cy || !py) return "none";
  const sum = a => a.reduce((s, v) => s + v, 0);
  if (cy.length >= 2 && py.length >= 2 && Math.max(cy.length, py.length) / Math.min(cy.length, py.length) >= 1.8) {
    // the payout schedule changed, so compare the year's totals instead of the size of each payment
    return sum(cy) < sum(py) * 0.93 ? "cut" : sum(cy) > sum(py) * 1.001 ? "up" : "flat";
  }
  if (median(cy) < median(py) * 0.97) return "cut";
  const rateUp = median(cy) > median(py) * 1.001 || cy[cy.length - 1] > py[py.length - 1] * 1.001;
  const sumUp = cy.length === py.length && cy.reduce((s, v) => s + v, 0) > py.reduce((s, v) => s + v, 0) * 1.001;
  return rateUp || sumUp ? "up" : "flat";
}
// years of consecutive increases, from complete calendar years
function estimateStreak(divs) {
  const byYear = byYearOf(divs); if (byYear.size < 2) return 0;
  const thisYear = new Date().getUTCFullYear();
  let streak = 0;
  for (let y = thisYear - 1; byYear.has(y - 1); y--) { if (yearChange(byYear, y) === "up") streak++; else break; }
  return streak;
}
// a cut in the last ~13 months: a regular payout at least 3% below the one before it, on the normal schedule
// (a change in payout schedule, e.g. quarterly to monthly, is not treated as a cut)
function recentCut(divs, now, regimeStart = 0) {
  const reg = divs.filter(d => !d[2]);
  const gaps = []; for (let i = 1; i < reg.length; i++) gaps.push(reg[i][0] - reg[i - 1][0]);
  const typ = median(gaps.slice(-12)); if (!typ) return false;
  // a payout that moves up and down as a matter of course (variable distributions) is not a "cut"
  let downs = 0; for (let i = Math.max(1, reg.length - 12); i < reg.length; i++) if (reg[i][1] < reg[i - 1][1] * 0.97) downs++;
  if (downs >= 3) return false;
  for (let i = 1; i < reg.length; i++) {
    if (reg[i][0] < now - 400 * DAY) continue;
    if (reg[i - 1][0] < regimeStart && reg[i][0] >= regimeStart) continue;   // payout schedule changed here
    const gap = reg[i][0] - reg[i - 1][0];
    // drops under 7% are usually data noise (stock dividends, rounding), not a real cut
    if (gap > typ * 0.6 && gap < typ * 1.6 && reg[i][1] < reg[i - 1][1] * 0.93) {
      // a smaller payout followed by more frequent payouts is a schedule change, not a cut
      const later = []; for (let j = i + 1; j < reg.length; j++) later.push(reg[j][0] - reg[j - 1][0]);
      if (later.length >= 2 && median(later) < typ * 0.6) continue;
      return new Date(reg[i][0]).toISOString().slice(0, 10);
    }
  }
  return false;
}

function build(row, res) {
  const [sym, name, sector, tagsRaw, yearsRaw] = row;
  let tags = (tagsRaw || "").split(/\s+/).filter(Boolean);
  const foreign = tags.includes("Foreign"); tags = tags.filter(t => t !== "Foreign");
  const ts = res.timestamp || [], q = res.indicators?.quote?.[0] || {}, adj = res.indicators?.adjclose?.[0]?.adjclose || [];
  const px = [], ad = [];
  ts.forEach((t, i) => { if (q.close?.[i] > 0) px.push([t * 1000, q.close[i]]); if (adj[i] > 0) ad.push([t * 1000, adj[i]]); });
  if (px.length < 30) return null;
  if (Date.now() - px[px.length - 1][0] > STALE_DAYS * DAY) { console.log("stale (no recent prices), dropped:", sym); return "stale"; }
  const now = px[px.length - 1][0], price = res.meta?.regularMarketPrice || px[px.length - 1][1];
  const prev = px.length > 1 ? px[px.length - 2][1] : null, last = px[px.length - 1][1];
  const at = (arr, t) => { let v = null; for (const p of arr) { if (p[0] <= t) v = p[1]; else break; } return v; };
  const divs = tagSpecials(Object.values(res.events?.dividends || {}).map(d => [d.date * 1000, d.amount]).sort((a, b) => a[0] - b[0]));
  const reg = divs.filter(d => !d[2]);
  if (process.env.DEBUG) console.log(sym, divs.slice(-14).map(d => new Date(d[0]).toISOString().slice(2, 10) + ":" + d[1] + (d[2] ? "*" : "")).join(" "));
  const inWin = (a, b) => reg.filter(d => d[0] > a && d[0] <= b);
  const ttm = inWin(now - YEAR, now), ttmSum = ttm.reduce((s, d) => s + d[1], 0);
  const n = ttm.length;
  if (!n && !(tagsRaw || "").trim() && !(yearsRaw || "").trim()) return "nodiv";
  // payout schedule from the gaps between the latest payouts, so a switch (say quarterly to monthly) shows up right away
  const rg = []; for (let i = Math.max(1, reg.length - 3); i < reg.length; i++) rg.push((reg[i][0] - reg[i - 1][0]) / DAY);
  const gapD = rg.length >= 2 ? median(rg) : 0;
  const freq = !n ? 0 : gapD ? (gapD < 45 ? 12 : gapD < 135 ? 4 : gapD < 270 ? 2 : 1) : (n >= 10 ? 12 : n >= 3 ? 4 : n === 2 ? 2 : 1);
  const freqName = { 12: "Monthly", 4: "Quarterly", 2: "Semi-Annual", 1: "Annual" }[freq] || "None";
  const lastDiv = reg.length ? reg[reg.length - 1] : null;
  const fwd = lastDiv && freq && (now - lastDiv[0]) < 1.5 * YEAR / freq ? lastDiv[1] * freq : ttmSum;
  const g = yrs => { const old = inWin(now - (yrs + 1) * YEAR, now - yrs * YEAR).reduce((s, d) => s + d[1], 0); return old > 0 && ttmSum > 0 ? (Math.pow(ttmSum / old, 1 / yrs) - 1) * 100 : null; };
  const tr = yrs => { const a = at(ad, now - yrs * YEAR); const b = ad[ad.length - 1][1]; if (!a || ad[0][0] > now - yrs * YEAR + 10 * DAY) return null; return (Math.pow(b / a, 1 / yrs) - 1) * 100; };
  const p5 = px[0][0] <= now - 5 * YEAR + 10 * DAY ? at(px, now - 5 * YEAR) : null;
  let peak = 0, mdd = 0; for (const [t, v] of ad) { if (t < now - 5 * YEAR) continue; peak = Math.max(peak, v); mdd = Math.min(mdd, v / peak - 1); }
  const yr = px.filter(p => p[0] > now - YEAR).map(p => p[1]);
  const hi52 = Math.max(...yr), lo52 = Math.min(...yr);
  let years = parseInt(yearsRaw, 10);
  let yearsEst = false, cutDate = null;
  const thisYear = new Date().getUTCFullYear(), byYear = byYearOf(divs);
  if (yearsRaw === "-") years = null;
  else if (!years && years !== 0) { years = estimateStreak(divs); yearsEst = true; if (tags.includes("Aristocrat") && years < 25) years = 25; }
  if (yearsEst && tags.includes("Aristocrat")) yearsEst = "25+";
  // Kings and Aristocrats must keep raising every year after BASE_YEAR: +1 per year with a raise (FX-paid stocks are trusted)
  if (years != null && (!yearsEst || yearsEst === "25+")) {
    for (let y = BASE_YEAR + 1; y < thisYear; y++) {
      const ch = foreign ? "up" : yearChange(byYear, y);
      if (ch === "up") { if (!yearsEst) years++; }
      else if (ch === "flat" || ch === "cut") { years = estimateStreak(divs); yearsEst = true; cutDate = String(y); break; }
    }
  }
  // a cut in the last year resets the streak right away
  const rc = foreign ? false : recentCut(divs, now, divs.regimeStart);
  if (rc) { years = 0; yearsEst = false; cutDate = rc; }
  if (cutDate) {
    tags = tags.filter(t => t !== "King" && t !== "Aristocrat");
    if (rc) tags.push("Dividend Cut");
    console.log(sym, rc ? "dividend cut on " + rc : "no raise in " + cutDate, "- streak reset, badges removed");
  }
  const first = res.meta?.firstTradeDate ? new Date(res.meta.firstTradeDate * 1000).getUTCFullYear() : new Date(px[0][0]).getUTCFullYear();
  const yieldPct = price ? fwd / price * 100 : null;
  const t = tags.filter(x => x !== "Monthly" || freq === 12);
  if (yieldPct >= 4 && !t.includes("High Yield")) t.push("High Yield");
  if (freq === 12 && !t.includes("Monthly")) t.push("Monthly");
  return {
    s: sym, n: name, sec: sector, tags: t,
    px: r2(price), chg: prev ? r2((last / prev - 1) * 100) : null,
    y: r2(yieldPct), ttmY: r2(price ? ttmSum / price * 100 : null), div: r2(fwd), freq: freqName,
    g1: r1(g(1)), g5: r1(g(5)), g10: r1(g(10)),
    yrs: years, yrsEst: yearsEst, cut: cutDate,
    pxDate: new Date(now).toISOString().slice(0, 10),
    tr1: r1(tr(1)), tr5: r1(tr(5)), tr10: r1(tr(10)),
    decay: p5 == null ? null : (price < p5 ? "YES" : "NO"), p5: r2(p5),
    mdd: r1(mdd * 100), offHi: r1((price / hi52 - 1) * 100), hi52: r2(hi52), lo52: r2(lo52),
    since: first, exDate: lastDiv ? new Date(lastDiv[0]).toISOString().slice(0, 10) : null, lastDiv: lastDiv ? lastDiv[1] : null,
    // extras for the per-stock page (not saved in stocks.json)
    _x: (() => {
      const iso = t => new Date(t).toISOString().slice(0, 10);
      // month-end closes for the last 10 years: [date, close, adjusted close]
      const pm = []; let lastKey = null;
      for (let i = 0; i < px.length; i++) {
        const t = px[i][0]; if (t < now - 10 * YEAR) continue;
        const key = iso(t).slice(0, 7), a = at(ad, t);
        if (key === lastKey) pm[pm.length - 1] = [iso(t), r2(px[i][1]), a]; else { pm.push([iso(t), r2(px[i][1]), a]); lastKey = key; }
      }
      const ann = {}; for (const d of reg) { const y = new Date(d[0]).getUTCFullYear(); if (y >= thisYear - 10) ann[y] = Math.round(((ann[y] || 0) + d[1]) * 10000) / 10000; }
      const gaps = []; for (let i = Math.max(1, reg.length - 8); i < reg.length; i++) gaps.push(reg[i][0] - reg[i - 1][0]);
      const typ = gapD ? gapD * DAY : median(gaps); let nextEx = null;
      if (lastDiv && typ && freq) { let t = lastDiv[0] + typ; if (t > now && t < now + YEAR) nextEx = iso(t); }
      const p10 = px[0][0] <= now - 10 * YEAR + 10 * DAY ? at(px, now - 10 * YEAR) : null;
      return { pm: pm.filter(m => m[2] > 0), ann, reg: reg.slice(-9).map(d => [iso(d[0]), d[1]]), p10: r2(p10), nextEx };
    })()
  };
}


// ---------------------------------------------------------------------------------------------
// One page per stock: stocks/<ticker>.html  ->  topdividendetfs.com/stocks/<ticker>
// The numbers in the page are written when the page is built. The price, yield and annual
// dividend at the top refresh in the browser from stocks/q.json, which is rewritten every run.
// To keep the repo small, pages are only rewritten when: the file is missing, the template
// changed (PAGE_V), it is the Friday run, or PAGES=all is set.
// ---------------------------------------------------------------------------------------------
const PAGE_V = "3";
const SITE = "https://topdividendetfs.com";
const slugOf = s => s.toLowerCase().replace(/[^a-z0-9-]/g, "-");
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const usd = (v, d = 2) => v == null ? "-" : "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const usd0 = v => v == null ? "-" : "$" + Math.round(v).toLocaleString("en-US");
const pc = (v, d = 1) => v == null ? "-" : v.toFixed(d) + "%";
const spc = (v, d = 1) => v == null ? "-" : (v > 0 ? "+" : "") + v.toFixed(d) + "%";
const longDate = iso => iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "-";
const shortDate = iso => iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "-";
const perWord = { Monthly: "every month", Quarterly: "every quarter", "Semi-Annual": "twice a year", Annual: "once a year" };
const perYear = { Monthly: 12, Quarterly: 4, "Semi-Annual": 2, Annual: 1 };
const amt = v => { let t = v.toFixed(4).replace(/0+$/, ""); const d = (t.split(".")[1] || "").length; if (d < 2) t = v.toFixed(2); return "$" + t; };
const possessive = n => n + (/s$/i.test(n) ? "'" : "'s");

const BANNER = `<div class="banner">
        <a href="https://lsfunds.com/etfs/ovl" target="_blank" rel="noopener noreferrer"><img src="https://raw.githubusercontent.com/benjiesiegel1414/topdividendetfs-site/main/OVL%20new%20display%20ad%202.png" alt="OVL ETF by Liquid Strategies" loading="lazy" width="3034" height="375"></a>
        <small style="color:#666;font-size:.78em;font-weight:600">Sponsored By</small>
        <small style="color:#666;font-size:.78em;text-align:center;overflow-wrap:anywhere">Read carefully before investing. Prospectus: <a href="https://lsfunds.com/hubfs/Regulatory/Prospectus.pdf?hsLang=en" target="_blank" rel="noopener noreferrer" style="color:#666">https://lsfunds.com/hubfs/Regulatory/Prospectus.pdf?hsLang=en</a></small>
    </div>`;

const PAGE_CSS = `
html,body{margin:0;padding:0;overflow-x:hidden!important;width:100%}*,*::before,*::after{box-sizing:border-box}
:root{--green:#0F5C46;--green-dark:#0A3D2F;--green-deep:#062A20;--green-shine:#16A374;--green-light:#E6F5EE;--gold:#FFD700;--red:#e74c3c;--pos:#12925F;--text:#26332f;--mut:#66756f;--line:#e2eae6}
body{font-family:'Lato',Arial,sans-serif;background:#f4f6f5;color:var(--text);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:var(--green)}
header.top{position:relative;padding:15px 20px;color:#fff;text-align:center;cursor:pointer;background:linear-gradient(135deg,var(--green-deep) 0%,var(--green-dark) 45%,#0E6B50 100%);box-shadow:0 2px 8px rgba(0,0,0,.25);overflow:hidden}
header.top::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.14),rgba(255,255,255,0) 55%);pointer-events:none}
.logo{font-size:clamp(22px,6vw,36px);font-weight:900;position:relative;z-index:1}
.logo .tag{display:inline-block;vertical-align:middle;margin-left:10px;font-size:.42em;letter-spacing:1px;text-transform:uppercase;background:linear-gradient(135deg,#FFD700,#FFA500);color:var(--green-deep);padding:4px 10px;border-radius:6px}
.header-pro-btn{position:absolute;right:20px;top:50%;transform:translateY(-50%);z-index:2;padding:8px 16px;background:linear-gradient(135deg,#FFD700,#FFA500);color:var(--green-deep);font-weight:900;font-size:.85em;border:2px solid #FF8C00;border-radius:8px;text-decoration:none;box-shadow:0 4px 12px rgba(255,215,0,.4)}
@media(max-width:768px){.header-pro-btn{position:static;transform:none;display:inline-block;margin-top:10px;padding:6px 12px;font-size:.75em}}
.site-network-bar{background:#fff;border-bottom:1px solid #ddd;padding:8px 0}
.site-network-track{max-width:1700px;margin:0 auto;padding:0 15px;display:flex;align-items:center;gap:8px;overflow-x:auto;white-space:nowrap;scrollbar-width:none}
.site-network-track::-webkit-scrollbar{display:none}
@media(min-width:1150px){.site-network-track{justify-content:center}}
.site-network-label{font-size:.68em;text-transform:uppercase;letter-spacing:.5px;color:#999;font-weight:900;flex-shrink:0}
.site-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:999px;border:1px solid #1A3C34;background:#fff;color:#1A3C34;font-size:.8em;font-weight:700;text-decoration:none;flex-shrink:0}
.site-pill:hover,.site-pill.current{background:#1A3C34;color:#fff}
.site-network-track{flex-wrap:wrap;justify-content:center;gap:4px;row-gap:6px;overflow:visible}.site-pill{padding:4px 8px;font-size:.66em;gap:3px}.site-network-track{padding:0 10px}
@media(max-width:760px){.site-network-track{flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto}}
.hero{position:relative;overflow:hidden;color:#fff;background:radial-gradient(1000px 460px at 88% -10%,rgba(255,215,0,.2),transparent 60%),radial-gradient(800px 460px at -10% 110%,rgba(22,163,116,.45),transparent 60%),linear-gradient(135deg,var(--green-deep),var(--green-dark) 55%,#0E6B50)}
.hero::after{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:44px 44px;pointer-events:none}
.hero-in{position:relative;z-index:1;max-width:1120px;margin:0 auto;padding:30px 22px 34px}
.crumb{font-size:.82em;font-weight:700;color:#a9d3c3}.crumb a{color:#d6efe5;text-decoration:none}
.h-top{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;flex-wrap:wrap;margin-top:14px}
.tk{display:inline-flex;align-items:center;gap:10px;flex-wrap:wrap}
.tk b{background:linear-gradient(135deg,#FFD700,#FFA500);color:var(--green-deep);font-weight:900;border-radius:10px;padding:5px 13px;font-size:1.15em;letter-spacing:.5px}
.tk span{font-size:.8em;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#bfe3d5}
h1{font-size:clamp(1.8em,4.6vw,2.75em);line-height:1.08;font-weight:900;margin:12px 0 0;letter-spacing:-.5px;color:#fff}
.tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
.tg{font-size:.74em;font-weight:900;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.2)}
.tg.king{background:linear-gradient(135deg,#FFD700,#FFA500);color:#5a3a00;border:0}.tg.arist{background:#e7ecff;color:#2b3f9e;border:0}.tg.cut{background:#fdecea;color:#c0392b;border:0}
.px{text-align:right}.px b{display:block;font-size:2.3em;font-weight:900;line-height:1;font-variant-numeric:tabular-nums}
.px .chg{font-weight:900;font-size:1.05em}.px .chg.up{color:#6fe3ae}.px .chg.dn{color:#ff9d92}.px small{display:block;color:#a9d3c3;font-weight:700;font-size:.8em;margin-top:4px}
.tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin-top:24px}
.tile{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:14px 14px 12px;backdrop-filter:blur(4px)}
.tile.big{background:linear-gradient(145deg,rgba(255,215,0,.22),rgba(255,255,255,.08));border-color:rgba(255,215,0,.5)}
.tile em{display:block;font-style:normal;font-size:.68em;font-weight:900;letter-spacing:.9px;text-transform:uppercase;color:#bfe3d5}
.tile b{display:block;font-size:1.65em;font-weight:900;line-height:1.15;margin-top:4px;font-variant-numeric:tabular-nums}
.tile.big b{color:var(--gold)}
.tile small{display:block;font-size:.76em;color:#bfe3d5;font-weight:700;margin-top:2px}
.wrap{max-width:1120px;margin:0 auto;padding:24px 22px 50px}
.card{background:#fff;border:1px solid var(--line);border-radius:18px;padding:26px 28px;margin-bottom:20px;box-shadow:0 2px 10px rgba(6,42,32,.04)}
.kick{font-size:.74em;font-weight:900;letter-spacing:1.5px;text-transform:uppercase;color:var(--green-shine);margin:0 0 4px}
h2{font-size:1.55em;line-height:1.2;font-weight:900;color:var(--green-deep);margin:0 0 8px}
.sub{color:var(--mut);margin:0 0 16px}
.glance{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:10px}
.glance li{position:relative;padding:12px 14px 12px 46px;background:#f6faf8;border:1px solid var(--line);border-radius:12px}
.glance li::before{content:"";position:absolute;left:14px;top:14px;width:22px;height:22px;border-radius:50%;background:var(--green-shine) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M5.5 10.5l3 3 6-7' fill='none' stroke='%23fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/20px}
.glance li.warn::before{background:#e0a100 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M10 5v6M10 14.2v.3' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E") center/20px}
.glance b{color:var(--green-deep)}
.g2{display:grid;grid-template-columns:1.15fr 1fr;gap:26px;align-items:start}
.calc{background:linear-gradient(135deg,var(--green-deep),var(--green) 70%,var(--green-shine));color:#fff;border:0}
.calc h2{color:#fff}.calc .sub{color:#cfe9df}.calc .kick{color:var(--gold)}
.calc label{display:block;font-size:.76em;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#bfe3d5;margin-bottom:6px}
.calc .inp{display:flex;align-items:center;background:#fff;border-radius:12px;padding:0 14px;max-width:320px}
.calc .inp span{color:var(--mut);font-weight:900;font-size:1.3em}
.calc input{border:0;outline:0;font:900 1.5em 'Lato',sans-serif;color:var(--green-deep);width:100%;padding:12px 8px;background:transparent}
.calc .quick{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.calc .quick button{font:900 .82em 'Lato',sans-serif;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;border-radius:999px;padding:6px 12px;cursor:pointer}
.calc .out{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.calc .out div{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-radius:12px;padding:12px 14px}
.calc .out em{display:block;font-style:normal;font-size:.68em;font-weight:900;letter-spacing:.9px;text-transform:uppercase;color:#bfe3d5}
.calc .out b{font-size:1.5em;font-weight:900;font-variant-numeric:tabular-nums}.calc .out div.hi b{color:var(--gold)}
.calc .fine{font-size:.78em;color:#bfe3d5;margin:12px 0 0}
svg.ch{width:100%;height:auto;display:block}
.pay{width:100%;border-collapse:collapse;font-size:.95em}
.pay th{text-align:left;font-size:.72em;letter-spacing:.9px;text-transform:uppercase;color:var(--mut);font-weight:900;padding:8px 10px;border-bottom:2px solid var(--line)}
.pay td{padding:9px 10px;border-bottom:1px solid #eef2f0;font-variant-numeric:tabular-nums}.pay td.r,.pay th.r{text-align:right}
.pay tr:last-child td{border-bottom:0}.pay .up{color:var(--pos);font-weight:900}.pay .dn{color:var(--red);font-weight:900}
.kv{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.kv div{background:#f6faf8;border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.kv em{display:block;font-style:normal;font-size:.68em;font-weight:900;letter-spacing:.9px;text-transform:uppercase;color:var(--mut)}
.kv b{font-size:1.25em;font-weight:900;color:var(--green-deep);font-variant-numeric:tabular-nums}.kv b.pos{color:var(--pos)}.kv b.neg{color:var(--red)}
.kv small{display:block;font-size:.78em;color:var(--mut);font-weight:700}
.lg{display:flex;gap:16px;flex-wrap:wrap;font-size:.84em;font-weight:900;color:var(--mut);margin:0 0 6px}.lg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.rng{margin-top:18px}.rng .bar{position:relative;height:10px;border-radius:9px;background:linear-gradient(90deg,#f3c9c4,#f3e7b8,#bfe8d4)}
.rng .dot{position:absolute;top:50%;width:20px;height:20px;border-radius:50%;background:var(--green-deep);border:4px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);transform:translate(-50%,-50%)}
.rng .ends{display:flex;justify-content:space-between;font-size:.84em;font-weight:900;color:var(--mut);margin-top:8px}
.note{font-size:.84em;color:var(--mut);margin:12px 0 0}
.peers{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.peer{display:block;text-decoration:none;background:#f6faf8;border:1px solid var(--line);border-radius:14px;padding:14px 16px;transition:transform .15s,box-shadow .15s,border-color .15s}
.peer:hover{transform:translateY(-2px);box-shadow:0 10px 22px rgba(6,42,32,.1);border-color:var(--green-shine)}
.peer b{color:var(--green-deep);font-size:1.1em}.peer span{float:right;font-weight:900;color:var(--pos)}.peer small{display:block;color:var(--mut);font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.more{display:inline-block;margin-top:14px;font-weight:900;text-decoration:none}
.banner{width:100%;max-width:1000px;margin:6px auto 22px;display:flex;flex-direction:column;align-items:center;gap:6px}.banner img{display:block;max-width:100%;height:auto;border-radius:6px}
.pro-box{background:linear-gradient(135deg,var(--green-deep),var(--green) 60%,var(--green-shine));color:#fff;border-radius:18px;padding:28px 24px;margin:0 0 20px;text-align:center;box-shadow:0 6px 20px rgba(6,42,32,.3)}
.pro-box h3{color:var(--gold);font-size:1.3em;font-weight:900;margin:0 0 8px}.pro-box p{color:rgba(255,255,255,.88);max-width:680px;margin:0 auto 14px}
.pro-box a{display:inline-block;background:var(--gold);color:var(--green-deep);font-weight:900;padding:12px 26px;border-radius:10px;text-decoration:none}
details.q{border:1px solid var(--line);border-radius:12px;padding:0 16px;margin-bottom:8px;background:#fff}
details.q summary{cursor:pointer;font-weight:900;color:var(--green-deep);padding:14px 0;list-style:none;display:flex;justify-content:space-between;gap:12px}
details.q summary::-webkit-details-marker{display:none}details.q summary::after{content:"+";font-size:1.3em;line-height:1;color:var(--green-shine)}details.q[open] summary::after{content:"\\2013"}
details.q p{margin:0 0 14px;color:#445}
.disclaimer{font-size:.84em;color:#666;margin:20px auto;max-width:900px;line-height:1.5;text-align:center}
.footer{font-size:.9em;color:#666;margin:20px auto 10px;padding-top:10px;border-top:1px solid #ddd;max-width:900px;text-align:center}.footer a{color:#1A3C34;text-decoration:none}
@media(max-width:980px){.tiles{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:1fr}.peers{grid-template-columns:1fr 1fr}}
@media(max-width:640px){.hero-in{padding:22px 16px 26px}.wrap{padding:18px 14px 40px}.card{padding:20px 16px}.tiles{grid-template-columns:1fr 1fr}.tile b{font-size:1.4em}.px{text-align:left}.px b{font-size:1.9em}.kv{grid-template-columns:1fr 1fr}.peers{grid-template-columns:1fr}.calc .out{grid-template-columns:1fr 1fr}h2{font-size:1.3em}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;

// annual dividend bars
function barsSVG(ann, thisYear) {
  const ys = Object.keys(ann).map(Number).sort((a, b) => a - b).slice(-11);
  if (ys.length < 2) return "";
  const W = 720, H = 250, L = 52, B = 30, T = 22, max = Math.max(...ys.map(y => ann[y])) * 1.14, bw = (W - L - 8) / ys.length;
  let o = "";
  for (let g = 0; g <= 3; g++) { const v = max * g / 3, yy = T + (H - T - B) * (1 - g / 3); o += `<line x1="${L}" x2="${W - 6}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#e6eeea"/><text x="${L - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#8a9893">$${v.toFixed(2)}</text>`; }
  ys.forEach((y, i) => {
    const h = ann[y] / max * (H - T - B), x = L + i * bw + 4, w = bw - 8, ytd = y === thisYear;
    o += `<rect x="${x.toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="${ytd ? "#9ad9c0" : i === ys.length - (ys.includes(thisYear) ? 2 : 1) ? "#16A374" : "#0F5C46"}"><title>${y}${ytd ? " so far" : ""}: $${ann[y].toFixed(2)} per share</title></rect>` +
      `<text x="${(x + w / 2).toFixed(1)}" y="${(H - B - h - 6).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#44534e">$${ann[y].toFixed(2)}</text>` +
      `<text x="${(x + w / 2).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#8a9893">${ytd ? y + "*" : y}</text>`;
  });
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dividends paid per share by year">${o}</svg>`;
}
// growth of $10,000: with dividends reinvested vs price only
function growthSVG(pm) {
  if (!pm || pm.length < 13) return null;
  const a0 = pm[0][2], p0 = pm[0][1];
  const tr = pm.map(m => 10000 * m[2] / a0), po = pm.map(m => 10000 * m[1] / p0);
  const W = 720, H = 280, L = 58, B = 28, T = 14, R = 10;
  const mx = Math.max(...tr, ...po) * 1.05, mn = Math.min(...tr, ...po, 10000) * 0.92;
  const X = i => L + i / (pm.length - 1) * (W - L - R), Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  const path = a => a.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
  let o = `<defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16A374" stop-opacity=".28"/><stop offset="1" stop-color="#16A374" stop-opacity="0"/></linearGradient></defs>`;
  for (let g = 0; g <= 3; g++) { const v = mn + (mx - mn) * g / 3, yy = Y(v); o += `<line x1="${L}" x2="${W - R}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#e6eeea"/><text x="${L - 6}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#8a9893">$${Math.round(v / 100) / 10}k</text>`; }
  let lastY = null; pm.forEach((m, i) => { const y = m[0].slice(0, 4); if (y !== lastY && m[0].slice(5, 7) === "01") { o += `<text x="${X(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#8a9893">${y}</text>`; } lastY = y; });
  o += `<path d="${path(tr)}L${X(pm.length - 1).toFixed(1)} ${H - B}L${L} ${H - B}Z" fill="url(#gf)"/><path d="${path(po)}" fill="none" stroke="#9aa9a3" stroke-width="2" stroke-linejoin="round" stroke-dasharray="5 4"/><path d="${path(tr)}" fill="none" stroke="#0F5C46" stroke-width="3" stroke-linejoin="round"/>`;
  o += `<circle cx="${X(pm.length - 1).toFixed(1)}" cy="${Y(tr[tr.length - 1]).toFixed(1)}" r="5" fill="#0F5C46" stroke="#fff" stroke-width="2"/>`;
  return { svg: `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Growth of $10,000 with dividends reinvested versus price only">${o}</svg>`, end: tr[tr.length - 1], endPx: po[po.length - 1], years: Math.round((Date.parse(pm[pm.length - 1][0]) - Date.parse(pm[0][0])) / YEAR) };
}

function stockPage(s, all) {
  const X = s._x, sym = s.s, slug = slugOf(sym), url = `${SITE}/stocks/${slug}`;
  const thisYear = new Date().getUTCFullYear();
  const peersAll = all.filter(o => o.sec === s.sec && o.s !== sym && o.y != null);
  const med = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const secMed = med(all.filter(o => o.sec === s.sec).map(o => o.y));
  const isKing = s.tags.includes("King"), isAr = s.tags.includes("Aristocrat"), cut = s.tags.includes("Dividend Cut");
  const yrsTxt = s.yrs == null ? null : s.yrsEst === "25+" ? "25+" : String(s.yrs);
  const per = perYear[s.freq] || 0;
  const nextEx = X.nextEx;
  const G = growthSVG(X.pm);
  const yoc5 = s.p5 && s.div ? s.div / s.p5 * 100 : null, yoc10 = X.p10 && s.div ? s.div / X.p10 * 100 : null;
  const tags = s.tags.filter(t => !(t === "Aristocrat" && isKing)).map(t => `<span class="tg ${t === "King" ? "king" : t === "Aristocrat" ? "arist" : t === "Dividend Cut" ? "cut" : ""}">${t === "King" ? "👑 Dividend King" : t === "Aristocrat" ? "Dividend Aristocrat" : esc(t)}</span>`).join("");
  // at a glance
  const gl = [];
  gl.push(`<li><b>${usd(s.div)} a share per year.</b> ${esc(s.n)} pays ${perWord[s.freq] || "on an irregular schedule"}, which works out to a <b>${pc(s.y, 2)} dividend yield</b> at today's price${secMed != null ? `. The typical ${esc(s.sec)} stock we track yields ${pc(secMed, 2)}` : ""}.</li>`);
  if (cut) gl.push(`<li class="warn"><b>The dividend was cut${s.cut && s.cut.length > 4 ? " on " + longDate(s.cut) : ""}.</b> That reset its streak of yearly raises.</li>`);
  else if (yrsTxt != null && s.yrs >= 1) gl.push(`<li><b>${yrsTxt} ${s.yrs === 1 ? "year" : "years"} of dividend raises in a row${s.yrsEst === true ? " (estimated)" : ""}.</b> ${isKing ? "That makes it a Dividend King, a company with 50 or more straight years of increases." : isAr ? "That makes it a Dividend Aristocrat, an S&P 500 company with 25 or more straight years of increases." : s.yrs >= 10 ? "A streak of 10 or more years is a strong record." : "The streak is still young."}</li>`);
  else if (yrsTxt != null) gl.push(`<li class="warn"><b>No current streak of yearly dividend raises.</b> The payout was flat or lower in the most recent full year.</li>`);
  if (s.g5 != null) gl.push(`<li${s.g5 < 0 ? ' class="warn"' : ""}><b>Dividend growth of ${spc(s.g5)} a year over 5 years</b>${s.g10 != null ? ` and ${spc(s.g10)} a year over 10 years` : ""}. ${s.g5 >= 7 ? "That is fast growth for a dividend stock." : s.g5 >= 3 ? "That has kept pace with or beaten typical inflation." : s.g5 >= 0 ? "That is slow growth, so the income barely rises on its own." : "The payout is smaller than it was 5 years ago."}</li>`);
  if (G) gl.push(`<li><b>$10,000 invested ${G.years} years ago would be about ${usd0(G.end)} today</b> with dividends reinvested, or ${usd0(G.endPx)} from the share price alone.</li>`);
  if (s.decay) gl.push(`<li${s.decay === "YES" ? ' class="warn"' : ""}><b>${s.decay === "YES" ? "The share price is lower than 5 years ago" : "The share price is higher than 5 years ago"}</b> (${usd(s.p5)} then, ${usd(s.px)} now)${s.decay === "YES" ? ", so some of the income has been offset by a falling price." : ", so the income has not come at the cost of the share price."}</li>`);
  // payouts table (most recent 8)
  const reg = X.reg, rows = [];
  for (let i = reg.length - 1; i >= Math.max(1, reg.length - 8); i--) { const ch = (reg[i][1] / reg[i - 1][1] - 1) * 100; rows.push(`<tr><td>${shortDate(reg[i][0])}</td><td class="r">${amt(reg[i][1])}</td><td class="r">${Math.abs(ch) < 0.05 ? '<span style="color:#9aa">No change</span>' : `<span class="${ch > 0 ? "up" : "dn"}">${spc(ch)}</span>`}</td></tr>`); }
  const faq = [
    [`What is ${possessive(s.n)} dividend yield?`, `${s.n} ($${sym}) has a dividend yield of ${pc(s.y, 2)} as of ${longDate(s.pxDate)}. That is based on an annual dividend of ${usd(s.div)} a share and a share price of ${usd(s.px)}.`],
    [`How much does $${sym} pay in dividends per share?`, `$${sym} pays about ${usd(s.div)} a share per year${s.lastDiv != null && per ? `, paid ${s.freq.toLowerCase()} at ${usd(s.lastDiv, s.lastDiv < 1 ? 4 : 2)} per payment` : ""}. On 100 shares that is about ${usd0(s.div * 100)} a year.`],
    [`How often does ${s.n} pay dividends?`, `${s.n} pays its dividend ${perWord[s.freq] || "on an irregular schedule"}${per ? ` (${per} ${per === 1 ? "time" : "times"} a year)` : ""}. The most recent ex-dividend date was ${longDate(s.exDate)}.`],
    [`How many years in a row has ${s.n} raised its dividend?`, cut ? `${s.n} cut its dividend${s.cut && s.cut.length > 4 ? " on " + longDate(s.cut) : ""}, which reset its streak of yearly raises.` : yrsTxt == null ? `We do not track a streak for $${sym} because it pays in another currency, so the dollar amount moves with exchange rates.` : `${s.n} has raised its dividend ${yrsTxt} ${s.yrs === 1 ? "year" : "years"} in a row${s.yrsEst === true ? ", estimated from its dividend history" : ""}.${isKing ? " It is a Dividend King." : isAr ? " It is a Dividend Aristocrat." : ""}`],
    [`Is $${sym}'s dividend growing?`, s.g5 == null ? `There is not enough dividend history to measure 5-year growth for $${sym} yet.` : `Over the last 5 years $${sym}'s dividend changed by ${spc(s.g5)} a year on average${s.g1 != null ? `, and by ${spc(s.g1)} over the last year` : ""}.`],
    [`What is ${possessive(s.n)} total return?`, `With dividends reinvested, $${sym} returned ${s.tr1 == null ? "-" : spc(s.tr1)} over the last year${s.tr5 != null ? `, ${spc(s.tr5)} a year over 5 years` : ""}${s.tr10 != null ? ` and ${spc(s.tr10)} a year over 10 years` : ""}.`]
  ];
  const peers = peersAll.sort((a, b) => Math.abs(a.y - s.y) - Math.abs(b.y - s.y)).slice(0, 6).sort((a, b) => b.y - a.y);
  const title = `${sym} Dividend: Yield, History & Growth (2026) | ${s.n}`.slice(0, 68);
  const desc = `${s.n} ($${sym}) pays ${usd(s.div)} a share per year, a ${pc(s.y, 2)} dividend yield, paid ${(s.freq || "").toLowerCase()}. See its dividend history, growth, ${yrsTxt != null && !cut ? yrsTxt + " years of raises, " : ""}total return and an income calculator.`;
  const ld = [{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" }, { "@type": "ListItem", position: 2, name: "Dividend Stocks", item: SITE + "/stocks/" }, { "@type": "ListItem", position: 3, name: `${s.n} (${sym})`, item: url }] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }];
  const rngPos = s.hi52 > s.lo52 ? Math.max(0, Math.min(100, (s.px - s.lo52) / (s.hi52 - s.lo52) * 100)) : 50;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<!-- page-v:${PAGE_V} -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="author" content="TopDividendETFs.com">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TopDividendETFs.com">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(s.n)} ($${sym}) Dividend: ${pc(s.y, 2)} Yield${yrsTxt != null && !cut && s.yrs >= 5 ? ", " + yrsTxt + " Years of Raises" : ""}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/images/top-dividend-stocks-card.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@TopDividendETFs">
<link rel="icon" href="/favicon.ico">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-B8TGV115DP"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-B8TGV115DP');</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style>${PAGE_CSS}</style>
</head>
<body>
<header class="top" onclick="location.href='/'">
    <div class="logo">TopDividendETFs.com <span class="tag">Stocks</span></div>
    <a href="https://topdividendetfspro.com/?utm_source=topdividendetfs&amp;utm_medium=stock_page&amp;utm_campaign=stocks" class="header-pro-btn" onclick="event.stopPropagation();gtag('event','pro_click',{placement:'header',page_path:location.pathname})">Go PRO! &#127942;</a>
</header>
<script src="/site-search.js"></script>
<div class="site-network-bar"><div class="site-network-track">
    <span class="site-network-label">Our Sites:</span>
    <a href="https://topdividendetfs.com/" class="site-pill current">&#128181; TopDividendETFs.com</a>
    <a href="https://weeklyetfs.com/" class="site-pill">&#128197; WeeklyETFs.com</a>
    <a href="https://monthlyetfs.com/" class="site-pill">&#128467;&#65039; MonthlyETFs.com</a>
    <a href="https://growthetfs.com/" class="site-pill">&#128200; GrowthETFs.com</a>
    <a href="https://topspaceetfs.com/" class="site-pill">&#128640; TopSpaceETFs.com</a>
    <a href="https://etftotalreturns.com/" class="site-pill">&#128202; ETFTotalReturns.com</a>
    <a href="https://topdividendtools.com/" class="site-pill">&#128736;&#65039; TopDividendTools.com</a>
    <a href="https://topetfs.com/" class="site-pill">&#128240; TopETFs.com</a>
    <a href="https://everythingetfs.com/" class="site-pill">🌐 EverythingETFs.com</a>
</div></div>

<div class="hero"><div class="hero-in">
    <div class="crumb"><a href="/">Home</a> &rsaquo; <a href="/stocks/">Dividend Stocks</a> &rsaquo; $${sym}</div>
    <div class="h-top">
        <div>
            <div class="tk"><b>$${sym}</b><span>${esc(s.sec)}</span></div>
            <h1>${esc(s.n)} Dividend</h1>
            ${tags ? `<div class="tags">${tags}</div>` : ""}
        </div>
        <div class="px"><b id="qPx">${usd(s.px)}</b>${s.chg != null ? `<span class="chg ${s.chg < 0 ? "dn" : "up"}" id="qChg">${spc(s.chg, 2)} today</span>` : '<span class="chg" id="qChg"></span>'}<small>Share price as of <span id="qDate">${shortDate(s.pxDate)}</span></small></div>
    </div>
    <div class="tiles">
        <div class="tile big"><em>Dividend yield</em><b id="qY">${pc(s.y, 2)}</b><small>at today's price</small></div>
        <div class="tile"><em>Annual dividend</em><b id="qDiv">${usd(s.div)}</b><small>per share</small></div>
        <div class="tile"><em>Years of raises</em><b>${cut ? "0" : yrsTxt ?? "-"}</b><small>${cut ? "dividend was cut" : yrsTxt == null ? "not tracked" : isKing ? "Dividend King" : isAr ? "Dividend Aristocrat" : s.yrsEst === true ? "in a row, est." : "in a row"}</small></div>
        <div class="tile"><em>Dividend growth</em><b>${s.g5 == null ? "-" : spc(s.g5)}</b><small>a year, last 5 years</small></div>
        <div class="tile"><em>Paid</em><b>${esc(s.freq === "Semi-Annual" ? "2x a year" : s.freq)}</b><small>${s.lastDiv != null ? usd(s.lastDiv, s.lastDiv < 1 ? 3 : 2) + " last payment" : "&nbsp;"}</small></div>
        <div class="tile"><em>Last ex-dividend</em><b style="font-size:1.25em;line-height:1.5">${shortDate(s.exDate)}</b><small>${nextEx ? "next est. " + new Date(nextEx + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : "&nbsp;"}</small></div>
    </div>
</div></div>

<div class="wrap">
    <section class="card">
        <p class="kick">At a glance</p>
        <h2>${esc(s.n)} ($${sym}) dividend in ${gl.length} points</h2>
        <ul class="glance">${gl.join("")}</ul>
        <p class="note">These points describe the data only. They are not a recommendation to buy or sell.</p>
    </section>

    ${BANNER}

    <section class="card calc" id="calc">
        <div class="g2">
            <div>
                <p class="kick">Income calculator</p>
                <h2>How much would $${sym} pay you?</h2>
                <p class="sub">Type an amount to see the dividend income at today's ${pc(s.y, 2)} yield.</p>
                <label for="cAmt">Amount invested</label>
                <div class="inp"><span>$</span><input id="cAmt" type="text" inputmode="numeric" value="10,000" aria-label="Amount invested in dollars"></div>
                <div class="quick"><button type="button" data-a="1000">$1,000</button><button type="button" data-a="10000">$10,000</button><button type="button" data-a="50000">$50,000</button><button type="button" data-a="100000">$100,000</button></div>
            </div>
            <div>
                <div class="out">
                    <div class="hi"><em>Per year</em><b id="cYr">-</b></div>
                    <div><em>Per month, on average</em><b id="cMo">-</b></div>
                    <div><em>Shares</em><b id="cSh">-</b></div>
                    <div><em>Needed for $500 a month</em><b id="cNeed">-</b></div>
                </div>
                <p class="fine">Before taxes. Assumes the current dividend stays the same. Dividends can be raised, cut or stopped at any time.</p>
            </div>
        </div>
    </section>

    <section class="card" id="history">
        <p class="kick">Dividend history</p>
        <h2>$${sym} dividends paid per share, by year</h2>
        <p class="sub">Regular dividends only. One-time special dividends are left out so they do not distort the trend.</p>
        <div class="g2">
            <div>${barsSVG(X.ann, thisYear) || "<p>Not enough dividend history yet.</p>"}${X.ann[thisYear] != null ? `<p class="note">*${thisYear} is the total paid so far this year.</p>` : ""}</div>
            <div>${rows.length ? `<table class="pay"><thead><tr><th>Ex-dividend date</th><th class="r">Per share</th><th class="r">Change</th></tr></thead><tbody>${rows.join("")}</tbody></table>` : "<p>No recent payouts on record.</p>"}</div>
        </div>
    </section>

    <section class="card" id="growth">
        <p class="kick">Dividend growth</p>
        <h2>How fast is ${possessive(esc(s.n))} dividend growing?</h2>
        <p class="sub">Average change per year in the total dividends paid over each period.</p>
        <div class="kv">
            <div><em>Last 1 year</em><b class="${s.g1 > 0 ? "pos" : s.g1 < 0 ? "neg" : ""}">${spc(s.g1)}</b></div>
            <div><em>Last 5 years</em><b class="${s.g5 > 0 ? "pos" : s.g5 < 0 ? "neg" : ""}">${spc(s.g5)}</b><small>per year</small></div>
            <div><em>Last 10 years</em><b class="${s.g10 > 0 ? "pos" : s.g10 < 0 ? "neg" : ""}">${spc(s.g10)}</b><small>per year</small></div>
            <div><em>Yield if bought 5 years ago</em><b>${pc(yoc5, 2)}</b><small>on a ${usd(s.p5)} share price</small></div>
            <div><em>Yield if bought 10 years ago</em><b>${pc(yoc10, 2)}</b><small>${X.p10 ? "on a " + usd(X.p10) + " share price" : "not enough history"}</small></div>
            <div><em>Trailing 12-month yield</em><b>${pc(s.ttmY, 2)}</b><small>dividends actually paid</small></div>
        </div>
        <p class="note">"Yield if bought" is today's annual dividend divided by the share price back then. It shows how a growing dividend raises the income on an older purchase.</p>
    </section>

    <section class="card" id="returns">
        <p class="kick">Price and total return</p>
        <h2>What $10,000 in $${sym} turned into</h2>
        ${G ? `<p class="sub">Invested ${G.years} years ago. The solid line reinvests every dividend. The dashed line is the share price alone.</p><div class="lg"><span><i style="background:#0F5C46"></i>With dividends reinvested: ${usd0(G.end)}</span><span><i style="background:#9aa9a3"></i>Share price only: ${usd0(G.endPx)}</span></div>${G.svg}` : `<p class="sub">Not enough price history for a chart yet.</p>`}
        <div class="kv" style="margin-top:18px">
            <div><em>Total return, 1 year</em><b class="${s.tr1 > 0 ? "pos" : s.tr1 < 0 ? "neg" : ""}">${spc(s.tr1)}</b></div>
            <div><em>Total return, 5 years</em><b class="${s.tr5 > 0 ? "pos" : s.tr5 < 0 ? "neg" : ""}">${spc(s.tr5)}</b><small>per year</small></div>
            <div><em>Total return, 10 years</em><b class="${s.tr10 > 0 ? "pos" : s.tr10 < 0 ? "neg" : ""}">${spc(s.tr10)}</b><small>per year</small></div>
            <div><em>Price decay, 5 years</em><b class="${s.decay === "NO" ? "pos" : s.decay === "YES" ? "neg" : ""}">${s.decay || "-"}</b><small>${s.decay ? usd(s.p5) + " then, " + usd(s.px) + " now" : "under 5 years of history"}</small></div>
            <div><em>Worst drop, last 5 years</em><b class="neg">${pc(s.mdd)}</b><small>from a peak, dividends included</small></div>
            <div><em>Trading since</em><b>${s.since <= 1985 ? "Before 1985" : s.since}</b></div>
        </div>
        <div class="rng"><div class="lg" style="margin-bottom:10px"><span>52-week range</span><span style="margin-left:auto">${spc(s.offHi)} from the high</span></div><div class="bar"><span class="dot" style="left:${rngPos.toFixed(1)}%"></span></div><div class="ends"><span>Low ${usd(s.lo52)}</span><span>High ${usd(s.hi52)}</span></div></div>
    </section>

    ${peers.length ? `<section class="card" id="peers">
        <p class="kick">Compare</p>
        <h2>Other ${esc(s.sec)} dividend stocks</h2>
        <p class="sub">The ${esc(s.sec)} stocks we track with yields closest to $${sym}.</p>
        <div class="peers">${peers.map(p => `<a class="peer" href="/stocks/${slugOf(p.s)}"><span>${pc(p.y, 2)}</span><b>$${p.s}</b><small>${esc(p.n)}${p.yrs >= 25 && !p.tags.includes("Dividend Cut") ? " · " + (p.yrsEst === "25+" ? "25+" : p.yrs) + " yrs of raises" : ""}</small></a>`).join("")}</div>
        <a class="more" href="/stocks/">See all ${all.length} dividend stocks in the screener &rarr;</a>
    </section>` : ""}

    <div class="pro-box">
        <h3>&#128274; Want this level of detail for 190+ income ETFs?</h3>
        <p>TopDividendETFsPRO gives you ratings, tax grades, live yields, price decay and total returns for every top dividend ETF, plus watchlists you can save and download.</p>
        <a href="https://topdividendetfspro.com/?utm_source=topdividendetfs&amp;utm_medium=stock_page&amp;utm_campaign=stocks" target="_blank" rel="noopener" onclick="gtag('event','pro_click',{placement:'stock_page_box',page_path:location.pathname})">Unlock PRO &rarr;</a>
    </div>

    <section class="card" id="faq">
        <p class="kick">FAQ</p>
        <h2>${esc(s.n)} dividend questions</h2>
        ${faq.map(([q, a], i) => `<details class="q"${i === 0 ? " open" : ""}><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}
    </section>

    ${BANNER}

    <p class="disclaimer"><strong>Disclaimer:</strong> TopDividendETFs.com is published by Dividend Empire LLC for educational &amp; entertainment purposes only. We are not financial advisors, and nothing here is financial advice, a recommendation, or a solicitation to buy or sell any security. Stock data is compiled from public sources, may be delayed, inaccurate, or outdated, and may differ from the company's own figures. Dividends are never guaranteed and can be cut at any time. Years of raises marked "est." are estimated from the dividend history. Past performance does not guarantee future results.</p>
    <footer class="footer"><p><a href="/stocks/">All Dividend Stocks</a> | <a href="/stocks/directory">Stock Directory</a> | <a href="/">Top Dividend ETFs</a> | <a href="/terms-of-use.html">Terms of Use</a> | <a href="/privacy-policy.html">Privacy Policy</a> | <a href="https://topdividendetfs.com/blog">BLOG</a> | <a href="https://topdividendetfs.com/advertise" style="display:inline-block;background:#1A3C34;color:#fff;font-weight:800;padding:7px 16px;border-radius:999px;margin:6px 4px;letter-spacing:.02em;text-decoration:none">Advertise With Us</a></p></footer>
</div>
<script>
(function(){
  var SYM=${JSON.stringify(sym)},Y=${s.y ?? 0},PX=${s.px ?? 0},DIV=${s.div ?? 0};
  function $(i){return document.getElementById(i)}
  function m(v,d){return '$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})}
  function calc(){var a=parseFloat(($('cAmt').value||'').replace(/[^0-9.]/g,''))||0,yr=a*Y/100;$('cYr').textContent=m(yr,0);$('cMo').textContent=m(yr/12,yr/12<100?2:0);$('cSh').textContent=PX?(a/PX).toLocaleString('en-US',{maximumFractionDigits:1}):'-';$('cNeed').textContent=Y?m(6000/(Y/100),0):'-'}
  $('cAmt').addEventListener('input',function(){var n=this.value.replace(/[^0-9]/g,'');this.value=n?Number(n).toLocaleString('en-US'):'';calc()});
  document.querySelectorAll('.quick button').forEach(function(b){b.addEventListener('click',function(){$('cAmt').value=Number(b.getAttribute('data-a')).toLocaleString('en-US');calc();try{gtag('event','stock_calc',{symbol:SYM})}catch(e){}})});
  calc();
  fetch('/stocks/q.json?t='+Math.floor(Date.now()/6e5)).then(function(r){return r.json()}).then(function(d){var q=d.q&&d.q[SYM];if(!q)return;PX=q[0];Y=q[2];DIV=q[3];
    $('qPx').textContent=m(PX,2);if(q[1]!=null){var c=$('qChg');c.textContent=(q[1]>0?'+':'')+q[1].toFixed(2)+'% today';c.className='chg '+(q[1]<0?'dn':'up')}
    $('qY').textContent=Y.toFixed(2)+'%';$('qDiv').textContent=m(DIV,2);$('qDate').textContent=new Date(q[4]+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});calc()}).catch(function(){});
})();
</script>
<script src="/sticky-ad.js" defer></script>
</body>
</html>
`;
}

function directoryPage(all) {
  const secs = [...new Set(all.map(s => s.sec))].sort();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="index, follow">
<title>Dividend Stock Directory: All ${all.length} Stocks by Sector | TopDividendETFs.com</title>
<meta name="description" content="Every dividend stock we track, grouped by sector, with the current yield and a link to each stock's full dividend page: history, growth, years of raises and total return.">
<link rel="canonical" href="${SITE}/stocks/directory">
<link rel="icon" href="/favicon.ico">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-B8TGV115DP"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-B8TGV115DP');</script>
<link href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&display=swap" rel="stylesheet">
<style>${PAGE_CSS}
.dir{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.dir a{display:flex;justify-content:space-between;gap:8px;text-decoration:none;background:#f6faf8;border:1px solid var(--line);border-radius:10px;padding:9px 12px;font-size:.92em}
.dir a:hover{border-color:var(--green-shine)}.dir b{color:var(--green-deep)}.dir span{color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;margin-left:6px}.dir em{font-style:normal;font-weight:900;color:var(--pos)}
@media(max-width:980px){.dir{grid-template-columns:1fr 1fr}}@media(max-width:640px){.dir{grid-template-columns:1fr}}
</style>
</head>
<body>
<header class="top" onclick="location.href='/'"><div class="logo">TopDividendETFs.com <span class="tag">Stocks</span></div><a href="https://topdividendetfspro.com/" class="header-pro-btn" onclick="event.stopPropagation()">Go PRO! &#127942;</a></header>
<script src="/site-search.js"></script>
<div class="hero"><div class="hero-in"><div class="crumb"><a href="/">Home</a> &rsaquo; <a href="/stocks/">Dividend Stocks</a> &rsaquo; Directory</div><h1>Dividend Stock Directory</h1><p style="color:#d6efe5;max-width:700px;margin:10px 0 0">All ${all.length} dividend stocks we track, grouped by sector. Tap any stock for its dividend history, growth, years of raises, total return and an income calculator.</p></div></div>
<div class="wrap">
${secs.map(sec => { const a = all.filter(s => s.sec === sec).sort((x, y) => x.s.localeCompare(y.s)); return `<section class="card"><h2>${esc(sec)} <span style="font-size:.6em;color:var(--mut);font-weight:700">${a.length} stocks</span></h2><div class="dir">${a.map(s => `<a href="/stocks/${slugOf(s.s)}"><b>$${s.s}</b><span>${esc(s.n)}</span><em>${pc(s.y, 2)}</em></a>`).join("")}</div></section>`; }).join("\n")}
<p class="disclaimer"><strong>Disclaimer:</strong> For educational &amp; entertainment purposes only. Nothing here is financial advice. Data may be delayed or inaccurate, and dividends can be cut at any time.</p>
<footer class="footer"><p><a href="/stocks/">Dividend Stock Screener</a> | <a href="/">Top Dividend ETFs</a> | <a href="https://topdividendetfs.com/blog">BLOG</a></p></footer>
</div>
<script src="/sticky-ad.js" defer></script>
</body>
</html>
`;
}

const rows = parseCSV(fs.readFileSync(UNIVERSE, "utf8")).slice(1).filter(r => r[0]);
let old = {}; try { for (const s of JSON.parse(fs.readFileSync(OUT, "utf8")).stocks) old[s.s] = s; } catch {}
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;   // for local testing
const out = []; let considered = 0;
for (const row of rows) {
  const sym = row[0].toUpperCase();
  if (ONLY && !ONLY.has(sym)) continue;
  let rec = null;
  let stale = false, nodiv = false;
  try { const res = await chart(sym); if (res) rec = build([sym, ...row.slice(1)], res); } catch (e) { console.log(sym, e.message); }
  if (rec === "stale") { rec = null; stale = true; }
  if (rec === "nodiv") { rec = null; nodiv = true; }
  if (!nodiv) considered++;
  // a one-day hiccup keeps yesterday's numbers, but never data older than STALE_DAYS
  if (!rec && !stale && !nodiv && old[sym] && old[sym].pxDate && Date.now() - Date.parse(old[sym].pxDate) <= STALE_DAYS * DAY) { rec = old[sym]; console.log("kept old data for", sym); }
  if (rec) out.push(rec); else if (!stale && !nodiv) console.log("no data for", sym, "- dropped");
  await sleep(150);
}
if (out.length < considered * 0.7) { console.error(`Only ${out.length} of ${considered} stocks loaded. Not saving, so the page keeps the last good data.`); process.exit(1); }
const slim = out.map(s => { const { _x, hist, ...rest } = s; return rest; });
fs.writeFileSync(OUT, JSON.stringify({ asOf: new Date().toISOString(), count: slim.length, stocks: slim }));
// small quotes file the stock pages read to refresh the price and yield: symbol -> [price, day change %, yield %, annual dividend, price date]
fs.writeFileSync(path.join(DIR, "q.json"), JSON.stringify({ asOf: new Date().toISOString(), q: Object.fromEntries(slim.map(s => [s.s, [s.px, s.chg, s.y, s.div, s.pxDate]])) }));
// pages
const allPages = process.env.PAGES === "all" || new Date().getUTCDay() === 5;
let wrote = 0;
for (const s of out) {
  if (!s._x) continue;                      // kept yesterday's numbers: leave its page alone
  const file = path.join(DIR, slugOf(s.s) + ".html");
  let need = allPages;
  if (!need) { try { need = !fs.readFileSync(file, "utf8").includes(`<!-- page-v:${PAGE_V} -->`); } catch { need = true; } }
  if (need) { fs.writeFileSync(file, stockPage(s, slim)); wrote++; }
}
// remove pages for stocks no longer on the list
if (!ONLY) { const keep = new Set(slim.map(s => slugOf(s.s) + ".html")); for (const f of fs.readdirSync(DIR)) { if (f.endsWith(".html") && f !== "index.html" && f !== "directory.html" && !keep.has(f)) { fs.unlinkSync(path.join(DIR, f)); console.log("removed page", f); } } }
fs.writeFileSync(path.join(DIR, "directory.html"), directoryPage(slim));
console.log(`stocks: ${slim.length} of ${rows.length} (${rows.length - considered} pay no dividend), pages written: ${wrote}`);
