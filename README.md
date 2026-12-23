# Escaque

[![CI](https://github.com/polalco13/escaque/actions/workflows/ci.yml/badge.svg)](https://github.com/polalco13/escaque/actions/workflows/ci.yml)

A personal chess trainer that always tells you your level. It estimates your Elo from rated puzzles and games against Stockfish, shows what you need for the next band, and puts your friends' Lichess and Chess.com ratings next to yours.

**Live:** [escaque.pol-alcoverro.workers.dev](https://escaque.pol-alcoverro.workers.dev) (the interface is in Spanish)

![Opening library explorer: the Italian Game with Black's replies, arrows and verdicts](docs/screenshot.png)

## What it does

- **Level test.** 15 adaptive puzzles give you a starting Elo in about ten minutes.
- **Play and review.** Games against Stockfish at ten strengths, then a move-by-move analysis with accuracy and mistakes.
- **Tactics that teach.** 3,600 rated puzzles, a review queue of the ones you failed and of the mistakes from your own games, hints and practice by theme, plus a three-minute Puzzle Rush.
- **Openings.** A library of 15 openings and about 90 lines with traps and refutations, an explorer with arrows, practice against an opponent that plays like a 800, 1200 or 1600 player, and spaced repetition for your repertoire.
- **Endgames.** Basic mates, king and pawn, Lucena and Philidor against Stockfish.
- **Friends.** Import real games from Lichess and Chess.com, see where you lose them, and compare ratings head to head.
- **Works like an app.** Installable as a PWA, thumb-friendly board, and progress synced across devices without accounts.

## How it works

- **Rating.** Separate Glicko-2 ratings for puzzles and games. The overall Elo is their mean weighted by the inverse of each variance ([`src/lib/rating.ts`](src/lib/rating.ts)).
- **Engine.** Stockfish 19 lite, single-threaded WASM, in a Web Worker ([`src/lib/engine.ts`](src/lib/engine.ts)). Levels 1–5 use Skill Level, depth and random moves; 6–10 use `UCI_Elo`. All in-app explanations come from the engine, with no generative AI.
- **Analysis.** Lichess's public formulas for win probability and accuracy ([`src/lib/analysis.ts`](src/lib/analysis.ts)).
- **Openings.** Annotated PGN merged into a move tree, with every line checked against Stockfish in a test (`ENGINE=1 npx vitest run src/lib/library.engine.test.ts`).
- **Sync without accounts.** A random 128-bit code identifies your progress, and `/#sync=<code>` opens it on another device. A Cloudflare Worker stores one compressed JSON per code in D1, keyed by the code's SHA-256 hash, with versioned conditional writes. When two devices collide, the client merges both states and retries ([`worker/index.ts`](worker/index.ts), [`src/lib/merge.ts`](src/lib/merge.ts)).

## Stack

React 19 · TypeScript · Vite · chess.js · react-chessboard · Stockfish (WASM) · Cloudflare Workers + D1 · Vitest

## Run it locally

```bash
npm install
npm run dev     # app + API + local D1 (Cloudflare Vite plugin)
npm test        # rating, analysis, platforms and merge logic
npm run deploy  # build + wrangler deploy
```

## License

GPL-3.0, see [LICENSE](LICENSE).

Third-party content: [Stockfish](https://stockfishchess.org) (GPL-3.0) and puzzles from the [Lichess database](https://database.lichess.org/#puzzles) (CC0), 150 per 100-point band between 400 and 2,700.
