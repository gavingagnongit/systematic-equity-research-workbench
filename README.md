# Systematic Equity Research Workbench

**Strategy Development, Portfolio Simulation & Quantitative Risk Analysis**

A local, dependency-free investment research application that examines systematic long-only equity selection, portfolio construction and risk on independently generated synthetic markets. It connects cross-sectional factor analysis to capital-constrained execution, portfolio accounting, risk-adjusted performance and reproducible experiments.

![Research overview, default fixed versus adaptive experiment](docs/screenshots/workbench-overview.jpg)

The workbench is an educational quantitative research portfolio. All displayed performance values are simulated using artificial OHLCV. Historical performance, real alpha and investment suitability require separate evidence.

## Research objectives

- Investigate the relative ranking of liquid equities using trend, pullback, reversal and relative-volume factors.
- Compare fixed scoring with nonlinear transformations, interaction penalties, adaptive IC weighting, regime routing and setup isolation.
- Account for available cash, holding periods, trade limits, transaction costs and portfolio risk using consistent matched-market experiments.
- Make assumptions, source-derived methodology, unsuccessful branches and independent verification accessible.

## Strategy catalog

| Version | Research treatment | Classification |
|---|---|---|
| V1 | Fixed 45/20/20/15 percentile-rank score | Baseline portfolio |
| V2a | Fold factor ranks above .85 | Exploratory executable adaptation |
| V2 | .075 penalty when momentum and pullback ranks are both ≥ .90 | Frozen interaction rule |
| V3 | Signed annual walk-forward IC weights | Adaptive portfolio |
| V3 Hybrid | V2 score in risk-on, V3 in neutral | Conditional portfolio |
| V4 | Conditional opportunity and rank-spread gate | Theoretical research |
| V5 | Factor regions × forward horizons | Theoretical discovery and validation |
| V6 | Assign setup regions in A > C > B priority, setup-specific exits | Retrospective portfolio |
| V7 | Filter already-assigned setups to C | Retrospective isolation |

The six-page interface includes research overview, comparison, model evolution, research lab, methodology and user guide. Seven guided experiments have reproducible settings. The historical chronology is descriptive and source-derived. V4/V5 have no executable capital simulation in this package.

## System architecture

![End-to-end architecture](docs/figures/architecture.svg)

The browser and Node CLI call the same engine modules. Trailing features are computed at the signal close, orders enter next open and fixed-horizon exits occur at the target close. The simulator checks capacity, cash, active symbols and terminal holding horizons. Marked NAV is cash plus position value. Portfolio metrics include compounded return, calendar-time CAGR, drawdown, volatility, Sharpe, Sortino, benchmark-relative diagnostics, exposure, closed trades and return-based profit factor. A generated common-factor index (SMI) contextualizes systematic market exposure. Theoretical forward labels are evaluated separately from portfolio accounting.

## A reproducible example

The default V2/V3 experiment uses engine 2.1.0, the balanced-cycle generator, seed 86117, 96 stocks and 1,305 evaluation sessions. Both accounts share a fresh-cash eligible window of 781 sessions from 2022-01-04 through 2024-12-31.

| Synthetic result | V2 fixed | V3 adaptive |
|---|---:|---:|
| Cumulative return | 56.55% | 53.26% |
| CAGR | 16.16% | 15.34% |
| Maximum drawdown | −7.99% | −6.35% |
| Mean exposure | 36.87% | 36.65% |
| Closed trades | 719 | 715 |

SMI returned 72.15% on this common simulated window. The differing returns and drawdown illustrate a research trade-off; the synthetic example establishes neither realized returns nor an advantage over an investable benchmark. [Verified experiment evidence](docs/audit-engine.json).

Other guided studies include identical V1/V2 fills, exploratory V2a, V3 Hybrid, restrictive V7, same-market cost sensitivity and separately generated market environments. See [the full exhibit data](examples/portfolio-exhibits.json).

## Build and run locally

Prerequisites are Node.js 20 or newer and Python 3 (or another static HTTP server). There are no npm dependencies and no market-data downloads.

```shell
node showcase/build-portable.mjs
python -m http.server 8783 --bind 127.0.0.1 --directory portable-workbench
```

Open `http://127.0.0.1:8783/#overview` in a modern browser. The build emits the static application into `portable-workbench/`. Its assets use relative paths and hash-based navigation. Source files are sufficient to rebuild it.

Run the same comparison from the command line:

```shell
node showcase/market-cli.mjs --mode experiment --config examples/adaptive-config.json --output adaptive-result.json
```

Use a new output filename because the CLI avoids overwriting existing results. [Configuration reference and schema](docs/user-guide.md).

## Testing and verification

```shell
node showcase/build-portable.mjs
node --test
node docs/portfolio-exhibits.mjs > refreshed-exhibits.json
```

The completed AI-assisted technical audit used independently constructed reference calculations and reported 72 automated tests (59 Node and 13 Python), 74 reconciled synthetic portfolio runs, 24,679 marked portfolio observations, 8,507 closed synthetic trades, 54 synthetic market configurations and 4,551,120 generated OHLCV bars. The standalone candidate retains the 59 relevant Node tests. The original Python suite is part of the larger local research workspace, and its historical adapter is excluded here. See [verification scope, independent calculations and remaining checks](docs/verification.md).

## Documentation

- [Technical research case study (PDF)](docs/technical-case-study.pdf)
- [Methodology](docs/methodology.md)
- [User guide](docs/user-guide.md)
- [Architecture diagrams and analytical exhibits](docs/figures/README.md)
- [Portfolio verification and reproducibility](docs/verification.md)
- [Static hosting plan](docs/static-hosting.md)
- [Dependency and rights inventory](docs/rights-and-dependencies.md)
- [Publication allowlist and exclusions](docs/publication-scope.md)

## License

Copyright (c) 2026 Gavin Gagnon. Owner-cleared software and associated operational documentation are under the [MIT License](LICENSE). Owner-cleared standalone research content is under [CC BY-NC-ND 4.0 with additional recruiting permission](LICENSE-CONTENT.md). The scope and third-party terms are documented there.

[Interactive workbench (GitHub Pages)](https://gavingagnongit.github.io/systematic-equity-research-workbench/)

## Data provenance and limitations

Independent synthetic OHLCV, a fixed generated universe, fractional shares, weekday calendars and modeled proportional costs are explicit assumptions. SMI is a common process factor rather than an actual traded index. Universe changes generate distinct markets. Walk-forward estimation uses completed earlier five-session labels and annual signed IC weights; overlapping labels and retrospective setup discovery raise statistical selection risk. There is no empirical calibration claim or historical result replay in this distribution candidate.

The workbench was produced through a source-informed research recovery and AI-assisted software development workflow, with independent calculations and regression checks. The owner confirmed redistribution rights and approved the specified licenses and disclosure of the reviewed sanitized strategy implementations. The historical material and unrelated research remain private.
