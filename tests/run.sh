#!/usr/bin/env bash
# Runs one of the test suites in containers. Needs only Bash, Docker and Git.
# See README.md in this folder.
set -euo pipefail

# The RealWorld suites, used unmodified at this commit.
SUITE_REPO=https://github.com/realworld-apps/realworld.git
SUITE_COMMIT=4248dbe042138a357578c15a655a38c12abba353
API_FILES=13   # Hurl files in the suite at that commit

usage() {
  cat >&2 <<'EOF'
Usage: tests/run.sh <suite> [arguments for the test runner]

  backend    the backend's unit tests
  frontend   the frontend's unit tests
  api        the RealWorld API suite (Hurl), against the backend image
  browser    the RealWorld browser suite (Playwright), against both images

Variables:
  TESTS_PROJECT    name of the containers and images (default: conduit-tests)
  BACKEND_IMAGE    test this backend image instead of building one
  FRONTEND_IMAGE   the same for the frontend (browser suite only)
  REALWORLD_DIR    where to keep the RealWorld suites (default: tests/.cache/realworld)
  RESULTS_DIR      where to save logs and screenshots (default: tests/.results)
EOF
  exit 2
}

[ $# -ge 1 ] || usage
suite=$1
shift
case $suite in backend|frontend|api|browser) ;; *) usage ;; esac

tests=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
repo=$(dirname "$tests")
project=${TESTS_PROJECT:-conduit-tests}-$suite
results=${RESULTS_DIR:-$tests/.results}/$suite
realworld=${REALWORLD_DIR:-$tests/.cache/realworld}
mkdir -p "$results"
results=$(cd "$results" && pwd)

# docker build, unless the caller names an image to test.
build() { # <folder> <image given by the caller>
  if [ -n "$2" ]; then
    echo "$2"
  else
    docker build --tag "$project-$1" "$repo/$1" >&2
    echo "$project-$1"
  fi
}

# Downloads the suites once. Git checks the files against the commit's hash.
fetch_suites() {
  if [ ! -e "$realworld" ]; then
    mkdir -p "$(dirname "$realworld")"
    local new
    new=$(mktemp -d "$realworld.XXXXXX")
    git init --quiet "$new"
    git -C "$new" config core.autocrlf false
    git -C "$new" fetch --quiet --depth 1 "$SUITE_REPO" "$SUITE_COMMIT"
    git -C "$new" checkout --quiet --detach FETCH_HEAD
    chmod 755 "$new"   # mktemp makes it private, and the containers read it
    mv "$new" "$realworld"
  fi
  realworld=$(cd "$realworld" && pwd)
  if [ "$(git -C "$realworld" rev-parse --show-toplevel HEAD)" != "$realworld"$'\n'"$SUITE_COMMIT" ] ||
     [ -n "$(git -C "$realworld" status --porcelain --ignored)" ]; then
    echo "$realworld isn't an unmodified checkout of $SUITE_COMMIT. Delete it and run this again." >&2
    exit 1
  fi
}

compose() {
  docker compose --project-name "$project" --file "$tests/compose.yaml" "$@"
}

start() { # <services>
  trap stop EXIT
  compose down --volumes --remove-orphans >/dev/null 2>&1 || true
  # Only for this run: the database is new every time and deleted afterwards.
  DJANGO_SECRET_KEY=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
  export DJANGO_SECRET_KEY
  compose up --detach --wait "$@"
}

stop() {
  compose logs --no-color >"$results/containers.log" 2>&1 || true
  compose down --volumes --remove-orphans >/dev/null 2>&1 || true
}

export BACKEND_IMAGE=${BACKEND_IMAGE:-} FRONTEND_IMAGE=${FRONTEND_IMAGE:-}
export REALWORLD_DIR=$realworld RESULTS_DIR=$results BROWSER_IMAGE=$project-runner
export DJANGO_SECRET_KEY=
RUN_AS=$(id -u):$(id -g)
export RUN_AS

case $suite in
  backend)
    BACKEND_IMAGE=$(build backend "$BACKEND_IMAGE")
    start db
    compose run --rm --no-deps backend python manage.py test --noinput "$@" 2>&1 |
      tee "$results/output.log"
    # Django calls a run without any tests a success.
    if ! grep -Eq '^Ran [1-9][0-9]* tests?' "$results/output.log"; then
      echo "No tests ran." >&2
      exit 1
    fi
    ;;

  frontend)
    docker build --tag "$project" --file "$tests/unit/frontend.Dockerfile" "$repo/frontend"
    docker run --rm --init --network none "$project" npm test -- "$@" 2>&1 |
      tee "$results/output.log"
    ;;

  api)
    fetch_suites
    files=("$realworld"/specs/api/hurl/*.hurl)
    if [ ${#files[@]} -ne $API_FILES ]; then
      echo "Expected $API_FILES Hurl files but found ${#files[@]}." >&2
      exit 1
    fi
    [ $# -gt 0 ] || set -- "${files[@]##*/}"
    BACKEND_IMAGE=$(build backend "$BACKEND_IMAGE")
    start backend
    # The same options as the suite's own run-hurl-tests.sh.
    compose run --rm --no-deps hurl --test --jobs 1 --error-format long \
      --variable host=http://backend:8000 \
      --variable "uid=$(date +%s)$$" "$@" 2>&1 | tee "$results/output.log"
    ;;

  browser)
    fetch_suites
    BACKEND_IMAGE=$(build backend "$BACKEND_IMAGE")
    FRONTEND_IMAGE=$(build frontend "$FRONTEND_IMAGE")
    docker build --tag "$BROWSER_IMAGE" "$tests/browser"
    start gateway
    rm -rf "$results/artifacts" "$results/summary.md"
    status=0
    # With arguments, only part of the suite runs, and the number of tests isn't
    # checked.
    PARTIAL_RUN=${1:+yes} compose run --rm --no-deps browser \
      npx playwright test "$@" || status=$?
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ] && [ -f "$results/summary.md" ]; then
      cat "$results/summary.md" >>"$GITHUB_STEP_SUMMARY"
    fi
    exit "$status"
    ;;
esac
