/* ==========================================================================
   Meridian Ledger — Multi-Currency & FX Conversion Engine
   ========================================================================== */

(function (global) {
  'use strict';

  const CURRENCIES = {
    USD: { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
    HKD: { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2 },
    SGD: { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
    EUR: { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
    GBP: { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
    JPY: { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
    AUD: { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
    CAD: { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
    CHF: { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', decimals: 2 },
    MYR: { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', decimals: 2 },
    CNY: { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimals: 2 },
    INR: { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
    KRW: { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0 },
    NZD: { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2 },
    THB: { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2 },
    AED: { code: 'AED', name: 'UAE Dirham', symbol: 'AED ', decimals: 2 }
  };

  // Default rates expressed as 1 USD = X currency units
  const DEFAULT_RATES_PER_USD = {
    USD: 1.0,
    HKD: 7.78,
    SGD: 1.342,
    EUR: 0.924,
    GBP: 0.788,
    JPY: 151.6,
    AUD: 1.535,
    CAD: 1.398,
    CHF: 0.881,
    MYR: 4.45,
    CNY: 7.24,
    INR: 84.5,
    KRW: 1395.0,
    NZD: 1.69,
    THB: 34.4,
    AED: 3.6725
  };

  function getCurrencyMeta(code) {
    const base = CURRENCIES[code] || { code: code || 'USD', name: code || 'USD', symbol: (code || 'USD') + ' ', decimals: 2 };
    const I18n = global.LedgerM2 && global.LedgerM2.I18n;
    const locName = I18n ? I18n.tGroup('currencies', base.code) : base.name;
    return Object.assign({}, base, { name: locName });
  }

  function getRate(fromCurrency, toCurrency, ratesPerUsd) {
    const from = (fromCurrency || 'USD').toUpperCase();
    const to = (toCurrency || 'USD').toUpperCase();
    if (from === to) return 1;
    const rates = ratesPerUsd || DEFAULT_RATES_PER_USD;
    const fromPerUsd = Number(rates[from]) || Number(DEFAULT_RATES_PER_USD[from]) || 1;
    const toPerUsd = Number(rates[to]) || Number(DEFAULT_RATES_PER_USD[to]) || 1;
    return toPerUsd / fromPerUsd;
  }

  function convert(amount, fromCurrency, toCurrency, ratesPerUsd) {
    const val = Number(amount) || 0;
    if (!val) return 0;
    return val * getRate(fromCurrency, toCurrency, ratesPerUsd);
  }

  function txAmountInCurrency(tx, targetCurrency, ratesPerUsd) {
    const amount = Number(tx.amount) || 0;
    const txCur = (tx.currency || 'USD').toUpperCase();
    const target = (targetCurrency || 'USD').toUpperCase();
    if (txCur === target) return amount;

    const lockedRate = Number(tx.fxRateToBaseLocked);
    const lockedBase = (tx.lockedBaseCurrency || '').toUpperCase();
    if (lockedRate > 0 && lockedBase) {
      if (lockedBase === target) {
        return amount * lockedRate;
      }
      const inLockedBase = amount * lockedRate;
      return convert(inLockedBase, lockedBase, target, ratesPerUsd);
    }

    return convert(amount, txCur, target, ratesPerUsd);
  }

  function formatMoney(amount, currencyCode, options) {
    const opts = options || {};
    const meta = getCurrencyMeta(currencyCode);
    const num = Number(amount) || 0;
    const abs = Math.abs(num);
    const decimals = opts.decimals !== undefined ? opts.decimals : meta.decimals;

    let formattedNum;
    try {
      formattedNum = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      }).format(abs);
    } catch (e) {
      formattedNum = abs.toFixed(decimals);
    }

    const prefix = num < -0.00001 ? '-' : (opts.showPlus && num > 0.00001 ? '+' : '');
    if (opts.codeSuffix) {
      return `${prefix}${meta.symbol}${formattedNum} ${meta.code}`;
    }
    return `${prefix}${meta.symbol}${formattedNum}`;
  }

  function formatCompact(amount, currencyCode) {
    const meta = getCurrencyMeta(currencyCode);
    const num = Number(amount) || 0;
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 1e6) return `${sign}${meta.symbol}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${meta.symbol}${(abs / 1e3).toFixed(1)}K`;
    return formatMoney(num, currencyCode);
  }

  async function fetchLiveUsdRates() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || data.result !== 'success' || !data.rates) {
        throw new Error('Unexpected exchange-rate payload');
      }
      const updated = {};
      Object.keys(CURRENCIES).forEach((code) => {
        updated[code] = data.rates[code] ? Number(data.rates[code]) : DEFAULT_RATES_PER_USD[code];
      });
      updated.USD = 1.0;
      return {
        rates: updated,
        updatedAt: new Date().toISOString(),
        source: 'Live FX (open.er-api.com)'
      };
    } finally {
      clearTimeout(timer);
    }
  }

  global.LedgerM2 = global.LedgerM2 || {};
  global.LedgerM2.FX = {
    CURRENCIES,
    DEFAULT_RATES_PER_USD,
    getCurrencyMeta,
    getRate,
    convert,
    txAmountInCurrency,
    formatMoney,
    formatCompact,
    fetchLiveUsdRates
  };
})(window);
