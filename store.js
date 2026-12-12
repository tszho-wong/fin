/* ==========================================================================
   Meridian Ledger — Local-First Data Store, Branding, Scenarios & Demo Seed
   ========================================================================== */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'meridian_ledger_v1';

  const THEME_PRESETS = [
    { name: 'Google Blue', primary: '#1a73e8', dark: '#1557b0', light: '#e8f0fe' },
    { name: 'Material Teal', primary: '#00897b', dark: '#00695c', light: '#e0f2f1' },
    { name: 'Indigo Royal', primary: '#3949ab', dark: '#283593', light: '#e8eaf6' },
    { name: 'Emerald Green', primary: '#1e8e3e', dark: '#137333', light: '#e6f4ea' },
    { name: 'Deep Purple', primary: '#7b1fa2', dark: '#4a148c', light: '#f3e5f5' },
    { name: 'Crimson Red', primary: '#c5221f', dark: '#a50e0e', light: '#fce8e6' }
  ];

  const ACCOUNT_TYPES = {
    checking: { label: 'Checking / Current', isLiquid: true, isLiability: false },
    savings: { label: 'High-Yield Savings', isLiquid: true, isLiability: false },
    cash: { label: 'Cash Wallet', isLiquid: true, isLiability: false },
    investment: { label: 'Brokerage Cash', isLiquid: false, isLiability: false },
    credit_card: { label: 'Credit Card', isLiquid: false, isLiability: true },
    loan: { label: 'Loan / Mortgage', isLiquid: false, isLiability: true }
  };

  const CATEGORIES = [
    { id: 'Salary & Income', kind: 'income', essential: false, color: '#137333' },
    { id: 'Dividends & Interest', kind: 'income', essential: false, color: '#00897b' },
    { id: 'Consulting & Bonus', kind: 'income', essential: false, color: '#1a73e8' },
    { id: 'Housing & Utilities', kind: 'expense', essential: true, color: '#1a73e8' },
    { id: 'Groceries & Essentials', kind: 'expense', essential: true, color: '#00897b' },
    { id: 'Food & Dining', kind: 'expense', essential: false, color: '#f9ab00' },
    { id: 'Transport & Commute', kind: 'expense', essential: true, color: '#0097a7' },
    { id: 'Travel & Flights', kind: 'expense', essential: false, color: '#8e24aa' },
    { id: 'Healthcare & Insurance', kind: 'expense', essential: true, color: '#d93025' },
    { id: 'Shopping & Tech', kind: 'expense', essential: false, color: '#e37400' },
    { id: 'Subscriptions & Cloud', kind: 'expense', essential: false, color: '#5f6368' },
    { id: 'Taxes & Bank Fees', kind: 'expense', essential: true, color: '#80868b' },
    { id: 'Investment Contribution', kind: 'expense', essential: false, color: '#3949ab' },
    { id: 'Merchant Refund', kind: 'refund', essential: false, color: '#7b1fa2' },
    { id: 'FX Transfer', kind: 'transfer', essential: false, color: '#5f6368' },
    { id: 'Balance Adjustment', kind: 'adjustment', essential: false, color: '#80868b' }
  ];

  const ASSET_CLASSES = [
    'Equities & ETFs',
    'Fixed Deposit / Bonds',
    'Retirement / Pension',
    'Real Estate',
    'Crypto',
    'Commodities & Cash Equivalents'
  ];

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function shiftMonth(year, month1to12, deltaMonths) {
    const d = new Date(Date.UTC(year, month1to12 - 1 + deltaMonths, 1));
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
  }

  function dateInMonth(ym, day) {
    const [y, m] = ym.split('-').map(Number);
    const maxDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const clamped = Math.min(Math.max(1, day), maxDay);
    return `${ym}-${pad2(clamped)}`;
  }

  function currentYearMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
  }

  function buildDemoState() {
    const FX = global.LedgerM2.FX;
    const rates = Object.assign({}, FX.DEFAULT_RATES_PER_USD);
    const baseCurrency = 'USD';

    const curYM = currentYearMonth();
    const [curY, curM] = curYM.split('-').map(Number);
    const ym0 = curYM;
    const ym1 = shiftMonth(curY, curM, -1);
    const ym2 = shiftMonth(curY, curM, -2);
    const ym3 = shiftMonth(curY, curM, -3);

    const accounts = [
      {
        id: 'acc_us_chase',
        name: 'Chase Total Checking',
        institution: 'JPMorgan Chase',
        country: 'US',
        type: 'checking',
        currency: 'USD',
        maskedNumber: '•••• 4821',
        openingBalance: 14200,
        includeInNetWorth: true,
        color: '#1a73e8',
        logoDataUrl: '',
        notes: 'Primary USD operating & salary account'
      },
      {
        id: 'acc_hk_hsbc',
        name: 'HSBC One HKD',
        institution: 'HSBC Hong Kong',
        country: 'HK',
        type: 'savings',
        currency: 'HKD',
        maskedNumber: '•••• 6618',
        openingBalance: 145000,
        includeInNetWorth: true,
        color: '#c5221f',
        logoDataUrl: '',
        notes: 'Hong Kong liquid reserve & Asia travel settlement'
      },
      {
        id: 'acc_sg_dbs',
        name: 'DBS Multiplier Account',
        institution: 'DBS Bank',
        country: 'SG',
        type: 'savings',
        currency: 'SGD',
        maskedNumber: '•••• 9104',
        openingBalance: 26500,
        includeInNetWorth: true,
        color: '#e37400',
        logoDataUrl: '',
        notes: 'Singapore high-yield savings & APAC expenses'
      },
      {
        id: 'acc_uk_hsbc',
        name: 'HSBC UK Premier',
        institution: 'HSBC Bank plc',
        country: 'GB',
        type: 'checking',
        currency: 'GBP',
        maskedNumber: '•••• 3319',
        openingBalance: 6400,
        includeInNetWorth: true,
        color: '#00897b',
        logoDataUrl: '',
        notes: 'UK GBP reserve & Europe travel card'
      },
      {
        id: 'acc_eu_revolut',
        name: 'Revolut EUR Vault',
        institution: 'Revolut Bank UAB',
        country: 'EU',
        type: 'savings',
        currency: 'EUR',
        maskedNumber: '•••• 7752',
        openingBalance: 5100,
        includeInNetWorth: true,
        color: '#7b1fa2',
        logoDataUrl: '',
        notes: 'Eurozone multi-currency reserve'
      },
      {
        id: 'acc_us_amex',
        name: 'Amex Sapphire Card',
        institution: 'American Express',
        country: 'US',
        type: 'credit_card',
        currency: 'USD',
        maskedNumber: '•••• 1008',
        openingBalance: -920,
        includeInNetWorth: true,
        color: '#5f6368',
        logoDataUrl: '',
        notes: 'Monthly statement card paid in full'
      }
    ];

    function makeTx(id, ym, day, type, accountId, amount, category, merchant, description, extra) {
      const acc = accounts.find((a) => a.id === accountId);
      const cur = acc ? acc.currency : 'USD';
      const lockedRate = FX.getRate(cur, baseCurrency, rates);
      return Object.assign(
        {
          id,
          date: dateInMonth(ym, day),
          type,
          accountId,
          toAccountId: '',
          amount,
          toAmount: 0,
          currency: cur,
          toCurrency: '',
          billAmount: amount,
          billCurrency: cur,
          linkedTxId: '',
          fxRateToBaseLocked: Number(lockedRate.toFixed(6)),
          lockedBaseCurrency: baseCurrency,
          category,
          merchant,
          description,
          reference: `REF-${id.slice(-5).toUpperCase()}`
        },
        extra || {}
      );
    }

    const transactions = [
      // Month -3
      makeTx('tx_m3_01', ym3, 1, 'income', 'acc_us_chase', 7850, 'Salary & Income', 'Northstar Tech Inc.', 'Monthly Payroll Deposit'),
      makeTx('tx_m3_02', ym3, 3, 'expense', 'acc_us_chase', 2350, 'Housing & Utilities', 'Avalon Residences', 'Monthly Apartment Lease'),
      makeTx('tx_m3_03', ym3, 7, 'expense', 'acc_sg_dbs', 680, 'Food & Dining', 'Tiong Bahru Market & Bistro', 'Singapore dining & groceries'),
      makeTx('tx_m3_04', ym3, 14, 'expense', 'acc_uk_hsbc', 410, 'Transport & Commute', 'TfL & National Rail', 'London transit pass & rail'),
      makeTx('tx_m3_05', ym3, 20, 'expense', 'acc_us_amex', 520, 'Shopping & Tech', 'Apple Store', 'Accessories & peripherals'),
      makeTx('tx_m3_06', ym3, 25, 'income', 'acc_sg_dbs', 1150, 'Dividends & Interest', 'SGX ETF Distribution', 'Quarterly STI ETF dividend'),

      // Month -2
      makeTx('tx_m2_01', ym2, 1, 'income', 'acc_us_chase', 7850, 'Salary & Income', 'Northstar Tech Inc.', 'Monthly Payroll Deposit'),
      makeTx('tx_m2_02', ym2, 3, 'expense', 'acc_us_chase', 2350, 'Housing & Utilities', 'Avalon Residences', 'Monthly Apartment Lease'),
      makeTx('tx_m2_03', ym2, 9, 'expense', 'acc_us_amex', 640, 'Groceries & Essentials', 'Whole Foods Market', 'Weekly groceries & household'),
      makeTx('tx_m2_04', ym2, 12, 'expense', 'acc_eu_revolut', 490, 'Travel & Flights', 'Lufthansa', 'Regional flight booking'),
      makeTx('tx_m2_05', ym2, 18, 'income', 'acc_uk_hsbc', 950, 'Consulting & Bonus', 'Advisory Retainer', 'UK product architecture review'),
      makeTx('tx_m2_06', ym2, 24, 'expense', 'acc_hk_hsbc', 4280, 'Healthcare & Insurance', 'Bupa Hong Kong', 'Regional medical coverage'),

      // Month -1
      makeTx('tx_m1_01', ym1, 1, 'income', 'acc_us_chase', 7950, 'Salary & Income', 'Northstar Tech Inc.', 'Monthly Payroll Deposit'),
      makeTx('tx_m1_02', ym1, 3, 'expense', 'acc_us_chase', 2350, 'Housing & Utilities', 'Avalon Residences', 'Monthly Apartment Lease'),
      makeTx('tx_m1_03', ym1, 6, 'expense', 'acc_us_amex', 585, 'Groceries & Essentials', 'Trader Joe\'s & Whole Foods', 'Monthly groceries'),
      makeTx('tx_m1_04', ym1, 11, 'transfer', 'acc_us_chase', 1500, 'FX Transfer', 'Wise FX Wire', 'USD to SGD liquidity rebalance', {
        toAccountId: 'acc_sg_dbs',
        toAmount: 2010,
        toCurrency: 'SGD'
      }),
      makeTx('tx_m1_05', ym1, 16, 'expense', 'acc_sg_dbs', 740, 'Food & Dining', 'Lau Pa Sat & Dining', 'APAC client & personal dining'),
      makeTx('tx_m1_06', ym1, 21, 'expense', 'acc_uk_hsbc', 320, 'Subscriptions & Cloud', 'Cloud & Media Bundle', 'Annual cloud & productivity tools'),
      makeTx('tx_m1_07', ym1, 26, 'income', 'acc_hk_hsbc', 9800, 'Dividends & Interest', 'HKEX Tracker Fund (2800)', 'Semi-annual HKD ETF dividend'),

      // Current Month (includes cross-currency bill & partial refund examples!)
      makeTx('tx_m0_01', ym0, 1, 'income', 'acc_us_chase', 7950, 'Salary & Income', 'Northstar Tech Inc.', 'Monthly Direct Deposit Payroll'),
      makeTx('tx_m0_02', ym0, 2, 'expense', 'acc_us_chase', 2350, 'Housing & Utilities', 'Avalon Residences', 'Apartment Lease & Water Utility'),
      makeTx('tx_m0_03', ym0, 4, 'expense', 'acc_us_amex', 318.4, 'Groceries & Essentials', 'Whole Foods Market', 'Fresh groceries & pantry restock'),
      makeTx('tx_m0_04', ym0, 5, 'expense', 'acc_hk_hsbc', 1420, 'Travel & Flights', 'JR East Tokyo Rail (Bill in JPY)', 'Cross-currency rail pass billed in JPY settled in HKD', {
        billAmount: 27600,
        billCurrency: 'JPY'
      }),
      makeTx('tx_m0_05', ym0, 7, 'transfer', 'acc_us_chase', 1000, 'FX Transfer', 'Revolut FX Wire', 'Top-up EUR reserve for travel', {
        toAccountId: 'acc_eu_revolut',
        toAmount: 921.5,
        toCurrency: 'EUR'
      }),
      makeTx('tx_m0_06', ym0, 9, 'income', 'acc_sg_dbs', 1850, 'Consulting & Bonus', 'APAC Tech Advisory', 'Architecture workshop honorarium'),
      makeTx('tx_m0_07', ym0, 10, 'expense', 'acc_us_amex', 289.0, 'Shopping & Tech', 'Uniqlo & Muji Flagship', 'Winter apparel order'),
      makeTx('tx_m0_08', ym0, 11, 'refund', 'acc_us_amex', 84.5, 'Shopping & Tech', 'Uniqlo & Muji Flagship', 'Partial refund for returned jacket size', {
        linkedTxId: 'tx_m0_07',
        billAmount: 84.5,
        billCurrency: 'USD'
      }),
      makeTx('tx_m0_09', ym0, 12, 'expense', 'acc_uk_hsbc', 245, 'Transport & Commute', 'Heathrow Express & TfL', 'UK transit & rail fare'),
      makeTx('tx_m0_10', ym0, 13, 'transfer', 'acc_us_chase', 1100, 'FX Transfer', 'Amex Autopay', 'Credit card statement settlement', {
        toAccountId: 'acc_us_amex',
        toAmount: 1100,
        toCurrency: 'USD'
      })
    ];

    const assets = [
      {
        id: 'ast_vti',
        name: 'Vanguard Total Stock Market ETF (VTI)',
        assetClass: 'Equities & ETFs',
        country: 'US',
        currency: 'USD',
        accountId: 'acc_us_chase',
        units: 210,
        costBasis: 48200,
        currentValue: 61450,
        valuationDate: dateInMonth(ym0, 12),
        notes: 'Core US equity index allocation'
      },
      {
        id: 'ast_hk_2800',
        name: 'Tracker Fund of Hong Kong (2800.HK)',
        assetClass: 'Equities & ETFs',
        country: 'HK',
        currency: 'HKD',
        accountId: 'acc_hk_hsbc',
        units: 4500,
        costBasis: 86000,
        currentValue: 94500,
        valuationDate: dateInMonth(ym0, 12),
        notes: 'HKEX Hang Seng Index ETF'
      },
      {
        id: 'ast_sg_ssb',
        name: 'Singapore Savings Bonds (SSB)',
        assetClass: 'Fixed Deposit / Bonds',
        country: 'SG',
        currency: 'SGD',
        accountId: 'acc_sg_dbs',
        units: 1,
        costBasis: 30000,
        currentValue: 31650,
        valuationDate: dateInMonth(ym0, 12),
        notes: 'Sovereign-backed SGD liquidity ladder'
      },
      {
        id: 'ast_uk_isa',
        name: 'FTSE Global All Cap Index (UK ISA)',
        assetClass: 'Retirement / Pension',
        country: 'GB',
        currency: 'GBP',
        accountId: 'acc_uk_hsbc',
        units: 140,
        costBasis: 14500,
        currentValue: 17900,
        valuationDate: dateInMonth(ym0, 12),
        notes: 'Tax-advantaged UK global equity ISA'
      }
    ];

    const scenarios = [
      {
        id: 'scn_japan_trip',
        name: 'Tokyo & Kyoto 7-Day Trip',
        currency: 'JPY',
        baseCost: 340000,
        bufferPct: 10,
        fundingAccountId: 'acc_hk_hsbc',
        monthsAhead: 2,
        items: [
          { label: 'Flights (HKG ↔ NRT)', amount: 115000 },
          { label: 'Hotels (6 nights)', amount: 120000 },
          { label: 'Dining, JR Rail & Shopping', amount: 105000 }
        ]
      },
      {
        id: 'scn_workstation',
        name: 'Studio Display & Mac Upgrade',
        currency: 'USD',
        baseCost: 2600,
        bufferPct: 5,
        fundingAccountId: 'acc_us_chase',
        monthsAhead: 0,
        items: []
      }
    ];

    return {
      version: 2,
      system: {
        appName: 'Meridian Ledger',
        appSubtitle: 'Multi-Currency Wealth & Statements',
        logoDataUrl: '',
        themeColor: '#1a73e8',
        language: 'en'
      },
      profile: {
        holderName: 'Alex Mercer',
        holderSubtitle: 'Global Multi-Currency Private Portfolio',
        baseCurrency,
        statementFooterNote: 'Generated by Meridian Ledger. Multi-currency figures reflect locked transaction rates and configured spot valuation rates.'
      },
      fx: {
        base: 'USD',
        rates,
        updatedAt: new Date().toISOString(),
        source: 'Built-in Reference Rates'
      },
      accounts,
      transactions,
      assets,
      scenarios
    };
  }

  function buildEmptyState() {
    const FX = global.LedgerM2.FX;
    return {
      version: 2,
      system: {
        appName: 'Meridian Ledger',
        appSubtitle: 'Multi-Currency Wealth & Statements',
        logoDataUrl: '',
        themeColor: '#1a73e8',
        language: 'en'
      },
      profile: {
        holderName: 'Account Holder',
        holderSubtitle: 'Personal Multi-Currency Portfolio',
        baseCurrency: 'USD',
        statementFooterNote: 'Generated locally.'
      },
      fx: {
        base: 'USD',
        rates: Object.assign({}, FX.DEFAULT_RATES_PER_USD),
        updatedAt: new Date().toISOString(),
        source: 'Built-in Reference Rates'
      },
      accounts: [],
      transactions: [],
      assets: [],
      scenarios: []
    };
  }

  function migrateState(parsed) {
    const FX = global.LedgerM2.FX;
    parsed.system = Object.assign(
      {
        appName: 'Meridian Ledger',
        appSubtitle: 'Multi-Currency Wealth & Statements',
        logoDataUrl: '',
        themeColor: '#1a73e8',
        language: 'en'
      },
      parsed.system || {}
    );
    parsed.profile = Object.assign(
      { holderName: 'Account Holder', holderSubtitle: 'Multi-Currency Portfolio', baseCurrency: 'USD', statementFooterNote: '' },
      parsed.profile || {}
    );
    parsed.fx = Object.assign(
      { base: 'USD', rates: Object.assign({}, FX.DEFAULT_RATES_PER_USD), updatedAt: new Date().toISOString(), source: 'Saved' },
      parsed.fx || {}
    );
    parsed.accounts = (Array.isArray(parsed.accounts) ? parsed.accounts : []).map((a) =>
      Object.assign({ logoDataUrl: '', color: '#1a73e8', includeInNetWorth: true }, a)
    );
    parsed.transactions = (Array.isArray(parsed.transactions) ? parsed.transactions : []).map((t) =>
      Object.assign(
        {
          billAmount: t.amount,
          billCurrency: t.currency,
          linkedTxId: ''
        },
        t
      )
    );
    parsed.assets = Array.isArray(parsed.assets) ? parsed.assets : [];
    parsed.scenarios = Array.isArray(parsed.scenarios) ? parsed.scenarios : [];
    return parsed;
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = buildDemoState();
        saveState(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.accounts)) {
        const seeded = buildDemoState();
        saveState(seeded);
        return seeded;
      }
      return migrateState(parsed);
    } catch (err) {
      return buildDemoState();
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Failed to persist state:', err);
    }
  }

  let state = loadState();
  const listeners = new Set();

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function notify() {
    saveState(state);
    listeners.forEach((fn) => fn(state));
  }

  function getState() {
    return state;
  }

  function setBaseCurrency(currency) {
    state.profile.baseCurrency = currency;
    notify();
  }

  function updateSystem(patch) {
    state.system = Object.assign({}, state.system, patch);
    notify();
  }

  function updateProfile(patch) {
    state.profile = Object.assign({}, state.profile, patch);
    notify();
  }

  function updateFxRates(rates, source, updatedAt) {
    state.fx = {
      base: 'USD',
      rates: Object.assign({}, state.fx.rates, rates, { USD: 1.0 }),
      source: source || 'Manual Edit',
      updatedAt: updatedAt || new Date().toISOString()
    };
    notify();
  }

  function upsertAccount(acc) {
    const idx = state.accounts.findIndex((a) => a.id === acc.id);
    if (idx >= 0) {
      state.accounts[idx] = Object.assign({}, state.accounts[idx], acc);
    } else {
      state.accounts.push(Object.assign({ id: uid('acc'), includeInNetWorth: true, color: '#1a73e8', logoDataUrl: '' }, acc));
    }
    notify();
  }

  function deleteAccount(id) {
    state.accounts = state.accounts.filter((a) => a.id !== id);
    state.transactions = state.transactions.filter((t) => t.accountId !== id && t.toAccountId !== id);
    notify();
  }

  function upsertTransaction(tx) {
    const idx = state.transactions.findIndex((t) => t.id === tx.id);
    if (idx >= 0) {
      state.transactions[idx] = Object.assign({}, state.transactions[idx], tx);
    } else {
      state.transactions.push(Object.assign({ id: uid('tx') }, tx));
    }
    notify();
  }

  function deleteTransaction(id) {
    state.transactions = state.transactions.filter((t) => t.id !== id);
    notify();
  }

  function upsertAsset(asset) {
    const idx = state.assets.findIndex((a) => a.id === asset.id);
    if (idx >= 0) {
      state.assets[idx] = Object.assign({}, state.assets[idx], asset);
    } else {
      state.assets.push(Object.assign({ id: uid('ast') }, asset));
    }
    notify();
  }

  function deleteAsset(id) {
    state.assets = state.assets.filter((a) => a.id !== id);
    notify();
  }

  function upsertScenario(scn) {
    const idx = state.scenarios.findIndex((s) => s.id === scn.id);
    if (idx >= 0) {
      state.scenarios[idx] = Object.assign({}, state.scenarios[idx], scn);
    } else {
      state.scenarios.push(Object.assign({ id: uid('scn') }, scn));
    }
    notify();
  }

  function deleteScenario(id) {
    state.scenarios = state.scenarios.filter((s) => s.id !== id);
    notify();
  }

  function importState(nextState) {
    if (!nextState || !Array.isArray(nextState.accounts) || !Array.isArray(nextState.transactions)) {
      throw new Error('Invalid backup JSON.');
    }
    state = migrateState(nextState);
    notify();
  }

  function resetDemo() {
    const lang = state.system && state.system.language;
    state = buildDemoState();
    if (lang) state.system.language = lang;
    notify();
  }

  function clearAll() {
    const lang = state.system && state.system.language;
    state = buildEmptyState();
    if (lang) state.system.language = lang;
    notify();
  }

  global.LedgerM2 = global.LedgerM2 || {};
  global.LedgerM2.Store = {
    THEME_PRESETS,
    ACCOUNT_TYPES,
    CATEGORIES,
    ASSET_CLASSES,
    currentYearMonth,
    shiftMonth,
    dateInMonth,
    getState,
    subscribe,
    setBaseCurrency,
    updateSystem,
    updateProfile,
    updateFxRates,
    upsertAccount,
    deleteAccount,
    upsertTransaction,
    deleteTransaction,
    upsertAsset,
    deleteAsset,
    upsertScenario,
    deleteScenario,
    importState,
    resetDemo,
    clearAll
  };
})(window);
