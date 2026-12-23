import {useEffect,useState,type FormEvent} from 'react';
import {normalizePhone,strongPassword} from '@shared/identity.mjs';
import {apiUrl} from '../lib/apiBase';
import {whatsappLink} from '../lib/contact';

const methods=['WhatsApp code','Email reset link'] as const;
type Method=typeof methods[number];

export function Recovery(){
  const [method,setMethod]=useState<Method>(methods[1]);
  const [disabled,disable]=useState<Method[]>([]);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    let mounted=true;
    async function load(){
      try {
        const res=await fetch(apiUrl('/__auth/recovery-options'),{signal:controller.signal});
        const data=res.ok ? await res.json() : {};
        if(!mounted)return;
        disable(methods.filter((_,i)=>(i===0?data.whatsapp:data.email)!==true));
        setMethod(data.email===true?methods[1]:methods[0]);
      } catch {
        if(mounted)disable([...methods]);
      } finally {
        clearTimeout(timer);
        if(mounted)setLoading(false);
      }
    }
    void load();
    return ()=>{mounted=false;clearTimeout(timer);controller.abort();};
  },[]);
  const [challenge,setChallenge]=useState('');
  const [phone,setPhone]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  const mobile=method===methods[0];
  const options=methods.filter(m=>!disabled.includes(m));
  const input='block w-full min-h-12 rounded-md border bg-background p-3';
  function switchTo(m:Method){
    setMethod(m);
    setChallenge('');
    setMessage('');
  }
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const form=new FormData(event.currentTarget);
    const number=normalizePhone(phone);
    const password=String(form.get('password')||'');
    if(mobile&&!number)return setMessage('Check the phone number.');
    if(challenge&&!strongPassword(password))return setMessage('Use at least 8 characters, not only digits.');
    setBusy(true);
    setMessage('');
    try{
      const body=!mobile?{action:'reset_request',email:String(form.get('email')).trim()}:
        challenge?{action:'whatsapp_reset_confirm',phone:number,challengeId:challenge,code:form.get('code'),password}:
        {action:'whatsapp_reset_request',phone:number};
      // Email unavailability is a normal 503 response. Handle it here without
      // the global fetch handler showing a second generic error.
      const response=await new Promise<XMLHttpRequest>((resolve,reject)=>{
        const req=new XMLHttpRequest();
        req.open('POST',apiUrl('/__auth'));
        req.setRequestHeader('Content-Type','application/json');
        req.responseType='json';
        req.timeout=15000;
        req.onerror=req.ontimeout=()=>reject(Error());
        req.onload=()=>resolve(req);
        req.send(JSON.stringify(body));
      });
      if(response.status===429)return setMessage('Too many attempts. Try again in 15 minutes.');
      if(response.status===404 || response.status===503){
        disable([...disabled,method]);
        switchTo(mobile?methods[1]:methods[0]);
        return setMessage('That reset method is unavailable.');
      }
      const data=response.response;
      if(response.status>=400 || !data || data.error)return setMessage(challenge?'Wrong or expired code. Try again or request a new code.':'Please check your details and try again.');
      if(!mobile)return setMessage('If that email has an account, a reset link is on its way. Check your spam folder too.');
      if(challenge){
        if(!data.ok)throw Error();
        setDone(true);
        return;
      }
      if(!data.challengeId)throw Error();
      setChallenge(data.challengeId);
      setMessage('If eligible, a code will arrive on your verified WhatsApp number.');
    }catch{
      setMessage('Could not connect. Please try again.');
    }finally{setBusy(false);}
  }
  if(loading)return <p role="status">Checking reset options…</p>;
  if(done)return <p role="status">Password changed. Sign in with your new password.</p>;
  if(!options.length)return <section className="space-y-3">
    <p>Both reset methods are unavailable right now.</p>
    <a className="fm-action" href={whatsappLink('I need help resetting my student password.')}>WhatsApp us</a>
  </section>;
  return <section className="space-y-4">
    <div className="flex gap-2" role="group" aria-label="Password reset method">
      {options.map(m=><button key={m} type="button" disabled={busy} aria-pressed={m===method}
        className="min-h-12 flex-1 rounded-lg border p-2 aria-pressed:border-current aria-pressed:font-bold"
        onClick={()=>{if(m!==method)switchTo(m);}}>{m}</button>)}
    </div>
    <form key={method} onSubmit={submit} className="space-y-3">
      {mobile?<label className="block">WhatsApp number
        <input type="tel" autoComplete="tel" className={input} required readOnly={!!challenge} placeholder="+91 or international number" value={phone} onChange={e=>setPhone(e.target.value)}/>
      </label>:<label className="block">Email<input id="reset-email" type="email" name="email" autoComplete="email" className={input} required/></label>}
      {challenge && <>
        <label className="block">Six-digit code<input className={input} name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" required/></label>
        <label className="block">New password<input className={input} name="password" autoComplete="new-password" type="password" minLength={8} required/></label>
        <button type="button" className="min-h-12" disabled={busy} onClick={()=>switchTo(method)}>Request a new code</button>
      </>}
      {message && <p role="status">{message}</p>}
      <button type="submit" className="fm-action min-h-12 w-full" disabled={busy}>{busy?'Please wait…':challenge?'Reset password':mobile?'Send WhatsApp code':'Send reset link'}</button>
    </form>
  </section>;
}
