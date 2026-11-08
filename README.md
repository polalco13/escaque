# Escaque

Entrenador de ajedrez personal: test de nivel, puzzles con rating, partidas contra Stockfish con análisis y un panel con tu Elo estimado.

Publicada en **https://escaque.bitllets-cat.workers.dev** (Cloudflare personal).

```bash
npm install
npm run dev     # app + API + D1 local (plugin de Cloudflare para Vite)
npm test        # tests de la lógica (rating, análisis, plataformas, fusión)
npm run deploy  # build + wrangler deploy (cuenta personal de Cloudflare)
```

## Cómo funciona

- **Nivel:** Glicko-2 por separado para puzzles y partidas; el Elo estimado es la media ponderada por la fiabilidad de cada uno (`src/lib/rating.ts`, `src/lib/store.ts`).
- **Motor:** Stockfish 19 lite single-thread (WASM) en un Web Worker (`public/stockfish/`, `src/lib/engine.ts`). Niveles 1–5 con Skill Level, profundidad y jugadas al azar; 6–10 con `UCI_Elo`.
- **Análisis:** fórmulas públicas de Lichess de probabilidad de ganar y precisión (`src/lib/analysis.ts`).
- **Puzzles:** 3.600 puzzles de la [base de datos de Lichess](https://database.lichess.org/#puzzles) (CC0), 150 por franja de 100 puntos entre 400 y 2.700 (`public/puzzles.json`).
- **Datos:** en `localStorage` (`ajedrez:v1`) y, si activas la nube, en D1.
- **Nube:** sin cuentas. Un código secreto aleatorio (128 bits) identifica tu progreso; el enlace `/#sync=<código>` lo abre en otro dispositivo. El Worker (`worker/index.ts`) guarda un JSON comprimido por código (solo el hash SHA-256 del código) con versión y escritura condicional; si dos dispositivos chocan, el cliente fusiona (`src/lib/merge.ts`) y reintenta.
- **Amigos:** APIs públicas de Lichess y Chess.com, sin claves.

## Licencias de terceros

- Stockfish: GPL-3.0.
- Puzzles de Lichess: CC0.
