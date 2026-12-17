const test = require('node:test');
const assert = require('node:assert/strict');
const { computeDailyCashflow } = require('../cashflow-engine.js');

const base = {
  startDate:'2026-12-16', endDate:'2027-01-31',
  accounts:[{id:'a1',type:'Current',balance:1000,balanceAsOfDate:'2026-12-16'}],
  transactions:[], commitments:[], debts:[], occurrences:{}
};

test('daily low point catches a mid-month shortfall hidden by a positive month end',()=>{
 const r=computeDailyCashflow({...base,commitments:[{id:'c1',type:'expense',amount:1200,active:true,startDate:'2026-12-20',accountId:'a1'}],occurrences:{c1:['2026-12-20']},transactions:[{date:'2026-12-30',type:'income',amount:1500,accountId:'a1',description:'Later income'}]});
 assert.equal(r.lowest.date,'2026-12-20');
 assert.equal(r.lowest.balance,-200);
 assert.equal(r.closing,1300);
});

test('account balances roll forward from their own as-of date without double counting today',()=>{
 const r=computeDailyCashflow({...base,accounts:[{id:'a1',type:'Current',balance:500,balanceAsOfDate:'2026-12-10'}],transactions:[{date:'2026-12-12',type:'income',amount:100,accountId:'a1'},{date:'2026-12-14',type:'expense',amount:25,accountId:'a1'},{date:'2026-12-16',type:'expense',amount:10,accountId:'a1'}]});
 assert.equal(r.opening,575);
 assert.equal(r.daily[0].closing,565);
});

test('debt payment is included when linked to an account',()=>{
 const r=computeDailyCashflow({...base,endDate:'2027-01-31',debts:[{name:'Loan',minPayment:100,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-05').change,-100);
 assert.equal(r.closing,900);
});

test('matching recurring payment suppresses duplicate debt event',()=>{
 const commitment={id:'c1',name:'Loan payment',type:'expense',amount:100,active:true,startDate:'2027-01-05',accountId:'a1'};
 const r=computeDailyCashflow({...base,endDate:'2027-01-31',commitments:[commitment],occurrences:{c1:['2027-01-05']},debts:[{name:'Loan',minPayment:100,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-05').change,-100);
 assert.equal(r.closing,900);
});

test('future dated transactions are included once and transfers do not change pooled cash',()=>{
 const r=computeDailyCashflow({...base,transactions:[{date:'2026-12-20',type:'expense',amount:50,accountId:'a1'},{date:'2026-12-21',type:'transfer',amount:200,accountId:'a1'}]});
 assert.equal(r.closing,950);
});

test('a future transaction matching a linked recurring item is not counted twice',()=>{
 const commitment={id:'c1',name:'Rent',type:'expense',amount:400,active:true,startDate:'2026-12-20',accountId:'a1'};
 const r=computeDailyCashflow({...base,endDate:'2026-12-31',commitments:[commitment],occurrences:{c1:['2026-12-20']},transactions:[{date:'2026-12-20',type:'expense',amount:400,accountId:'a1',description:'Rent scheduled'}]});
 assert.equal(r.daily.find(x=>x.date==='2026-12-20').change,-400);
 assert.equal(r.closing,600);
});

test('transactions assigned to non-cash assets are excluded from pooled cash',()=>{
 const r=computeDailyCashflow({...base,accounts:[...base.accounts,{id:'isa',type:'Investment',balance:5000,balanceAsOfDate:'2026-12-16'}],transactions:[{date:'2026-12-20',type:'expense',amount:250,accountId:'isa'}]});
 assert.equal(r.closing,1000);
});

test('unlinked future transaction and unlinked recurring item with same amount are not silently merged',()=>{
 const commitment={id:'c1',name:'Bill',type:'expense',amount:100,active:true,startDate:'2026-12-20'};
 const r=computeDailyCashflow({...base,endDate:'2026-12-31',commitments:[commitment],occurrences:{c1:['2026-12-20']},transactions:[{date:'2026-12-20',type:'expense',amount:100,description:'Unlinked expense'}]});
 assert.equal(r.closing,800);
});

/* ---------- Audit reproductions (17 Dec 2026) ----------
   Each test below shows a problem found in cashflow-engine.js and the result a fix should give.
   CF-1, CF-2, CF-5, CF-7 and CF-8 are fixed (17 Dec 2026). CF-3, CF-4 and CF-6 stay todo: they report as failing
   without failing the suite until the app's forms and transaction model carry payment days 29-31,
   type 'transfer' with toAccountId, transaction.commitmentId and commitment.debtId. */
const audit = reason => ({ todo: reason });
const withSavings = { ...base, accounts:[{id:'cur',type:'Current',balance:100,balanceAsOfDate:'2026-12-16'},{id:'sav',type:'Savings',balance:5000,balanceAsOfDate:'2026-12-16'}] };

test('CF-1 savings do not hide a current-account overdraft', () => {
 const r=computeDailyCashflow({...withSavings,commitments:[{id:'c1',type:'expense',amount:500,active:true,startDate:'2026-12-20',accountId:'cur'}],occurrences:{c1:['2026-12-20']}});
 assert.equal(r.lowest.balance,4600); // pooled view, as now
 assert.deepEqual(r.accountBalances.find(a=>a.id==='cur').lowest,{balance:-400,date:'2026-12-20'});
});

test('CF-2 debt payments stop once the debt is repaid', () => {
 const r=computeDailyCashflow({...base,endDate:'2027-03-31',debts:[{id:'d1',name:'Card',balance:150,apr:0,minPayment:100,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-05').change,-100);
 assert.equal(r.daily.find(x=>x.date==='2027-02-05').change,-50);
 assert.equal(r.daily.find(x=>x.date==='2027-03-05').change,0);
 assert.equal(r.closing,850);
});

test('CF-3 a payment day of 31 falls on the last day of shorter months, not the 28th', audit('payment day is clamped to 28'), () => {
 const r=computeDailyCashflow({...base,endDate:'2027-02-28',debts:[{id:'d1',name:'Loan',balance:5000,apr:0,minPayment:100,paymentDay:31,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-28').change,0);
 assert.equal(r.daily.find(x=>x.date==='2027-01-31').change,-100);
 assert.equal(r.daily.find(x=>x.date==='2027-02-28').change,-100);
});

test('CF-4a a transfer between own accounts moves money between them and leaves pooled cash alone', audit('transfers are ignored, so account balances never move'), () => {
 const r=computeDailyCashflow({...withSavings,transactions:[{date:'2026-12-20',type:'transfer',amount:200,accountId:'sav',toAccountId:'cur'}]});
 assert.equal(r.closing,5100);
 assert.equal(r.accountBalances.find(a=>a.id==='cur').balance,300);
 assert.equal(r.accountBalances.find(a=>a.id==='sav').balance,4800);
 assert.equal(r.months[0].income,0);
 assert.equal(r.months[0].outgoings,0);
});

test('CF-4b a transfer out to a non-cash account (an ISA) reduces cash', audit('transfers are ignored even when money leaves the cash accounts'), () => {
 const r=computeDailyCashflow({...base,accounts:[...base.accounts,{id:'isa',type:'Stocks & Shares ISA',balance:5000,balanceAsOfDate:'2026-12-16'}],transactions:[{date:'2026-12-20',type:'transfer',amount:250,accountId:'a1',toAccountId:'isa'}]});
 assert.equal(r.closing,750);
});

test('CF-4c a recurring transfer to savings is not treated as spending', audit('any recurring item that is not income is subtracted as an expense'), () => {
 const c={id:'c1',name:'To savings',type:'transfer',amount:200,active:true,startDate:'2026-12-20',accountId:'cur',toAccountId:'sav'};
 const r=computeDailyCashflow({...withSavings,accounts:[{...withSavings.accounts[0],balance:1000},withSavings.accounts[1]],commitments:[c],occurrences:{c1:['2026-12-20','2027-01-20']}});
 assert.equal(r.closing,6000);
 assert.equal(r.accountBalances.find(a=>a.id==='cur').balance,600);
});

test('CF-5a when the balance is dated today, today\'s transactions are not taken off again', () => {
 const r=computeDailyCashflow({...base,transactions:[{date:'2026-12-16',type:'expense',amount:40,accountId:'a1'}]});
 assert.equal(r.closing,1000);
});

test('CF-5b a balance dated after the forecast start is not reduced by transactions it already includes', () => {
 const r=computeDailyCashflow({...base,accounts:[{id:'a1',type:'Current',balance:1000,balanceAsOfDate:'2026-12-18'}],transactions:[{date:'2026-12-17',type:'expense',amount:30,accountId:'a1'}]});
 assert.equal(r.closing,1000);
});

test('CF-6a a recurring bill paid a day late, linked to it, is counted once', audit('matching needs the same day and amount; there is no explicit link'), () => {
 const c={id:'c1',name:'Rent',type:'expense',amount:400,active:true,startDate:'2026-12-20',accountId:'a1'};
 const r=computeDailyCashflow({...base,endDate:'2026-12-31',commitments:[c],occurrences:{c1:['2026-12-20']},transactions:[{date:'2026-12-21',type:'expense',amount:400,accountId:'a1',description:'Rent',commitmentId:'c1'}]});
 assert.equal(r.closing,600);
});

test('CF-6b a debt paid by a linked recurring payment larger than the minimum is counted once', audit('the debt minimum is added on top when amounts differ'), () => {
 const c={id:'c1',name:'Card payment',type:'expense',amount:100,active:true,startDate:'2027-01-05',accountId:'a1',debtId:'d1'};
 const r=computeDailyCashflow({...base,endDate:'2027-01-31',commitments:[c],occurrences:{c1:['2027-01-05']},debts:[{id:'d1',name:'Card',balance:2000,apr:0,minPayment:25,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-05').change,-100);
});

test('CF-7 pence add up exactly: no false overdraft from rounding', () => {
 const r=computeDailyCashflow({...base,accounts:[{id:'a1',type:'Current',balance:0.3,balanceAsOfDate:'2026-12-16'}],transactions:[{date:'2026-12-17',type:'expense',amount:0.1,accountId:'a1'},{date:'2026-12-18',type:'expense',amount:0.2,accountId:'a1'}]});
 assert.equal(r.closing,0);
 assert.ok(r.lowest.balance>=0,`lowest was ${r.lowest.balance}`);
});

test('CF-8 an impossible date such as 30 February is refused', () => {
 assert.throws(()=>computeDailyCashflow({...base,startDate:'2027-02-27',endDate:'2027-02-30'}),/invalid/i);
});

/* ---------- Regression tests for the fixes to CF-1, CF-2, CF-5, CF-7 and CF-8 (17 Dec 2026) ---------- */

test('CF-1 each account keeps its own lowest point, and an untouched account stays at its opening', () => {
 const r=computeDailyCashflow({...withSavings,commitments:[{id:'c1',type:'expense',amount:500,active:true,startDate:'2026-12-20',accountId:'cur'}],occurrences:{c1:['2026-12-20']},transactions:[{date:'2026-12-28',type:'income',amount:600,accountId:'cur'}]});
 const cur=r.accountBalances.find(a=>a.id==='cur'),sav=r.accountBalances.find(a=>a.id==='sav');
 assert.deepEqual(cur.lowest,{balance:-400,date:'2026-12-20'});
 assert.equal(cur.balance,200);
 assert.deepEqual(sav.lowest,{balance:5000,date:'2026-12-16'});
 assert.deepEqual(r.lowest,{balance:4600,date:'2026-12-20'});
});

test('CF-2 interest is added each month and the last payment is only what is left', () => {
 const apr=(Math.pow(1.01,12)-1)*100; // 1% a month
 const r=computeDailyCashflow({...base,endDate:'2027-03-31',debts:[{id:'d1',name:'Loan',balance:200,apr,minPayment:100,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-05').change,-100); // 200 + 2.00 interest, 102 left
 assert.equal(r.daily.find(x=>x.date==='2027-02-05').change,-100); // 102 + 1.02 interest, 3.02 left
 assert.equal(r.daily.find(x=>x.date==='2027-03-05').change,-3.05); // 3.02 + 0.03 interest
 assert.equal(r.closing,796.95);
});

test('CF-2 a debt recorded with a zero balance takes no payment', () => {
 const r=computeDailyCashflow({...base,endDate:'2027-03-31',debts:[{id:'d1',name:'Card',balance:0,apr:20,minPayment:25,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.closing,1000);
});

test('CF-2 a debt with no balance recorded keeps paying its minimum', () => {
 const r=computeDailyCashflow({...base,endDate:'2027-03-31',debts:[{id:'d1',name:'Loan',minPayment:100,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.closing,700);
});

test('CF-2 a matching recurring payment is counted once and still pays the debt down', () => {
 const c={id:'c1',name:'Card payment',type:'expense',amount:100,active:true,startDate:'2027-01-05',accountId:'a1'};
 const r=computeDailyCashflow({...base,endDate:'2027-03-31',commitments:[c],occurrences:{c1:['2027-01-05']},debts:[{id:'d1',name:'Card',balance:150,apr:0,minPayment:100,paymentDay:5,paymentAccountId:'a1'}]});
 assert.equal(r.daily.find(x=>x.date==='2027-01-05').change,-100);
 assert.equal(r.daily.find(x=>x.date==='2027-02-05').change,-50);
 assert.equal(r.daily.find(x=>x.date==='2027-03-05').change,0);
 assert.equal(r.closing,850);
});

test('CF-5 each account is reconciled against its own as-of date', () => {
 const r=computeDailyCashflow({...base,accounts:[{id:'cur',type:'Current',balance:100,balanceAsOfDate:'2026-12-16'},{id:'sav',type:'Savings',balance:5000,balanceAsOfDate:'2026-12-10'}],transactions:[{date:'2026-12-16',type:'expense',amount:40,accountId:'cur'},{date:'2026-12-16',type:'expense',amount:25,accountId:'sav'}]});
 assert.equal(r.accountBalances.find(a=>a.id==='cur').balance,100); // already in today's balance
 assert.equal(r.accountBalances.find(a=>a.id==='sav').balance,4975); // after that balance's date
 assert.equal(r.closing,5075);
});

test('CF-5 a recurring item on its account\'s as-of day is taken as already in that balance', () => {
 const c={id:'c1',name:'Salary',type:'income',amount:500,active:true,startDate:'2026-12-16',accountId:'a1'};
 const r=computeDailyCashflow({...base,commitments:[c],occurrences:{c1:['2026-12-16','2027-01-16']}});
 assert.equal(r.daily[0].change,0);
 assert.equal(r.closing,1500);
});

test('CF-5 an item with no account still counts on the as-of day, as no balance can be said to include it', () => {
 const r=computeDailyCashflow({...base,transactions:[{date:'2026-12-16',type:'expense',amount:40,description:'Unlinked'}]});
 assert.equal(r.closing,960);
});

test('CF-7 monthly totals add up to the penny', () => {
 const r=computeDailyCashflow({...base,endDate:'2026-12-31',transactions:['2026-12-17','2026-12-18','2026-12-19'].map(date=>({date,type:'income',amount:0.1,accountId:'a1'}))});
 assert.equal(r.months[0].income,0.3);
 assert.equal(r.months[0].net,0.3);
 assert.equal(r.closing,1000.3);
});

test('CF-8 leap days are accepted only in leap years, and impossible months are refused', () => {
 assert.doesNotThrow(()=>computeDailyCashflow({...base,startDate:'2028-02-28',endDate:'2028-02-29'}));
 for (const endDate of ['2027-02-29','2027-13-01','2027-00-10','2027-04-31']) assert.throws(()=>computeDailyCashflow({...base,startDate:'2027-01-01',endDate}),/invalid/i,endDate);
});

test('CF-8 an impossible as-of date is treated like a missing one: the forecast start', () => {
 const r=computeDailyCashflow({...base,accounts:[{id:'a1',type:'Current',balance:1000,balanceAsOfDate:'2026-11-31'}],transactions:[{date:'2026-12-05',type:'expense',amount:50,accountId:'a1'}]});
 assert.equal(r.opening,1000);
});
