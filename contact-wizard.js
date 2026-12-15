/* Contact wizard for TopDividendETFs.com (used on /contact and /advertise).
   Drop <div data-contact-wizard></div> on a page; add data-mode="advertise" to skip
   straight to the advertising form. Messages are delivered to Business@TopDividendETFs.com
   through Web3Forms; if that ever fails, the visitor gets a ready-to-send email link. */
(function () {
  var TO = "Business@TopDividendETFs.com";
  var ENDPOINT = "https://api.web3forms.com/submit";
  var KEY = "343031e3-fd0f-4dc9-8f57-cf5161f736de"; // public Web3Forms form key
  var REASONS = [
    { id: "advertise", icon: "📣", t: "Advertise with us", d: "Sponsor a site, a post or a launch" },
    { id: "partner", icon: "🤝", t: "Partnership or collab", d: "Tools, creators and brands" },
    { id: "data", icon: "📊", t: "Data fix or ETF suggestion", d: "Spot something off or missing?" },
    { id: "pro", icon: "⭐", t: "PRO member help", d: "Access, billing or questions" },
    { id: "press", icon: "📰", t: "Press or media", d: "Quotes, interviews, features" },
    { id: "other", icon: "💬", t: "Something else", d: "Anything at all" }
  ];
  var INTERESTS = ["Site sponsorship", "X posts", "YouTube", "Sponsored research", "New fund launch", "Not sure yet"];
  var PLACE = {
    advertise: "Tell us about your fund or brand, your goals and timing.",
    partner: "What do you have in mind?",
    data: "Which ETF or page, and what should change?",
    pro: "What do you need help with? Include the email you signed up with.",
    press: "What are you working on, and what is your deadline?",
    other: "How can we help?"
  };
  var CSS = ".cw{--g:#1A3C34;--g2:#2E5D54;--gold:#FFD24A;font-family:Lato,Arial,sans-serif;background:#fff;border:1px solid rgba(26,60,52,.14);border-radius:22px;box-shadow:0 24px 60px rgba(15,39,33,.14);padding:28px;max-width:760px;margin:0 auto;text-align:left;color:#16211e;position:relative;overflow:hidden}" +
    ".cw *{box-sizing:border-box}" +
    ".cw-bar{display:flex;gap:8px;margin-bottom:22px}.cw-bar i{flex:1;height:5px;border-radius:99px;background:#e4ebe8;overflow:hidden;position:relative}.cw-bar i:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#2E5D54,#1fb37a);transform:scaleX(0);transform-origin:left;transition:transform .45s cubic-bezier(.2,.7,.2,1)}.cw-bar i.on:after{transform:none}" +
    ".cw-step{font-size:.72rem;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#2E5D54}" +
    ".cw h3{font-size:1.55rem;font-weight:900;letter-spacing:-.01em;margin:6px 0 4px;color:#0f2721;line-height:1.2}" +
    ".cw-sub{color:#5a6b65;font-size:.98rem;margin-bottom:18px}" +
    ".cw-pane{animation:cwIn .35s cubic-bezier(.2,.7,.2,1)}@keyframes cwIn{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:none}}" +
    ".cw-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}" +
    ".cw-tile{display:flex;flex-direction:column;gap:4px;align-items:flex-start;text-align:left;background:#f7f9f8;border:1.5px solid rgba(26,60,52,.12);border-radius:16px;padding:16px 14px;cursor:pointer;font-family:inherit;transition:transform .15s,border-color .15s,box-shadow .15s,background .15s;color:inherit}" +
    ".cw-tile:hover,.cw-tile:focus-visible{transform:translateY(-3px);border-color:#2E5D54;background:#fff;box-shadow:0 12px 26px rgba(26,60,52,.14);outline:none}" +
    ".cw-tile .ic{font-size:1.5rem;line-height:1}.cw-tile b{font-size:1rem;font-weight:900;color:#0f2721}.cw-tile span{font-size:.82rem;color:#5a6b65;line-height:1.35}" +
    ".cw-tile.hot{background:linear-gradient(150deg,#1A3C34,#2E5D54);border-color:#1A3C34}.cw-tile.hot b{color:#fff}.cw-tile.hot span{color:rgba(255,255,255,.78)}.cw-tile.hot:hover{background:linear-gradient(150deg,#1A3C34,#2E5D54);box-shadow:0 14px 30px rgba(26,60,52,.35)}" +
    ".cw-picked{display:inline-flex;align-items:center;gap:8px;background:#eef5f2;border:1px solid rgba(26,60,52,.16);border-radius:99px;padding:6px 8px 6px 12px;font-weight:900;font-size:.86rem;color:#1A3C34;margin-bottom:14px}" +
    ".cw-picked button{background:#fff;border:1px solid rgba(26,60,52,.2);border-radius:99px;font:900 .74rem Lato,Arial,sans-serif;color:#2E5D54;padding:4px 9px;cursor:pointer}" +
    ".cw-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}" +
    ".cw label{display:block;font-size:.78rem;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:#42544e;margin:12px 0 6px}" +
    ".cw input[type=email],.cw input[type=text],.cw textarea{width:100%;font:400 1rem Lato,Arial,sans-serif;color:#16211e;background:#f7f9f8;border:1.5px solid rgba(26,60,52,.16);border-radius:12px;padding:13px 14px;transition:border-color .15s,box-shadow .15s,background .15s}" +
    ".cw textarea{min-height:120px;resize:vertical;line-height:1.5}" +
    ".cw input:focus,.cw textarea:focus{outline:none;border-color:#2E5D54;background:#fff;box-shadow:0 0 0 4px rgba(46,93,84,.14)}" +
    ".cw .bad{border-color:#d43c3c!important;box-shadow:0 0 0 4px rgba(212,60,60,.12)!important}" +
    ".cw-chips{display:flex;flex-wrap:wrap;gap:8px}.cw-chip{font:700 .88rem Lato,Arial,sans-serif;background:#fff;border:1.5px solid rgba(26,60,52,.18);border-radius:99px;padding:8px 13px;cursor:pointer;color:#1A3C34;transition:background .15s,color .15s,border-color .15s}.cw-chip.on{background:#1A3C34;color:#fff;border-color:#1A3C34}" +
    ".cw-foot{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:18px;flex-wrap:wrap}" +
    ".cw-note{font-size:.82rem;color:#5a6b65}" +
    ".cw-send{font:900 1.02rem Lato,Arial,sans-serif;background:#FFD24A;color:#1a1400;border:0;border-radius:12px;padding:14px 26px;cursor:pointer;box-shadow:0 8px 24px rgba(255,210,74,.4);transition:transform .15s,box-shadow .15s,opacity .15s}.cw-send:hover{transform:translateY(-2px);box-shadow:0 12px 30px rgba(255,210,74,.5)}.cw-send[disabled]{opacity:.6;cursor:wait;transform:none}" +
    ".cw-err{color:#b42323;font-weight:700;font-size:.9rem;margin-top:10px}" +
    ".cw-done{text-align:center;padding:14px 6px 6px}.cw-check{width:74px;height:74px;border-radius:50%;background:linear-gradient(150deg,#1fb37a,#2E5D54);color:#fff;font-size:2.2rem;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;animation:cwPop .5s cubic-bezier(.2,1.4,.4,1)}@keyframes cwPop{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}" +
    ".cw-done p{color:#5a6b65;max-width:460px;margin:6px auto 0}.cw-again{margin-top:16px;background:none;border:0;color:#2E5D54;font:900 .92rem Lato,Arial,sans-serif;text-decoration:underline;cursor:pointer}" +
    ".cw-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}" +
    ".cw a{color:#2E5D54;font-weight:700}" +
    "@media(max-width:640px){.cw{padding:20px 16px;border-radius:18px}.cw-tiles{grid-template-columns:1fr 1fr;gap:10px}.cw-row{grid-template-columns:1fr}.cw h3{font-size:1.3rem}.cw-send{width:100%}.cw-foot{flex-direction:column-reverse;align-items:stretch;text-align:center}}" +
    "@media(prefers-reduced-motion:reduce){.cw-pane,.cw-check{animation:none}.cw-bar i:after{transition:none}}";

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function track(name, p) { try { if (typeof gtag === "function") gtag("event", name, p || {}); } catch (e) {} }

  function mount(root) {
    var mode = root.getAttribute("data-mode") || "general";
    var fixed = mode === "advertise";
    var state = { reason: fixed ? REASONS[0] : null, interests: [] };
    var el = document.createElement("div"); el.className = "cw"; root.appendChild(el);

    function bar(n) { var h = ""; for (var i = 1; i <= 3; i++) h += '<i class="' + (i <= n ? "on" : "") + '"></i>'; return '<div class="cw-bar" aria-hidden="true">' + h + "</div>"; }

    function step1() {
      el.innerHTML = bar(1) + '<div class="cw-pane"><div class="cw-step">Step 1 of 2</div><h3>What can we help you with?</h3><p class="cw-sub">Pick one and you are 20 seconds from done.</p><div class="cw-tiles">' +
        REASONS.map(function (r, i) { return '<button type="button" class="cw-tile' + (i === 0 ? " hot" : "") + '" data-r="' + r.id + '"><span class="ic" aria-hidden="true">' + r.icon + "</span><b>" + r.t + "</b><span>" + r.d + "</span></button>"; }).join("") + "</div></div>";
      [].forEach.call(el.querySelectorAll(".cw-tile"), function (b) {
        b.addEventListener("click", function () { state.reason = REASONS.filter(function (r) { return r.id === b.getAttribute("data-r"); })[0]; track("contact_reason", { reason: state.reason.id }); step2(); });
      });
    }

    function step2() {
      var r = state.reason, adv = r.id === "advertise";
      el.innerHTML = bar(2) + '<form class="cw-pane" novalidate><div class="cw-step">' + (fixed ? "Quick inquiry" : "Step 2 of 2") + "</div><h3>" + (adv ? "Tell us about your fund or brand" : "How can we reach you?") + '</h3><p class="cw-sub">' + (adv ? "We reply within one business day with options and rates." : "We read every message and reply within one business day.") + "</p>" +
        (fixed ? "" : '<div class="cw-picked"><span aria-hidden="true">' + r.icon + "</span> " + r.t + ' <button type="button" class="cw-back">Change</button></div>') +
        '<div class="cw-row"><div><label for="cwEmail">Your email</label><input id="cwEmail" type="email" name="email" autocomplete="email" inputmode="email" placeholder="you@company.com" required></div>' +
        '<div><label for="cwName">' + (adv ? "Name and company" : "Name") + ' <span style="font-weight:400;text-transform:none;letter-spacing:0">(optional)</span></label><input id="cwName" type="text" name="name" autocomplete="name" placeholder="' + (adv ? "Jane at Acme ETFs" : "Your name") + '"></div></div>' +
        (adv ? '<label>What are you interested in?</label><div class="cw-chips">' + INTERESTS.map(function (x) { return '<button type="button" class="cw-chip" data-i="' + esc(x) + '">' + esc(x) + "</button>"; }).join("") + "</div>" : "") +
        '<label for="cwMsg">Your message</label><textarea id="cwMsg" name="message" placeholder="' + esc(PLACE[r.id]) + '" required></textarea>' +
        '<input class="cw-hp" type="text" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<div class="cw-err" role="alert" hidden></div>' +
        '<div class="cw-foot"><span class="cw-note">🔒 Goes straight to our team. We only use your email to reply.</span><button class="cw-send" type="submit">Send message →</button></div></form>';
      var f = el.querySelector("form"), email = f.querySelector("#cwEmail"), msg = f.querySelector("#cwMsg"), err = f.querySelector(".cw-err"), btn = f.querySelector(".cw-send");
      var back = f.querySelector(".cw-back"); if (back) back.addEventListener("click", step1);
      [].forEach.call(f.querySelectorAll(".cw-chip"), function (c) {
        c.addEventListener("click", function () { c.classList.toggle("on"); var v = c.getAttribute("data-i"), k = state.interests.indexOf(v); if (k > -1) state.interests.splice(k, 1); else state.interests.push(v); });
      });
      if (!fixed) setTimeout(function () { try { email.focus({ preventScroll: true }); } catch (e) {} }, 60);
      f.addEventListener("submit", function (e) {
        e.preventDefault(); err.hidden = true; email.classList.remove("bad"); msg.classList.remove("bad");
        var ev = email.value.trim(), mv = msg.value.trim(), nv = f.querySelector("#cwName").value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev)) { email.classList.add("bad"); email.focus(); err.textContent = "Please enter a valid email so we can reply."; err.hidden = false; return; }
        if (mv.length < 5) { msg.classList.add("bad"); msg.focus(); err.textContent = "Add a short message so we know how to help."; err.hidden = false; return; }
        if (f.querySelector("[name=_honey]").value) { done(ev); return; }
        btn.disabled = true; btn.textContent = "Sending…";
        var subject = "[" + r.t + "] " + (nv || ev) + " via TopDividendETFs.com";
        var payload = { access_key: KEY, subject: subject, from_name: "TopDividendETFs.com contact form", replyto: ev, Reason: r.t, email: ev, name: nv || "(not given)", message: mv, Page: location.href };
        if (adv) payload["Interested in"] = state.interests.join(", ") || "(not selected)";
        var mailto = "mailto:" + TO + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(mv + (adv && state.interests.length ? "\n\nInterested in: " + state.interests.join(", ") : "") + "\n\nFrom: " + (nv ? nv + " " : "") + "<" + ev + ">");
        var ac = window.AbortController ? new AbortController() : null; if (ac) setTimeout(function () { ac.abort(); }, 15000);
        fetch(ENDPOINT, { method: "POST", signal: ac ? ac.signal : undefined, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload) })
          .then(function (res) { return res.json().then(function (j) { if (!res.ok || j.success !== true) throw new Error(j.message || "send failed"); }); })
          .then(function () { track("generate_lead", { reason: r.id, form: fixed ? "advertise" : "contact" }); done(ev); })
          .catch(function () {
            btn.disabled = false; btn.textContent = "Send message →";
            err.innerHTML = 'Our form is busy right now. <a href="' + mailto + '" style="display:inline-block;margin:8px 0 4px;background:#1A3C34;color:#fff;font-weight:900;text-decoration:none;border-radius:999px;padding:9px 18px">Send it by email instead &rarr;</a><br>Your message is already filled in. Or write to ' + TO; err.hidden = false;
          });
      });
    }

    function done(ev) {
      el.innerHTML = bar(3) + '<div class="cw-pane cw-done"><div class="cw-check" aria-hidden="true">✓</div><h3>Message sent. Thank you!</h3><p>We will reply to <b>' + esc(ev) + "</b> within one business day." + (state.reason.id === "advertise" ? " We will send package options and current rates." : "") + '</p><button type="button" class="cw-again">Send another message</button></div>';
      el.querySelector(".cw-again").addEventListener("click", function () { state.interests = []; if (fixed) step2(); else step1(); });
    }

    if (fixed) step2(); else step1();
  }

  function init() {
    var roots = document.querySelectorAll("[data-contact-wizard]"); if (!roots.length) return;
    if (!document.getElementById("cw-css")) { var st = document.createElement("style"); st.id = "cw-css"; st.textContent = CSS; document.head.appendChild(st); }
    [].forEach.call(roots, function (r) { if (!r.getAttribute("data-cw-on")) { r.setAttribute("data-cw-on", "1"); mount(r); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
