#!/usr/bin/env bash
# Disposable Linux test. Requires isolated DSH modules, pnpm and Chrome.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")/.."
app=$PWD
if (($#==0)); then
    : "$PL_DSH_MODULES" "$PL_TEMP"
    modules=$(realpath "$PL_DSH_MODULES")
    base=$(realpath -m "$PL_TEMP")
    mkdir -p "$base/host" "$base/qa"
    run=$(mktemp -d "$base/host/XXXXXXXX")
    mkdir "$run/h" "$run/t" "$run/work"
    exec env -i HOME="$run/h" DSH_HOME="$run/h/.dsh" TMPDIR="$run/t" \
      PATH="$modules/node-linux-x64/bin:$modules/.bin:/usr/local/bin:/usr/bin:/bin" \
      PL_SOURCE="${PL_SOURCE:-raw}" PL_MARKET="${PL_MARKET:-staged}" PL_COMMIT="${PL_COMMIT:-}" PL_DIR="$run" PL_QA="$base/qa" MODULES="$modules" \
      LANG=C.UTF-8 CI=true DSH_TELEMETRY_DISABLED=1 NO_COLOR=1 \
      DEEPSEEK_BASE_URL=http://127.0.0.1:1/anthropic \
      npm_config_offline=true npm_config_update_notifier=false npm_config_audit=false \
      npm_config_registry=http://127.0.0.1:1/ COREPACK_ENABLE_NETWORK=0 \
      HTTP_PROXY=http://127.0.0.1:1 HTTPS_PROXY=http://127.0.0.1:1 \
      NO_PROXY=127.0.0.1,localhost,::1 NODE_USE_ENV_PROXY=1 \
      bash scripts/discovery.sh isolated
fi
dir=$PL_DIR
[[ $1 == isolated && -O "$dir" && ! -L "$dir" && $dir == */host/???????? && $HOME == "$dir/h" && $DSH_HOME == "$HOME/.dsh" ]] || exit 2
cli="$MODULES/@deepseek-ai/dsh/lib/bin.js"
ver=$(node -p 'require(process.env.MODULES+"/@deepseek-ai/dsh/package.json").version')

name=dsh-platelens
profile=platelens-check
[[ -f "$cli" ]] || exit 3
if [[ $PL_MARKET == public ]];then
 [[ $PL_COMMIT =~ ^[a-f0-9]{40}$ ]] || exit 3
 unset HTTP_PROXY HTTPS_PROXY npm_config_offline
 export GIT_TERMINAL_PROMPT=0 npm_config_registry=https://registry.npmjs.org/ npm_config_fetch_retries=1
elif [[ $PL_MARKET != staged ]];then
 exit 3
fi
cd "$dir/work"
runDsh(){ node "$cli" "$@"; }
filter(){ sed -uE 's/(token=|Bearer )[^[:space:]]+/\1[private]/g'; }
webpid=''
modelpid=''
installed=0
finish(){
    rc=$?
    trap - EXIT
    if [[ -n "$webpid" ]];then
      kill -TERM "$webpid" 2>/dev/null || true
      for _ in {1..70};do kill -0 "$webpid" 2>/dev/null || break; sleep .1;done
      if kill -0 "$webpid" 2>/dev/null; then kill -KILL "$webpid" 2>/dev/null || true;fi
      wait "$webpid" 2>/dev/null || true
    fi
    if [[ -n "$modelpid" ]];then kill "$modelpid" 2>/dev/null||true;wait "$modelpid" 2>/dev/null||true;fi
    if [[ -f "$dir/web.log" ]];then
      if ((rc));then tail -22 "$dir/web.log"|filter >&2 || true;fi
      : > "$dir/web.log"
    fi
    cd "$dir/work"
    if ((installed));then
      if runDsh plugin --profile "$profile" remove "$name" > "$dir/uninstall.log" 2>&1 &&
         runDsh --profile "$profile" --dump-config > "$dir/removed.yml" &&
         ! grep -Fq "# == $name" "$dir/removed.yml" &&
         ! grep -Fq '"dsh-platelens"' "$DSH_HOME/profiles/$profile/package.json"; then
        echo 'PASS removed plugin from test profile'
      else
        echo 'FAIL test removal';tail -20 "$dir/uninstall.log"|filter;rc=1
      fi
    fi
    exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
echo "DSH $ver on Node $(node -v), pnpm $(pnpm --version)"
runDsh --profile "$profile" --from-default-profile web --dump-config > "$dir/default.yml"
export DEEPSEEK_API_KEY=synthetic-isolated-fixture
node "$cli" --profile "$profile" --host 127.0.0.1 --port 0 --no-open </dev/null > "$dir/web.log" 2>&1 &
webpid=$!
url=''
for _ in {1..240};do
    kill -0 "$webpid" 2>/dev/null || break
    url=$(grep -Eom1 'http://127\.0\.0\.1:[0-9]+/\?token=[a-zA-Z0-9._~%+-]+' "$dir/web.log" || true)
    [[ -n $url ]] && break
    sleep .25
done
[[ -n "$url" ]] || { echo 'No Web URL found';exit 5; }
cd "$app"
export PL_QA="$PL_QA/discovery-$PL_MARKET-$ver"
mkdir -p "$PL_QA"
PL_URL="$url" node scripts/discovery.mjs 2>&1 |filter
if [[ $PL_MARKET == public ]];then
 runDsh --profile "$profile" --dump-config > "$dir/profile.yml"
 grep -Fxq "# == $name" "$dir/profile.yml"
 installed=1
fi
