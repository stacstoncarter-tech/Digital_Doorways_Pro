import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import { EXPENSE_CATEGORIES, isExpenseDate } from '@/lib/expenses';
import { serviceLocalTime } from '@/lib/schedule-time';
import ExpenseForm from './expense-form';
import ExportExpenses from './export-expenses';
const money=(n:number)=>Number(n).toLocaleString('en-US',{style:'currency',currency:'USD'});
export default async function ExpensesPage({searchParams}:{searchParams:Promise<{category?:string;from?:string;to?:string}>}){
 const filters=await searchParams;
 const category=typeof filters.category==='string' && EXPENSE_CATEGORIES.includes(filters.category)?filters.category:'';
 const from=typeof filters.from==='string' && isExpenseDate(filters.from)?filters.from:'';
 const to=typeof filters.to==='string' && isExpenseDate(filters.to)?filters.to:'';
 const supabase=await createClient(),{data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 const {data:member}=await supabase.from('business_members').select('business_id,role').eq('user_id',user.id).limit(1).maybeSingle();
 if(!member)return <main className="workspace"><h1>Access pending</h1></main>;
 const canAdd=['owner','admin','staff'].includes(member.role);
 let query=supabase.from('business_expenses').select('id,category,description,vendor,amount,incurred_at,equipment_id').eq('business_id',member.business_id);
 if(category)query=query.eq('category',category);
 if(from)query=query.gte('incurred_at',from);
 if(to)query=query.lte('incurred_at',to);
 const [{data:expenses,error},{data:equipment}]=await Promise.all([
 query.order('incurred_at',{ascending:false}).order('created_at',{ascending:false}).order('id').limit(500),
 supabase.from('equipment').select('id,name').eq('business_id',member.business_id).limit(200)
 ]);
 const shown=expenses||[];
 const total=shown.reduce((s,e)=>s+Number(e.amount),0);
 const categories=Object.entries(shown.reduce<Record<string,number>>((a,e)=>{a[e.category]=(a[e.category]||0)+Number(e.amount);return a;},{})).sort((a,b)=>b[1]-a[1]);
 return <main className="workspace"><header className="workspace-header"><div><span className="eyebrow">POWER CLEAN / FINANCE</span><h1>Business Expenses</h1><p>Recorded expenses: <strong>{money(total)}</strong></p></div><div><Link href="/dashboard">Dashboard</Link> · <Link href="/equipment">Equipment</Link></div></header>
 {canAdd&&<section className="panel" id="add-expense"><ExpenseForm equipment={equipment||[]} today={serviceLocalTime(new Date().toISOString()).slice(0,10)}/></section>}
 <section className="panel"><form method="get" style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"end"}}><label>Category<select name="category" defaultValue={category}><option value="">All categories</option>{EXPENSE_CATEGORIES.map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>From<input name="from" type="date" defaultValue={from}/></label><label>Through<input name="to" type="date" defaultValue={to}/></label><button>Apply filters</button><ExportExpenses rows={shown}/></form></section>
 <section className="panel"><h2>Expense categories</h2>{categories.length?<ul>{categories.map(([category,amount])=><li key={category}>{category}: {money(amount)}</li>)}</ul>:<p>No expenses match these filters.</p>}</section>
 {error?<section className="panel"><p role="alert">Unable to load expenses.</p></section>:shown.map(e=><section className="panel" key={e.id}><div className="section-heading"><div><h2>{e.description}</h2><p>{e.incurred_at} · {e.category} {e.vendor?'· '+e.vendor:''}</p></div><strong>{money(e.amount)}</strong></div></section>)}
 <p className="muted">Summary and export cover up to 500 of the most recent matching expenses. Equipment purchase prices and maintenance costs are not automatically included here; record them as expenses to include them in the expense total.</p></main>;
}
