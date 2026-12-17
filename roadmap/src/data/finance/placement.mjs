// Where each finance term is read: 'topic:subtopic-index' -> term ids. Every glossary term appears exactly once
// (build-tree.mjs fails otherwise). Reading-path stages (path.mjs) are attached to the subtopic where they start.
export const place = {
  // P26 market data sources: who is who, what instruments exist, what the feeds carry
  '26:0': 'stock-exchange nse bse sebi stock-broker clearing-corporation depository demat-account market-segments share index-vs-stock-options derivative underlying stock-index nifty-50 sensex bank-nifty sectoral-and-thematic-indices broad-market-indices etf reit invit sovereign-gold-bond electronic-gold-receipt',
  '26:1': 'isin symbol lot-size tick-size futures-contract forward-vs-futures expiry lot-size-fno call-option put-option',
  '26:2': 'authorised-data-vendor level-1-level-2-data tick-by-tick-data colocation algorithmic-trading gift-city gift-nifty',
  '26:3': 'bhavcopy udiff corporate-announcement regulation-30 sebi-lodr exchange-circular contract-master currency-derivatives commodity-derivatives-mcx g-secs corporate-bonds-rfq',
  // P01 DataStream: the first bars job handles trades
  '01:1': 'order market-order limit-order intraday-vs-delivery',
  '01:8': 'ltp volume turnover liquidity',
  // P02 SQL: same bars, market size and value
  '02:0': 'market-capitalisation free-float',
  '02:6': 'face-value name-symbol-change',
  '02:8': 'pe-ratio pb-ratio',
  // P27 SQLite serving store: quotes_latest, book_top, reference data
  '27:1': 'bid ask bid-ask-spread best-bid-offer t1-settlement t0-settlement',
  '27:4': 'yield-curve stt-transaction-charges',
  // P03 time, watermarks, windows: the trading day
  '03:0': 'trading-session pre-open-session muhurat-trading',
  '03:3': 'ohlc candlestick',
  '03:4': 'settlement-price market-wide-circuit-breaker',
  '03:5': 'vwap 52-week-high-low',
  '03:8': 'closing-price amo',
  // P28 replay: recorded days, costs, honest backtests
  '28:1': 'slippage backtesting',
  '28:4': 'settlement-cycle',
  '28:5': 'look-ahead-bias survivorship-bias',
  // P04 state: running statistics per symbol
  '04:0': 'ban-period fno-ban-list mwpl',
  '04:5': 'return volatility annualisation moving-average drawdown',
  '04:6': 'mean-reversion correlation',
  // P05 toy engine: the matching engine itself
  '05:4': 'price-time-priority',
  // P07 types
  '07:6': 'stop-loss-order order-validity',
  // P09 streaming SQL and CEP
  '09:0': 'trade-vs-quote',
  '09:3': 'top-gainers-losers most-active-securities',
  '09:4': 'momentum rsi',
  // P29 market SQL: indices, fundamentals, flows, macro
  '29:2': 'index-methodology index-weight total-return-index index-valuation dividend-yield index-fund inav tracking-error',
  '29:3': 'delivery-position delivery-percentage market-breadth market-turnover-statistics block-deal bulk-deal',
  '29:4': 'market-participants fpi dii proprietary-trader fii-fpi-flows dii-flows',
  '29:5': 'beta alpha sharpe-ratio market-regime bond-yield rupee-dollar-effect',
  // P12 timers
  '12:4': 'mark-to-market mtm-settlement',
  // P13 network and backpressure: the fast paths
  '13:2': 'latency conflation',
  // P30 order books, option chains, margins
  '30:0': 'order-book market-depth order-level-vs-aggregated-depth queue-position market-maker',
  '30:1': 'equilibrium-price',
  '30:2': 'order-book-imbalance microprice impact-cost',
  '30:3': 'strike-price premium option-chain moneyness intrinsic-value time-value option-buyer-vs-writer exercise-and-assignment cash-settlement physical-settlement option-pricing-model black-scholes risk-free-rate historical-volatility implied-volatility iv-solving delta gamma theta vega rho volatility-smile-skew volatility-surface t-bills',
  '30:4': 'open-interest contract-value long-short-position basis cost-of-carry put-call-ratio max-pain straddle-strangle iv-percentile-rank delta-hedging india-vix',
  // P23 testing
  '23:2': 'price-band circuit-limits',
  // P32 running the platform: the risk rails that drive the alerts
  '32:0': 'short-selling auction-short-delivery short-selling-disclosure slb mtf leverage',
  '32:4': 'margin initial-margin span-margin exposure-margin var-margin peak-margin collateral-haircut margin-call position-limits novation default-auction',
  // P24 batch: history, rollovers, adjustments
  '24:7': 'eod-data price-adjustment rollover oi-build-up participant-wise-oi fii-derivative-statistics mutual-fund-and-nav market-cap-category taxes-on-trading',
  // P33 corporate events
  '33:0': 'xbrl-filing quarterly-results standalone-vs-consolidated revenue ebitda pat eps book-value roe roce shareholding-pattern promoter public-shareholding upsi',
  '33:1': 'board-meeting credit-rating-action agm-egm postal-ballot ibc-insolvency delisting trading-window-closure repo-rate cpi-inflation',
  '33:2': 'insider-trading sast open-offer pledge sebi-order spoofing layering front-running market-manipulation-surveillance event-volatility iv-crush',
  '33:3': 'primary-vs-secondary-market ipo drhp rhp ipo-price-band book-building ipo-lot ipo-investor-categories anchor-investors subscription bid-book basis-of-allotment allotment-registrar special-pre-open listing-gains gmp sme-ipo fpo ofs qip ncd-public-issue event-study abnormal-return',
  '33:4': 'corporate-action dividend ex-date record-date book-closure bonus-issue stock-split consolidation rights-issue rights-entitlement buyback merger demerger scheme-of-arrangement index-divisor index-rebalancing',
  '33:5': 'asm gsm esm trade-for-trade',
};
// reading-path stage index (path.mjs) -> the subtopic where that stage's reading starts
export const stages = { '26:0': [0], '01:1': [1], '33:0': [2], '29:2': [3], '32:4': [4], '30:3': [5], '30:0': [6], '29:5': [7] };
