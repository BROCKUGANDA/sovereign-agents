#!/bin/bash
BASE=http://localhost:3000
check() {
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 25 "$BASE$1")
  printf "%-45s %s\n" "$1" "$code"
}
echo "=== PAGES ==="
for p in / /explore /compare /marketplace /marketplace/ls-1 /agents/ag-atlas /collections /collections/cl-1 /creators/cr-aria /dashboard /dashboard/favorites /dashboard/watchlist /dashboard/notifications /dashboard/settings /dashboard/earnings /dashboard/licenses /dashboard/activity /admin /admin/moderation /admin/users /admin/audit /admin/operations /metaverse /metaverse/destinations /metaverse/deployments /studio /studio/ag-atlas /docs /scan /create /create/identity /nonexistent-page; do check "$p"; done
echo "=== APIs ==="
for a in "/api/health" "/api/search?q=atlas" "/api/metrics" "/api/reviews?agentId=ag-atlas" "/api/questions?agentId=ag-atlas" "/api/offers?listingId=ls-1" "/api/watchlist?ids=ls-1,ls-2" "/api/feature-flags" "/api/moderation" "/api/announcements" "/api/apikeys" "/api/agents" "/api/marketplace/listings" "/api/activity" "/api/notifications" "/api/openapi" "/api/analytics" "/api/platforms" "/api/licenses" "/robots.txt" "/sitemap.xml" "/manifest.webmanifest" "/.well-known/security.txt" "/api/export?type=activity" "/api/export?type=audit"; do check "$a"; done
