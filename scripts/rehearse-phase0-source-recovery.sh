#!/usr/bin/env bash
# Isolated immutable source recovery; NEVER modifies traffic, deployments or database.
set -euo pipefail
candidate="${1:?exact review SHA required}"
[[ "$candidate" =~ ^[0-9a-f]{40}$ ]]
production=52ccca5f98817a73efdc00706248d3724d00679a
production_tree=1c548322987dcbd64552f18423a4cf853ad942c1
fallback=5cea21983022901574a71f655e22526cb9d77665
fallback_tree=3d53a27bc376fc0577e4acc47e27e9adace10b98
main=3f434ba2f2ba0c567c8fd9fed6064ac5d320a3af
git merge-base --is-ancestor "$main" "$production"
git merge-base --is-ancestor "$production" "$candidate"
git cat-file -e "$fallback^{commit}"
original="$(git rev-parse HEAD)"
root="$(mktemp -d)"
cleanup(){ for d in "$root/candidate" "$root/production" "$root/fallback"; do git worktree remove --force "$d" >/dev/null 2>&1 || true; done; rm -rf "$root"; }
trap cleanup EXIT
check_snapshot(){
 local ref="$1" expected="$2" dest="$3"
 git worktree add --detach "$dest" "$ref"
 test "$(git -C "$dest" rev-parse HEAD)" = "$ref"
 test "$(git -C "$dest" rev-parse HEAD^{tree})" = "$expected"
 test -z "$(git -C "$dest" status --porcelain)"
 for required in vercel.json admin/index.html api/admin.mjs pilot/index.html api/pilot.mjs; do test -s "$dest/$required"; done
 node --check "$dest/api/admin.mjs"
 node --check "$dest/api/pilot.mjs"
 node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$dest/vercel.json"
 printf 'Recovered %s tree %s in isolated worktree\n' "$ref" "$expected"
}
check_snapshot "$candidate" "$(git rev-parse "$candidate^{tree}")" "$root/candidate"
check_snapshot "$production" "$production_tree" "$root/production"
check_snapshot "$fallback" "$fallback_tree" "$root/fallback"
test "$(git rev-parse HEAD)" = "$original"
echo "PHASE0_SOURCE_RECOVERY_PASS: candidate, current production and prior rollback source recovered; actual Vercel traffic switch and live data restore are not tested."
