# BTC Radar — contexto para Claude

Radar personal de Martín para decidir **cuándo comprar cripto a largo plazo** (BTC núcleo, ETH/SOL satélite), con
reglas medidas sobre datos históricos. Hablar en español rioplatense (voseo), concreto, sin jerga innecesaria.
No es asesoramiento financiero: decir siempre qué está medido y qué es lectura discrecional.

## Arquitectura

| Archivo | Qué hace |
|---|---|
| `radar.mjs` | Corre todo el análisis y genera `reporte.html` + CSV (`historial.csv`, `swing.csv`, `largo.csv`). Sin dependencias, Node 18+. |
| `largoplazo.mjs` | Panel principal: valuación de ciclo, demanda/macro, altcoins satélite y tarjeta de **retest** (uso táctico de la reserva). |
| `server.mjs` | Servidor web (Coolify): sirve el reporte con login básico, corre el radar a las 21:10 ART y tiene botón **Actualizar ahora** (POST `/actualizar`, máx. 1 cada 2 min). |
| `config.json` | Niveles manuales (escenarios A/B, retest), parámetros del swing, macro y eventos. **Lo que cambia con el mercado se edita acá, no en el código.** |
| `analisis/` | Estudios que respaldan las reglas. Cada script baja sus datos: `valuacion.mjs`, `volumen.mjs`, `alts.mjs`, `estructura.mjs`. `flujos.mjs`: lectura del día (ballenas de la BD de la terminal, OI, long/short, funding, prima Coinbase, rebote). |
| `backtest/` | Backtest del sistema swing (ver `backtest/LEEME.md`). |
| `tradingview/` | Versión Pine del swing para TradingView. |

Fuentes (todas gratis): Binance (velas, funding), CoinMetrics community (precio + MVRV), Farside (ETF, vía `curl` con UA
de navegador por Cloudflare), Yahoo (Nasdaq `^IXIC`, DXY), alternative.me (Fear & Greed), CoinGecko (tesorerías de
empresas; sin histórico gratis → el radar guarda una foto diaria en `tesorerias.json`), DefiLlama (stablecoins),
Coinbase (prima vs Binance).

## Metodología (en orden de importancia)

1. **Valuación decide SI comprar; demanda decide CUÁNTO y qué tan rápido.**
   - Valuación BTC (máx. 9 pts): precio/media 200 semanas (+3 si <1), MVRV (+3 si <1), caída desde ATH (+2 si < −50%), Mayer (+1 si <0,8).
   - Demanda/macro: ETF 20 días, empresas, prima Coinbase, stablecoins 30d, Nasdaq vs media 200d, DXY, funding, Fear & Greed.
   - Matriz: barato + demanda a favor → COMPRAR FUERTE; barato + mixta → ACUMULAR; barato + en contra → ACUMULAR ESCALONADO;
     justo → DCA NORMAL; caro → REDUCIR APORTES; muy caro → NO COMPRAR.
2. **Altcoins = satélite, máx. 1/3 del capital.** Misma valuación con umbrales de caída más exigentes; se suma más solo
   cuando el ratio contra BTC deja de caer (arriba de su media de 50 días). Si BTC está caro → NO SUMAR alts.
3. **Retest (táctico):** usar una parte de la reserva solo si el precio vuelve a la zona, arma piso (mínimo más alto o
   barrida recuperada en el día) y cierra arriba del nivel, **más 2 de 3**: ETF con salidas chicas o entradas, prima
   Coinbase recuperada, funding negativo. Decidir con la vela diaria cerrada (21:00 ART), nunca intradía.
4. **Swing (opcional, otra estrategia):** Donchian 30/15 + media 200, long/cash, 1/3 por activo. No mezclar con el plan de largo plazo.
5. **Operativa:** solo spot, órdenes límite en niveles de largo plazo (media 200 semanas, precio realizado, MVRV 0,8),
   no comprar a mercado en la vela que perfora un soporte, no perseguir subas hacia resistencias, sin apalancamiento.

## Hallazgos medidos (no re-litigar sin volver a medir)

- **Valuación BTC 2014–2026** (`analisis/valuacion.mjs`): precio < media 200 semanas → 1 año positivo 100% de las veces
  (mediana +121%); MVRV < 1,25 muy bueno, > 2,5 malo; caída > 50% bueno. Mayer y Fear & Greed separan poco a 1 año.
  Son ~3–4 ciclos: orienta, no garantiza.
- **Volumen** (`analisis/volumen.mjs`): **no aporta**. En BTC, caída >50% con volumen >1,5x rindió peor que sin volumen;
  en ETH/SOL agrupado por episodios independientes es 50/50. Se muestra solo informativo (0 puntos).
- **Altcoins** (`analisis/alts.mjs`): amplifican a BTC para los dos lados (ETH −94% en 2018, SOL −96% en 2022) y no
  siempre le ganan: tras los pisos de 2018 y 2022, ETH rindió menos que BTC a 1 año; SOL más en 2022.
- **ETF extremos** (`analisis/estructura.mjs`): las peores ventanas de 20 días de salidas (≈ −4.000 a −5.600M) fueron
  zona de piso en 3 de 4 episodios (mar-2025 +33% a 90d, feb-2026 +18%, jun-2026 +28%), pero en nov-2025 BTC cayó −26%
  a 90 días. Señal de contexto, no de compra por sí sola; lo que cuenta es que las salidas **se achiquen** en el retest.
- **Swing** (`backtest/`): Donchian 30/15 + media 200, cartera 1/3 → Sharpe ~1,28, caída máx. −29% (vs −85% comprar y
  mantener). Sin ventaja: reversión a la media RSI2, trailing ATR, Escenario A genérico (barrida + recuperación, por eso
  quedó informativo), filtro "alts solo si BTC confirma".
- **Vender en rebote chico para recomprar más abajo** (`analisis/vender-rebote.mjs`, BTC debajo de la media de 200 semanas,
  8 episodios desde 2014): vender a +5% y recomprar 5% debajo de la compra salió 35% de los días, pero casi todo en 2022;
  en los otros 6 episodios cerrados ~0% (el precio se fue +30% sin volver). Mantener: 1 año positivo 100%, mediana +121%. No hacerlo.
- **Recuperar el precio realizado** (`analisis/recupera-realizado.mjs`, MVRV vuelve a > 1 tras estar debajo): desde 2014, 10 episodios
  cerrados (4 mercados bajistas): 5 de 10 hicieron después un mínimo nuevo y 6 de 10 cayeron ≥ 25% en los 180 días siguientes, pero
  9 de 10 estaban arriba a 1 año. Rebote de +25% desde el mínimo: 7 de 11 perforaron el mínimo. No confirma piso ni justifica vender.

## Contexto de mercado (actualizar cuando cambie)

Al 24/11/2026: BTC ~60k, −52% desde ATH (124,8k, oct-2025), debajo de la media de 200 semanas (~68,3k), MVRV ~1,13,
Fear & Greed 11. Estructura bajista diaria/semanal (máximos y mínimos decrecientes desde 87,4k). Mínimo 55.130 (21/11),
que barrió el piso de junio-2026 (57,8–60k). Rebote rechazado en 64.600 (23/11).

**3/12/2026:** caída de 59,6k a **50.855** (−15% en el día) → **nuevo mínimo del ciclo**, perdió 55.130 y la zona del
retest (invalidada). Precio sobre el precio realizado (~52,5k, MVRV ~1). Radar: BTC ACUMULAR ESCALONADO (valuación 9/9,
demanda −3); ETH y SOL ACUMULAR DE A POCO. Flujos (`analisis/flujos.mjs`): OI Binance +16% en la caída (apalancamiento sin
limpiar), retail long/short ~4, top traders bajando longs, ballenas spot con venta neta todo el día, prima Coinbase −0,24%,
funding apenas negativo. ETF: peor ventana de 20 días de la historia (−6,4B al 27/11), primera entrada el 2/12 (+190M).
Niveles: resistencias 53,1k (23,6% de la caída) / 54,4k / **55,1–55,5k** (mínimo perdido + 50%) / 57,8–58,8k;
soportes 50,9k / 49,5k / **47,3k (MVRV 0,9)** / **42k (MVRV 0,8)**.

**4/12/2026:** nuevo mínimo intradía **50.100** (barrió 50.855), rebote a ~52k. Vela semanal −13% con el mayor volumen
del año. Ballenas spot (Binance, BD terminal): 3/12 venta neta −4.085 BTC (la peor de 30 días) y 4/12 −931; desde el 20/11
venta neta en todas las zonas de 50k a 58k, sin zona de acumulación. Perp: −28k BTC neto el 3/12; el 4/12 compras grandes
en perp a 50,4–51k con OI +1,9% y retail L/S ~4 → longs nuevos, no limpieza. ETF 3/12 −716M (20d −6,6B, récord). Prima
Coinbase −0,15/−0,19% (empeorando). Funding positivo chico. Valuación 9/9, MVRV 1,00 (precio = precio realizado).
`config.json` al 4/12: retest = vuelta a 50,1–52,5k con piso y cierre > 51.000 (invalida cierre < 50.100); Escenario B
ruptura 55.500 / invalidación 50.100; Escenario A barrida ≤ 51.000 recuperando 50.855.
**4/12 ~16:30 ART:** nuevo mínimo **48.900**, BTC 49,4k (−3,8% en el día), **debajo del precio realizado (~52,6k), MVRV 0,94**,
−60% desde ATH, Fear & Greed 6. Rebote 4/12 rechazado en 52,7k (50% de la pierna). OI +1,8% en la caída, retail L/S 4,3,
ballenas spot −1.454 BTC en 24 h y perp −9,7k en 6 h, prima Coinbase −0,16%, funding positivo chico. Sin capitulación de
apalancamiento todavía. Si cierra < 50.100 se invalida el retest y el Escenario B de `config.json` (rehacer niveles).
**4/12 ~18:00 ART:** nuevo mínimo **47.500** (17 h, volumen 2,7x), BTC ~48,7k, MVRV 0,93, −61% desde ATH. El límite
47.300 **no se llenó por 200 USD**. OI 122,7k (+2,1% en la pierna 54,3k→47,5k, casi sin bajar en el mínimo), retail L/S 4,3,
ballenas spot −2.302 BTC en 24 h / perp −10,9k en 6 h, prima Coinbase −0,30% (la peor de la serie). ETH mín. 1.480 (3/12),
~1.535; SOL mín. 60,4, ~62,3. Lectura: sin capitulación, no comprar a mercado; mantener límites.
**4/12 ~20:15 ART (vela diaria sin cerrar):** derrumbe a **44.800** (19 h, vol 2,6x), BTC ~45,4k, MVRV 0,87 (precio realizado
~52,2k; MVRV 0,8 ≈ 41,8k), media 200 semanas ~68,8k (0,66x), −64% desde ATH, F&G 6. Pierna 53.638→44.800 (−16,5%), Fibo
23,6% 46.886 / 38,2% 48.176 / 50% 49.219. ETH mín. 1.351, SOL mín. 53. **Primer lavado parcial:** OI 124,2k → 120,3k (−3%)
y retail L/S 4,3 → 3,85 en la última hora, pero las ballenas spot vendieron en todas las zonas de 44k a 53k (48 h), sin
absorción en el mínimo; perp −17k BTC en 6 h. Prima Coinbase −0,23%, ETF 20d −6,2/−6,6B. Radar: BTC ACUMULAR ESCALONADO
(9/9, demanda −4), ETH ACUMULAR DE A POCO, SOL ACUMULAR; bloqueos "cuchillo cayendo" y Nasdaq −2,4%. Retest 50,1–52,5k y
Escenario B invalidados → `config.json` rehecho: retest 44,8–47,3k (cierre > 45.500), B ruptura 50.100 / invalidación 44.800.
**4/12 ~20:15 ART:** mecha a **42.000 justo** (20:05, 5.125 BTC en 5 min) y rebote a ~44,5k. ETH mín. 1.300, SOL mín. 52.
OI 124,2k → 117,8k (−5%, lavado más grande pero no total), retail L/S 3,83, ballenas spot −2.828 BTC en 6 h y perp −25k
(venta 217 BTC @ 43.000), prima Coinbase −0,29%. `config.json`: retest 42–44,8k (cierre > 43.000, invalida < 42.000),
B ruptura 50.100 / invalidación 42.000, A barrida ≤ 42.500 recuperando 42.000. Límite BTC 42.000: **no se llenó** (BingX mín. 42.000 exacto); propuesta: recargarlo en 42.400.
**Cierre diario 4/12:** O 52.853 / mín. 42.000 / **C 45.500** (−14%, mecha abajo de 3.500 = 30% del rango; cerró sobre 44.800).
23:25 ART: BTC ~44,0k (mín. 5/12 43.060), MVRV 0,84, F&G 9. **Lavado de apalancamiento:** OI 124,2k → 115,1k (−7%),
retail L/S 4,3 → 3,06; prima Coinbase −0,29% → −0,16%; ballenas spot −5.042 BTC en 24 h, último bloque 2 h +46 (primer
no negativo desde la caída). Funding positivo chico, ETF 4/12 parcial −7M. Retest 42–44,8k: precio en zona, 0–1 de 3 confirmaciones.
**5/12 ~15:00 ART (vela sin cerrar):** nuevo mínimo del ciclo **40.833** (10 h; perforó 42.000 y MVRV 0,8 ≈ 41,7k un rato),
rebote a ~44,3k (+8,6%, recuperó 39% de la pierna 49.726→40.833; Fibo 38,2% 44.230 / 50% 45.279 / 61,8% 46.329). Vela
diaria con mecha abajo larga. MVRV 0,85, 0,65x media 200 semanas. ETH mín. 1.243 (~1.348), SOL mín. 53 (~56,9, no perdió 52).
OI 113,9k (00h) → 120,1k: **se volvió a cargar** en el rebote; retail L/S 2,99 (bajando desde 4,3), top 2,06. Ballenas spot
−6.122 BTC en 24 h (venta fuerte 07–11 h en la mecha, −1.988), últimas 6 h −186 (casi neutro, sin compra); perp +1.145 en 6 h.
ETF 4/12 −536M (20d −6,7B, récord). Prima Coinbase −0,14%, funding positivo chico. Retest: si cierra > 43.000 es barrida
recuperada (parte de precio OK) pero 0 de 3 confirmaciones → no usar reserva. El usuario **no compró en 42.000**.
**Cierres:** 5/12 C 43.079 (barrida de 42.000 recuperada) · 6/12 C 46.429 (+7,8%). Semana 30/11 C 46.429 (−23%, vol 24,7B, récord).
**7/12 ~10:20 ART:** rebote a **48.767** (máx. de la pierna 40.833→48.767; Fibo 38,2% 45.736 / 50% 44.800 / 61,8% 43.864),
BTC ~46,6k, MVRV 0,90 (precio realizado ~51,7k; MVRV 0,8 ≈ 41,4k), 0,68x media 200 semanas, F&G 6. Rechazado debajo de 50.100
(mínimo perdido) y de 51.232 (23,6% de la pierna 84,9k→40,8k). **Primer giro de flujos:** retail L/S 4,3 → **1,74**, top 1,62;
OI ~112k (−10% desde 124,2k) y quieto en el rebote; funding **negativo** (−0,009% / próximo −0,005%); prima Coinbase −0,29% →
**−0,07/−0,08%**; ballenas spot **+486 BTC en 24 h** (primer neto positivo desde la caída; compra 03–07 h a 48k, venta −322 en
la bajada 07–11 h); perp: compras grandes a 47–48k sin subir OI (cierre de shorts). ETF 20d −6,7B (récord), 7/12 sin dato.
ETH ~1.460 (mín. 1.243), SOL ~61,4 (mín. 52). Radar: BTC ACUMULAR ESCALONADO (9/9, demanda −3), ETH ACUMULAR DE A POCO, SOL
ACUMULAR; retest ATENTO (precio OK, 0 de 3: prima y funding 3d todavía no alcanzan, ETF sin días). FOMC 9/12.
`config.json`: mínimo del ciclo e invalidación del retest y Escenario B → 40.833.
**9/12 ~10:45 ART (día de FOMC):** BTC **49.680** (máx. 49.900), primera secuencia de mínimos diarios crecientes desde la caída
(40.833 → 42.939 → 45.868 → 46.191 → 46.831) y rompió el máximo del rebote 48.767. Cierres 7/12 47.428 · 8/12 47.328.
Pierna 40.833→49.900: Fibo 38,2% 46.436 / 50% 45.367 / 61,8% 44.297. Resistencias 50.100 (mínimo perdido, ruptura del
Escenario B) / ~51,2k (precio realizado, MVRV 0,97, y 23,6% de la pierna grande 51.232) / 53,6k / 55,1–55,5k; media 20d 56,2k.
Flujos: OI ~111k **quieto** con +4,3% (suba sin apalancamiento nuevo), retail L/S **1,61** (desde 4,3), top 1,56, funding ~0,
prima Coinbase −0,02% ahora (prom. 3d −0,079%), ballenas spot **+613 BTC en 24 h / +261 en 6 h** (segunda vez seguida neto
positivo), perp +3,6k en 6 h sin subir OI (cierre de shorts). ETF 7/12 +214M y 8/12 +418M (2 días de entradas; 20d −5,4B
desde −6,7B). ETH ~1.478, SOL ~62,3. Radar: BTC ACUMULAR ESCALONADO (9/9, demanda −2), ETH y SOL ACUMULAR; **retest USAR
RESERVA** (piso 42.939 el 6/12, cierre > 43.000, ETF y funding OK; prima 3d no), pero el precio ya está 5k arriba de la zona.
Límites propuestos 44.000 / 41.500: no pudieron llenarse (mínimo desde el 7/12: 45.868).
**16/12 ~14:50 ART (vela sin cerrar):** el rebote murió en **51.100** (9/12, mecha arriba; cerró 50.433 y al día siguiente
46.920 = rechazo en precio realizado / 23,6% de la pierna grande). Después: perdió el mínimo creciente 45.649 (11/12) y bajó a
**42.547** (16/12 13 h), BTC ~43,0k. Pierna 40.833→51.100: 61,8% 44.755 / 78,6% 43.030 → retest del mínimo del ciclo en curso.
Cierres 14/12 45.740 · 15/12 44.306. Medias diarias 20 51,5k / 50 63,0k / 200 69,5k. MVRV 0,85 (precio realizado ~50,6k;
MVRV 0,8 ≈ 40,5k), 0,62x media 200 semanas (~69,4k), −65,5% desde ATH, F&G 6. **Flujos se dieron vuelta otra vez:** OI 108,4k →
116,3k (+7,3% en la caída: longs nuevos), retail L/S 2,37 → 3,11, top 2,24, funding positivo chico, prima Coinbase **−0,155%**
(15/12, la peor desde el 4/12), ballenas spot −1.334 BTC en 24 h / −832 en 6 h (venta en 6 de 6 bloques). ETF: 3 días de entradas
(7–9/12, +809M) y luego 10/12 −41 · 11/12 −197 · 14/12 −289 · 15/12 −251 (20d −5,0B). Radar: BTC ACUMULAR ESCALONADO (9/9,
demanda −2), ETH ACUMULAR DE A POCO, SOL ACUMULAR; retest ATENTO (precio OK si cierra > 43.000; 0 de 3 confirmaciones).
El límite propuesto de 44.000 tocó precio el 15 y 16/12 (si estaba cargado, se llenó: confirmar con el usuario).
**30/12 ~22:15 ART (vela del 31 sin cerrar):** BTC **51.500** (máx. 51.692), +26% desde 40.833. Mínimos crecientes 40.833 (5/12) → 42.507
(16/12) → 44.468 (21/12) → 47.676 (28/12). Probando el techo **51.100** (rechazo del 9/12); cierre 30/12 50.000. Todavía sin
cierre diario arriba. Medias 20 47,5k / 50 53,6k / 200 68,1k; RSI 72. MVRV ~1,04 (precio realizado ~49,3k), 0,75x media 200
semanas (~68,6k), F&G 19. Resistencias 53,6k (media 50) / 55,1–55,5k / 56,3k (38,2%); soportes 50k / 47,7k / 44,5k / 42,5k.
ETF: 5 días +442M (24/12 +282, 28/12 +148), 20d ~−1,2/−1,6B (desde −6,7B). Ballenas spot: 14–23/12 −4.026 BTC, 24–30/12
**+2.666**; el 30/12 +1.303 (casi todo en 4 h de la suba) y perp +11.879 (igual que el 9/12: spot +1.008, perp +11.992, y al día
siguiente −7%). OI 117,0k → 120,6k en la suba, retail L/S 1,94 → 1,37, funding 0,01%, prima Coinbase −0,09% (EE.UU. no acompaña).
Macro: minutas FOMC 30/12 duras, mercado descuenta suba de tasas el 27/1/2027; Nasdaq −2,5% vs media 200d. Radar: BTC y ETH
ACUMULAR (BTC 8/9, demanda −1), SOL ACUMULAR DE A POCO. Posición: BTC +1,8%, ETH +10,7%, SOL −0,9%, total +3,3% (USD 854 sobre 827).
Lectura: no vender (ver hallazgos); no comprar a mercado contra 51,1–53,6k. Escenario B: ruptura pasa de 50.100 a 51.100.
Sin confirmar con el usuario si los límites 44.000 / 41.500 estaban cargados (el de 44.000 se habría llenado el 15/12).

**Plan del usuario** (autorizó publicar los montos el 3/12/2026). Opera en **BingX, Spot, órdenes Limit** (pares X/USDT).
Plan original: capital USD 1.700, 2/3 BTC y 1/3 alts. **Corregido por el usuario el 7/12/2026:** compró solo 2 escalones
(USD 827) y le queda liquidez de **ARS 270.000** (≈ USDT 152 al dólar cripto 1.774 del 7/12). Capital total ≈ USD 980.

| | Escalón 1 | Escalón 2 | Total | Cantidad | Promedio |
|---|---|---|---|---|---|
| BTC | 300 @ 53.000 | 200 @ 47.310 | USD 500 | ≈0,009888 BTC | ~50.570 |
| ETH | 100 @ 1.600 | 80 @ 1.371 | USD 180 | ≈0,12085 ETH | ~1.489 |
| SOL | 82 @ 69 | 65 @ 55,5 | USD 147 | ≈2,3596 SOL | ~62,3 |

- Alts = USD 327 de ~980 → ya en el máximo de 1/3: **la liquidez restante va a BTC** (no sumar alts salvo que el usuario lo decida).
- Propuesta 7/12 (sin confirmar que esté cargada): pasar ARS a USDT y dejar límites BTC ~75 @ 44.000 y ~75 @ 41.500 (MVRV 0,8).
  Si se llenan las dos: ≈0,0134 BTC, promedio ~48,5k.
- Cuando el usuario diga que se llenó una orden o cambió la liquidez, actualizar esta tabla y commitear.

## Deploy

- Online: **https://radar.revolucionmotos.tech** (login básico: usuario `martin`, contraseña en la variable `RADAR_PASS` de Coolify; no escribirla en el repo).
- Repo público `martinalejandrohakanson29-art/radar` (rama `main`). **Nunca commitear** tokens, contraseñas ni URLs de base de datos (los montos del plan sí, autorizado).
- Coolify 4.x en `http://100.117.232.31:8000` (solo por Tailscale). App uuid `pw06nhhtnjqpa490bi2s1aus`, volumen persistente `/data`.
- Token de API en `.coolify-token` (gitignored, hay que crearlo en cada PC; necesita permiso deploy).
- No hay auto-deploy por push (el panel está cerrado a internet). Después de `git push`:
  `curl -X POST -H "Authorization: Bearer $(cat .coolify-token)" -H "Content-Type: application/json" http://100.117.232.31:8000/api/v1/deploy -d '{"uuid":"pw06nhhtnjqpa490bi2s1aus"}'`
  y luego POST a `/actualizar` para regenerar el reporte con el código nuevo (el reporte guardado no se rehace solo si tiene < 6 h).
- Local: `node radar.mjs` (o `correr-radar.cmd`), reporte en `reporte.html`.

## Cada PC (para que el análisis sea el mismo en cualquier máquina)

1. Node 18+ y `git clone https://github.com/martinalejandrohakanson29-art/radar`. Idealmente clonar también la terminal
   al lado (`../terminal` o `../trading`): de ahí se toman el `.env` y el paquete `pg`. Si el `.env` apunta a
   `localhost:5433` (túnel no levantado), `flujos.mjs` prueba solo con Tailscale `:5050` y sin SSL.
2. **Tailscale prendido**: la base de la terminal (ballenas) solo responde por la IP de Tailscale `100.117.232.31:5050`,
   no por la pública. `flujos.mjs` reintenta solo con la de Tailscale si la URL tiene la pública.
3. Si no está `../terminal`: crear `.env` en este repo (gitignored) con `RADAR_DB_URL=<url de postgres de la terminal>`
   y correr `npm i --no-save pg`.
4. Probar: `node analisis/flujos.mjs` debe mostrar la sección BALLENAS. Sin base, corre igual sin esa parte.
5. Opcional para desplegar: `.coolify-token` (ver Deploy).

## Cómo trabajar acá

- Para analizar el mercado usar la skill **`/analisis-mercado`** (`.claude/skills/analisis-mercado/SKILL.md`).
- Antes de proponer un indicador o regla nueva, **medirla** con un script en `analisis/` (retornos a 1–2 años o por episodios
  independientes) y recién después sumarla al radar. Si no tiene ventaja, se muestra como informativo con 0 puntos.
- Las estadísticas con pocos episodios se reportan como tales ("3 de 4"), nunca como regla.
