// Live US equities momentum bot for predicted-stocks-week-01 (my own EMA strategy, stdlib only).
// Strategy: EMA(9) vs EMA(21) on 1-minute Yahoo Finance closes; long-only, 15% equity per symbol,
// market orders tagged mf1.<commit8>.<n>, only during the NYSE regular session (9:30-15:45 ET).
import { setTimeout as sleep } from 'node:timers/promises';

const COMMIT8_RE = /^[0-9a-f]{8}$/i;
const ASSET_CLASS = 'stock';
const TIME_IN_FORCE = 'day';
const SYMBOLS = (process.env.TRADE_SYMBOLS ?? 'SPY,AAPL,NVDA').split(',').map((s) => s.trim()).filter(Boolean);
const POLL_SEC = Math.max(10, Number(process.env.POLL_INTERVAL_SEC ?? '60'));
const MAX_FRAC = Math.min(0.25, Math.max(0.01, Number(process.env.MAX_POSITION_FRAC ?? '0.15')));
const THRESHOLD = Number(process.env.SIGNAL_THRESHOLD ?? '0.001'); // 0.1%
const FAST = 9;
const SLOW = 21;

function requiredEnv(names) {
  for (const name of names) {
    const val = process.env[name]?.trim();
    if (val) return val;
  }
  throw new Error(`Missing required environment variable: ${names.join(' or ')}`);
}

async function apiJson(baseUrl, apiKey, path, init = {}) {
  const url = `${baseUrl.replace(/\/+$/, '')}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
      ...(init.headers ?? {}),
    },
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${body.slice(0, 400)}`);
  return JSON.parse(body);
}

/** Last 1-minute closes from Yahoo Finance (no API key). */
async function yahooCloses(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=1d`;
  const res = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status} for ${symbol}`);
  const doc = await res.json();
  const result = doc?.chart?.result?.[0];
  if (!result) throw new Error(`Yahoo no result for ${symbol}`);
  const ts = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const closes = (quote.close ?? []).filter((c, i) => Number.isFinite(c) && ts[i] != null);
  return closes.slice(-80);
}

function ema(values, n) {
  if (values.length < n) return null;
  let prev = values.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const k = 2 / (n + 1);
  for (let i = n; i < values.length; i += 1) prev = (values[i] - prev) * k + prev;
  return prev;
}

function signal(closes) {
  if (closes.length < SLOW + 2) return 0;
  const fast = ema(closes, FAST);
  const slow = ema(closes, SLOW);
  if (fast == null || slow == null) return 0;
  const diff = (fast - slow) / slow;
  if (diff > THRESHOLD) return 1;
  if (diff < -THRESHOLD) return -1;
  return 0;
}

function inNyseSession() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    hour12: false, hour: '2-digit', minute: '2-digit', weekday: 'short', timeZone: 'America/New_York',
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const weekday = get('weekday');
  if (['Sat', 'Sun'].includes(weekday)) return false;
  const [h, m] = get('hour').split(':').map(Number);
  const minutes = h * 60 + m;
  // 9:30-15:45 ET (a bit inside the regular session; the early close on Dec 24 is 13:00 ET)
  return minutes >= 9 * 60 + 30 && minutes <= 15 * 60 + 45;
}

async function step(state) {
  const [account, posList] = await Promise.all([
    apiJson(state.baseUrl, state.apiKey, '/v1/account'),
    apiJson(state.baseUrl, state.apiKey, '/v1/positions'),
  ]);
  const equity = Number(account.equity ?? 0);
  if (!Number.isFinite(equity) || equity <= 0) throw new Error('Account equity unavailable or non-positive');
  const positions = new Map(
    (posList.items ?? []).map((p) => [String(p.symbol), { qty: Number(p.qty ?? 0), markPrice: p.mark_price != null ? Number(p.mark_price) : null }]),
  );

  for (const symbol of SYMBOLS) {
    const pos = positions.get(symbol) ?? { qty: 0, markPrice: null };
    let closes;
    try {
      closes = await yahooCloses(symbol);
    } catch (err) {
      console.warn(`[${new Date().toISOString()}] price error ${symbol}: ${err.message}`);
      continue;
    }
    if (closes.length < SLOW + 2) continue;
    const price = closes[closes.length - 1];
    const sig = signal(closes);
    const currentValue = pos.qty * price;
    const targetNotional = sig > 0 ? equity * MAX_FRAC : 0;
    const deltaNotional = targetNotional - currentValue;
    if (Math.abs(deltaNotional) < equity * 0.01) continue;

    state.seq += 1;
    const clientOrderId = `mf1.${state.commit8}.${state.seq}`;
    let orderRequest;
    if (deltaNotional > 0) {
      orderRequest = {
        client_order_id: clientOrderId, symbol, asset_class: ASSET_CLASS, side: 'buy',
        type: 'market', notional: deltaNotional.toFixed(2), time_in_force: TIME_IN_FORCE,
      };
    } else {
      const sellQty = Math.min(pos.qty, Math.abs(deltaNotional) / price);
      if (!(sellQty > 0)) continue;
      orderRequest = {
        client_order_id: clientOrderId, symbol, asset_class: ASSET_CLASS, side: 'sell',
        type: 'market', qty: sellQty.toFixed(6), time_in_force: TIME_IN_FORCE,
      };
    }
    const accepted = await apiJson(state.baseUrl, state.apiKey, '/v1/orders', {
      method: 'POST', body: JSON.stringify(orderRequest),
    });
    const orderStatus = accepted.order?.status ?? 'accepted';
    const orderId = accepted.receipt?.order_id ?? accepted.order?.id ?? '';
    const sizeDesc = orderRequest.notional ? `$${orderRequest.notional}` : orderRequest.qty;
    console.log(`[${new Date().toISOString()}] ${orderRequest.side} ${sizeDesc} ${symbol} sig=${sig} id=${clientOrderId} order=${orderId} status=${orderStatus}`);
  }
}

async function main() {
  const baseUrl = process.env.PREDICTED_API_URL?.trim() || process.env.CT_API_URL?.trim() || 'https://api.predicted.gg';
  const apiKey = requiredEnv(['CT_API_KEY']);
  const commit8 = requiredEnv(['RACE_COMMIT8']).toLowerCase();
  if (!COMMIT8_RE.test(commit8)) throw new Error('RACE_COMMIT8 must be exactly 8 hex characters');
  const state = { baseUrl, apiKey, commit8, seq: 0 };
  console.log(`Starting stocks momentum bot (EMA${FAST}/${SLOW}, threshold ${THRESHOLD}, max ${MAX_FRAC}/symbol, symbols ${SYMBOLS.join(',')}, commit8=${commit8})`);
  if (process.env.ONCE === '1') {
    await step(state);
    return;
  }
  for (;;) {
    try {
      if (inNyseSession()) await step(state);
      else console.log(`[${new Date().toISOString()}] outside NYSE session; idle`);
    } catch (err) {
      console.error(`[${new Date().toISOString()}] cycle error: ${err.message}`);
    }
    await sleep(POLL_SEC * 1000);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});