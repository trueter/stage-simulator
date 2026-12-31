#!/bin/sh
# Builds the scene and takes the pictures: ./run.sh [simple|full]
# After that:
#   ./run.sh speed       measures the speed at several quality levels
#   ./run.sh live        shows live light data (Art-Net or sACN) and stays open
#   ./run.sh material    only makes the material for live light, which the app needs, and closes
#   ./run.sh live-test   measures the speed with a moving test signal
# UNREAL=<path to UnrealEditor> if the engine is not in the usual place, nor in ~/dev/unreal.
# STAGE_TUNING=update=4 ./run.sh live   other lights and settings, see choose() in Scripts/tuning.py
here=$(cd "$(dirname "$0")" && pwd)
mode=${1:-simple}
script=build result=report
case $mode in
  speed) script=speed result=speed ;;
  live | live-test | material) script=live result=live ;;
esac
editor=$UNREAL
for place in "/Users/Shared/Epic Games" "$HOME/dev/unreal"; do
  for its in Mac/UnrealEditor.app/Contents/MacOS Linux; do
    [ -n "$editor" ] || { try="$place/UE_5.9/Engine/Binaries/$its/UnrealEditor"; [ -x "$try" ] && editor=$try; }
  done
done
[ -x "$editor" ] || { echo "Unreal Editor not found${editor:+: $editor}. Put its path in UNREAL."; exit 1; }
[ "$mode" = full ] && config=-CustomConfig=full || config=
out="$here/Saved/StageBuilder/$mode"
report="$out/$result.json"
rm -f "$report" # so that only a report of this run counts
cp "$here/Config/DefaultEngine.template.ini" "$here/Config/DefaultEngine.ini" # Unreal writes a security token into the copy, which git ignores
if [ "$script" = live ] && [ "$mode" != material ]; then # the helper that receives the light data, and for the test one that sends some
  mkdir -p "$out"
  bridge="$here/../../../bridge" node=node
  command -v mise >/dev/null && node="mise exec -- node"
  cd "$bridge" || exit 1
  [ "$mode" = live-test ] && only="--interface 127.0.0.1" || only= # the test signal stays on this Mac
  $node bridge.ts afrikaburn-2027 why-not $only >"$out/bridge.log" 2>&1 &
  helpers=$!
  if [ "$mode" = live-test ]; then
    $node fake-madmapper.ts "${STAGE_SIGNAL:-artnet}" afrikaburn-2027 why-not $only >"$out/signal.log" 2>&1 &
    helpers="$helpers $!"
  fi
  trap 'kill $helpers 2>/dev/null' EXIT
  trap 'exit 1' INT TERM
fi
STAGE_MODE=$mode STAGE_POWER=$(pmset -g batt 2>/dev/null | sed -n "s/.*'\(.*\)'.*/\1/p") "$editor" "$here/StageBuilder.uproject" $config -ExecutePythonScript="$here/Scripts/$script.py" -nosplash
status=$?
[ $status = 0 ] || { echo "Unreal ended with status $status."; exit $status; }
[ -f "$report" ] || { echo "Unreal wrote no report: $report"; exit 1; }
if grep -q '^ "error":' "$report"; then cat "$report"; echo "The run failed, see \"error\" above."; exit 1; fi
[ "$mode" = live ] || cat "$report"
