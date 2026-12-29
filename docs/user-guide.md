# User guide

## Launch and first experiment

From the candidate root, run `node showcase/build-portable.mjs` and then `python -m http.server 8783 --bind 127.0.0.1 --directory portable-workbench`. Open `http://127.0.0.1:8783/#overview`. The workbench automatically executes the V2 versus V3 guide on a common eligible window. All generated results remain local to the browser.

1. On Overview, read the experiment dates, account summary and SMI definition.
2. On Strategy Comparison, toggle models, SMI or cumulative return difference. The common-window table compares the seven executable variants.
3. On Model Evolution, expand an individual stage to review objective, scoring, documented changes, classification and limits. Its experiment link loads the corresponding guide.
4. On Research Lab, select a scenario, seed, generator, dates and account parameters. Select **Run experiment** after editing. The app explicitly identifies the last completed results when settings have changed.
5. Expand signal/execution diagnostics, rolling portfolio risk, factor/forward labels, cost and price-shock studies, paired bootstrap and trade ledger. Each operates on the completed experiment or its specified scenario study.
6. Use Methodology and User Guide to interpret the display. SMI is a generated market factor. All reported performance is simulated.

![Research Lab](screenshots/research-lab.jpg)

## Settings and experiments

| Setting | Meaning |
|---|---|
| Generator, scenario, seed | Deterministic simulated equity environment. Same configuration reproduces paths. |
| Sessions, synthetic equities, start offset | Evaluation length, generated stock count and skipped earlier evaluation sessions. Offset preserves warm-up and training history. |
| Drift, volatility, common shock loading | Scenario drift multiplier, shock scale and systematic factor loading. Distinct settings can change prices, ranks, eligibility and SMI. |
| Strategy, capital, allocation | Account scoring rule, initial cash and target position share of opening NAV. |
| Slots, entries/day, hold | Position capacity, top-N selected orders and entry-inclusive holding sessions. Setup-specific horizons are locked. |
| Slippage and commission | Combined bps per side (100 bps = 1%). |
| Factor weights | Four nonnegative weights totaling 100%. Source-directed adaptive/setup rules use fitted or fixed weights. Custom fixed-score weights or hold represent experimental variants. |
| Shock, bootstrap block length, repetitions | Hypothetical repricing at common high exposure and aligned circular block resamples. |
| Separate scenario study | Run the configured A strategy across two separately generated markets with other configuration values held fixed. |

The executable validator lives in [`experiment-config.mjs`](../src/content/dashboard/experiment-config.mjs) and [`strategy.mjs`](../src/content/dashboard/strategy.mjs). The [JSON schema](experiment.schema.json) provides the structural contract; runtime validation also checks weight sums, conditional frozen settings and valid start offset. New configuration exports include engine version. Existing schema-1 documents without engine version remain rerunnable by 2.1.0, which applies the corrected calculation rules.

## Save, load, import and export

Save configuration stores the validated current draft in this browser. Load saved restores those settings; run again. Download configuration prepares the current validated synthetic schema-1 JSON. Import configuration restores a synthetic JSON document via the local file picker. Download results exports the current completed run, including configurations, order diagnostics, equity and trades. Edited settings mark earlier results stale and disable result export until rerun. Bootstrap, all-model and separate scenario study downloads preserve their assumptions and engine version.

To reproduce the owner-performed browser file-completion check, use a normal desktop browser. Run the default experiment, choose the two download actions, save both files, inspect `classification`, `engineVersion`, paired account configurations and results arrays, re-import the configuration and rerun. The owner confirmed both physical downloads and a rerun matching the seven reference metrics. See [verification](verification.md).

## Example library

The `examples/` folder contains configurations for every guide and the separate execution-stress comparison. Pair results are calculated on the same observations and dates. The scenario guide's paired configuration is its starting point; select the separate scenario study in Research Lab for balanced versus severe-drawdown comparison. The retained exhibit JSON preserves all summaries and selected synthetic daily paths.

See [methodology](methodology.md) and [case study](technical-case-study.pdf) for interpretation and limitations.
