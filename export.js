/* ==========================================================================
   Meridian Ledger — Excel (.xls), CSV, and JSON Export/Import Utilities
   ========================================================================== */

(function (global) {
  'use strict';

  function xmlEscape(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function downloadBlob(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildWorksheetXml(name, headers, rows) {
    const safeName = xmlEscape(name.slice(0, 31));
    const headerCells = headers
      .map((h) => `<Cell ss:StyleID="sHeader"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`)
      .join('');

    const bodyRows = rows.map((row) => {
      const cells = row.map((val) => {
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<Cell ss:StyleID="sNum"><Data ss:Type="Number">${val}</Data></Cell>`;
        }
        return `<Cell><Data ss:Type="String">${xmlEscape(val)}</Data></Cell>`;
      }).join('');
      return `<Row>${cells}</Row>`;
    }).join('\n');

    return `
  <Worksheet ss:Name="${safeName}">
    <Table>
      <Row>${headerCells}</Row>
      ${bodyRows}
    </Table>
  </Worksheet>`;
  }

  /**
   * Generates a multi-worksheet SpreadsheetML (.xls) workbook compatible with
   * Microsoft Excel, Apple Numbers, and Google Sheets.
   */
  function exportStatementWorkbook(state, statementOptions) {
    const FX = global.LedgerM2.FX;
    const Statement = global.LedgerM2.Statement;
    const m = Statement.buildStatementModel(state, statementOptions);
    const base = m.baseCurrency;

    // Sheet 1: Statement Summary & Accounts
    const sheet1Rows = [
      ['Statement Period', `${m.bounds.displayStart} - ${m.bounds.displayEnd}`, 'Statement Ref', m.statementRef, 'Holder', state.profile.holderName, 'Base Currency', base, ''],
      ['Opening Balance', Number(m.openSummaryVal.toFixed(2)), 'Total Credits', Number(m.creditsSummaryVal.toFixed(2)), 'Total Debits', Number(m.debitsSummaryVal.toFixed(2)), 'Closing Balance', Number(m.closeSummaryVal.toFixed(2)), ''],
      ['', '', '', '', '', '', '', '', ''],
      ...m.accountRows.map((r) => [
        r.account.name,
        r.account.institution,
        r.account.country,
        r.account.currency,
        Number(r.openNative.toFixed(2)),
        Number(r.creditsNative.toFixed(2)),
        Number(r.debitsNative.toFixed(2)),
        Number(r.closeNative.toFixed(2)),
        Number(r.closeBase.toFixed(2))
      ])
    ];

    const sheet1 = buildWorksheetXml(
      'Monthly Statement',
      ['Account / Metric', 'Institution / Value', 'Country / Ref', 'CCY', 'Opening Native', 'Credits Native', 'Debits Native', 'Closing Native', `Closing (${base})`],
      sheet1Rows
    );

    // Sheet 2: Statement Itemized Ledger
    const sheet2Rows = m.ledgerRows.map((r) => [
      r.tx.date,
      r.tx.type,
      r.tx.merchant || r.tx.category,
      r.tx.description || '',
      r.accountDisplay,
      r.tx.category,
      r.tx.currency,
      Number(r.tx.amount),
      Number(r.debit.toFixed(2)),
      Number(r.credit.toFixed(2)),
      Number(r.runningBalance.toFixed(2)),
      r.tx.reference || ''
    ]);
    const sheet2 = buildWorksheetXml(
      'Statement Ledger',
      ['Date', 'Type', 'Merchant', 'Description', 'Account', 'Category', 'Native CCY', 'Native Amount', `Debit (${m.ledgerCurrency})`, `Credit (${m.ledgerCurrency})`, `Running Bal (${m.ledgerCurrency})`, 'Reference'],
      sheet2Rows
    );

    // Sheet 3: Full Transactions History
    const sheet3Rows = state.transactions
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((tx) => {
        const acc = state.accounts.find((a) => a.id === tx.accountId);
        return [
          tx.date,
          tx.type,
          acc ? acc.name : tx.accountId,
          tx.category,
          tx.merchant || '',
          tx.description || '',
          tx.billCurrency || tx.currency,
          Number(tx.billAmount || tx.amount),
          tx.currency,
          Number(tx.amount),
          Number(FX.txAmountInCurrency(tx, base, state.fx.rates).toFixed(2)),
          Number(tx.fxRateToBaseLocked || 1)
        ];
      });
    const sheet3 = buildWorksheetXml(
      'All Transactions',
      ['Date', 'Type', 'Account', 'Category', 'Merchant', 'Description', 'Bill CCY', 'Bill Amount', 'Settled CCY', 'Settled Amount', `Equivalent (${base})`, 'Locked FX Rate'],
      sheet3Rows
    );

    // Sheet 4: Assets & Holdings
    const sheet4Rows = state.assets.map((ast) => [
      ast.name,
      ast.assetClass,
      ast.country,
      ast.currency,
      Number(ast.units || 1),
      Number(ast.costBasis || 0),
      Number(ast.currentValue || 0),
      Number(FX.convert(ast.currentValue, ast.currency, base, state.fx.rates).toFixed(2)),
      ast.valuationDate || ''
    ]);
    const sheet4 = buildWorksheetXml(
      'Assets & Holdings',
      ['Asset Name', 'Class', 'Country', 'Currency', 'Units', 'Cost Basis (Native)', 'Current Value (Native)', `Base Value (${base})`, 'Valuation Date'],
      sheet4Rows
    );

    // Sheet 5: FX Rates
    const sheet5Rows = Object.keys(FX.CURRENCIES).map((code) => [
      code,
      FX.CURRENCIES[code].name,
      Number(state.fx.rates[code] || FX.DEFAULT_RATES_PER_USD[code] || 1),
      Number(FX.getRate(code, base, state.fx.rates).toFixed(6))
    ]);
    const sheet5 = buildWorksheetXml(
      'FX Rates',
      ['Currency', 'Name', 'Units per 1 USD', `Rate to ${base}`],
      sheet5Rows
    );

    const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Font ss:FontName="Calibri" ss:Size="11"/>
    </Style>
    <Style ss:ID="sHeader">
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#1A73E8" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="sNum">
      <NumberFormat ss:Format="#,##0.00"/>
    </Style>
  </Styles>
  ${sheet1}
  ${sheet2}
  ${sheet3}
  ${sheet4}
  ${sheet5}
</Workbook>`;

    downloadBlob(`Meridian_Statement_${m.ym}_${base}.xls`, workbookXml, 'application/vnd.ms-excel');
  }

  function csvCell(val) {
    const s = String(val === null || val === undefined ? '' : val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportStatementCsv(state, statementOptions) {
    const m = global.LedgerM2.Statement.buildStatementModel(state, statementOptions);
    const headers = ['Date', 'Type', 'Merchant', 'Description', 'Account', 'Category', 'Native', 'FX', `Debit (${m.ledgerCurrency})`, `Credit (${m.ledgerCurrency})`, `Balance (${m.ledgerCurrency})`, 'Reference'];
    const lines = [headers.map(csvCell).join(',')];
    m.ledgerRows.forEach((r) => {
      lines.push([
        r.tx.date,
        r.tx.type,
        r.tx.merchant || r.tx.category,
        r.tx.description || '',
        r.accountDisplay,
        r.tx.category,
        r.nativeDisplay,
        r.rateDisplay,
        r.debit ? r.debit.toFixed(2) : '0.00',
        r.credit ? r.credit.toFixed(2) : '0.00',
        r.runningBalance.toFixed(2),
        r.tx.reference || ''
      ].map(csvCell).join(','));
    });
    downloadBlob(`Meridian_Statement_${m.ym}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
  }

  function exportTransactionsCsv(state) {
    const FX = global.LedgerM2.FX;
    const base = state.profile.baseCurrency || 'USD';
    const headers = ['Date', 'Type', 'Account', 'Category', 'Merchant', 'Description', 'Currency', 'Amount', `Base (${base})`, 'LockedRate'];
    const lines = [headers.map(csvCell).join(',')];
    state.transactions.forEach((tx) => {
      const acc = state.accounts.find((a) => a.id === tx.accountId);
      lines.push([
        tx.date,
        tx.type,
        acc ? acc.name : tx.accountId,
        tx.category,
        tx.merchant || '',
        tx.description || '',
        tx.currency,
        tx.amount,
        FX.txAmountInCurrency(tx, base, state.fx.rates).toFixed(2),
        tx.fxRateToBaseLocked || 1
      ].map(csvCell).join(','));
    });
    downloadBlob(`Meridian_Transactions_${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
  }

  function exportJsonBackup(state) {
    downloadBlob(
      `Meridian_Ledger_Backup_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(state, null, 2),
      'application/json'
    );
  }

  function parseCsvText(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell.trim());
          cell = '';
        } else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && text[i + 1] === '\n') i++;
          row.push(cell.trim());
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  global.LedgerM2 = global.LedgerM2 || {};
  global.LedgerM2.Export = {
    exportStatementWorkbook,
    exportStatementCsv,
    exportTransactionsCsv,
    exportJsonBackup,
    parseCsvText
  };
})(window);
