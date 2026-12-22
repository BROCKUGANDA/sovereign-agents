#!/bin/bash
# Sweep key routes at desktop + mobile viewports, report errors and content depth
ROUTES=("/" "/explore" "/marketplace" "/compare" "/dashboard" "/create" "/studio" "/admin" "/metaverse" "/docs" "/scan" "/collections")
VP=("1440x900" "768x1024" "390x844")

agent-browser set viewport 1440 900 >/dev/null 2>&1
for r in "${ROUTES[@]}"; do
  agent-browser open "http://127.0.0.1:3000$r" >/dev/null 2>&1
  agent-browser wait --load networkidle >/dev/null 2>&1
  ERRS=$(agent-browser errors --json 2>/dev/null | head -c 300)
  INFO=$(agent-browser eval "JSON.stringify({h:document.documentElement.scrollHeight, t:(document.querySelector('main')||document.body).innerText.length, nav:!!document.querySelector('nav')})" 2>/dev/null | tail -1)
  echo "DESKTOP $r -> $INFO errs=${ERRS:0:120}"
done

agent-browser set viewport 390 844 >/dev/null 2>&1
for r in "/" "/explore" "/marketplace" "/dashboard"; do
  agent-browser open "http://127.0.0.1:3000$r" >/dev/null 2>&1
  agent-browser wait --load networkidle >/dev/null 2>&1
  INFO=$(agent-browser eval "JSON.stringify({h:document.documentElement.scrollHeight, t:(document.querySelector('main')||document.body).innerText.length, overflowX:document.documentElement.scrollWidth>document.documentElement.clientWidth})" 2>/dev/null | tail -1)
  echo "MOBILE $r -> $INFO"
done

agent-browser set viewport 768 1024 >/dev/null 2>&1
for r in "/" "/dashboard" "/studio"; do
  agent-browser open "http://127.0.0.1:3000$r" >/dev/null 2>&1
  agent-browser wait --load networkidle >/dev/null 2>&1
  INFO=$(agent-browser eval "JSON.stringify({h:document.documentElement.scrollHeight, t:(document.querySelector('main')||document.body).innerText.length, overflowX:document.documentElement.scrollWidth>document.documentElement.clientWidth})" 2>/dev/null | tail -1)
  echo "TABLET $r -> $INFO"
done
