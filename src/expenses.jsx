import React,{useEffect,useState} from 'react';
import { Plus,Trash2,ChevronDown,ChevronRight,SlidersHorizontal,Wallet,Check } from 'lucide-react';
import { supabase,money,shortDate } from './lib.js';
import { Btn,Field,SectionTitle,Select,Modal,Empty,confirmAsk,useLinger } from './ui.jsx';

// Committed = the full cost of something booked or bought.
// Paid out = the part of it that has actually left your account (e.g. a deposit).
// paid_original is null when the expense is paid in full.
export const committedOf=e=>Number(e.amount_base||0);
export const paidOf=e=>e.paid_base==null?committedOf(e):Number(e.paid_base);
export const owedOf=e=>Math.max(0,committedOf(e)-paidOf(e));
const paymentModes=[{value:'full',label:'Paid in full'},{value:'part',label:'Partly paid (e.g. deposit)'},{value:'none',label:'Not paid yet'}];

function DualProgress({committed,paid,total}){
  const pct=n=>`${total?Math.min(100,Math.max(0,n/total*100)):0}%`;
  return <div className="progress dual"><div className="committed" style={{width:pct(committed)}}/><div className="paid" style={{width:pct(paid)}}/></div>;
}

function OwedFlag({e,base}){
  const owed=owedOf(e);
  if(!(owed>0))return null;
  return <small className="flag warning">{paidOf(e)>0?`${money(owed,base)} still to pay`:'Not paid yet'}</small>;
}

export function Expenses(ctx){
  const {trip,data,save,remove,setPage,tripId,intent,setIntent}=ctx;
  const cats=[...data.expense_categories].sort((a,b)=>a.position-b.position);
  const base=trip.budget_currency;
  const currencyList=[{value:base,label:base},...data.trip_rates.filter(r=>r.currency_code!==base).map(r=>({value:r.currency_code,label:r.currency_code}))];
  const rateFor=c=>c===base?1:Number(data.trip_rates.find(r=>r.currency_code===c)?.base_per_unit)||null;
  const sum=(list,fn)=>list.reduce((s,e)=>s+fn(e),0);

  const budget=cats.reduce((s,c)=>s+Number(c.budget_base||0),0);
  const committed=sum(data.expenses,committedOf),paid=sum(data.expenses,paidOf),owed=sum(data.expenses,owedOf);
  const remaining=budget-committed;

  const [view,setView]=useState('categories'),[expanded,setExpanded]=useState({}),[editing,setEditing]=useState(null),[v,setV]=useState(null),[budgetEdit,setBudgetEdit]=useState(false),[budgetDraft,setBudgetDraft]=useState({}),[newCategory,setNewCategory]=useState(false),[catName,setCatName]=useState(''),[catBudget,setCatBudget]=useState('0'),[historyCategory,setHistoryCategory]=useState('all');

  // Deposit tracking needs the paid_original column. Until the one-time database
  // update has been run, the page keeps working and treats every expense as fully paid.
  const [paidColumn,setPaidColumn]=useState(null);
  useEffect(()=>{
    let cancelled=false;
    supabase.from('expenses').select('paid_original').eq('trip_id',tripId).limit(1).then(({error})=>{if(!cancelled)setPaidColumn(!error)});
    return()=>{cancelled=true};
  },[tripId]);
  const canSplit=paidColumn===true;

  const localDate=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:trip.timezone||'UTC'}).format(new Date());
  const sorted=[...data.expenses].sort((a,b)=>b.spent_on.localeCompare(a.spent_on)||String(b.created_at).localeCompare(String(a.created_at)));
  const unpaid=sorted.filter(e=>owedOf(e)>0);
  const inCat=id=>data.expenses.filter(e=>e.category_id===id);

  function startExpense(e=null,categoryId=null){
    setEditing(e?.id||'new');
    if(e){
      const mode=e.paid_original==null?'full':Number(e.paid_original)===0?'none':'part';
      setV({...e,amount_original:String(e.amount_original),rate_to_base:String(e.rate_to_base),pay_mode:mode,paid_input:mode==='part'?String(e.paid_original):''});
    }else setV({title:'',category_id:categoryId||cats[0]?.id||'',spent_on:localDate,currency_code:base,amount_original:'',rate_to_base:'1',notes:'',pay_mode:'full',paid_input:''});
  }

  // Opened from the Today screen's "Add expense" button.
  useEffect(()=>{if(intent==='add-expense'){setIntent(null);startExpense()}},[intent]);

  const total=Number(v?.amount_original)||0,rate=Number(v?.rate_to_base)||0,partPaid=Number(v?.paid_input);
  const partValid=v?.pay_mode!=='part'||(v.paid_input!==''&&Number.isFinite(partPaid)&&partPaid>0&&partPaid<total);
  const formValid=!!v&&!!v.title.trim()&&!!v.category_id&&total>0&&rate>0&&(!canSplit||partValid);
  const formPaid=!v||!canSplit||v.pay_mode==='full'?total:v.pay_mode==='none'?0:(partValid?partPaid:0);

  async function commitExpense(){
    if(!formValid)return;
    const payload={title:v.title.trim(),category_id:v.category_id,spent_on:v.spent_on,currency_code:v.currency_code,amount_original:total,rate_to_base:rate,notes:v.notes||''};
    if(canSplit)payload.paid_original=v.pay_mode==='full'?null:v.pay_mode==='none'?0:partPaid;
    if(await save('expenses',payload,editing==='new'?null:editing))setEditing(null);
  }
  const markPaid=e=>save('expenses',{paid_original:null},e.id);
  const [leaving,linger]=useLinger(1100);

  function startBudgets(){setBudgetDraft(Object.fromEntries(cats.map(c=>[c.id,String(c.budget_base)])));setBudgetEdit(true)}
  async function saveBudgets(){
    if(cats.some(c=>!Number.isFinite(Number(budgetDraft[c.id]))||Number(budgetDraft[c.id])<0))return;
    for(const c of cats){const next=Number(budgetDraft[c.id]);if(next!==Number(c.budget_base)){const ok=await save('expense_categories',{budget_base:next},c.id);if(!ok)return}}
    setBudgetEdit(false);
  }
  async function addCategory(){
    if(!catName.trim()||Number(catBudget)<0||!Number.isFinite(Number(catBudget)))return;
    if(await save('expense_categories',{name:catName.trim(),budget_base:Number(catBudget),position:cats.length})){setNewCategory(false);setCatName('');setCatBudget('0')}
  }

  const meta=e=>e.currency_code===base?shortDate(e.spent_on):`${shortDate(e.spent_on)}, ${e.currency_code} ${Number(e.amount_original).toLocaleString()}`;
  const shownHistory=sorted.filter(e=>historyCategory==='all'||historyCategory===e.category_id);

  return <div className="stack spacious page-narrow">
    <SectionTitle title="Expenses" sub={`All amounts in ${base}`} action={<Btn kind="primary" onClick={()=>startExpense()}><Plus size={17}/> Add expense</Btn>}/>

    <div className="card stack">
      <div className="money-grid">
        <div><span className="tiny">Budget</span><strong>{money(budget,base)}</strong></div>
        <div><span className="tiny">Committed</span><strong>{money(committed,base)}</strong></div>
        <div><span className="tiny">{remaining>=0?'Budget left':'Over budget'}</span><strong className={remaining<0?'danger':''}>{money(Math.abs(remaining),base)}</strong></div>
      </div>
      <DualProgress committed={committed} paid={paid} total={budget}/>
      <div className="paid-split">
        <div><span className="legend"><span className="dot paid"/>Paid out</span><strong>{money(paid,base)}</strong></div>
        <div><span className="legend"><span className="dot committed"/>Still to pay</span><strong className={owed>0?'owed':''}>{money(owed,base)}</strong></div>
      </div>
    </div>

    {paidColumn===false&&<div className="notice">Deposits and unpaid balances can be tracked after a one-time database update. Until then, every expense counts as fully paid.</div>}

    <div className="tab-row">
      <button className={view==='categories'?'active':''} onClick={()=>setView('categories')}>By category</button>
      <button className={view==='unpaid'?'active':''} onClick={()=>setView('unpaid')}>To pay{unpaid.length?` (${unpaid.length})`:''}</button>
      <button className={view==='history'?'active':''} onClick={()=>setView('history')}>History</button>
    </div>

    {view==='categories'&&<div className="stack compact">
      <div className="row between"><h3 className="group-label">Budget by category</h3><Btn kind="ghost" onClick={startBudgets}><SlidersHorizontal size={16}/> Edit budgets</Btn></div>
      <div className="group category-list">{cats.map(c=>{
        const list=inCat(c.id),amount=sum(list,committedOf),catPaid=sum(list,paidOf),catOwed=sum(list,owedOf),left=Number(c.budget_base)-amount,open=!!expanded[c.id];
        return <article key={c.id}>
          <button className="category-toggle" aria-expanded={open} onClick={()=>setExpanded(p=>({...p,[c.id]:!open}))}>
            <span><strong>{c.name}</strong><small className={left<0?'danger':'muted'}>{left<0?`${money(-left,base)} over budget`:`${money(left,base)} left of ${money(c.budget_base,base)}`}</small>{catOwed>0&&<small className="owed">{money(catOwed,base)} still to pay</small>}</span>
            <span className="category-numbers"><strong>{money(amount,base)}</strong></span>
            {open?<ChevronDown size={18}/>:<ChevronRight size={18}/>}
          </button>
          <DualProgress committed={amount} paid={catPaid} total={Number(c.budget_base)}/>
          {open&&<div className="stack compact expense-sublist">
            {sorted.filter(e=>e.category_id===c.id).map(e=><button key={e.id} className="expense-list-row" onClick={()=>startExpense(e)}><span>{e.title}<small className="muted">{meta(e)}</small><OwedFlag e={e} base={base}/></span><strong>{money(e.amount_base,base)}</strong><ChevronRight size={16}/></button>)}
            {!list.length&&<p className="muted small" style={{paddingTop:10}}>Nothing recorded yet.</p>}
            <div className="row end"><button type="button" className="text-button" onClick={()=>startExpense(null,c.id)}><Plus size={16}/> Add to {c.name}</button></div>
          </div>}
        </article>;
      })}
      </div>
      {!cats.length&&<Empty text="Add a category to start a budget."/>}
      <div className="row end wrap"><Btn kind="ghost" onClick={()=>setNewCategory(true)}><Plus size={16}/> Add category</Btn></div>
    </div>}

    {view==='unpaid'&&<div className="stack compact">
      <div className="row between"><h3 className="group-label">Still to pay</h3><strong className="num owed">{money(owed,base)}</strong></div>
      {unpaid.length>0&&<div className="group">{unpaid.map(e=><article className={`pay-row ${leaving[e.id]?`row-${leaving[e.id]}`:''}`} key={e.id}>
        <button className="expense-list-row" onClick={()=>startExpense(e)}><span><strong>{e.title}</strong><small className="muted">Paid {money(paidOf(e),base)} of {money(committedOf(e),base)}</small></span><strong className="owed">{money(owedOf(e),base)}</strong><ChevronRight size={18}/></button>
        <div className="row end">{leaving[e.id]?<><span className="flag good paid-flag"><Check size={14}/> Paid in full</span><button type="button" className="text-button" onClick={()=>linger(e.id,()=>markPaid(e))}>Undo</button></>:<Btn onClick={()=>linger(e.id,()=>markPaid(e))}><Check size={16}/> Mark fully paid</Btn>}</div>
      </article>)}</div>}
      {!unpaid.length&&<Empty text="Nothing outstanding. Everything recorded has been paid in full."/>}
    </div>}

    {view==='history'&&<div className="stack compact">
      <Select aria-label="Show category" value={historyCategory} onChange={setHistoryCategory} options={[{value:'all',label:'All categories'},...cats.map(c=>({value:c.id,label:c.name}))]}/>
      {!shownHistory.length&&<Empty text="No expenses recorded yet."/>}
      {shownHistory.length>0&&<div className="group">{shownHistory.map(e=><button className="expense-list-row" key={e.id} onClick={()=>startExpense(e)}><span><strong>{e.title}</strong><small className="muted">{cats.find(c=>c.id===e.category_id)?.name} · {meta(e)}</small><OwedFlag e={e} base={base}/></span><strong>{money(e.amount_base,base)}</strong><ChevronRight size={16}/></button>)}</div>}
    </div>}



    {budgetEdit&&<Modal title={`Edit category budgets · ${base}`} onClose={()=>setBudgetEdit(false)}><div className="stack">
      {cats.map(c=><div className="row budget-row" key={c.id}><label>{c.name}</label><input type="number" min="0" step="0.01" value={budgetDraft[c.id]??'0'} onChange={e=>setBudgetDraft(p=>({...p,[c.id]:e.target.value}))}/></div>)}
      <div className="row between"><strong>Revised total</strong><strong>{money(cats.reduce((s,c)=>s+(Number(budgetDraft[c.id])||0),0),base)}</strong></div>
      <div className="row end"><Btn onClick={()=>setBudgetEdit(false)}>Cancel</Btn><Btn kind="primary" disabled={cats.some(c=>Number(budgetDraft[c.id])<0||!Number.isFinite(Number(budgetDraft[c.id])))} onClick={saveBudgets}>Save budgets</Btn></div>
    </div></Modal>}

    {newCategory&&<Modal title="Add expense category" onClose={()=>setNewCategory(false)}><div className="stack">
      <Field label="Category name"><input value={catName} onChange={e=>setCatName(e.target.value)} placeholder="e.g. Groceries"/></Field>
      <Field label={`Budget (${base})`}><input type="number" min="0" step="0.01" value={catBudget} onChange={e=>setCatBudget(e.target.value)}/></Field>
      <div className="row end"><Btn onClick={()=>setNewCategory(false)}>Cancel</Btn><Btn kind="primary" disabled={!catName.trim()||Number(catBudget)<0} onClick={addCategory}>Add category</Btn></div>
    </div></Modal>}

    {editing&&v&&<Modal title={editing==='new'?'Add expense':'Edit expense'} onClose={()=>setEditing(null)}><div className="stack">
      <Field label="What is it for?"><input autoFocus={editing==='new'} value={v.title} onChange={e=>setV(p=>({...p,title:e.target.value}))} placeholder="e.g. Kyoto hotel, 3 nights"/></Field>
      <Field label="Category"><Select value={v.category_id} onChange={x=>setV(p=>({...p,category_id:x}))} options={cats.map(c=>({value:c.id,label:c.name}))}/></Field>
      <div className="form-grid">
        <Field label="Total cost"><input type="number" inputMode="decimal" min="0.01" step="any" value={v.amount_original} onChange={e=>setV(p=>({...p,amount_original:e.target.value}))}/></Field>
        <Field label="Currency"><Select value={v.currency_code} onChange={x=>setV(p=>({...p,currency_code:x,rate_to_base:String(rateFor(x)||1)}))} options={currencyList.some(c=>c.value===v.currency_code)?currencyList:[...currencyList,{value:v.currency_code,label:v.currency_code+' (previous)'}]}/></Field>
      </div>
      {v.currency_code!==base&&<div className="fixed-rate-box stack compact">
        <Field label={`Fixed rate · 1 ${v.currency_code} in ${base}`} help="Prefilled from Trip Info. This value is saved with this expense and won't change when trip rates are edited."><input type="number" inputMode="decimal" min="0.0000000001" step="any" value={v.rate_to_base} onChange={e=>setV(p=>({...p,rate_to_base:e.target.value}))}/></Field>
        <div className="row between"><span>Converted total</span><strong>{money(total*rate,base)}</strong></div>
      </div>}
      {v.currency_code===base&&<span className="muted tiny">In your budget currency; no conversion needed.</span>}
      {canSplit&&<div className="fixed-rate-box stack compact">
        <Field label="Payment"><Select value={v.pay_mode} onChange={x=>setV(p=>({...p,pay_mode:x}))} options={paymentModes}/></Field>
        {v.pay_mode==='part'&&<Field label={`Paid so far (${v.currency_code})`}><input type="number" inputMode="decimal" min="0.01" step="any" value={v.paid_input} onChange={e=>setV(p=>({...p,paid_input:e.target.value}))} placeholder="e.g. the deposit"/>{v.paid_input!==''&&!partValid&&<small className="danger">Enter an amount above 0 and below the total cost.</small>}</Field>}
        {v.pay_mode!=='full'&&<div className="row between"><span>Still to pay</span><strong className="owed">{money(Math.max(0,total-formPaid)*rate,base)}</strong></div>}
        <small className="muted">The total cost counts against your budget. Only the paid part counts as paid out.</small>
      </div>}
      <Field label="Date" help="When you booked or paid."><input type="date" value={v.spent_on} onChange={e=>setV(p=>({...p,spent_on:e.target.value}))}/></Field>
      <Field label="Notes (optional)"><textarea rows="2" value={v.notes} onChange={e=>setV(p=>({...p,notes:e.target.value}))} placeholder="e.g. balance due at check-in"/></Field>
      {!formValid&&<small className="muted">{!v.title.trim()?'Add a name at the top to save.':!v.category_id?'Choose a category to save.':!(total>0)?'Enter the total cost to save.':!(rate>0)?'Enter an exchange rate to save.':'Enter how much has been paid so far to save.'}</small>}
      <div className="row between">
        <div>{editing!=='new'&&<Btn kind="danger-button" onClick={async()=>{if(await confirmAsk(`Delete "${v.title}"?`)&&await remove('expenses',data.expenses.find(e=>e.id===editing)||v))setEditing(null)}}><Trash2 size={15}/> Delete</Btn>}</div>
        <div className="row"><Btn onClick={()=>setEditing(null)}>Cancel</Btn><Btn kind="primary" disabled={!formValid} onClick={commitExpense}>Save expense</Btn></div>
      </div>
    </div></Modal>}

    <p className="muted tiny">Committed is the full cost of everything recorded here. Paid out is the part that has left your account. <button type="button" className="text-button" onClick={()=>setPage('info')}>Set exchange rates</button></p>
  </div>;
}
