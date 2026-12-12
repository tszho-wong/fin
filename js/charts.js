/* ==========================================================================
   Meridian Ledger — Material 2 Pure SVG Charts (i18n Ready)
   ========================================================================== */

(function (global) {
  'use strict';

  const PALETTE = ['#1a73e8', '#00897b', '#f9ab00', '#e37400', '#8e24aa', '#d93025', '#00acc1', '#5f6368'];

  function renderWellbeingGauge(score, band, color) {
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    const r = 54;
    const c = 2 * Math.PI * r;
    const pct = Math.max(0, Math.min(100, Number(score) || 0));
    const dash = (pct / 100) * c;

    return `
      <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
        <svg width="136" height="136" viewBox="0 0 136 136" aria-label="Score ${pct} out of 100">
          <circle cx="68" cy="68" r="${r}" fill="none" stroke="#e8eaed" stroke-width="11"/>
          <circle cx="68" cy="68" r="${r}" fill="none" stroke="${color}" stroke-width="11"
            stroke-linecap="round"
            stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}"
            transform="rotate(-90 68 68)"/>
          <text x="68" y="65" text-anchor="middle" font-family="Roboto, sans-serif" font-size="28" font-weight="700" fill="#202124">${pct}</text>
          <text x="68" y="84" text-anchor="middle" font-family="Roboto, Noto Sans TC, sans-serif" font-size="11" fill="#5f6368">${zh ? '滿分 100' : 'OUT OF 100'}</text>
        </svg>
        <div>
          <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.06em;color:var(--md-text-secondary);font-weight:500;">${zh ? '健康評級' : 'Wellbeing Rating'}</div>
          <div style="font-size:20px;font-weight:600;color:${color};margin:4px 0;">${global.LedgerM2.Icons.escapeHtml(band)}</div>
          <div style="font-size:12px;color:var(--md-text-secondary);max-width:250px;">${zh ? '綜合儲蓄率、流動資金儲備、負債比率、外幣分散度及支出結構計算。' : 'Weighted across savings rate, liquid runway, debt ratio, FX resilience, and spending mix.'}</div>
        </div>
      </div>
    `;
  }

  function renderCashflowBarChart(series, baseCurrency) {
    const FX = global.LedgerM2.FX;
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    if (!series || !series.length) {
      return '<div class="empty-state">—</div>';
    }

    const w = 560;
    const h = 230;
    const padL = 62;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const maxVal = Math.max(100, ...series.map((d) => Math.max(d.income, d.expense)));
    const niceMax = Math.ceil(maxVal * 1.15);

    const groupW = plotW / series.length;
    const barW = Math.min(20, groupW * 0.28);
    const gap = 4;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const y = padT + plotH * (1 - t);
      const val = niceMax * t;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#e8eaed" stroke-width="1"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="Roboto Mono, monospace" font-size="10" fill="#80868b">${FX.formatCompact(val, baseCurrency)}</text>
      `;
    }).join('');

    const bars = series.map((d, i) => {
      const cx = padL + i * groupW + groupW / 2;
      const incH = (d.income / niceMax) * plotH;
      const expH = (d.expense / niceMax) * plotH;
      const incY = padT + plotH - incH;
      const expY = padT + plotH - expH;

      return `
        <g>
          <rect x="${(cx - barW - gap / 2).toFixed(1)}" y="${incY.toFixed(1)}" width="${barW}" height="${Math.max(1, incH).toFixed(1)}" rx="3" fill="var(--md-primary, #1a73e8)">
            <title>${d.label}: ${FX.formatMoney(d.income, baseCurrency)}</title>
          </rect>
          <rect x="${(cx + gap / 2).toFixed(1)}" y="${expY.toFixed(1)}" width="${barW}" height="${Math.max(1, expH).toFixed(1)}" rx="3" fill="#00897b">
            <title>${d.label}: ${FX.formatMoney(d.expense, baseCurrency)}</title>
          </rect>
          <text x="${cx.toFixed(1)}" y="${h - 10}" text-anchor="middle" font-family="Roboto, Noto Sans TC, sans-serif" font-size="11" fill="#5f6368">${d.label}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;">
        ${gridLines}
        ${bars}
      </svg>
      <div class="chart-legend">
        <span><span class="legend-dot" style="background:var(--md-primary, #1a73e8);"></span>${zh ? '收入' : 'Income'} (${baseCurrency})</span>
        <span><span class="legend-dot" style="background:#00897b;"></span>${zh ? '淨支出（已扣退款）' : 'Net Expenses'} (${baseCurrency})</span>
      </div>
    `;
  }

  function renderDonutChart(entriesMap, baseCurrency, emptyLabel, labelFormatter) {
    const FX = global.LedgerM2.FX;
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    const esc = global.LedgerM2.Icons.escapeHtml;
    const entries = Object.entries(entriesMap || {})
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1]);

    const total = entries.reduce((s, [, v]) => s + v, 0);
    if (!entries.length || total <= 0) {
      return `<div class="empty-state">${esc(emptyLabel || (zh ? '此期間暫無數據。' : 'No data for this period.'))}</div>`;
    }

    const r = 54;
    const cx = 74;
    const cy = 74;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const slices = entries.slice(0, 7).map(([key, val], idx) => {
      const label = labelFormatter ? labelFormatter(key) : key;
      const frac = val / total;
      const len = frac * circ;
      const color = PALETTE[idx % PALETTE.length];
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="22"
        stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}"
        stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"><title>${esc(label)}: ${FX.formatMoney(val, baseCurrency)} (${(frac * 100).toFixed(1)}%)</title></circle>`;
      offset += len;
      return { seg, label, val, frac, color };
    });

    const legendRows = slices.map((s) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;padding:4px 0;border-bottom:1px solid var(--md-border-subtle);">
        <span style="display:flex;align-items:center;gap:6px;min-width:0;">
          <span class="legend-dot" style="background:${s.color};margin:0;flex-shrink:0;"></span>
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(s.label)}</span>
        </span>
        <span class="mono" style="font-weight:500;white-space:nowrap;">${FX.formatMoney(s.val, baseCurrency)} <span style="color:var(--md-text-muted);">(${(s.frac * 100).toFixed(0)}%)</span></span>
      </div>
    `).join('');

    return `
      <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
        <svg width="148" height="148" viewBox="0 0 148 148" style="flex-shrink:0;">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#f1f3f4" stroke-width="22"/>
          ${slices.map((s) => s.seg).join('')}
          <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-family="Roboto, Noto Sans TC, sans-serif" font-size="10" fill="#5f6368">${zh ? '總計' : 'TOTAL'}</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="Roboto Mono, monospace" font-size="13" font-weight="700" fill="#202124">${FX.formatCompact(total, baseCurrency)}</text>
        </svg>
        <div style="flex:1;min-width:190px;">${legendRows}</div>
      </div>
    `;
  }

  function renderExposureBars(map, baseCurrency, labelFormatter) {
    const FX = global.LedgerM2.FX;
    const I18n = global.LedgerM2.I18n;
    const zh = I18n && I18n.getLang() === 'zh-HK';
    const esc = global.LedgerM2.Icons.escapeHtml;
    const entries = Object.entries(map || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    if (!entries.length || total <= 0) {
      return `<div class="empty-state">${zh ? '暫無正資產分佈。' : 'No positive asset exposure yet.'}</div>`;
    }

    return `<div style="display:flex;flex-direction:column;gap:12px;">` + entries.map(([key, val], idx) => {
      const pct = (val / total) * 100;
      const color = PALETTE[idx % PALETTE.length];
      const lbl = labelFormatter ? labelFormatter(key) : key;
      return `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;">
            <span style="font-weight:500;">${esc(lbl)}</span>
            <span class="mono">${FX.formatMoney(val, baseCurrency)} <span style="color:var(--md-text-muted);">(${pct.toFixed(1)}%)</span></span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct.toFixed(1)}%;background:${color};"></div>
          </div>
        </div>
      `;
    }).join('') + `</div>`;
  }

  global.LedgerM2 = global.LedgerM2 || {};
  global.LedgerM2.Charts = {
    renderWellbeingGauge,
    renderCashflowBarChart,
    renderDonutChart,
    renderExposureBars
  };
})(window);
