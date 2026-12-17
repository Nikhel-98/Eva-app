/* Eva cash-flow engine. Pure calculation module; no DOM or storage access.
   Sums are kept in whole pence and turned back into pounds on the way out, so pennies add up exactly. */
(function (root) {
  'use strict';
  // A real calendar day only: 2027-02-30 is refused rather than rolled on to 2 March.
  const parseDay = s => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]) - 1, day = Number(m[3]), d = new Date(y, mo, day, 12);
    return d.getFullYear() === y && d.getMonth() === mo && d.getDate() === day ? d : null;
  };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const addDays = (s,n) => { const d=parseDay(s); if(!d)return null; d.setDate(d.getDate()+n); return iso(d); };
  const pence = v => Number.isFinite(Number(v)) ? Math.round(Number(v)*100) : 0;
  const pounds = p => p/100 + 0; // + 0 turns -0 into 0
  const inPounds = x => ({ ...x, balance: pounds(x.balance) });
  function computeDailyCashflow(input) {
    const start = parseDay(input.startDate), end = parseDay(input.endDate);
    if (!start || !end || end < start) throw new Error('Cash-flow date range is invalid.');
    const startKey=iso(start), endKey=iso(end), txs=input.transactions||[];
    const accounts=(input.accounts||[]).filter(a=>['Current','Savings','Cash'].includes(a.type));
    // A balance covers everything up to the end of its as-of day; with no (or no real) date, the forecast start.
    const balances=new Map(), asOf=new Map();
    for (const a of accounts) {
      const asOfKey=iso(parseDay(a.balanceAsOfDate)||start);
      let b=pence(a.balance);
      // Roll forward from the as-of day to the forecast start using the transactions recorded in between.
      for (const t of txs) {
        if (t.accountId!==a.id || !t.date || t.date<=asOfKey || t.date>=startKey) continue;
        if (t.type==='income') b+=pence(t.amount);
        else if (t.type==='expense') b-=pence(t.amount);
      }
      balances.set(a.id,b); asOf.set(a.id,asOfKey);
    }
    const opening=[...balances.values()].reduce((s,v)=>s+v,0);
    const events=new Map();
    const add=(date,delta,kind,label,accountId=null)=>{
      if(date<startKey||date>endKey)return;
      // Dated on or before its account's as-of day, so already inside that balance (unlinked items cannot be told).
      if(accountId&&asOf.has(accountId)&&date<=asOf.get(accountId))return;
      if(!events.has(date))events.set(date,[]);
      events.get(date).push({delta,kind,label,accountId});
    };
    // Dated transactions after the forecast start; transfers are neutral to pooled cash.
    for (const t of txs) {
      if(t.date<startKey||t.date>endKey)continue;
      if(t.accountId&&!balances.has(t.accountId))continue;
      if(t.type==='income')add(t.date,pence(t.amount),'income',t.description,t.accountId);
      else if(t.type==='expense')add(t.date,-pence(t.amount),'expense',t.description,t.accountId);
    }
    // Recurring items are included only where their occurrence falls in the horizon.
    for (const c of input.commitments||[]) {
      if(!c.active||!c.startDate)continue;
      const dates=(input.occurrences||{})[c.id]||[];
      for(const date of dates) {
        const alreadyEntered=txs.some(t=>t.date===date&&t.type===c.type&&!!c.accountId&&t.accountId===c.accountId&&pence(t.amount)===pence(c.amount));
        if(!alreadyEntered)add(date,(c.type==='income'?1:-1)*pence(c.amount),c.type,c.name,c.accountId||null);
      }
    }
    // Debt payments from each debt's payment day and account. With a balance recorded, each payment month adds a
    // month's interest (the APR taken as a yearly rate, as in Eva's payoff estimate) and payments stop once it is
    // repaid, the last one only what is left. A debt with no balance recorded keeps its minimum payment.
    // A same-day recurring expense or transaction of the minimum on the same account is taken to be the payment:
    // it is not counted twice, but it still pays the debt down.
    for(const d of input.debts||[]) {
      const payment=pence(d.minPayment), day=Math.max(1,Math.min(28,Math.round(Number(d.paymentDay)||1)));
      if(payment<=0||!d.paymentAccountId)continue;
      const known=d.balance!==undefined&&d.balance!==null&&d.balance!=='';
      const rate=Math.pow(1+Math.max(0,Number(d.apr)||0)/100,1/12)-1;
      let owed=known?Math.max(0,pence(d.balance)):Infinity;
      let cursor=startKey.slice(0,7)+'-01';
      while(cursor<=endKey&&owed>0){
        const due=cursor.slice(0,7)+`-${String(day).padStart(2,'0')}`;
        if(due>=startKey&&due<=endKey){
          if(known)owed+=Math.round(owed*rate);
          const pay=Math.min(payment,owed);
          const matched=(input.commitments||[]).some(c=>c.active&&c.type==='expense'&&c.accountId===d.paymentAccountId&&pence(c.amount)===payment&&(input.occurrences?.[c.id]||[]).includes(due));
          const matchedTx=txs.some(t=>t.type==='expense'&&t.accountId===d.paymentAccountId&&t.date===due&&pence(t.amount)===payment);
          if(!matched&&!matchedTx)add(due,-pay,'debt',`${d.name} payment`,d.paymentAccountId);
          owed-=pay;
        }
        const dt=parseDay(cursor);dt.setMonth(dt.getMonth()+1);cursor=iso(dt).slice(0,7)+'-01';
      }
    }
    // Pooled cash and each account day by day, each with its own lowest point: savings must not hide an overdraft.
    let pooled=opening, low={balance:opening,date:startKey};
    const accountLow=new Map([...balances].map(([id,b])=>[id,{balance:b,date:startKey}]));
    const daily=[];
    for(let key=startKey;key<=endKey;key=addDays(key,1)){
      const rows=events.get(key)||[];
      let delta=0;for(const e of rows){delta+=e.delta;if(e.accountId&&balances.has(e.accountId))balances.set(e.accountId,balances.get(e.accountId)+e.delta);}
      pooled+=delta;
      if(pooled<low.balance)low={balance:pooled,date:key};
      for(const [id,b] of balances)if(b<accountLow.get(id).balance)accountLow.set(id,{balance:b,date:key});
      daily.push({date:key,opening:pooled-delta,change:delta,closing:pooled,events:rows});
    }
    const months=[];
    let cursor=startKey.slice(0,7);
    while(cursor<=endKey.slice(0,7)){
      const rows=daily.filter(x=>x.date.slice(0,7)===cursor);
      const first=rows[0],last=rows[rows.length-1];
      const monthLow=rows.reduce((m,x)=>x.closing<m.balance?{balance:x.closing,date:x.date}:m,{balance:first?.opening??opening,date:first?.date??startKey});
      const income=rows.reduce((s,x)=>s+x.events.filter(e=>e.delta>0).reduce((a,e)=>a+e.delta,0),0);
      const outgoings=rows.reduce((s,x)=>s+x.events.filter(e=>e.delta<0).reduce((a,e)=>a-e.delta,0),0);
      months.push({key:cursor,opening:pounds(first?.opening??opening),income:pounds(income),outgoings:pounds(outgoings),net:pounds(income-outgoings),closing:pounds(last?.closing??opening),lowest:inPounds(monthLow)});
      const dt=parseDay(cursor+'-01');dt.setMonth(dt.getMonth()+1);cursor=iso(dt).slice(0,7);
    }
    return {
      opening:pounds(opening),closing:pounds(pooled),lowest:inPounds(low),months,
      daily:daily.map(x=>({...x,opening:pounds(x.opening),change:pounds(x.change),closing:pounds(x.closing),events:x.events.map(e=>({...e,delta:pounds(e.delta)}))})),
      accountBalances:[...balances].map(([id,b])=>({id,balance:pounds(b),lowest:inPounds(accountLow.get(id))}))
    };
  }
  root.EvaCashflow = { computeDailyCashflow, addDays, iso };
  if (typeof module !== 'undefined' && module.exports) module.exports = { computeDailyCashflow, addDays, iso };
})(typeof globalThis!=='undefined'?globalThis:this);
