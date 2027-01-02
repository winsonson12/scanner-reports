/* RS Scanner: static site built by build_site.py. No tracking, no accounts. */
(function () {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (x, d = 1, sign = true) => (x == null ? "–" : (sign && x > 0 ? "+" : "") + Number(x).toFixed(d) + "%");
  const nfmt = (x, d = 2) => (x == null ? "–" : Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const cls = (x) => (x == null ? "" : x > 0 ? "pos" : x < 0 ? "neg" : "");
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fdate = (d) => { if (!d) return "–"; const p = d.split("-"); return p.length === 3 ? `${+p[2]} ${MON[+p[1] - 1]} ${p[0]}` : `${MON[+p[1] - 1]} ${p[0]}`; };
  const sdate = (d) => { const p = (d || "").split("-"); return p.length === 3 ? `${+p[2]} ${MON[+p[1] - 1]}` : d; };
  const stance = (s) => (s ? `<span class="stance st-${esc(s)}">${esc(s)}</span>` : "–");
  const STANCE_TIP = { "Risk-On": "Normal size on the best setups", Neutral: "Half size, 1–2 new trades at most", "Risk-Off": "No new buys, let cash build up" };

  const GROUP = { today: "today", breakouts: "breakouts", swing: "swing", breadth: "breadth", correction: "correction", ipo: "ipo", charts: "research", lists: "research", pulse: "research", stock: "research", reports: "archive", plans: "archive" };
  const SUBS = { research: [["charts", "Charts"], ["lists", "Lists"], ["pulse", "Market & indexes"], ["stock", "Stock lookup"]], archive: [["reports", "Reports"], ["plans", "Trade plans"]] };
  const FIRST = { today: "today", breakouts: "breakouts", swing: "swing", breadth: "breadth", correction: "correction", ipo: "ipo", research: "charts", archive: "reports" };
  const state = { idx: null, data: {}, charts: {}, mkt: "us", tab: "today", rk: "all", q: "", chart: null, range: 126, lw: [], obs: null };
  try { const h = new URLSearchParams(location.hash.slice(1)); if (h.get("m")) state.mkt = h.get("m"); if (h.get("t")) state.tab = GROUP[h.get("t")] ? h.get("t") : FIRST[h.get("t")] || "today"; if (h.get("q")) state.q = h.get("q"); } catch (e) {}
  const saveHash = () => { try { history.replaceState(null, "", "#" + new URLSearchParams({ m: state.mkt, t: state.tab, ...(state.q && state.tab === "stock" ? { q: state.q } : {}) })); } catch (e) {} };

  async function load(key) {
    if (state.data[key]) return state.data[key];
    const r = await fetch(`data/${key}.json`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`Could not load ${key} data`);
    return (state.data[key] = await r.json());
  }

  async function getJson(url) {                  // two tries, then null
    for (let i = 0; i < 2; i++) {
      try { const r = await fetch(url, { cache: "no-cache" }); if (r.ok) return await r.json(); if (r.status === 404) return null; } catch (e) {}
      if (!i) await new Promise((ok) => setTimeout(ok, 800));
    }
    return null;
  }

  /* Stocks on the large-cap list and the Breakouts tab can be looked up too, even with no Top Stocks history. */
  function allStocks(D) {
    if (D._all) return D._all;
    const A = {}; const B = D.brk || {};
    [...((D.big || {}).rows || []), ...((D.survivor || {}).rows || []), ...((D.ipo || {}).rows || []), ...["rows", "recent", "waiting"].flatMap((k) => (D.swing || {})[k] || []), ...(B.near || []), ...(B.new || []), ...(B.log || [])].forEach((r) => { if (r.t && !A[r.t]) A[r.t] = { n: r.n || "", sec: r.sec || "", ind: "", ev: [] }; });
    return (D._all = Object.assign(A, D.stocks));
  }
  function findStock(D, text) {
    const q = (text || "").toUpperCase().trim(); if (!q) return null;
    const S = allStocks(D); if (S[q]) return q;
    const hk = q.replace(".HK", "").replace(/^0+/, "").padStart(4, "0");
    return Object.keys(S).find((k) => k.replace(".HK", "") === hk) || null;
  }

  function csv(name, head, rows) {
    const q = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const body = [head, ...rows].map((r) => r.map(q).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + body], { type: "text/csv;charset=utf-8" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------------- shell ---------------- */
  function shell() {
    const seg = $("#mkt");
    seg.innerHTML = state.idx.markets.map((m) => `<button role="tab" data-m="${m.key}" aria-selected="${m.key === state.mkt}">${esc(m.label)}</button>`).join("");
    seg.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.mkt = b.dataset.m; render(); };
    $("#tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.tab = FIRST[b.dataset.tab]; render(); };
    $("#subs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.tab = b.dataset.sub; render(); };
    $("#hs").onsubmit = (e) => { e.preventDefault(); const v = $("#hsi").value.trim(); if (!v) return; state.tab = "stock"; state.q = v; $("#hsi").value = ""; render(); window.scrollTo(0, 0); };
    $("#tabs").addEventListener("scroll", tabFade, { passive: true }); window.addEventListener("resize", tabFade);
  }
  /* Phone: seven tabs are wider than the screen. The bar scrolls sideways; fade the edge that hides more and keep the open tab in view. */
  function tabFade() { const t = $("#tabs"); t.classList.toggle("more-r", t.scrollLeft + t.clientWidth < t.scrollWidth - 2); t.classList.toggle("more-l", t.scrollLeft > 2); }
  function tabShow() {
    const t = $("#tabs"), b = t.querySelector('button[aria-selected="true"]');
    if (b && t.scrollWidth > t.clientWidth) { const l = b.offsetLeft - t.offsetLeft, r = l + b.offsetWidth; if (l < t.scrollLeft + 24) t.scrollLeft = Math.max(0, l - 24); else if (r > t.scrollLeft + t.clientWidth - 24) t.scrollLeft = r - t.clientWidth + 24; }
    tabFade();
  }

  async function render() {
    document.querySelectorAll("#mkt button").forEach((b) => b.setAttribute("aria-selected", b.dataset.m === state.mkt));
    const grp = GROUP[state.tab] || "today";
    document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === grp));
    tabShow();
    const sb = $("#subs"); sb.hidden = !SUBS[grp];
    sb.innerHTML = (SUBS[grp] || []).map(([k, l]) => `<button role="tab" data-sub="${k}" aria-selected="${k === state.tab}">${l}</button>`).join("");
    saveHash();
    const main = $("#main");
    if (state.chart) { state.chart.destroy(); state.chart = null; }
    (state.bh || []).forEach((c) => c.destroy()); state.bh = [];
    state.lw.forEach((c) => { try { c.remove(); } catch (e) {} }); state.lw = [];
    if (state.obs) { state.obs.disconnect(); state.obs = null; }
    let D;
    try { D = await load(state.mkt); } catch (e) { main.innerHTML = `<div class="card empty">${esc(e.message)}. The site updates after the next scan.</div>`; return; }
    $("#fresh").textContent = `${D.label} data through ${fdate(D.asof)} · Updated ${state.idx.built} after each scan`;
    const ticket = (state.seq = (state.seq || 0) + 1);
    if ((state.tab === "charts" || state.tab === "stock" || state.tab === "lists") && !state.charts[state.mkt]) {
      const m = state.mkt; let C = { bars: {}, levels: {}, reads: {} };
      if (D.has_charts) {
        main.innerHTML = `<div class="skel"></div><div class="skel"></div>`;
        C = (await getJson(`data/charts_${m}.json`)) || null;      // a failed download is not remembered, so the next tap tries again
      }
      if (C) state.charts[m] = C;
      if (ticket !== state.seq) return;
    }
    if (state.tab === "stock") {                 // other stocks: one small file each, only when opened
      const tk = findStock(D, state.q); const C = state.charts[state.mkt];
      if (tk && C && !C.bars[tk] && (D.more_charts || []).includes(tk)) {
        main.innerHTML = `<div class="skel"></div><div class="skel"></div>`;
        const x = await getJson(`data/c_${state.mkt}/${encodeURIComponent(tk)}.json`);
        if (x) { C.bars[tk] = x.bars; (C.levels = C.levels || {})[tk] = x.levels; if (x.read) (C.reads = C.reads || {})[tk] = x.read; }
        if (ticket !== state.seq) return;
      }
    }
    const v = { today: vToday, breakouts: vBreakouts, swing: vSwing, breadth: vBreadth, correction: vCorrection, ipo: vIpo, lists: vLists, charts: vCharts, reports: vReports, pulse: vPulse, stock: vStock, plans: vPlans }[state.tab] || vToday;
    main.innerHTML = v(D);
    after[state.tab] && after[state.tab](D);
  }
  const after = {};

  /* ---------------- Today: one decision ---------------- */
  const ST = { Review: ["Review", "s-review", "Look at the setup tonight. Not an automatic order."], Wait: ["Wait", "s-wait", "Signal is real but the price is not right yet."],
    Watch: ["Watch", "s-watch", "Close to a trigger. Nothing to do until it fires."], Ongoing: ["Ongoing", "s-ongoing", "Same setup as the last scan, nothing new."] };
  const rp = (x) => (x == null ? "–" : Number(x).toFixed(1) + "%");
  const moveTag = (m) => (m ? `<span class="tag ${m === "High potential" ? "t-move" : m === "High volatility" ? "t-vol" : "t-steady"}">${esc(m)}</span>` : "");
  const extra = (i) => [i.trend ? `${i.trend}, ${i.pattern.charAt(0).toLowerCase() + i.pattern.slice(1)}` : "", i.move && i.atr ? `${i.move} (ATR ${i.atr.toFixed(2)}%)` : "", i.size_note || "", i.vstop || ""].filter(Boolean).join(" · ");
  const trendTag = (t) => (t ? `<span class="tag ${t === "Uptrend" ? "t-up" : t === "Downtrend" || t === "Weakening" ? "t-down" : t === "Consolidation" || t === "Pullback" ? "t-move" : "t-steady"}">${esc(t)}</span>` : '<span class="mut">–</span>');
  const chartCell = (t, p) => `${trendTag(t)}${p ? `<div class="mut" style="font-size:12px">${esc(p)}</div>` : ""}`;
  const bigToday = (V) => !V.big ? "" : `<section class="card"><div class="hd"><div><h2>Large caps and popular stocks near a buy point</h2><p class="sub">Watch only. In an uptrend or consolidation, ${V.big_min_rs ? `RS ${V.big_min_rs}+, ` : ""}within 5% of the pivot. Strongest first.</p></div><button class="btn" data-go="lists">All sectors</button></div>
      ${V.big.length ? `<div class="tw"><table><thead><tr><th>Stock</th><th class="hide-sm">Sector</th><th>Chart</th><th class="n hide-sm">RS</th><th class="n">Price</th><th class="n">Pivot</th><th class="n hide-sm">Stop</th><th class="hide-sm">What to wait for</th></tr></thead><tbody>
      ${V.big.map((i) => `<tr><td><button class="tk" data-t="${esc(i.t)}">${esc(i.t)}</button><div class="mut" style="font-size:12px">${esc(i.n)}</div></td><td class="hide-sm">${esc(i.sector)}</td><td>${chartCell(i.trend, i.pattern)}</td><td class="n hide-sm">${i.rs == null ? "–" : Math.round(i.rs)}</td><td class="n">${nfmt(i.px)}</td><td class="n">${nfmt(i.pivot)}</td><td class="n hide-sm">${nfmt(i.stop)}</td><td class="hide-sm" style="font-size:13px">${esc(i.line)}</td></tr>`).join("")}</tbody></table></div>${V.big_total > V.big.length ? `<p class="sub" style="margin:10px 0 0">Showing ${V.big.length} of ${V.big_total}. All sectors has the rest.</p>` : ""}` : `<p class="empty">None near a buy point today.</p>`}</section>`;
  function bigCard(D) {
    const B = D.big; if (!B) return "";
    const secs = [...new Set(B.rows.map((r) => r.sec))];
    return `<section class="card" id="bigNames"><div class="hd"><div><h2>Large caps and popular stocks by sector</h2><p class="sub">${B.rows.length} stocks: the largest and most traded of each sector, plus your popular list. Good setup = near a buy point. Watch only.</p></div><select id="bigSec" aria-label="Filter large and popular stocks"><option value="good">Good setups</option><option value="">All sectors</option>${secs.map((s) => `<option>${esc(s)}</option>`).join("")}</select></div>
      <div class="tw"><table><thead><tr><th>Stock</th><th class="hide-sm">Sector</th><th>Chart</th><th class="n">RS</th><th class="n">Price</th><th class="n">Pivot</th><th class="hide-sm">Setup</th></tr></thead><tbody id="bigRows"></tbody></table></div>
      <p class="sub" style="margin:10px 0 0">Uptrend = above the 50-day, which is above a rising 200-day. Consolidation = the same, but moving sideways for 30 days. Pullback = dipped under the 50-day. Recovery = back above the 50-day, long-term trend not rebuilt. Weakening = under the 50-day. Downtrend = under both averages. Sideways = the same as Weakening, but flat for 30 days. Chart patterns are found by fixed rules and have no proven edge in the backtest.</p></section>`;
  }
  function bigRows(D, f) {
    const x = D.big.rows.filter((r) => (f === "good" ? r.good : !f || r.sec === f));
    return x.length ? x.map((r) => `<tr><td><button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut" style="font-size:12px">${esc(r.n)}</div></td><td class="hide-sm">${esc(r.sec)}${r.grp.includes("opular") ? ' <span class="tag t-steady">Popular</span>' : ""}</td><td>${r.trend ? chartCell(r.trend, r.pat) : `<span class="mut" style="font-size:12px">${esc(r.note || "No data")}</span>`}</td><td class="n">${r.rs ?? "–"}</td><td class="n">${nfmt(r.px)}</td><td class="n">${nfmt(r.piv)}${r.under != null ? `<div class="mut" style="font-size:12px">${Math.abs(r.under).toFixed(1)}% ${r.under >= 0 ? "under" : "above"}</div>` : ""}</td><td class="hide-sm">${r.good ? '<span class="tag t-leader">Good setup</span>' : r.trend && r.note ? `<span class="mut" style="font-size:12px">${esc(r.note)}</span>` : ""}</td></tr>`).join("") : `<tr><td colspan="7" class="mut">None today. Choose a sector to see where its big names stand.</td></tr>`;
  }
  function itemCard(i) {
    const [lab, c] = ST[i.status];
    const lv = [["Pivot", nfmt(i.pivot)], ["Stop", nfmt(i.stop)], ["Risk at close", rp(i.risk)], ["Risk at zone top", rp(i.risk_zone)]];
    return `<article class="item i-${c}"><div class="ih"><span class="stag ${c}">${lab}</span><button class="tk" data-t="${esc(i.t)}">${esc(i.t)}</button><span class="mut nm">${esc(i.n)}</span>${i.tight ? '<span class="tag t-leader">Tight</span>' : ""}</div>
      <div class="setup">${esc(i.setup)}</div><p class="line">${esc(i.line)}</p>
      <div class="lv">${lv.map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join("")}</div>
      ${extra(i) ? `<p class="also">${esc(extra(i))}</p>` : ""}
      ${i.warn && i.warn.length ? `<ul class="warn">${i.warn.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
      ${(i.also || []).length ? `<p class="also">Also: ${i.also.map(esc).join("; ")}</p>` : ""}</article>`;
  }
  /* ---------------- Swing tab (swing_trades.py), watch only ---------------- */
  const pc = (x, d = 1) => (x == null ? "–" : `${x > 0 ? "+" : x < 0 ? "-" : ""}${Math.abs(x).toFixed(d)}%`);
  const tkb = (r) => `<button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut s12">${esc(r.n)}</div>`;
  const WHY = { stop: "closed under the stop", profit: "reached the profit trigger", time: "time limit" };
  function swingToday(D) {               // one line on Today, only on days with a setup
    const W = D.swing; if (!W || W.state !== "ok" || !W.rows.length) return "";
    const n = W.rows.length;
    return `<section class="card swnote"><p><b>${n} swing setup${n === 1 ? "" : "s"} today:</b> ${W.rows.map((r) => `<button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button>`).join(", ")} <span class="mut">Paper trade only.${W.ev.avg < 0 ? " This setup lost money in the backtest." : ""}</span></p><button class="btn" data-go="swing">See the plan</button></section>`;
  }
  function swingCard(r, W) {
    const yes = [`<b>Turned up:</b> on ${sdate(r.turn)} it closed above its 21-day EMA for the third day in a row, after a downtrend.`,
      `<b>Quiet pullback:</b> a lower close on volume ${Math.round(r.quiet)}% under its 20-day average, still above the 21-day EMA.`,
      `<b>Old resistance held:</b> the low of ${nfmt(r.low)} came back to the ${nfmt(r.lv)} high of ${sdate(r.lv_date)}, and it closed at or above it.`];
    const lv = [["Close", nfmt(r.px)], ["Stop", `${nfmt(r.stop)} <small>${pc(-r.risk)}</small>`], ["Old resistance", nfmt(r.lv)], ["Time limit", `${W.hold} sessions`]];
    return `<article class="item swing"><div class="ih"><button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><span class="mut nm">${esc(r.n)}</span><span class="tag t-move">New today</span></div>
      <ul>${yes.map((x) => `<li class="yes">${x}</li>`).join("")}${(r.against || []).slice(0, 2).map((x) => `<li class="no">${esc(x)}</li>`).join("")}</ul>
      <div class="lv">${lv.map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join("")}</div>
      <p class="also">Paper buy near the next close. After any close ${W.target}% or more above that price, or under ${nfmt(r.stop)}, sell at the following close.</p></article>`;
  }
  function vSwing(D) {
    const W = D.swing;
    if (!W) return `<section class="card"><h2>Swing setups</h2><p class="sub" style="margin:0">Not available for this market right now.</p></section>`;
    const E = W.ev, S = { open: (r) => `Open, day ${r.day}`, sell: (r) => `Sell at next close: ${WHY[r.why]}`, done: (r) => `Sold: ${WHY[r.why]}` };
    const near = W.waiting.filter((r) => r.lv), far = W.waiting.filter((r) => !r.lv);
    const empty = W.state === "none" ? `Not checked yet. The first check runs with the next ${D.label} scan.` : W.state === "stale" ? "Not checked in the latest scan, so nothing is shown." : `This setup is rare, about ${E.rare} a year, so most days are empty.`;
    return `<section class="card hero"><div class="when">${esc(D.label)} · ${W.date ? fdate(W.date) + " close" : "not checked yet"}</div>
      <h2 class="headline">${W.rows.length ? `${W.rows.length} swing setup${W.rows.length === 1 ? "" : "s"} today` : W.state === "ok" ? "No swing setup today" : "Swing setups not checked"}</h2>
      <p class="sub" style="margin:0">A stock turns up after a fall, then makes its first quiet pullback to old resistance and holds it. Paper trade only.${W.rows.length ? "" : ` ${empty}`}</p>
      ${E.avg < 0 ? `<p class="line" style="margin:10px 0 0"><b>This setup lost money in the ${esc(D.label)} backtest</b> (${pc(E.avg, 2)} a trade), so watch it rather than trade it.</p>` : ""}</section>
    ${W.rows.length ? `<div class="items">${W.rows.map((r) => swingCard(r, W)).join("")}</div>` : ""}
    ${W.recent.length ? `<section class="card"><h2>Recent setups</h2><p class="sub">Followed for ${W.hold} sessions with the rules below. Before costs.</p><div class="tw"><table><thead><tr><th>Stock</th><th>Status</th><th class="n">Entry</th><th class="n hide-sm">Profit trigger</th><th class="n hide-sm">Stop</th><th class="n">Result</th></tr></thead><tbody>
      ${W.recent.map((r) => { const g = r.ret != null ? r.ret : (r.last / r.entry - 1) * 100; return `<tr><td>${tkb(r)}</td><td>${S[r.state](r)}<div class="mut s12">Setup ${sdate(r.date)}</div></td><td class="n">${nfmt(r.entry)}</td><td class="n hide-sm">${nfmt(r.lim)}</td><td class="n hide-sm">${nfmt(r.stop)}</td><td class="n ${cls(g)}">${pc(g)}${r.ret == null ? '<div class="mut s12">so far</div>' : ""}</td></tr>`; }).join("")}</tbody></table></div></section>` : ""}
    ${near.length || far.length ? `<section class="card"><h2>Waiting for a quiet pullback</h2><p class="sub">Not setups yet. These turned up in the last 5 sessions. A setup needs the first lower close on quiet volume to land on old resistance.</p>${near.length ? `<div class="tw"><table><thead><tr><th>Stock</th><th>Turned up</th><th class="n">Close</th><th class="n">Old resistance</th><th class="n hide-sm">21-day EMA</th><th class="n hide-sm">Sessions left</th></tr></thead><tbody>
      ${near.map((r) => `<tr><td>${tkb(r)}</td><td>${sdate(r.turn)}</td><td class="n">${nfmt(r.px)}</td><td class="n">${nfmt(r.lv)}<div class="mut s12">${((1 - r.lv / r.px) * 100).toFixed(1)}% below</div></td><td class="n hide-sm">${nfmt(r.ema)}</td><td class="n hide-sm">${r.left}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${far.length ? `<p class="sub" style="margin:10px 0 0">Also turned up, but with no broken resistance below yet: ${far.map((r) => `<button class="tk s13" data-t="${esc(r.t)}">${esc(r.t)}</button>`).join(", ")}</p>` : ""}</section>` : ""}
    <section class="card"><h2>How to paper trade it</h2><ul class="focus"><li><b>Buy</b> near the next session's close. Skip it if that close is under the stop.</li><li><b>Take profit:</b> after a close ${W.target}% or more above your entry, sell at the following close.</li><li><b>Stop:</b> after a close under the stop, sell at the following close.</li><li><b>Time limit:</b> sell at the close ${W.hold} sessions after entry.</li><li><b>Earnings:</b> check the date first. The scan does not, and a gap can jump over the stop.</li></ul></section>
    <section class="card"><h2>What the backtest showed</h2><p class="sub">${E.trades} trades in ${esc(E.years)}, at most five open at once, after ${E.cost.toFixed(2)}% cost each. ${E.win}% made money. The average trade ${E.avg < 0 ? "lost" : "made"} ${pc(Math.abs(E.avg), 2).replace("+", E.avg < 0 ? "" : "+")}: winners averaged ${pc(E.avg_win)} and losers ${pc(E.avg_loss)}.</p>
      <div class="tw"><table><thead><tr><th>Years</th><th class="n">Trades</th><th class="n">Made money</th><th class="n">Average</th></tr></thead><tbody>${E.periods.map((x) => `<tr><td>${esc(x[0])}</td><td class="n">${x[1]}</td><td class="n">${x[2]}%</td><td class="n ${cls(x[3])}">${pc(x[3], 2)}</td></tr>`).join("")}</tbody></table></div>
      <p class="sub" style="margin:10px 0 0">${E.avg < 0 ? "The rules were built on US stocks and did not carry over. They lost money in 2017-2021 and 2022-2024. Only 2025-2026 was good, and that is just 50 trades. " : "Treat this as unproven. It lost slightly in 2017-2021, one loss wipes out more than one win, and its lead over a plain pullback could be luck. "}Companies that failed since are missing from the test, so real results would be lower.</p></section>`;
  }
  function vToday(D) {
    const V = D.today || { status: "incomplete", headline: "Data incomplete", missing: ["today view not built"], items: [], counts: {} };
    const P = V.pulse || {};
    const by = (k) => V.items.filter((i) => i.status === k);
    const rev = by("Review"), wait = by("Wait"), watch = by("Watch"), ong = by("Ongoing");
    const pl = V.plans && V.plans.date === V.date ? V.plans : null;
    const disc = pl ? (pl.delivered === true ? `Discord: ${pl.n} plan${pl.n === 1 ? "" : "s"} saved and delivered.` : pl.delivered === false ? `Discord: ${pl.n} plan${pl.n === 1 ? "" : "s"} saved but NOT delivered${pl.delivery ? " (" + esc(pl.delivery) + ")" : ""}.` : `Discord: ${pl.n} plan${pl.n === 1 ? "" : "s"} saved; delivery not confirmed yet.`) : "";
    const tbl = (rows) => `<div class="tw"><table><thead><tr><th>Status</th><th>Stock</th><th>Setup</th><th class="n">Price</th><th class="n">Pivot</th><th class="n hide-sm">Stop</th><th class="hide-sm">Note</th></tr></thead><tbody>
      ${rows.map((i) => `<tr><td><span class="stag ${ST[i.status][1]}">${i.status}</span></td><td><button class="tk" data-t="${esc(i.t)}">${esc(i.t)}</button><div class="mut" style="font-size:12px">${esc(i.n)}</div></td><td>${esc(i.setup)}${i.quiet ? ' <span class="tag t-leader">Quiet</span>' : ""}${i.tight ? ' <span class="tag t-leader">Tight</span>' : ""}${i.move ? " " + moveTag(i.move) : ""}${i.trend ? `<div class="mut" style="font-size:12px">${esc(i.trend)} · ${esc(i.pattern)}</div>` : ""}</td><td class="n">${nfmt(i.px)}</td><td class="n">${nfmt(i.pivot)}${i.under != null ? `<div class="mut" style="font-size:12px">${i.under.toFixed(1)}% under</div>` : ""}</td><td class="n hide-sm">${nfmt(i.stop)}</td><td class="hide-sm" style="font-size:13px">${esc(i.line)}</td></tr>`).join("")}</tbody></table></div>`;
    return `
    ${V.status === "incomplete" ? `<section class="banner bad" role="alert"><b>Data incomplete.</b> Don't act on this page until the next scan finishes. ${esc((V.missing || []).join("; "))}.</section>` : ""}
    <section class="card hero">
      <div class="when">${esc(D.label)} · ${V.date ? fdate(V.date) + " close" : "no scan yet"}</div>
      <h2 class="headline">${esc(V.headline)}</h2>
      ${P.stance ? `<div class="strip st2-${esc(P.stance)}"><b>${esc(P.stance)}</b><span>${esc((P.do || STANCE_TIP[P.stance] || "").replace(/^./, (c) => c.toUpperCase()))}.<br><small>${esc(P.reason || "")}. ${esc(P.outlook || "")}.</small></span></div>` : ""}
      ${D.breadth ? `<p class="sub" style="margin:10px 0 0">Market breadth: <b>${esc(D.breadth.verdict.word)}</b>, ${D.breadth.verdict.ok} of ${D.breadth.verdict.n} sectors confirm. <button class="tk s13" data-go="breadth">See breadth</button></p>` : ""}
      ${D.survivor && D.survivor.active ? `<p class="sub" style="margin:10px 0 0">Market correction: <b>${esc(D.survivor.label)}</b>. Reversal rating ${D.survivor.index.filter((x) => x.on).map((x) => `${x.key} <b>${x.rating.score} ${x.rating.band}</b>`).join(", ")}. ${D.survivor.buy ? `When to buy: <b>${esc(D.survivor.buy.state)}</b>.` : ""}${D.survivor.triggers.length ? ` New trigger${D.survivor.triggers.length > 1 ? "s" : ""}: ${tks(D.survivor.triggers)}.` : ""}${D.survivor.change ? ` List: ${D.survivor.change.added.length} added, ${D.survivor.change.left.length} left in 5 sessions.` : ""} <button class="tk s13" data-go="correction">See correction</button></p>` : ""}
      <div class="counts">${["Review", "Wait", "Watch", "Ongoing"].map((k) => `<span><span class="stag ${ST[k][1]}">${k}</span> ${V.counts[k] || 0}</span>`).join("")}</div>
      ${disc ? `<p class="sub" style="margin:10px 0 0">${disc}</p>` : ""}
    </section>
    ${swingToday(D)}
    ${rev.length ? `<section><h2 class="sec">Review <span class="mut">${ST.Review[2]}</span></h2><div class="items">${rev.map(itemCard).join("")}</div></section>`
      : V.status === "ok" ? `<section class="card"><h2>No new signals</h2><p class="sub" style="margin:0">Nothing to review tonight. ${watch.length ? "The Watch list shows what is close to a trigger." : ""}</p></section>` : ""}
    ${wait.length ? `<section><h2 class="sec">Wait <span class="mut">${ST.Wait[2]}</span></h2><div class="items">${wait.map(itemCard).join("")}</div></section>` : ""}
    ${watch.length ? `<section class="card"><div class="hd"><div><h2>Watch</h2><p class="sub">${ST.Watch[2]} Quiet first, then nearest the pivot; Tight only breaks ties.</p></div><button class="btn" data-go="lists">Full lists</button></div>${tbl(watch)}${V.items.some((i) => i.move) ? `<p class="sub" style="margin:10px 0 0">High potential and High volatility mean bigger moves both ways, not a buy signal.</p>` : ""}</section>` : ""}
    ${brkToday(D)}
    ${bigToday(V)}
    ${(V.notes || []).map((x) => `<p class="sub" style="margin:0 2px">${esc(x)}</p>`).join("")}
    ${ong.length ? `<section class="card ongoing"><h2>Ongoing</h2><p class="sub" style="margin:0">${ST.Ongoing[2]} ${ong.map((i) => `<button class="tk" data-t="${esc(i.t)}">${esc(i.t)}</button>`).join(", ")}</p></section>` : ""}
    <p class="sub" style="margin:0 2px">Review means look at the chart and the plan, then decide. Risk at close = (1 - stop / close). The same list is in the daily email and the weekly brief.</p>`;
  }
  /* ---------------- Correction: market state, reversal rating, when to buy, money flow and stocks to watch (US correction_survivor.py: bounce leaders; HK correction_hk.py: stocks that fell less) ---------------- */
  const CL = { Correction: "t-down", "Bottoming Attempt": "t-vol", "Confirmed Recovery": "t-up", Uptrend: "t-up" }, CB = { Strong: "t-up", Likely: "t-up", Building: "t-vol", Weak: "t-down" };
  const CF = { "Strong both ways": "t-up", "Money returning": "t-move", Shelter: "t-side", "Money leaving": "t-down" }, CG = { Bouncing: "t-side", Recovering: "t-move", "Breaking Out": "t-up", Failed: "t-down" };
  const stars = { get() { if (state.stars) return state.stars; try { state.stars = JSON.parse(localStorage.getItem("cs_stars") || "[]"); } catch (e) { state.stars = []; } if (!Array.isArray(state.stars)) state.stars = []; return state.stars; },
    flip(t) { const a = stars.get(), i = a.indexOf(t); if (i >= 0) a.splice(i, 1); else a.push(t); try { localStorage.setItem("cs_stars", JSON.stringify(a)); } catch (e) {} } };
  const money = (x) => (x == null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + (state.mkt === "hk" ? "HK$" : "$") + (Math.abs(x) >= 1000 ? (Math.abs(x) / 1000).toFixed(2) + "tn" : Math.abs(x).toFixed(Math.abs(x) >= 100 ? 0 : 1) + "bn"));
  const starBtn = (t) => `<button class="star" data-star="${esc(t)}" aria-pressed="${stars.get().includes(t)}" aria-label="Keep ${esc(t)} on my watchlist" title="My watchlist"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg></button>`;
  /* My watchlist, what changed on the list, and stocks building momentum */
  const csWatch = (R) => {
    const c = R.change; if (!c) return "";
    const hk = R.market_key === "hk", by = Object.fromEntries(R.rows.map((r) => [r.t, r])), add = c.added.map((t) => by[t]).filter(Boolean), mo = (R.building || []).map((t) => by[t]).filter(Boolean), five = mo.filter((r) => r.mo.n === 5), four = mo.filter((r) => r.mo.n < 5);
    const more = (rows, n, tab, word) => (rows.length ? tab(rows.slice(0, n)) + (rows.length > n ? `<details class="imore"><summary>${rows.length - n} more ${word}</summary>${tab(rows.slice(n))}</details>` : "") : `<p class="sub" style="margin:4px 0 0">None.</p>`);
    const addT = (rows) => `<div class="tw"><table class="cst"><thead><tr><th></th><th>Stock</th><th>Since</th><th>Checks</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="stc">${starBtn(r.t)}</td><td>${csName(r)}</td><td class="nw">${sdate(r.since)}</td><td class="nw">${csDots(r.mo)} <span class="mut s12">${r.mo.n} of 5</span></td></tr>`).join("")}</tbody></table></div>`;
    const offT = (rows) => `<div class="tw"><table class="cst"><thead><tr><th></th><th>Stock</th><th>Left</th><th>Why</th></tr></thead><tbody>${rows.map((x) => `<tr><td class="stc">${starBtn(x.t)}</td><td>${csName(x)}</td><td class="nw">${sdate(x.date)}</td><td class="s13">${esc(x.why)}${x.ch != null && x.date !== R.date ? `<div class="mut s12">${pct(x.ch)} since</div>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    return `<section class="card" id="csWatch"><div class="hd"><div><h2>Watchlist overview</h2><p class="sub">${R.rows.length} stocks on the list, ${c.n_was} on ${sdate(c.from)}, 5 sessions ago. <b>${add.length} added, ${c.left.length} left.</b>${c.new_low ? ` The index made a new low on ${sdate(c.new_low)}, so the list was worked out again from there and more names changed.` : ""}</p></div></div>
      <h3 class="mch">My watchlist</h3><div id="csMine">${csMine(R)}</div>
      <div class="grid2" style="margin-top:18px"><div><h3 class="mch pos">Added (${add.length})</h3>${more(add, 6, addT, "added")}</div><div><h3 class="mch neg">Left (${c.left.length})</h3>${more(c.left, 6, offT, "left")}</div></div></section>
    <section class="card" id="csMo"><h2>Building momentum</h2><p class="sub">${five.length} stock${five.length === 1 ? "" : "s"} on the list pass${five.length === 1 ? "es" : ""} all five checks. Nearest to the trigger first. Green bars are volume on up days.</p>
      <div class="strip st2-Neutral" style="margin-bottom:12px"><b>For watching</b><span>${hk ? "Since 2008, breakouts from stocks like these lagged HSI by 0.5 points over 3 months (typical stock). The rest of the list beat it by 1.6." : "Since 2008, breakouts from stocks like these lagged SPY by 1.7 points over 3 months (typical stock). The rest of the list matched it."} So this never ranks or filters anything.</span></div>
      ${more(five, 10, (x) => csMoTable(x, hk), "with all five")}
      ${four.length ? `<details class="imore"><summary>${four.length} more with 4 of 5</summary>${csMoTable(four, hk)}</details>` : ""}
      <p class="sub" style="margin:10px 0 0">The five checks, over 20 sessions. Price: ${CM.slice(0, 3).join("; ").toLowerCase()}. Volume: ${CM.slice(3).join("; ").toLowerCase()}. Heavy = 1.3x the 50-day average or more. "Was" = 5 sessions ago.</p></section>`;
  };
  /* small line chart: S = [[values, class]], marks = [[value, label]], k = position of the low */
  const csLine = (S, lo, hi, marks, d0, d1, k, label) => {
    const W = 430, H = 130, X = W - 46, n = S[0][0].length, y = (v) => H - (v - lo) / ((hi - lo) || 1) * H, x = (i) => i * X / Math.max(1, n - 1);
    return `<svg class="csch" viewBox="0 -8 ${W} ${H + 30}" role="img" aria-label="${esc(label)}">${marks.map(([m, t]) => `<line x1="0" x2="${X}" y1="${y(m).toFixed(1)}" y2="${y(m).toFixed(1)}"/><text x="${X + 5}" y="${(y(m) + 4).toFixed(1)}">${t}</text>`).join("")}
      ${k > 0 ? `<line class="lowd" x1="${x(k).toFixed(1)}" x2="${x(k).toFixed(1)}" y1="-4" y2="${H}"/>` : ""}${S.map(([v, c]) => `<polyline class="${c}" points="${v.map((q, i) => (q == null ? "" : `${x(i).toFixed(1)},${y(q).toFixed(1)}`)).join(" ")}"/>`).join("")}
      <text y="${H + 18}">${d0}</text><text x="${X}" y="${H + 18}" text-anchor="end">${d1}</text></svg>`;
  };
  const csBars = (v, d0, d1, k, label) => {
    const W = 430, H = 130, X = W - 46, m = Math.max(1, ...v.map((q) => Math.abs(q || 0))), w = X / v.length;
    return `<svg class="csch" viewBox="0 -8 ${W} ${H + 30}" role="img" aria-label="${esc(label)}"><line x1="0" x2="${X}" y1="${H / 2}" y2="${H / 2}"/><text x="${X + 5}" y="${H / 2 + 4}">0</text>
      ${k > 0 ? `<line class="lowd" x1="${((k + 0.4) * w).toFixed(1)}" x2="${((k + 0.4) * w).toFixed(1)}" y1="-4" y2="${H}"/>` : ""}${v.map((q, i) => { const h = Math.abs(q || 0) / m * (H / 2); return q ? `<rect class="${q > 0 ? "u" : "d"}" x="${(i * w).toFixed(1)}" width="${(w * 0.7).toFixed(1)}" y="${(q > 0 ? H / 2 - h : H / 2).toFixed(1)}" height="${h.toFixed(1)}"/>` : ""; }).join("")}
      <text y="${H + 18}">${d0}</text><text x="${X}" y="${H + 18}" text-anchor="end">${d1}</text></svg>`;
  };
  const csName = (r) => `<button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut s12">${esc(shortName(r.n))}</div>`;
  const shortName = (n) => String(n || "").replace(/\s+(Class [A-C] )?(Common (Stock|Shares?)|Ordinary Shares?|American Depositary).*$/, "").replace(/\s+Class [A-C]$/, "").replace(/^(.{20,33})\s.*$/, (m, a) => (m.length > 34 ? a + "…" : m));
  const csWait = (r) => (r.state === "Light volume" ? `Over old resistance (${nfmt(r.level)}), volume too light${r.chase ? ", already extended" : ""}` : r.state === "Close" ? "Under resistance, within 5%" : r.state === "Triggered" ? (r.chase ? "Triggered, more than 5% past the level" : "Triggered, still near the level") : r.state === "Failed" ? "Broke out, then fell back under" : "Under resistance");
  const csRow = (r) => `<tr><td class="stc">${starBtn(r.t)}</td><td>${csName(r)}<div class="show-sm"><span class="tag ${CG[r.stage]}">${esc(r.stage)}</span></div></td><td class="hide-sm">${esc(r.ind)}</td><td class="hide-sm"><span class="tag ${CG[r.stage]}">${esc(r.stage)}</span></td>${r.score != null ? `<td class="n"><b>${r.score}</b></td><td class="n hide-sm">${pts(r.rel)}</td>` : `<td class="n hide-sm">${pct(r.bounce, 0)}</td><td class="n hide-sm">${r.beta == null ? "–" : r.beta.toFixed(1)}</td>`}<td class="n">${nfmt(r.px)}</td>
    <td class="n"><b>${nfmt(r.stage === "Breaking Out" || r.stage === "Failed" ? r.level : r.trigger)}</b><div class="mut s12">${r.stage === "Breaking Out" ? `${pct(r.gap)} above` : r.stage === "Failed" ? `${pct(r.gap)} under` : r.gap >= 0 ? "at the high" : `${Math.abs(r.gap).toFixed(1)}% under`}</div></td><td class="n hide-sm">${r.vol == null ? "–" : (r.vol / 1e6).toFixed(1) + "M"}</td><td class="hide-sm s13">${esc(csWait(r))}</td></tr>`;
  const csTable = (rows) => `<div class="tw"><table class="cst"><thead><tr><th></th><th>Stock</th><th class="hide-sm">Industry</th><th class="hide-sm">Stage</th>${rows.length && rows[0].score != null ? `<th class="n">Score</th><th class="n hide-sm">Fall vs HSI</th>` : `<th class="n hide-sm">Since low</th><th class="n hide-sm">Beta</th>`}<th class="n">Price</th><th class="n">Trigger</th><th class="n hide-sm">Volume needed</th><th class="hide-sm">Now</th></tr></thead><tbody>${rows.map(csRow).join("")}</tbody></table></div>`;
  /* momentum: 30 closes over 30 volume bars, green = up day (correction_changes.py) */
  const CM = ["Above a rising 20-day average", "Ahead of the index over 20 sessions", "Steady rise, no single day made most of it", "1.3x or more volume on up days", "More heavy up days than heavy down days"];
  const csSpark = (m) => { const n = m.v.length, w = 116 / n; return `<svg class="cssp" viewBox="0 0 116 46" role="img" aria-label="30 sessions: price line over volume, up days green">${m.v.map((q, i) => `<rect class="${m.u[i] === "1" ? "u" : "d"}" x="${(i * w).toFixed(1)}" width="${(w * 0.72).toFixed(1)}" y="${(46 - q * 0.22).toFixed(1)}" height="${(q * 0.22).toFixed(1)}"/>`).join("")}<polyline points="${m.c.map((q, i) => `${((i + 0.36) * w).toFixed(1)},${(22 - q * 0.2).toFixed(1)}`).join(" ")}"/></svg>`; };
  const csDots = (m) => `<span class="csdots" role="img" aria-label="${m.n} of 5: ${m.ok.map((q, i) => `${CM[i]} ${q ? "yes" : "no"}`).join("; ")}" title="${m.ok.map((q, i) => `${q ? "Yes" : "No"}: ${CM[i]}`).join("\n")}">${m.ok.map((q, i) => `<i class="${q ? "on" : ""}${i === 3 ? " gap" : ""}"></i>`).join("")}</span>`;
  const csMoRow = (r, ch) => { const m = r.mo; return `<tr><td class="stc">${starBtn(r.t)}</td><td>${csName(r)}<span class="tag ${CG[r.stage]}">${esc(r.stage)}</span></td><td>${csSpark(m)}</td><td>${csDots(m)}<div class="mut s12">${m.n} of 5${m.was !== m.n ? `, was ${m.was}` : m.n === 5 ? ` for ${m.days >= 60 ? "60+" : m.days} day${m.days === 1 ? "" : "s"}` : ""}</div></td><td class="n hide-sm">${pts(m.vs)}</td><td class="n hide-sm">${m.ud == null ? "–" : m.ud.toFixed(1) + "x"}</td><td class="n hide-sm">${m.hu} up, ${m.hd} down</td><td class="n hide-sm">${nfmt(r.px)}</td><td class="n">${nfmt(r.stage === "Breaking Out" || r.stage === "Failed" ? r.level : r.trigger)}<div class="mut s12">${r.stage === "Breaking Out" ? `${pct(r.gap)} above` : r.gap >= 0 ? "at the high" : `${Math.abs(r.gap).toFixed(1)}% under`}</div></td></tr>`; };
  const csMoTable = (rows, hk) => `<div class="tw"><table class="cst"><thead><tr><th></th><th>Stock</th><th>30 sessions</th><th>Checks</th><th class="n hide-sm">vs ${hk ? "HSI" : "SPY"}</th><th class="n hide-sm">Up/down volume</th><th class="n hide-sm">Heavy days</th><th class="n hide-sm">Price</th><th class="n">Trigger</th></tr></thead><tbody>${rows.map(csMoRow).join("")}</tbody></table></div>`;
  /* why each stock is on the list: the rule, signs for and against, catalyst (correction_reasons.py) */
  const csLink = (n) => { const t = n.title ? esc(n.title) : ""; return `${t ? (/^https:\/\//.test(n.link || "") ? `<a href="${esc(n.link)}" target="_blank" rel="noopener">${t}</a>` : t) : ""}${n.src ? ` <span class="mut">(${esc(n.src)}, ${sdate(n.day)})</span>` : ""}`; };
  const csCatShort = (w) => { const c = w.cat; if (!c) return "Not checked yet"; const y = (c.big || {}).why; return y ? y.kind.replace(/ \(.*/, "") : (c.news.find((n) => n.good && (n.kind !== "Results" || /\+([2-9]|\d\d)/.test(n.title))) || { kind: c.buys >= 3 ? "Buying back shares" : "No clear catalyst" }).kind; };
  const csWhyBody = (r, q, ix) => {
    const w = r.why, c = w.cat, li = (a, k) => a.map((q) => `<li class="${k}">${esc(q)}</li>`).join(""), L = [];
    if (c) {
      if (c.big) { const y = c.big.why; L.push(`<b>Biggest up day:</b> ${pct(c.big.up)} on ${c.big.vol.toFixed(1)}x volume, ${sdate(c.big.day)}. ${y ? `Likely reason: ${esc(y.kind)}. ${csLink(y)}` : "No clear reason found."}`); }
      c.news.forEach((n) => L.push(`<b>${esc(n.kind)}:</b> ${csLink(n)}`));
      if (c.buys >= 3) L.push(`<b>Buying back shares</b> on ${c.buys} of the last 30 days <span class="mut">(HKEX)</span>`);
      if (!c.big && !c.news.length && !(c.buys >= 3)) L.push(c.ok ? "No clear catalyst found." : "News did not load, tried again at the next scan.");
      if (c.bm) L.push(`<b>Next:</b> a board meeting date was announced on ${sdate(c.bm)}, which usually means results are close.`);
      else if (c.next) L.push(`<b>Next:</b> results around ${sdate(c.next)} <span class="mut">estimated from last year's date</span>`);
    } else L.push("Not looked up yet. It fills in over the next scans.");
    if (w.themes.length) L.push(`<b>Theme:</b> ${w.themes.map(esc).join(", ")}`);
    return `<div class="whyb">${q ? csChips(q) : ""}<p><b>Picked because:</b> ${esc(w.pick)}</p><div class="grid2"><div><h3 class="mch">Why it could lead</h3><ul class="chk">${li(w.for, "yes") || '<li class="na">Nothing yet.</li>'}</ul><h3 class="mch" style="margin-top:8px">What speaks against it</h3><ul class="chk">${li(w.against, "no") || '<li class="na">Nothing in these checks.</li>'}</ul></div>
      <div><h3 class="mch">Catalyst</h3><ul class="cat">${L.map((q) => `<li>${q}</li>`).join("")}</ul>${q ? `<h3 class="mch" style="margin-top:10px">Are its peers moving too?</h3>${csPeers(q.peers, ix)}` : ""}</div></div></div>`;
  };
  const csWhyItem = (r, R) => (r.why ? `<details class="why"><summary>${starBtn(r.t)}<span class="nm"><b>${esc(r.t)}</b> <small>${esc(shortName(r.n))}</small></span><span class="k s13">${(R && csTop(csFl(R, r.t))) || esc(csCatShort(r.why))}</span><span class="fa s12 nw"><span class="pos">${r.why.for.length} for</span>, <span class="neg">${r.why.against.length} against</span></span></summary>${csWhyBody(r, R && csFl(R, r.t), R && R.market_key === "hk" ? "HSI" : "SPY")}<p style="margin:0 0 10px"><button class="tk s13" data-t="${esc(r.t)}">Open chart of ${esc(r.t)}</button></p></details>` : "");
  const csWhy = (R) => {
    if (!R.reasons) return "";
    const hk = R.market_key === "hk", by = Object.fromEntries(R.rows.map((r) => [r.t, r])), a = [...new Set([...R.triggers, ...R.top, ...(R.building || []).filter((t) => by[t] && by[t].mo.n === 5)])].map((t) => by[t]).filter(Boolean), rest = R.rows.filter((r) => !a.includes(r)), it = (x) => x.map((r) => csWhyItem(r, R)).join("");
    return `<section class="card" id="csWhy"><h2>Why these stocks</h2><p class="sub">Tap a stock for why it was picked, why it could be a next leader, what speaks against it, and the catalyst. First: triggered today, within 5% of the trigger, or all five momentum checks.</p>
      <div class="strip st2-Neutral" style="margin-bottom:12px"><b>Evidence, not a forecast</b><span>The for and against count is not tested and does not rank anything. Catalysts are found by fixed rules, so read the headline before you rely on one.</span></div>
      ${it(a.slice(0, 12))}${a.length > 12 ? `<details class="imore"><summary>${a.length - 12} more near a trigger or building</summary>${it(a.slice(12))}</details>` : ""}${rest.length ? `<details class="imore"><summary>The other ${rest.length} on the list</summary>${it(rest)}</details>` : ""}
      ${R.reasons.checked < R.reasons.n ? `<p class="sub" style="margin:10px 0 0">Catalysts checked for ${R.reasons.checked} of ${R.reasons.n} stocks so far. The rest fill in over the next scans.</p>` : ""}</section>`;
  };
  /* Why each stock was flagged, in plain words, and whether its peers move the same way (flag_reasons.py) */
  const PT = { "Strong too": "t-up", Mixed: "t-vol", Weak: "t-down" };
  const csFl = (R, t) => ((R.flags || {}).by || {})[t];
  const csTop = (q) => (q ? [q.good.map(esc).join(", "), q.bad.length ? `<span class="neg">${q.bad.map(esc).join(", ")}</span>` : ""].filter(Boolean).join(", ") : "");
  const csPeerTag = (q) => (q && q.peers ? `<span class="tag ${PT[q.peers.tag]}">Peers ${q.peers.tag.toLowerCase()}</span>` : "");
  const csChips = (q) => `<div class="fchips">${q.good.map((x) => `<span>${esc(x)}</span>`).join("")}${q.bad.map((x) => `<span class="bad">${esc(x)}</span>`).join("")}${q.good.length || q.bad.length ? "" : `<em>${q.known ? "No clear business reason found" : "Company numbers not loaded yet"}</em>`}</div>`;
  const csTrack = (k, r, hk) => {
    if (!k) return `<p class="sub">Flagged ${sdate(r.since)} at ${nfmt(r.px0)}. Too recent for a chart.</p>`;
    const c = hk ? "HK$" : "$", all = [...k.s, ...k.x], lo = Math.min(...all), hi = Math.max(...all), W = 300, H = 92, n = k.s.length, X = (i) => (4 + (i / (n - 1)) * (W - 12)).toFixed(1), Y = (v) => (6 + ((hi - v) / (hi - lo || 1)) * (H - 12)).toFixed(1), L = (a) => a.map((v, i) => `${i ? "L" : "M"}${X(i)} ${Y(v)}`).join("");
    const e = k.s[n - 1], x = k.x[n - 1], m = (v) => c + v.toLocaleString("en-US"), up = e >= 10000;
    return `<div class="ftrack"><p><b class="big ${up ? "pos" : "neg"}">${m(e)}</b> from ${c}10,000 since it was flagged on ${sdate(r.since)}<br><span class="mut">${hk ? "Hang Seng fund" : "SPY"}: ${m(x)}</span></p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Stock against the index since it was flagged"><path d="${L(k.s)}L${[...k.x].map((v, i) => `${X(n - 1 - i)} ${Y(k.x[n - 1 - i])}`).join("L")}Z" class="ar ${e >= x ? "p" : "n"}"/><path d="${L(k.x)}" class="ix"/><path d="${L(k.s)}" class="st"/><circle cx="${X(0)}" cy="${Y(k.s[0])}" r="3.5"/><circle cx="${X(n - 1)}" cy="${Y(e)}" r="3.5" class="o"/></svg></div>`;
  };
  const csPeers = (p, ix) => (p ? `<p style="margin:0 0 6px"><b>${p.tag === "Strong too" ? "Yes, most are strong." : p.tag === "Mixed" ? "Mixed." : "No, most are weak."}</b> ${p.ahead} of ${p.n} other ${esc(p.group)} stocks are ahead of ${ix} over 3 months, and ${p.up} are above their 50-day.${p.by === "sector" ? " Its industry has too few scanned stocks, so this is its sector." : ""}</p>
    <table class="cst"><thead><tr><th>${p.n > p.names.length ? "Largest peers" : "Peer"}</th><th class="n">vs ${ix}, 3 months</th><th class="n">50-day</th></tr></thead><tbody>${p.names.map((q) => `<tr><td><button class="tk" data-t="${esc(q.t)}">${esc(q.t)}</button> <span class="mut s12">${esc(shortName(q.n))}</span></td><td class="n ${cls(q.vs)}">${pts(q.vs)}</td><td class="n">${q.up ? "Above" : "Below"}</td></tr>`).join("")}</tbody></table>` : `<p class="sub">Fewer than two other scanned stocks in its industry or sector.</p>`);
  const csFlagItem = (R, r, kind, open) => {
    const q = csFl(R, r.t), hk = R.market_key === "hk"; if (!q) return "";
    return `<details class="why"${open ? " open" : ""}><summary>${starBtn(r.t)}<span class="nm"><b>${esc(r.t)}</b> <small>${esc(shortName(r.n))}</small></span><span class="k s13">${csTop(q) || "No clear business reason"}</span><span class="fa s12 nw">${csPeerTag(q)}</span></summary><div class="whyb"><div class="grid2"><div>${csTrack((q.tracks || {})[kind], r, hk)}${csChips(q)}${(q.news || []).length ? `<h3 class="mch" style="margin-top:8px">In the news</h3><ul class="cat">${q.news.map((n) => `<li>${n.up != null ? `${pct(n.up)} on ${sdate(n.on)}: ` : ""}${esc(n.kind)}: ${csLink(n)}</li>`).join("")}</ul>` : ""}</div>
      <div><h3 class="mch">Why the scanner flagged it</h3><ul class="chk">${((q.rules || {})[kind] || []).map((x) => `<li class="yes">${esc(x)}</li>`).join("")}</ul><h3 class="mch" style="margin-top:10px">Are its peers moving too?</h3>${csPeers(q.peers, hk ? "HSI" : "SPY")}</div></div></div></details>`;
  };
  const csFlags = (R, rows, kind) => { const a = rows.filter((r) => csFl(R, r.t)); return a.length ? `<h3 class="mch" style="margin-top:16px">Why flagged, and are peers moving too?</h3><p class="sub" style="margin:2px 0 6px">What each company last reported, winners and losers alike. It is not proof of why the price moved. Money figures include dividends, before fees.</p>${a.slice(0, 10).map((r, i) => csFlagItem(R, r, kind, !i)).join("")}${a.length > 10 ? `<details class="imore"><summary>${a.length - 10} more</summary>${a.slice(10).map((r) => csFlagItem(R, r, kind)).join("")}</details>` : ""}` : ""; };
  const csEarlyT = (R, rows) => `<div class="tw"><table class="cst"><thead><tr><th></th><th>Stock</th><th class="hide-sm">Industry</th><th class="hide-sm">Peers</th><th class="n">First flagged</th><th class="n hide-sm">Now</th><th class="n hide-sm">vs HSI since</th><th class="n hide-sm">RS</th><th class="n">Trigger</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="stc">${starBtn(r.t)}</td><td>${csName(r)}<div class="show-sm">${csPeerTag(csFl(R, r.t))}</div></td><td class="hide-sm">${esc(r.ind)}</td><td class="hide-sm">${csPeerTag(csFl(R, r.t))}</td><td class="n nw">${sdate(r.since)}<div class="mut s12"><span class="hide-sm">${nfmt(r.px0)}, </span>${pct(r.ch, 0)}<span class="hide-sm"> since</span></div></td><td class="n hide-sm">${nfmt(r.px)}</td><td class="n hide-sm ${cls(r.lead)}">${pts(r.lead)}</td><td class="n hide-sm">${r.rs}</td><td class="n nw">${nfmt(r.trigger)}<div class="mut s12">${r.state === "Light volume" ? `light volume<span class="hide-sm"> so far</span>` : r.gap >= 0 ? "at the high" : `${Math.abs(r.gap).toFixed(1)}% under`}</div></td></tr>`).join("")}</tbody></table></div>`;
  const csEarly = (R) => {
    const e = R.early; if (!e) return ""; const q = e.score, a = e.rows.slice(0, 10), b = e.rows.slice(10);
    return `<section class="card" id="csEarly"><h2>Strong before the breakout</h2><p class="sub">Strength against HSI reached a 1-year high in the last 10 sessions, the industry is strong too, and there is no high-volume breakout yet. Any size. ${e.rows.length} on the list.${e.new.length ? ` New today: <b>${e.new.map(esc).join(", ")}</b>.` : ""}</p>
      <div class="strip st2-Neutral" style="margin-bottom:12px"><b>Did not pass the test</b><span>Since 2006 the typical stock flagged this way lagged HSI by 1.1 points over 3 months, and 48% beat it. Use it to look early, not to buy. The buy trigger still needs 1.4x volume.${q ? ` This correction: ${q.ahead} of ${q.n} flagged stocks are ahead of HSI so far.` : ""}</span></div>
      ${a.length ? csEarlyT(R, a) + (b.length ? `<details class="imore" style="margin-top:12px"><summary>${b.length} more</summary>${csEarlyT(R, b)}</details>` : "") + csFlags(R, e.rows, "early") : `<p class="empty">None today.</p>`}</section>`;
  };
  /* $100B+ companies turning early (big_leaders.py). US: bounce, beta and sales. Hong Kong: fell less and sales, HK$100B+ */
  const csBigT = (R, rows, hk) => `<div class="tw"><table class="cst"><thead><tr><th></th><th>Stock</th><th class="n">First flagged</th><th class="n hide-sm">Now</th><th class="n">Sales growth</th><th class="n hide-sm">${hk ? "Fall vs HSI" : "Off own low"}</th><th class="n hide-sm">Beta</th><th class="n hide-sm">vs ${hk ? "HSI" : "SPY"}, 3 months</th><th class="n hide-sm">Industry vs ${hk ? "HSI" : "SPY"}</th><th class="n">Trigger</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="stc">${starBtn(r.t)}</td><td>${csName(r)}${csPeerTag(csFl(R, r.t))}</td>
    <td class="n nw">${sdate(r.since)}<div class="mut s12"><span class="hide-sm">${nfmt(r.px0)}, </span>${pct(r.ch, 0)}<span class="hide-sm"> since</span></div></td><td class="n hide-sm">${nfmt(r.px)}</td><td class="n nw"><b>+${r.g}%</b><div class="mut s12">was ${pct(r.g0, 0)}${r.months === 6 ? '<span class="hide-sm">, half-year</span>' : r.months > 6 ? '<span class="hide-sm">, year to date</span>' : ""}</div></td><td class="n hide-sm${hk ? " " + cls(r.rel) : ""}">${hk ? pts(r.rel) : `+${r.own}%`}</td><td class="n hide-sm">${r.beta == null ? "–" : r.beta.toFixed(1)}</td><td class="n hide-sm ${cls(r.vs)}">${pts(r.vs)}</td><td class="n hide-sm ${cls(r.money)}">${pts(r.money)}</td>
    <td class="n nw">${r.state === "Triggered" ? `${nfmt(r.level)}<div class="mut s12">broke out ${sdate(r.broke)}</div>` : `${nfmt(r.trigger)}<div class="mut s12">${r.high ? "at a new high" : r.gap >= 0 ? "at the high" : `${Math.abs(r.gap).toFixed(1)}% under`}</div>`}</td></tr>`).join("")}</tbody></table></div>`;
  const csBig = (R) => {
    const b = R.big; if (!b) return "";
    const hk = R.market_key === "hk", full = b.rows.filter((r) => r.full), early = b.rows.filter((r) => !r.full), hi = b.rows.filter((r) => r.high);
    return `<section class="card" id="csBig"><h2>Big companies ${hk ? "that fell less" : "turning early"}</h2><p class="sub">${hk ? `Companies worth HK$100 billion or more with sales speeding up that fell less than most since the HSI peak on ${sdate(R.peak)}. Some are still far under their own high, so check the trigger column.` : "Looser rules for companies worth $100 billion or more."} ${b.rows.length} of ${b.pool} are on the list, ${full.length} of them a full match.${b.new.length ? ` New today: <b>${b.new.map(esc).join(", ")}</b>.` : ""}</p>
      <div class="strip st2-Neutral" style="margin-bottom:12px"><b>${hk ? "Not proven" : "For watching"}</b><span>${hk ? "Since 2010 the typical stock here lagged HSI by 0.5 points over 3 months. All big Hong Kong companies lagged by 2.1. After 6 months it was level with HSI. The buy trigger still needs 1.4x volume." : "Since 2010 the typical stock here lagged SPY by 1.4 points over 3 months. A few big winners lifted the 6-month average to 12.3 points ahead. The buy trigger still needs 1.4x volume."}</span></div>
      ${hi.length ? `<p style="margin:0 0 10px"><b>New highs on ${sdate(R.date)}:</b> ${hi.map((r) => `${esc(r.t)} on ${r.mult.toFixed(1)}x volume${r.mult < 1.4 ? " (normal volume, not a buy trigger)" : ""}`).join("; ")}.</p>` : ""}
      <h3 class="mch">Full match (${full.length})</h3>${full.length ? csBigT(R, full, hk) : `<p class="sub" style="margin:4px 0 0">${b.ready ? "None." : "None yet. The index low is under 4 sessions old, so it is too early to measure."}</p>`}
      ${early.length ? `<details class="imore" style="margin-top:12px"${full.length > 3 ? "" : " open"}><summary>${early.length} more marked Early</summary>${csBigT(R, early, hk)}</details>` : ""}
      ${csFlags(R, [...full, ...early], "big")}
      <p class="sub" style="margin:10px 0 0"><b>Early</b> = ${hk ? "in the third of big companies that fell least from the HSI peak to its low, and sales up 20% or more and speeding up. Many Hong Kong companies report sales only every half-year" : "strong bounce from its own low with beta 1.2 or more (top third of the big companies), and sales up 20% or more and speeding up"}. <b>Full match</b> = also ahead of ${hk ? "HSI" : "SPY"} over 3 months, and money is going into its industry${hk ? " (this label was not tested for Hong Kong)" : ""}.${b.nodata.length ? ` ${hk ? "Fell less, but no sales history found" : "Strong bounce, but no quarterly sales filed with the SEC"} to check: ${b.nodata.map(esc).join(", ")}.` : ""}${b.waiting.length ? ` Sales not loaded yet: ${b.waiting.map(esc).join(", ")}.` : ""}</p></section>`;
  };
  const csMine = (R) => {
    const by = Object.fromEntries(R.rows.map((r) => [r.t, r])), hk = R.market_key === "hk", mine = stars.get().filter((t) => /\.HK$/.test(t) === hk), on = mine.filter((t) => by[t]), off = mine.filter((t) => !by[t]);
    if (!mine.length) return `<p class="sub" style="margin:4px 0 0">Empty. Tap the star beside any stock to keep it here. Stars are saved in this browser only, so your phone and your computer keep separate lists.</p>`;
    const gone = Object.fromEntries(((R.change || {}).left || []).map((x) => [x.t, x])), fresh = R.change ? on.filter((t) => R.change.added.includes(t)) : [];
    return (fresh.length ? `<p class="sub" style="margin:2px 0 6px">Added in the last 5 sessions: <b>${fresh.map(esc).join(", ")}</b>.</p>` : "") + (on.length ? (R.change ? csMoTable(on.map((t) => by[t]), hk) : csTable(on.map((t) => by[t]))) + (R.reasons ? `<div style="margin-top:8px">${on.map((t) => csWhyItem(by[t], R)).join("")}</div>` : "") : "") + (off.length ? `<p class="sub" style="margin:8px 0 0">${hk ? "Not on the list now" : "No longer bounce leaders"}: ${off.map((t) => `${starBtn(t)} <button class="tk s13" data-t="${esc(t)}">${esc(t)}</button>${gone[t] ? ` (left ${sdate(gone[t].date)}: ${esc(gone[t].why)})` : ""}`).join(" ")}. Tap a star to remove it.</p>` : "");
  };
  function vCorrection(D) {
    const R = D.survivor;
    if (!R) return `<section class="card"><h2>Market correction</h2><p class="empty">Not available for this scan. It comes back after the next ${D.key === "us" ? "US" : "Hong Kong"} scan that completes.</p></section>`;
    const hk = R.market_key === "hk", A1 = hk ? "HSI" : "SPY", A2 = hk ? "HSTECH" : "QQQ", MK = hk ? "Hong Kong" : "US", LD = (n) => (hk ? `${n} on the list` : `${n} leader${n === 1 ? "" : "s"}`);
    if (!R.active) return `<section class="card"><div class="hd"><div><h2>Market correction</h2><p class="sub">${MK} · ${fdate(R.date)} close</p></div><span class="tag big t-up">No correction</span></div>
      <p style="margin:0">${A1} and ${A2} are not in a correction, so there is nothing to track here. The page fills in when either one closes 5% or more under its 52-week high and under its 50-day average.</p></section>`;
    const B = R.breadth, k = B.dates.indexOf(R.low), d0 = sdate(B.dates[0]), d1 = sdate(R.date), lv = R.level, by = Object.fromEntries(R.rows.map((r) => [r.t, r]));
    const real = R.sectors.filter((s) => s.name !== "Other"), back = real.filter((s) => s.x_bounce > 0).sort((a, b) => b.x_bounce - a.x_bounce).slice(0, 3).map((s) => s.name), hid = real.filter((s) => s.x_fall > 0 && s.x_bounce <= 0).sort((a, b) => b.x_fall - a.x_fall).slice(0, 4).map((s) => s.name);
    const list = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a[0] || "");
    const idx = (x) => `<tr><td><b>${x.key}</b><div class="show-sm"><span class="tag ${CL[x.label]}">${esc(x.label)}</span></div></td><td class="hide-sm"><span class="tag ${CL[x.label]}">${esc(x.label)}</span></td>${x.on ? `<td class="n hide-sm">${sdate(x.low)}</td><td class="n neg">${pct(x.drop)}</td><td class="n hide-sm ${cls(x.now)}">${pct(x.now)}</td><td class="n pos">${pct(x.off_low)}</td>` : `<td class="n mut" colspan="4">At a new high</td>`}<td class="n hide-sm ${cls(x.vs50)}">${pct(x.vs50)}</td></tr>`;
    const chk = (c) => `<li class="${c.na ? "na" : c.ok ? "yes" : "no"}"><b>${esc(c.name)}</b> <span class="mut">${c.pts} pts</span><div class="mut s12">${esc(c.note)}</div></li>`;
    const rate = (x) => { const q = x.rating; return `<div class="rate"><div class="rhead"><b>${x.key}</b><span class="rnum">${q.score}<small> / 100</small></span><span class="tag big ${CB[q.band]}">${q.band}</span></div>
      <div class="meter" role="img" aria-label="${x.key} reversal rating ${q.score} of 100"><i style="width:${q.score}%" class="${CB[q.band]}"></i><u style="left:40%"></u><u style="left:60%"></u><u style="left:80%"></u></div>
      <p class="sub" style="margin:6px 0 8px">Low: ${sdate(x.low)}, ${x.day} sessions ago. At this rating, past lows held <b>${q.held}%</b> of the time.</p>
      <h3 class="mch">The five signs of a low <span class="mut" style="font-weight:400">${q.classic} of 5</span></h3><ul class="chk">${q.checks.filter((c) => c.classic).map(chk).join("")}</ul>
      <h3 class="mch" style="margin-top:10px">Confirmation</h3><ul class="chk">${q.checks.filter((c) => !c.classic).map(chk).join("")}</ul></div>`; };
    const cols = (q, name, extra) => `<span class="nm">${name}</span><span class="n hide-sm ${cls(q.x_fall)}">${pts(q.x_fall)}</span><span class="n ${cls(q.x_bounce)}">${pts(q.x_bounce)}</span><span class="n hide-sm">${money(q.bounce)}</span><span class="n hide-sm">${q.a50 == null ? "–" : q.a50 + "%"}</span><span><span class="tag ${CF[q.tag]}">${esc(q.tag)}</span></span>`;
    const ind = (i) => `<details class="fi"><summary>${cols(i, `${esc(i.name)} <small>${i.n} stock${i.n === 1 ? "" : "s"}${i.names.length ? `, ${LD(i.names.length)}` : ""}</small>`)}</summary>
      <div class="fl">${i.names.length ? i.names.map((t) => `<span>${starBtn(t)}<button class="tk s13" data-t="${esc(t)}">${esc(t)}</button> <span class="tag ${CG[by[t].stage]}">${esc(by[t].stage)}</span></span>`).join("") : '<span class="mut">' + (hk ? "No stock on the list" : "No bounce leader") + ' in this industry.</span>'}</div></details>`;
    const sec = (s) => `<details class="fs"><summary>${cols(s, `<b>${esc(s.name)}</b> <small>${s.n} stocks, ${LD(s.leaders)}</small>`)}</summary>${s.industries.map(ind).join("")}</details>`;
    const trig = R.rows.filter((r) => r.new), top = R.top.map((t) => by[t]).filter(Boolean), b = R.buy, L = R.leaders;
    return `<section class="card" id="csTop"><div class="hd"><div><h2>Market correction</h2><p class="sub">${MK} · ${fdate(R.date)} close. In a correction since ${sdate(R.since)}, measured from the ${sdate(R.peak)} peak. The weaker of ${A1} and ${A2} sets the label.${hk ? " HSI is the Tracker Fund (2800), HSTECH the CSOP fund (3033)." : ""}</p></div><span class="tag big ${CL[R.label]}">${esc(R.label)}</span></div>
      ${lv ? `<div class="strip st2-${esc(lv)}"><b>${esc(lv)}</b><span>${esc(STANCE_TIP[lv] || "")}. The risk level still sets position size. Nothing on this page changes it.</span></div>` : ""}
      <p style="margin:10px 0 12px">${back.length ? `Since the ${sdate(R.low)} low, money is going back to ${esc(list(back))}.` : `Since the ${sdate(R.low)} low, no sector is ahead of ${A1}.`}${hid.length ? ` It hid in ${esc(list(hid))} on the way down, and those now lag.` : ""}</p>
      <div class="tw"><table><thead><tr><th>Index</th><th class="hide-sm">Status</th><th class="n hide-sm">Lowest close</th><th class="n">Drop to low</th><th class="n hide-sm">Now vs peak</th><th class="n">Since low</th><th class="n hide-sm">vs 50-day</th></tr></thead><tbody>${R.index.map(idx).join("")}</tbody></table></div></section>
    <section class="card" id="csRate"><div class="hd"><div><h2>Has the market bottomed?</h2><p class="sub">Reversal rating, 0 to 100: how likely the low is to hold. The weaker index sets the call.</p></div><span class="tag big ${CB[R.rating.band]}">${R.rating.key} ${R.rating.score} · ${R.rating.band}</span></div>
      <div class="grid2">${R.index.filter((x) => x.on).map(rate).join("")}</div>
      ${hk ? `<p class="sub" style="margin:12px 0 0"><b>How to read it.</b> Past Hang Seng lows held: Weak (under 40) 26%, Building (40 to 59) 41%, Likely (60 to 79) 44%, Strong (80+) 48%. Held = no close under the low in the next 60 sessions; Tracker Fund since 2009, each low counted once. A new closing low resets the rating to zero.</p>
      <p class="sub" style="margin:6px 0 0">Lows fail far more often here than in the US: even Strong was about a coin flip. The same rates are shown for HSTECH, which has too little history for its own. There is no volatility check, because no Hong Kong volatility index is available. Use it to judge the low, not to time a buy.</p>` : `<p class="sub" style="margin:12px 0 0"><b>How to read it.</b> Past lows held: Weak (under 40) 39%, Building (40 to 59) 53%, Likely (60 to 79) 64%, Strong (80+) 71%. Held = no close under the low in the next 60 sessions; SPY since 1993 and QQQ since 1999, each low counted once. A new closing low resets the rating to zero.</p>
      <p class="sub" style="margin:6px 0 0">The five signs on their own did not tell a low that held from one that failed, so most points come from confirmation. About 3 lows in 10 still failed at Strong, and buying the index the day it turned Likely did no better than any other day. Use it to judge the low, not to time a buy.${R.vix ? "" : " The VIX was not available today, so that check is left out."}</p>`}</section>
    ${b ? `<section class="card" id="csBuy"><div class="hd"><div><h2>When to buy: ${esc(b.state)}</h2><p class="sub">Three checks, all on closing prices, checked once after the US close.</p></div><span class="tag big ${b.state === "Window open" ? "t-up" : "t-vol"}">${esc(b.state)}</span></div>
      <div class="tw"><table class="buyt"><thead><tr><th>Check</th><th>What has to happen</th><th>${sdate(R.date)}</th></tr></thead><tbody>${b.checks.map((c, i) => `<tr><td class="nw"><b>${i + 1}. ${esc(c.name)}</b></td><td>${esc(c.rule)}</td><td class="${c.ok ? "pos" : ""}">${esc(c.now)}</td></tr>`).join("")}</tbody></table></div>
      <p class="sub" style="margin:10px 0 0">Check 1 had the best record of eight timings tested since 2008, but on only 9 corrections, and it did not hold up fully in 1997 to 2007. A guide, not a proven signal.</p></section>` : ""}
    ${csBig(R)}
    ${csEarly(R)}
    ${csWatch(R)}
    ${csWhy(R)}
    <section class="card" id="csBreadth"><h2>Breadth since the peak</h2><p class="sub">${R.market.stocks.toLocaleString("en-US")} scanned stocks. The dashed line marks the ${sdate(R.low)} low.</p>
      <div class="grid2 csg"><div><h3 class="mch">${A1} and ${A2}, ${hk ? `${d0} = 100` : "peak = 100"}</h3><div class="lvl"><span><i class="solid" style="border-color:#0F6E66"></i>${A1} ${B.spy[B.spy.length - 1]}</span><span><i class="solid" style="border-color:#B8741A"></i>${A2} ${B.qqq[B.qqq.length - 1]}</span></div>
        ${(() => { const a = [...B.spy, ...B.qqq].filter((v) => v != null), lo = Math.floor(Math.min(...a) / 5) * 5 - 1, hi = Math.max(101, Math.ceil(Math.max(...a))); return csLine([[B.spy, "a"], [B.qqq, "b"]], lo, hi, (hi - lo > 30 ? [[100, "100"], [80, "80"], [60, "60"], [40, "40"]] : [[100, "100"], [95, "95"], [90, "90"], [85, "85"], [80, "80"]]).filter(([m]) => m > lo), d0, d1, k, `${A1} and ${A2} since the peak`); })()}</div>
      <div><h3 class="mch">Stocks above their averages</h3><div class="lvl"><span><i class="solid" style="border-color:#8A8A80"></i>20-day ${Math.round(B.p20[B.p20.length - 1])}%</span><span><i class="solid" style="border-color:#0F6E66"></i>50-day ${Math.round(B.p50[B.p50.length - 1])}%</span><span><i class="solid" style="border-color:#B8741A"></i>200-day ${Math.round(B.p200[B.p200.length - 1])}%</span></div>
        ${csLine([[B.p20, "g"], [B.p50, "a"], [B.p200, "b"]], 0, 100, [[75, "75%"], [50, "50%"], [25, "25%"]], d0, d1, k, "Share of stocks above their 20-, 50- and 200-day averages")}</div>
      <div><h3 class="mch">Advances minus declines, running total</h3><div class="lvl"><span>${sdate(R.date)}: ${B.adv.toLocaleString("en-US")} up, ${B.dec.toLocaleString("en-US")} down</span></div>
        ${(() => { const a = B.ad.filter((v) => v != null), lo = Math.min(...a), hi = Math.max(...a, 0), p = (hi - lo) * 0.08 || 1; return csLine([[B.ad, "a"]], lo - p, hi + p, [[0, "0"]], d0, d1, k, "Advances minus declines since the peak"); })()}</div>
      <div><h3 class="mch">New 52-week highs minus lows</h3><div class="lvl"><span>${sdate(R.date)}: <span class="pos">${B.highs} highs</span>, <span class="neg">${B.lows} lows</span></span></div>${csBars(B.net, d0, d1, k, "New highs minus new lows since the peak")}</div></div>
      ${R.diverge.length ? `<p class="sub" style="margin:10px 0 0"><b>Better breadth at a lower low:</b> ${R.diverge.map((v) => `${v.index} made a new low on ${sdate(v.date)} with ${v.lows} new lows (${v.lows0} on ${sdate(v.before)}) and ${v.p50}% of stocks above the 50-day (${v.p500}%)`).join("; ")}.</p>` : ""}</section>
    <section class="card" id="csFlow"><h2>Where money is going</h2><p class="sub">Tap a sector to open its industries, then an industry to see its ${hk ? "stocks on the list" : "bounce leaders"}. Sorted by the move since the low. An estimate from price, market value and volume, not fund purchases.</p>
      <div class="flow"><div class="fh"><span>Sector</span><span class="n hide-sm">Fall vs ${A1}</span><span class="n">Since low vs ${A1}</span><span class="n hide-sm">Value since low</span><span class="n hide-sm">Above 50-day</span><span>Money flow</span></div>${R.sectors.map(sec).join("")}</div>
      <p class="sub" style="margin:10px 0 0">Fall = ${sdate(R.peak)} to ${sdate(R.low)}, in points against ${A1}. Strong both ways = fell less and bounced more. Money returning = fell more, now bouncing more. Shelter = fell less, now lagging. Money leaving = behind both ways. All ${R.market.stocks.toLocaleString("en-US")} stocks: ${money(R.market.fall)} in the fall, ${money(R.market.bounce)} since.</p></section>
    <section class="card" id="csLead"><div class="hd"><div><h2>${hk ? "Stocks that fell less" : "Bounce leaders"}: wait for the trigger</h2><p class="sub">${L.n} stocks: ${hk ? `fell less than HSI from ${sdate(R.peak)} to ${sdate(R.low)}, RS 80 or more, within 15% of the 52-week high and above the 200-day. Score = 0 to 100, where 100 fell least of all scanned stocks.` : "the top 10% on rise since the low plus beta (how hard a stock swings against SPY), beta 1.2 or more."} ${L.stages.Bouncing} Bouncing, ${L.stages.Recovering} Recovering, ${L.stages["Breaking Out"]} Breaking Out, ${L.stages.Failed} Failed. A watchlist is not a buy list.</p></div></div>
      ${hk ? `<div class="strip st2-Neutral" style="margin-bottom:14px"><b>Not proven</b><span>Since 2008 the typical trigger beat HSI by only 0.8 points over 3 months, and 54% fell back under the breakout within 10 sessions.</span></div>` : ""}
      <h3 class="mch">Triggered on ${sdate(R.date)}</h3>${trig.length ? csTable(trig) : `<p class="sub" style="margin:4px 0 0">None today.</p>`}
      <h3 class="mch" style="margin-top:16px">Closest to a trigger</h3><p class="sub" style="margin:2px 0 6px">Up to 15, within 5% of the trigger and not triggered yet, ${hk ? "highest score" : "strongest bounce plus beta"} first. Trigger = a close above that price on at least the volume shown, with the stock above its 50-day.</p>${top.length ? csTable(top) : `<p class="sub" style="margin:0">None within 5% today.</p>`}
      ${R.change ? "" : `<h3 class="mch" style="margin-top:16px">My watchlist</h3><div id="csMine">${csMine(R)}</div>`}
      <details class="imore" style="margin-top:12px"><summary>All ${L.n} ${hk ? "stocks that fell less" : "bounce leaders"}</summary>${csTable(R.rows)}</details>
      <p class="sub" style="margin:10px 0 0">Bouncing = still under its 50-day. Recovering = back above it. Breaking Out = triggered in the last 10 sessions and held. Failed = triggered, then closed back under. ${hk ? "The score mainly warns about the weak end: triggers in stocks scoring under 40 lagged HSI, those over 60 were slightly ahead, and 80+ was no better than 60 to 79. The rule was found and tested on the same years." : "In testing since 2008 the typical trigger did about the same as SPY over 3 months and half fell back within 10 sessions, so this list is for watching. There is no score: it did not hold up in the older test period."}</p></section>
    <section class="card" id="csHist"><div class="grid2"><div><h2>${hk ? "Themes on the list" : "Themes among the leaders"}</h2><p class="sub">Your theme lists with 2 or more ${hk ? "stocks on the list" : "bounce leaders"}.</p><ul class="focus">${R.themes.map((t) => `<li><b>${esc(t.name)}</b> <span class="mut s12">${t.n} of ${t.of}</span><div class="s12">${tks(t.names)}</div></li>`).join("") || '<li class="mut">No theme has 2 or more now.</li>'}</ul></div>
      <div><h2>Signal history</h2><p class="sub">This correction, newest first.</p><ul class="focus hist">${R.history.map((e) => `<li><span class="mut nw">${sdate(e.date)}</span> ${esc(e.text)}</li>`).join("") || '<li class="mut">Nothing yet.</li>'}</ul>
      ${R.log.length ? `<h3 class="mch" style="margin-top:14px">Earlier triggers</h3><ul class="focus hist">${R.log.map((e) => `<li><span class="mut nw">${sdate(e.date)}</span> <button class="tk s13" data-t="${esc(e.t)}">${esc(e.t)}</button> closed ${nfmt(e.close)} above ${nfmt(e.level)}. Now: ${esc(e.stage)}${e.px ? ` at ${nfmt(e.px)}` : ""}</li>`).join("")}</ul>` : `<p class="sub" style="margin:10px 0 0">Stock triggers are logged from the first live scan and listed here with what happened next.</p>`}</div></div></section>
    <p class="sub" style="margin:0 2px">Watch only. This page does not change the risk level, a status or a trade plan.</p>`;
  }
  after.correction = (D) => {
    const R = D.survivor; if (!R || !R.active) return;
    $("#main").onclick = (e) => {
      const b = e.target.closest("[data-star]"); if (!b || state.tab !== "correction") return;
      e.preventDefault(); e.stopPropagation(); stars.flip(b.dataset.star);
      const m = $("#csMine"); if (m) m.innerHTML = csMine(R);
      document.querySelectorAll("[data-star]").forEach((x) => x.setAttribute("aria-pressed", stars.get().includes(x.dataset.star)));
    };
  };

  /* ---------------- Breadth: indexes, sectors and volume (market_breadth.py) ---------------- */
  const TR = { Uptrend: "t-up", Downtrend: "t-down", Sideways: "t-side" }, GR = { Strong: "t-up", Improving: "t-move", Weak: "t-down" };
  const pts = (x) => (x == null ? "–" : (x >= 0.05 ? "+" : "") + x.toFixed(1).replace("-0.0", "0.0"));
  const tks = (a) => (a || []).map((t) => `<button class="tk s13" data-t="${esc(t)}">${esc(t)}</button>`).join(" ");
  /* new 52-week highs minus lows, one bar per session (new_highs.py) */
  const highs = (N) => {
    if (!N) return "";
    const T = { Green: "t-up", Red: "t-down", Mixed: "t-side" };
    const bars = (r) => { const m = Math.max(1, ...r.net.map(Math.abs)), w = 100 / r.net.length; return `<svg viewBox="0 0 100 44" preserveAspectRatio="none" role="img" aria-label="Net new highs of the ${esc(r.name)}, last ${r.net.length} sessions"><line x1="0" x2="100" y1="22" y2="22"/>${r.net.map((v, i) => { const h = Math.abs(v) / m * 21; return v ? `<rect class="${v > 0 ? "u" : "d"}" x="${(i * w).toFixed(2)}" width="${(w * 0.75).toFixed(2)}" y="${(v > 0 ? 22 - h : 22).toFixed(2)}" height="${h.toFixed(2)}"/>` : ""; }).join("")}</svg>`; };
    const run = (r) => (r.run ? `More ${r.run > 0 ? "highs" : "lows"} for ${Math.abs(r.run)}${Math.abs(r.run) >= r.net.length ? "+" : ""} session${Math.abs(r.run) > 1 ? "s" : ""}` : "As many highs as lows");
    return `<div id="mkHighs"><h3 class="mch" style="margin-top:18px">New 52-week highs vs lows</h3><p class="sub" style="margin:2px 0 0">${esc(N.text)}</p>
      <div class="mts m3 nhs">${N.rows.map((r) => `<div class="mt"><b>${esc(r.name)}</b><span><span class="tag ${T[r.status]}">${r.status}</span></span><small><span class="pos">${r.hi} high${r.hi === 1 ? "" : "s"}</span>, <span class="neg">${r.lo} low${r.lo === 1 ? "" : "s"}</span><br>${run(r)}</small>${bars(r)}</div>`).join("")}</div>
      <p class="sub" style="margin:6px 0 0">Bars: new highs minus new lows, last ${N.rows[0].net.length} sessions, each index on its own scale. Green or Red needs 3 sessions in a row. ${(() => { const q = N.rows.find((r) => r.key === "IXIC"), w = N.rows.find((r) => r.key === "DJI"); return (q ? `The Nasdaq covers about ${(Math.round(q.n / 100) * 100).toLocaleString("en-US")} stocks, many of them small. ` : "") + (w ? "The Dow has only 30, so one or two stocks can change its colour." : ""); })()}</p></div>`;
  };
  /* breadth over time, RSP against SPY, groups (breadth_history.py) */
  const HC = { p20: "#B7791F", p50: "#0F6E66", p200: "#3F6FB5", SPY: "#23231F", QQQ: "#8A57B0", RSP: "#0F6E66", IWM: "#C0612B", ratio: "#0F6E66", ratio50: "#9B9A92" };
  const histCard = (H, day) => {
    if (!H) return "";
    const box = (id, t, sub, h) => `<h3 class="mch" style="margin-top:16px">${t}</h3><p class="sub" style="margin:2px 0 4px">${sub}</p><div class="lvl" id="${id}L"></div><div class="bhc" style="height:${h}px"><canvas id="${id}" role="img" aria-label="${t}"></canvas></div>`;
    const row = (r) => `<tr><td>${r.ind ? `<b>${esc(r.n)}</b>` : esc(r.n)}<div class="mut s12">${r.t}${r.ind ? " · industry" : ""}</div></td><td class="n ${cls(r.m1)}">${pts(r.m1)}</td><td class="n ${cls(r.m3)}">${pts(r.m3)}</td><td class="n">${r.a50 ? "Yes" : '<span class="mut">No</span>'}</td></tr>`;
    const tb = (a) => `<div class="tw"><table class="bht"><thead><tr><th>Group</th><th class="n">1 month</th><th class="n">3 months</th><th class="n">Above 50-day</th></tr></thead><tbody>${a.map(row).join("")}</tbody></table></div>`, k = Math.ceil(H.rows.length / 2);
    return `<section class="card" id="mkHist"><div class="hd"><div><h2>Are more stocks taking part?</h2><p class="sub">US · ${fdate(day)} close. For information only, not a buy signal.</p></div><span class="tag big ${{ good: "t-up", mid: "t-side", bad: "t-down" }[H.k]}">${esc(H.word)}</span></div>
      <p style="margin:0 0 10px">${H.text.map(esc).join(" ")}</p>
      <div class="chips" id="bhRange">${RANGES.map(([n, l]) => `<button class="chip" data-n="${n}" aria-pressed="${n === 126}">${l}</button>`).join("")}</div>
      ${box("bhP", "Stocks above their averages", `Share of today's ${H.n.toLocaleString("en-US")} scanned stocks. Above 50% is healthy, under 40% is weak.`, 220)}
      ${box("bhX", "Index funds", "% change since the left edge. RSP counts every S&amp;P 500 company the same, IWM is small companies.", 220)}
      ${box("bhR", "RSP divided by SPY", "Left edge = 100. Rising means the average stock is beating the index, even if both fall.", 150)}
      <h3 class="mch" style="margin-top:16px">Groups against SPY</h3><p class="sub" style="margin:2px 0 4px">Points ahead of or behind SPY, strongest month first. Industries are in bold.${H.missing.length ? ` No price today: ${H.missing.map(esc).join(", ")}.` : ""}</p>
      <div class="bh2">${tb(H.rows.slice(0, k))}${tb(H.rows.slice(k))}</div>
      <p class="sub" style="margin:10px 0 0">Since 2003, SPY's next month was no better when RSP/SPY was above its 50-day average than when it was below. It explains the market, it does not predict it.</p></section>`;
  };
  /* 27 tech ETFs for reference (breadth_history.py) */
  const techCard = (H, day) => {
    const T = (H || {}).tech || []; if (!T.length) return "";
    const c = (v, x = "") => `<td class="n ${x} ${cls(v)}">${pts(v)}</td>`;
    const row = (r) => `<tr><td>${esc(r.n)}<div class="mut s12">${r.t} · ${esc(r.g)}</div></td>${c(r.m1)}${c(r.m3)}${c(r.m6, "hide-sm")}<td class="n">${r.trend ? `<span class="tag ${TR[r.trend]}">${r.trend}</span>` : '<span class="mut">–</span>'}${r.young ? '<div class="mut s12">new fund</div>' : ""}</td></tr>`;
    const tb = (a) => `<div class="tw"><table class="bht bte"><thead><tr><th>ETF</th><th class="n">1 month</th><th class="n">3 months</th><th class="n hide-sm">6 months</th><th class="n">Trend</th></tr></thead><tbody>${a.map(row).join("")}</tbody></table></div>`, k = Math.ceil(T.length / 2), q = T.filter((r) => r.m3 != null);
    return `<section class="card" id="mkTech"><h2>Tech ETFs against SPY</h2><p class="sub">US · ${fdate(day)} close. Points ahead of or behind SPY, strongest month first. ${q.filter((r) => r.m3 > 0).length} of ${q.length} are ahead over 3 months. For reference only.${H.tech_missing.length ? ` No price today: ${H.tech_missing.map(esc).join(", ")}.` : ""}</p>
      <div class="bh2">${tb(T.slice(0, k))}${tb(T.slice(k))}</div>
      <p class="sub" style="margin:10px 0 0">Uptrend = above a rising 50-day average and above the 200-day. Downtrend = below a falling 50-day. Sideways = everything else.${T.some((r) => r.young) ? " A new fund has no 200-day average yet, so only its 50-day counts." : ""}</p></section>`;
  };
  function histDraw(S) {
    if (!$("#bhP")) return;
    if (!S || !window.Chart) { document.querySelectorAll(".bhc").forEach((b) => { b.style.height = "auto"; b.innerHTML = `<p class="empty">The chart did not load. Reload the page to try again.</p>`; }); return; }
    const draw = (n) => {
      (state.bh || []).forEach((c) => c.destroy()); state.bh = [];
      document.querySelectorAll("#bhRange .chip").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.n === n));
      const d = S.d.slice(-n), cut = (k) => S[k].slice(-n), last = (a) => a[a.length - 1];
      const from = (k, b, f) => { const a = cut(k), z = b == null ? a.find((v) => v != null) : b; return a.map((v) => (v == null || !z ? null : f(v / z))); };
      const one = (id, L, fmt, y) => {
        $(`#${id}L`).innerHTML = L.map(([k, name, a]) => `<span><i class="${k === "ratio50" ? "" : "solid"}" style="border-color:${HC[k]}"></i>${name} <b>${fmt(last(a))}</b></span>`).join("");
        state.bh.push(new Chart($(`#${id}`), { type: "line", data: { labels: d.map(sdate), datasets: L.map(([k, name, a]) => ({ label: name, data: a, borderColor: HC[k], backgroundColor: HC[k], borderWidth: k === "p50" || k === "RSP" || k === "ratio" ? 2.4 : 1.4, borderDash: k === "ratio50" ? [4, 3] : [], pointRadius: 0, tension: 0.1 })) },
          options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => fdate(d[it[0].dataIndex]), label: (c) => `${c.dataset.label}: ${fmt(c.raw)}` } } },
            scales: { x: { grid: { display: false }, ticks: { color: "#626259", maxTicksLimit: 6, maxRotation: 0 } }, y: { ...y, ticks: { color: "#626259", maxTicksLimit: 6, callback: y.cb }, afterFit: (s) => { s.width = 46; }, grid: { color: (c) => (c.tick.value === y.base ? "#9B9A92" : "#EAE9E3") } } } } }));
      };
      one("bhP", [["p20", "20-day", cut("p20")], ["p50", "50-day", cut("p50")], ["p200", "200-day", cut("p200")]], (v) => (v == null ? "–" : Math.round(v) + "%"), { min: 0, max: 100, base: 50, cb: (v) => v + "%" , afterBuildTicks: (s) => { s.ticks = [0, 25, 50, 75, 100].map((value) => ({ value })); } });
      one("bhX", ["RSP", "SPY", "QQQ", "IWM"].map((k) => [k, k, from(k, null, (v) => (v - 1) * 100)]), (v) => pct(v).replace("-0.0%", "0.0%"), { base: 0, cb: (v) => v + "%" });
      const r0 = cut("ratio").find((v) => v != null);
      one("bhR", [["ratio", "RSP/SPY", from("ratio", r0, (v) => v * 100)], ["ratio50", "50-day average", from("ratio50", r0, (v) => v * 100)]], (v) => (v == null ? "–" : v.toFixed(1)), { base: 100, cb: (v) => v });
    };
    $("#bhRange").onclick = (e) => { const b = e.target.closest("button"); if (b) draw(+b.dataset.n); };
    draw(126);
  }
  function vBreadth(D) {
    const B = D.breadth;
    if (!B) return `<section class="card"><h2>Market breadth</h2><p class="empty">${D.key === "us" ? "Not available for this scan. It comes back after the next US scan that completes." : "US only. Tap US at the top to see it."}</p></section>`;
    const tile = (x) => `<button class="mt" data-mc="${x.key}" aria-pressed="false"><b>${esc(x.name)}</b><span><span class="tag ${TR[x.trend]}">${x.trend}</span>${x.con ? '<span class="tag t-move">Contraction</span>' : ""}</span>
      <small>Momentum ${x.mom.toLowerCase()}<br><span class="${cls(x.r21)}">${pct(x.r21)}</span> in 21 sessions${x.big ? `<br>Up/down volume ${x.ud == null ? "–" : x.ud.toFixed(2)}` : ""}</small>
      ${x.big ? `<em class="${x.ok ? "pos" : "neg"}">${x.ok ? "Confirms" : "Does not confirm"}</em><span class="mb3">${x.big.map((c) => `<span><b>${esc(c.t.replace("-", "."))}</b><i class="${cls(c.ytd)}">${pct(c.ytd)}</i></span>`).join("")}</span>` : ""}</button>`;
    const v = B.volume, lv = B.level, by = [...B.sectors].sort((a, b) => ({ Strong: 0, Improving: 1, Weak: 2 }[a.grade] - { Strong: 0, Improving: 1, Weak: 2 }[b.grade]) || b.x21 - a.x21), strong = by.filter((s) => s.grade === "Strong"), imp = by.filter((s) => s.grade === "Improving"), weak = by.filter((s) => s.grade === "Weak");
    const grp = (x, tag, extra) => `<li><span class="tag ${tag}">${esc(extra)}</span><b>${esc(x.name)}</b> <span class="mut s12">${x.x21 != null ? `${pts(x.x21)} pts vs S&amp;P 500, 21 sessions` : `typical stock ${pts(x.x20)} pts vs S&amp;P 500, 20 sessions`}</span>${(x.names || []).length ? `<div class="s12 mut">Top Stocks: ${tks(x.names)}</div>` : ""}</li>`;
    const past = (x) => (x ? x.map((y) => `<span class="${Math.abs(y) < 0.05 ? "mut" : cls(y)}">${pts(y)}</span>`).join(" / ") : '<span class="mut">–</span>');
    return `${histCard(B.hist, B.date)}${techCard(B.hist, B.date)}<section class="card" id="mkBreadth"><div class="hd"><div><h2>Market breadth</h2><p class="sub">US · ${fdate(B.date)} close. Is the move broad? Tap any box to change the chart.</p></div><span class="tag big ${{ good: "t-up", mid: "t-vol", bad: "t-down" }[B.verdict.k]}">${esc(B.verdict.word)}</span></div>
      <p style="margin:0 0 12px">${esc(B.verdict.text)}</p>
      <div class="mts m3">${B.index.map(tile).join("")}</div>
      <div class="hd" style="margin-top:14px;align-items:center"><h3 class="mch" id="mcName"></h3><div class="chips" id="mcRange">${RANGES.map(([n, l]) => `<button class="chip" data-n="${n}" aria-pressed="${n === 126}">${l}</button>`).join("")}</div></div>
      <p class="sub" id="mcWhy" style="margin:2px 0 6px"></p><div class="mchart" id="mcBox"></div><div class="lvl" id="mcLg"></div><div id="mcBig"></div>
      ${highs(B.nh)}<h3 class="mch" style="margin-top:18px">11 sectors</h3><p class="sub" style="margin:2px 0 0">Under each one: three of its biggest companies and their price change this year.</p><div class="mts m4">${B.sectors.map(tile).join("")}</div>
      <p class="sub" style="margin:12px 0 0"><b>Volume, all ${v.n.toLocaleString("en-US")} scanned stocks:</b> ${v.day ?? "–"}% in rising stocks today, ${v.d10 ?? "–"}% over 10 sessions (${v.p10 ?? "–"}% in the 10 before). ${v.adv.toLocaleString("en-US")} rose, ${v.dec.toLocaleString("en-US")} fell. ${v.p50 ?? "–"}% are above their 50-day.</p></section>
    <section class="card" id="mkFocus"><h2>Where to look${lv ? ` at ${esc(lv)}` : ""}</h2><p class="sub">Groups to check first. A strong group is not a buy signal; the stock still needs its own setup. A theme can lead while its sector is weak.</p>
      <div class="plan3">${B.plan.map((p) => `<div class="${p.level === lv ? "on st2-" + p.level : ""}"><b>${p.level}: ${esc(p.head)}</b><p>${esc(p.text)}</p></div>`).join("")}</div>
      <div class="grid2" style="margin-top:14px"><div><h3 class="mch">Sectors</h3><ul class="focus">${[...strong, ...imp].map((x) => grp(x, GR[x.grade], x.grade)).join("") || '<li class="mut">No sector is strong or improving now.</li>'}</ul>${weak.length ? `<p class="sub" style="margin:8px 0 0">Weak or lagging, skip for now: ${weak.map((x) => esc(x.name)).join(", ")}.</p>` : ""}</div>
      <div><h3 class="mch">Themes</h3><ul class="focus">${B.themes.map((x) => grp(x, x.status === "Leading" ? "t-up" : "t-move", x.status)).join("") || '<li class="mut">No theme is leading or building now.</li>'}</ul></div></div>
      <details class="imore" style="margin-top:12px"><summary>All ${B.sectors.length} sectors and past results</summary><div class="tw sect"><table><thead><tr><th>Sector</th><th>Trend</th><th class="n">21 sess. vs S&amp;P</th><th class="n hide-sm">63 sess. vs S&amp;P</th><th class="n hide-sm">Up/down volume</th><th class="n hide-sm">Stocks above 50-day</th><th class="n">Past month${lv ? ` at ${esc(lv)}` : ""}</th></tr></thead><tbody>
      ${by.map((s) => `<tr><td>${esc(s.name)}<div class="mut s12">${s.key} · ${s.grade}</div></td><td><span class="tag ${TR[s.trend]}">${s.trend}</span>${s.con ? '<div class="mut s12">Contraction</div>' : ""}</td><td class="n ${cls(s.x21)}">${pts(s.x21)}</td><td class="n hide-sm ${cls(s.x63)}">${pts(s.x63)}</td><td class="n hide-sm">${s.ud == null ? "–" : s.ud.toFixed(2)}</td><td class="n hide-sm">${s.p50 == null ? "–" : s.p50 + "%"}</td><td class="n">${past(s.past)}</td></tr>`).join("")}</tbody></table></div>
      <p class="sub" style="margin:8px 0 0">Past month = average points ahead of or behind the S&amp;P 500 over the month after a ${esc(lv || "given")} day, 2009–2018 / 2019–2026. The gaps are small and most sectors flip between the two periods, so use them as background only. Buying whichever sector was hottest did not beat the S&amp;P 500.</p></details>
      <p class="sub" style="margin:10px 0 0">Strong = uptrend, ahead of the S&amp;P 500 over 21 and 63 sessions, more volume on up days. Improving = above the 50-day and ahead over 21 sessions. This section does not change the risk level or any buy rule.</p></section>`;
  }
  after.breadth = async (D) => {
    const B = D.breadth, box = $("#mcBox"); if (!B || !box) return;
    const C = (state.breadth = state.breadth || await getJson("data/breadth_us.json"));
    if (!document.body.contains(box)) return;
    histDraw(C && C.hist);
    if (!C) { box.innerHTML = `<div class="empty">The chart did not load. Reload the page to try again.</div>`; return; }
    const all = [...B.index, ...B.sectors]; let key = B.index[0].key, n = 126, ch = null;
    const draw = () => {
      const x = all.find((i) => i.key === key);
      document.querySelectorAll("[data-mc]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mc === key));
      document.querySelectorAll("#mcRange .chip").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.n === n));
      $("#mcName").textContent = `${x.name} ${nfmt(x.px)}`;
      $("#mcWhy").textContent = `${x.trend}${x.con ? ", contracting" : ""}: ${x.why}. RSI ${x.rsi}, MACD ${x.macd_up ? "above" : "below"} its signal line.${x.big ? ` Chart: ${key}, the sector ETF.` : ""}`;
      const has = (t) => (D.more_charts || []).includes(t) || allStocks(D)[t];
      $("#mcBig").innerHTML = !x.big ? "" : `<ul class="bigs">${x.big.map((c) => `<li>${has(c.t) ? `<button class="tk s13" data-t="${esc(c.t)}">${esc(c.t.replace("-", "."))}</button>` : `<b>${esc(c.t.replace("-", "."))}</b>`}<span>${esc(c.n)}</span><span class="mut">${c.cap == null ? "" : c.cap >= 1000 ? `~$${(c.cap / 1000).toFixed(2)}T` : `~$${Math.round(c.cap)}B`}</span><span class="${cls(c.ytd)}">${pct(c.ytd)} YTD</span></li>`).join("")}</ul>`;
      if (ch) { state.lw = state.lw.filter((c) => c !== ch); try { ch.remove(); } catch (e) {} }
      const k = state.lw.length, r = state.range; state.range = n; drawChart(box, key, C); state.range = r; ch = state.lw[k] || null;
      const L = C.levels[key] || [], line = (c, t, s) => `<span><i class="${s}" style="border-color:${c}"></i>${t}</span>`;
      $("#mcLg").innerHTML = line("#E0A526", "21-day EMA", "solid") + line("#3F6FB5", "50-day", "solid") + line("#8A57B0", "200-day", "solid") + L.map((l) => line(LV[l[2]][0], `${esc(l[0])} ${nfmt(l[1])}`, "")).join("") + ((C.reads[key] || {}).tl ? line("#C0612B", "Downtrend line", "") : "");
    };
    document.querySelectorAll("[data-mc]").forEach((b) => (b.onclick = () => { key = b.dataset.mc; draw(); const y = $("#mcName").getBoundingClientRect(); if (y.top > innerHeight - 260 || y.top < 100) $("#mcName").scrollIntoView({ block: "start", behavior: "smooth" }); }));
    $("#mcRange").onclick = (e) => { const b = e.target.closest("button"); if (b) { n = +b.dataset.n; draw(); } };
    draw();
  };
  const big = (x) => (x == null ? "–" : x >= 1e6 ? (x / 1e6).toFixed(1) + "M" : x >= 1e3 ? Math.round(x / 1e3) + "K" : String(x));

  /* ---------------- Breakouts: early and ordinary, rated, with a results log ---------------- */
  const BT = { us: { A: 37, B: 45, C: 55, n: "9,803" }, hk: { A: 46, B: 54, C: 59, n: "7,247" } };   // 2022-2026 backtest: % that closed 3%+ back under the level within a month
  const gtag = (g) => `<span class="gr gr-${esc(g)}" title="Breakout grade ${esc(g)}">${esc(g)}</span>`;
  const tvLink = (t) => `<a class="tk" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSym(t))}" target="_blank" rel="noopener" title="Open the chart on TradingView">${esc(t)}</a>`;
  const low1 = (s) => (/^[A-Z][a-z]/.test(s || "") ? s.charAt(0).toLowerCase() + s.slice(1) : s || "");
  const p3 = (x) => nfmt(x, x != null && x < 1 ? 3 : 2);
  const brkToday = (D) => { const B = D.brk; return !B || B.stale ? "" : `<section class="card"><div class="hd"><div><h2>Breakouts</h2><p class="sub" style="margin:0">${B.novol ? "New breakouts not checked, volume data missing" : `${B.new.length} new`}, ${B.new.filter((r) => r.g === "A").length} grade A. ${B.near.length} close to an early trigger. Watch only.</p></div><button class="btn" data-go="breakouts">Open</button></div></section>`; };
  function brkCard(r, B) {
    const lv = [["Level broken", p3(r.lv)], ["Close", p3(r.px)], ["Stop", p3(r.stop)], ["Risk", rp(r.risk)]];
    return `<article class="item"><div class="ih">${gtag(r.g)}${tvLink(r.t)}<span class="mut nm">${esc(r.n)}</span></div>
      <div class="setup">${esc(r.k)}${B.early.includes(r.k) ? ' <span class="tag t-leader">Early</span>' : ""}</div><p class="line">${esc(r.tr)}, ${esc(low1(r.pat))}. ${r.vx}x volume${r.und > 0 ? `, still ${r.und.toFixed(1)}% under the 3-month high` : ""}.</p>
      <div class="lv">${lv.map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join("")}</div>
      <p class="also"><b>Price action ${r.pa}/5 · Technical ${r.te}/5</b>${r.rs != null ? ` · RS ${r.rs}` : ""}</p>${r.plus ? `<p class="also">For: ${esc(r.plus)}</p>` : ""}${r.minus ? `<p class="also">Against: ${esc(r.minus)}</p>` : ""}${r.also ? `<p class="also">Also broke: ${esc(r.also)}</p>` : ""}${r.note ? `<ul class="warn"><li>${esc(r.note)}</li></ul>` : ""}</article>`;
  }
  function vBreakouts(D) {
    const B = D.brk; if (!B) return `<section class="card"><h2>Breakouts</h2><p class="empty">The first list appears after the next scan.</p></section>`;
    const b = BT[D.key] || BT.us, first = B.new.slice(0, 6), rest = B.new.slice(6), A = B.new.filter((r) => r.g === "A").length;
    const opt = (l, xs) => `<option value="">${l}</option>` + xs.map((x) => `<option>${esc(x)}</option>`).join("");
    return `${B.stale ? `<section class="banner bad" role="alert"><b>Not updated in the last scan.</b> This page shows ${fdate(B.date)}.</section>` : ""}${B.novol ? `<section class="banner bad" role="alert"><b>New breakouts not checked.</b> ${esc(B.novol.charAt(0).toUpperCase() + B.novol.slice(1))}</section>` : ""}
    <section class="card hero"><div class="when">${esc(D.label)} · ${fdate(B.date)} close</div><h2 class="headline">${B.new.length ? `${B.new.length} new breakout${B.new.length === 1 ? "" : "s"}, ${A} grade A` : B.novol ? "New breakouts not checked" : "No new breakouts"}</h2>
      <p class="sub" style="margin:0">Watch only. The grade says how likely the breakout is to hold, not how far it will go. In the 2022–2026 test, grade A fell back under the level ${b.A}% of the time, B ${b.B}% and C ${b.C}%. Average gains were about the same for all three.</p>
      <div class="chips jump" style="margin:12px 0 0"><button class="btn" data-jump="brkNear">Close to a trigger (${B.near.length})</button><button class="btn" data-jump="brkLog">Results log (${B.log.length})</button></div></section>
    ${first.length ? `<section><h2 class="sec">New breakouts <span class="mut">Best grade first</span></h2><div class="items">${first.map((r) => brkCard(r, B)).join("")}</div></section>` : ""}
    ${rest.length ? `<section class="card"><h2>More new breakouts</h2><div class="tw"><table><thead><tr><th>Stock</th><th>Type and pattern</th><th class="n">Close</th><th class="n">Level</th><th class="n hide-sm">Stop</th><th class="n hide-sm">Volume</th><th class="hide-sm">Price action / technical</th></tr></thead><tbody>${rest.map((r) => `<tr><td><span class="nw">${gtag(r.g)} ${tvLink(r.t)}</span><div class="mut s12">${esc(r.n)}</div></td><td>${esc(r.k)}<div class="mut s12">${esc(r.tr)}, ${esc(low1(r.pat))}</div>${r.note ? `<div class="neg s12">${esc(r.note)}</div>` : ""}</td><td class="n">${p3(r.px)}</td><td class="n">${p3(r.lv)}</td><td class="n hide-sm">${p3(r.stop)}</td><td class="n hide-sm">${r.vx}x</td><td class="hide-sm">${r.pa}/5 · ${r.te}/5</td></tr>`).join("")}</tbody></table></div></section>` : ""}
    <section class="card" id="brkNear"><h2>Close to an early trigger</h2><p class="sub">Within ${B.near_pct}% under a low cheat, mid-cup cheat or downtrend line. It counts only on a close above the trigger with at least the volume shown. The trigger is for the next session; a downtrend line moves down a little each day.</p>
      ${B.near.length ? `<div class="tw"><table><thead><tr><th>Stock</th><th>Type and pattern</th><th class="n">Close</th><th class="n">Trigger</th><th class="n hide-sm">Volume needed</th><th class="n hide-sm">Stop</th><th class="n hide-sm">Risk</th><th class="n hide-sm">RS</th></tr></thead><tbody>${B.near.map((r) => `<tr><td>${tvLink(r.t)}<div class="mut s12">${esc(r.n)}</div></td><td>${esc(r.k)}<div class="mut s12">${esc(r.tr)}, ${esc(low1(r.pat))}</div><div class="s12 only-sm">${big(r.tv)} shares, stop ${p3(r.stop)}</div></td><td class="n">${p3(r.px)}</td><td class="n"><b>${p3(r.lv)}</b><div class="mut s12">${r.und.toFixed(1)}% away</div></td><td class="n hide-sm">${big(r.tv)}</td><td class="n hide-sm">${p3(r.stop)}</td><td class="n hide-sm">${rp(r.risk)}</td><td class="n hide-sm">${r.rs ?? "–"}</td></tr>`).join("")}</tbody></table></div>` : `<p class="empty">None today.</p>`}</section>
    <section class="card" id="brkLog"><div class="hd"><div><h2>Results log</h2><p class="sub">Change from the breakout close after 3, 10 and 21 trading days. Failed = closed 3% or more back under the level within a month.</p></div><button class="btn" id="csvBrk">Export CSV</button></div>
      ${B.all ? `<div class="tw"><table><thead><tr><th>Finished breakouts</th><th class="n">Count</th><th class="n">Held</th><th class="n hide-sm">3 days</th><th class="n hide-sm">10 days</th><th class="n">1 month</th><th class="n hide-sm">vs ${esc(D.bench)}</th></tr></thead><tbody>${[...B.by_grade.map((x) => [x, gtag(x.k)]), ...B.by_type.map((x) => [x, esc(x.k)]), [B.all, "<b>All</b>"]].map(([x, l]) => `<tr><td>${l}</td><td class="n">${x.n}</td><td class="n">${x.held}%</td><td class="n hide-sm ${cls(x.r3)}">${pct(x.r3)}</td><td class="n hide-sm ${cls(x.r10)}">${pct(x.r10)}</td><td class="n ${cls(x.r1m)}">${pct(x.r1m)}</td><td class="n hide-sm ${cls(x.x1m)}">${pct(x.x1m)}</td></tr>`).join("")}</tbody></table></div><p class="sub" style="margin:8px 0 14px">Averages before costs. Small counts swing a lot, so treat anything under about 50 as a rough guide.</p>` : ""}
      <div class="chips brkf"><select id="bfG" aria-label="Grade">${opt("All grades", ["A", "B", "C"])}</select><select id="bfK" aria-label="Type">${opt("All types", B.types)}</select><select id="bfS" aria-label="Result">${opt("All results", ["Held", "Holding", "Failed", "New", "Check price"])}</select></div>
      <div class="tw"><table><thead><tr><th>Breakout</th><th>Type and pattern</th><th class="n">3D</th><th class="n">10D</th><th class="n">1M</th><th class="n hide-sm">1M vs ${esc(D.bench)}</th><th class="n hide-sm">Best / worst</th><th class="hide-sm">Result</th></tr></thead><tbody id="brkRows"></tbody></table></div><div style="margin-top:10px"><button class="btn" id="brkMore">Show more</button></div></section>
    <section class="card"><h2>How to read this page</h2><ul class="blist">
      <li><b>Low cheat</b>: a tight 8-day pause in the lower half of a cup. <b>Mid-cup cheat</b>: the same pause, 50–80% of the way back up.</li>
      <li><b>Downtrend line</b>: across the falling highs of the last 3 months. <b>Major downtrend line</b>: up to 12 months.</li>
      <li><b>3-month and 52-week high</b>: ordinary breakouts, kept here for comparison.</li>
      <li>Every breakout needs a close above the level, ${B.vol}x normal volume and a price above the 50-day average${B.min_rs ? `, with RS ${B.min_rs}+` : ""}.</li>
      <li><b>Price action /5</b>: 2x volume, a strong day, a close near the high, clear of the level, not stretched. <b>Technical /5</b>: RS 80+, long-term uptrend, RS line near its high, quiet volume before, tight before the move.</li>
      <li><b>Grade A</b> = price action 4–5 and technical 2+. <b>B</b> = other price action 3+. <b>C</b> = the rest.</li>
      <li>Part of A's advantage is that its close is further above the level, so it has more room before it counts as failed. Tested on ${b.n} past breakouts using today's list of stocks.</li>
      <li><b>Check price</b> in the log: looks like a share split missing from the price data, so it is left out of the averages.</li>
      <li>* in the log = filled in from past prices when this page was first set up, not picked live.</li></ul></section>`;
  }
  after.breakouts = (D) => {
    const B = D.brk; if (!B) return;
    document.querySelectorAll("[data-jump]").forEach((b) => (b.onclick = () => $("#" + b.dataset.jump)?.scrollIntoView({ behavior: "smooth" })));
    let n = 25; const f = ["#bfG", "#bfK", "#bfS"].map((s) => $(s));
    const rows = () => B.log.filter((r) => (!f[0].value || r.g === f[0].value) && (!f[1].value || r.k === f[1].value) && (!f[2].value || r.st === f[2].value));
    const res = (r) => `<span class="${r.st === "Failed" ? "neg" : ["New", "Check price", "No price data"].includes(r.st) ? "mut" : "pos"}">${esc(r.st)}${r.st === "Failed" && r.fd ? ` day ${r.fd}` : ""}</span>`;
    const draw = () => { const x = rows();
      $("#brkRows").innerHTML = x.length ? x.slice(0, n).map((r) => `<tr><td><span class="nw">${gtag(r.g)} ${tvLink(r.t)}</span><div class="mut s12">${sdate(r.d)}${r.live ? "" : "*"}</div></td><td>${esc(r.k)}<div class="mut s12">${esc(r.pat)}</div><div class="s12 only-sm">${res(r)}</div></td>${r.r.map((v) => `<td class="n ${cls(v)}">${pct(v)}</td>`).join("")}<td class="n hide-sm ${cls(r.x[2])}">${pct(r.x[2])}</td><td class="n hide-sm">${r.best == null ? "–" : `${pct(r.best)} / ${pct(r.worst)}`}</td><td class="hide-sm">${res(r)}</td></tr>`).join("") : `<tr><td colspan="8" class="mut">No breakouts match.</td></tr>`;
      $("#brkMore").hidden = x.length <= n; };
    f.forEach((s) => (s.onchange = () => { n = 25; draw(); })); $("#brkMore").onclick = () => { n += 50; draw(); }; draw();
    $("#csvBrk").onclick = () => csv(`${D.key}_breakout_log_${B.date}.csv`, ["Date", "Ticker", "Company", "Sector", "RS Rank", "Grade", "Price action", "Technical", "Type", "Pattern", "Trend", "Close", "Stop", "3D %", "10D %", "1M %", "3D vs index", "10D vs index", "1M vs index", "Best %", "Worst %", "Result", "Failed day", "Live"],
      rows().map((r) => [r.d, r.t, r.n, r.sec, r.rs, r.g, r.pa, r.te, r.k, r.pat, r.tr, r.px, r.stop, ...r.r, ...r.x, r.best, r.worst, r.st, r.fd, r.live ? "Yes" : "No"]));
  };

  /* ---------------- Research > Lists (leader bases and Top Stocks) ---------------- */
  /* "Sales and earnings growing" tag (growth_tag.py, US). Information only. */
  const GROW = "Sales and earnings growing";
  function growTag(r) { return (r.gr || {}).up ? `<span class="tag t-grow">${GROW}</span>` : ""; }
  function growText(r) {
    const g = r.gr; if (!g) return "";
    const usd = (x) => (x < 0 ? "-" : "") + "$" + Math.abs(x).toFixed(2), q = new Date(g.end + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
    const p = g.by === "EPS" ? `EPS ${usd(g.v)} vs ${usd(g.v0)}` : g.v <= 0 ? "loss" : g.v0 <= 0 ? "profit, a loss a year ago" : `profit ${pct((g.v / g.v0 - 1) * 100, 0)}`;      // net income may be in another currency
    return `Sales ${pct(g.s, 0)} · ${p} (${q.replace(" ", "\u00a0")})`;
  }
  const growLine = (r) => (r.gr ? `${growTag(r)}<div class="mut s12">${esc(growText(r))}</div>` : "");
  function growBar(D) {
    const R = D.top.rows, have = R.filter((r) => r.gr).length, n = R.filter((r) => (r.gr || {}).up).length; if (!have) return "";
    return `<div class="chips" id="growChips" style="margin:4px 0 6px"><button class="chip" data-k="" aria-pressed="${!state.grow}">All ${R.length}</button><button class="chip" data-k="1" aria-pressed="${!!state.grow}">${GROW} ${n}</button></div>
      <p class="sub">${GROW} = in the newest reported quarter, sales and profit per share (EPS) were both higher than a year before, and the company made a profit. It can include one-off gains. Info only: it does not change the ranking and is not a buy signal. ${R.length - have ? `${R.length - have} stocks have no comparable recent numbers.` : ""}</p>`;
  }
  const topRows = (D) => { const big = D.top.rows.some((r) => r.move); return (state.grow ? D.top.rows.filter((r) => (r.gr || {}).up) : D.top.rows.slice(0, 20)).map((r) => `<tr><td><button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut" style="font-size:12px">${esc(r.n)}</div>${growLine(r)}</td><td class="hide-sm">${esc(r.ind)}</td><td class="n">${nfmt(r.px)}</td><td class="n">${r.rs ?? "–"}</td><td class="n ${big ? "hide-sm " : ""}${cls(r.fh)}">${pct(r.fh)}</td><td class="n hide-sm ${cls(r.r63)}">${r.r63 == null ? "–" : (r.r63 > 0 ? "+" : "") + r.r63.toFixed(0) + " pts"}</td>${big ? `<td class="n">${r.atr == null ? "–" : r.atr.toFixed(2) + "%"}</td><td>${moveTag(r.move) || '<span class="mut">–</span>'}</td>` : ""}${D.big ? `<td>${chartCell(r.trend, r.pat)}</td>` : ""}<td>${sigTag(r.t)}${r.jlaw ? '<span class="tag t-jlaw">J Law buy</span>' : ""}${r.bo ? '<span class="tag t-bo">Breakout</span>' : ""}${r.new ? '<span class="tag t-new">New</span>' : ""}${accTag(D, r.t)}</td></tr>`).join(""); };
  function vLists(D) {
    if (!D.top.rows.some((r) => r.gr)) state.grow = false;
    const p = D.pulse[D.pulse.length - 1] || {};
    const p5 = D.pulse[D.pulse.length - 6];
    const d50 = p5 && p.p50 != null ? p.p50 - p5.p50 : null;
    const latest = (k) => D.reports.find((r) => r.kind === k && r.ext !== "XLSX");
    const lr = ["daily", "weekly", "monthly"].map((k) => [k, latest(k)]);
    const plan = D.plans[0], big = D.top.rows.some((r) => r.move);
    return `<div class="chips jump">${D.leaders?.date ? '<button class="btn" data-jump="leadBases">Leader bases</button>' : ""}${D.big ? '<button class="btn" data-jump="bigNames">Large caps by sector</button>' : ""}<button class="btn" data-jump="topStocks">Top Stocks${big ? " and ATR" : ""}</button></div>
    ${leaderCard(D, p)}${bigCard(D)}
    <section class="card" id="topStocks">
      <div class="hd"><div><h2>Top Stocks, ${fdate(D.top.date)}</h2><p class="sub">${D.top.rows.length} on the list, strongest first. Click a ticker for its history.${D.top.rows.some((r) => r.move) ? " High potential = RS 95+ with daily range (ATR) 4%+. High volatility = ATR 4%+ with lower RS. Steady leader = RS 95+ with ATR under 4%. These describe the size of moves, up and down. They are not buy signals." : ""}</p></div><div class="chips">${D.has_charts ? `<button class="btn" data-go="charts">See charts</button>` : ""}<button class="btn" id="csvTop">Export CSV</button></div></div>
      ${growBar(D)}<div class="tw"><table><thead><tr><th>Stock</th><th class="hide-sm">Industry</th><th class="n">Price</th><th class="n">RS</th><th class="n${big ? " hide-sm" : ""}">From high</th><th class="n hide-sm">vs ${esc(D.bench)} 3M</th>${big ? '<th class="n">ATR</th><th>Big-move label</th>' : ""}${D.big ? "<th>Chart</th>" : ""}<th>Signal</th></tr></thead><tbody id="topRows">
      ${topRows(D)}
      </tbody></table></div>
      ${D.top.rows.length > 20 ? `<p class="sub" id="topMore" style="margin:10px 0 0"${state.grow ? " hidden" : ""}>Showing 20 of ${D.top.rows.length}. Export CSV has the full list.</p>` : ""}
    </section>
    <section class="kpis" aria-label="Market snapshot">
      <div class="card kpi"><div class="lab">Risk level</div><div class="val">${stance(p.stance)}</div><div class="note">${esc(STANCE_TIP[p.stance] || "")}${p.score != null ? ` · score ${p.score} of 7` : ""}</div></div>
      <div class="card kpi"><div class="lab">Stocks above 50-day</div><div class="val">${p.p50 == null ? "–" : Math.round(p.p50) + "%"}</div><div class="note">${d50 == null ? "&nbsp;" : `<span class="${cls(d50)}">${d50 > 0 ? "+" : ""}${d50.toFixed(0)} pts</span> in 5 days`} · above 50% is healthy</div></div>
      <div class="card kpi"><div class="lab">Breakouts holding</div><div class="val">${p.hold == null ? "–" : Math.round(p.hold) + "%"}</div><div class="note">${p.bo ?? "–"} breakouts today · ${p.fail ?? "–"} failed</div></div>
      <div class="card kpi"><div class="lab">${esc(D.bench)} from high</div><div class="val ${cls(p.fh)}">${pct(p.fh)}</div><div class="note">${esc(p.cond || "")} · day ${pct(p.chg, 2)}</div></div>
    </section>
    <div class="grid2">
      <section class="card">
        <h2>Why the level is ${esc(p.stance || "–")}</h2>
        <p class="sub">The 7 Market Pulse checks on ${fdate(p.d)}</p>
        ${p.why && p.why.length ? whyList(p.why) : `<p class="empty">No reasons recorded.</p>`}
      </section>
      <section class="card">
        <h2>Latest reports</h2>
        <p class="sub">Open in a new tab. All past reports are in Archive.</p>
        <ul class="rlist">${lr.map(([k, r]) => `<li><div><span class="kind k-${k}">${k}</span><span class="t">${r ? esc(r.title) : "Not yet"}</span><div class="m">${r ? fdate(r.date) + " · " + r.ext : "Appears after the first run"}</div></div>${r ? `<a class="btn" href="${esc(r.file)}" target="_blank" rel="noopener">Open</a>` : ""}</li>`).join("")}</ul>
      </section>
    </div>
    <section class="card">
      <div class="hd"><div><h2>${plan && plan.date < p.d ? "Latest saved trade plans" : "Trade plans for the next session"}</h2><p class="sub">${plan ? `Posted to Discord for ${fdate(plan.date)}${plan.date < p.d ? " (no plans saved since; levels and warnings are from that night)" : ""}` : "No Discord plans saved yet"}</p></div>${plan ? `<button class="btn" data-go="plans">All nights</button>` : ""}</div>
      ${plan && plan.plans.length ? `<div class="plans">${plan.plans.slice(0, 6).map(planCard).join("")}</div>` : `<p class="empty">No stock passed the rules on the last scan.</p>`}
    </section>`;
  }
  after.lists = (D) => {
    document.querySelectorAll("[data-jump]").forEach((b) => (b.onclick = () => $("#" + b.dataset.jump)?.scrollIntoView({ behavior: "smooth" })));
    const bs = $("#bigSec"), br = $("#bigRows");
    if (bs) { const draw = () => { br.innerHTML = bigRows(D, bs.value); }; bs.onchange = draw; draw(); }
    const lb = $("#csvLead"), L = D.leaders;
    lb && (lb.onclick = () => csv(`${D.key}_leader_bases_${L.date}.csv`, ["Ticker", "Company", "Sector", "Price", "Pivot", "% Under Pivot", "RS Rank", "vs Sector 3M (pts)", "Base Days", "Base Depth %", "Volume 10D/50D", "Trigger Volume", "Stop", "Tightening"],
      L.rows.map((r) => [r.t, r.n, r.ind, r.px, r.piv, r.under, r.rs, r.vs, r.days, r.depth, r.dry, r.vol, r.stop, r.tight ? "Yes" : ""])));
    document.querySelectorAll("#growChips .chip").forEach((c) => (c.onclick = () => {
      state.grow = !!c.dataset.k; $("#topRows").innerHTML = topRows(D); const m = $("#topMore"); if (m) m.hidden = state.grow;
      document.querySelectorAll("#growChips .chip").forEach((x) => x.setAttribute("aria-pressed", String(!!x.dataset.k === state.grow)));
    }));
    const b = $("#csvTop");
    b && (b.onclick = () => csv(`${D.key}_top_stocks_${D.top.date}.csv`, ["Ticker", "Company", "Industry", "Price", "RS Rank", "% From 52W High", "RS 63D vs bench (pts)", "J Law buy", "Breakout buy", "New today", "ATR %", "Big-move label", "Trend", "Pattern", "Sales and earnings growing", "Sales vs year ago %", "EPS or net income", "Value", "Year ago", "Quarter end"],
      D.top.rows.map((r) => [r.t, r.n, r.ind, r.px, r.rs, r.fh, r.r63, r.jlaw, r.bo, r.new, r.atr, r.move, r.trend, r.pat, r.gr ? (r.gr.up ? "Yes" : "No") : "", ...(r.gr ? [r.gr.s, r.gr.by, r.gr.v, r.gr.v0, r.gr.end] : ["", "", "", "", ""])])));
  };

  function leaderCard(D, p) {
    const L = D.leaders || { rows: [], out: [] };
    if (!L.date) return "";
    const st = p.stance === "Risk-Off" ? "Market is Risk-Off: no new buys, watch only." : p.stance === "Neutral" ? "Market is Neutral: half size, 1-2 new trades at most." : "";
    return `<section class="card" id="leadBases">
      <div class="hd"><div><h2>Leader bases near a breakout</h2><p class="sub">${fdate(L.date)} · RS 95+, 3-month return 30+ pts better than its sector, above a rising 50-day, 0–5% under the pivot (highest high of the last 60 days)</p></div>${L.rows.length ? `<button class="btn" id="csvLead">Export CSV</button>` : ""}</div>
      ${L.rows.length ? `<div class="tw"><table><thead><tr><th>Stock</th><th class="n hide-sm">Price</th><th class="n">Pivot</th><th class="n">RS</th><th class="n hide-sm">vs sector</th><th class="n hide-sm">Base</th><th class="n">Trigger vol.</th><th class="n">Stop</th><th class="hide-sm">Volume</th></tr></thead><tbody>
      ${L.rows.map((r) => `<tr><td><button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut" style="font-size:12px">${esc(r.n)}</div></td><td class="n hide-sm">${nfmt(r.px)}</td><td class="n"><b>${nfmt(r.piv)}</b><div class="mut" style="font-size:12px">${r.under == null ? "" : r.under.toFixed(1) + "% under"}</div></td><td class="n">${r.rs ?? "–"}</td><td class="n hide-sm pos">${r.vs == null ? "–" : "+" + r.vs + " pts"}</td><td class="n hide-sm">${r.days ?? "–"} days<div class="mut" style="font-size:12px">${r.depth == null ? "" : r.depth.toFixed(0) + "% deep"}</div></td><td class="n">${r.vol == null ? "–" : r.vol >= 1e6 ? (r.vol / 1e6).toFixed(2) + "M" : Math.round(r.vol / 1e3) + "K"}</td><td class="n">${nfmt(r.stop)}</td><td class="hide-sm">${r.quiet ? '<span class="tag t-leader">Quiet</span>' : `<span class="mut" style="font-size:12px">${r.dry == null ? "" : r.dry.toFixed(2) + "x"}</span>`}${r.tight ? ' <span class="tag t-leader">Tight</span>' : ""}${accTag(D, r.t)}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="empty">No stock passed the rules on the last scan.</p>`}
      <p class="sub" style="margin:10px 0 0">Buy only on a close above the pivot on the trigger volume (1.5x average). Stop about 7% under the pivot. Quiet = volume in the last 10 days at or under 0.85x the 50-day. Tight = pullbacks shrinking and daily swings calmer; info only, the backtest edge did not hold in older data.${st ? " " + esc(st) : ""}</p>
      ${L.out.length ? `<p class="sub" style="margin:6px 0 0"><b>Left out (likely buyout):</b> ${L.out.map((r) => `${esc(r.t)} (${esc(r.why)})`).join("; ")}</p>` : ""}
    </section>`;
  }

  function whyList(w) {
    const good = w.filter((x) => x.startsWith("+")).map((x) => x.replace(/^\+\s*/, ""));
    const bad = w.filter((x) => !x.startsWith("+")).map((x) => x.replace(/^-\s*/, ""));
    const blk = (t, c, a) => (a.length ? `<div style="margin-top:8px"><b class="${c}" style="font-size:13px">${t} (${a.length})</b><ul class="why">${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "");
    return blk("Helping", "pos", good) + blk("Hurting", "neg", bad);
  }
  function planCard(p) {
    const lv = [["Entry", nfmt(p.entry)], ["Stop", nfmt(p.stop)], ["Risk", p.risk == null ? "–" : p.risk.toFixed(1) + "%"]];
    (p.tg || []).forEach((t, i) => lv.push([`Target ${i + 1}`, nfmt(t)]));
    return `<article class="plan"><h3><button class="tk" data-t="${esc(p.t)}">${esc(p.t)}</button><span class="mut" style="font-weight:400;font-size:13px">${esc(p.n)}</span></h3>
      <span class="tag t-plan">${esc(p.kind)}</span>${p.zone && p.zone.length === 2 ? `<span class="mut" style="font-size:12px">buy zone ${nfmt(p.zone[0])}–${nfmt(p.zone[1])}</span>` : ""}
      <div class="lv">${lv.map(([a, b]) => `<div>${a}<b>${b}</b></div>`).join("")}</div>
      ${p.why && p.why.length ? `<ul class="why" style="color:var(--tx2)">${p.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
      ${p.warn && p.warn.length ? `<ul>${p.warn.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</article>`;
  }

  /* ---------------- Charts ---------------- */
  const LV = { res: ["#B3412E", 2], bo: ["#1B707B", 0], sup: ["#1B707B", 2], entry: ["#23231F", 0], stop: ["#B3412E", 0], tg: ["#2E7D4F", 2] };
  const RANGES = [[63, "3M"], [126, "6M"], [252, "1Y"]];
  function peerLine(t, D) {
    const p = D.peers, row = p && p.rows[t];
    if (!row) return '<div class="facts">15-day sector rank unavailable</div>';
    const [sector, rank, count, gain, others] = row;
    const daily = x => (x > 0 ? "+" : "") + x.toFixed(2) + "%";
    return `<details class="sub" style="margin:6px 0 10px">
      <summary style="cursor:pointer"><b>${esc(sector)} #${rank} of ${count}</b> · 15-day avg ${daily(gain)}/day</summary>
      Other peers: ${daily(others)}/day · Through ${esc(p.date)}<br>
      Ranked by mean daily return, including down days, over 15 trading sessions.
      Includes scanned stocks in this market and sector with all 16 closes. Ties share a rank.</details>`;
  }
  function chartCard(r, i, C, D) {
    const lv = (C.levels || {})[r.t] || [];
    return `<article class="card ccard"><div class="hd"><div>
        <h3>${i != null ? `<span class="rk">#${i + 1}</span>` : ""}<button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><span class="mut" style="font-weight:400;font-size:13px">${esc(r.n || "")}</span></h3>
        <div class="facts">${r.px != null ? `<span>Price <b>${nfmt(r.px)}</b></span>` : ""}${r.rs != null ? `<span>RS <b>${r.rs}</b></span>` : ""}${r.fh != null ? `<span>From high <b class="${cls(r.fh)}">${pct(r.fh)}</b></span>` : ""}${r.ind ? `<span>${esc(r.ind)}</span>` : ""}</div>
        <div style="margin-top:6px">${r.jlaw ? '<span class="tag t-jlaw">J Law buy</span>' : ""}${r.bo ? '<span class="tag t-bo">Breakout</span>' : ""}${r.new ? '<span class="tag t-new">New</span>' : ""}${growTag(r)}${accTag(D, r.t)}</div>${r.gr ? `<div class="mut s12">${esc(growText(r))}</div>` : ""}
      </div><a class="btn" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSym(r.t))}" target="_blank" rel="noopener">TradingView</a></div>
      ${peerLine(r.t, D)}
      <div class="ch" data-c="${esc(r.t)}" role="img" aria-label="Daily price chart for ${esc(r.t)}"><div class="ph">Loading chart…</div></div>
      <div class="lvl"><span><i class="solid" style="border-color:#E0A526"></i>21-day EMA</span><span><i class="solid" style="border-color:#3F6FB5"></i>50-day</span><span><i class="solid" style="border-color:#8A57B0"></i>200-day</span>${lv.map((l) => `<span><i class="${LV[l[2]] && LV[l[2]][1] === 0 ? "solid" : ""}" style="border-color:${(LV[l[2]] || ["#626259"])[0]}"></i>${esc(l[0])} ${nfmt(l[1])}</span>`).join("")}${((C.reads || {})[r.t] || {}).marks && C.reads[r.t].marks.length ? `<span class="wrap"><b style="color:#1B707B">B</b> = breakout day (close above the 3-month high on 1.5x volume)</span>` : ""}${((C.reads || {})[r.t] || {}).tl ? `<span class="wrap"><i style="border-color:#C0612B"></i>Downtrend line${((C.reads || {})[r.t].tmarks || []).length ? `, <b style="color:#C0612B">T</b> = line break on 1.5x volume` : ""}</span>` : ""}</div>
      ${readBlock((C.reads || {})[r.t])}
      ${accNote(D, r.t)}
    </article>`;
  }
  function accTag(D, t) {
    const A = ((D.accum || {}).rows || {})[t]; if (!A || !A.g) return "";
    const k = "AB".includes(A.g) ? "pos" : A.g === "C" ? "mid" : "neg";
    return `<span class="tag acc-${k}" title="Accumulation grade ${esc(A.g)} (${A.s}/10): ${A.up} big-volume up days vs ${A.dist} distribution days in 25 sessions">Accum ${esc(A.g)}</span>${A.ib ? '<span class="tag acc-ib">Inst. buying</span>' : ""}${A.nh ? `<span class="tag acc-nh">New 5% holder${A.nh > 1 ? " x" + A.nh : ""}</span>` : ""}`;
  }
  function accNote(D, t) {
    const A = ((D.accum || {}).rows || {})[t]; if (!A || !A.g) return "";
    const bits = [`${A.up} big-volume up days vs ${A.dist} distribution days (25 sessions)`, `${A.pp} pocket pivots in 10 days`, A.obv ? "OBV at a 3-month high" : "OBV not at a 3-month high", A.ud != null ? `up/down volume ${A.ud.toFixed(2)}x (50 days)` : ""].filter(Boolean);
    return `<p class="sub acc-note"><b>Accumulation ${esc(A.g)} (${A.s}/10)${A.ib ? ", institutional buying" : ""}:</b> ${esc(bits.join(", "))}.${A.nh ? ` ${A.nh} new 5%+ holder filing${A.nh > 1 ? "s" : ""} (SEC 13G/13D) in 90 days, latest ${esc(A.d)}${A.link ? ` · <a href="${esc(A.link)}" target="_blank" rel="noopener">SEC filing</a>` : ""}.` : ""} Info only, not a buy rule.</p>`;
  }
  function sigTag(t) {
    const R = ((state.charts[state.mkt] || {}).reads || {})[t]; if (!R || !R.sig) return "";
    const k = R.sig[0]; if (k === "none") return "";
    return `<span class="tag sigt-${k}">${esc(R.sig[1].split(":")[0])}</span>`;
  }
  function readBlock(R) {
    if (!R) return "";
    const [k, label, why] = R.sig || [];
    return `<div class="read">${k ? `<div class="sig sig-${k}"><b>${esc(label)}</b><span>${esc(why)}</span></div>` : ""}
      <ul class="why">${R.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>`;
  }
  const tvSym = (t) => (/\.HK$/.test(t) ? "HKEX:" + String(parseInt(t, 10)) : t.replace("-", "."));
  function vCharts(D) {
    const C = state.charts[state.mkt] || { bars: {} };
    const rows = D.top.rows.slice(0, 20).filter((r) => (C.bars || {})[r.t]);
    if (D.has_charts && !state.charts[state.mkt]) return `<section class="card"><h2>Charts</h2><p class="empty">The charts did not load. Check the connection, then tap Charts again.</p></section>`;
    if (!D.has_charts || !rows.length) return `<section class="card"><h2>Charts</h2><p class="empty">Charts appear here after the next scan.</p></section>`;
    const R = C.reads || {};
    const cnt = (k) => rows.filter((r) => R[r.t] && (R[r.t].sig || [])[0] === k).length;
    const SF = [["all", "All"], ["buy", "Review"], ["watch", "Watch"], ["wait", "Wait"], ["avoid", "Avoid"], ["none", "No setup"]];
    const shown = state.sf && state.sf !== "all" ? rows.filter((r) => R[r.t] && (R[r.t].sig || [])[0] === state.sf) : rows;
    const ord = { buy: 0, watch: 1, wait: 2, none: 3, avoid: 4 };
    return `<section class="card"><div class="hd"><div><h2>Top ${rows.length} charts, ${fdate(C.date || D.top.date)}</h2><p class="sub">Daily candles with volume, the 21-day EMA, 50-day and 200-day averages, and the scanner's levels. Click a ticker for its history.</p></div>
      <div class="chips" role="group" aria-label="Chart range" id="rg">${RANGES.map(([n, l]) => `<button class="chip" data-n="${n}" aria-pressed="${state.range === n}">${l}</button>`).join("")}</div></div>
      <div class="chips" role="group" aria-label="Signal filter" id="sf" style="margin-top:12px">${SF.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${(state.sf || "all") === k}">${l} (${k === "all" ? rows.length : cnt(k)})</button>`).join("")}</div>
      <p class="sub" style="margin:10px 0 0">Review = a close above major resistance on at least 1.5x average volume (still within 5% of the level), a J Law buy point in its zone, or an early close above a downtrend line on 1.5x volume (orange dashed line, T marker). Watch = within 5% under resistance or the downtrend line. The notes are rule-based reads of the chart, not advice.</p></section>
      ${shown.length ? `<div class="cgrid">${shown.map((r) => chartCard(r, rows.indexOf(r), C, D)).join("")}</div>` : `<section class="card empty">No charts with this signal today.</section>`}`;
  }
  function drawChart(el, t, C = state.charts[state.mkt]) {
    const bars = C && C.bars[t];
    if (!bars || !window.LightweightCharts) { el.innerHTML = `<div class="ph">Chart unavailable</div>`; return; }
    el.innerHTML = "";
    const ch = LightweightCharts.createChart(el, { autoSize: true, layout: { background: { color: "#FFFFFF" }, textColor: "#626259", fontFamily: "pplxSans, system-ui, sans-serif", fontSize: 11 },
      grid: { vertLines: { visible: false }, horzLines: { color: "#F0EFEA" } }, rightPriceScale: { borderColor: "#DEDDD6", scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: "#DEDDD6" }, crosshair: { mode: 0 }, handleScroll: { vertTouchDrag: false } });
    state.lw.push(ch);
    const cs = ch.addCandlestickSeries({ upColor: "#2E7D4F", downColor: "#B3412E", borderVisible: false, wickUpColor: "#2E7D4F", wickDownColor: "#B3412E", priceLineVisible: false });
    cs.setData(bars.map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] })));
    const vs = ch.addHistogramSeries({ priceScaleId: "vol", priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false });
    ch.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vs.setData(bars.map((b) => ({ time: b[0], value: b[5], color: b[4] >= b[1] ? "rgba(46,125,79,.35)" : "rgba(179,65,46,.35)" })));
    [[6, "#E0A526"], [7, "#3F6FB5"], [8, "#8A57B0"]].forEach(([k, c]) => {
      const ls = ch.addLineSeries({ color: c, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      ls.setData(bars.filter((b) => b[k] != null).map((b) => ({ time: b[0], value: b[k] })));
    });
    const R = (C.reads || {})[t];
    const mk = [];
    if (R && R.marks) R.marks.forEach((d) => mk.push({ time: d, position: "belowBar", color: "#1B707B", shape: "arrowUp", text: "B" }));
    if (R && R.tmarks) R.tmarks.forEach((d) => mk.push({ time: d, position: "belowBar", color: "#C0612B", shape: "arrowUp", text: "T" }));
    mk.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
    if (mk.length) cs.setMarkers(mk);
    if (R && R.tl) {
      const tls = ch.addLineSeries({ color: "#C0612B", lineWidth: 1.5, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      tls.setData(R.tl.map((p) => ({ time: p[0], value: p[1] })));
    }
    ((C.levels || {})[t] || []).forEach((l) => { const [c, st] = LV[l[2]] || ["#626259", 2]; cs.createPriceLine({ price: l[1], color: c, lineWidth: 1, lineStyle: st, axisLabelVisible: true, title: l[0] }); });
    const n = bars.length; ch.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - state.range), to: n + 2 });
  }
  function lazyCharts() {
    const els = document.querySelectorAll(".ch[data-c]");
    if (!("IntersectionObserver" in window)) { els.forEach((el) => drawChart(el, el.dataset.c)); return; }
    state.obs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { state.obs.unobserve(e.target); drawChart(e.target, e.target.dataset.c); } }), { rootMargin: "300px" });
    els.forEach((el) => state.obs.observe(el));
  }
  after.charts = () => {
    const sf = $("#sf"); if (sf) sf.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.sf = b.dataset.k; render(); };
    const rg = $("#rg"); if (rg) rg.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.range = +b.dataset.n; render(); };
    lazyCharts();
  };

  /* ---------------- Reports ---------------- */
  function vReports(D) {
    const kinds = [["all", "All"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["backtest", "Backtest"]];
    const count = (k) => (k === "all" ? D.reports.length : D.reports.filter((r) => r.kind === k).length);
    const list = D.reports.filter((r) => state.rk === "all" || r.kind === state.rk);
    const groups = {};
    list.forEach((r) => { const m = r.date.slice(0, 7); (groups[m] = groups[m] || []).push(r); });
    const ms = Object.keys(groups).sort().reverse();
    return `<section class="card">
      <div class="hd"><div><h2>${esc(D.label)} reports</h2><p class="sub">Every daily email, weekly, monthly and backtest report, newest first.</p></div></div>
      <div class="chips" role="group" aria-label="Report type" id="rk">${kinds.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${state.rk === k}">${l} (${count(k)})</button>`).join("")}</div>
      <div style="margin-top:14px">${ms.length ? ms.map((m) => `<div class="month">${fdate(m)}</div><ul class="rlist">${groups[m].map((r) => `<li><div><span class="kind k-${r.kind}">${r.kind}</span><span class="t">${esc(r.title)}</span><div class="m">${fdate(r.date)} · ${r.ext} · ${r.kb >= 1024 ? (r.kb / 1024).toFixed(1) + " MB" : r.kb + " KB"}</div></div><a class="btn" href="${esc(r.file)}" target="_blank" rel="noopener">${r.ext === "XLSX" ? "Download" : "Open"}</a></li>`).join("")}</ul>`).join("") : `<p class="empty">No ${state.rk === "all" ? "" : state.rk + " "}reports yet. They appear here after the next run.</p>`}</div>
    </section>`;
  }
  after.reports = () => { $("#rk").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.rk = b.dataset.k; render(); }; };

  /* ---------------- Market pulse ---------------- */
  function idxLeaders(r) {
    const L = r.leaders; if (!L) return "";
    const P = (x) => (x == null ? null : x * 100);
    const td = (x) => `<td class="n ${cls(P(x))}">${pct(P(x))}</td>`;
    const ttl = L.pending ? `Leaders breaking out ahead of the ${esc(r.name)}` : `Leaders that broke out before or with the ${esc(r.name)}`;
    const sub = L.pending ? "Index has not broken out yet. RS 85+ Top Stocks names that broke out in the last 20 sessions." : `Index signal ${sdate(L.date)}: ${esc(L.event)}. RS 85+ names that broke out up to 20 sessions before to 5 after.`;
    const row = (x) => `<tr><td><b>${esc(x.t)}</b></td><td class="hide-sm">${esc(x.n)}</td><td class="hide-sm">${esc(x.sec)}</td><td class="n">${x.rs ?? "–"}</td><td>${esc(x.typ)}</td><td>${sdate(x.d)}</td><td>${esc(x.when === "ahead" ? (x.k === 0 ? "today" : -x.k + " days ago") : x.k === 0 ? "same day" : x.k < 0 ? -x.k + " days before" : x.k + " days after")}</td><td class="n hide-sm">${x.vr == null ? "–" : x.vr.toFixed(1) + "x"}</td>${td(x.vs)}<td class="n hide-sm ${cls(P(x.off))}">${pct(P(x.off))}</td></tr>`;
    const head = `<thead><tr><th>Stock</th><th class="hide-sm">Company</th><th class="hide-sm">Sector</th><th class="n">RS</th><th>Breakout</th><th>Date</th><th>${L.pending ? "Days ago" : "Timing"}</th><th class="n hide-sm">Volume</th><th class="n">Now vs level</th><th class="n hide-sm">From 52W high</th></tr></thead>`;
    const lt0 = L.rows.length ? `<div class="tw"><table class="itab">${head}<tbody>${L.rows.slice(0, 15).map(row).join("")}</tbody></table></div>`
      + (L.rows.length > 15 ? `<details class="imore"><summary>Show ${L.rows.length - 15} more</summary><div class="tw"><table class="itab">${head}<tbody>${L.rows.slice(15).map(row).join("")}</tbody></table></div></details>` : "")
      : `<p class="empty">No RS 85+ leader broke out in this window.</p>`;
    const lt = lt0;
    const mt = (L.mag7 || []).length ? `<h3 class="ih3">Magnificent 7 (reference)</h3><div class="tw"><table class="itab"><thead><tr><th>Stock</th><th class="hide-sm">Company</th><th>Latest breakout (40 sessions)</th><th>Date</th><th class="hide-sm">Timing</th><th class="n">Price</th><th class="n">From 52W high</th><th class="n hide-sm">vs 50-day</th><th class="n">1M vs index</th></tr></thead><tbody>
      ${L.mag7.map((x) => `<tr><td><b>${esc(x.t)}</b></td><td class="hide-sm">${esc(x.n)}</td><td>${esc(x.typ)}</td><td>${x.d ? sdate(x.d) : "–"}</td><td class="hide-sm">${esc(x.when || "–")}</td><td class="n">${nfmt(x.px)}</td><td class="n ${cls(P(x.off))}">${pct(P(x.off))}</td><td class="n hide-sm ${cls(P(x.v50))}">${pct(P(x.v50))}</td>${td(x.rel)}</tr>`).join("")}
      </tbody></table></div>` : "";
    return `<h3 class="ih3">${ttl}</h3><p class="sub">${sub}</p>${lt}${mt}<p class="sub" style="margin-top:8px">Watchlist only: in the 2009-2026 backtest, leaders that broke out before the index did about the same as other RS 85+ leaders over 3 months. Not investment advice.</p>`;
  }
  function indexCards(D) {
    const I = D.index || { rows: [] };
    if (!I.rows.length) return "";
    return I.rows.map((r) => `<section class="card icard">
      <div class="hd"><div><h2>Index outlook: ${esc(r.name)}</h2><p class="sub">${fdate(r.date)} · ${esc(r.regime)} · ${r.dd} distribution day${r.dd === 1 ? "" : "s"} in 25 sessions · rules lean to path <b>${esc(r.lean)}</b></p></div></div>
      <a href="${esc(r.img)}" target="_blank" rel="noopener"><img class="ichart" src="${esc(r.img)}" alt="${esc(r.name)} chart with key levels, distribution days, follow-through days and paths A and B" loading="lazy"></a>
      <ul class="why ibul">${r.bullets.map((b) => /^\s{2,}[AB]:/.test(b) ? `<li class="path"><b>${esc(b.trim().slice(0, 2))}</b>${esc(b.trim().slice(2))}</li>` : `<li>${esc(b)}</li>`).join("")}</ul>${idxLeaders(r)}
    </section>`).join("") + `<p class="sub" style="margin:-4px 2px 14px">Rule-based read, no AI. D = distribution day (index down 0.2%+ on higher volume; drops off once the index is 5% higher). FTD = follow-through day (day 4+ of a rally attempt after a 7%+ drop, up 1.2%+ on higher volume). Paths A and B are scenarios, not forecasts. Click a chart to open it full size.</p>`;
  }
  function vPulse(D) {
    const rows = D.pulse.slice().reverse();
    const n = { "Risk-On": 0, Neutral: 0, "Risk-Off": 0 };
    D.pulse.slice(-20).forEach((p) => { if (n[p.stance] != null) n[p.stance]++; });
    return `${indexCards(D)}<section class="card">
      <div class="hd"><div><h2>Breadth and risk level</h2><p class="sub">Share of scanned stocks above their 50-day and 200-day averages, with ${esc(D.bench)}. Background colour = risk level that day (5-day average of the 7 checks: Risk-On from +4, Risk-Off from -2).</p></div></div>
      <div class="chartbox"><canvas id="pc" aria-label="Breadth chart"></canvas></div>
      <div class="legend"><span><i style="background:#1B707B"></i>% above 50-day</span><span><i style="background:#C2410C"></i>% above 200-day</span><span><i style="background:#9B9A92"></i>${esc(D.bench)} (right scale)</span><span><i style="background:#E8F3EC"></i>Risk-On</span><span><i style="background:#F6EFDF"></i>Neutral</span><span><i style="background:#F8EAE6"></i>Risk-Off</span></div>
      <p class="sub" style="margin:10px 0 0">Last 20 days: ${Object.entries(n).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(", ") || "no data"}.</p>
    </section>
    <section class="card">
      <div class="hd"><div><h2>Day by day</h2><p class="sub">${rows.length} days. Breakouts = new 52-week highs on 1.5x volume. Hold rate = share of the last 20 days' breakouts still above the breakout level.</p></div><button class="btn" id="csvP">Export CSV</button></div>
      <div class="tw"><table><thead><tr><th>Date</th><th class="n">${esc(D.bench)}</th><th class="n">Day</th><th class="n">Above 50d</th><th class="n hide-sm">Above 200d</th><th class="n hide-sm">Highs / lows</th><th class="n">Breakouts</th><th class="n hide-sm">Failed</th><th class="n">Hold</th><th class="n hide-sm">Dist days</th><th>Risk level</th></tr></thead><tbody>
      ${rows.map((p) => `<tr><td>${sdate(p.d)}</td><td class="n">${nfmt(p.close)}</td><td class="n ${cls(p.chg)}">${pct(p.chg, 2)}</td><td class="n">${p.p50 == null ? "–" : Math.round(p.p50) + "%"}</td><td class="n hide-sm">${p.p200 == null ? "–" : Math.round(p.p200) + "%"}</td><td class="n hide-sm">${p.nh ?? "–"} / ${p.nl ?? "–"}</td><td class="n">${p.bo ?? "–"}</td><td class="n hide-sm">${p.fail ?? "–"}</td><td class="n">${p.hold == null ? "–" : Math.round(p.hold) + "%"}</td><td class="n hide-sm">${p.dist ?? "–"}</td><td>${stance(p.stance)}</td></tr>`).join("")}
      </tbody></table></div>
    </section>`;
  }
  after.pulse = (D) => {
    $("#csvP").onclick = () => csv(`${D.key}_market_pulse.csv`, ["Date", "Index Close", "Index Chg %", "Index From High %", "Pct Above 50DMA", "Pct Above 200DMA", "New Highs", "New Lows", "Breakouts", "Failed", "Hold Rate %", "Dist Days", "J Law", "Condition", "Risk level", "Score", "Score 5D"],
      D.pulse.map((p) => [p.d, p.close, p.chg, p.fh, p.p50, p.p200, p.nh, p.nl, p.bo, p.fail, p.hold, p.dist, p.jlaw, p.cond, p.stance, p.score, p.avg]));
    const cv = $("#pc");
    if (!window.Chart || !cv || !D.pulse.length) { if (cv) cv.parentNode.innerHTML = `<p class="empty">Chart unavailable.</p>`; return; }
    const SC = { "Risk-On": "#E8F3EC", Neutral: "#F6EFDF", "Risk-Off": "#F8EAE6" };
    const bands = { id: "bands", beforeDatasetsDraw(c) {
      const { ctx, chartArea: a, scales: { x } } = c; const n = D.pulse.length; if (!n) return;
      const w = n > 1 ? x.getPixelForValue(1) - x.getPixelForValue(0) : a.right - a.left;
      ctx.save(); D.pulse.forEach((p, i) => { ctx.fillStyle = SC[p.stance] || "transparent"; const cx = x.getPixelForValue(i); ctx.fillRect(Math.max(a.left, cx - w / 2), a.top, Math.min(w, a.right - cx + w / 2), a.bottom - a.top); }); ctx.restore();
    } };
    state.chart = new Chart(cv, {
      type: "line",
      data: { labels: D.pulse.map((p) => sdate(p.d)), datasets: [
        { label: "% above 50-day", data: D.pulse.map((p) => p.p50), borderColor: "#1B707B", backgroundColor: "#1B707B", borderWidth: 2, pointRadius: 0, tension: 0.2, yAxisID: "y" },
        { label: "% above 200-day", data: D.pulse.map((p) => p.p200), borderColor: "#C2410C", backgroundColor: "#C2410C", borderWidth: 2, pointRadius: 0, tension: 0.2, yAxisID: "y" },
        { label: D.bench, data: D.pulse.map((p) => p.close), borderColor: "#9B9A92", backgroundColor: "#9B9A92", borderWidth: 1.5, borderDash: [4, 3], pointRadius: 0, tension: 0.2, yAxisID: "y2" },
      ] },
      options: { responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false }, tooltip: { callbacks: { afterTitle: (it) => "Risk level: " + (D.pulse[it[0].dataIndex].stance || "–"), label: (c) => c.dataset.yAxisID === "y" ? `${c.dataset.label}: ${Math.round(c.raw)}%` : `${c.dataset.label}: ${nfmt(c.raw)}` } } },
        scales: { x: { grid: { display: false }, ticks: { color: "#626259", maxTicksLimit: 8, maxRotation: 0 } },
          y: { min: 0, max: 100, ticks: { color: "#626259", callback: (v) => v + "%" }, grid: { color: "#EAE9E3" } },
          y2: { position: "right", grid: { display: false }, ticks: { color: "#9B9A92" } } } },
      plugins: [bands],
    });
  };

  /* ---------------- Stock lookup ---------------- */
  function noChart(D, t, failed) {
    return `<section class="card"><div class="hd"><div><h2>Price chart</h2><p class="sub">${failed ? "The chart did not load. Check the connection and try again." : "No chart is saved for this stock yet. TradingView has it."}</p></div>
      <div style="display:flex;gap:8px">${failed ? '<button class="btn" id="cretry">Try again</button>' : ""}<a class="btn" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSym(t))}" target="_blank" rel="noopener">TradingView</a></div></div></section>`;
  }
  function vStock(D) {
    const q = (state.q || "").toUpperCase().trim();
    const S = allStocks(D); const keys = Object.keys(S);
    const tk = findStock(D, q); const s = tk ? S[tk] : null;
    const C = state.charts[state.mkt]; const hasC = !!(C && C.bars[tk]);
    const matches = !s && q ? keys.filter((k) => k.includes(q) || (S[k].n || "").toUpperCase().includes(q)).slice(0, 12) : [];
    const sugg = D.top.rows.slice(0, 10).map((r) => r.t);
    let body = "";
    if (s) {
      const ev = s.ev; const tops = ev.filter((e) => e[1] === "top");
      const c = (t) => ev.filter((e) => e[1] === t).length;
      const lastRs = tops[0] ? tops[0][2] : null;
      const LBL = { top: "On Top Stocks", breakout: "Breakout", rebound: "Rebound leader", plan: "Discord trade plan", leader: "Leader base" };
      body = `<section class="card">
        <div class="stock-head"><span class="big">${esc(tk)}</span><span>${esc(s.n)}</span><span class="mut">${esc([s.sec, s.ind].filter(Boolean).join(" · "))}</span>${accTag(D, tk)}</div>
        ${hasC ? "" : accNote(D, tk)}
        <div class="kpis" style="margin-top:12px">
          <div class="kpi"><div class="lab">Days on Top Stocks</div><div class="val">${tops.length}</div><div class="note">${tops.length ? `${sdate(tops[tops.length - 1][0])} to ${sdate(tops[0][0])}` : "never on the list"}</div></div>
          <div class="kpi"><div class="lab">Latest RS rank</div><div class="val">${lastRs ?? "–"}</div><div class="note">${tops[0] ? "on " + fdate(tops[0][0]) : "&nbsp;"}</div></div>
          <div class="kpi"><div class="lab">Breakouts</div><div class="val">${c("breakout")}</div><div class="note">52-week high on volume</div></div>
          <div class="kpi"><div class="lab">Trade plans</div><div class="val">${c("plan")}</div><div class="note">nights posted to Discord</div></div>
        </div>
        ${tops.length > 1 ? `<div class="chartbox" style="height:180px;margin-top:8px"><canvas id="sc" aria-label="RS rank history"></canvas></div>` : ""}
      </section>
      ${hasC ? chartCard({ t: tk, n: s.n, ind: s.ind, ...(D.top.rows.find((r) => r.t === tk) || {}) }, null, C, D) : noChart(D, tk, !C || (D.more_charts || []).includes(tk))}
      <section class="card"><div class="hd"><div><h2>History</h2><p class="sub">Every time ${esc(tk)} showed up in the scanner, newest first.</p></div><button class="btn" id="csvS">Export CSV</button></div>
        <div class="tw"><table><thead><tr><th>Date</th><th>Event</th><th class="n">RS</th><th class="n">Price / level</th><th>Detail</th></tr></thead><tbody>
        ${!ev.length ? `<tr><td colspan="5" class="mut">Never on Top Stocks in the saved history.</td></tr>` : ""}${ev.map((e) => `<tr><td style="white-space:nowrap">${fdate(e[0])}</td><td><span class="tag t-${e[1]}">${LBL[e[1]] || e[1]}</span></td><td class="n">${e[2] ?? "–"}</td><td class="n">${nfmt(e[3])}</td><td>${esc([e[4], e[5]].filter(Boolean).join(" · "))}</td></tr>`).join("")}
        </tbody></table></div></section>`;
    } else if (q) {
      body = `<section class="card">${matches.length ? `<h2>Did you mean</h2><div class="sugg">${matches.map((k) => `<button class="chip" data-t="${esc(k)}">${esc(k)} · ${esc(S[k].n)}</button>`).join("")}</div>` : `<p class="empty">${esc(q)} has not appeared in the ${esc(D.label)} scanner in the saved history.</p>`}</section>`;
    }
    return `<section class="card"><h2>Stock lookup</h2><p class="sub">Type a ticker or company name to see every day it was on Top Stocks, broke out, led the rebound or got a trade plan.</p>
      <form class="search" id="sf" role="search"><input id="si" list="sl" autocomplete="off" autocapitalize="characters" placeholder="${D.key === "hk" ? "e.g. 1766.HK or CRRC" : "e.g. LSCC or Lattice"}" value="${esc(state.q)}" aria-label="Ticker or company"><datalist id="sl">${keys.slice(0, 3000).map((k) => `<option value="${esc(k)}">${esc(S[k].n)}</option>`).join("")}</datalist><button class="btn primary" type="submit">Look up</button></form>
      ${!q ? `<div class="sugg">${sugg.map((t) => `<button class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
    </section>${body}`;
  }
  after.stock = (D) => {
    lazyCharts();
    $("#sf").onsubmit = (e) => { e.preventDefault(); state.q = $("#si").value.trim(); render(); };
    const tk = findStock(D, state.q); const st = tk ? allStocks(D)[tk] : null;
    const rt = $("#cretry"); if (rt) rt.onclick = () => render();
    const ex = $("#csvS"); if (ex && st) ex.onclick = () => csv(`${D.key}_${tk}_history.csv`, ["Date", "Event", "RS Rank", "Price or level", "Detail", "Note"], st.ev);
    const cv = $("#sc");
    if (cv && st && window.Chart) {
      const tops = st.ev.filter((e) => e[1] === "top").slice().reverse();
      state.chart = new Chart(cv, { type: "line", data: { labels: tops.map((e) => sdate(e[0])), datasets: [{ label: "RS rank", data: tops.map((e) => e[2]), borderColor: "#1B707B", backgroundColor: "#1B707B", borderWidth: 2, pointRadius: tops.length < 30 ? 2 : 0, tension: 0.2 }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: "#626259", maxTicksLimit: 6, maxRotation: 0 } }, y: { suggestedMin: 80, max: 100, ticks: { color: "#626259" }, grid: { color: "#EAE9E3" }, title: { display: true, text: "RS rank", color: "#626259" } } } } });
    }
  };

  /* ---------------- IPO: waiting to list, and recent ones since launch (ipo.py), information only ---------------- */
  const IPOF = { spy: ["Beating SPY", (r) => r.vs > 0], all: ["All", () => true], high: ["New high", (r) => !!r.new], near: ["Near breakout", (r) => r.pivot && r.px <= r.pivot * 1.005 && r.px >= r.pivot * 0.95] };
  const ipoHigh = (r) => (r.new ? `<span class="tag t-up">${r.new === "today" ? "New high today" : "New high this week"}</span>` : "");
  const ipoTrend = (r) => (!r.trend ? "" : `<span class="tag ${/^(Uptrend|Above)/.test(r.trend) ? "t-up" : /^(Downtrend|Below|Weak)/.test(r.trend) ? "t-down" : "t-side"}">${esc(/^(Above|Below)/.test(r.trend) ? r.trend + " average" : r.trend)}</span>`);
  function ipoSpark(r) {
    const a = r.line || []; if (a.length < 2) return ""; const all = r.offer ? [...a, r.offer] : a, lo = Math.min(...all), hi = Math.max(...all), y = (v) => (31 - ((v - lo) / (hi - lo || 1)) * 28).toFixed(1);
    return `<svg class="ipsp" viewBox="0 0 110 34" role="img" aria-label="Price since launch">${r.offer ? `<line x1="0" x2="110" y1="${y(r.offer)}" y2="${y(r.offer)}"/>` : ""}<polyline class="${a[a.length - 1] >= (r.offer || a[0]) ? "u" : "d"}" points="${a.map((v, i) => `${((i / (a.length - 1)) * 110).toFixed(1)},${y(v)}`).join(" ")}"/></svg>`;
  }
  const ipoRows = (R, k) => {
    const x = R.rows.filter(IPOF[k][1]); if (!x.length) return `<tr><td colspan="7" class="mut">None right now.</td></tr>`;
    return x.map((r) => `<tr><td>${tkb(r)}<div class="mut s12">${r.on ? `IPO about ${fdate(r.on)}, prices from ${sdate(r.d0)}` : `${r.kind === "IPO" ? "IPO" : "Spin-off"} ${fdate(r.d0)}`}</div><div class="show-sm s12"><b>${esc(r.pattern)}</b>${r.pivot ? ` <span class="mut">breakout ${nfmt(r.pivot)}</span>` : ""}<br>${ipoTrend(r)}</div></td>
      <td class="n">${r.offer ? `<b class="${cls(r.ret)}">${pc(r.ret)}</b><div class="mut s12">${nfmt(r.offer)} to ${nfmt(r.px)}</div>` : `<span class="mut">No IPO price</span><div class="mut s12">now ${nfmt(r.px)}</div>`}</td>
      <td class="n hide-sm"><span class="${cls(r.ret1)}">${pc(r.ret1)}</span></td><td class="n hide-sm"><span class="${cls(r.vs)}">${pts(r.vs)} pts</span></td>
      <td class="n"><b>${r.under < 0.05 ? "At the high" : `${r.under.toFixed(1)}% below`}</b><div class="mut s12">${nfmt(r.hi)}, ${sdate(r.hid)}</div>${ipoHigh(r)}<div class="show-sm s12"><span class="${cls(r.vs)}">${pts(r.vs)} pts</span> vs SPY</div></td>
      <td class="hide-sm"><b>${esc(r.pattern)}</b>${r.pivot ? `<div class="mut s12">breakout level ${nfmt(r.pivot)}</div>` : ""}<div>${ipoTrend(r)}</div></td><td class="hide-sm">${ipoSpark(r)}</td></tr>`).join("");
  };
  const ipoWait = (w) => `<tr><td><b>${esc(w.n)}</b><div class="mut s12">${esc([w.t, w.ex, w.kind === "Spin-off" ? "Spin-off" : ""].filter(Boolean).join(" · "))}</div></td>
      <td><b>${w.on ? (w.wi ? `Early trading since ${sdate(w.on)}` : fdate(w.on)) : "No date yet"}</b>${w.range ? `<div class="mut s12">$${w.range[0]} to $${w.range[1]} a share</div>` : ""}</td>
      <td class="hide-sm">${esc(w.ind)}</td><td class="hide-sm">${esc((w.banks || []).join(", ") || "–")}</td><td class="n">${sdate(w.last)}</td></tr>`;
  function vIpo(D) {
    const R = D.ipo; if (!R) return `<section class="card"><h2>IPOs</h2><p class="empty">${D.key === "us" ? "Not available for this scan. It comes back after the next US scan that completes." : "US only. Tap US at the top to see it."}</p></section>`;
    const n = (k) => R.rows.filter(IPOF[k][1]).length, W = R.wait, A = R.all, th = `<thead><tr><th>Company</th><th>Listing</th><th class="hide-sm">Business</th><th class="hide-sm">Banks</th><th class="n">Last filing</th></tr></thead>`;
    state.ipo = IPOF[state.ipo] ? state.ipo : "spy"; const dated = W.filter((w) => w.on).length;
    return `<section class="card hero" id="ipoTop"><div class="when">US · ${fdate(R.date)} close</div><div class="headline">${n("spy")} of ${R.rows.length} big new listings are beating SPY</div>
      <div class="kpis"><div class="kpi"><div class="lab">New high this week</div><div class="val">${n("high")}</div><div class="note">${esc(R.rows.filter(IPOF.high[1]).map((r) => r.t).slice(0, 6).join(", ") || "none")}</div></div>
      <div class="kpi"><div class="lab">Near a breakout level</div><div class="val">${n("near")}</div><div class="note">within 5% below it</div></div>
      <div class="kpi"><div class="lab">All IPOs, any size</div><div class="val">${A.priced ? Math.round((A.up / A.priced) * 100) + "%" : "–"}</div><div class="note">above their IPO price, typical one ${pc(A.med)}</div></div></div></section>
    <section class="card" id="ipoWait"><h2>Upcoming</h2><p class="sub">${W.length} on file with a large bank or a set date. ${dated ? `${dated} with a date.` : "None has a date or final price yet."} Dates can move or be cancelled.</p>
      ${W.length ? `<div class="tw"><table>${th}<tbody>${W.slice(0, 10).map(ipoWait).join("")}</tbody></table></div>${W.length > 10 ? `<details class="ipmore"><summary>Show ${W.length - 10} more</summary><div class="tw"><table>${th}<tbody>${W.slice(10).map(ipoWait).join("")}</tbody></table></div></details>` : ""}` : `<p class="empty">None right now.</p>`}</section>
    <section class="card" id="ipoRec"><h2>Since launch</h2><p class="sub">Listed in the last 12 months, worth $2B+ today, $10M+ traded a day. Best first.</p>
      <div class="chips" id="ipoChips">${Object.keys(IPOF).map((k) => `<button class="chip" data-k="${k}" aria-pressed="${k === state.ipo}">${IPOF[k][0]} ${n(k)}</button>`).join("")}</div>
      <div class="tw" style="margin-top:10px"><table class="ipt"><thead><tr><th>Stock</th><th class="n">Since IPO</th><th class="n hide-sm">Since day 1 close</th><th class="n hide-sm">vs SPY</th><th class="n">From its high</th><th class="hide-sm">Chart</th><th class="hide-sm">Price</th></tr></thead><tbody id="ipoRows">${ipoRows(R, state.ipo)}</tbody></table></div></section>
    <section class="card"><h2>How to read this</h2><ul class="why"><li>New listings have under a year of prices, so the high is the highest price since the first trading day, not a full 52 weeks.</li>
      <li>Since IPO starts at the IPO price, which most people cannot buy at. Since day 1 close and vs SPY start at the first close Yahoo has.</li><li>This table only has companies still worth $2B+, so it looks better than IPOs as a whole.${A.priced ? ` Of ${A.priced} IPOs of any size, ${A.up} are above their IPO price.` : ""}</li>
      <li>Chart patterns are found by fixed rules. Information only: this tab does not change the risk level or any buy rule.</li><li>Filings from the SEC${R.filed !== R.date ? `, last read ${fdate(R.filed)}` : ""}. Prices and dates from Yahoo Finance.</li></ul></section>`;
  }
  after.ipo = (D) => {
    const c = $("#ipoChips"); if (!c) return;
    c.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.ipo = b.dataset.k; c.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("#ipoRows").innerHTML = ipoRows(D.ipo, state.ipo); };
  };

  /* ---------------- Trade plans ---------------- */
  function vPlans(D) {
    if (!D.plans.length) return `<section class="card"><h2>Trade plans</h2><p class="empty">No Discord plans saved yet. Each night's plans appear here after the scan.</p></section>`;
    return D.plans.map((n, i) => `<section class="card"><div class="hd"><div><h2>${fdate(n.date)}</h2><p class="sub">${n.plans.length} plan${n.plans.length === 1 ? "" : "s"} posted to Discord</p></div></div>
      ${n.regime && n.regime.length ? `<div class="regime">${n.regime.filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join("")}</div>` : ""}
      ${n.plans.length ? `<div class="plans">${n.plans.map(planCard).join("")}</div>` : `<p class="empty">No stock passed the rules that night.</p>`}</section>`).join("");
  }

  /* ---------------- global clicks ---------------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-t]");
    if (t) { state.tab = "stock"; state.q = t.dataset.t; render(); window.scrollTo(0, 0); return; }
    const g = e.target.closest("[data-go]");
    if (g) { state.tab = g.dataset.go; render(); window.scrollTo(0, 0); }
  });

  fetch("data/index.json", { cache: "no-cache" }).then((r) => r.json()).then((idx) => {
    state.idx = idx;
    if (!idx.markets.some((m) => m.key === state.mkt)) state.mkt = idx.markets[0].key;
    shell(); render();
  }).catch(() => { $("#main").innerHTML = `<div class="card empty">The report data could not be loaded. Try again after the next scan.</div>`; $("#fresh").textContent = ""; });
})();
