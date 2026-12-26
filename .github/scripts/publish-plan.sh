#!/usr/bin/env bash
# Decides what a run of publish.yml does, from package.json in the checkout of
# $GITHUB_SHA. It writes to $GITHUB_OUTPUT the version, publish (true when npm lacks the
# version, so this run publishes it), release (true when this run creates the version's
# GitHub release), target (the commit that release goes on), previous (the tag its notes
# start from) and latest (true when it becomes the repository's Latest release).
#
# A version whose release exists needs nothing more, and the run does not ask npm. A
# release is made only once npm has taken its version, by this workflow or by hand as
# docs/releasing.md says, and npm can go on answering for a while after a publish that it
# lacks the version.
#
# npm records the commit it published a version from as its gitHead, and the release goes
# on that commit. So whichever run finds the release missing creates it there: the run
# that publishes the version, a re-run of it, or a later push's run. The notes start from
# the last release tag in that commit's history, and the release is Latest only when no
# later commit has a release tag. So a release made after a newer one still takes the
# changes since the release before its own, and leaves the newer release marked Latest.
#
# Only package.json's version is looked at, so once a push changes the version, only the
# run that failed records an earlier version's missing release.
set -euo pipefail

version=$(jq -r .version package.json)
spec=$(jq -r .name package.json)@$version
publish=false
release=false
target=
previous=
latest=
if gh release view "v$version" >/dev/null 2>&1; then
  echo "v$version has its release, so this run publishes and releases nothing."
else
  # E404 means npm lacks the version, and any other error fails the run.
  if view=$(npm view "$spec" version gitHead --json 2>"$RUNNER_TEMP/npm-view.log"); then
    target=$(jq -r '(if type == "array" then .[0] else . end) | objects | .gitHead // empty' <<<"$view")
    if [ -z "$target" ]; then
      echo "npm has $spec but records no commit it was published from."
      echo "So this run cannot tell which commit v$version's release goes on."
      exit 1
    fi
    echo "npm has $spec, published from $target."
  elif [ "$(jq -r '.error.code? // empty' <<<"$view")" = E404 ]; then
    publish=true
    target=$GITHUB_SHA
    echo "npm lacks $spec, so this run publishes it."
  else
    printf '%s\n' "$view"
    cat "$RUNNER_TEMP/npm-view.log"
    exit 1
  fi
  release=true
  previous=$(git describe --tags --abbrev=0 --match 'v[0-9]*' "$target^")
  echo "v$version gets its release on $target, with notes from $previous."
  # GitHub marks a new release Latest unless the request says not to.
  later=$(git tag --list 'v[0-9]*' --contains "$target" --no-merged "$target")
  if [ -z "$later" ]; then
    latest=true
    echo "The release is marked Latest, since no later commit has a release tag."
  else
    latest=false
    echo "The release is not marked Latest, since a later commit has a release tag: ${later//$'\n'/ }."
  fi
fi
{
  echo "version=$version"
  echo "publish=$publish"
  echo "release=$release"
  echo "target=$target"
  echo "previous=$previous"
  echo "latest=$latest"
} >>"$GITHUB_OUTPUT"
