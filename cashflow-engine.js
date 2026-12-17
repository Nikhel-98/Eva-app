/* Eva cash-flow engine. Pure calculation module; no DOM or storage access. */
(function (root) {
  'use strict';
  const parseDay = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return null;
    const d = new Date(`${s}T12:00:00`);
    return Number.isFinite(d.getTime()) ? d : null;
  };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const addDays = (s,n) => { const d=parseDay(s); if(!d)return null; d.setDate(d.getDate()+n); return iso(d); };
  const amount = v => Number.isFinite(Number(v)) ? Number(v) : 0;
  function computeDailyCashflow(input) {
    const start = parseDay(input.startDate), end = parseDay(input.endDate);
    if (!start || !end || end < start) throw new Error('Cash-flow date range is invalid.');
    const startKey=iso(start), endKey=iso(end);
    const accounts=(input.accounts||[]).filter(a=>['Current','Savings','Cash'].includes(a.type));
    const balances=new Map();
    for (const a of accounts) {
      const asOf=parseDay(a.balanceAsOfDate)||start;
      let b=amount(a.balance);
      // Roll balances forward from their own recorded date using known posted activity.
      for (const t of input.transactions||[]) {
        if (t.accountId!==a.id || !t.date || t.date<=iso(asOf) || t.date>=startKey) continue;
        if (t.type==='income') b+=amount(t.amount);
        else if (t.type==='expense') b-=amount(t.amount);
      }
      balances.set(a.id,b);
    }
    const opening=[...balances.values()].reduce((s,v)=>s+v,0);
    const events=new Map();
    const add=(date,delta,kind,label,accountId=null)=>{
      if(date<startKey||date>endKey)return;
      if(!events.has(date))events.set(date,[]);
      events.get(date).push({delta,kind,label,accountId});
    };
    // Dated transactions after the forecast start; transfers are neutral to pooled cash.
    for (const t of input.transactions||[]) {
      if(t.date<startKey||t.date>endKey)continue;
      if(t.accountId&&!balances.has(t.accountId))continue;
      if(t.type==='income')add(t.date,amount(t.amount),'income',t.description,t.accountId);
      else if(t.type==='expense')add(t.date,-amount(t.amount),'expense',t.description,t.accountId);
    }
    // Recurring items are included only where their occurrence falls in the horizon.
    for (const c of input.commitments||[]) {
      if(!c.active||!c.startDate)continue;
      const dates=(input.occurrences||{})[c.id]||[];
      for(const date of dates) {
        const alreadyEntered=(input.transactions||[]).some(t=>t.date===date&&t.type===c.type&&!!c.accountId&&t.accountId===c.accountId&&Math.abs(amount(t.amount)-amount(c.amount))<0.005);
        if(!alreadyEntered)add(date,(c.type==='income'?1:-1)*amount(c.amount),c.type,c.name,c.accountId||null);
      }
    }
    // Debt payments are generated from each debt's configured payment day/account.
    // If a same-day recurring expense of the same amount is linked to the same account,
    // treat it as the debt payment rather than counting it twice.
    for(const d of input.debts||[]) {
      const payment=amount(d.minPayment), day=Math.max(1,Math.min(28,Math.round(amount(d.paymentDay)||1)));
      if(payment<=0||!d.paymentAccountId)continue;
      let cursor=startKey.slice(0,7)+'-01';
      while(cursor<=endKey){
        const due=cursor.slice(0,7)+`-${String(day).padStart(2,'0')}`;
        if(due>=startKey&&due<=endKey){
          const matched=(input.commitments||[]).some(c=>c.active&&c.type==='expense'&&c.accountId===d.paymentAccountId&&Math.abs(amount(c.amount)-payment)<0.005&&(input.occurrences?.[c.id]||[]).includes(due));
          const matchedTx=(input.transactions||[]).some(t=>t.type==='expense'&&t.accountId===d.paymentAccountId&&t.date===due&&Math.abs(amount(t.amount)-payment)<0.005);
          if(!matched&&!matchedTx)add(due,-payment,'debt',`${d.name} payment`,d.paymentAccountId);
        }
        const dt=parseDay(cursor);dt.setMonth(dt.getMonth()+1);cursor=iso(dt).slice(0,7)+'-01';
      }
    }
    let pooled=opening, low={balance:opening,date:startKey};
    const daily=[];
    for(let key=startKey;key<=endKey;key=addDays(key,1)){
      const rows=events.get(key)||[];
      let delta=0;for(const e of rows){delta+=e.delta;if(e.accountId&&balances.has(e.accountId))balances.set(e.accountId,balances.get(e.accountId)+e.delta);}
      pooled+=delta;
      if(pooled<low.balance)low={balance:pooled,date:key};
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
      months.push({key:cursor,opening:first?.opening??opening,income,outgoings,net:income-outgoings,closing:last?.closing??opening,lowest:monthLow});
      const dt=parseDay(cursor+'-01');dt.setMonth(dt.getMonth()+1);cursor=iso(dt).slice(0,7);
    }
    return {opening,closing:pooled,lowest:low,months,daily,accountBalances:[...balances].map(([id,balance])=>({id,balance}))};
  }
  root.EvaCashflow = { computeDailyCashflow, addDays, iso };
  if (typeof module !== 'undefined' && module.exports) module.exports = { computeDailyCashflow, addDays, iso };
})(typeof globalThis!=='undefined'?globalThis:this);
