// Finance reading path for Dalal Stream: zero to options and market microstructure.
// Every URL below came from a search result or fetched page in the authoring session.

const V = 'https://zerodha.com/varsity/';

export const path = [
  { t: 'How the Indian market is put together',
    note: 'You will know who the exchanges, SEBI, brokers, clearing corporations and depositories are, and how a share gets from a seller\'s demat account to yours.',
    groups: ['market'],
    links: [
      ['COURSE', 'Zerodha Varsity: Introduction to Stock Markets', V + 'module/introduction-to-stock-markets/', 'Read chapters 1–3, 6 and 10 first: regulators, intermediaries, exchanges, clearing and settlement.'],
      ['DOCS', 'SEBI investor site: what you need to start investing', 'https://investor.sebi.gov.in/securities-trading.html', 'The regulator\'s own plain-language view of demat, trading account and DP.'],
      ['DOCS', 'SEBI investor education materials', 'https://investor.sebi.gov.in/iematerial.html', 'Free official booklets; skim the securities-market and safe-investing ones.'],
      ['COURSE', 'NSE Academy: Foundation of stock market investing', 'https://nseindia.com/learn/online-recorded-courses-foundation-of-stock-market-investing', 'Optional recorded course from the exchange itself.'],
      ['VIDEO', 'Zerodha Varsity video modules', V + 'video-modules/', 'Short videos of the same material if you prefer watching.'],
    ] },
  { t: 'Orders, prices and the trading day',
    note: 'You will be able to read a quote screen, explain LTP, bid, ask, VWAP and OHLC, and follow the day from pre-open to settlement.',
    groups: ['orders'],
    links: [
      ['DOCS', 'Zerodha Varsity: The trading terminal', V + 'chapter/the-trading-terminal/', 'Order types, market watch, bid and offer, order book vs trade book.'],
      ['DOCS', 'Zerodha Varsity: Commonly used jargons', V + 'chapter/commonly-used-jargons/', 'Circuits, OHLC, volume, long and short, square-off.'],
      ['COURSE', 'Zerodha Varsity: Technical Analysis', V + 'module/technical-analysis/', 'Chapters 3, 4, 12 and 13 (chart types, candlesticks, volumes, moving averages) are what bars_1m feeds.'],
      ['DOCS', 'NSE: equity market pre-open', 'https://www.nseindia.com/products-services/equity-market-pre-open', 'The call auction behind md.preopen and the opening price.'],
      ['DOCS', 'NSE: market timings', 'https://nseindia.com/market-data/market-timings', 'Session hours you will encode in ref.calendar.'],
    ] },
  { t: 'Companies, results and corporate events',
    note: 'You will understand what a company announcement, quarterly result, IPO or corporate action means for the price series you store.',
    groups: ['equity', 'corp', 'ipo', 'disc'],
    links: [
      ['COURSE', 'Zerodha Varsity: Fundamental Analysis', V + 'module/fundamental-analysis/', 'Financial statements and ratios behind the equity group.'],
      ['DOCS', 'Zerodha Varsity: The IPO markets (part 1)', V + 'chapter/the-ipo-markets-part-1/', 'Start of the IPO chapters; continue with part 2 and the rights/OFS/FPO note.'],
      ['DOCS', 'Zerodha Varsity: Corporate actions and their impact on stock prices', V + 'chapter/five-corporate-actions-and-its-impact-on-stock-prices/', 'Dividends, bonuses, splits, rights and buybacks; why prices need adjusting.'],
      ['DOCS', 'Zerodha Varsity: Key events and their impact on markets', V + 'chapter/key-events-and-their-impact-on-markets/', 'Which announcements move prices, useful when labelling corp.announcements.'],
    ] },
  { t: 'Indices, flows, macro and taxes',
    note: 'You will know how NIFTY and Sensex are built, what FII/DII flow and EOD statistics say, and how rates, currency and commodities link to equities.',
    groups: ['index', 'flows', 'macro'],
    links: [
      ['DOCS', 'Zerodha Varsity: Stock market index explained', V + 'chapter/the-stock-markets-index/', 'Free-float weighting and why indices matter.'],
      ['COURSE', 'Zerodha Varsity: Currency, Commodity and Government Securities', V + 'module/commodities-currency-government-securities/', 'USD-INR, MCX contracts, G-secs and T-bills.'],
      ['COURSE', 'Zerodha Varsity: Markets and Taxation', V + 'module/markets-and-taxation/', 'STT, capital gains and how charges show up in turnover.'],
      ['COURSE', 'Zerodha Varsity: Personal Finance, Mutual Funds', V + 'module/personalfinance/', 'NAV, ETFs and index funds; background for DII flows.'],
    ] },
  { t: 'Futures, margins and clearing risk',
    note: 'You will understand futures pricing, lot size, mark-to-market, open interest and the margin system that sits behind every F&O position.',
    groups: ['fno', 'risk'],
    links: [
      ['COURSE', 'Zerodha Varsity: Futures Trading', V + 'module/futures-trading/', 'Leverage, margins, MTM, open interest and futures pricing.'],
      ['DOCS', 'SEBI investor site: understanding derivatives', 'https://investor.sebi.gov.in/understanding_derivatives.html', 'The regulator\'s warning-first introduction.'],
      ['COURSE', 'NISM Series VIII: Equity Derivatives certification', 'https://www.nism.ac.in/revamp-nism/equity-derivatives/', 'The exam Indian dealers take; the workbook is free after registering.'],
      ['COURSE', 'NISM Series VII: Securities Operations and Risk Management', 'https://www.nism.ac.in/securities-operations-and-risk-management/', 'Clearing, settlement, margins and VaR as exchanges actually run them; the workbook is free after registering.'],
    ] },
  { t: 'Options, volatility and Greeks',
    note: 'You will read an option chain, explain premium, moneyness, IV and the Greeks, and know what the IV and Greeks columns in option_chain_live mean.',
    groups: ['fno', 'vol'],
    links: [
      ['COURSE', 'Zerodha Varsity: Options Theory for Professional Trading', V + 'module/option-theory/', 'Calls, puts, moneyness, Greeks, Black–Scholes and volatility, in that order.'],
      ['COURSE', 'Zerodha Varsity: Option Strategies', V + 'module/option-strategies/', 'Spreads, straddles and strangles, after the theory module.'],
      ['BOOK', 'Hull: Options, Futures, and Other Derivatives (11th ed.)', 'https://www.pearson.com/store/p/options-futures-and-other-derivatives/P100003054007/9780136939979', 'Chapter 10 Mechanics of Options Markets; chapter 15, sections 15.8 (pricing formulas) and 15.11 (implied volatilities); chapter 19, sections 19.4 to 19.9 (the Greeks); chapter 20, sections 20.1 and 20.3 (volatility smiles).'],
    ] },
  { t: 'Market microstructure and order books',
    note: 'You will understand how matching engines, depth feeds, TBT data and order-book signals work, which is what topic 30 builds in Flink.',
    groups: ['micro', 'orders'],
    links: [
      ['BOOK', 'Harris: Trading and Exchanges, Market Microstructure for Practitioners', 'https://ideas.repec.org/b/oxp/obooks/9780195144703.html', 'Chapter 6 Order-driven Markets and chapter 14 Bid/Ask Spreads. Section titles inside the chapters could not be checked.'],
      ['DOCS', 'Zerodha Varsity: The 20 market depth (level 3 data) window', V + 'chapter/supplementary-note-the-20-market-depth/', 'Reading depth to estimate fills, from an Indian broker.'],
      ['DOCS', 'NSE: real-time data subscription', 'https://www.nseindia.com/static/market-data/real-time-data-subscription', 'NSE\'s Level 1, 2, 3 and TBT products and who can get them.'],
      ['DOCS', 'Databento: market microstructure guide', 'https://databento.com/microstructure', 'Short entries on MBO, MBP, matching engines, latency and spoofing.'],
    ] },
  { t: 'Risk, systems and quant analysis',
    note: 'You will connect the stored data to returns, volatility, drawdowns and rule-based systems, and know the biases that make backtests lie.',
    groups: ['quant', 'risk'],
    links: [
      ['COURSE', 'Zerodha Varsity: Risk Management and Trading Psychology', V + 'module/risk-management/', 'Volatility, correlation, position sizing and the variance-covariance view of a portfolio.'],
      ['COURSE', 'Zerodha Varsity: Trading Systems', V + 'module/trading-systems/', 'Rule-based systems, pairs trading and backtesting ideas you can run over market.db.'],
      ['DOCS', 'Zerodha Varsity: What is a trading system?', 'https://zerodha.com/varsity/chapter/what-to-expect/', 'Opening chapter of Trading Systems: what a rule-based system is and what to expect from it.'],
    ] },
];

export const searched = [
  ['Zerodha Varsity', 'modules index, module pages and key chapters', 20],
  ['SEBI', 'investor education site and derivatives page', 3],
  ['NSE', 'NSE Academy courses, pre-open, market timings, real-time data products', 4],
  ['NISM', 'Series VIII equity derivatives and Series VII operations and risk management', 2],
  ['Books', 'Hull, Options, Futures and Other Derivatives (Pearson); Harris, Trading and Exchanges (RePEc listing)', 2],
  ['Databento', 'market microstructure guide index', 1],
  ['YouTube / CA Rachana Ranade', 'searched for a free beginner playlist; no confirmed official playlist URL, none kept', 0],
];
