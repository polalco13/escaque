# Escaque

Entrenador de ajedrez personal: test de nivel, puzzles con rating, partidas contra Stockfish con análisis y un panel con tu Elo estimado.

```bash
npm install
npm run dev     # app en local
npm test        # tests de la lógica (rating y análisis)
npm run build
```

## Cómo funciona

- **Nivel:** Glicko-2 por separado para puzzles y partidas; el Elo estimado es la media ponderada por la fiabilidad de cada uno (`src/lib/rating.ts`, `src/lib/store.ts`).
- **Motor:** Stockfish 19 lite single-thread (WASM) en un Web Worker (`public/stockfish/`, `src/lib/engine.ts`). Niveles 1–5 con Skill Level, profundidad y jugadas al azar; 6–10 con `UCI_Elo`.
- **Análisis:** fórmulas públicas de Lichess de probabilidad de ganar y precisión (`src/lib/analysis.ts`).
- **Puzzles:** 3.600 puzzles de la [base de datos de Lichess](https://database.lichess.org/#puzzles) (CC0), 150 por franja de 100 puntos entre 400 y 2.700 (`public/puzzles.json`).
- **Datos:** todo en `localStorage` (`ajedrez:v1`).

## Licencias de terceros

- Stockfish: GPL-3.0.
- Puzzles de Lichess: CC0.
