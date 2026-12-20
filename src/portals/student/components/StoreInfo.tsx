import {useState} from "react";
import {supabase} from "@student/integrations/supabase/client";
import {apiUrl} from "@student/lib/apiBase";
import {isStoreReview} from "@student/lib/studentPreviewMock";

export function DeleteAccount(){
  const [state,set]=useState("idle");
  async function request(){
    if(!window.confirm("Request permanent deletion of your account and associated data? Staff will review legal retention requirements before erasure.")) return;
    set("sending");
    try {
      if(isStoreReview()){set("demo");return;}
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token) throw Error();
      const res=await fetch(apiUrl("/__auth"),{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
        body:JSON.stringify({action:"request_erasure",confirm:"DELETE"})});
      if(!res.ok || !(await res.json()).requested) throw Error();
      set("requested");
    }catch{set("failed");}
  }
  return <section className="mt-8 border-t pt-4">
    <button type="button" className="text-red-700 min-h-11" disabled={state!=="idle" && state!=="failed"} onClick={request}>Delete my account</button>
    <p role="status">{{requested:"Deletion requested. Your account remains active pending review.",failed:"Could not record request. Sign in and retry.",demo:"Review account only. No data was sent."}[state]}</p>
    <a href="/delete-account">Deletion details</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
  </section>;
}

export function PublicInfo({page}:{page:string}){
  return <main className="mx-auto max-w-xl space-y-5 p-8">
    <h1 className="text-2xl font-semibold">Fly Masters · {page==="privacy"?"Privacy policy":page==="terms"?"Terms of use":"Delete your account"}</h1>
    {page==="delete-account"?<>
      <p>In a browser or the app, sign in, open My Profile, choose Delete my account and confirm. This requests deletion of your login, profile, conversations, documents and application data.</p>
      <p>Staff review the request before erasure. Records subject to legal retention may remain. The retention schedule and alternate contact are awaiting confirmation.</p>
      <a className="underline" href="/auth?redirect=/student/profile">Sign in to request deletion</a>
    </>:<p>Draft placeholder. Fly Masters must provide and approve this policy before public release.</p>}
  </main>;
}
