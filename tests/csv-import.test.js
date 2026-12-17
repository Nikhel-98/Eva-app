const test = require('node:test');
const assert = require('node:assert/strict');
const EvaCSV = require('../csv-import.js');

test('Lloyds / Halifax split Debit Amount and Credit Amount are mapped by direction', () => {
  const table = EvaCSV.parseCSV('Transaction Date,Description,Debit Amount,Credit Amount\n15/12/2026,Card payment,24.50,\n16 Dec 2026,Salary,,"2,400.00"');
  const mapping = EvaCSV.guessMapping(table.headers);
  assert.equal(mapping.moneyOut, 2);
  assert.equal(mapping.moneyIn, 3);
  const result = EvaCSV.mapRows(table, mapping);
  assert.equal(result.imported.length, 2);
  assert.deepEqual(result.imported.map(x => [x.type, x.amount]), [['expense', 24.5], ['income', 2400]]);
});

test('credit-card statements can treat positive Amount values as spending', () => {
  const table = EvaCSV.parseCSV('Date,Description,Amount\n16/12/2026,Train ticket,32.10\n17/12/2026,Refund,-5.00');
  const mapping = EvaCSV.guessMapping(table.headers);
  const result = EvaCSV.mapRows(table, mapping, 'positive-expense');
  assert.deepEqual(result.imported.map(x => [x.type, x.amount]), [['expense', 32.1], ['income', 5]]);
});

test('Monzo Category is not confused with Type', () => {
  const table = EvaCSV.parseCSV('Date,Time,Type,Name,Amount,Category\n2026-12-16,10:05,Card payment,Supermarket,-42.80,Groceries');
  const mapping = EvaCSV.guessMapping(table.headers);
  assert.equal(mapping.description, 3);
  assert.equal(mapping.category, 5);
  const result = EvaCSV.mapRows(table, mapping);
  assert.equal(result.imported[0].category, 'Groceries');
  assert.equal(result.imported[0].type, 'expense');
});

test('Barclays-style semicolon CSV and memo headers are supported', () => {
  const table = EvaCSV.parseCSV('Date;Memo;Amount\n16 Dec 2026;Electricity direct debit;-89.40');
  assert.equal(table.delimiter, ';');
  const mapping = EvaCSV.guessMapping(table.headers);
  assert.equal(mapping.description, 1);
  const result = EvaCSV.mapRows(table, mapping);
  assert.equal(result.imported[0].description, 'Electricity direct debit');
  assert.equal(result.imported[0].type, 'expense');
});

test('date parser accepts UK text dates and ISO timestamps but rejects invalid dates', () => {
  assert.equal(EvaCSV.bankDate('16 Dec 2026 14:32:00'), '2026-12-16');
  assert.equal(EvaCSV.bankDate('2026-12-16T23:59:00Z'), '2026-12-16');
  assert.equal(EvaCSV.bankDate('16/12/26 08:15'), '2026-12-16');
  assert.equal(EvaCSV.bankDate('31/02/2026'), null);
});

test('unreadable rows are counted and include a reason and source row number', () => {
  const table = EvaCSV.parseCSV('Date,Description,Amount\nnot-a-date,Unknown,-12\n16 Dec 2026,,12\n17 Dec 2026,Valid,not-money\n18 Dec 2026,Good,-10');
  const result = EvaCSV.mapRows(table, EvaCSV.guessMapping(table.headers));
  assert.equal(result.imported.length, 1);
  assert.equal(result.skipped.length, 3);
  assert.deepEqual(result.skipped.map(x => x.row), [2, 3, 4]);
  assert.match(result.skipped[0].reason, /Date/);
});

test('quoted delimiters, escaped quotes, and comma thousands are parsed correctly', () => {
  const table = EvaCSV.parseCSV('Date;Description;Amount\n16/12/2026;"Cafe; \"\"The Green\"\"";"1,234.56"');
  const result = EvaCSV.mapRows(table, EvaCSV.guessMapping(table.headers));
  assert.equal(result.imported[0].description, 'Cafe; "The Green"');
  assert.equal(result.imported[0].amount, 1234.56);
});
