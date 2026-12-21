// iPhone PWA State + localStorage Paper Trading + MSRD Guardrails
const STORE_KEY = "breakout_lab_state_v1";

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return {
    initialCapital: 10000,
    balance: 10000,
    nextId: 1,
    riskPct: 1.0,
    maxLev: 25,
    maxDailyTrades: 3,
    maxConsecSl: 2,
    maxMarginPct: 50,
    feePct: 0.05,
    trades: [],
    journal: [],
  };
}

let store = loadStore();
function saveStore() { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
function todayIso() { return new Date().toISOString().slice(0, 10); }
function fmt$(n) { return `${n >= 0 ? "$" : "-$"}${Math.abs(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }

function getGuardrails() {
  const today = todayIso();
  const open = store.trades.filter((t) => t.status === "OPEN");
  const todayOpened = store.trades.filter((t) => t.openedAt.slice(0, 10) === today);
  const closedToday = store.trades.filter((t) => t.status === "CLOSED" && (t.closedAt || "").slice(0, 10) === today);
  let consecSl = 0;
  for (let i = closedToday.length - 1; i >= 0; i--) {
    if (closedToday[i].pnl < 0) consecSl++; else break;
  }
  const deployed = open.reduce((a, b) => a + b.margin, 0);
  const depPct = store.balance > 0 ? (deployed / store.balance) * 100 : 0;
  const reasons = [];
  if (todayOpened.length >= store.maxDailyTrades) reasons.push(`Daily trade limit (${todayOpened.length}/${store.maxDailyTrades})`);
  if (consecSl >= store.maxConsecSl) reasons.push(`2-SL circuit breaker (${consecSl}/${store.maxConsecSl})`);
  if (depPct >= store.maxMarginPct) reasons.push(`50% free-margin cap (${depPct.toFixed(0)}%)`);
  return { canTrade: reasons.length === 0, reasons, todayCnt: todayOpened.length, consecSl, depPct };
}

function getPaperStats() {
  const closed = store.trades.filter((t) => t.status === "CLOSED");
  const wins = closed.filter((t) => t.pnl > 0);
  const gp = wins.reduce((a, b) => a + b.pnl, 0);
  const gl = Math.abs(closed.filter((t) => t.pnl < 0).reduce((a, b) => a + b.pnl, 0));
  const pf = gl > 0 ? +(gp / gl).toFixed(2) : gp > 0 ? 99 : 0;
  const wr = closed.length ? +((wins.length / closed.length) * 100).toFixed(1) : 0;
  let eq = store.initialCapital, peak = eq, maxDd = 0;
  const curve = [eq];
  for (const t of closed) {
    eq += t.pnl;
    peak = Math.max(peak, eq);
    maxDd = Math.max(maxDd, ((peak - eq) / peak) * 100);
    curve.push(+eq.toFixed(2));
  }
  return { closed: closed.length, wr, pf, maxDd: +maxDd.toFixed(2), curve };
}

function renderSvg(vals, id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!vals || vals.length < 2) {
    el.innerHTML = `<div class="muted" style="text-align:center;padding:40px 0;">No closed trades yet.</div>`;
    return;
  }
  const W = 340, H = 120, pad = 18;
  const minV = Math.min(...vals), maxV = Math.max(...vals), span = maxV - minV || 1;
  const pts = vals.map((v, i) => `${(pad + (i / (vals.length - 1)) * (W - pad * 2)).toFixed(1)},${(H - pad - ((v - minV) / span) * (H - pad * 2)).toFixed(1)}`);
  const col = vals[vals.length - 1] >= vals[0] ? "#22c55e" : "#ef4444";
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:120px;display:block;">
    <polyline fill="none" stroke="${col}" stroke-width="2.2" points="${pts.join(" ")}" />
    <text x="${pad}" y="13" fill="#8a9bb5" font-size="10">Hi ${fmt$(maxV)}</text>
    <text x="${W - pad}" y="13" fill="${col}" font-size="10" text-anchor="end">End ${fmt$(vals[vals.length - 1])}</text>
  </svg>`;
}

function renderAll() {
  const g = getGuardrails();
  const st = getPaperStats();
  document.getElementById("hdr-bal").textContent = fmt$(store.balance);
  const gb = document.getElementById("hdr-guard");
  gb.textContent = g.canTrade ? "MSRD OK" : "LOCKED";
  gb.className = `badge ${g.canTrade ? "badge-green" : "badge-red"}`;

  // Winners
  const wList = document.getElementById("winner-list");
  wList.innerHTML = window.VERIFIED_SETUPS.map((s) => `
    <div class="card ${s.tier.includes("CHAMPION") ? "champ" : ""}">
      <div class="row-between">
        <h3>${s.name}</h3>
        <span class="badge ${s.tier.includes("CHAMPION") ? "badge-green" : s.tier === "PASS" ? "badge-blue" : "badge-amber"}">${s.tier}</span>
      </div>
      <div class="muted mt-s">${s.tvSymbol} · ${s.tf.toUpperCase()} (HTF ${s.useHtf ? s.htf.toUpperCase() : "OFF"}) · ${s.tvWindow}</div>
      <div class="metrics3">
        <div class="mbox"><small>TV PF</small><strong class="green">${s.tvPf.toFixed(3)}</strong></div>
        <div class="mbox"><small>TV Net (10%)</small><strong class="green">+${s.tvNetPct}%</strong></div>
        <div class="mbox"><small>DD / WR</small><strong>${s.tvDd}% / ${s.tvWr}%</strong></div>
      </div>
      <div class="muted mt-s">${s.sixYrNote}</div>
    </div>`).join("");

  const btSel = document.getElementById("bt-setup");
  if (!btSel.options.length) {
    btSel.innerHTML = window.VERIFIED_SETUPS.map((s) => `<option value="${s.id}">${s.name}</option>`).join("");
  }

  // Paper
  document.getElementById("paper-badges").innerHTML = `
    <span class="badge badge-blue">${st.closed} Trd</span>
    <span class="badge ${st.pf >= 1.35 ? "badge-green" : "badge-amber"}">PF ${st.pf}</span>
    <span class="badge ${st.maxDd <= 10 ? "badge-green" : "badge-red"}">DD ${st.maxDd}%</span>`;
  renderSvg(st.curve, "paper-chart");

  const open = store.trades.filter((t) => t.status === "OPEN").reverse();
  const closed = store.trades.filter((t) => t.status === "CLOSED").reverse();
  document.getElementById("open-cnt").textContent = open.length;
  document.getElementById("closed-cnt").textContent = closed.length;

  document.getElementById("open-list").innerHTML = open.length === 0
    ? `<div class="muted">No open paper positions.</div>`
    : open.map((t) => `
      <div class="box">
        <div class="row-between">
          <b>#${t.id} ${t.symbol} · ${t.side} (${t.lev}x)</b>
          <button class="btn btn-sm btn-secondary" onclick="closeTrade(${t.id})">Close</button>
        </div>
        <div class="muted mt-s">${t.strategy}</div>
        <div class="muted">Entry ${t.entry} · <span class="red">SL ${t.sl}</span> · <span class="green">TP ${t.tp}</span> · Margin ${fmt$(t.margin)}</div>
        ${t.livePx ? `<div class="mt-s">Live: <b>${t.livePx}</b> · Unrealized: <b class="${t.upnl >= 0 ? "green" : "red"}">${fmt$(t.upnl)}</b></div>` : ""}
      </div>`).join("");

  document.getElementById("closed-list").innerHTML = closed.length === 0
    ? `<div class="muted">No closed trades yet.</div>`
    : closed.slice(0, 25).map((t) => `
      <div class="box row-between">
        <div>
          <b>#${t.id} ${t.symbol} ${t.side}</b> <span class="badge ${t.reason === "TP" ? "badge-green" : "badge-red"}">${t.reason}</span>
          <div class="muted">${t.entry} → ${t.exit} · ${t.strategy}</div>
        </div>
        <b class="${t.pnl >= 0 ? "green" : "red"}">${t.pnl >= 0 ? "+" : ""}${fmt$(t.pnl)}</b>
      </div>`).join("");

  // Gate & Journal
  const g1 = st.closed >= 30, g2 = st.pf >= 1.35 && st.closed > 0, g3 = st.maxDd <= 10;
  document.getElementById("gate-box").innerHTML = `
    <div class="gate-row"><span>1. Forward Paper Trades</span><span class="badge ${g1 ? "badge-green" : "badge-amber"}">${st.closed} / 30</span></div>
    <div class="gate-row"><span>2. Profit Factor &gt;= 1.35</span><span class="badge ${g2 ? "badge-green" : "badge-amber"}">${st.pf}</span></div>
    <div class="gate-row"><span>3. Max Drawdown &lt;= 10%</span><span class="badge ${g3 ? "badge-green" : "badge-red"}">${st.maxDd}%</span></div>
    <div class="gate-row"><span>MSRD Today (${g.todayCnt}/3 trd · ${g.consecSl}/2 SL)</span><span class="badge ${g.canTrade ? "badge-green" : "badge-red"}">${g.canTrade ? "ACTIVE" : "LOCKED"}</span></div>`;

  document.getElementById("j-list").innerHTML = store.journal.slice(0, 10).map((j) => `
    <div class="box">
      <div class="row-between"><b>${j.date}</b><span class="badge badge-green">${j.score}/7 Checks</span></div>
      <div class="muted">${j.note || "No note"}</div>
    </div>`).join("");

  renderArchive();
}

function renderArchive() {
  const sym = document.getElementById("ar-sym").value;
  const fil = document.getElementById("ar-filter").value;
  let rows = (window.TV_RESULTS || []).slice();
  if (sym !== "ALL") rows = rows.filter((r) => r.symbol.includes(sym));
  if (fil === "POS") rows = rows.filter((r) => r.net_pct > 0);
  if (fil === "REFINED") rows = rows.filter((r) => r.phase.startsWith("Refined"));

  document.getElementById("ar-list").innerHTML = rows.map((r) => `
    <div class="card">
      <div class="row-between">
        <b>${r.strategy}</b>
        <span class="badge ${r.pf >= 1.4 ? "badge-green" : r.pf >= 1.1 ? "badge-amber" : "badge-red"}">PF ${r.pf.toFixed(3)}</span>
      </div>
      <div class="muted mt-s">${r.symbol} · ${r.tf.toUpperCase()} (HTF ${r.htf}) · ${r.phase} · ${r.window}</div>
      <div class="row-between mt-s">
        <span>Trades: <b>${r.trades}</b> (WR ${r.wr}%)</span>
        <b class="${r.net_pct >= 0 ? "green" : "red"}">${r.net_pct >= 0 ? "+" : ""}${r.net_pct}% · DD ${r.dd}%</b>
      </div>
    </div>`).join("");
}

window.loadToPaper = function (sym, strat, side, entry, sl, tp) {
  document.getElementById("pt-sym").value = sym;
  document.getElementById("pt-strat").value = strat;
  document.getElementById("pt-side").value = side;
  document.getElementById("pt-entry").value = entry;
  document.getElementById("pt-sl").value = sl;
  document.getElementById("pt-tp").value = tp;
  document.querySelector('[data-view="paper"]').click();
};

window.closeTrade = async function (id) {
  const t = store.trades.find((x) => x.id === id && x.status === "OPEN");
  if (!t) return;
  let px = t.entry;
  try { px = await window.BreakoutEngine.fetchLivePrice(t.symbol); } catch (_) {}
  finalizeClose(t, px, "MANUAL");
  saveStore();
  renderAll();
};

function finalizeClose(t, exitPx, reason) {
  const gross = t.side === "LONG" ? (exitPx - t.entry) * t.qty : (t.entry - exitPx) * t.qty;
  const fee = (t.entry * t.qty + exitPx * t.qty) * (store.feePct / 100);
  t.exit = +exitPx.toFixed(4);
  t.pnl = +(gross - fee).toFixed(2);
  t.reason = reason;
  t.status = "CLOSED";
  t.closedAt = new Date().toISOString();
  store.balance = +(store.balance + t.pnl).toFixed(2);
}

// Nav tabs
document.querySelectorAll(".tbtn").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".tbtn").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    b.classList.add("active");
    document.getElementById(`view-${b.dataset.view}`).classList.add("active");
    window.scrollTo(0, 0);
  });
});

// Live Backtest
document.getElementById("btn-bt").addEventListener("click", async () => {
  const out = document.getElementById("bt-res");
  out.textContent = "Fetching live Binance candles...";
  try {
    const setup = window.VERIFIED_SETUPS.find((s) => s.id === document.getElementById("bt-setup").value);
    const risk = Number(document.getElementById("bt-risk").value);
    const candles = await window.BreakoutEngine.fetchKlines(setup.symbol, setup.tf, 500);
    let bias = null;
    if (setup.useHtf) {
      const htf = await window.BreakoutEngine.fetchKlines(setup.symbol, setup.htf, 200);
      bias = window.BreakoutEngine.mapHtfBias(candles, htf, 50);
    }
    const sigs = window.BreakoutEngine.generateSignals(candles, setup, bias);
    const r = window.BreakoutEngine.runClientBacktest(candles, sigs, setup, 0.05, risk);
    out.innerHTML = `
      <div class="metrics3">
        <div class="mbox"><small>Net (${r.trades} trd)</small><strong class="${r.netPct >= 0 ? "green" : "red"}">${r.netPct >= 0 ? "+" : ""}${r.netPct}%</strong></div>
        <div class="mbox"><small>PF / WR</small><strong>${r.pf} / ${r.wr}%</strong></div>
        <div class="mbox"><small>Max DD</small><strong>${r.maxDd}%</strong></div>
      </div>
      <div id="bt-svg" class="chart-box mt-s"></div>`;
    renderSvg(r.curve, "bt-svg");
  } catch (e) {
    out.innerHTML = `<span class="red">Error: ${e.message}</span>`;
  }
});

// Live Scanner
document.getElementById("btn-scan").addEventListener("click", async () => {
  const list = document.getElementById("scan-list");
  list.innerHTML = `<div class="card muted">Scanning live Binance 1H/4H/1D candles...</div>`;
  const cards = [];
  for (const s of window.VERIFIED_SETUPS) {
    try {
      const candles = await window.BreakoutEngine.fetchKlines(s.symbol, s.tf, 200);
      let bias = null, latestBias = "OFF";
      if (s.useHtf) {
        const htf = await window.BreakoutEngine.fetchKlines(s.symbol, s.htf, 100);
        bias = window.BreakoutEngine.mapHtfBias(candles, htf, 50);
        latestBias = bias[bias.length - 2] || "NEUTRAL";
      }
      const closed = candles.slice(0, -1);
      const sigs = window.BreakoutEngine.generateSignals(closed, s, bias ? bias.slice(0, -1) : null);
      const last = sigs[sigs.length - 1];
      const barsAgo = last ? closed.length - 1 - last.idx : null;
      const isLive = barsAgo !== null && barsAgo <= 2;
      const px = candles[candles.length - 1].close;
      cards.push(`
        <div class="card ${isLive ? "champ" : ""}">
          <div class="row-between">
            <h3>${s.name}</h3>
            <span class="badge ${isLive ? "badge-green" : "badge-blue"}">${isLive ? "SIGNAL ACTIVE" : "WATCHING"}</span>
          </div>
          <div class="metrics3">
            <div class="mbox"><small>Live Price</small><strong>${px.toFixed(2)}</strong></div>
            <div class="mbox"><small>HTF (${s.htf.toUpperCase()})</small><strong>${latestBias}</strong></div>
            <div class="mbox"><small>Last Signal</small><strong>${barsAgo !== null ? barsAgo + " bars" : "None"}</strong></div>
          </div>
          ${last ? `<div class="muted mt-s"><b>${last.side}</b> @ ${last.entry} · <span class="red">SL ${last.sl}</span> · <span class="green">TP ${last.tp}</span></div>
          <div class="muted">${last.reason}</div>
          <button class="btn btn-sm btn-primary mt-s" onclick="loadToPaper('${s.symbol}','${s.name}','${last.side}',${last.entry},${last.sl},${last.tp})">Load Paper Ticket</button>` : ""}
        </div>`);
    } catch (e) {
      cards.push(`<div class="card red">${s.name}: ${e.message}</div>`);
    }
  }
  list.innerHTML = cards.join("");
});

// Paper Form
document.getElementById("paper-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const msg = document.getElementById("pt-msg");
  const g = getGuardrails();
  if (!g.canTrade) { msg.innerHTML = `<span class="red">Blocked: ${g.reasons.join(" · ")}</span>`; return; }
  const sym = document.getElementById("pt-sym").value;
  const side = document.getElementById("pt-side").value;
  const strat = document.getElementById("pt-strat").value;
  const entry = Number(document.getElementById("pt-entry").value);
  const sl = Number(document.getElementById("pt-sl").value);
  const tp = Number(document.getElementById("pt-tp").value);
  const lev = Math.min(store.maxLev, Math.max(1, Number(document.getElementById("pt-lev").value || 5)));
  if ((side === "LONG" && !(sl < entry && entry < tp)) || (side === "SHORT" && !(tp < entry && entry < sl))) {
    msg.innerHTML = `<span class="red">Invalid SL/TP ordering for ${side}.</span>`; return;
  }
  const slDist = Math.abs(entry - sl) / entry;
  const riskUsd = store.balance * (store.riskPct / 100);
  const notional = Math.min(riskUsd / slDist, store.balance * 0.5 * lev);
  const margin = +(notional / lev).toFixed(2);
  store.trades.push({
    id: store.nextId++, symbol: sym, strategy: strat, side, entry, sl, tp, lev,
    qty: +(notional / entry).toFixed(5), margin, status: "OPEN", openedAt: new Date().toISOString(),
  });
  saveStore();
  msg.innerHTML = `<span class="green">Opened ${side} ${sym} (Margin ${fmt$(margin)} @ ${lev}x)</span>`;
  renderAll();
});

// Sync Live Prices
document.getElementById("btn-sync").addEventListener("click", async () => {
  const open = store.trades.filter((t) => t.status === "OPEN");
  let closedCnt = 0;
  for (const t of open) {
    try {
      const px = await window.BreakoutEngine.fetchLivePrice(t.symbol);
      t.livePx = +px.toFixed(2);
      t.upnl = +(t.side === "LONG" ? (px - t.entry) * t.qty : (t.entry - px) * t.qty).toFixed(2);
      if (t.side === "LONG" && px <= t.sl) { finalizeClose(t, t.sl, "SL"); closedCnt++; }
      else if (t.side === "LONG" && px >= t.tp) { finalizeClose(t, t.tp, "TP"); closedCnt++; }
      else if (t.side === "SHORT" && px >= t.sl) { finalizeClose(t, t.sl, "SL"); closedCnt++; }
      else if (t.side === "SHORT" && px <= t.tp) { finalizeClose(t, t.tp, "TP"); closedCnt++; }
    } catch (_) {}
  }
  saveStore();
  renderAll();
  document.getElementById("pt-msg").innerHTML = `<span class="green">Live prices synced (${closedCnt} auto-closed on SL/TP).</span>`;
});

document.getElementById("btn-reset").addEventListener("click", () => {
  if (!confirm("Reset paper account to $10,000?")) return;
  store.balance = 10000; store.trades = []; store.nextId = 1;
  saveStore(); renderAll();
});

// Margin Calculator
document.getElementById("calc-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const entry = Number(document.getElementById("c-entry").value);
  const sl = Number(document.getElementById("c-sl").value);
  const rPct = Number(document.getElementById("c-risk").value);
  const lev = Math.min(50, Math.max(1, Number(document.getElementById("c-lev").value)));
  const slPct = Math.abs(entry - sl) / entry * 100;
  const riskUsd = store.balance * (rPct / 100);
  const notional = riskUsd / (slPct / 100);
  const margin = notional / lev;
  const liqPct = (100 / lev) * 0.92;
  document.getElementById("calc-out").innerHTML = `
    <div><b>Risk:</b> ${fmt$(riskUsd)} · <b>SL Dist:</b> ${slPct.toFixed(2)}%</div>
    <div><b>Margin Needed:</b> <span class="green">${fmt$(margin)}</span> (${((margin / store.balance) * 100).toFixed(1)}% of acct)</div>
    <div><b>Qty:</b> ${(notional / entry).toFixed(5)} · <b>Safe vs Liq (${liqPct.toFixed(1)}%):</b> ${slPct < liqPct ? `<span class="green">SAFE</span>` : `<span class="red">DANGER</span>`}</div>`;
});

// Journal
document.getElementById("btn-journal").addEventListener("click", () => {
  const score = Array.from(document.querySelectorAll("#chk-list input")).filter((c) => c.checked).length;
  store.journal.unshift({ date: new Date().toLocaleString(), score, note: document.getElementById("j-note").value });
  document.getElementById("j-note").value = "";
  saveStore(); renderAll();
});

["ar-sym", "ar-filter"].forEach((id) => document.getElementById(id).addEventListener("change", renderArchive));

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
renderAll();
