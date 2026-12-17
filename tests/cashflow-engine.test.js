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
