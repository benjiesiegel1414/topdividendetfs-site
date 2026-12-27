/* TopDividendETFs sticky search header, on every page.
   Each page loads it right after its own <header> (scripts/add-search-header.mjs adds the tag),
   and it swaps that header for the logo + search + Go PRO bar.
   Search data: /data/search-index.json (ETFs, issuers, lists, articles; rebuilt by the Build ETF pages workflow). */
(function () {
  var css = `
html,body{overflow-x:clip!important}
header.tde-head{position:sticky;top:0;z-index:1000;padding:0;display:block;cursor:auto;width:100%;margin:0;box-sizing:border-box;background:#1A3C34;box-shadow:0 2px 10px rgba(0,0,0,.18);font-family:inherit}
.tde-head .tde-in{max-width:1240px;margin:0 auto;padding:10px 20px;display:flex;align-items:center;gap:18px}
.tde-head .tde-logo{color:#fff;text-decoration:none;font-weight:900;font-size:23px;letter-spacing:-.3px;white-space:nowrap;display:flex;align-items:center;gap:9px}
.tde-head .tde-logo b{font-weight:900;color:#fff}.tde-logo i{font-style:normal;color:#7FD1B9}
.tde-head .tde-search{position:relative;flex:1;max-width:527px;margin:0 auto}
.tde-head .tde-box{display:flex;align-items:center;gap:10px;background:#fff;border-radius:10px;padding:0 11px;height:39px;border:2px solid transparent;transition:border-color .15s,box-shadow .15s}
.tde-head .tde-box:focus-within{border-color:#FFD700;box-shadow:0 0 0 4px rgba(255,215,0,.25)}
.tde-head .tde-box svg{flex-shrink:0;color:#2E5D54}
.tde-head .tde-box input{flex:1;border:0;outline:0;font:inherit;font-size:14.5px;color:#14231f;background:transparent;min-width:0}
.tde-head .tde-box input::placeholder{color:#7b8a86}
.tde-head .tde-box kbd{font:700 12px/1 inherit;color:#5b6b67;border:1px solid #cfd8d5;border-radius:6px;padding:4px 7px;background:#f4f7f6}
.tde-head .tde-dd{position:absolute;left:0;right:0;top:calc(100% + 8px);background:#fff;border-radius:14px;box-shadow:0 18px 50px rgba(10,40,34,.28);border:1px solid #dfe7e4;overflow:hidden;display:none;max-height:min(70vh,560px);overflow-y:auto;text-align:left}
.tde-head .tde-dd.open{display:block}
.tde-head .tde-g{padding:8px 0 4px;border-top:1px solid #eef2f1}
.tde-head .tde-g:first-child{border-top:0}
.tde-head .tde-gh{font-size:11px;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#6b7c78;padding:4px 16px 6px}
.tde-head .tde-r{display:flex;align-items:center;gap:12px;padding:9px 16px;text-decoration:none;color:#14231f;cursor:pointer}
.tde-head .tde-r:hover,.tde-head .tde-r.on{background:#EEF7F4}
.tde-head .tde-ic{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:16px;flex-shrink:0;background:#E3F1EC}
.tde-head .tde-sym{min-width:56px;font-weight:900;font-size:15px;color:#1A3C34}
.tde-head .tde-nm{flex:1;min-width:0;font-size:14px;color:#3f504c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tde-head .tde-nm b{color:#14231f}
.tde-head .tde-y{font-size:12.5px;font-weight:800;color:#0B7A55;background:#E2F3EA;border-radius:6px;padding:3px 7px;white-space:nowrap}
.tde-head .tde-gr{font-size:12px;font-weight:900;color:#1A3C34;border:1.5px solid #cfe0da;border-radius:6px;padding:2px 6px;min-width:30px;text-align:center}
.tde-head .tde-meta{font-size:12.5px;color:#6b7c78;white-space:nowrap}
.tde-head .tde-empty{padding:18px 16px;color:#6b7c78;font-size:14px}
.tde-head .tde-foot{display:flex;gap:14px;padding:9px 16px;border-top:1px solid #eef2f1;font-size:12px;color:#6b7c78;background:#fafcfb}
.tde-head .tde-foot kbd{border:1px solid #cfd8d5;border-radius:5px;padding:1px 5px;background:#fff;font-size:11px}
.tde-head .tde-pro{padding:9px 16px;background:linear-gradient(135deg,#FFD700,#FFA500);color:#1A3C34;font-weight:900;font-size:14px;border:2px solid #FF8C00;border-radius:10px;text-decoration:none;white-space:nowrap}
@media(max-width:760px){
 .tde-head .tde-in{flex-wrap:wrap;gap:10px;padding:10px 14px}
 .tde-head .tde-logo{font-size:20px;flex:1}
 .tde-head .tde-pro{padding:7px 12px;font-size:12.5px}
 .tde-head .tde-search{order:3;flex-basis:100%;max-width:none}
 .tde-head .tde-box{height:38px}.tde-head .tde-box input{font-size:16px}.tde-box kbd{display:none}
 .tde-head .tde-meta,.tde-head .tde-gr{display:none}
}
.tde-head,.tde-head *{box-sizing:border-box}
header.tde-head{line-height:1.2}
.tde-head a{margin:0;border:0;text-transform:none;letter-spacing:normal;box-shadow:none}
.tde-head .tde-pro{border:2px solid #FF8C00}
.tde-head .tde-logo svg{height:28px;width:auto;flex-shrink:0;display:block}
@media(max-width:760px){.tde-head .tde-logo svg{height:24px}}
@media(min-width:761px){.tde-head .tde-in{padding:9px 20px;gap:17px}.tde-head .tde-logo{font-size:22px}.tde-head .tde-logo svg{height:26.5px}.tde-head .tde-search{max-width:500px}.tde-head .tde-box{height:37px}.tde-head .tde-box input{font-size:14px}.tde-head .tde-pro{padding:8px 15px;font-size:13.3px}}
.tde-head .tde-gh{display:flex;justify-content:space-between;align-items:center}
.tde-head .tde-clr{font:inherit;font-size:11px;font-weight:800;letter-spacing:.5px;text-transform:uppercase;color:#2E5D54;background:none;border:0;cursor:pointer;padding:0}
.tde-head .tde-clr:hover{text-decoration:underline}
.tde-head .tde-pd{color:#6b7c78;font-size:12.5px;margin-left:6px}
.tde-head .tde-go{font-size:12px;font-weight:900;color:#2E5D54;white-space:nowrap}
@media(max-width:760px){.tde-head .tde-pd{display:none}}`;
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  if (document.getElementById('tdeHeadEl')) return;
  var wrap = document.createElement('div');
  wrap.innerHTML = '<header class="tde-head" id="tdeHeadEl"><div class="tde-in">' +
    '<a class="tde-logo" href="/"><svg viewBox="0 0 32 35" aria-hidden="true"><rect x="3" y="4.8" width="26" height="4.4" rx="2.2" fill="#34C78A"/><rect x="3" y="11.8" width="20" height="4.4" rx="2.2" fill="#6FD8AD"/><rect x="3" y="18.8" width="14" height="4.4" rx="2.2" fill="#B4EBD3"/><rect x="3" y="25.8" width="8" height="4.4" rx="2.2" fill="#FFFFFF"/></svg><span><b>TopDividendETFs</b><i>.com</i></span></a>' +
    '<div class="tde-search" role="search"><label class="tde-box"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
    '<input id="tdeQ" type="search" autocomplete="off" spellcheck="false" placeholder="Search ETFs, issuers, articles or pages. Try SPYI or Blog" aria-label="Search the site"><kbd>/</kbd></label>' +
    '<div class="tde-dd" id="tdeDD" role="listbox"></div></div>' +
        '<a class="tde-pro" href="https://topdividendetfspro.com/">Go PRO! 🏆</a></div></header>';
  var hd = wrap.firstChild, old = document.querySelector('body header');
  if (old) old.parentNode.removeChild(old);
  document.body.insertBefore(hd, document.body.firstChild);   // full width, above any page wrapper
  // Browser-tab icon (absolute paths so it works on /etfs/ pages too)
  [].forEach.call(document.querySelectorAll('link[rel~="icon"]'), function (l) { l.parentNode.removeChild(l); });
  [['image/svg+xml', '/favicon.svg'], ['image/x-icon', '/favicon.ico']].forEach(function (x) { var l = document.createElement('link'); l.rel = 'icon'; l.type = x[0]; l.href = x[1]; document.head.appendChild(l); });
  // Keep other sticky bars (filters etc.) from hiding under the header
  function offsetSticky() {
    var h = hd.offsetHeight;
    [].forEach.call(document.querySelectorAll('body *'), function (el) {
      if (hd.contains(el)) return;
      var cs = getComputedStyle(el);
      if (cs.position === 'sticky' && (cs.top === '0px' || el.dataset.tdeTop)) {
        // Sticky cells inside their own scroll box (table wrappers) stick to that box, not the page: leave them alone
        for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) { var o = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(o.overflowX + o.overflowY)) return; }
        el.dataset.tdeTop = 1; el.style.top = h + 'px';
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', offsetSticky); else offsetSticky();
  addEventListener('resize', offsetSticky);
  if (matchMedia('(max-width:760px)').matches) document.getElementById('tdeQ').placeholder = 'Search ETFs, issuers or articles';
  var q = document.getElementById('tdeQ'), dd = document.getElementById('tdeDD'), idx = null, sel = 0, rows = [];
  var idxP = null;
  function load() { return idxP || (idxP = fetch('/data/search-index.json').then(function (r) { return r.json(); }).then(function (d) { idx = d; return d; }).catch(function (e) { idxP = null; throw e; })); }
  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function score(it, w) {
    var s = (it.s || '').toLowerCase(), n = (it.n || '').toLowerCase(), is = (it.is || '').toLowerCase();
    if (s && s === w) return 100;
    if (it.t === 'i' && n === w) return 95;
    if (s && s.indexOf(w) === 0) return 80;
    if (it.t === 'i' && n.indexOf(w) === 0) return 75;
    if (is && is.indexOf(w) === 0) return 60;
    if (n.split(/[^a-z0-9&]+/).some(function (x) { return x.indexOf(w) === 0; })) return 40;
    if (n.indexOf(w) > -1) return 20;
    return 0;
  }
  // Site pages and quick links: type "blog", "advertise", "faq", "pro" etc. to jump straight there.
  var PAGES = [
    { n: 'Blog', d: 'All articles and guides', u: '/blog', ic: '📰', k: 'blog articles article posts post news guides reading' },
    { n: 'Advertise With Us', d: 'Sponsorships and ad placements', u: '/advertise', ic: '📣', k: 'advertise advertising ads ad sponsor sponsors sponsorship sponsorships partner partnership media kit promote marketing issuer' },
    { n: 'Contact', d: 'Business@TopDividendETFs.com', u: '/advertise', ic: '✉️', k: 'contact email reach support business' },
    { n: 'FAQ', d: 'Answers to common questions', u: '/FAQ', ic: '❓', k: 'faq faqs help questions question answers support' },
    { n: 'Home', d: 'TopDividendETFs.com homepage', u: '/', ic: '🏠', k: 'home homepage main start' },
    { n: 'All Dividend ETFs', d: 'Every ETF we track', u: '/etfs/', ic: '📊', k: 'etfs etf all list directory database funds browse' },
    { n: 'Highest Yield ETFs', d: 'Ranked by yield', u: '/etfs/highest-yield', ic: '💰', k: 'highest yield high yield yields top yield income' },
    { n: 'High Yield ETFs With No Price Decay', d: 'Big yields that held their value', u: '/top-15-highest-yield-etfs-no-price-decay', ic: '🛡️', k: 'price decay no decay nav erosion decay' },
    { n: 'Top Total Returns', d: 'Best total return ETFs', u: '/top-total-returns', ic: '📈', k: 'total return returns performance best performing top performers' },
    { n: 'Best Performing High Income ETFs for 2027', d: 'Top 50 by total return since inception', u: '/2027', ic: '🏅', k: '2027 best performing high income top 50 total return annualized best etfs steady payouts' },
    { n: 'Dividend ETFs Beating VOO', d: 'Income ETFs that beat the S&P 500', u: '/dividend-etfs-beating-voo', ic: '🏆', k: 'voo beat beating outperform s&p 500 sp500' },
    { n: 'Big Movers', d: 'Biggest price moves', u: '/big-movers', ic: '🚀', k: 'movers big movers gainers losers moves' },
    { n: 'Top Voted ETFs', d: 'Community favorites', u: '/top-voted-etfs', ic: '🗳️', k: 'voted votes vote community favorites popular' },
    { n: 'New ETFs', d: 'Recently launched funds', u: '/new-etfs', ic: '✨', k: 'new launches launch recent newest' },
    { n: 'Dividend Stocks', d: 'Dividend stock pages', u: '/stocks/', ic: '🏛️', k: 'stocks stock dividend stocks companies' },
    { n: 'How We Grade ETFs', d: 'Our A to F rating method', u: '/how-we-grade-etfs', ic: '🎓', k: 'grade grades grading rating ratings methodology how we grade' },
    { n: 'SCHD Dividend Calculator', d: 'Project your SCHD income', u: '/schd-dividend-calculator', ic: '🧮', k: 'calculator calculators calc tools tool schd calculator' },
    { n: 'CHPY ETF Calculator', d: 'CHPY income calculator', u: '/chpy-etf-calculator', ic: '🧮', k: 'calculator calculators chpy calculator tools' },
    { n: 'Dividend Investing for Beginners', d: 'Start here', u: '/dividend-investing-for-beginners', ic: '🌱', k: 'beginner beginners start learn basics new investor' },
    { n: 'TopDividendETFsPRO', d: 'Premium ETF terminal', u: 'https://topdividendetfspro.com/', ic: '🏆', k: 'pro premium terminal screener login log in sign in subscribe membership upgrade' },
    { n: 'WeeklyETFs.com', d: 'ETFs that pay weekly', u: 'https://weeklyetfs.com/', ic: '🗓️', k: 'weekly weekly etfs weekly dividend network' },
    { n: 'MonthlyETFs.com', d: 'ETFs that pay monthly', u: 'https://monthlyetfs.com/', ic: '🗓️', k: 'monthly monthly etfs monthly dividend network' },
    { n: 'GrowthETFs.com', d: 'Top growth ETFs', u: 'https://growthetfs.com/', ic: '🌿', k: 'growth growth etfs network' },
    { n: 'ETFTotalReturns.com', d: 'Total return data', u: 'https://etftotalreturns.com/', ic: '📈', k: 'total returns etftotalreturns network' },
    { n: 'TopETFs.com', d: 'ETF news and research', u: 'https://topetfs.com/', ic: '🗞️', k: 'topetfs research network' },
    { n: 'DividendProjection.com', d: 'Dividend income projections', u: 'https://dividendprojection.com/', ic: '🧮', k: 'projection projector dividend calculator network' },
    { n: 'TopDividendTools.com', d: 'Best dividend investing tools', u: 'https://topdividendtools.com/', ic: '🧰', k: 'tools tool apps trackers network' },
    { n: 'Privacy Policy', d: '', u: '/privacy-policy', ic: '🔒', k: 'privacy policy' },
    { n: 'Terms of Use', d: '', u: '/terms-of-use', ic: '📄', k: 'terms terms of use tos legal' }
  ];
  PAGES.forEach(function (p) { p.t = 'p'; });
  function pageScore(p, v) {
    var n = p.n.toLowerCase(), k = ' ' + p.k + ' ', words = k.trim().split(/\s+/);
    if (n === v || k.indexOf(' ' + v + ' ') > -1) return n === v || words[0] === v ? 300 : 250;
    if (n.indexOf(v) === 0) return 200;
    if (words.some(function (w) { return w.indexOf(v) === 0; }) && v.length >= 2) return 150;
    if (k.indexOf(' ' + v) > -1 || n.indexOf(v) > -1) return v.length >= 3 ? 100 : 0;
    return 0;
  }
  function searchPages(v) {
    v = v.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!v) return [];
    return PAGES.map(function (p) { return { p: p, sc: pageScore(p, v) }; }).filter(function (x) { return x.sc; })
      .sort(function (a, b) { return b.sc - a.sc; }).slice(0, 4).map(function (x) { return x.p; });
  }
  function search(v) {
    var words = v.toLowerCase().replace(/\$/g, '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    if (!idx) idx = [];
    var hits = idx.map(function (it) {
      var tot = 0; for (var i = 0; i < words.length; i++) { var sc = score(it, words[i]); if (!sc) return null; tot += sc; }
      return { it: it, sc: tot };
    }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc || (parseFloat(b.it.y) || 0) - (parseFloat(a.it.y) || 0); });
    var g = { p: searchPages(v), i: [], e: [], l: [], b: [] }, lim = { i: 3, e: 8, l: 3, b: 4 };
    hits.forEach(function (h) { var a = g[h.it.t]; if (a && a.length < lim[h.it.t]) a.push(h.it); });
    return g;
  }
  var shown = [], RKEY = 'tdeRecent';
  function recent() { try { return JSON.parse(localStorage.getItem(RKEY)) || []; } catch (x) { return []; } }
  function remember(it) { try { var r = recent().filter(function (x) { return x.u !== it.u; }); r.unshift(it); localStorage.setItem(RKEY, JSON.stringify(r.slice(0, 6))); } catch (x) {} }
  function row(it) {
    shown.push(it); return row1(it).replace('<a class="tde-r"', '<a class="tde-r" data-k="' + (shown.length - 1) + '"');
  }
  function row1(it) {
    if (it.t === 'e') return '<a class="tde-r" href="' + it.u + '"><span class="tde-sym">$' + esc(it.s) + '</span><span class="tde-nm">' + esc(it.n) + '</span><span class="tde-y">' + esc(it.y) + ' yield</span><span class="tde-gr">' + esc(it.g) + '</span></a>';
    if (it.t === 'i') return '<a class="tde-r" href="' + it.u + '"><span class="tde-ic">🏢</span><span class="tde-nm"><b>' + esc(it.n) + '</b> issuer page</span><span class="tde-meta">' + it.c + ' ETFs</span></a>';
    if (it.t === 'p') return '<a class="tde-r" href="' + it.u + '"><span class="tde-ic">' + it.ic + '</span><span class="tde-nm"><b>' + esc(it.n) + '</b>' + (it.d ? ' <span class="tde-pd">' + esc(it.d) + '</span>' : '') + '</span><span class="tde-go">Go &rarr;</span></a>';
    if (it.t === 'l') return '<a class="tde-r" href="' + it.u + '"><span class="tde-ic">📋</span><span class="tde-nm">' + esc(it.n) + '</span></a>';
    return '<a class="tde-r" href="' + it.u + '"><span class="tde-ic">📰</span><span class="tde-nm">' + esc(it.n) + '</span></a>';
  }
  var QUICK = ['/blog', '/etfs/highest-yield', '/top-15-highest-yield-etfs-no-price-decay', '/advertise', 'https://topdividendetfspro.com/'];
  function quick() { return '<div class="tde-g"><div class="tde-gh"><span>Quick links</span></div>' + QUICK.map(function (u) { return row(PAGES.filter(function (p) { return p.u === u; })[0]); }).join('') + '</div>'; }
  function foot() { return '<div class="tde-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>Enter</kbd> to open</span><span><kbd>Esc</kbd> to close</span></div>'; }
  function showRecent() {
    var r = recent(); shown = [];
    dd.innerHTML = (r.length ? '<div class="tde-g"><div class="tde-gh"><span>Recently viewed</span><button type="button" class="tde-clr">Clear</button></div>' + r.map(row).join('') + '</div>' : '') + quick() + foot();
    rows = [].slice.call(dd.querySelectorAll('.tde-r')); sel = 0; mark(); dd.classList.add('open');
  }
  function render() {
    if (!q.value.trim()) { showRecent(); return; }
    load().then(function () {
      var v = q.value; if (!v.trim()) { showRecent(); return; }   // always use what's in the box now
      shown = [];
      var g = search(v), H = { p: 'Pages', i: 'Issuers', e: 'ETFs', l: 'Lists', b: 'Articles' }, out = '';
      var vv = v.toLowerCase().replace(/\$/g, '').trim(), tick = g.e[0] && (g.e[0].s || '').toLowerCase() === vv;
      (tick ? ['e', 'p', 'i', 'l', 'b'] : ['p', 'i', 'e', 'l', 'b']).forEach(function (k) { if (g[k].length) out += '<div class="tde-g"><div class="tde-gh">' + H[k] + '</div>' + g[k].map(row).join('') + '</div>'; });
      dd.innerHTML = (out || '<div class="tde-empty">No matches for "' + esc(v) + '". Try a ticker like SCHD, an issuer like NEOS, or a page like Blog or Advertise.</div>' + quick()) +
        foot();
      rows = [].slice.call(dd.querySelectorAll('.tde-r')); sel = 0; mark(); dd.classList.add('open');
    });
  }
  function mark() { rows.forEach(function (r, i) { r.classList.toggle('on', i === sel); }); }
  q.addEventListener('input', render);
  q.addEventListener('focus', function () { load(); render(); });
  q.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, rows.length - 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); mark(); }
    else if (e.key === 'Enter' && rows[sel]) { e.preventDefault(); rows[sel].click(); }
    else if (e.key === 'Escape') { dd.classList.remove('open'); q.blur(); }
  });
  dd.addEventListener('click', function (e) {
    if (e.target.closest('.tde-clr')) { e.preventDefault(); try { localStorage.removeItem(RKEY); } catch (x) {} dd.classList.remove('open'); q.focus(); return; }
    var a = e.target.closest('.tde-r'); if (!a) return;
    if (shown[+a.dataset.k]) remember(shown[+a.dataset.k]);
    try { gtag('event', 'site_search_click', { query: q.value.trim().toLowerCase(), result: a.getAttribute('href') }); } catch (x) {}
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.tde-search')) dd.classList.remove('open'); });
  document.addEventListener('keydown', function (e) { if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });
})();
/* article side rails (outline, related reading) on blog posts */
(function(){try{var s=document.createElement('script');s.src='/article-rails.js';s.defer=true;document.head.appendChild(s);}catch(e){}})();
/* Sponsor banner image: serve it from this site instead of raw.githubusercontent.com (which some browsers, Safari included, fail to load). */
(function(){var N='/images/ovl-large-cap-equity-etf.png',R=/raw\.githubusercontent\.com\/benjiesiegel1414\/topdividendetfs-site\/main\/OVL(%20| )new(%20| )display/i;function fix(){try{[].forEach.call(document.querySelectorAll('img'),function(im){if(R.test(im.getAttribute('src')||''))im.src=N;});}catch(e){}}fix();document.addEventListener('DOMContentLoaded',fix);})();
