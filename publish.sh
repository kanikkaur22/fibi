#!/bin/sh
# Puts the finished site online at https://kanikkaur22.github.io/fibi/
# The built website goes to the gh-pages branch. The project itself goes to main. Never .env.
set -e
cd "$(dirname "$0")"
[ -z "$(git status --porcelain)" ] || { echo "Save your changes with git commit first."; exit 1; }
here=$(pwd)
npm test >/dev/null
npm run build >/dev/null
work=$(mktemp -d)
cp -R dist/. "$work"
touch "$work/.nojekyll"
cd "$work"
git init -q -b gh-pages
git add -A
git -c user.name=kanikkaur22 -c user.email=219747922+kanikkaur22@users.noreply.github.com commit -qm "Update fibi"
git push -qf https://github.com/kanikkaur22/fibi.git gh-pages
cd "$here"
git push -q origin main
echo "Sent. It shows up online in about a minute."
