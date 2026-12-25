#!/usr/bin/env bash
# 예약 작업이 실패하면 저장소 주인에게 알리고, 다시 되면 닫습니다. GitHub Actions 에서만 씁니다.
#   alert.sh fail "제목" ["할 일 안내"]   → 열린 이슈가 없으면 만들고(주인에게 배정), 있으면 하루 한 번만 덧붙임
#   alert.sh ok   "제목"                 → 열린 이슈가 있으면 닫음
# 필요: GH_TOKEN(issues: write). 선택: NTFY_URL(휴대폰 알림 주소, 저장소 비밀값). 알림에는 제목만 넣고 비밀값·개인정보는 넣지 않습니다.
set -euo pipefail
mode=$1 title=$2 hint=${3:-}
repo=$GITHUB_REPOSITORY
run="$GITHUB_SERVER_URL/$repo/actions/runs/$GITHUB_RUN_ID"

phone() { # 휴대폰 알림이 안 돼도 이슈는 남으므로 작업을 멈추지 않음. 주소는 로그에 남기지 않음
  [ -n "${NTFY_URL:-}" ] || return 0
  curl -fsS -m 15 -o /dev/null -d "매일 성경: $1" "$NTFY_URL" 2>/dev/null || echo "휴대폰 알림을 보내지 못했습니다"
}

# 공개 저장소라 누구나 이슈를 쓸 수 있으므로, 이 작업이 만든 것만 봅니다
found=$(TITLE="$title" gh api "repos/$repo/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100" \
  --jq '[.[] | select(.pull_request == null and .title == env.TITLE)][0] // empty | "\(.number) \(.updated_at | fromdateiso8601)"')
n=${found%% *} at=${found##* }

if [ "$mode" = ok ]; then
  [ -n "$n" ] || exit 0
  gh api "repos/$repo/issues/$n/comments" -f body="다시 정상입니다: $run" --silent
  gh api -X PATCH "repos/$repo/issues/$n" -f state=closed --silent
  phone "$title → 다시 정상입니다"
  exit 0
fi

body="실패한 실행: $run"
[ -z "$hint" ] || body="$hint"$'\n\n'"$body"
if [ -z "$n" ]; then
  gh api "repos/$repo/issues" -f title="$title" -f body="$body" -f "assignees[]=$GITHUB_REPOSITORY_OWNER" --silent
elif [ $(( $(date +%s) - at )) -ge 72000 ]; then # 20시간
  gh api "repos/$repo/issues/$n/comments" -f body="아직 실패하고 있습니다. $run" --silent
else
  exit 0
fi
phone "$title"
