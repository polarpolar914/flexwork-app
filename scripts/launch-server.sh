#!/bin/sh
# 로그인 시 launchd(~/Library/LaunchAgents/com.ljh.flexwork-server.plist)가 호출한다.
# launchd는 셸 프로필을 읽지 않아 PATH가 /usr/bin:/bin 뿐이다. node를 직접 찾아 넣어야 한다.
set -eu
cd "$(dirname "$0")/.."

# nvm을 주로 쓰므로 가장 높은 버전을 고르고, nvm이 없거나 지워졌으면 homebrew로 떨어진다.
# 버전 디렉터리를 고정하지 않는 이유: node를 올리면 경로가 바뀌어 에이전트가 조용히 죽는다.
NVM_BIN=$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -V | tail -1 || true)
PATH="${NVM_BIN:+$NVM_BIN:}/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
export PATH

command -v node >/dev/null || { echo "node를 찾을 수 없습니다 (PATH=$PATH)" >&2; exit 1; }
echo "$(date '+%F %T') node $(node -v) / $(pwd) 에서 서버 시작" >&2

# 프로덕션 모드. .next 빌드가 없으면 먼저 만든다(레포를 새로 받았을 때 대비).
[ -d .next ] || npm run build >&2
exec npm run start
