import {PublicFrame} from '@student/public/PublicFrame';
import {useEffect,useState} from "react";
import {supabase} from "@student/integrations/supabase/client";
import {apiUrl} from "@student/lib/apiBase";
import {isStoreReview} from "@student/lib/studentPreviewMock";

async function submit(body:Record<string,string>,token?:string){
  const res=await fetch(apiUrl("/__auth"),{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
  const data=await res.json();
  if(!res.ok) throw Error(data.error||"Please retry.");
  return data;
}

export function DeleteAccount({expanded=false}:{expanded?:boolean}){
  const [open,toggle]=useState(expanded);
  const [confirm,change]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function request(){
    if(confirm!=="DELETE"||busy) return;
    if(isStoreReview()){setError("Review account only. No real request was sent.");return;}
    setBusy(true);
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token) throw Error("Sign in again.");
      const data=await submit({action:"request_erasure",confirm},session.access_token);
      try { sessionStorage.setItem("fm.deletionReceipt",data.receipt); }
      catch { window.alert(data.receipt); }
      await supabase.auth.signOut();
      window.location.replace("/auth");
    }catch{setError("Could not confirm the request. Check your session or contact support.");setBusy(false);}
  }
  return <section className="mt-8 border-t pt-4">
    {!open && <button type="button" className="block text-red-700 min-h-12" onClick={()=>toggle(true)}>Delete my account</button>}
    {open && <div className="space-y-3 rounded border p-4">
      <h3 className="fm-section">We delete</h3>
      <p>Your profile, chats, documents, saved universities, notifications and sign-in records.</p>
      <h3 className="fm-section">We keep</h3>
      <p>Only required payment records, anonymised submitted application details and a deletion audit record.</p>
      <p>All sessions will end immediately. Deletion within 30 days is permanent. Only your deletion confirmation will be sent.</p>
      <label>Type DELETE to confirm<input className="block border p-2" autoComplete="off" value={confirm} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}} onChange={e=>change(e.target.value)}/></label>
      <button type="button" disabled={busy||confirm!=="DELETE"} className="bg-red-700 p-3 text-white disabled:opacity-50" onClick={request}>Confirm deletion</button>
      <button type="button" className="p-3" disabled={busy} onClick={()=>{toggle(false);change("");setError("");}}>Cancel</button>
      <p role="alert">{error}</p>
    </div>}
    <a href="/delete-account">Deletion details</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
  </section>;
}

function PublicDeletion(){
  const [policy,setPolicy]=useState<{contact:string,notice:string}>();
  const [phone,number]=useState("");
  const [code,otp]=useState("");
  const [challenge,setChallenge]=useState("");
  const [receipt,done]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{submit({action:"erasure_policy"}).then(setPolicy).catch(()=>setError("Could not load deletion instructions. Refresh and try again."));},[]);
  async function send(){
    if(busy || isStoreReview()) return;
    setBusy(true);setError("");
    try{
      if(!challenge) setChallenge((await submit({action:"erasure_code",phone})).challenge);
      else done((await submit({action:"erasure_confirm",phone,challenge,code})).receipt);
    }catch(e){setError(e instanceof Error?e.message:"Please try again.");}
    finally{setBusy(false);}
  }
  if(receipt) return <p role="status">{receipt}</p>;
  return <>
    <p>In My Profile choose Delete my account and type DELETE. Without the app, enter your verified WhatsApp number here and confirm deletion with the code.</p>
    <p>All sessions end immediately. The account will be deleted within 30 days. Only a deletion confirmation will be sent.</p>
    <p>{policy?.notice}</p>
    <form className="space-y-4" onSubmit={e=>{e.preventDefault();void send();}}>
      <label>WhatsApp number with country code<input className="block border p-3" type="tel" required disabled={!!challenge||busy} value={phone} onChange={e=>number(e.target.value)}/></label>
      {challenge && <>
        <p>If the number matches a verified student, enter the code within five minutes. This confirms permanent deletion.</p>
        <label>Deletion code<input className="block border p-3" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code} onChange={e=>otp(e.target.value)}/></label>
        <button type="button" disabled={busy} onClick={()=>{setChallenge("");otp("");}}>Change number or request another code after 30 seconds</button>
      </>}
      <button className="block rounded bg-red-700 text-white p-3" disabled={busy||!policy||isStoreReview()}>{challenge?"Confirm permanent deletion":"Send deletion code"}</button>
    </form>
    <p role="alert">{error}</p>
    {policy?.contact && <a className="underline" href={"mailto:"+policy.contact}>Contact {policy.contact}</a>}
  </>;
}

export function PublicInfo({page}:{page:string}){
  return <PublicFrame page={page}><section className="pub-sheet pub-panel space-y-5">
    {page!=='delete-account' && <nav aria-label="Policies" className="pub-links">
      <a aria-current={page==='privacy'?'page':undefined} href="/privacy">Privacy</a>
      <a aria-current={page==='terms'?'page':undefined} href="/terms">Terms</a>
    </nav>}
    <h1 className="text-2xl font-semibold">{page==="privacy"?"Privacy policy":page==="terms"?"Terms of use":"Delete your account"}</h1>
    {page==="delete-account"?<PublicDeletion/>:<p>Draft placeholder. Fly Masters must provide and approve this policy before public release.</p>}
  </section></PublicFrame>;
}
