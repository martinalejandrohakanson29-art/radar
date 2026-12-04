// ¿Conviene vender en un rebote chico para recomprar más abajo, estando BTC debajo de la media de 200 semanas?
// Para cada día con precio < media 200 semanas (compra a P): cuando el precio llega a P·(1+X) (venta en ganancia),
// se mira qué pasa después: ¿vuelve a P·(1−Y) (recompra más barata) antes de pasar P·1,30 (se escapa)?
// Días muy correlacionados: se agrupan también por episodio (tramos continuos debajo de la media).
import { coinmetrics, avg, med, p0 } from './lib.mjs';
const cm = await coinmetrics('btc', '2010-07-01');
const px = cm.map((r) => r.px), fe = cm.map((r) => r.d);
const W = 1400, ma = px.map((_, i) => (i >= W - 1 ? avg(px.slice(i - W + 1, i + 1)) : null));
const dias = [];
for (let i = W; i < px.length; i++) if (px[i] < ma[i] && fe[i] >= '2014') dias.push(i);
const epis = []; for (const i of dias) { const e = epis.at(-1); if (e && i - e.at(-1) <= 30) e.push(i); else epis.push([i]); }
console.log('Episodios debajo de la media de 200 semanas:', epis.map((e) => `${fe[e[0]].slice(0, 10)}→${fe[e.at(-1)].slice(0, 10)} (${e.length}d)`).join(' · '));
for (const X of [0.05, 0.10]) for (const Y of [0.05, 0.10, 0.20]) {
  const res = [];
  for (const i of dias) {
    const P = px[i]; let j = i + 1;
    while (j < px.length && px[j] < P * (1 + X)) j++;
    if (j >= px.length) continue;
    let k = j + 1, r = null;
    while (k < px.length && r === null) { if (px[k] <= P * (1 - Y)) r = 'recompra'; else if (px[k] >= P * 1.3) r = 'escapa'; k++; }
    if (r) res.push({ i, r, ep: epis.findIndex((e) => e.includes(i)) });
  }
  const ok = res.filter((x) => x.r === 'recompra').length;
  const porEp = epis.map((_, e) => res.filter((x) => x.ep === e)).filter((a) => a.length).map((a) => a.filter((x) => x.r === 'recompra').length / a.length);
  console.log(`Vender a +${X * 100}% y esperar −${Y * 100}% bajo la compra: recompra ${p0(ok / res.length)} de ${res.length} días · por episodio: ${porEp.map(p0).join(' / ')}`);
}
const r1 = dias.filter((i) => i + 365 < px.length).map((i) => px[i + 365] / px[i] - 1);
console.log(`Retorno a 1 año de mantener: positivo ${p0(r1.filter((x) => x > 0).length / r1.length)} · mediana ${p0(med(r1))}`);
