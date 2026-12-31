#!/bin/sh
# 한 번에 만들기: 러브와 나의 새벽 산책 (Neon Tubes, 세로 1080x1920, 30초)
#   sh src/build.sh              네온 한글, 러브 포즈, 내레이션(edge-tts) + 음성 확인, 소리 신호, 음악 + 효과음, 그림, 마스터링, 글자 확인, 포스터
#   WORKERS=3 sh src/build.sh    그림 그리는 일꾼 수 (기본 2)
# 필요한 것: Lemo-Opuscar 라이브러리 (LIB, core + voice 묶음), ffmpeg 7 이상과 ffprobe (PATH에, 또는 FFBIN=폴더), 인터넷 (edge-tts 목소리).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)                  # .../love-coffee-walk/src
FILM=$(cd "$HERE/.." && pwd)                          # .../love-coffee-walk
LIB=${LIB:-/root/lemo-opuscar}
export LIB
[ -f "$LIB/core/render/video.mjs" ] || { echo "LIB를 Lemo-Opuscar 라이브러리 폴더로 지정해 주세요"; exit 1; }
[ -z "$FFBIN" ] || PATH="$FFBIN:$PATH"
PY=${PY:-"$LIB/.venv/bin/python"}
NAME=love-coffee-walk
WORKERS=${WORKERS:-2}
cd "$LIB"
mkdir -p "$HERE/out" "$HERE/fonts/src"

# 글꼴 (git에 넣지 않음): 네온 한글을 손으로 놓을 때 밑그림으로 쓴 Noto Sans KR 가변 글꼴 (OFL), glyph_check.py에서만 쓴다
[ -f "$HERE/fonts/src/NotoSansKR-VF.ttf" ] || curl -sfL -o "$HERE/fonts/src/NotoSansKR-VF.ttf" "https://raw.githubusercontent.com/google/fonts/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf"

# 네온 한글 -> glyphs.json, 러브 포즈 -> art.json (둘 다 같은 입력이면 같은 결과)
"$PY" "$HERE/tools/glyphs_build.py"
"$PY" "$HERE/tools/art.py"

# 내레이션 4줄 (edge-tts, 받아 둔 것은 다시 받지 않음) + 음성 인식으로 대본과 같은지 확인
SSL_CERT_FILE=${SSL_CERT_FILE:-/root/.ccr/ca-bundle.crt} "$PY" "$HERE/tools/tts_edge.py" "$HERE/voice/lines.json" "$HERE/voice/out"
"$PY" core/tts/asr_check.py "$HERE/voice/lines.json" "$HERE/voice/out" --lang ko --model small

# 그림에서 소리 신호, 음악 + 효과음 + 목소리, 모든 장면, -14 LUFS로 마스터링
node core/render/events.mjs "$HERE"
"$PY" "$HERE/audio.py"
node core/render/video.mjs "$HERE" --size 1080x1920 --fps 30 --workers "$WORKERS" --out "$HERE/out/video.mp4"
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/mix.wav" "$FILM/$NAME.mp4" 30 1

# 확인과 포스터 (커피 간판 앞에서 킁킁)
node core/render/readcheck.mjs "$HERE" --size 1080x1920 > "$HERE/out/readcheck.txt" && echo "readcheck ok" || { tail -20 "$HERE/out/readcheck.txt"; exit 1; }
ffmpeg -v error -y -ss 15.4 -i "$FILM/$NAME.mp4" -frames:v 1 -q:v 2 "$FILM/poster.jpg"
echo "done: $FILM/$NAME.mp4"
