/* RS Scanner Reports: static site built by build_site.py. No tracking, no accounts. */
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
  const STANCE_TIP = { Aggressive: "Full size, take the best breakouts", Normal: "Normal size, best setups only", Cautious: "Half size, 1–2 new trades at most", Defensive: "Mostly cash, wait for breadth to improve" };

  const state = { idx: null, data: {}, charts: {}, mkt: "us", tab: "today", rk: "all", q: "", chart: null, range: 126, lw: [], obs: null };
  try { const h = new URLSearchParams(location.hash.slice(1)); if (h.get("m")) state.mkt = h.get("m"); if (h.get("t")) state.tab = h.get("t"); if (h.get("q")) state.q = h.get("q"); } catch (e) {}
  const saveHash = () => { try { history.replaceState(null, "", "#" + new URLSearchParams({ m: state.mkt, t: state.tab, ...(state.q && state.tab === "stock" ? { q: state.q } : {}) })); } catch (e) {} };

  async function load(key) {
    if (state.data[key]) return state.data[key];
    const r = await fetch(`data/${key}.json`, { cache: "no-cache" });
    if (!r.ok) throw new Error(`Could not load ${key} data`);
    return (state.data[key] = await r.json());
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
    $("#tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; state.tab = b.dataset.tab; render(); };
  }

  async function render() {
    document.querySelectorAll("#mkt button").forEach((b) => b.setAttribute("aria-selected", b.dataset.m === state.mkt));
    document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === state.tab));
    saveHash();
    const main = $("#main");
    if (state.chart) { state.chart.destroy(); state.chart = null; }
    state.lw.forEach((c) => { try { c.remove(); } catch (e) {} }); state.lw = [];
    if (state.obs) { state.obs.disconnect(); state.obs = null; }
    let D;
    try { D = await load(state.mkt); } catch (e) { main.innerHTML = `<div class="card empty">${esc(e.message)}. The site updates after the next scan.</div>`; return; }
    $("#fresh").textContent = `${D.label} data through ${fdate(D.asof)} · Updated ${state.idx.built} after each scan`;
    if ((state.tab === "charts" || state.tab === "stock" || state.tab === "today") && D.has_charts && !state.charts[state.mkt]) {
      main.innerHTML = `<div class="skel"></div><div class="skel"></div>`;
      try { const r = await fetch(`data/charts_${state.mkt}.json`, { cache: "no-cache" }); state.charts[state.mkt] = r.ok ? await r.json() : { bars: {}, levels: {} }; }
      catch (e) { state.charts[state.mkt] = { bars: {}, levels: {} }; }
    }
    const v = { today: vToday, charts: vCharts, reports: vReports, pulse: vPulse, stock: vStock, plans: vPlans }[state.tab] || vToday;
    main.innerHTML = v(D);
    after[state.tab] && after[state.tab](D);
  }
  const after = {};

  /* ---------------- Today ---------------- */
  function vToday(D) {
    const p = D.pulse[D.pulse.length - 1] || {};
    const p5 = D.pulse[D.pulse.length - 6];
    const d50 = p5 && p.p50 != null ? p.p50 - p5.p50 : null;
    const latest = (k) => D.reports.find((r) => r.kind === k && r.ext !== "XLSX");
    const lr = ["daily", "weekly", "monthly"].map((k) => [k, latest(k)]);
    const top = D.top.rows.slice(0, 20);
    const plan = D.plans[0];
    return `
    <section class="kpis" aria-label="Market snapshot">
      <div class="card kpi"><div class="lab">Stance</div><div class="val">${stance(p.stance)}</div><div class="note">${esc(STANCE_TIP[p.stance] || "")}${p.score != null ? ` · score ${p.score} of 7` : ""}</div></div>
      <div class="card kpi"><div class="lab">Stocks above 50-day</div><div class="val">${p.p50 == null ? "–" : Math.round(p.p50) + "%"}</div><div class="note">${d50 == null ? "&nbsp;" : `<span class="${cls(d50)}">${d50 > 0 ? "+" : ""}${d50.toFixed(0)} pts</span> in 5 days`} · above 50% is healthy</div></div>
      <div class="card kpi"><div class="lab">Breakouts holding</div><div class="val">${p.hold == null ? "–" : Math.round(p.hold) + "%"}</div><div class="note">${p.bo ?? "–"} breakouts today · ${p.fail ?? "–"} failed</div></div>
      <div class="card kpi"><div class="lab">${esc(D.bench)} from high</div><div class="val ${cls(p.fh)}">${pct(p.fh)}</div><div class="note">${esc(p.cond || "")} · day ${pct(p.chg, 2)}</div></div>
    </section>
    <div class="grid2">
      <section class="card">
        <h2>Why the stance is ${esc((p.stance || "–").toLowerCase())}</h2>
        <p class="sub">The 7 Market Pulse checks on ${fdate(p.d)}</p>
        ${p.why && p.why.length ? whyList(p.why) : `<p class="empty">No reasons recorded.</p>`}
      </section>
      <section class="card">
        <h2>Latest reports</h2>
        <p class="sub">Open in a new tab. All past reports are in the Reports tab.</p>
        <ul class="rlist">${lr.map(([k, r]) => `<li><div><span class="kind k-${k}">${k}</span><span class="t">${r ? esc(r.title) : "Not yet"}</span><div class="m">${r ? fdate(r.date) + " · " + r.ext : "Appears after the first run"}</div></div>${r ? `<a class="btn" href="${esc(r.file)}" target="_blank" rel="noopener">Open</a>` : ""}</li>`).join("")}</ul>
      </section>
    </div>
    <section class="card">
      <div class="hd"><div><h2>${plan && plan.date < p.d ? "Latest saved trade plans" : "Trade plans for the next session"}</h2><p class="sub">${plan ? `Posted to Discord for ${fdate(plan.date)}${plan.date < p.d ? " (no plans saved since; levels and warnings are from that night)" : ""}` : "No Discord plans saved yet"}</p></div>${plan ? `<button class="btn" data-go="plans">All nights</button>` : ""}</div>
      ${plan && plan.plans.length ? `<div class="plans">${plan.plans.slice(0, 6).map(planCard).join("")}</div>` : `<p class="empty">No stock passed the rules on the last scan.</p>`}
    </section>
    ${leaderCard(D, p)}
    <section class="card">
      <div class="hd"><div><h2>Top Stocks, ${fdate(D.top.date)}</h2><p class="sub">${D.top.rows.length} on the list, strongest first. Click a ticker for its history.</p></div><div class="chips">${D.has_charts ? `<button class="btn" data-go="charts">See charts</button>` : ""}<button class="btn" id="csvTop">Export CSV</button></div></div>
      <div class="tw"><table><thead><tr><th>Stock</th><th class="hide-sm">Industry</th><th class="n">Price</th><th class="n">RS</th><th class="n">From high</th><th class="n hide-sm">vs ${esc(D.bench)} 3M</th><th>Signal</th></tr></thead><tbody>
      ${top.map((r) => `<tr><td><button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut" style="font-size:12px">${esc(r.n)}</div></td><td class="hide-sm">${esc(r.ind)}</td><td class="n">${nfmt(r.px)}</td><td class="n">${r.rs ?? "–"}</td><td class="n ${cls(r.fh)}">${pct(r.fh)}</td><td class="n hide-sm ${cls(r.r63)}">${r.r63 == null ? "–" : (r.r63 > 0 ? "+" : "") + r.r63.toFixed(0) + " pts"}</td><td>${sigTag(r.t)}${r.jlaw ? '<span class="tag t-jlaw">J Law buy</span>' : ""}${r.bo ? '<span class="tag t-bo">Breakout</span>' : ""}${r.new ? '<span class="tag t-new">New</span>' : ""}${accTag(D, r.t)}</td></tr>`).join("")}
      </tbody></table></div>
      ${D.top.rows.length > 20 ? `<p class="sub" style="margin:10px 0 0">Showing 20 of ${D.top.rows.length}. Export CSV has the full list.</p>` : ""}
    </section>`;
  }
  after.today = (D) => {
    const lb = $("#csvLead"), L = D.leaders;
    lb && (lb.onclick = () => csv(`${D.key}_leader_bases_${L.date}.csv`, ["Ticker", "Company", "Sector", "Price", "Pivot", "% Under Pivot", "RS Rank", "vs Sector 3M (pts)", "Base Days", "Base Depth %", "Volume 10D/50D", "Trigger Volume", "Stop"],
      L.rows.map((r) => [r.t, r.n, r.ind, r.px, r.piv, r.under, r.rs, r.vs, r.days, r.depth, r.dry, r.vol, r.stop])));
    const b = $("#csvTop");
    b && (b.onclick = () => csv(`${D.key}_top_stocks_${D.top.date}.csv`, ["Ticker", "Company", "Industry", "Price", "RS Rank", "% From 52W High", "RS 63D vs bench (pts)", "J Law buy", "Breakout buy", "New today"],
      D.top.rows.map((r) => [r.t, r.n, r.ind, r.px, r.rs, r.fh, r.r63, r.jlaw, r.bo, r.new])));
  };

  function leaderCard(D, p) {
    const L = D.leaders || { rows: [], out: [] };
    if (!L.date) return "";
    const st = (p.stance || "").startsWith("Defensive") ? "Market stance is Defensive: half size at most, or skip and wait." : (p.stance || "").startsWith("Cautious") ? "Market stance is Cautious: half size at most." : "";
    return `<section class="card">
      <div class="hd"><div><h2>Leader bases near a breakout</h2><p class="sub">${fdate(L.date)} · RS 95+, 3-month return 30+ pts better than its sector, above a rising 50-day, 0–5% under the pivot (highest high of the last 60 days)</p></div>${L.rows.length ? `<button class="btn" id="csvLead">Export CSV</button>` : ""}</div>
      ${L.rows.length ? `<div class="tw"><table><thead><tr><th>Stock</th><th class="n hide-sm">Price</th><th class="n">Pivot</th><th class="n">RS</th><th class="n hide-sm">vs sector</th><th class="n hide-sm">Base</th><th class="n">Trigger vol.</th><th class="n">Stop</th><th class="hide-sm">Volume</th></tr></thead><tbody>
      ${L.rows.map((r) => `<tr><td><button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><div class="mut" style="font-size:12px">${esc(r.n)}</div></td><td class="n hide-sm">${nfmt(r.px)}</td><td class="n"><b>${nfmt(r.piv)}</b><div class="mut" style="font-size:12px">${r.under == null ? "" : r.under.toFixed(1) + "% under"}</div></td><td class="n">${r.rs ?? "–"}</td><td class="n hide-sm pos">${r.vs == null ? "–" : "+" + r.vs + " pts"}</td><td class="n hide-sm">${r.days ?? "–"} days<div class="mut" style="font-size:12px">${r.depth == null ? "" : r.depth.toFixed(0) + "% deep"}</div></td><td class="n">${r.vol == null ? "–" : r.vol >= 1e6 ? (r.vol / 1e6).toFixed(2) + "M" : Math.round(r.vol / 1e3) + "K"}</td><td class="n">${nfmt(r.stop)}</td><td class="hide-sm">${r.quiet ? '<span class="tag t-leader">Quiet</span>' : `<span class="mut" style="font-size:12px">${r.dry == null ? "" : r.dry.toFixed(2) + "x"}</span>`}${accTag(D, r.t)}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="empty">No stock passed the rules on the last scan.</p>`}
      <p class="sub" style="margin:10px 0 0">Buy only on a close above the pivot on the trigger volume (1.5x average). Stop about 7% under the pivot. Quiet = volume in the last 10 days at or under 0.85x the 50-day.${st ? " " + esc(st) : ""}</p>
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
  function chartCard(r, i, C, D) {
    const lv = (C.levels || {})[r.t] || [];
    return `<article class="card ccard"><div class="hd"><div>
        <h3>${i != null ? `<span class="rk">#${i + 1}</span>` : ""}<button class="tk" data-t="${esc(r.t)}">${esc(r.t)}</button><span class="mut" style="font-weight:400;font-size:13px">${esc(r.n || "")}</span></h3>
        <div class="facts">${r.px != null ? `<span>Price <b>${nfmt(r.px)}</b></span>` : ""}${r.rs != null ? `<span>RS <b>${r.rs}</b></span>` : ""}${r.fh != null ? `<span>From high <b class="${cls(r.fh)}">${pct(r.fh)}</b></span>` : ""}${r.ind ? `<span>${esc(r.ind)}</span>` : ""}</div>
        <div style="margin-top:6px">${r.jlaw ? '<span class="tag t-jlaw">J Law buy</span>' : ""}${r.bo ? '<span class="tag t-bo">Breakout</span>' : ""}${r.new ? '<span class="tag t-new">New</span>' : ""}${accTag(D, r.t)}</div>
      </div><a class="btn" href="https://www.tradingview.com/chart/?symbol=${encodeURIComponent(tvSym(r.t))}" target="_blank" rel="noopener">TradingView</a></div>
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
    const R = ((state.charts[state.mkt] || {}).reads || {})[t]; if (!R) return "";
    const k = R.sig[0]; if (k === "none") return "";
    return `<span class="tag sigt-${k}">${esc(R.sig[1].split(":")[0])}</span>`;
  }
  function readBlock(R) {
    if (!R) return "";
    const [k, label, why] = R.sig;
    return `<div class="read"><div class="sig sig-${k}"><b>${esc(label)}</b><span>${esc(why)}</span></div>
      <ul class="why">${R.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>`;
  }
  const tvSym = (t) => (/\.HK$/.test(t) ? "HKEX:" + String(parseInt(t, 10)) : t.replace("-", "."));
  function vCharts(D) {
    const C = state.charts[state.mkt] || { bars: {} };
    const rows = D.top.rows.slice(0, 20).filter((r) => (C.bars || {})[r.t]);
    if (!D.has_charts || !rows.length) return `<section class="card"><h2>Charts</h2><p class="empty">Charts appear here after the next scan.</p></section>`;
    const R = C.reads || {};
    const cnt = (k) => rows.filter((r) => R[r.t] && R[r.t].sig[0] === k).length;
    const SF = [["all", "All"], ["buy", "Buy signal"], ["watch", "Watch"], ["wait", "Wait"], ["avoid", "Avoid"], ["none", "No setup"]];
    const shown = state.sf && state.sf !== "all" ? rows.filter((r) => R[r.t] && R[r.t].sig[0] === state.sf) : rows;
    const ord = { buy: 0, watch: 1, wait: 2, none: 3, avoid: 4 };
    return `<section class="card"><div class="hd"><div><h2>Top ${rows.length} charts, ${fdate(C.date || D.top.date)}</h2><p class="sub">Daily candles with volume, the 21-day EMA, 50-day and 200-day averages, and the scanner's levels. Click a ticker for its history.</p></div>
      <div class="chips" role="group" aria-label="Chart range" id="rg">${RANGES.map(([n, l]) => `<button class="chip" data-n="${n}" aria-pressed="${state.range === n}">${l}</button>`).join("")}</div></div>
      <div class="chips" role="group" aria-label="Signal filter" id="sf" style="margin-top:12px">${SF.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${(state.sf || "all") === k}">${l} (${k === "all" ? rows.length : cnt(k)})</button>`).join("")}</div>
      <p class="sub" style="margin:10px 0 0">Buy signal = a close above major resistance on at least 1.5x average volume (still within 5% of the level), a J Law buy point in its zone, or an early close above a downtrend line on 1.5x volume (orange dashed line, T marker). Watch = within 5% under resistance or the downtrend line. The notes are rule-based reads of the chart, not advice.</p></section>
      ${shown.length ? `<div class="cgrid">${shown.map((r) => chartCard(r, rows.indexOf(r), C, D)).join("")}</div>` : `<section class="card empty">No charts with this signal today.</section>`}`;
  }
  function drawChart(el, t) {
    const C = state.charts[state.mkt]; const bars = C && C.bars[t];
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
  function indexCards(D) {
    const I = D.index || { rows: [] };
    if (!I.rows.length) return "";
    return I.rows.map((r) => `<section class="card icard">
      <div class="hd"><div><h2>Index outlook: ${esc(r.name)}</h2><p class="sub">${fdate(r.date)} · ${esc(r.regime)} · ${r.dd} distribution day${r.dd === 1 ? "" : "s"} in 25 sessions · rules lean to path <b>${esc(r.lean)}</b></p></div></div>
      <a href="${esc(r.img)}" target="_blank" rel="noopener"><img class="ichart" src="${esc(r.img)}" alt="${esc(r.name)} chart with key levels, distribution days, follow-through days and paths A and B" loading="lazy"></a>
      <ul class="why ibul">${r.bullets.map((b) => /^\s{2,}[AB]:/.test(b) ? `<li class="path"><b>${esc(b.trim().slice(0, 2))}</b>${esc(b.trim().slice(2))}</li>` : `<li>${esc(b)}</li>`).join("")}</ul>
    </section>`).join("") + `<p class="sub" style="margin:-4px 2px 14px">Rule-based read, no AI. D = distribution day (index down 0.2%+ on higher volume; drops off once the index is 5% higher). FTD = follow-through day (day 4+ of a rally attempt after a 7%+ drop, up 1.2%+ on higher volume). Paths A and B are scenarios, not forecasts. Click a chart to open it full size.</p>`;
  }
  function vPulse(D) {
    const rows = D.pulse.slice().reverse();
    const n = { Aggressive: 0, Normal: 0, Cautious: 0, Defensive: 0 };
    D.pulse.slice(-20).forEach((p) => { if (n[p.stance] != null) n[p.stance]++; });
    return `${indexCards(D)}<section class="card">
      <div class="hd"><div><h2>Breadth and stance</h2><p class="sub">Share of scanned stocks above their 50-day and 200-day averages, with ${esc(D.bench)}. Background colour = stance that day.</p></div></div>
      <div class="chartbox"><canvas id="pc" aria-label="Breadth chart"></canvas></div>
      <div class="legend"><span><i style="background:#1B707B"></i>% above 50-day</span><span><i style="background:#C2410C"></i>% above 200-day</span><span><i style="background:#9B9A92"></i>${esc(D.bench)} (right scale)</span><span><i style="background:#E8F3EC"></i>Aggressive</span><span><i style="background:#E9F3F3"></i>Normal</span><span><i style="background:#F6EFDF"></i>Cautious</span><span><i style="background:#F8EAE6"></i>Defensive</span></div>
      <p class="sub" style="margin:10px 0 0">Last 20 days: ${Object.entries(n).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(", ") || "no data"}.</p>
    </section>
    <section class="card">
      <div class="hd"><div><h2>Day by day</h2><p class="sub">${rows.length} days. Breakouts = new 52-week highs on 1.5x volume. Hold rate = share of the last 20 days' breakouts still above the breakout level.</p></div><button class="btn" id="csvP">Export CSV</button></div>
      <div class="tw"><table><thead><tr><th>Date</th><th class="n">${esc(D.bench)}</th><th class="n">Day</th><th class="n">Above 50d</th><th class="n hide-sm">Above 200d</th><th class="n hide-sm">Highs / lows</th><th class="n">Breakouts</th><th class="n hide-sm">Failed</th><th class="n">Hold</th><th class="n hide-sm">Dist days</th><th>Stance</th></tr></thead><tbody>
      ${rows.map((p) => `<tr><td>${sdate(p.d)}</td><td class="n">${nfmt(p.close)}</td><td class="n ${cls(p.chg)}">${pct(p.chg, 2)}</td><td class="n">${p.p50 == null ? "–" : Math.round(p.p50) + "%"}</td><td class="n hide-sm">${p.p200 == null ? "–" : Math.round(p.p200) + "%"}</td><td class="n hide-sm">${p.nh ?? "–"} / ${p.nl ?? "–"}</td><td class="n">${p.bo ?? "–"}</td><td class="n hide-sm">${p.fail ?? "–"}</td><td class="n">${p.hold == null ? "–" : Math.round(p.hold) + "%"}</td><td class="n hide-sm">${p.dist ?? "–"}</td><td>${stance(p.stance)}</td></tr>`).join("")}
      </tbody></table></div>
    </section>`;
  }
  after.pulse = (D) => {
    $("#csvP").onclick = () => csv(`${D.key}_market_pulse.csv`, ["Date", "Index Close", "Index Chg %", "Index From High %", "Pct Above 50DMA", "Pct Above 200DMA", "New Highs", "New Lows", "Breakouts", "Failed", "Hold Rate %", "Dist Days", "J Law", "Condition", "Stance", "Score"],
      D.pulse.map((p) => [p.d, p.close, p.chg, p.fh, p.p50, p.p200, p.nh, p.nl, p.bo, p.fail, p.hold, p.dist, p.jlaw, p.cond, p.stance, p.score]));
    const cv = $("#pc");
    if (!window.Chart || !cv || !D.pulse.length) { if (cv) cv.parentNode.innerHTML = `<p class="empty">Chart unavailable.</p>`; return; }
    const SC = { Aggressive: "#E8F3EC", Normal: "#E9F3F3", Cautious: "#F6EFDF", Defensive: "#F8EAE6" };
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
        plugins: { legend: { display: false }, tooltip: { callbacks: { afterTitle: (it) => "Stance: " + (D.pulse[it[0].dataIndex].stance || "–"), label: (c) => c.dataset.yAxisID === "y" ? `${c.dataset.label}: ${Math.round(c.raw)}%` : `${c.dataset.label}: ${nfmt(c.raw)}` } } },
        scales: { x: { grid: { display: false }, ticks: { color: "#626259", maxTicksLimit: 8, maxRotation: 0 } },
          y: { min: 0, max: 100, ticks: { color: "#626259", callback: (v) => v + "%" }, grid: { color: "#EAE9E3" } },
          y2: { position: "right", grid: { display: false }, ticks: { color: "#9B9A92" } } } },
      plugins: [bands],
    });
  };

  /* ---------------- Stock lookup ---------------- */
  function vStock(D) {
    const q = (state.q || "").toUpperCase().trim();
    const keys = Object.keys(D.stocks);
    const s = D.stocks[q] || (q && D.stocks[keys.find((k) => k.replace(".HK", "") === q.replace(".HK", "").replace(/^0+/, "").padStart(4, "0")) || ""]);
    const tk = s ? (D.stocks[q] ? q : keys.find((k) => D.stocks[k] === s)) : null;
    const matches = !s && q ? keys.filter((k) => k.includes(q) || (D.stocks[k].n || "").toUpperCase().includes(q)).slice(0, 12) : [];
    const sugg = D.top.rows.slice(0, 10).map((r) => r.t);
    let body = "";
    if (s) {
      const ev = s.ev; const tops = ev.filter((e) => e[1] === "top");
      const c = (t) => ev.filter((e) => e[1] === t).length;
      const lastRs = tops[0] ? tops[0][2] : null;
      const LBL = { top: "On Top Stocks", breakout: "Breakout", rebound: "Rebound leader", plan: "Discord trade plan", leader: "Leader base" };
      body = `<section class="card">
        <div class="stock-head"><span class="big">${esc(tk)}</span><span>${esc(s.n)}</span><span class="mut">${esc([s.sec, s.ind].filter(Boolean).join(" · "))}</span>${accTag(D, tk)}</div>
        ${(state.charts[state.mkt] || { bars: {} }).bars[tk] ? "" : accNote(D, tk)}
        <div class="kpis" style="margin-top:12px">
          <div class="kpi"><div class="lab">Days on Top Stocks</div><div class="val">${tops.length}</div><div class="note">${tops.length ? `${sdate(tops[tops.length - 1][0])} to ${sdate(tops[0][0])}` : "never on the list"}</div></div>
          <div class="kpi"><div class="lab">Latest RS rank</div><div class="val">${lastRs ?? "–"}</div><div class="note">${tops[0] ? "on " + fdate(tops[0][0]) : "&nbsp;"}</div></div>
          <div class="kpi"><div class="lab">Breakouts</div><div class="val">${c("breakout")}</div><div class="note">52-week high on volume</div></div>
          <div class="kpi"><div class="lab">Trade plans</div><div class="val">${c("plan")}</div><div class="note">nights posted to Discord</div></div>
        </div>
        ${tops.length > 1 ? `<div class="chartbox" style="height:180px;margin-top:8px"><canvas id="sc" aria-label="RS rank history"></canvas></div>` : ""}
      </section>
      ${(state.charts[state.mkt] || { bars: {} }).bars[tk] ? chartCard({ t: tk, n: s.n, ind: s.ind, ...(D.top.rows.find((r) => r.t === tk) || {}) }, null, state.charts[state.mkt], D) : ""}
      <section class="card"><div class="hd"><div><h2>History</h2><p class="sub">Every time ${esc(tk)} showed up in the scanner, newest first.</p></div><button class="btn" id="csvS">Export CSV</button></div>
        <div class="tw"><table><thead><tr><th>Date</th><th>Event</th><th class="n">RS</th><th class="n">Price / level</th><th>Detail</th></tr></thead><tbody>
        ${ev.map((e) => `<tr><td style="white-space:nowrap">${fdate(e[0])}</td><td><span class="tag t-${e[1]}">${LBL[e[1]] || e[1]}</span></td><td class="n">${e[2] ?? "–"}</td><td class="n">${nfmt(e[3])}</td><td>${esc([e[4], e[5]].filter(Boolean).join(" · "))}</td></tr>`).join("")}
        </tbody></table></div></section>`;
    } else if (q) {
      body = `<section class="card">${matches.length ? `<h2>Did you mean</h2><div class="sugg">${matches.map((k) => `<button class="chip" data-t="${esc(k)}">${esc(k)} · ${esc(D.stocks[k].n)}</button>`).join("")}</div>` : `<p class="empty">${esc(q)} has not appeared in the ${esc(D.label)} scanner in the saved history.</p>`}</section>`;
    }
    return `<section class="card"><h2>Stock lookup</h2><p class="sub">Type a ticker or company name to see every day it was on Top Stocks, broke out, led the rebound or got a trade plan.</p>
      <form class="search" id="sf" role="search"><input id="si" list="sl" autocomplete="off" autocapitalize="characters" placeholder="${D.key === "hk" ? "e.g. 1766.HK or CRRC" : "e.g. LSCC or Lattice"}" value="${esc(state.q)}" aria-label="Ticker or company"><datalist id="sl">${keys.slice(0, 3000).map((k) => `<option value="${esc(k)}">${esc(D.stocks[k].n)}</option>`).join("")}</datalist><button class="btn primary" type="submit">Look up</button></form>
      ${!q ? `<div class="sugg">${sugg.map((t) => `<button class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
    </section>${body}`;
  }
  after.stock = (D) => {
    lazyCharts();
    $("#sf").onsubmit = (e) => { e.preventDefault(); state.q = $("#si").value.trim(); render(); };
    const s = D.stocks[(state.q || "").toUpperCase()] || null;
    const tk = Object.keys(D.stocks).find((k) => D.stocks[k] === s) || state.q;
    const st = s || Object.values(D.stocks).find((x) => x === D.stocks[tk]);
    const ex = $("#csvS"); if (ex && st) ex.onclick = () => csv(`${D.key}_${tk}_history.csv`, ["Date", "Event", "RS Rank", "Price or level", "Detail", "Note"], st.ev);
    const cv = $("#sc");
    if (cv && st && window.Chart) {
      const tops = st.ev.filter((e) => e[1] === "top").slice().reverse();
      state.chart = new Chart(cv, { type: "line", data: { labels: tops.map((e) => sdate(e[0])), datasets: [{ label: "RS rank", data: tops.map((e) => e[2]), borderColor: "#1B707B", backgroundColor: "#1B707B", borderWidth: 2, pointRadius: tops.length < 30 ? 2 : 0, tension: 0.2 }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { color: "#626259", maxTicksLimit: 6, maxRotation: 0 } }, y: { suggestedMin: 80, max: 100, ticks: { color: "#626259" }, grid: { color: "#EAE9E3" }, title: { display: true, text: "RS rank", color: "#626259" } } } } });
    }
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
