#!/usr/bin/env bash
# 이번에 유튜브가 안 됐을 때, 오래 이어진 실패인지 봅니다. 교회 일정 작업(church-events.yml)에서만 씁니다.
# 유튜브는 가끔 몇 시간씩 503 을 주다가 저절로 풀립니다. 그때마다 실패로 끝내면 깃허브가 매번 오류 메일을 보내므로,
# 지난 3번도 모두 안 됐을 때(이번까지 4번, 보통 하루쯤)만 실패로 끝냅니다. 그 전에는 경고만 남깁니다.
# 지난 실행에서 유튜브가 안 됐는지는 「유튜브 실패 표시」 단계가 돌았는지로 압니다 (됐으면 건너뜀 = skipped).
set -euo pipefail
repo=$GITHUB_REPOSITORY before=3 failed=0
runs=$(gh api "repos/$repo/actions/workflows/church-events.yml/runs?status=completed&per_page=$before" --jq '.workflow_runs[].id')
for id in $runs; do
  step=$(gh api "repos/$repo/actions/runs/$id/jobs" --jq '[.jobs[].steps[] | select(.name == "유튜브 실패 표시") | .conclusion][0] // ""')
  case "$step" in success | failure) failed=$((failed + 1)) ;; *) break ;; esac
done
if [ "$failed" -ge "$before" ]; then
  echo "::error::설교 영상을 $((failed + 1))번 이어서 받지 못했습니다. 유튜브 주소나 채널이 바뀌었는지 봐 주세요."
  exit 1
fi
echo "::warning::이번에는 설교 영상을 받지 못했습니다. 지난번에 받은 영상이 그대로 나오고, 다음 실행에서 다시 받습니다."
