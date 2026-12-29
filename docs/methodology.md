# Research methodology

## Point-in-time signal construction

Given a close C(t) and daily volume V(t), construct 63-session momentum, negative five-session return (pullback depth), one-session reversal and relative volume against a trailing 20-session mean including date t. Screen the tradable universe for close > $5, 200-session ADV ≥ $2.5 million and 200 complete positive price/volume observations. Rank factors within this cross-section using ascending average-tie percentile ranks. The eligible profile requires positive momentum, negative five-session return, positive one-day reversal and relative volume ≥ 1.2.

Breadth is the fraction of tradable names whose close exceeds their 100-session SMA. Risk-on begins at 55%, risk-off includes 45% and below, and neutral sits between them. The regime at the signal close determines eligibility. Closing-day regime attribution of returns is retrospective. Latent synthetic regime labels are separate from breadth.

![Market generation and candidate ranking](figures/market-features.svg)

## Scores and setup rules

- V1: `0.45*M + 0.20*P + 0.20*R + 0.15*V`, where M/P/R/V are percentile ranks.
- V2: subtract 0.075 only when both M and P ≥ 0.90.
- V2a: before applying V1 weights, map each rank x to `x - 2*max(0, x - .85)`.
- V3: for daily cross-sections of at least five candidates, estimate Spearman rank IC against completed five-session forward returns. Aggregate by year, compute `raw = mean(annual IC) * abs(mean(sign(annual IC)))`, and normalize by sum of absolute raw weights. Fit two or three prior years, with inclusive ten-calendar-day training cutoff and completion before the scoring year. Missing estimable years prevent an adaptive comparison.
- Hybrid: V2 in risk-on, V3 in neutral. Risk-off blocks entries for every executable model.
- V6: assign A if M ≥ .80 and .60 ≤ P < .80, otherwise C if .20 ≤ R < .40 and .60 ≤ V < .80, otherwise B if .40 ≤ M < .60 and .20 ≤ R < .40. A uses two-session holds, B/C three. Score = setup priority plus .001 times percentile first-rank of legacy score across assigned names.
- V7: retain only already-assigned C, preserving original priority resolution and tie-breaking. Overlap assigned A stays excluded.

V4's opportunity/spread gate and V5's setup/horizon exploration remain theoretical. Portfolio execution consumes a candidate list, entry/exit prices, capital constraints and individual fills. A theoretical forward-return label alone has none of those account characteristics.

![Walk-forward timing](figures/walk-forward.svg)

## Portfolio accounting

Default opening cash $1 million, ten slots, two new entries per date, 10% target allocation. The default fixed-score hold is five sessions. Selected orders may be blocked for active symbols, horizon, capacity or cash. The simulator does not backfill lower-ranked candidates. Position sizing uses opening equity with available cash and a per-side rate `c = (slippage bps + commission bps)/10000`.

Entry fill = opening price × (1 + c). Shares = allocated cash / entry fill. Exit fill = target closing price × (1 − c), proceeds = shares × exit fill. Absence of a finite positive executable price raises an error. Balance cash and marked holdings daily. Portfolio NAV = cash + marked position values. Entry date counts toward hold. All simulated terminal positions close within the evaluation window.

![Signal execution and accounting](figures/execution.svg)

## Metrics

| Metric | Definition |
|---|---|
| Total return | Ending marked NAV / opening capital − 1 |
| Annual returns | Year-end NAV / preceding period base − 1; partial years disclosed |
| CAGR | (Ending NAV / starting NAV)^(365.25 / elapsed calendar days) − 1 |
| Drawdown | NAV / running peak − 1; duration in underwater sessions |
| Annualized volatility | Sample SD of daily returns × √252 |
| Sharpe | Mean daily return × 252 / annualized volatility, zero hurdle |
| Sortino | Annualized mean divided by annualized downside deviation, zero hurdle |
| Calmar | CAGR / absolute max drawdown |
| SMI beta | Cov(portfolio returns, SMI returns) / Var(SMI returns) |
| Tracking error | Sample SD of active daily returns × √252 |
| Exposure | Marked invested value / NAV, averaged across sessions |
| Expectancy | Equal-weight mean net closed-trade percentage return |
| Return-based profit factor | Sum of positive trade percent returns / absolute sum of negative trade percent returns |
| Position and winner concentration | Marked holding weights and the positive-return share of the largest ceiling(10% of winners) |

Unavailable ratios remain null when a necessary denominator or observation is missing. Circular paired bootstrap resamples aligned blocks of daily returns, so both accounts receive the same sampled index sequence. It describes conditional synthetic sensitivity, without forecasting live performance.

## Synthetic market and comparison scope

The generator uses an independent seeded common factor, sector factors, heterogeneous stock loadings, drift, volatile shocks, gaps and liquidity. SMI compounds the generated common factor. Every account in a paired comparison uses identical market observations, and an adaptive comparison begins on the common eligible window with fresh initial capital. Theoretical candidate-label research includes dependent observations at overlapping horizons. Changing the universe size, generator, seed or scenario generates different market paths. Separate scenario studies should be interpreted accordingly.

See [exhibit data](../examples/portfolio-exhibits.json), [verification results](verification.md) and [technical case study](technical-case-study.pdf). Exact historical reproduction, rights clearance and independent real-market validation remain outside this package.
