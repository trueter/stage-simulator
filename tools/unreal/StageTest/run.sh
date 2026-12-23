#!/bin/sh
# Builds the scene and takes the pictures: ./run.sh [simple|full]
# After that, measures the speed at several quality levels: ./run.sh speed
# UNREAL=<path to UnrealEditor> if the engine is not in the usual place.
here=$(cd "$(dirname "$0")" && pwd)
mode=${1:-simple}
script=build result=report
[ "$mode" = speed ] && script=speed result=speed
editor=${UNREAL:-"/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"}
[ -x "$editor" ] || { echo "Unreal Editor not found: $editor"; exit 1; }
[ "$mode" = full ] && config=-CustomConfig=full || config=
STAGE_MODE=$mode "$editor" "$here/StageTest.uproject" $config -ExecutePythonScript="$here/Scripts/$script.py" -nosplash
cat "$here/Saved/StageTest/$mode/$result.json"
