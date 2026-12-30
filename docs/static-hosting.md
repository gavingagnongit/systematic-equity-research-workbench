# Future static hosting plan

The standalone workbench is a static build of 12 authored files, including `index.html`, CSS and ES modules. There is no API server or third-party browser bundle. Configuration persistence uses the browser's local storage and JSON import/export. Market generation and portfolio computation execute locally in the browser. Asset paths are relative and page navigation uses `#overview`, `#comparison`, `#evolution`, `#lab`, `#methodology`, and `#guide`.

## Local preflight

```shell
node showcase/build-portable.mjs
node --test
python -m http.server 8783 --bind 127.0.0.1 --directory portable-workbench
```

Review the output directory and reference [verification](verification.md) for the completed local owner browser check. To test a nested static path locally, serve the candidate root and open `/portable-workbench/#overview` in the same localhost origin. Relative imports resolve beneath that path.

## GitHub Pages deployment

GitHub Pages supports publishing static files from an approved branch or from an Actions workflow. The [manual Pages workflow](../.github/workflows/pages.yml) uses Node.js 26.13.0, runs build and tests, adds the approved notices and uploads only `portable-workbench/` as the site artifact. Its deployment job uses the GitHub Pages environment. See [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) and [custom workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Deployment procedure following the owner’s rights clearance and explicit approval:

1. Review the exact publication allowlist and approved licenses, and verify the owner-approved repository root and scope.
2. Create the sanitized repository only under explicit owner authorization. Review the local build and release contents before any external transfer.
3. Set the Pages source to GitHub Actions and manually dispatch the workflow on `main`. The artifact contains the 12 compiled application files, the approved social preview image, and the approved license and scope notices only. A manual `workflow_dispatch` trigger avoids automatic publishing on push.
4. Check the deployed project subpath, direct hash URLs, all six pages, mobile and desktop, sample CLI equivalence, local JSON downloads and network requests. Verify that every published figure says synthetic and the hosting origin serves only approved assets.

Local normal-browser saving and configuration re-import were verified by the owner. The expected project site is [Systematic Equity Research Workbench](https://gavingagnongit.github.io/systematic-equity-research-workbench/). See the repository Actions runs for deployment state; hosted-origin execution and saving are verified separately.
