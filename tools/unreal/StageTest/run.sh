#!/bin/sh
# Builds the scene and takes the pictures: ./run.sh [full|simple]
# UNREAL=<path to UnrealEditor> if the engine is not in the usual place.
here=$(cd "$(dirname "$0")" && pwd)
editor=${UNREAL:-"/Users/Shared/Epic Games/UE_5.9/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"}
[ -x "$editor" ] || { echo "Unreal Editor not found: $editor"; exit 1; }
STAGE_MODE=${1:-full} "$editor" "$here/StageTest.uproject" -ExecutePythonScript="$here/Scripts/build.py" -nosplash -log
cat "$here/Saved/StageTest/${1:-full}/report.json"
