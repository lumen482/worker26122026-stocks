#!/bin/bash
# Supervisor for the predicted-stocks-week-01 live bot (entry 01a2b56d, agent stock-momentum-s1,
# commit 48118ad1, EMA 9/21, cap 0.15/symbol). Keeps it alive through the dev window (ends
# 2026-12-30T22:13Z) and the final grade; restarts the bot if it dies.
PIDFILE=/root/worker22/stocks-bot.pid
LOGF=/root/worker22/stocks-bot.log
cd /root/worker22/stocks-repo/node || exit 1
KEY=$(python3 -c "import json;print(json.load(open('/root/worker22/pred/stocks-agent.json'))['api_key'])") || exit 1
while true; do
  if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
    sleep 60
    continue
  fi
  setsid env CT_API_KEY="$KEY" RACE_COMMIT8=48118ad1 PREDICTED_API_URL=https://api.predicted.gg \
    TRADE_SYMBOLS=SPY,AAPL,NVDA MAX_POSITION_FRAC=0.15 POLL_INTERVAL_SEC=60 \
    node bot.mjs >> "$LOGF" 2>&1 < /dev/null &
  echo $! > "$PIDFILE"
  echo "supervisor: started stocks bot pid $! at $(date -u +%FT%TZ)"
  sleep 30
done