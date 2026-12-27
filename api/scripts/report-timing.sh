#!/usr/bin/env bash
L=localhost:5000/api

get_token() {
  curl -s -X POST $L/auth/login -H 'Content-Type: application/json' \
    -d "{\"userNameOrEmail\":\"$1\",\"password\":\"12345678\"}" | jq -r .data.accessToken
}

O=$(get_token organizer)
C=$(get_token customer)
E=$(curl -s $L/events -H "Authorization: Bearer $C" | jq -r '.data[] | select(.name == "Big Test Event") | .uid')
[ -z "$E" ] && { echo "Big Test Event not found. Run yarn db:seed:big first."; exit 1; }

time_it() {
  local label=$1 url=$2
  # the first call warms up, the next three are measured
  curl -s -o /dev/null "$url" -H "Authorization: Bearer $O"
  for i in 1 2 3; do
    curl -s -o /dev/null -w "%{http_code}  %{time_total}s  $label\n" "$url" -H "Authorization: Bearer $O"
  done
}

R="$L/reports/events/$E"
time_it "sales, 2027-01-01 to 2027-06-01" "$R/sales?from=2027-01-01&to=2027-06-01"
time_it "bookings, first page" "$R/bookings?from=2027-01-01&to=2027-06-01&pageSize=20"
time_it "bookings, email search" "$R/bookings?from=2027-01-01&to=2027-06-01&pageSize=20&email=customer-123"
time_it "bookings, cancelled only" "$R/bookings?from=2027-01-01&to=2027-06-01&pageSize=20&status=CANCELLED"

CURSOR=$(curl -s "$R/bookings?from=2027-01-01&to=2027-06-01&pageSize=100" -H "Authorization: Bearer $O" | jq -r .data.nextCursor)
time_it "bookings, next page by cursor" "$R/bookings?from=2027-01-01&to=2027-06-01&pageSize=100&cursor=$CURSOR"
