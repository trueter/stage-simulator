#!/bin/sh
# Builds the scene and takes the pictures: ./run.sh [simple|full]
# After that:
#   ./run.sh speed       measures the speed at several quality levels
#   ./run.sh live        shows live light data (Art-Net or sACN) and stays open
#   ./run.sh live-test   measures the speed with a moving test signal
# UNREAL=<path to UnrealEditor> if the engine is not in the usual place.
here=$(cd "$(dirname "$0")" && pwd)
mode=${1:-simple}
script=build result=report
case $mode in
  speed) script=speed result=speed ;;
  live | live-test) script=live result=live ;;
esac
editor=${UNREAL:-"/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"}
[ -x "$editor" ] || { echo "Unreal Editor not found: $editor"; exit 1; }
[ "$mode" = full ] && config=-CustomConfig=full || config=
out="$here/Saved/StageTest/$mode"
if [ "$script" = live ]; then # the helper that receives the light data, and for the test one that sends some
  mkdir -p "$out"
  bridge="$here/../../bridge" node=node
  command -v mise >/dev/null && node="mise exec -- node"
  cd "$bridge" || exit 1
  $node bridge.ts afrikaburn-2027 why-not >"$out/bridge.log" 2>&1 &
  helpers=$!
  if [ "$mode" = live-test ]; then
    $node fake-madmapper.ts "${STAGE_SIGNAL:-artnet}" afrikaburn-2027 why-not >"$out/signal.log" 2>&1 &
    helpers="$helpers $!"
  fi
  trap 'kill $helpers 2>/dev/null' EXIT
  trap 'exit 1' INT TERM
fi
STAGE_MODE=$mode "$editor" "$here/StageTest.uproject" $config -ExecutePythonScript="$here/Scripts/$script.py" -nosplash
[ "$mode" = live ] || cat "$out/$result.json"
