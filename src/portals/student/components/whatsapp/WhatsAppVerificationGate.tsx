import { studentOtpPhone } from '@shared/studentOtpPhone';
import { useEffect, useState } from 'react';
import { Loader2, MessageCircle } from 'lucide-react';
import { Card, CardContent } from '@student/components/ui/card';
import { Button } from '@student/components/ui/button';
import { Input } from '@student/components/ui/input';
import ChatInput from '@student/components/chat/ChatInput';
import {
  getWhatsAppVerificationStatus,
  sendWhatsAppOtp,
  verifyWhatsAppOtp,
  WhatsAppApiError,
} from '@student/lib/whatsappApi';

type GateStep = 'error' | 'loading' | 'phone' | 'otp' | 'advisor' | 'verified';

export function AdvisorOpening() {
  return <div className="max-w-lg rounded-2xl rounded-tl-sm bg-sky-50 p-4 text-sm leading-relaxed text-slate-800">
    Hi! I’m your Fly Masters study advisor. Let’s verify your WhatsApp number, then talk about your study plans. Once you confirm your answers, I’ll show you your dashboard.
  </div>;
}

export function WhatsAppVerificationGate({ children, portalUserId, onSignOut, advisor }: { advisor?: React.ReactNode; children: React.ReactNode; portalUserId?: string; onSignOut?: () => void }) {
  const [step, setStep] = useState<GateStep>('loading');
  const [phone, setPhone] = useState('');
  const [displayPhone, setDisplayPhone] = useState('');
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

  if (step === 'error') {
    return <div className="mx-auto max-w-xl space-y-4 p-6">
      <p role="alert">{status}</p>
      <Button onClick={() => window.location.reload()}>Retry</Button>
      {onSignOut && <Button variant="ghost" onClick={onSignOut}>Sign out</Button>}
    </div>;
  }

  if (step === 'loading') {
    return (
      <Card className="glass-card">
        <CardContent className="py-16 text-center text-muted-foreground">
          <Loader2 className="w-8 h-8 mx-auto mb-3 animate-spin" />
          Checking WhatsApp verification...
        </CardContent>
      </Card>
    );
  }

  if (step === 'verified') return <>{children}</>;

  return (
    <section className={portalUserId ? "mx-auto flex h-dvh max-w-3xl flex-col bg-background shadow-lg" : "flex min-h-0 flex-col overflow-auto"}>
      {portalUserId && (
        <header className="flex items-center gap-3 bg-gradient-to-r from-blue-600 to-sky-600 px-5 py-4 text-white">
          <MessageCircle aria-hidden />
          <div className="flex-1">
            <h1 className="font-semibold">Fly Masters Advisor</h1>
            <p className="text-xs">{step === 'advisor' ? 'WhatsApp verified · Study plans' : 'Getting started · WhatsApp verification'}</p>
          </div>
          <Button variant="ghost" onClick={onSignOut}>Sign out</Button>
        </header>
      )}
      {step === 'advisor' ? advisor : (
        <div className="flex flex-1 flex-col gap-4 overflow-auto p-4">
          {portalUserId && <AdvisorOpening />}
          {step === 'otp' && <div className="self-end rounded-2xl bg-primary px-4 py-2 text-primary-foreground">{displayPhone}</div>}
          <div className="self-start rounded-2xl rounded-tl-sm bg-muted p-4 text-sm">
            {step === 'otp' ? 'Enter the six-digit code I sent to your WhatsApp. It won’t be saved in this chat.' : 'What’s your WhatsApp number?'}
          </div>
          <div className="mt-auto space-y-3 border-t pt-4">
        {step === 'phone' ? (
          <>
            <div className="flex gap-2">
              <Input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                aria-label="WhatsApp number with country code"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+91 98765 43210"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void requestCode();
                  }
                }}
              />
            </div>
            <p className="text-xs text-muted-foreground">India: 10 digits. Elsewhere: include + and your country code (11–15 digits total).</p>
            <Button onClick={() => void requestCode()} disabled={sending || !studentOtpPhone(phone)}>
              {sending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Send WhatsApp code
            </Button>
          </>
        ) : (
          <div className="w-full">
            <ChatInput
              otpMode
              phoneNumber={displayPhone || `+${studentOtpPhone(phone)}`}
              isLoading={sending}
              onSendMessage={submitCode}
            />
            <div className="px-6 pb-4">
              <Button variant="ghost" size="sm" onClick={() => void requestCode()} disabled={sending || remaining>0}>
                {remaining ? "Resend in "+remaining+"s" : "Resend code"}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setStep('phone')} disabled={sending}>
                Use a different number
              </Button>
            </div>
          </div>
        )}
        {status ? <p className="text-sm text-destructive">{status}</p> : null}
          </div>
        </div>
      )}
    </section>
  );
}
