`web/js/vendor/three.js` is three.js 0.188 (MIT licence), cut down to what the body viewer uses:

    npx esbuild tools/three/entry.js --bundle --minify --format=esm --outfile=web/js/vendor/three.js

Run it in a folder where `three` is installed.
