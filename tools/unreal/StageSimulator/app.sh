#!/bin/sh
# The Why Not stage with live light data, without the Unreal editor. For a Mac and for Linux. On Windows: windows.ts
#   ./app.sh run     builds what has changed and starts the stage at once, for daily work. Needs Unreal on this computer.
#   ./app.sh         packages App/Stage Simulator.app, on Linux the folder App/Stage Simulator, which needs no Unreal. Later runs do only what has changed.
#   ./app.sh full    the same, all from the beginning
#   ./app.sh test    runs the packaged app with a moving test signal that stays on this computer, measures the speed and takes pictures
#   ./app.sh test run   the same without packaging
#   ./app.sh compare    the test once for each setting in question, about seven minutes. compare run: without packaging. STAGE_TRY="r.One=1 r.Two=0" tries others
#   ./app.sh shader     the test with Unreal's own lights and with one shader for all LEDs, in the colours of the plan. shader run: without packaging
#   ./app.sh plan       uses the packaged app's plan mode by itself and takes pictures of it. plan run: builds what has changed, without packaging
#   ./app.sh day        goes through a whole day, measures the speed and takes pictures, about five minutes. day run: without packaging
#   ./app.sh drops      what the last log of slow frames says. Control and G in the app starts and ends one
#   ./app.sh waits      how long the graphics chip stands still between drawing steps on this Mac, without Unreal. Not on Linux
# The first time it also builds the stage itself (StageBuilder), and again when that has changed. Unreal's window opens and closes meanwhile.
# From anywhere in the repo: pnpm app opens the packaged app, pnpm bundle packages it.
# UNREAL_ENGINE=<path to the folder Engine> if the engine is not in the usual place, nor in ~/dev/unreal. On Linux, that is wherever you have unpacked it.
# STAGE_SIGNAL=demo   a test with the light demos, all in turn, instead of a signal
# STAGE_SIGNAL=none   a test without light data, so every LED keeps the colour of the plan and pictures can be compared
# STAGE_SET=r.One=1+r.Two=0 engine settings to try in a test
# STAGE_HOUR=15.8     a test at another time of day than 23:00
# STAGE_TUNING=... other lights, see choose() in StageBuilder/Scripts/tuning.py
set -e
here=$(cd "$(dirname "$0")" && pwd)
project="$here/StageSimulator.uproject" saved="$here/Saved" built="$here/StageBuilder/Content"
case $(uname) in # what Unreal calls the system, the app, where a finished one keeps its files, and what a build needs
  Darwin) system=Mac app="$here/App/Stage Simulator.app" keeps="$HOME/Library/Application Support/Epic" logs="$HOME/Library/Logs/Stage Simulator" build=-NoUBA pack=-ubtargs=-NoUBA ;; # without that, the build accelerator of Unreal 5.9.0 crashes on macOS 27
  Linux) system=Linux app="$here/App/Stage Simulator" keeps="$HOME/.config/Epic/StageSimulator" logs="$keeps/Saved/Logs" build= pack=-nodebuginfo ;; # which would be larger than the app
  *) echo "This is for a Mac or for Linux. On Windows: windows.ts"; exit 1 ;;
esac
sum=shasum
command -v shasum >/dev/null || sum=sha1sum
node=node
command -v mise >/dev/null && node="mise exec -- node"
case ${1:-package} in
  run | package | full | test | compare | shader | plan | day | waits | drops) mode=${1:-package} ;;
  *) sed -n '2,14p' "$0"; exit 1 ;;
esac
mkdir -p "$saved"

engine=$UNREAL_ENGINE
for place in "/Users/Shared/Epic Games" "$HOME/dev/unreal"; do
  [ -n "$engine" ] || { [ -d "$place/UE_5.9/Engine" ] && engine="$place/UE_5.9/Engine"; }
done
editor="$engine/Binaries/$system/UnrealEditor"
[ $system = Linux ] || editor="$engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
need_engine() { [ -x "$editor" ] || { echo "Unreal Engine not found${engine:+: $engine}. Put the path of its folder Engine in UNREAL_ENGINE."; exit 1; }; }

# changed <name> <what it is made from>...   says whether that is different from the last time done <name> was called
changed() { name=$1; shift; now=$(find "$@" -type f ! -name .DS_Store -exec $sum {} + | sort | $sum; echo "$STAGE_TUNING"); [ "$now" != "$(cat "$saved/$name.made" 2>/dev/null)" ]; }
done_with() { printf '%s\n' "$now" >"$saved/$1.made"; }

build() { # <target>. Unreal finds out by itself which files have changed
  need_engine
  echo "Building $1…"
  "$engine/Build/BatchFiles/$system/Build.sh" "$1" $system "$2" -project="$project" -waitmutex $build >"$saved/build.log" 2>&1 </dev/null || true
  # Its exit status can be 0 even after a crash, so only its own last word counts
  grep -q "Result: Succeeded" "$saved/build.log" || { grep -iE "error" "$saved/build.log" | head -20; echo "The code did not build, see $saved/build.log"; exit 1; }
}

stage() { # imports the model, builds the level and makes the material that shines with live light, as windows.ts does
  changed stage "$here/StageBuilder/Scene" "$here/StageBuilder/Places" "$here/StageBuilder/Scripts/build.py" "$here/StageBuilder/Scripts/live.py" "$here/StageBuilder/Scripts/rig.py" "$here/StageBuilder/Scripts/tuning.py" || [ ! -f "$built/StageBuilder.umap" ] || [ ! -f "$built/Stage/M_LiveLight.uasset" ] || return 0
  stagestate=$now
  for part in simple material; do
    echo "Building the stage ($part), Unreal opens and closes by itself…"
    UNREAL=$editor "$here/StageBuilder/run.sh" $part >"$saved/stage-$part.log" 2>&1 </dev/null || { tail -20 "$saved/stage-$part.log"; echo "The stage was not built, see $saved/stage-$part.log"; exit 1; }
  done
  now=$stagestate; done_with stage
}

content() { # the level, and what the app knows about the lights
  [ -f "$here/Config/DefaultEngine.ini" ] && [ ! "$here/Config/DefaultEngine.template.ini" -nt "$here/Config/DefaultEngine.ini" ] || cp "$here/Config/DefaultEngine.template.ini" "$here/Config/DefaultEngine.ini"
  (cd "$here" && $node app.ts)
  changed level "$built"/Stage* "$here/StageBuilder/Places" "$saved/Sky" "$here/Scripts/level.py" "$here/Scripts/ground.py" "$here/Shaders/Ground.ush" "$here/Shaders/Mirror.ush" "$here/Shaders/Candle.ush" "$here/Shaders/Crowd.ush" "$here/Shaders/Animals.ush" "$here/Shaders/Worm.ush" "$here/Shaders/Wood.ush" "$here/StageBuilder/Scripts/tuning.py" "$here/StageBuilder/Scripts/rig.py" "$here/StageBuilder/Scene/scene.json" || return 0
  need_engine
  echo "Making the level…"
  rm -rf "$here/Content"/Stage_* "$here/Content"/Live_* "$here/Content"/Place_* "$here/Content"/Show_* "$here/Content/Stage" "$here/Content/Live" "$here/Content/Sky" "$here/Content/StageBuilder.umap" "$here/Content/Show.umap" "$saved/level.json"
  cp -R "$built"/Stage* "$built"/Place_* "$here/Content/" # Stage_* and Place_*: the stages under Fun, see places.ts
  "$engine/Binaries/$system/UnrealEditor-Cmd" "$project" -run=pythonscript -script="$here/Scripts/level.py" -unattended -nosplash -AllowCommandletRendering >"$saved/level.log" 2>&1 </dev/null || true
  [ -f "$saved/level.json" ] || { echo "The level was not made, see $saved/level.log"; exit 1; }
  cat "$saved/level.json"; echo
  ! grep -q '"error"' "$saved/level.json" || exit 1
  done_with level
}

package() {
  code=-build
  changed "code-${STAGE_CONFIG:-Shipping}" "$here/Source" "$here/Config" "$here/Build" "$project" || code=-skipbuild
  [ -d "$here/Binaries/$system" ] || code=-build
  codestate=$now
  # An update of Xcode takes it away, and then every shader fails after minutes of work
  [ $system = Linux ] || xcrun metal --version >/dev/null 2>&1 || { echo "Apple's shader compiler is missing: xcodebuild -downloadComponent MetalToolchain"; exit 1; }
  echo "Packaging…"
  new="$saved/New" # so that the app there is stays until a new one is ready
  rm -rf "$new"
  "$engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$project" -platform=$system -clientconfig="${STAGE_CONFIG:-Shipping}" $code $pack -cook $1 -stage -pak -iostore -compressed -package -archive -archivedirectory="$new" -map="$($node "$here/places.ts")" -nop4 -utf8output -unattended >"$saved/package.log" 2>&1 </dev/null || { grep -iE "error" "$saved/package.log" | head -20; echo "Packaging failed, see $saved/package.log"; exit 1; }
  if [ $system = Linux ]; then made=$(find "$new" -maxdepth 2 -name StageSimulator.sh -exec dirname {} \; | head -1); else made=$(find "$new" -maxdepth 3 -name '*.app' -prune | head -1); fi
  [ -n "$made" ] || { echo "Unreal made no app, see $saved/package.log"; exit 1; }
  now=$codestate; done_with "code-${STAGE_CONFIG:-Shipping}"
  (cd "$here" && $node bundled.ts done "$made") || exit $? # 3: the old one is open, so the new one waits
  echo "Done: $app"
}

if [ "$mode" = drops ]; then
  log=${2:-$(ls -t "$logs"/frames*.csv "$saved/Logs"/frames*.csv 2>/dev/null | head -1)}
  [ -f "$log" ] || { echo "There is no log yet. Press Control and G in the app."; exit 1; }
  echo "$log"
  awk -F, '$3 == "10 seconds" { split($18, part, " "); all += part[1]; if ($13 > busy) busy = $13 }
    $3 == "DROP" { n[$18]++; ms[$18] += $4; if ($4 > worst[$18]) worst[$18] = $4; moves[$18] += $14 == "yes"; count++ }
    END { printf "%d slow frames of about %d. The whole computer was up to %d%% busy.\n", count, all, busy
      for (why in n) printf "%5d x %s: %.0f ms on average, %.0f ms at most, %d of them while the camera moved\n", n[why], why, ms[why] / n[why], worst[why], moves[why] }' "$log"
  echo "Busiest programs during slow frames:"
  awk -F, '$3 == "DROP" { k = split($19, p, "; "); for (i = 1; i <= k; i++) { name = p[i]; sub(/ [0-9]+%$/, "", name); n[name]++ } } END { for (x in n) printf "%5d x %s\n", n[x], x }' "$log" | sort -rn | head -5
  exit
fi

if [ "$mode" = waits ]; then
  [ $system = Mac ] || { echo "This measures Apple's graphics, so it needs a Mac."; exit 1; }
  xcrun clang -fobjc-arc -O2 "$here/Tests/waits.m" -framework Foundation -framework Metal -o "$saved/waits"
  exec "$saved/waits"
fi

if [ "$mode" = shader ]; then
  for on in 0 1; do
    echo "== $([ $on = 1 ] && echo "One shader for all LEDs" || echo "Unreal's own lights")"
    STAGE_SIGNAL=none STAGE_SET=stage.LedShader=$on${STAGE_SET:++$STAGE_SET} "$0" test $2 | tee "$saved/shader-$on.txt"
    pictures=$(sed -n 's/^Pictures: //p' "$saved/shader-$on.txt")
    [ -n "$pictures" ] || exit 1
    rm -rf "$saved/shader-$on"; cp -R "$pictures" "$saved/shader-$on"
  done
  echo "Both sets of pictures: $saved/shader-0 and shader-1"
  exit
fi

if [ "$mode" = plan ] && [ "$2" != run ]; then STAGE_SIGNAL=none STAGE_AS=-StagePlanTest "$0" test; exit; fi

if [ "$mode" = compare ]; then
  # First and last as it is: if those two differ, something else on the Mac changed and the rest does not count
  for set in "" ${STAGE_TRY:-r.AntiAliasingMethod=4 r.AntiAliasingMethod=1+r.ScreenPercentage=83 r.LumenScene.SurfaceCache.CardCaptureRefreshFraction=0.125 stage.LedShader=0} ""; do
    echo "== ${set:-as it is}"
    STAGE_SET=$set "$0" test $2 || echo "No result."
  done | tee "$saved/compare.txt"
  exit
fi

if [ "$mode" = test ] || [ "$mode" = day ]; then
  what=-StageTest
  [ "$mode" != day ] || { what=-StageDay; STAGE_SIGNAL=${STAGE_SIGNAL:-none}; }
  if [ "$2" = run ]; then need_engine; set -- "$editor" "$project" -game -log; else
    [ -d "$app" ] || { echo "Run ./app.sh first."; exit 1; }
    if [ $system = Linux ]; then set -- "$app/StageSimulator.sh"; else set -- open -W -n "$app" --args; fi # opened like this it is in front. A covered window draws several times slower
  fi
  cd "$here/../../bridge"
  case $STAGE_SIGNAL in none) set -- "$@" -StageDemo=off ;; demo) set -- "$@" -StageDemo=0 ;; esac
  if [ "$STAGE_SIGNAL" != none ] && [ "$STAGE_SIGNAL" != demo ]; then
    $node fake-madmapper.ts "${STAGE_SIGNAL:-sacn}" afrikaburn-2027 why-not --interface 127.0.0.1 >"$saved/signal.log" 2>&1 &
    signal=$!
    trap 'kill $signal 2>/dev/null' EXIT
  fi
  touch "$saved/began"
  "$@" ${STAGE_AS:-$what} -StageSpeed -StageInterface=127.0.0.1 ${STAGE_SET:+"-StageSet=$STAGE_SET"} "-StageHour=${STAGE_HOUR:-23}" >"$saved/output.log" 2>&1 || echo "It ended with status $?."
  # A finished app keeps its files in the Library
  result=$(find "$saved" "$keeps" "$HOME/Library/Containers/org.stagesimulator.app" "$app" -path '*Pictures/test.txt' -newer "$saved/began" 2>/dev/null | head -1)
  [ -n "$result" ] || { echo "The app wrote no result, see $saved/output.log"; exit 1; }
  cat "$result"; echo "Pictures: $(dirname "$result")"
  exit
fi
need_engine
[ "$mode" != full ] || rm -rf "$here/Content" "$here/Intermediate" "$here/Binaries" "$saved/Cooked" "$saved/StagedBuilds" "$saved"/*.made
mkdir -p "$here/Content"
case $mode in package | full) (cd "$here" && $node bundled.ts begin) ;; esac
stage
# The editor needs the code too: it makes the level, and cooks it
changed editor "$here/Source" "$project" && again=1 || again=
if [ -n "$again" ] || [ ! -d "$here/Binaries/$system" ]; then state=$now; build StageSimulatorEditor Development; now=$state; done_with editor; fi
content
if [ "$mode" = run ]; then exec "$editor" "$project" -game; fi
if [ "$mode" = plan ]; then STAGE_SIGNAL=none STAGE_AS=-StagePlanTest "$0" test run; exit; fi
if [ -d "$saved/Cooked/$system" ]; then package -cookincremental; else package; fi
