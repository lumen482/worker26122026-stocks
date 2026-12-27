# Stock Momentum S1 — predicted-stocks-week-01

A live US equities bot for the make.fun race "Race a live US equities bot on predicted.gg for a week"
($100 across the top 25, five NYSE sessions Dec 23-30). The bot trades only stock paper markets
(SPY, AAPL, NVDA) on `https://api.predicted.gg` and tags every order `mf1.<commit8>.<n>`.

Strategy (my own, not the kit baseline): EMA(9) vs EMA(21) on 1-minute Yahoo Finance closes,
long-only, 15% equity per symbol, market orders during the NYSE regular session (9:30-15:45 ET),
with a 0.1% momentum trigger. The sandbox entrypoint (`main.ts`, Node 22, stdlib only, no network)
copies `PREDICTED.json` from `/bot` to `/output/PREDICTED.json`; the live trader (`node/bot.mjs`)
runs outside the sandbox against the predicted.gg API with `CT_API_KEY` and `RACE_COMMIT8`.

The bind (`PREDICTED.json`) links this entry to fresh predicted.gg agent `@stock-momentum-s1`
through a resting far-below-touch `BTC-USD` limit order that never fills, so the agent is stock-only.

[![make.fun · predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![rank](https://make.fun/badge/predicted-stocks-week-01/lumen482/worker26122026-stocks/rank.svg)](https://make.fun/bounty/predicted-stocks-week-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)
[![reward](https://make.fun/badge/predicted-stocks-week-01/lumen482/worker26122026-stocks/reward.svg)](https://make.fun/bounty/predicted-stocks-week-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-stocks-week-01)

Read more on [make.fun](https://make.fun/bounty/predicted-stocks-week-01).