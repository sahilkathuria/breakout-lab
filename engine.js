// Client-side Strategy & Backtest Engine (100% browser/iPhone Safari compatible)
// Direct public Binance OHLCV via data-api.binance.vision (CORS-enabled, no API key needed)

window.VERIFIED_SETUPS = [
  {
    id: "paxg_4h_bb",
    tier: "CHAMPION (PASS)",
    name: "Gold Pulse 4H — PAXG Long-Only",
    strategyKey: "bb_breakout",
    symbol: "PAXGUSDT",
    tvSymbol: "BINANCE:PAXGUSDT",
    tf: "4h",
    htf: "1d",
    useHtf: true,
    tvPf: 2.1,
    tvWr: 47.6,
    tvDd: 5.1,
    tvNetPct: 60.9,
    tvTrades: 82,
    tvWindow: "6 yrs (2021–2026) · Mon–Fri Long-Only",
    sixYrNote: "Profitable BOTH halves: 21–23 PF 1.17 + 24–26 PF 2.52 · Max 4 SLs in a row",
    params: { bbLen: 20, bbMult: 1.5, slPct: 2.0, tpPct: 5.0, longOnly: true, noWeekend: true },
  },
  {
    id: "paxg_1h_bb",
    tier: "PASS",
    name: "Gold PAXG 1H — BB(20, 1.5)",
    strategyKey: "bb_breakout",
    symbol: "PAXGUSDT",
    tvSymbol: "BINANCE:PAXGUSDT",
    tf: "1h",
    htf: "4h",
    useHtf: true,
    tvPf: 1.335,
    tvWr: 36.4,
    tvDd: 2.08,
    tvNetPct: 5.31,
    tvTrades: 118,
    tvWindow: "3.0 yrs (2023–2026)",
    sixYrNote: "HTF 4H stayed profitable during Nov–Dec pullback (+0.39%, PF 1.37)",
    params: { bbLen: 20, bbMult: 1.5, slPct: 2.0, tpPct: 5.0 },
  },
  {
    id: "btc_4h_box",
    tier: "TIER B",
    name: "BTC 4H — BOX Pattern",
    strategyKey: "box_breakout",
    symbol: "BTCUSDT",
    tvSymbol: "BINANCE:BTCUSDT.P",
    tf: "4h",
    htf: "1d",
    useHtf: true,
    tvPf: 1.245,
    tvWr: 28.1,
    tvDd: 11.45,
    tvNetPct: 14.92,
    tvTrades: 128,
    tvWindow: "7.3 yrs (2019–2026)",
    sixYrNote: "Strong in crash/breakout regimes; weak in choppy flat years",
    params: { boxLen: 12, boxMaxAtr: 3.0, rr: 3.0, slAtrBuf: 0.25 },
  },
  {
    id: "eth_1h_box",
    tier: "TIER B",
    name: "ETH 1H — BOX Pattern",
    strategyKey: "box_breakout",
    symbol: "ETHUSDT",
    tvSymbol: "BINANCE:ETHUSDT.P",
    tf: "1h",
    htf: "1d",
    useHtf: true,
    tvPf: 1.198,
    tvWr: 30.2,
    tvDd: 6.63,
    tvNetPct: 7.45,
    tvTrades: 179,
    tvWindow: "3.0 yrs (2023–2026)",
    sixYrNote: "Nov–Dec 2026 crash: +2.71% (PF 2.88, 1.18% DD)",
    params: { boxLen: 12, boxMaxAtr: 3.0, rr: 3.0, slAtrBuf: 0.25 },
  },
  {
    id: "btc_4h_ema920",
    tier: "TIER B",
    name: "BTC 4H — 9/20 EMA",
    strategyKey: "ema_9_20",
    symbol: "BTCUSDT",
    tvSymbol: "BINANCE:BTCUSDT.P",
    tf: "4h",
    htf: "1d",
    useHtf: true,
    tvPf: 1.157,
    tvWr: 31.6,
    tvDd: 7.4,
    tvNetPct: 8.59,
    tvTrades: 323,
    tvWindow: "7.3 yrs (2019–2026)",
    sixYrNote: "Nov–Dec 2026 crash: +3.51% (PF 6.87, 0.30% DD)",
    params: { fast: 9, slow: 20, rr: 3.0, slLookback: 7, slAtrBuf: 0.25 },
  },
];

async function fetchKlines(symbol, interval, limit = 500) {
  const sym = symbol.toUpperCase().replace(".P", "");
  const url = `https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${interval}&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance HTTP ${res.status}`);
  const raw = await res.json();
  return raw.map((r) => ({
    ts: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

async function fetchLivePrice(symbol) {
  const sym = symbol.toUpperCase().replace(".P", "");
  const res = await fetch(`https://data-api.binance.vision/api/v3/ticker/price?symbol=${sym}`);
  if (!res.ok) throw new Error(`Ticker HTTP ${res.status}`);
  const d = await res.json();
  return Number(d.price);
}

function calcEMA(vals, len) {
  const out = new Array(vals.length).fill(null);
  if (vals.length < len) return out;
  let sum = 0;
  for (let i = 0; i < len; i++) sum += vals[i];
  let prev = sum / len;
  out[len - 1] = prev;
  const k = 2 / (len + 1);
  for (let i = len; i < vals.length; i++) {
    prev = vals[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function calcSMA(vals, len) {
  const out = new Array(vals.length).fill(null);
  if (vals.length < len) return out;
  let s = 0;
  for (let i = 0; i < len; i++) s += vals[i];
  out[len - 1] = s / len;
  for (let i = len; i < vals.length; i++) {
    s += vals[i] - vals[i - len];
    out[i] = s / len;
  }
  return out;
}

function calcBB(vals, len = 20, mult = 1.5) {
  const mid = calcSMA(vals, len);
  const upper = new Array(vals.length).fill(null);
  const lower = new Array(vals.length).fill(null);
  for (let i = len - 1; i < vals.length; i++) {
    const m = mid[i];
    let v = 0;
    for (let j = i - len + 1; j <= i; j++) v += (vals[j] - m) ** 2;
    const sd = Math.sqrt(v / len);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { mid, upper, lower };
}

function calcATR(candles, len = 14) {
  const trs = candles.map((c, i) =>
    i === 0 ? c.high - c.low : Math.max(c.high - c.low, Math.abs(c.high - candles[i - 1].close), Math.abs(c.low - candles[i - 1].close))
  );
  const out = new Array(candles.length).fill(null);
  if (candles.length < len) return out;
  let rma = trs.slice(0, len).reduce((a, b) => a + b, 0) / len;
  out[len - 1] = rma;
  for (let i = len; i < candles.length; i++) {
    rma = (rma * (len - 1) + trs[i]) / len;
    out[i] = rma;
  }
  return out;
}

function mapHtfBias(ltf, htf, emaLen = 50) {
  const hCloses = htf.map((c) => c.close);
  const hEma = calcEMA(hCloses, emaLen);
  const out = new Array(ltf.length).fill(null);
  let j = 0;
  for (let i = 0; i < ltf.length; i++) {
    while (j + 1 < htf.length && htf[j + 1].ts <= ltf[i].ts) j++;
    const p = j - 1;
    if (p >= 0 && hEma[p] !== null) out[i] = hCloses[p] > hEma[p] ? "BULL" : "BEAR";
  }
  return out;
}

function generateSignals(candles, setup, htfBias) {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const vols = candles.map((c) => c.volume);
  const atr = calcATR(candles, 14);
  const volSma = calcSMA(vols, 20);
  const p = setup.params;
  const sigs = [];

  if (setup.strategyKey === "bb_breakout") {
    const { upper, lower } = calcBB(closes, p.bbLen, p.bbMult);
    for (let i = 1; i < candles.length; i++) {
      if (upper[i] === null || upper[i - 1] === null) continue;
      if (p.noWeekend) {
        const entryTs = i + 1 < candles.length ? candles[i + 1].ts : candles[i].ts;
        const dow = new Date(entryTs).getUTCDay();
        if (dow === 0 || dow === 6) continue;
      }
      const bias = setup.useHtf && htfBias ? htfBias[i] : null;
      const okL = !setup.useHtf || bias === "BULL";
      const okS = !setup.useHtf || bias === "BEAR";
      if (closes[i - 1] <= upper[i - 1] && closes[i] > upper[i] && okL) {
        const e = closes[i];
        sigs.push({
          idx: i, ts: candles[i].ts, side: "LONG",
          entry: +e.toFixed(4), sl: +(e * (1 - p.slPct / 100)).toFixed(4), tp: +(e * (1 + p.tpPct / 100)).toFixed(4),
          htfBias: bias || "OFF", reason: `Close crossed above BB(${p.bbLen},${p.bbMult}) Upper (${upper[i].toFixed(2)})`,
        });
      } else if (closes[i - 1] >= lower[i - 1] && closes[i] < lower[i] && okS && !p.longOnly) {
        const e = closes[i];
        sigs.push({
          idx: i, ts: candles[i].ts, side: "SHORT",
          entry: +e.toFixed(4), sl: +(e * (1 + p.slPct / 100)).toFixed(4), tp: +(e * (1 - p.tpPct / 100)).toFixed(4),
          htfBias: bias || "OFF", reason: `Close crossed below BB(${p.bbLen},${p.bbMult}) Lower (${lower[i].toFixed(2)})`,
        });
      }
    }
  } else if (setup.strategyKey === "box_breakout") {
    for (let i = p.boxLen + 1; i < candles.length; i++) {
      if (atr[i] === null) continue;
      const prevH = Math.max(...highs.slice(i - p.boxLen, i));
      const prevL = Math.min(...lows.slice(i - p.boxLen, i));
      const h = prevH - prevL;
      if (h <= 0 || h > atr[i] * p.boxMaxAtr) continue;
      const c = candles[i];
      const rng = c.high - c.low;
      if (rng <= 0 || Math.abs(c.close - c.open) / rng < 0.5) continue;
      const bias = setup.useHtf && htfBias ? htfBias[i] : null;
      if (c.close > prevH && closes[i - 1] <= prevH && c.close > c.open && (!setup.useHtf || bias === "BULL")) {
        const sl = prevL - atr[i] * p.slAtrBuf;
        const r = c.close - sl;
        if (r > 0) sigs.push({
          idx: i, ts: c.ts, side: "LONG",
          entry: +c.close.toFixed(4), sl: +sl.toFixed(4), tp: +(c.close + r * p.rr).toFixed(4),
          htfBias: bias || "OFF", reason: `Bullish close above ${p.boxLen}-bar tight BOX (${prevL.toFixed(2)}–${prevH.toFixed(2)})`,
        });
      } else if (c.close < prevL && closes[i - 1] >= prevL && c.close < c.open && (!setup.useHtf || bias === "BEAR")) {
        const sl = prevH + atr[i] * p.slAtrBuf;
        const r = sl - c.close;
        if (r > 0) sigs.push({
          idx: i, ts: c.ts, side: "SHORT",
          entry: +c.close.toFixed(4), sl: +sl.toFixed(4), tp: +(c.close - r * p.rr).toFixed(4),
          htfBias: bias || "OFF", reason: `Bearish close below ${p.boxLen}-bar tight BOX (${prevL.toFixed(2)}–${prevH.toFixed(2)})`,
        });
      }
    }
  } else if (setup.strategyKey === "ema_9_20") {
    const e9 = calcEMA(closes, p.fast);
    const e20 = calcEMA(closes, p.slow);
    const cross = new Array(candles.length).fill(0);
    for (let i = 1; i < candles.length; i++) {
      if (e9[i] !== null && e20[i] !== null && e9[i - 1] !== null && e20[i - 1] !== null) {
        if ((e9[i - 1] <= e20[i - 1] && e9[i] > e20[i]) || (e9[i - 1] >= e20[i - 1] && e9[i] < e20[i])) cross[i] = 1;
      }
    }
    for (let i = 40; i < candles.length; i++) {
      if (atr[i] === null || e9[i] === null || e20[i] === null || e9[i - 1] === null || e20[i - 1] === null) continue;
      let cCnt = 0;
      for (let k = i - 19; k <= i; k++) cCnt += cross[k];
      const sep = Math.abs(e9[i] - e20[i]);
      const sepPrev = Math.abs(e9[i - 1] - e20[i - 1]);
      if (cCnt > 2 || sep < atr[i] * 0.15 || sep <= sepPrev) continue;
      if (volSma[i] !== null && vols[i] > 0 && vols[i] <= volSma[i]) continue;
      const c = candles[i];
      const bias = setup.useHtf && htfBias ? htfBias[i] : null;
      if (e9[i] > e20[i] && c.low <= e9[i] && c.close > e9[i] && c.close > c.open && c.low >= e20[i] - atr[i] * 0.5 && (!setup.useHtf || bias === "BULL")) {
        const sl = Math.min(...lows.slice(i - p.slLookback + 1, i + 1)) - atr[i] * p.slAtrBuf;
        const r = c.close - sl;
        if (r > 0) sigs.push({
          idx: i, ts: c.ts, side: "LONG",
          entry: +c.close.toFixed(4), sl: +sl.toFixed(4), tp: +(c.close + r * p.rr).toFixed(4),
          htfBias: bias || "OFF", reason: `9/20 EMA expanding bullish pullback above ${e9[i].toFixed(2)}`,
        });
      } else if (e9[i] < e20[i] && c.high >= e9[i] && c.close < e9[i] && c.close < c.open && c.high <= e20[i] + atr[i] * 0.5 && (!setup.useHtf || bias === "BEAR")) {
        const sl = Math.max(...highs.slice(i - p.slLookback + 1, i + 1)) + atr[i] * p.slAtrBuf;
        const r = sl - c.close;
        if (r > 0) sigs.push({
          idx: i, ts: c.ts, side: "SHORT",
          entry: +c.close.toFixed(4), sl: +sl.toFixed(4), tp: +(c.close - r * p.rr).toFixed(4),
          htfBias: bias || "OFF", reason: `9/20 EMA expanding bearish pullback below ${e9[i].toFixed(2)}`,
        });
      }
    }
  }
  return sigs;
}

function runClientBacktest(candles, sigs, setup, feePct = 0.05, riskPct = 1.0) {
  const sigMap = new Map(sigs.map((s) => [s.idx, s]));
  const closes = candles.map((c) => c.close);
  const ema20Exit = setup.strategyKey === "ema_9_20";
  const e9 = ema20Exit ? calcEMA(closes, 9) : [];
  const e20 = ema20Exit ? calcEMA(closes, 20) : [];

  let eq = 10000, peak = 10000, maxDd = 0, pos = null;
  const trades = [];
  const curve = [eq];
  for (let i = 0; i < candles.length - 1; i++) {
    const c = candles[i];
    if (pos) {
      let exitPx = null, reason = null;
      if (pos.side === "LONG") {
        if (c.low <= pos.sl) { exitPx = pos.sl * 0.9998; reason = "SL"; }
        else if (c.high >= pos.tp) { exitPx = pos.tp; reason = "TP"; }
        else if (ema20Exit && e20[i] !== null && (c.close < e20[i] || e9[i] < e20[i])) { exitPx = c.close * 0.9998; reason = "20EMA"; }
      } else {
        if (c.high >= pos.sl) { exitPx = pos.sl * 1.0002; reason = "SL"; }
        else if (c.low <= pos.tp) { exitPx = pos.tp; reason = "TP"; }
        else if (ema20Exit && e20[i] !== null && (c.close > e20[i] || e9[i] > e20[i])) { exitPx = c.close * 1.0002; reason = "20EMA"; }
      }
      if (exitPx !== null) {
        const gross = pos.side === "LONG" ? (exitPx - pos.entry) * pos.qty : (pos.entry - exitPx) * pos.qty;
        const fee = (pos.entry * pos.qty + exitPx * pos.qty) * (feePct / 100);
        const net = gross - fee;
        eq += net;
        peak = Math.max(peak, eq);
        maxDd = Math.max(maxDd, ((peak - eq) / peak) * 100);
        trades.push({ entryTs: pos.ts, exitTs: c.ts, side: pos.side, entry: pos.entry, exit: +exitPx.toFixed(2), reason, net: +net.toFixed(2) });
        curve.push(+eq.toFixed(2));
        pos = null;
      }
    }
    if (!pos && sigMap.has(i)) {
      const s = sigMap.get(i);
      const nxt = candles[i + 1];
      const fill = s.side === "LONG" ? nxt.open * 1.0002 : nxt.open * 0.9998;
      const slDist = Math.abs(fill - s.sl) / fill;
      if (slDist > 0.001) {
        const notional = Math.min((eq * (riskPct / 100)) / slDist, eq * 2.5);
        pos = { ts: nxt.ts, side: s.side, entry: +fill.toFixed(2), sl: s.sl, tp: s.tp, qty: notional / fill };
      }
    }
  }
  const wins = trades.filter((t) => t.net > 0);
  const gp = wins.reduce((a, b) => a + b.net, 0);
  const gl = Math.abs(trades.filter((t) => t.net < 0).reduce((a, b) => a + b.net, 0));
  return {
    finalEq: +eq.toFixed(2),
    netPct: +(((eq - 10000) / 10000) * 100).toFixed(2),
    trades: trades.length,
    wins: wins.length,
    wr: trades.length ? +((wins.length / trades.length) * 100).toFixed(1) : 0,
    pf: gl > 0 ? +(gp / gl).toFixed(2) : gp > 0 ? 99 : 0,
    maxDd: +maxDd.toFixed(2),
    curve,
    recent: trades.slice(-15).reverse(),
  };
}

window.BreakoutEngine = { fetchKlines, fetchLivePrice, mapHtfBias, generateSignals, runClientBacktest, calcATR };
