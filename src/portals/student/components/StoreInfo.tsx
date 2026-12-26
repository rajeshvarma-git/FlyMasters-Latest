import Header from '@student/components/Header';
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
      catch { /* The confirmation is also sent to the student. */ }
      await supabase.auth.signOut();
      window.location.replace("/auth");
    }catch{setError("Could not confirm the request. Check your session or contact support.");setBusy(false);}
  }
  return <section className="st-stack">
    {!open && <button type="button" className="st-btn fm-danger" onClick={()=>toggle(true)}>Delete my account</button>}
    {open && <div className="st-card st-stack">
      <div className="st-tight"><h2>We delete</h2><p>Your profile, chats, documents, saved universities, updates and sign-in records.</p></div>
      <div className="st-tight"><h2>We keep</h2><p>Required payment records, submitted applications without your name, and a record that you asked for deletion.</p></div>
      <p>You are signed out everywhere at once. Your account is deleted within 30 days and cannot be brought back. We send you one confirmation.</p>
      <div className="st-field"><label htmlFor="confirm-delete">Type DELETE to confirm</label><input id="confirm-delete" autoComplete="off" value={confirm} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault();}} onChange={e=>change(e.target.value)}/></div>
      {error && <p role="alert" className="st-note" data-tone="danger">{error}</p>}
      <button type="button" disabled={busy||confirm!=="DELETE"} className="st-btn fm-danger" onClick={request}>Delete my account</button>
      <button type="button" className="st-btn st-line" disabled={busy} onClick={()=>{toggle(false);change("");setError("");}}>Cancel</button>
    </div>}
    <div className="st-row" style={{gap:20}}><a className="st-link" href="/delete-account">Deletion details</a><a className="st-link" href="/privacy">Privacy</a><a className="st-link" href="/terms">Terms</a></div>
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
  return <><Header/><section className="mx-auto max-w-xl space-y-5 p-8 md:pt-24">
    <h1 className="text-2xl font-semibold">Fly Masters · {page==="privacy"?"Privacy policy":page==="terms"?"Terms of use":"Delete your account"}</h1>
    {page==="delete-account"?<PublicDeletion/>:<p>Draft placeholder. Fly Masters must provide and approve this policy before public release.</p>}
    {page!=='delete-account' && <nav aria-label="Policies" className="flex gap-6 underline">
      <a className="py-3" href="/privacy">Privacy</a><a className="py-3" href="/terms">Terms</a><a className="py-3" href="/delete-account">Delete account</a>
    </nav>}
  </section></>;
}
