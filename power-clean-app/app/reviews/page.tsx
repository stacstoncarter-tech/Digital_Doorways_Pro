import Link from 'next/link';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';

export default async function ReviewsPage(){
 const supabase=await createClient(),{data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 const {data:member}=await supabase.from('business_members').select('business_id').eq('user_id',user.id).limit(1).maybeSingle();
 if(!member)return <main className="workspace"><h1>Access pending</h1></main>;
 const {data:jobs,error}=await supabase.from('jobs').select('id,customer_id,completed_at').is('deleted_at',null).eq('business_id',member.business_id).eq('status','completed').order('completed_at',{ascending:false}).limit(100);
 const ids=[...new Set((jobs||[]).map(j=>j.customer_id))];
 const {data:customers}=ids.length?await supabase.from('customers').select('id,name').eq('business_id',member.business_id).in('id',ids):{data:[]};
 const names=new Map((customers||[]).map(c=>[c.id,c.name]));
 return <main className="workspace"><header className="workspace-header"><div><span className="eyebrow">POWER CLEAN / STEP 8</span><h1>Google review requests</h1><p>Choose a completed job, then select photos to share with its customer.</p></div><Link href="/jobs">All jobs</Link></header>
 {error?<p role="alert">Could not load completed jobs.</p>:!jobs?.length?<section className="panel"><p>No completed jobs yet.</p></section>:jobs.map(job=><section className="panel" key={job.id}><h2>{names.get(job.customer_id)||'Customer'}</h2><p>{job.completed_at?new Date(job.completed_at).toLocaleDateString('en-US',{timeZone:'America/New_York'}):'Completed job'}</p><Link href={'/jobs/'+job.id+'/review'}>Prepare review request →</Link></section>)}
 </main>;
}
