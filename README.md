# PocketProd WAM Registry

Standalone WAM 2.0 plugin export, laid out for GitHub Pages and the jsDelivr CDN.

## Contents

- `registry.json` — master list of every exported plugin.
- `plugins/<plugin-id>/index.js` — standalone ES module entry for the plugin (SDK bundled).
- `plugins/<plugin-id>/dsp.js` — AudioWorklet DSP processor source.
- `plugins/<plugin-id>/gui.js` — `createGui()` UI code.
- `plugins/<plugin-id>/descriptor.json` — WAM 2.0 descriptor.

Each plugin entry imports `./dsp.js` and `./gui.js`. Keep the four files together in the same folder when hosting.

## Publish to GitHub (first time)

1. Create a public GitHub repository named `pocketprod-wam-registry` (leave it empty: no README, no license).
2. From the PocketProd project root, push this folder as the repository root:

   ```bash
   cd wam-registry-export
   git init -b main
   git add -A
   git commit -m "Publish PocketProd WAM registry"
   git remote add origin https://github.com/jpulsepc-prod/pocketprod-wam-registry.git
   git push -u origin main
   ```

   Or, with the GitHub CLI:

   ```bash
   cd wam-registry-export
   gh repo create pocketprod-wam-registry --public --source . --remote origin --push
   ```

3. Optional: open the repository on GitHub, go to **Settings → Pages**, set **Source** to **Deploy from a branch**, choose branch `main` and folder `/ (root)`, then save. The GitHub Pages URL is `https://jpulsepc-prod.github.io/pocketprod-wam-registry/`.

## jsDelivr CDN URLs

After the first push, every file is available on jsDelivr:

- Registry (`CUSTOM_REGISTRY_URL`): `https://cdn.jsdelivr.net/gh/jpulsepc-prod/pocketprod-wam-registry@main/registry.json`
- Plugin entry: `https://cdn.jsdelivr.net/gh/jpulsepc-prod/pocketprod-wam-registry@main/plugins/moon-tune/index.js`

Replace `main` with a tag (for example `@1.0.0`) to pin a version. jsDelivr serves `./dsp.js` and `./gui.js` from the same plugin folder, so only the `index.js` URL is needed. If jsDelivr shows an old file after a push, purge the URL at https://www.jsdelivr.com/tools/purge or append `?v=2`.

## Use in PocketProd

Open **Mixer & FX**, click an insert slot, open the FX chooser, and load the plugin with its jsDelivr `index.js` URL.

## Update the export

From the PocketProd project root:

- `npm run export-wams` — scan `src/audio/wam.ts` and `src/audio/plugins/`, package every custom plugin into `plugins/<plugin-id>/`, and append new plugins to `registry.json`. Existing `registry.json` entries are kept unchanged.
- `npm run export-wams -- --push` — also commit and push `wam-registry-export/` to the `pocketprod-wam-registry` GitHub remote. The remote is `origin` inside `wam-registry-export/` (or pass `--remote <url>`, or set `WAM_REGISTRY_REMOTE`). Without an existing remote, the script uses `https://github.com/jpulsepc-prod/pocketprod-wam-registry.git` (override with `GITHUB_USER`).
