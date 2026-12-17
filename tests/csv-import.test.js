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

test('identical purchases within one statement are retained as separate rows',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount\n16/12/2026,Coffee,-3.50\n16/12/2026,Coffee,-3.50');
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.equal(result.imported.length,2);
 const marked=EvaCSV.markDuplicates(result.imported,[]);
 assert.deepEqual(marked.map(x=>x.duplicate),[false,false]);
});

test('an imported row is flagged only when an existing transaction matches its occurrence',()=>{
 const rows=[{date:'2026-12-16',description:'Coffee',type:'expense',amount:3.5},{date:'2026-12-16',description:'Coffee',type:'expense',amount:3.5}];
 assert.deepEqual(EvaCSV.markDuplicates(rows,[]).map(x=>x.duplicate),[false,false]);
 assert.deepEqual(EvaCSV.markDuplicates(rows,[rows[0]]).map(x=>x.duplicate),[true,false]);
});

test('declined card payments are skipped when a status column is mapped',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount,Status\n16/12/2026,Coffee,-3.50,Completed\n16/12/2026,Online order,-42.00,Declined');
 const mapping=EvaCSV.guessMapping(table.headers);
 assert.equal(mapping.status,3);
 const result=EvaCSV.mapRows(table,mapping);
 assert.equal(result.imported.length,1);
 assert.equal(result.skipped.length,1);
 assert.match(result.skipped[0].reason,/declined/i);
});

test('euro and dollar statement rows are not silently imported as pounds',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount\n16/12/2026,Coffee,€3.50\n16/12/2026,Book,$12.00\n16/12/2026,Bus,£2.00');
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.deepEqual(result.imported.map(x=>x.amount),[2]);
 assert.equal(result.skipped.length,2);
 assert.match(result.skipped[0].reason,/EUR/);
 assert.match(result.skipped[1].reason,/USD/);
});

test('currency code column overrides symbol-free amounts and non-GBP rows are skipped',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount,Currency\n16/12/2026,Coffee,3.50,EUR\n16/12/2026,Bus,2.00,GBP');
 const mapping=EvaCSV.guessMapping(table.headers);
 assert.equal(mapping.currency,3);
 const result=EvaCSV.mapRows(table,mapping);
 assert.equal(result.imported.length,1);
 assert.equal(result.imported[0].amount,2);
 assert.equal(result.skipped.length,1);
});

test('lines above the column headings (a statement preamble) are skipped and row numbers still match the file',()=>{
 const table=EvaCSV.parseCSV('Account name,Everyday account\nSort code,00-00-00\nDate,Description,Amount\n16/12/2026,Coffee,-3.50\nbad-date,Lunch,-8.00');
 assert.deepEqual(table.headers,['Date','Description','Amount']);
 assert.equal(table.preambleRows,2);
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.equal(result.imported.length,1);
 assert.equal(result.imported[0]._row,4);
 assert.equal(result.skipped[0].row,5);
});

test('a semicolon statement with a preamble line is still read as semicolon-separated',()=>{
 const table=EvaCSV.parseCSV('Statement for fictional account\nDate;Description;Amount\n16/12/2026;Coffee;-3,50\n17/12/2026;Bus;-2.00');
 assert.equal(table.delimiter,';');
 assert.deepEqual(table.headers,['Date','Description','Amount']);
});

test('without a recognisable heading row the first row is used, as before',()=>{
 const table=EvaCSV.parseCSV('When,What,How much\n16/12/2026,Coffee,-3.50');
 assert.equal(table.preambleRows,0);
 assert.deepEqual(table.headers,['When','What','How much']);
});

test('a row with more cells than the others is skipped, because its columns may be shifted',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount\n16/12/2026,Shop, Ltd,-3.50\n17/12/2026,Bus,-2.00\n18/12/2026,Trailing comma,-1.00,');
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.deepEqual(result.imported.map(x=>x.description),['Bus','Trailing comma']);
 assert.equal(result.skipped.length,1);
 assert.equal(result.skipped[0].row,2);
 assert.match(result.skipped[0].reason,/more cells/);
});

test('an extra column on every row (no heading for it) does not skip anything',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount\n16/12/2026,Coffee,-3.50,996.50\n17/12/2026,Bus,-2.00,994.50');
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.equal(result.imported.length,2);
 assert.equal(result.skipped.length,0);
});

test('pending rows are skipped until they clear',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount,Status\n16/12/2026,Coffee,-3.50,Completed\n17/12/2026,Hotel hold,-120.00,Pending');
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.equal(result.imported.length,1);
 assert.match(result.skipped[0].reason,/pending/i);
});

test('an amount written with a foreign currency code is reported as that currency, not as a bad number',()=>{
 const table=EvaCSV.parseCSV('Date,Description,Amount\n16/12/2026,Museum,12.00 EUR\n16/12/2026,Bus,2.00');
 const result=EvaCSV.mapRows(table,EvaCSV.guessMapping(table.headers));
 assert.deepEqual(result.imported.map(x=>x.amount),[2]);
 assert.match(result.skipped[0].reason,/Currency EUR/);
});

// PR #5 review: a decimal comma used to lose its comma and import 100 times the amount.
test('decimal-comma amounts are refused with a reason, never imported as 100 times the value', () => {
  const t = EvaCSV.parseCSV('Date;Description;Amount\n01/12/2026;Coffee;-12,34\n02/12/2026;Pay;1500,00\n03/12/2026;Rent;-1.234,56\n');
  const r = EvaCSV.mapRows(t, EvaCSV.guessMapping(t.headers), 'signed');
  assert.equal(r.imported.length, 0);
  assert.deepEqual(r.skipped.map(s => s.row), [2, 3, 4]);
  r.skipped.forEach(s => assert.match(s.reason, /decimal comma/));
});

test('decimal commas in Money In / Money Out are refused too', () => {
  const t = EvaCSV.parseCSV('Date;Description;Money In;Money Out\n01/12/2026;Refund;12,50;\n');
  const r = EvaCSV.mapRows(t, EvaCSV.guessMapping(t.headers), 'signed');
  assert.equal(r.imported.length, 0);
  assert.match(r.skipped[0].reason, /decimal comma/);
});

test('comma thousands separators still import, and odd comma groups are refused', () => {
  const t = EvaCSV.parseCSV('Date,Description,Amount\n01/12/2026,Rent,"-1,234.56"\n02/12/2026,Car,"-12,345"\n03/12/2026,Odd,"-12,3456"\n');
  const r = EvaCSV.mapRows(t, EvaCSV.guessMapping(t.headers), 'signed');
  assert.deepEqual(r.imported.map(x => x.amount), [1234.56, 12345]);
  assert.deepEqual(r.skipped.map(s => s.row), [4]);
});

test('a preamble line with commas does not hide a semicolon table', () => {
  const t = EvaCSV.parseCSV('Account: Main, Sort code 00-00-00, fictional\nDate;Description;Amount\n01/12/2026;Coffee;-12.34\n');
  assert.equal(t.delimiter, ';');
  assert.equal(t.preambleRows, 1);
  const r = EvaCSV.mapRows(t, EvaCSV.guessMapping(t.headers), 'signed');
  assert.deepEqual(r.imported.map(x => [x.amount, x._row]), [[12.34, 3]]);
});

test('a preamble line with semicolons does not hide a comma table', () => {
  const t = EvaCSV.parseCSV('Statement; fictional; December\nDate,Description,Amount\n01/12/2026,Coffee,-2.50\n');
  assert.equal(t.delimiter, ',');
  assert.equal(EvaCSV.mapRows(t, EvaCSV.guessMapping(t.headers), 'signed').imported.length, 1);
});
