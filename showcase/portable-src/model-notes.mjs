/** Source-reviewed historical methodology only. No licensed observations or historical returns. */
export const MODEL_RESEARCH={
 V1:{
  objective:'Set a reproducible baseline for ranking liquid long-only swing candidates after a short pullback.',
  method:'Daily percentile ranks of 63-session momentum, negative five-session return (pullback depth), one-session reversal and 20-session relative volume. Linear score = 45% momentum + 20% pullback + 20% reversal + 15% volume. Tradability, positive momentum, pullback, reversal and volume conditions screen candidates; risk-on and neutral breadth allow entries.',
  change:'Original baseline. Recovered defaults select up to two new names daily, maximum ten positions, five-session holding period and next-open execution.',
  intuition:'Interpretation: combine a longer-term trend with short-term weakness and a revival in price and participation.',
  evidence:'Source code documents exact original ranks, weights and positive monotonic scoring. Baseline and later replay artifacts exist; historical performance figures are withheld. The simulation demonstrates ranking, screening and portfolio mechanics under generated observations.',
  limitations:'Fixed weights may behave differently across conditions; no real-world profitability or optimal weighting is established.',
  source:'src/swingbot/signals/scoring.py, scripts/diagnose_v3_walkforward_score.py',guide:'interaction'
 },
 V2a:{
  objective:'Investigate whether higher factor rank helps up to a point, while extremity can be less favorable.',
  method:'The source fold transforms each rank x to x − 2 max(0, x − cap). The workbench implements the recovered 0.85 cap while retaining original factor weights and portfolio constraints. At cap 0.85 a rank of 1 becomes 0.70.',
  change:'Replaces monotonically rising factor rewards with a piecewise-linear score. Related source research also varies damping and plateau caps; those variants are not executable here.',
  intuition:'Documented test: “high is good, extreme is worse.” A possible intuition is that very stretched ranks signal crowding or exhaustion.',
  evidence:'Score-shape and gentle-candidate research scripts contain comparative diagnostics and variants. Dedicated historical portfolio results are unavailable. Current V1/V2a comparisons quantify the selection and accounting consequences of the chosen fold.',
  limitations:'Exploratory executable adaptation of a research scoring rule. The cap is not validated as optimal, and historical trade diagnostics do not establish an independently realized portfolio.',
  source:'scripts/research_v2_score_shape.py, scripts/research_v2_gentle_candidates.py, src/swingbot/signals/scoring.py',guide:'nonlinear'
 },
 V2:{
  objective:'Test a conditional interaction between extreme momentum and extreme pullback depth.',
  method:'Freeze V1 weights. Subtract 0.075 score units only when both momentum rank and pullback rank are at least 0.90. All other ranks retain their V1 contribution.',
  change:'An interaction adjustment instead of folding every factor. The frozen specification retains five-session holding, two new entries/day, ten concurrent positions and risk-on/neutral eligibility.',
  intuition:'Interpretation: jointly extreme trend and pullback readings may represent a different situation from either one alone.',
  evidence:'The development specification explicitly freezes MP90/PEN075 and the original 2008–2011 development period. Separate horizon, regime-decay and robustness audits exist. A V1/V2 run measures how often the penalty is eligible and whether selected names actually change.',
  limitations:'The penalty can activate without changing top-N membership. Historical performance and independent validation are outside the distributable evidence.',
  source:'scripts/freeze_v2_spec.py, scripts/diagnose_v2_horizon_surface.py, scripts/diagnose_v2_regime_decay.py',guide:'interaction'
 },
 V3:{
  objective:'Investigate adaptive factor weighting from information available before each scoring year.',
  method:'Target five-session forward returns. Compute daily cross-sectional Spearman rank information coefficients (IC), requiring at least five valid candidates. For each factor, multiply mean training-year IC by absolute mean sign, then normalize by the sum of absolute weights. Allow signed weights.',
  change:'Instead of the frozen V1 or V2 coefficients, refit score weights annually on two to three earlier calendar years. Use a ten-day label buffer and only complete labels. Retain the candidate screen and portfolio execution framework.',
  intuition:'Documented shrinkage: factors whose historical IC changes sign are automatically downweighted. Interpretation: adapt to changing ranking relationships while reducing unstable signals.',
  evidence:'The walk-forward score script documents the training windows, sign-stability weighting and the 2019–2025 scoring years. The workbench reports fitted weights and starts both accounts at the first shared eligible evaluation date.',
  limitations:'Two or three years and five-session overlapping labels can provide noisy estimates. A missing estimable score year blocks a comparison rather than silently imputing weights.',
  source:'scripts/diagnose_v3_walkforward_score.py, scripts/run_v3_walkforward_realized_backtest.py',guide:'adaptive'
 },
 'V3 hybrid':{
  objective:'Test whether regime-dependent score routing changes behavior versus a single adaptive ranking rule.',
  method:'Use frozen V2 for risk-on sessions and V3 prior-year fitted score for neutral sessions; restrict risk-off entries. Preserve the five-session holding period, two-entry and ten-position rules.',
  change:'A regime switch between existing models, with no new factor definition. Both sides of a comparison use the same post-training evaluation sessions.',
  intuition:'Interpretation: different ranking approaches may suit different breadth conditions. The route is explicitly coded in the historical hybrid backtest.',
  evidence:'The 2019–2025 hybrid simulator and score routing are documented in code. Simulated hybrid-versus-V3 results show actual differences in ranking and fills conditional on generated breadth.',
  limitations:'Breadth is a regime proxy, and routing does not establish that two historical scoring approaches are optimal. It is possible for routing to leave selected trades unchanged.',
  source:'scripts/run_v3_hybrid_realized_backtest.py',guide:'regime'
 },
 V4:{
  objective:'Diagnose whether the opportunity level and cross-sectional ranking spread can be predicted before enabling a trading gate.',
  method:'Walk-forward ridge regression with prior years as training, ridge alpha 25. Inputs include breadth level/change, candidate counts, V2 score dispersion and factor means/dispersion. The stronger dual gate turns on when predicted top-two opportunity and predicted ranking spread are both positive.',
  change:'Adds a predicted alpha-state gate before selection instead of relying solely on risk-on/neutral routing.',
  intuition:'Interpretation: trading may be less useful when expected opportunity is weak or ranking discrimination is small.',
  evidence:'A theoretical gate diagnostic writes predictions, yearly statistics and fitted coefficients. The source explicitly excludes unavailable forward labels from training.',
  limitations:'No recovered completed portfolio execution for V4. Its theoretical predictions are not investable portfolio equity or executable controls in this application.',
  source:'scripts/diagnose_v4_alpha_gate.py'
 },
 V5:{
  objective:'Discover which combinations of factor regions and holding horizons merit further investigation.',
  method:'Test 170 single/pairwise rank-region setup definitions over horizons 1, 2, 3, 5, 10 and 20 sessions. Fixed quintile thresholds are not optimized on returns. Aggregate by day; normalize discovery mean by horizon to compare different holding lengths.',
  change:'Shift from a composite score to conditional regions. Use 2017–2020 discovery and 2021–2025 validation; the validation flag does not affect discovery ranking. Source screening requires 60 validation days, positive mean and at least 60% positive validation years.',
  intuition:'Documented normalization prevents a longer horizon from ranking higher merely because it has more time to move.',
  evidence:'The setup/horizon script and robustness audit retain the full result grid and unsuccessful branches. The historical grid and derived numeric results are private. Current forward-label research demonstrates rank/horizon analysis of simulated candidates.',
  limitations:'Theoretical close-to-close candidate labels overlap and cannot establish realized performance. Multiple comparisons and retrospective selection remain relevant concerns.',
  source:'scripts/diagnose_v5_setup_horizon.py, scripts/audit_v5_setup_robustness.py'
 },
 V6:{
  objective:'Translate three frozen setup regions into a capital-constrained portfolio.',
  method:'A: momentum rank ≥0.80, pullback rank [0.60,0.80), hold two sessions. B: momentum rank [0.40,0.60), reversal rank [0.20,0.40), hold three. C: reversal rank [0.20,0.40), volume rank [0.60,0.80), hold three. Resolve overlapping matches A > C > B.',
  change:'Setup priority determines ordering; the legacy composite score only breaks within-setup ties. Fixed exits are setup-specific, with the same portfolio capacities and prior-close signals.',
  intuition:'Interpretation: explicit factor regions allow different swing hypotheses to have their own holding horizon and eligibility.',
  evidence:'The frozen core setup specification and translation audit define thresholds, priorities and signal-anchored targets. Historical execution artifacts exist; the validation period informed design.',
  limitations:'Retrospective setup portfolio, so the earlier historical period is not an untouched test. Current simulation measures realized activity and capital utilization under artificial conditions.',
  source:'scripts/build_v6_core.py',guide:'setups'
 },
 V7:{
  objective:'Documented purpose: isolate Setup C using the unchanged V6 portfolio simulator.',
  method:'Retain only candidates already assigned C in V6. C requires reversal rank [0.20,0.40) and volume rank [0.60,0.80), uses three-session exits, and keeps V6 priority resolution and ranking. A/C overlaps assigned A stay excluded.',
  change:'Remove A and B from the selectable setup universe. Thresholds, costs, scheduler and tie-breaker remain frozen.',
  intuition:'Isolation tests whether a narrower setup contributes differently from the broad setup portfolio.',
  evidence:'The C-only override explicitly enumerates unchanged components and changes only eligibility. Compare actual filled identities and utilization in the simulated V6/V7 experiment.',
  limitations:'Retrospective isolation; the narrower screen can lead to long inactivity. A lower drawdown due to cash exposure is not evidence of a stronger signal.',
  source:'scripts/build_v7_c_only.py',guide:'setups'
 }
};
