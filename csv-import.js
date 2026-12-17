/* Eva CSV import helpers. Pure functions shared by the browser app and Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EvaCSV = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function countDelimiters(line) {
    const counts = { ',': 0, ';': 0, '\t': 0 };
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"' && quoted) { i++; continue; }
      if (ch === '"') quoted = !quoted;
      else if (!quoted && Object.prototype.hasOwnProperty.call(counts, ch)) counts[ch]++;
    }
    return counts;
  }

  function detectDelimiter(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim()).slice(0, 10);
    // The delimiter that shows a heading row earliest wins: a preamble line such as "Account: Main, Sort code ..."
    // can use a different one from the table. Ties go to the one giving the heading more columns.
    let best = null;
    for (const d of [',', ';', '\t']) {
      let rows;
      try { rows = splitRows(lines.join('\n'), d); } catch { continue; }
      const at = rows.findIndex(looksLikeHeader);
      if (at >= 0 && (!best || at < best.at || (at === best.at && rows[at].length > best.cells))) best = { d, at, cells: rows[at].length };
    }
    if (best) return best.d;
    // No heading found: use the first line that has a delimiter, as a preamble line often has none.
    for (const line of lines) {
      const ranked = Object.entries(countDelimiters(line)).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1]) return ranked[0][0];
    }
    return ',';
  }

  // A heading row has at least two columns and names a date column and an amount (or money in / out) column.
  function looksLikeHeader(row) {
    if (row.length < 2) return false;
    const m = guessMapping(row.map(h => String(h).trim()));
    return m.date >= 0 && (m.amount >= 0 || m.moneyIn >= 0 || m.moneyOut >= 0);
  }

  // Splits CSV text into rows of cells, honouring quotes. Empty rows are dropped.
  function splitRows(source, delimiter) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (quoted) {
        if (ch === '"' && source[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delimiter) { row.push(cell); cell = ''; }
      else if (ch === '\n') {
        row.push(cell.replace(/\r$/, ''));
        if (row.some(v => String(v).trim() !== '')) rows.push(row);
        row = []; cell = '';
      } else cell += ch;
    }
    if (quoted) throw new Error('The CSV has an unmatched quotation mark.');
    if (cell !== '' || row.length) {
      row.push(cell.replace(/\r$/, ''));
      if (row.some(v => String(v).trim() !== '')) rows.push(row);
    }
    return rows;
  }

  function parseCSV(text) {
    const source = String(text || '').replace(/^\uFEFF/, '');
    const delimiter = detectDelimiter(source);
    const rows = splitRows(source, delimiter);
    // Banks often put account details above the headings; skip up to 10 such lines.
    const found = rows.slice(0, 10).findIndex(looksLikeHeader);
    const preambleRows = found > 0 ? found : 0;
    if (rows.length - preambleRows < 2) throw new Error('The CSV does not contain transaction rows.');
    const headers = rows[preambleRows].map(h => String(h).trim());
    const data = rows.slice(preambleRows + 1);
    const width = headers.length;
    // Rows longer than the usual row (ignoring trailing empty cells) usually hold an unquoted comma, so their
    // columns may be shifted. An extra column on most rows is treated as an unnamed trailing column instead.
    const used = data.map(r => { let n = r.length; while (n && String(r[n - 1]).trim() === '') n--; return n; });
    const tally = new Map(); used.forEach(n => tally.set(n, (tally.get(n) || 0) + 1));
    const usual = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    const limit = Math.max(width, usual);
    const wideRows = used.map((n, i) => (n > limit ? i : -1)).filter(i => i >= 0);
    const normalizedRows = data.map(r => {
      if (r.length > width) return r.slice(0, width);
      return r.concat(Array(Math.max(0, width - r.length)).fill(''));
    });
    return { headers, rows: normalizedRows, delimiter, preambleRows, wideRows };
  }

  function normalizeHeader(value) {
    return String(value || '').normalize('NFKD').toLowerCase().replace(/[£$€()]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function findColumn(headers, aliases, contains = true) {
    const normalized = headers.map(normalizeHeader);
    const exact = aliases.map(normalizeHeader);
    for (const alias of exact) { const i = normalized.findIndex(h => h === alias); if (i >= 0) return i; }
    if (contains) {
      for (const alias of exact) { const i = normalized.findIndex(h => h.includes(alias)); if (i >= 0) return i; }
    }
    return -1;
  }

  function guessMapping(headers) {
    const date = findColumn(headers, ['date', 'transaction date', 'completed date', 'created date', 'posted date', 'booking date']);
    const description = findColumn(headers, ['description', 'transaction description', 'merchant', 'payee', 'details', 'memo', 'narrative', 'reference', 'name']);
    const moneyIn = findColumn(headers, ['money in', 'paid in', 'credit amount', 'credit', 'deposit', 'inflow']);
    const moneyOut = findColumn(headers, ['money out', 'paid out', 'debit amount', 'debit', 'withdrawal', 'outflow']);
    // A generic Amount column must be an exact match. Do not mistake Debit Amount for Amount.
    let amount = findColumn(headers, ['amount', 'transaction amount', 'value', 'amount gbp'], false);
    const category = findColumn(headers, ['category', 'spending category', 'transaction category'], false);
    const direction = findColumn(headers, ['transaction type', 'direction'], false);
    const status = findColumn(headers, ['status', 'payment status', 'transaction status'], false);
    const currency = findColumn(headers, ['currency', 'currency code', 'transaction currency'], false);
    return { date, description, amount, moneyIn, moneyOut, category, direction, status, currency };
  }

  function bankDate(value) {
    const v = String(value || '').trim();
    if (!v) return null;
    const iso = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[ T])/);
    if (iso) return validYMD(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const uk = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})(?:$|\s|T)/);
    if (uk) {
      let year = Number(uk[3]); if (year < 100) year += year < 70 ? 2000 : 1900;
      return validYMD(year, Number(uk[2]), Number(uk[1]));
    }
    const named = v.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})(?:$|\s|T)/);
    if (named) {
      const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
      const month = months.indexOf(named[2].slice(0, 3).toLowerCase());
      if (month >= 0) return validYMD(Number(named[3]), month + 1, Number(named[1]));
    }
    return null;
  }

  function validYMD(year, month, day) {
    const d = new Date(year, month - 1, day, 12);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  function csvMoney(value) {
    let v = String(value ?? '').trim();
    if (!v) return null;
    let negative = false;
    if (/^\(.*\)$/.test(v)) { negative = true; v = v.slice(1, -1); }
    v = v.replace(/[£$€\s]/g, '');
    // A comma is accepted only as a thousands separator (1,234.56). Removing any other comma would turn a decimal
    // comma (12,34 or 1.234,56) into 100 times the amount, so such values are refused.
    if (v.includes(',') && !/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?-?$/.test(v)) return null;
    v = v.replace(/,/g, '');
    if (v.endsWith('-')) { negative = true; v = v.slice(0, -1); }
    if (v.startsWith('+')) v = v.slice(1);
    if (v.startsWith('-')) { negative = true; v = v.slice(1); }
    if (!/^\d+(?:\.\d{1,4})?$/.test(v)) return null;
    const amount = Number(v);
    if (!Number.isFinite(amount)) return null;
    return negative ? -amount : amount;
  }

  function detectCurrency(amountValue, currencyValue) {
    const explicit = String(currencyValue ?? '').trim().toUpperCase();
    if (explicit) {
      if (['GBP', 'POUND', 'POUNDS', 'STERLING', '£'].includes(explicit)) return 'GBP';
      if (['EUR', 'EURO', 'EUROS', '€'].includes(explicit)) return 'EUR';
      if (['USD', 'US DOLLAR', 'US DOLLARS', String.fromCharCode(36)].includes(explicit)) return 'USD';
      if (/^(CAD|AUD|NZD|CHF|JPY|INR)$/.test(explicit)) return explicit;
      return explicit;
    }
    const raw = String(amountValue ?? '');
    const upper = raw.toUpperCase();
    if (raw.includes('€') || upper.includes('EUR')) return 'EUR';
    if (raw.includes(String.fromCharCode(36)) || upper.includes('USD')) return 'USD';
    if (raw.includes('£') || upper.includes('GBP')) return 'GBP';
    return 'GBP';
  }
  function classifyDirection(value, signedAmount, signMode) {
    const raw = normalizeHeader(value);
    if (/^(income|credit|deposit|paid in|money in|in)$/.test(raw)) return 'income';
    if (/^(expense|debit|payment|purchase|withdrawal|paid out|money out|out)$/.test(raw)) return 'expense';
    if (signMode === 'positive-expense') return signedAmount >= 0 ? 'expense' : 'income';
    if (signMode === 'positive-income') return signedAmount >= 0 ? 'income' : 'expense';
    return signedAmount >= 0 ? 'income' : 'expense';
  }

  const decimalCommaReason = raw => (/\d,\d{1,2}(?!\d)/.test(String(raw ?? ''))
    ? 'Amount uses a decimal comma (such as 12,34). Eva reads amounts like 12.34, so the row was skipped rather than guessed.' : null);

  function mapRows(table, mapping, signMode = 'signed') {
    const imported = [], skipped = [];
    const wide = new Set(table.wideRows || []);
    const hasSplit = mapping.moneyIn >= 0 || mapping.moneyOut >= 0;
    const hasAmount = mapping.amount >= 0;
    if (mapping.date < 0 || mapping.description < 0 || (!hasSplit && !hasAmount)) {
      throw new Error('Map a Date, Description and either Amount or Money In / Money Out before previewing.');
    }
    table.rows.forEach((row, index) => {
      const rowNumber = index + 2 + (table.preambleRows || 0);
      if (!row.some(v => String(v ?? '').trim() !== '')) return;
      if (wide.has(index)) { skipped.push({ row: rowNumber, reason: 'This row has more cells than the other rows (often an unquoted comma in a description), so its columns may be shifted. Check it in the file.' }); return; }
      const date = bankDate(row[mapping.date]);
      const description = String(row[mapping.description] ?? '').trim();
      const status = mapping.status >= 0 ? normalizeHeader(row[mapping.status]) : '';
      if (/^(declined|rejected|failed|cancelled|canceled|voided)$/.test(status)) { skipped.push({ row: rowNumber, reason: `Payment status is ${status}; it was not imported.` }); return; }
      if (/^(pending|unposted|uncleared)$/.test(status)) { skipped.push({ row: rowNumber, reason: `Payment status is ${status}; import it once it has cleared, as the amount or date can still change.` }); return; }
      if (!date) { skipped.push({ row: rowNumber, reason: 'Date is missing or not recognised.' }); return; }
      if (!description) { skipped.push({ row: rowNumber, reason: 'Description is blank.' }); return; }
      const currency = detectCurrency(hasSplit ? `${row[mapping.moneyIn] ?? ''} ${row[mapping.moneyOut] ?? ''}` : row[mapping.amount], mapping.currency >= 0 ? row[mapping.currency] : '');
      if (currency !== 'GBP') { skipped.push({ row: rowNumber, reason: `Currency ${currency} is not supported by this GBP-only import yet; row was not converted or imported.` }); return; }
      let signedAmount = null;
      if (hasSplit) {
        const incomingRaw = mapping.moneyIn >= 0 ? row[mapping.moneyIn] : '';
        const outgoingRaw = mapping.moneyOut >= 0 ? row[mapping.moneyOut] : '';
        const incoming = incomingRaw === '' ? 0 : csvMoney(incomingRaw);
        const outgoing = outgoingRaw === '' ? 0 : csvMoney(outgoingRaw);
        if ((incoming === null) || (outgoing === null)) { skipped.push({ row: rowNumber, reason: decimalCommaReason(incomingRaw) || decimalCommaReason(outgoingRaw) || 'Money In / Money Out contains an invalid amount.' }); return; }
        if (incoming > 0 && outgoing > 0) { skipped.push({ row: rowNumber, reason: 'Both Money In and Money Out are populated; check the row.' }); return; }
        signedAmount = Math.abs(incoming) - Math.abs(outgoing);
      } else {
        signedAmount = csvMoney(row[mapping.amount]);
        if (signedAmount === null) { skipped.push({ row: rowNumber, reason: decimalCommaReason(row[mapping.amount]) || 'Amount is blank or not a valid number.' }); return; }
      }
      if (Math.abs(signedAmount) < 0.000001) { skipped.push({ row: rowNumber, reason: 'Amount is zero.' }); return; }
      let type = classifyDirection(mapping.direction >= 0 ? row[mapping.direction] : '', signedAmount, signMode);
      if (hasSplit) type = signedAmount >= 0 ? 'income' : 'expense';
      const category = mapping.category >= 0 && String(row[mapping.category] ?? '').trim()
        ? String(row[mapping.category]).trim() : (type === 'income' ? 'Income' : 'Other');
      imported.push({
        date, description, category, type, amount: Math.abs(signedAmount), _row: rowNumber
      });
    });
    return { imported, skipped };
  }

  function markDuplicates(imported, existing) {
    const counts = new Map();
    (existing || []).forEach(t => {
      const key = [t.date, String(t.description || '').trim().toLowerCase(), t.type, Number(t.amount || 0).toFixed(2)].join('|');
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return (imported || []).map(t => {
      const key = [t.date, String(t.description || '').trim().toLowerCase(), t.type, Number(t.amount || 0).toFixed(2)].join('|');
      const remaining = counts.get(key) || 0;
      if (remaining > 0) counts.set(key, remaining - 1);
      return { ...t, duplicate: remaining > 0 };
    });
  }

  return { detectDelimiter, parseCSV, normalizeHeader, guessMapping, bankDate, csvMoney, detectCurrency, mapRows, markDuplicates };
});
