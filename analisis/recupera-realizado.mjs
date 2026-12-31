// ¿Qué pasó cuando BTC, en un ciclo bajista, volvió a cerrar arriba del precio realizado (MVRV > 1)
// o rebotó +25% desde el mínimo? ¿Hizo un mínimo nuevo o fue el giro? ¿Conviene vender ahí?
// A) Primer cierre con MVRV > 1 después de ≥ 5 días con MVRV < 1 en los 30 días previos (episodios separados ≥ 30 días).
// B) Primer cierre +25% sobre el mínimo de cierre del tramo, con caída desde ATH > 50% (se rearma con cada mínimo nuevo).
// Cierres diarios de CoinMetrics. Muy pocos episodios: contexto, no regla.
import { coinmetrics } from './lib.mjs';
const cm = await coinmetrics('btc', '2010-07-01');
const px = cm.map((r) => r.px), mv = cm.map((r) => r.mvrv), fe = cm.map((r) => r.d.slice(0, 10));
const pc = (x) => (x == null || Number.isNaN(x) ? '   -' : `${x >= 0 ? '+' : ''}${(100 * x).toFixed(0)}%`);
const fila = (i, minPrevio) => {
  const r = (n) => (i + n < px.length ? px[i + n] / px[i] - 1 : null);
  const s = px.slice(i + 1, i + 181), m = s.length ? Math.min(...s) : NaN;
  console.log(`  ${fe[i]} · precio ${Math.round(px[i])} · mín. previo ${Math.round(minPrevio)} · peor cierre 180d ${pc(m / px[i] - 1)}`
    + ` · ¿perforó el mínimo? ${m < minPrevio ? 'SÍ' : 'no'} · 30d ${pc(r(30))} · 90d ${pc(r(90))} · 180d ${pc(r(180))} · 1 año ${pc(r(365))}${s.length < 180 ? ' (en curso)' : ''}`);
};
console.log('A) Recupera el precio realizado (MVRV vuelve a > 1):');
let ult = -99;
for (let i = 31; i < px.length; i++) {
  if (!(mv[i] > 1 && mv[i - 1] <= 1) || i - ult < 30) continue;
  if (mv.slice(i - 30, i).filter((x) => x < 1).length < 5) continue;
  fila(i, Math.min(...px.slice(Math.max(0, i - 180), i))); ult = i;
}
console.log('B) Rebote de +25% desde el mínimo con caída desde ATH > 50%:');
let ath = 0, min = Infinity, armado = false;
for (let i = 0; i < px.length; i++) {
  if (px[i] > ath) { ath = px[i]; min = Infinity; armado = false; }
  if (px[i] < ath * 0.5 && px[i] < min) { min = px[i]; armado = true; }
  if (armado && px[i] >= min * 1.25) { if (fe[i] >= '2011-06') fila(i, min); armado = false; }
}
console.log('Últimos días:', cm.slice(-4).map((r) => `${r.d.slice(0, 10)} ${Math.round(r.px)} MVRV ${r.mvrv?.toFixed(3)}`).join(' · '));
