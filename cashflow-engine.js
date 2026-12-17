/* Eva cash-flow engine. Pure calculation module; no DOM or storage access.
   Sums are kept in whole pence and turned back into pounds on the way out, so pennies add up exactly.
   Rule references (P, M, L, D, T) are to CASHFLOW-IMPLEMENTATION-SPEC.md on the ai-handover branch. */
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
  const dayGap = (a,b) => Math.round(Math.abs(parseDay(a)-parseDay(b))/86400000);
  // P2: toPrecision(12) removes floating-point error first, so halves always round up (1.005 → 101p, 0.285 → 29p).
  const pence = v => Number.isFinite(Number(v)) ? Math.round(Number((Number(v)*100).toPrecision(12))) : 0;
  const pounds = p => p/100 + 0; // + 0 turns -0 into 0
  const inPounds = x => ({ ...x, balance: pounds(x.balance) });
  const CASH_TYPES = ['Current','Savings','Cash'];
  function computeDailyCashflow(input) {
    const start = parseDay(input.startDate), end = parseDay(input.endDate);
    if (!start || !end || end < start) throw new Error('Cash-flow date range is invalid.');
    const startKey=iso(start), endKey=iso(end), txs=input.transactions||[];
    const commitments=input.commitments||[], debts=input.debts||[], occurrences=input.occurrences||{};
    const accounts=(input.accounts||[]).filter(a=>CASH_TYPES.includes(a.type));
    const knownAccounts=new Set((input.accounts||[]).map(a=>a.id));
    // T9: a transfer needs two different known accounts of any type. Anything else changes nothing, as before
    // transfers were modelled.
    const isTransfer=x=>x.type==='transfer'&&!!x.accountId&&!!x.toAccountId&&x.accountId!==x.toAccountId&&knownAccounts.has(x.accountId)&&knownAccounts.has(x.toAccountId);
    // A balance covers everything up to the end of its as-of day; with no (or no real) date, the forecast start.
    const balances=new Map(), asOf=new Map();
    for (const a of accounts) {
      const asOfKey=iso(parseDay(a.balanceAsOfDate)||start);
      let b=pence(a.balance);
      // Roll forward from the as-of day to the forecast start using the transactions recorded in between (T7).
      for (const t of txs) {
        if (!t.date || t.date<=asOfKey || t.date>=startKey) continue;
        if (t.type==='transfer') { if (isTransfer(t)) { if (t.accountId===a.id) b-=pence(t.amount); if (t.toAccountId===a.id) b+=pence(t.amount); } continue; }
        if (t.accountId!==a.id) continue;
        if (t.type==='income') b+=pence(t.amount);
        else if (t.type==='expense') b-=pence(t.amount);
      }
      balances.set(a.id,b); asOf.set(a.id,asOfKey);
    }
    const opening=[...balances.values()].reduce((s,v)=>s+v,0);
    const events=new Map();
    const add=(date,delta,kind,label,accountId=null)=>{
      if(date<startKey||date>endKey)return;
      // Dated on or before its account's as-of day, so already inside that balance (T6 for each transfer leg).
      if(accountId&&asOf.has(accountId)&&date<=asOf.get(accountId))return;
      if(!events.has(date))events.set(date,[]);
      events.get(date).push({delta,kind,label,accountId});
    };
    // T1-T4: each leg moves its own account when that account is cash. Cash to cash leaves pooled cash alone.
    const transferLegs=(date,amount,label,from,to)=>{
      if(balances.has(from))add(date,-amount,'transfer',label,from);
      if(balances.has(to))add(date,amount,'transfer',label,to);
    };
    // Dated transactions after the forecast start.
    for (const t of txs) {
      if(t.date<startKey||t.date>endKey)continue;
      if(t.type==='transfer'){if(isTransfer(t))transferLegs(t.date,pence(t.amount),t.description,t.accountId,t.toAccountId);continue;}
      if(t.accountId&&!balances.has(t.accountId))continue;
      if(t.type==='income')add(t.date,pence(t.amount),'income',t.description,t.accountId);
      else if(t.type==='expense')add(t.date,-pence(t.amount),'expense',t.description,t.accountId);
    }
    // L1-L8, L10: a transaction linked to a recurring item (commitmentId) settles one of its occurrences: the one it
    // names (occurrenceDate), or else the nearest within 15 days (3 for weekly items), ties to the earlier (A1).
    // The app passes occurrences from start - 31 days (A2), so a late payment for last month's bill settles last
    // month's. The transaction's own amount and date count instead of the occurrence (A7); split payments settle it once.
    const settled=new Map();
    for (const c of commitments) {
      const dates=[...(occurrences[c.id]||[])].sort(), done=new Set(), reach=c.frequency==='Weekly'?3:15;
      const linked=txs.filter(t=>t.commitmentId===c.id&&t.type===c.type&&(c.type!=='transfer'||(t.accountId===c.accountId&&t.toAccountId===c.toAccountId)));
      for (const t of linked) {
        if (t.occurrenceDate) { if (dates.includes(t.occurrenceDate)) done.add(t.occurrenceDate); continue; }
        let best=null, gap=Infinity;
        if (parseDay(t.date)) for (const d of dates) { const g=dayGap(t.date,d); if (g<=reach&&g<gap) { best=d; gap=g; } }
        if (best) done.add(best);
      }
      settled.set(c.id,done);
    }
    // D1, A9: an active recurring expense linked to a debt (debtId) is that debt's payments, so it is paid through the
    // debt below, where payments stop at payoff.
    const debtIds=new Set(debts.map(d=>d.id));
    const paysDebt=c=>!!c.active&&c.type==='expense'&&!!c.debtId&&debtIds.has(c.debtId)&&(!c.endDate||c.endDate>=startKey);
    // Recurring items are included only where their occurrence falls in the horizon and is not settled.
    for (const c of commitments) {
      if(!c.active||!c.startDate||paysDebt(c))continue;
      for(const date of occurrences[c.id]||[]) {
        if(date<startKey||settled.get(c.id).has(date))continue;
        // T5, T10: a recurring transfer makes both legs, and only a link settles it (no guessing).
        if(c.type==='transfer'){if(isTransfer(c))transferLegs(date,pence(c.amount),c.name,c.accountId,c.toAccountId);continue;}
        // Like transactions, an item on a non-cash or unknown account makes no cash event.
        if(c.accountId&&!balances.has(c.accountId))continue;
        // L4: unlinked data keeps the same-day, same-amount guess.
        const alreadyEntered=txs.some(t=>!t.commitmentId&&t.date===date&&t.type===c.type&&!!c.accountId&&t.accountId===c.accountId&&pence(t.amount)===pence(c.amount));
        if(!alreadyEntered)add(date,(c.type==='income'?1:-1)*pence(c.amount),c.type,c.name,c.accountId||null);
      }
    }
    // Debt payments. With a balance recorded, each payment month adds a month's interest before its first payment
    // (the APR taken as a yearly rate, as in Eva's payoff estimate), and payments stop once it is repaid, each one only
    // what is left (P3, P4, D2). A debt with no balance recorded keeps paying in full (D3).
    // The payments are its linked recurring items (D1, D7), or else its minimum on its payment day, which falls on
    // the last day of shorter months (M1, M2). Transactions marked for the debt, or settling a linked item, dated from
    // the forecast start pay it down without a second cash event (D4, D5); earlier ones are already in its balance (D6).
    for(const d of debts) {
      const known=d.balance!==undefined&&d.balance!==null&&d.balance!=='';
      const rate=Math.pow(1+Math.max(0,Number(d.apr)||0)/100,1/12)-1;
      let owed=known?Math.max(0,pence(d.balance)):Infinity;
      const links=commitments.filter(c=>paysDebt(c)&&c.debtId===d.id), linkIds=new Set(links.map(c=>c.id));
      const paid=txs.filter(t=>t.type==='expense'&&t.date>=startKey&&t.date<=endKey&&(t.debtId===d.id||linkIds.has(t.commitmentId)));
      const items=paid.map(t=>({date:t.date,amount:pence(t.amount),actual:true}));
      if(links.length){
        for(const c of links)for(const date of occurrences[c.id]||[]){
          if(date<startKey||date>endKey||settled.get(c.id).has(date))continue;
          if(c.accountId&&!balances.has(c.accountId))continue;
          items.push({date,amount:pence(c.amount),label:c.name,accountId:c.accountId||null});
        }
      } else {
        const minimum=pence(d.minPayment), day=Math.max(1,Math.min(31,Math.round(Number(d.paymentDay)||1)));
        if(minimum>0&&d.paymentAccountId&&balances.has(d.paymentAccountId)){
          for(let month=new Date(start.getFullYear(),start.getMonth(),1,12);iso(month)<=endKey;month.setMonth(month.getMonth()+1)){
            const due=iso(new Date(month.getFullYear(),month.getMonth(),Math.min(day,new Date(month.getFullYear(),month.getMonth()+1,0).getDate()),12));
            if(due<startKey||due>endKey||paid.some(t=>t.date===due))continue;
            // A same-day recurring expense or unlinked transaction of the minimum on the same account is taken to be
            // the payment: it is not counted twice, but it still pays the debt down.
            const matched=commitments.some(c=>c.active&&!paysDebt(c)&&c.type==='expense'&&c.accountId===d.paymentAccountId&&pence(c.amount)===minimum&&(occurrences[c.id]||[]).includes(due)&&!settled.get(c.id).has(due))
              ||txs.some(t=>t.type==='expense'&&!t.commitmentId&&!t.debtId&&t.accountId===d.paymentAccountId&&t.date===due&&pence(t.amount)===minimum);
            items.push({date:due,amount:minimum,label:`${d.name} payment`,accountId:d.paymentAccountId,matched});
          }
        }
      }
      // In date order; on the same day a payment already made goes first.
      items.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(b.actual?1:0)-(a.actual?1:0));
      let interestMonth=null;
      for(const item of items){
        if(owed<=0)break;
        if(known&&item.date.slice(0,7)!==interestMonth){owed+=Math.round(owed*rate);interestMonth=item.date.slice(0,7);}
        const pay=Math.min(item.amount,owed);
        if(!item.actual&&!item.matched&&pay>0)add(item.date,-pay,'debt',item.label,item.accountId);
        owed-=pay;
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
    // T8: each month, opening + income - outgoings + transfers = closing. Transfers are kept apart from income and
    // spending: moving money to savings is neither.
    const months=[];
    const total=(rows,pick)=>rows.reduce((s,x)=>s+x.events.filter(pick).reduce((a,e)=>a+e.delta,0),0);
    let cursor=startKey.slice(0,7);
    while(cursor<=endKey.slice(0,7)){
      const rows=daily.filter(x=>x.date.slice(0,7)===cursor);
      const first=rows[0],last=rows[rows.length-1];
      const monthLow=rows.reduce((m,x)=>x.closing<m.balance?{balance:x.closing,date:x.date}:m,{balance:first?.opening??opening,date:first?.date??startKey});
      const income=total(rows,e=>e.kind!=='transfer'&&e.delta>0);
      const outgoings=-total(rows,e=>e.kind!=='transfer'&&e.delta<0);
      const transfers=total(rows,e=>e.kind==='transfer');
      months.push({key:cursor,opening:pounds(first?.opening??opening),income:pounds(income),outgoings:pounds(outgoings),transfers:pounds(transfers),net:pounds(income-outgoings+transfers),closing:pounds(last?.closing??opening),lowest:inPounds(monthLow)});
      const dt=parseDay(cursor+'-01');dt.setMonth(dt.getMonth()+1);cursor=iso(dt).slice(0,7);
    }
    return {
      opening:pounds(opening),closing:pounds(pooled),lowest:inPounds(low),months,
      daily:daily.map(x=>({...x,opening:pounds(x.opening),change:pounds(x.change),closing:pounds(x.closing),events:x.events.map(e=>({...e,delta:pounds(e.delta)}))})),
      accountBalances:[...balances].map(([id,b])=>({id,balance:pounds(b),lowest:inPounds(accountLow.get(id))}))
    };
  }
  root.EvaCashflow = { computeDailyCashflow, addDays, iso, pence };
  if (typeof module !== 'undefined' && module.exports) module.exports = { computeDailyCashflow, addDays, iso, pence };
})(typeof globalThis!=='undefined'?globalThis:this);
