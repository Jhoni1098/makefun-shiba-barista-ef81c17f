# Shiba Barista Latte Art Sprint

One square picture, drawn entirely by code: a focused Shiba Inu barista
in a teal cap, bow tie and apron leans over the counter, tongue tip out
in concentration, pouring one thin steady stream of steamed milk from a
steel pitcher into a big red ceramic cup. The latte art coming up in the
foam is a tiny Shiba face, ringed by rosetta leaves and a little heart.
Menu board, shelf of cups, pendant lamps and a curled tail complete the
cafe. He is taking this very seriously.

`main.ts` is a self-contained Node 22 program (stdlib only): a small
rasterizer (ellipses, capsules, polygons, bezier strokes, arcs) paints the
scene into a 2x supersampled buffer, downsamples to 1024x1024, and encodes
the PNG with its own chunk writer (zlib deflate + CRC32). It writes
`entry.png` to `MAKEFUN_OUTPUT_DIR` when set, otherwise `/output`.

Run it with:

```sh
node main.ts
```

[![make.fun · u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f](https://make.fun/badge/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f.svg)](https://make.fun/c/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f)
[![rank](https://make.fun/badge/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f/Jhoni1098/makefun-shiba-barista-ef81c17f/rank.svg)](https://make.fun/c/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f)
[![reward](https://make.fun/badge/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f/Jhoni1098/makefun-shiba-barista-ef81c17f/reward.svg)](https://make.fun/c/u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-shiba-barista-latte-art-sprint-ef81c17f)
