# Dependency and rights inventory

| Component | Role | Distribution consideration |
|---|---|---|
| Authored ES modules, HTML, CSS | Quantitative engine, workbench and build tooling | Owner confirmed the right to redistribute the reviewed source-derived methodology and AI-assisted reconstruction. |
| Node.js standard library (`node:fs`, `node:path`, `node:crypto`, `node:test`, `node:util`, `node:url`, `node:assert`) | Build, CLI and tests | External installed runtime. No runtime binaries or npm packages included. |
| Python standard library `http.server` | Optional local static serving | External installed interpreter. No Python runtime or third-party dependencies included in candidate. |
| Browser platform APIs | SVG, DOM, Blob, localStorage, file picker | External browser runtime with relative authored assets. No bundled framework or third-party CDN. |
| Synthetic JSON, SVG, PNG, PDF and screenshots | Evidence and technical communication | Derived from artificial market data and independently authored diagrams. Owner confirmed research content, screenshot, diagram, evidence and asset redistribution rights. |
| Office/PDF and chart authoring tooling | Local deliverable preparation | Editable artifacts are outside the candidate; candidate contains the finished case-study PDF and authored chart exports. Local tooling packages are excluded. |

Dependency inventory is scoped to the candidate. The full research workspace includes a separate protected Data runtime and historical adapter, neither required for the portable build. The package manifest declares **zero external package dependencies**. No third-party executable or library is redistributed as part of the application.

The candidate uses system font stacks and authored SVG and raster exhibits. The case-study PDF includes subset-embedded Segoe UI fonts with OpenType `fsType` 0x0008 (editable embedding), and a standard unembedded Helvetica reference. There are no standalone font files or externally hosted SVG resources in the candidate. The owner confirmed applicable Windows font and authoring software permissions, including the subset-embedded document fonts, as well as rights to the original assets and source. [Microsoft font licensing FAQ](https://learn.microsoft.com/en-us/typography/fonts/font-faq) and [OpenType embedding flags](https://learn.microsoft.com/en-gb/typography/opentype/spec/os2).

## Owner-confirmed release decisions

- The owner confirmed redistribution rights to recovered methodology, code, original research descriptions, AI-assisted contributions and independently synthetic evidence, free of conflicting third-party, institutional, collaborator or historical-provider conditions for this reviewed scope. Historical data and outputs remain excluded.
- The owner confirmed document, screenshot and diagram asset rights and applicable font and authoring license permissions for document distribution. Embedded fonts remain subject to their own permissions.
- Gavin Gagnon approved copyright year 2026, the [MIT software license](../LICENSE) and [CC BY-NC-ND 4.0 research content terms with additional recruiting permission](../LICENSE-CONTENT.md). The owner approved public disclosure of the reviewed strategy implementation and downstream reuse under the software license.

This inventory records the owner’s explicit confirmation for this release scope and the separate copyright and third-party conditions reflected in the license notices.
