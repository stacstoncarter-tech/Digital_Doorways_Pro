'use server';
import {createClient} from '@/lib/supabase/server';

const REVIEW_URL='https://g.page/r/CW9_TRa2ZxfEEAE/review';
export async function prepareReviewRequest(jobId:string,photoIds:string[]){
 if(!/^[0-9a-f-]{36}$/i.test(jobId)||!Array.isArray(photoIds)||photoIds.length>3||new Set(photoIds).size!==photoIds.length||photoIds.some(id=>!/^[0-9a-f-]{36}$/i.test(id)))return {error:'Choose up to three job photos.'};
 const supabase=await createClient(),{data:{user}}=await supabase.auth.getUser();if(!user)return {error:'Sign in again.'};
 const {data:member}=await supabase.from('business_members').select('business_id,role').eq('user_id',user.id).limit(1).maybeSingle();
 if(!member||!['owner','admin','staff'].includes(member.role))return {error:'Access denied.'};
 const {data:job}=await supabase.from('jobs').select('id,customer_id,status,notes').is('deleted_at',null).eq('business_id',member.business_id).eq('id',jobId).maybeSingle();
 if(!job||job.status!=='completed')return {error:'Complete the job before preparing a review request.'};
 const {data:customer}=await supabase.from('customers').select('name,email,phone').eq('id',job.customer_id).eq('business_id',member.business_id).maybeSingle();
 if(!customer)return {error:'Customer not found.'};
 const {data:photos,error:photoError}=photoIds.length?await supabase.from('job_photos').select('id,phase,storage_path').eq('job_id',jobId).eq('business_id',member.business_id).in('id',photoIds):{data:[],error:null};
 if(photoError||photos?.length!==photoIds.length)return {error:'One or more selected photos are no longer available.'};
 if((photos||[]).some(photo=>!photo.storage_path.startsWith(member.business_id+'/'+jobId+'/')))return {error:'Invalid job photo.'};
 const sorted=photoIds.map(id=>photos!.find(photo=>photo.id===id)!);
 const {data:links,error:linkError}=sorted.length?await supabase.storage.from('power-clean-job-photos').createSignedUrls(sorted.map(p=>p.storage_path),604800):{data:[],error:null};
 if(linkError||links?.length!==sorted.length||links?.some(link=>!link.signedUrl))return {error:'Could not prepare photo download links.'};
 const test=(job.notes||'').startsWith('[TEST ONLY — NOT AUTHORIZED FOR CUSTOMER WORK]');
 const subject=(test?'TEST ONLY — ':'')+'Power Clean review request';
 const message=(test?'TEST ONLY — demonstration message. Do not send as a real customer request.\n\n':'')+
 'Hi '+customer.name+', thank you for choosing Power Clean. If you have a moment, would you share an honest review of your experience? '+REVIEW_URL+
 (sorted.length?'\n\nHere are photos from your service. You may download them and choose whether to add any to your Google review. These private links expire in 7 days:\n'+sorted.map((p,i)=>(i+1)+'. '+p.phase+' photo: '+links![i].signedUrl).join('\n'):'')+
 '\n\nThank you,\nPower Clean';
 return {subject,message,email:customer.email||'',phone:customer.phone||'',photos:sorted.map((p,i)=>({id:p.id,phase:p.phase,url:links![i].signedUrl})),test};
}
