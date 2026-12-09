import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import ReviewComposer from './review-composer';

export default async function ReviewPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))notFound();
 const supabase=await createClient(),{data:{user}}=await supabase.auth.getUser();if(!user)redirect('/login');
 const {data:member}=await supabase.from('business_members').select('business_id,role').eq('user_id',user.id).limit(1).maybeSingle();if(!member)notFound();
 const {data:job}=await supabase.from('jobs').select('id,customer_id,status').is('deleted_at',null).eq('business_id',member.business_id).eq('id',id).maybeSingle();if(!job)notFound();
 const [{data:customer},{data:photos,error}]=await Promise.all([
  supabase.from('customers').select('name').eq('id',job.customer_id).eq('business_id',member.business_id).maybeSingle(),
  supabase.from('job_photos').select('id,phase,caption,storage_path').eq('job_id',id).eq('business_id',member.business_id).order('created_at',{ascending:false}).limit(100)
 ]);
 const {data:links}=photos?.length?await supabase.storage.from('power-clean-job-photos').createSignedUrls(photos.map(p=>p.storage_path),600):{data:[]};
 const previews=(photos||[]).map((p,i)=>({id:p.id,phase:p.phase,caption:p.caption||'',url:links?.[i]?.signedUrl||''})).filter(p=>p.url);
 return <main className="workspace"><header className="workspace-header"><div><span className="eyebrow">POWER CLEAN / STEP 8</span><h1>{customer?.name||'Customer'} — Google review</h1><p>Choose up to three job photos and prepare a request for this customer.</p></div><Link href={'/jobs/'+id}>Back to job</Link></header>
 {error&&<p role="alert">Job photos could not load.</p>}
 {job.status!=='completed'?<section className="panel"><p>Mark the job completed before preparing a review request.</p></section>:<ReviewComposer jobId={id} photos={previews} canPrepare={['owner','admin','staff'].includes(member.role)}/ >}
 </main>;
}
