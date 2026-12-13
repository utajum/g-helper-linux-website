#!/usr/bin/env bash
#
# Render full-height static screenshots of every G-Helper window.
#
# How: clones g-helper-linux into a gitignored cache, adds the snapshot
# overlay (headless renderer + stub services with demo data), patches App
# startup to use the stubs, constructs each Window subclass so code-behind
# fires, and saves one PNG per window, tab and panel (2x) into
# apps/site/public/ui-screenshots/.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REPO_ROOT="$(cd "$SITE_DIR/../.." && pwd)"

CACHE_DIR="$REPO_ROOT/.cache/g-helper-source"
OVERLAY_DIR="$SITE_DIR/browser-overlay"
RENDER_PROJ="$CACHE_DIR/browser/SnapshotRender.csproj"
OUTPUT_DIR="$SITE_DIR/public/ui-screenshots"
BUILD_STAMP="$OUTPUT_DIR/.build-stamp"
UPSTREAM_GIT_URL="${G_HELPER_GIT_URL:-https://github.com/utajum/g-helper-linux.git}"

if [ -z "${G_HELPER_LOCAL_SOURCE:-}" ] && [ -d "$REPO_ROOT/../g-helper-linux/src/UI" ]; then
    G_HELPER_LOCAL_SOURCE="$(cd "$REPO_ROOT/../g-helper-linux" && pwd)"
    echo "[extract-ui-snapshots] auto-detected sibling source: $G_HELPER_LOCAL_SOURCE"
fi

mkdir -p "$(dirname "$CACHE_DIR")"
mkdir -p "$OUTPUT_DIR"

# Skip rebuild when nothing relevant has changed since the last successful
# render. Set FORCE_SNAPSHOTS=1 to override.
if [ "${FORCE_SNAPSHOTS:-0}" != "1" ] && [ -f "$BUILD_STAMP" ]; then
    UPSTREAM_UI_PATH="${G_HELPER_LOCAL_SOURCE:-$REPO_ROOT/../g-helper-linux}/src"
    NEWER=$(find "$OVERLAY_DIR" "$UPSTREAM_UI_PATH" -type f \( -name "*.cs" -o -name "*.axaml" -o -name "*.csproj" \) -newer "$BUILD_STAMP" -print -quit 2>/dev/null || true)
    if [ -z "$NEWER" ]; then
        echo "[extract-ui-snapshots] cached snapshots up to date, skipping"
        echo "[extract-ui-snapshots]   set FORCE_SNAPSHOTS=1 to rebuild"
        exit 0
    fi
fi

# Acquire (or refresh) the upstream source under .cache/.
if [ -n "${G_HELPER_LOCAL_SOURCE:-}" ]; then
    if [ ! -d "$G_HELPER_LOCAL_SOURCE/src/UI" ]; then
        echo "[extract-ui-snapshots] G_HELPER_LOCAL_SOURCE missing src/UI tree: $G_HELPER_LOCAL_SOURCE" >&2
        exit 1
    fi
    echo "[extract-ui-snapshots] copying from local: $G_HELPER_LOCAL_SOURCE"
    rm -rf "$CACHE_DIR"
    mkdir -p "$CACHE_DIR/src"
    cp -r "$G_HELPER_LOCAL_SOURCE/src/." "$CACHE_DIR/src/"
elif [ -d "$CACHE_DIR/.git" ]; then
    echo "[extract-ui-snapshots] updating existing clone"
    git -C "$CACHE_DIR" fetch --depth 1 origin
    git -C "$CACHE_DIR" reset --hard origin/HEAD
elif [ -d "$CACHE_DIR" ]; then
    rm -rf "$CACHE_DIR"
    GIT_TERMINAL_PROMPT=0 git clone --depth 1 "$UPSTREAM_GIT_URL" "$CACHE_DIR"
else
    GIT_TERMINAL_PROMPT=0 git clone --depth 1 "$UPSTREAM_GIT_URL" "$CACHE_DIR"
fi

# Drop the desktop entry point; RenderProgram.cs has its own Main.
rm -f "$CACHE_DIR/src/Program.cs"

# Swap App startup for stub services; the rest of App stays as upstream.
python3 - "$CACHE_DIR/src/App.axaml.cs" <<'EOF'
import sys
p = sys.argv[1]
s = open(p).read()
old = '    public override void OnFrameworkInitializationCompleted()\n'
if s.count(old) != 1:
    sys.exit("extract-ui-snapshots: App startup method not found")
s = s.replace(old, '''    public override void OnFrameworkInitializationCompleted()
    {
        Wmi = Snapshot.Stub.Create<IHardwareControl>();
        Power = Snapshot.Stub.Create<IPowerManager>();
        System = Snapshot.Stub.Create<ISystemIntegration>();
        Input = Snapshot.Stub.Create<IInputHandler>();
        Audio = Snapshot.Stub.Create<IAudioControl>();
        Display = Snapshot.Stub.Create<IDisplayControl>();
        GpuControl = Snapshot.Stub.Create<IGpuControl>();
        Labels.Initialize();
    }

    public void OnFrameworkInitializationCompletedOrig()
''')
open(p, 'w').write(s)
EOF

# Apply overlay (csproj + RenderProgram + stubs + replacement App).
mkdir -p "$CACHE_DIR/browser"
rsync -a --delete "$OVERLAY_DIR/" "$CACHE_DIR/browser/"

if [ ! -f "$RENDER_PROJ" ]; then
    echo "[extract-ui-snapshots] missing $RENDER_PROJ" >&2
    exit 1
fi

# Private HOME so the renderer reads a demo config, not the user's.
SNAP_HOME="$CACHE_DIR/home"
mkdir -p "$SNAP_HOME/.config/ghelper"
cp "$OVERLAY_DIR/snapshot-config.json" "$SNAP_HOME/.config/ghelper/config.json"

# Windows that show only demo data (no host processes, network or USB lists).
echo "[extract-ui-snapshots] dotnet run $RENDER_PROJ"
HOME="$SNAP_HOME" XDG_CONFIG_HOME="$SNAP_HOME/.config" \
    dotnet run -c Release --project "$RENDER_PROJ" -- "$OUTPUT_DIR" \
    MainWindow ExtraWindow FansWindow MonitorWindow BatteryInfoWindow \
    FnLockWindow HandheldWindow MouseWindow EqWindow MatrixWindow AsrWindow ConfirmDialog

# Sentinel with a fresh mtime so the next run can detect "no source
# changes" and skip the full rebuild.
touch "$BUILD_STAMP"

echo "[extract-ui-snapshots] done -> $OUTPUT_DIR"
ls -1 "$OUTPUT_DIR" | grep -v "^\." | sort | head -20
