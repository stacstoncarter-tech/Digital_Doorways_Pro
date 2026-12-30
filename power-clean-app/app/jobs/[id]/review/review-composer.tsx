'use client';
import {useState,useTransition} from 'react';
import {prepareReviewRequest} from './actions';

type Photo={id:string;phase:string;caption:string;url:string};
type Request={subject:string;message:string;email:string;phone:string;photos:{id:string;phase:string;url:string}[];test:boolean};
export default function ReviewComposer({jobId,photos,canPrepare}:{jobId:string;photos:Photo[];canPrepare:boolean}){
 const [selected,setSelected]=useState<string[]>([]),[request,setRequest]=useState<Request|null>(null),[error,setError]=useState(''),[copied,setCopied]=useState(false),[pending,start]=useTransition();
 const toggle=(id:string)=>{setRequest(null);setCopied(false);setSelected(current=>current.includes(id)?current.filter(value=>value!==id):current.length<3?[...current,id]:current);};
 const prepare=()=>start(async()=>{setError('');setRequest(null);const result=await prepareReviewRequest(jobId,selected);if('error'in result){setError(result.error||'Could not prepare request.');return;}setRequest(result as Request);});
 const email=request?'mailto:'+encodeURIComponent(request.email)+'?subject='+encodeURIComponent(request.subject)+'&body='+encodeURIComponent(request.message):'';
 const sms=request?'sms:'+request.phone.replace(/[^\d+]/g,'')+'?body='+encodeURIComponent(request.message):'';
 return <><section className="panel"><h2>Select customer photos</h2><p>Selected photos are shared through private download links that expire in 7 days. Customers decide whether to upload any photos to Google. Share only photos of their own service that you are comfortable providing to them.</p>
 {photos.length?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(170px,1fr))',gap:16}}>{photos.map(photo=><label key={photo.id} style={{display:'grid',gap:8,cursor:'pointer'}}><img src={photo.url} alt={photo.caption||photo.phase+' job photo'} style={{width:'100%',height:160,objectFit:'cover',borderRadius:8}}/><span><input type="checkbox" checked={selected.includes(photo.id)} disabled={!canPrepare||(!selected.includes(photo.id)&&selected.length>=3)} onChange={()=>toggle(photo.id)}/> {photo.phase} {photo.caption&&'· '+photo.caption}</span></label>)}</div>:<p>No job photos yet. Add photos in the job workspace, or send the request without photos.</p>}
 <p>{selected.length} of 3 photos selected</p><button type="button" disabled={!canPrepare||pending} onClick={prepare}>{pending?'Preparing…':'Prepare review request'}</button>{error&&<p role="alert">{error}</p>}</section>
 {request&&<section className="panel"><h2>Review request ready</h2>{request.test&&<p role="alert">TEST ONLY — do not send this request to a real customer.</p>}<p>Review the recipient and message before sending. Email and text open drafts in your device; the CRM does not send automatically.</p><textarea readOnly aria-label="Review request message" value={request.message} rows={Math.max(8,8+request.photos.length*3)} style={{width:'100%'}}/>
 <div style={{display:'flex',gap:12,flexWrap:'wrap',marginTop:12}}>{request.email?<a href={email}>Open email draft ({request.email})</a>:<span>Add customer email to enable email</span>}{request.phone?<a href={sms}>Open text draft ({request.phone})</a>:<span>Add customer phone to enable text</span>}<button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(request.message);setCopied(true);}catch{setError('Could not copy. Select the message above instead.');}}}>{copied?'Copied':'Copy message & photo links'}</button></div>
 {request.photos.length>0&&<div><h3>Photo download links</h3><ul>{request.photos.map((photo,i)=><li key={photo.id}><a href={photo.url} target="_blank" rel="noopener noreferrer">Open {photo.phase} photo {i+1}</a></li>)}</ul></div>}<small>The customer must sign in to Google to post their own review and manually attach any photos. Do not ask for a particular rating or offer incentives.</small></section>}
 </>;
}
