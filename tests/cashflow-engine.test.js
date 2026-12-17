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
   Each test below shows a confirmed problem in cashflow-engine.js and the result a fix should give.
   They are marked todo, so they report as failing without failing the suite; a fix removes its todo.
   Fields a fix would add are named in the test: accountBalances[].lowest, debt balance/apr,
   type 'transfer' with toAccountId, transaction.commitmentId and commitment.debtId. */
const audit = reason => ({ todo: reason });
const withSavings = { ...base, accounts:[{id:'cur',type:'Current',balance:100,balanceAsOfDate:'2026-12-16'},{id:'sav',type:'Savings',balance:5000,balanceAsOfDate:'2026-12-16'}] };

test('CF-1 savings do not hide a current-account overdraft', audit('lowest is pooled across current and savings'), () => {
 const r=computeDailyCashflow({...withSavings,commitments:[{id:'c1',type:'expense',amount:500,active:true,startDate:'2026-12-20',accountId:'cur'}],occurrences:{c1:['2026-12-20']}});
 assert.equal(r.lowest.balance,4600); // pooled view, as now
 assert.deepEqual(r.accountBalances.find(a=>a.id==='cur').lowest,{balance:-400,date:'2026-12-20'});
});

test('CF-2 debt payments stop once the debt is repaid', audit('minimum payment repeats after the balance is cleared'), () => {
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

test('CF-5a when the balance is dated today, today\'s transactions are not taken off again', audit('rolling forward skips the as-of day but the forecast adds it again'), () => {
 const r=computeDailyCashflow({...base,transactions:[{date:'2026-12-16',type:'expense',amount:40,accountId:'a1'}]});
 assert.equal(r.closing,1000);
});

test('CF-5b a balance dated after the forecast start is not reduced by transactions it already includes', audit('transactions between the start and a later as-of date count twice'), () => {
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

test('CF-7 pence add up exactly: no false overdraft from rounding', audit('amounts are summed as floating-point pounds'), () => {
 const r=computeDailyCashflow({...base,accounts:[{id:'a1',type:'Current',balance:0.3,balanceAsOfDate:'2026-12-16'}],transactions:[{date:'2026-12-17',type:'expense',amount:0.1,accountId:'a1'},{date:'2026-12-18',type:'expense',amount:0.2,accountId:'a1'}]});
 assert.equal(r.closing,0);
 assert.ok(r.lowest.balance>=0,`lowest was ${r.lowest.balance}`);
});

test('CF-8 an impossible date such as 30 February is refused', audit('parseDay lets 2027-02-30 roll on to 2 March'), () => {
 assert.throws(()=>computeDailyCashflow({...base,startDate:'2027-02-27',endDate:'2027-02-30'}),/invalid/i);
});
