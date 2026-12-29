# Verification and reproducibility

**Engine 2.1.0. Local synthetic research.**

## Completed audit and Milestone 3 checks

The AI-assisted technical audit used separate source-fidelity, cash/accounting and synthetic-market review and calculation paths. It corrected invalid variance and rank correlation, cash-only beta, duplicate-symbol accounting, missing bars/returns/marks, walk-forward buffer and horizon alignment, V6/V7 setup ties, stale result handling, import validation and paired-bootstrap input checks. The corrected engine preserved all seven guided and common-window cumulative return results from the archived synthetic reference.

| Original technical audit statistic | Result |
|---|---:|
| Automated tests (Node and Python) | 72 passed (59 + 13) |
| Independently reconciled portfolio runs | 74 |
| Marked portfolio observations | 24,679 |
| Closed synthetic trades | 8,507 |
| Synthetic markets | 54 |
| Generated OHLCV bars inspected | 4,551,120 |
| Maximum absolute NAV discrepancy | $3.96 × 10⁻⁹ |

These are engineering/research checks, with all portfolios and observations generated artificially. The numerical verification scripts and results are retained in [audit-engine.mjs](audit-engine.mjs), [audit-engine.json](audit-engine.json), [audit-market.mjs](audit-market.mjs), and [audit-market.json](audit-market.json).

| Milestone 3 verification | Observed result |
|---|---|
| Engine and scoped source integrity | 26 copied source, test, evidence and audit-script files are SHA-256 identical to audited showcase files. The standalone build reads a sanitized context module instead of the legacy Data snapshot. |
| Clean-directory build | Successful, 12 compiled authored assets, reproducible content version `390c22b89a3a`; compiled content byte-identical to candidate. |
| Candidate automated suite | 59/59 Node tests passed using native discovery on Node v26.13.0; zero failures. |
| Original Python suite | 13/13 passed again during Milestone 3, retained in original research showcase. This is a rerun of the existing suite, not 13 additional unique tests. |
| Selected exhibit reproduction | Fresh guided data and common-window audit summary align to engine 2.1.0. Execution-stress comparison reproduced. |
| Independent CLI checks | Adaptive V2/V3 and execution-stress V1/V2 each written as JSON from isolated copy, parsed and reconciled against saved evidence. |
| Nested static path | All 12 assets served successfully from an isolated local subpath, relative ES module targets resolved with JavaScript MIME type. |
| Candidate browser | Six navigation sections, current default comparison render, intermediate state and both download-payload controls exercised. Mobile 390 px width, usable content 375 px, two-row navigation. See [screenshots](screenshots/). |
| Local browser file import and saving | **Owner-performed verification:** both configuration and result JSON files were physically downloaded, the configuration was re-imported and the experiment reran with all seven reference metrics matching. Earlier automated UI evidence covered payload preparation. |

The fresh clean-directory check is [clean-verification.json](clean-verification.json). This includes independent terminal-NAV reconciliation and exact CLI figures. These reruns are distinct from the original audit's verification counts.

## Numerical and scenario examples

From the candidate root, after building:

```shell
node --test
node showcase/market-cli.mjs --mode experiment --config examples/adaptive-config.json --output adaptive-result.json
node showcase/market-cli.mjs --mode experiment --config examples/product-redesign-stress-config.json --output stress-result.json
node docs/portfolio-exhibits.mjs > exhibits-rerun.json
```

The default synthetic adaptive comparison (781 aligned sessions) reproduces cumulative V2/V3 returns 0.5655051184753517 and 0.5325684228865699 with 719/715 closed trades. SMI return 0.7215000841733439. The independent execution-stress comparison (1,305 sessions) returns −0.3746433680034419 each, SMI −0.22726948356573073, and 816 trades each. Each terminal marked NAV reconciles to starting cash plus closed trade P&L. The full ledger rechecks can be rerun from the standalone engine with `node docs/audit-engine.mjs` and the predetermined generator scenarios with `node docs/audit-market.mjs`; the original audit results are retained for comparison.

## Owner-performed normal-browser verification

The owner reported successful physical saving of both JSON downloads, configuration re-import and a successful rerun. The displayed synthetic results agreed with the recorded reference:

| Metric | Owner-reported browser result |
|---|---:|
| V2 cumulative return | 56.55% |
| V3 cumulative return | 53.26% |
| SMI benchmark return | 72.15% |
| V2 closed trades | 719 |
| V3 closed trades | 715 |
| V2 maximum drawdown | -7.99% |
| V3 maximum drawdown | -6.35% |

This is an owner-reported end-to-end browser check, separate from the automated test count and earlier observed payload-generation evidence. File-content fields, browser version and saved-file digests were not independently inspected during this release review. Hosted-origin file operations and cross-browser testing remain future checks. Historical investment performance and release permissions have not been established.
