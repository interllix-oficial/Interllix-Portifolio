#!/usr/bin/env bash
# Gera a pasta dist/ (HTML + CSS + JS prontos, sem servidor). Requer só o esbuild.
set -e
cd "$(dirname "$0")"
ESBUILD="${ESBUILD:-./node_modules/.bin/esbuild}"
[ -x "$ESBUILD" ] || ESBUILD=/opt/npm-tools/node_modules/esbuild/bin/esbuild
rm -rf dist && mkdir -p dist/assets
"$ESBUILD" src/main.jsx --bundle --minify --jsx=automatic --target=es2019 \
  --loader:.png=file --loader:.svg=file --loader:.jpg=file --loader:.woff2=file \
  --asset-names='[name]-[hash]' --define:import.meta.env='{"VITE_API_URL":""}' --define:process.env.NODE_ENV='"production"' \
  --outfile=dist/assets/app.js
cp index.html dist/index.html
cp src/assets/logo-icone.png dist/assets/logo-icone.png
touch dist/.nojekyll
echo "OK: $(du -sh dist | cut -f1) em dist/"
