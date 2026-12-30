import { studentOtpPhone } from '@shared/studentOtpPhone';
import React, { useEffect, useState } from 'react';
import { LoadFailure } from '@shared/ScreenState';
import { Access } from '../../redesign/Access';
import { CodeBoxes } from '../../redesign/profile';
import { Loading } from '../../redesign/ui';
import {
  getWhatsAppVerificationStatus,
  sendWhatsAppOtp,
  verifyWhatsAppOtp,
  WhatsAppApiError,
} from '@student/lib/whatsappApi';

type GateStep = 'error' | 'loading' | 'phone' | 'otp' | 'advisor' | 'verified';

export function WhatsAppVerificationGate({ children, portalUserId, onSignOut, advisor }: { advisor?: React.ReactNode; children: React.ReactNode; portalUserId?: string; onSignOut?: () => void }) {
  const [step, setStep] = useState<GateStep>('loading');
  const [phone, setPhone] = useState('');
  const [displayPhone, setDisplayPhone] = useState('');
  const [code, setCode] = useState('');
  const [testNumber, setTestNumber] = useState(false);
  const [status, setStatus] = useState('');
  const [sending, setSending] = useState(false);
  const [remaining,setRemaining]=useState(0);
  useEffect(()=>{
    if(remaining<=0)return;
    const timer=setTimeout(()=>setRemaining(n=>Math.max(0,n-1)),1000);
    return ()=>clearTimeout(timer);
  },[remaining]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const result = await getWhatsAppVerificationStatus();
        if (cancelled) return;
        if (portalUserId && result.user_id !== portalUserId) throw new Error("Session changed. Please sign in again.");
        if (portalUserId && result.verified && result.portal_required !== false) {
          setStep('advisor');
          return;
        }
        if (result.verified || (portalUserId && result.portal_required === false)) {
          setDisplayPhone(result.phone_number || '');
          setStep('verified');
          return;
        }
        if(result.delivery_notice)setStatus(result.delivery_notice);
        if (result.phone_number) {
          setPhone(result.phone_number);
          if (result.code_pending) {
            setRemaining(result.retry_after_seconds||0);
            setDisplayPhone(result.phone_number);
            setStep('otp');
            return;
          }
        }
        setStep('phone');
      } catch (error: any) {
        if (cancelled) return;
        setStatus(error.message || 'Could not check WhatsApp verification.');
        setStep('error');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [portalUserId]);

  useEffect(()=>{
    if(step!=="otp") return;
    let stopped=false;
    const checks=[5000,20000,60000,120000,240000].map(ms=>setTimeout(async()=>{
      const result=await getWhatsAppVerificationStatus().catch(()=>null);
      if(stopped || !result?.delivery_notice || (portalUserId && portalUserId!==result.user_id))return;
      setStatus(result.delivery_notice);
      setStep("phone");
    },ms));
    return ()=>{stopped=true;checks.forEach(clearTimeout);};
  },[step,portalUserId,displayPhone]);

  const requestCode = async () => {
    if (sending) return;
    if (!studentOtpPhone(phone)) {
      setStatus('Enter a 10-digit Indian number or + followed by 11 to 15 digits including the country code.');
      return;
    }
    setSending(true);
    setStatus('');
    try {
      const result = await sendWhatsAppOtp(phone);
      setRemaining(60);
      setTestNumber(!!result.test_number);
      setDisplayPhone(result.phone_number);
      setStep('otp');
    } catch (error: any) {
      if (error instanceof WhatsAppApiError && error.codePending) {
        setRemaining(error.retryAfterSeconds||0);
        setDisplayPhone(error.phoneNumber || `+${studentOtpPhone(phone)}`);
        setStep('otp');
        setStatus(error.message);
        return;
      }
      setStatus(error.message || 'Could not send the WhatsApp code.');
    } finally {
      setSending(false);
    }
  };

  const submitCode = async (code: string) => {
    if (sending) return;
    setSending(true);
    setStatus('');
    try {
      const result = await verifyWhatsAppOtp(phone, code);
      if (!result.verified) throw new Error('WhatsApp verification did not complete. Please try again.');
      if (portalUserId) {
        const saved = await getWhatsAppVerificationStatus();
        if (saved.user_id !== portalUserId || !saved.verified) throw new Error("Please refresh to resume verification.");
        setStep(saved.portal_required === false ? 'verified' : 'advisor');
        return;
      }
      setDisplayPhone(result.phone_number);
      setStep('verified');
    } catch (error: any) {
      setStatus(error.message || 'Could not verify that code.');
    } finally {
      setSending(false);
    }
  };

  if (step === 'verified') return <>{children}</>;
  const wrap = (content: React.ReactNode) => portalUserId ? <Access started home={false} onSignOut={onSignOut}>{content}</Access> : <section className="st-screen">{content}</section>;
  if (step === 'loading') return wrap(<Loading label="Checking your WhatsApp number"/>);
  if (step === 'error') return wrap(<div className="st-form"><LoadFailure message={status}/></div>);
  if (step === 'advisor') return wrap(advisor);
  const shown = displayPhone || `+${studentOtpPhone(phone)}`;
  return wrap(step === 'phone'
    ? <form className="st-form" onSubmit={(event) => { event.preventDefault(); void requestCode(); }}>
        <div className="st-tight"><h1>Check your WhatsApp number</h1><p className="fm-help">We send a six-digit code to it. You do this once.</p></div>
        <div className="st-field"><label htmlFor="gate-phone">WhatsApp number</label><input id="gate-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={(event) => setPhone(event.target.value)}/>
          <small>Outside India, start with + and the country code.</small></div>
        {status && <p role="alert" className="st-note" data-tone="danger">{status}</p>}
        <div className="st-foot"><button className="st-btn" disabled={sending || !studentOtpPhone(phone)}>{sending ? 'Please wait…' : 'Send code'}</button></div>
      </form>
    : <form className="st-form" onSubmit={(event) => { event.preventDefault(); if (code.length === 6) void submitCode(code); }}>
        <div className="st-tight"><h1>Enter the code</h1><p className="fm-help">{testNumber ? 'Test number, no message is sent. Enter the last 6 digits of ' : 'Sent on WhatsApp to '}<span dir="ltr">{shown}</span></p></div>
        <CodeBoxes value={code} onChange={setCode} label="Six-digit code" disabled={sending}/>
        {status && <p role="alert" className="st-note" data-tone="danger">{status}</p>}
        <div className="st-between"><button type="button" className="st-link" disabled={sending} onClick={() => { setCode(''); setStatus(''); setStep('phone'); }}>Change number</button>
          {remaining > 0 ? <span className="fm-help">New code in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
            : <button type="button" className="st-link" disabled={sending} onClick={() => { setCode(''); void requestCode(); }}>Send a new code</button>}</div>
        <div className="st-foot"><button className="st-btn" disabled={sending || code.length !== 6}>{sending ? 'Checking…' : 'Continue'}</button></div>
      </form>);
}
