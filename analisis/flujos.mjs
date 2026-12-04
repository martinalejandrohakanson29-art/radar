// Flujos de corto plazo: ballenas (BD de la terminal), apalancamiento, posicionamiento y rebote.
// Complementa a estructura.mjs: sirve para leer una caída/rebote del día ("¿es piso o sigue?").
//
//   node analisis/flujos.mjs            # últimas 24 h
//   node analisis/flujos.mjs --horas 48
//
// Ballenas: tabla `ballenas` de la terminal (trades >= 1 BTC, Binance spot/perp y BingX perp).
// Necesita la URL de la base en RADAR_DB_URL o DATABASE_URL (entorno, .env de este repo o ../terminal/.env)
// y el paquete `pg` (este repo o ../terminal/node_modules; si no: `npm i --no-save pg`).
// La base solo responde por Tailscale: si la URL tiene la IP pública, se reintenta con la de Tailscale.
// Sin base, corre igual con los datos públicos (Binance, Coinbase).
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TERMINAL = ['terminal', 'trading'].map((d) => path.resolve(RAIZ, '..', d)).find((d) => existsSync(path.join(d, '.env'))) || path.resolve(RAIZ, '..', 'terminal');
const IP_PUBLICA = '187.77.224.120', IP_TAILSCALE = '100.117.232.31';
const iH = process.argv.indexOf('--horas');
const HORAS = iH > 0 ? Math.min(Math.max(+process.argv[iH + 1] || 24, 6), 72) : 24;

const j = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const art = (t) => new Date(t - 3 * 3600e3).toISOString().slice(5, 16).replace('T', ' '); // hora Argentina
const n0 = (x) => Math.round(x).toLocaleString('es-AR');
const pct = (x, d = 1) => `${x >= 0 ? '+' : ''}${x.toFixed(d)}%`;
const FAPI = 'https://fapi.binance.com';
const lectura = [];

// ---------- Precio: velas 1h y rebote ----------
const k = (await j(`https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1h&limit=${HORAS}`))
  .map((c) => ({ t: c[0], o: +c[1], h: +c[2], l: +c[3], c: +c[4], v: +c[5], buy: +c[9] }));
const vMed = k.reduce((s, x) => s + x.v, 0) / k.length;
console.log(`VELAS 1H BTC (hora ART) — volumen medio ${n0(vMed)} BTC`);
console.log('  hora         apertura   máximo   mínimo   cierre    vol  x medio  compra agresiva');
for (const x of k.slice(-16))
  console.log(`  ${art(x.t)}  ${n0(x.o).padStart(8)} ${n0(x.h).padStart(8)} ${n0(x.l).padStart(8)} ${n0(x.c).padStart(8)} ${n0(x.v).padStart(6)}  ${(x.v / vMed).toFixed(1).padStart(5)}x  ${(100 * x.buy / x.v).toFixed(0)}%`);

const iMin = k.reduce((b, x, i) => (x.l < k[b].l ? i : b), 0);
const iMax = k.slice(0, iMin + 1).reduce((b, x, i) => (x.h > k[b].h ? i : b), 0);
const alto = k[iMax].h, bajo = k[iMin].l, ahora = k.at(-1).c, caida = alto - bajo;
const recup = caida > 0 ? (ahora - bajo) / caida : 0;
console.log(`\nPIERNA: máximo ${n0(alto)} (${art(k[iMax].t)}) → mínimo ${n0(bajo)} (${art(k[iMin].t)}) = ${pct(-100 * caida / alto)}`);
console.log(`  Ahora ${n0(ahora)}: rebote ${pct(100 * (ahora / bajo - 1))}, recuperó ${(100 * recup).toFixed(0)}% de la caída`);
console.log(`  Retrocesos: 23,6% ${n0(bajo + caida * 0.236)} · 38,2% ${n0(bajo + caida * 0.382)} · 50% ${n0(bajo + caida * 0.5)} · 61,8% ${n0(bajo + caida * 0.618)}`);
if (caida / alto > 0.04) {
  if (recup < 0.236) lectura.push(`Rebote chico (${(100 * recup).toFixed(0)}% de la caída): todavía no llega al 23,6% (${n0(bajo + caida * 0.236)}). Por ahora es respiro, no giro.`);
  else if (recup < 0.382) lectura.push(`Rebote moderado: pasó el 23,6% pero no el 38,2% (${n0(bajo + caida * 0.382)}). Un rebote que no pasa el 38,2% suele ser retroceso de la caída.`);
  else lectura.push(`Rebote fuerte: recuperó ${(100 * recup).toFixed(0)}% de la caída (pasó el 38,2%). Señal de demanda real si se sostiene al cierre diario.`);
}

// ---------- Derivados: OI, long/short, taker, funding ----------
const per = HORAS > 30 ? '2h' : '1h', lim = HORAS > 30 ? Math.ceil(HORAS / 2) : HORAS;
const [oi, top, glo, tk, fr, pi] = await Promise.all([
  j(`${FAPI}/futures/data/openInterestHist?symbol=BTCUSDT&period=${per}&limit=${lim}`),
  j(`${FAPI}/futures/data/topLongShortPositionRatio?symbol=BTCUSDT&period=${per}&limit=${lim}`),
  j(`${FAPI}/futures/data/globalLongShortAccountRatio?symbol=BTCUSDT&period=${per}&limit=${lim}`),
  j(`${FAPI}/futures/data/takerlongshortRatio?symbol=BTCUSDT&period=${per}&limit=${lim}`),
  j(`${FAPI}/fapi/v1/fundingRate?symbol=BTCUSDT&limit=6`),
  j(`${FAPI}/fapi/v1/premiumIndex?symbol=BTCUSDT`),
]);
const serie = (arr, campo, d = 2) => arr.filter((_, i) => i % Math.ceil(arr.length / 12) === 0 || i === arr.length - 1)
  .map((o) => `${art(o.timestamp).slice(6, 8)}h ${(+o[campo]).toFixed(d)}`).join(' · ');
const oi0 = +oi[0].sumOpenInterest, oi1 = +oi.at(-1).sumOpenInterest, dOi = 100 * (oi1 / oi0 - 1);
const p0 = k[Math.max(0, k.length - oi.length * (per === '2h' ? 2 : 1))].o, dPx = 100 * (ahora / p0 - 1);
console.log(`\nOPEN INTEREST Binance (BTC): ${n0(oi0)} → ${n0(oi1)} (${pct(dOi)}) mientras el precio hizo ${pct(dPx)}`);
console.log(`  ${serie(oi, 'sumOpenInterest', 0)}`);
const t0 = +top[0].longShortRatio, t1 = +top.at(-1).longShortRatio, g0 = +glo[0].longShortRatio, g1 = +glo.at(-1).longShortRatio;
const gMax = Math.max(...glo.map((o) => +o.longShortRatio));
console.log(`LONG/SHORT top traders (posición): ${t0.toFixed(2)} → ${t1.toFixed(2)}   |   cuentas global (retail): ${g0.toFixed(2)} → ${g1.toFixed(2)} (máx. ${gMax.toFixed(2)})`);
console.log(`  retail: ${serie(glo, 'longShortRatio')}`);
const tkMed = tk.reduce((s, o) => s + +o.buySellRatio, 0) / tk.length;
console.log(`TAKER compra/venta perp (promedio ${tkMed.toFixed(2)}; <1 = domina la venta agresiva): ${serie(tk, 'buySellRatio')}`);
const fNext = pi.lastFundingRate * 100;
console.log(`FUNDING: ${fr.map((o) => `${art(o.fundingTime).slice(0, 8)}h ${(o.fundingRate * 100).toFixed(4)}%`).join(' · ')} · próximo ${fNext.toFixed(4)}%`);

if (dPx < -3 && dOi > 3) lectura.push(`OI ${pct(dOi)} con precio ${pct(dPx)}: se abrieron posiciones en la caída, el apalancamiento NO se limpió. No es capitulación; riesgo de otra pierna para liquidar a los que compraron apalancados.`);
else if (dPx < -3 && dOi < -3) lectura.push(`OI ${pct(dOi)} con precio ${pct(dPx)}: se liquidó/cerró apalancamiento. Es lo que se ve en una capitulación (condición de piso, no confirmación).`);
else if (dPx > 3 && dOi > 3) lectura.push(`Precio y OI suben juntos: la suba la empujan posiciones nuevas en futuros (más frágil que compra spot).`);
else if (dPx > 3 && dOi < -3) lectura.push(`Precio sube con OI bajando: cierre de shorts (short squeeze). Sostenible solo si después entra compra spot.`);
if (g1 >= 3) lectura.push(`Retail muy cargado de longs (${g1.toFixed(2)} longs por short). Es combustible para liquidaciones hacia abajo; un piso sano suele llegar con este ratio bajando hacia 2.`);
if (t1 < t0 - 0.15 && g1 > g0 + 0.15) lectura.push(`Divergencia: los top traders bajan longs (${t0.toFixed(2)}→${t1.toFixed(2)}) mientras el retail sube (${g0.toFixed(2)}→${g1.toFixed(2)}). El dinero grande está del otro lado del retail: sesgo bajista.`);
if (fNext < 0) lectura.push(`Funding negativo (${fNext.toFixed(4)}%): hay gente pagando por estar short. Combustible para un rebote (cierre de shorts) y una de las 3 condiciones del retest.`);
else if (fNext > 0.01) lectura.push(`Funding alto (${fNext.toFixed(4)}%): longs pagando caro, mercado recalentado.`);

// ---------- Coinbase ----------
try {
  const [cb, bn] = await Promise.all([j('https://api.exchange.coinbase.com/products/BTC-USD/ticker'), j('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT')]);
  const prima = (cb.price / bn.price - 1) * 100;
  console.log(`PRIMA COINBASE ahora: ${prima.toFixed(3)}% (negativa = EE.UU. vende; el radar pide > -0,05%)`);
  if (prima < -0.15) lectura.push(`Prima Coinbase ${prima.toFixed(2)}%: EE.UU. vendiendo fuerte. Es la señal más bajista de flujos.`);
  else if (prima > -0.05) lectura.push(`Prima Coinbase ${prima.toFixed(2)}%: EE.UU. dejó de vender (cumple la condición del retest).`);
} catch (e) { console.log('PRIMA COINBASE: sin dato (' + e.message + ')'); }

// ---------- Ballenas (BD de la terminal) ----------
function urlBase() {
  if (process.env.RADAR_DB_URL || process.env.DATABASE_URL) return process.env.RADAR_DB_URL || process.env.DATABASE_URL;
  for (const f of [path.join(RAIZ, '.env'), path.join(TERMINAL, '.env')]) {
    if (!existsSync(f)) continue;
    const m = readFileSync(f, 'utf8').match(/^\s*(?:RADAR_DB_URL|DATABASE_URL)\s*=\s*"?([^"\r\n]+)/m);
    if (m) return m[1].trim();
  }
  return null;
}
async function cargarPg() {
  try { return (await import('pg')).default; } catch {}
  for (const base of [RAIZ, TERMINAL]) {
    try { return createRequire(path.join(base, 'package.json'))('pg'); } catch {}
  }
  return null;
}
async function conectar(pg, url) {
  // La base responde solo por Tailscale (100.117.232.31:5050) y sin SSL. Si la URL apunta a la IP pública o a un
  // túnel local (localhost:5433) que no está levantado, se prueba también por Tailscale.
  const urls = [url];
  if (url.includes(IP_PUBLICA)) urls.push(url.replace(IP_PUBLICA, IP_TAILSCALE));
  if (/@(localhost|127\.0\.0\.1):5433/.test(url)) urls.push(url.replace(/@(localhost|127\.0\.0\.1):5433/, `@${IP_TAILSCALE}:5050`));
  let ultimo;
  for (const u of urls) {
    for (const ssl of u.includes('sslmode=disable') ? [false] : [{ rejectUnauthorized: false }, false]) {
      const pool = new pg.Pool({ connectionString: u.replace(/[?&]sslmode=[^&]*/, ''), ssl, connectionTimeoutMillis: 8000, max: 2 });
      try { await pool.query('SELECT 1'); return pool; } catch (e) { ultimo = e; await pool.end().catch(() => {}); }
    }
  }
  throw ultimo;
}

const url = urlBase(), pg = url && await cargarPg();
if (!url) console.log('\nBALLENAS: sin URL de la base (RADAR_DB_URL / DATABASE_URL en el entorno, en .env de este repo o ../terminal/.env).');
else if (!pg) console.log('\nBALLENAS: falta el paquete pg → `npm i --no-save pg` en este repo (o tener ../terminal con node_modules).');
else {
  let pool;
  try {
    pool = await conectar(pg, url);
    const q = (s, p) => pool.query(s, p).then((r) => r.rows);
    // fecha es TIMESTAMP sin zona, grabado en UTC
    const bloques = await q(`
      SELECT floor(extract(epoch from fecha)/7200)*7200 AS b, mercado,
             sum(CASE WHEN NOT es_venta THEN cantidad ELSE 0 END)::float AS compra,
             sum(CASE WHEN es_venta THEN cantidad ELSE 0 END)::float AS venta,
             avg(precio)::float AS px
      FROM ballenas WHERE fecha > (now() AT TIME ZONE 'UTC') - make_interval(hours => $1)
      GROUP BY 1,2 ORDER BY 1,2`, [HORAS]);
    console.log(`\nBALLENAS (trades >= 1 BTC, todos los exchanges) — neto = compra − venta, bloques de 2 h ART`);
    console.log('  bloque        SPOT neto   PERP neto   precio');
    const porB = new Map();
    for (const r of bloques) { const o = porB.get(r.b) || { px: r.px }; o[r.mercado] = r.compra - r.venta; porB.set(r.b, o); }
    for (const [b, o] of porB) console.log(`  ${art(b * 1000)}  ${n0(o.SPOT ?? 0).padStart(9)}  ${n0(o.PERP ?? 0).padStart(10)}   ${n0(o.px)}`);
    const tot = (m, h) => bloques.filter((r) => r.mercado === m && r.b * 1000 >= Date.now() - h * 3600e3).reduce((s, r) => s + r.compra - r.venta, 0);
    const s6 = tot('SPOT', 6), sT = tot('SPOT', HORAS), p6 = tot('PERP', 6);
    const negSpot = [...porB.values()].slice(-6).filter((o) => (o.SPOT ?? 0) < 0).length;
    console.log(`  Neto SPOT: últimas 6 h ${n0(s6)} BTC · ${HORAS} h ${n0(sT)} BTC  |  Neto PERP 6 h ${n0(p6)} BTC`);
    const grandes = await q(`SELECT extract(epoch from fecha)*1000 AS t, mercado, exchange, cantidad::float c, es_venta, precio::float p
      FROM ballenas WHERE fecha > (now() AT TIME ZONE 'UTC') - make_interval(hours => $1) ORDER BY cantidad DESC LIMIT 10`, [Math.min(HORAS, 12)]);
    console.log('  Trades más grandes (12 h):');
    for (const r of grandes) console.log(`    ${art(+r.t)} ${r.mercado.padEnd(4)} ${r.exchange.padEnd(7)} ${r.es_venta ? 'VENTA ' : 'COMPRA'} ${r.c.toFixed(1).padStart(6)} BTC @ ${n0(r.p)}`);
    const gC = grandes.filter((r) => !r.es_venta), gSpot = grandes.filter((r) => r.mercado === 'SPOT').length;
    if (negSpot >= 5) lectura.push(`Ballenas spot: venta neta en ${negSpot} de los últimos 6 bloques (6 h: ${n0(s6)} BTC). No hay acumulación grande en spot.`);
    else if (s6 > 0 && sT > 0) lectura.push(`Ballenas spot con compra neta (6 h ${n0(s6)} BTC, ${HORAS} h ${n0(sT)} BTC): acumulación real, señal de piso si sigue.`);
    if (gC.length >= 6 && gSpot <= 2) lectura.push(`Los trades más grandes son compras en FUTUROS (${gC.length} de 10): puede ser cierre de shorts o longs nuevos, no acumulación spot.`);
  } catch (e) {
    console.log(`\nBALLENAS: no se pudo leer la base (${e.message}). ¿Tailscale prendido?`);
  } finally { await pool?.end().catch(() => {}); }
}

// ---------- Lectura ----------
console.log('\nLECTURA (reglas de lectura, no medidas con backtest — orientan, no deciden):');
for (const l of lectura) console.log('  • ' + l);
console.log('\nPiso más probable cuando se juntan: OI bajando con precio quieto, retail L/S hacia 2, ballenas spot en compra neta,');
console.log('prima Coinbase > -0,05%, funding negativo y cierre diario recuperando el soporte perdido.');
