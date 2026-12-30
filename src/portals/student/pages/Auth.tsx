import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { normalizePhone, strongPassword } from '@shared/identity.mjs';
import { readReferral, clearReferral } from '@shared/ReferralLanding';
import type { WhatsAppChallenge } from '@shared/components/WhatsAppCodeStep';
import { useAuth } from '@student/hooks/useAuth';
import { getDefaultRoute, resolvePostLoginRedirect, CHAT_PATH } from '@student/lib/auth-utils';
import { supabase } from '@student/integrations/supabase/client';
import { Access } from '../redesign/Access';
import { BranchPicker } from '../redesign/BranchChange';
import { CodeBoxes } from '../redesign/profile';
import { Recovery } from '../redesign/Recovery';

export function DeletionReceipt({receipt}:{receipt:string}){
  return <section className="st-card st-tight" role="status">
    <h2>Deletion requested</h2><p>{receipt}</p>
  </section>;
}

const Auth = () => {
  const [receipt]=useState(()=>{try{return sessionStorage.getItem("fm.deletionReceipt")}catch{return null}});
  useEffect(()=>{if(receipt)sessionStorage.removeItem("fm.deletionReceipt")},[receipt]);
  const navigate = useNavigate();
  const signingUp = useRef(false);
  const location = useLocation();
  const redirectTo = resolvePostLoginRedirect(
    (location.state as { from?: { pathname: string } } | null)?.from?.pathname,
    new URLSearchParams(location.search).get('redirect')
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [registrationSettings, setRegistrationSettings] = useState<{enabled: boolean, message?: string, admin_contact?: any} | null>(null);
  // Pre-filled from a /r/<CODE> link; the student can correct it or type one.
  const [referralCode, setReferralCode] = useState(() => readReferral());
  const [referrerName, setReferrerName] = useState<string | null>(null);
  const [referralBad, setReferralBad] = useState(false);
  const { signIn, signUp, updatePassword, user, userRole, roleLoading, completeMfa, resendMfa } = useAuth();
  const [challenge, setChallenge] = useState<WhatsAppChallenge | null>(null);

  // Check if this is a password recovery or email confirmation callback
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get('type');
    const error = params.get('error');
    const errorDescription = params.get('error_description');
    
    if (type === 'recovery') {
      setIsRecoveryMode(true);
    } else if (type === 'signup') {
      // Email confirmation successful
      setSuccess('Your email is confirmed. You can sign in now.');
      // Clear URL parameters
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    
    // Handle authentication errors from email links
    if (error) {
      setError(errorDescription || 'That link did not work. Please try again.');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    
    // Fetch registration settings
    const fetchRegistrationSettings = async () => {
      const { data }: any = await supabase
        .from('system_settings')
        .select('*')
        .eq('key', 'registration_enabled')
        .maybeSingle();
      
      if (data?.value) {
        setRegistrationSettings(data.value);
      }
    };
    
    fetchRegistrationSettings();
  }, []);

  // Redirect if already authenticated (but not in recovery mode)
  useEffect(() => {
    if (user && !isRecoveryMode && !roleLoading && userRole) {
      const destination = signingUp.current && userRole === 'student' ? CHAT_PATH : redirectTo || getDefaultRoute(userRole);
      navigate(destination, { replace: true });
    }
  }, [user, isRecoveryMode, roleLoading, userRole, navigate, redirectTo]);

  const [dial,setDial]=useState("+91");
  const [login,setLogin]=useState("");
  const mode=new URLSearchParams(location.search).get('mode');
  const [tab,setTab]=useState(mode==='reset'?'reset':mode==='signup'||readReferral()?'signup':'signin');
  const phoneLogin = /^[+0-9 ()-]+$/.test(login.trim());
  const number=normalizePhone(login.trim().startsWith("+") || dial==="+91" ? login : dial+login.trim().replace(/^0/,""));
  const [showReferral,setShowReferral]=useState(()=>!!readReferral());
  const identityField = <div className="st-field">
    <label htmlFor="signin-email">{tab==="signup"?"WhatsApp number":"Phone, email or student login"}</label>
    {/* The country code only matters while a phone number is being typed. */}
    <div className={tab==="signup"||(phoneLogin&&!login.trim().startsWith('+'))?'st-phone':undefined}>
      {(tab==="signup"||(phoneLogin&&!login.trim().startsWith('+'))) && <select aria-label="Country calling code" value={dial} onChange={e=>setDial(e.target.value)}>
        {["+91","+1","+44","+61","+49","+33","+353","+64","+977","+971","+65","+60","+81","+82","+27","+880","+92","+94","+86"].map(code=><option key={code}>{code}</option>)}
      </select>}
      <input id="signin-email" name="login" value={login} onChange={e=>setLogin(e.target.value)} autoComplete={tab==="signup"?"tel-national":"username"} inputMode={tab==="signup"?"tel":undefined} autoCapitalize="none" spellCheck={false} required/>
    </div>
    {tab==="signup" && <small>We may send a code to check this number.</small>}
  </div>;
  // An email typed for sign-in is not a phone number, so it must not follow the student into the WhatsApp box.
  const show=(next:string)=>{
    if(next==='signup'&&!phoneLogin)setLogin('');
    setTab(next);setError(null);setSuccess(null);window.scrollTo(0,0);
  };
  const notes=<>{error && <p role="alert" className="st-note" data-tone="danger">{error}</p>}{success && <p role="status" className="st-note" data-tone="success">{success}</p>}</>;
  const back=<button type="button" className="st-link st-back" onClick={()=>show('signin')}><ChevronLeft size={18} aria-hidden/>Sign in</button>;

  const handleSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = phoneLogin ? number : login.trim();
    if(!email){setError("Check your mobile number and country code.");setIsLoading(false);return;}
    const password = formData.get('password') as string;

    const { error, mfa } = await signIn(email, password);

    if (mfa) {
      setChallenge(mfa);
      setIsLoading(false);
      return;
    }
    if (error) {
      setError(error.message);
      setIsLoading(false);
    }
    // Note: If successful, signIn will redirect automatically
  };

  // Confirm the partner's name as the code is entered: a typo is cheap to fix here
  // and expensive to argue about at commission time.
  useEffect(() => {
    const code = referralCode.trim();
    setReferralBad(false);
    if (!code) { setReferrerName(null); return; }
    const timer = setTimeout(() => {
      fetch(`/api/referral/${encodeURIComponent(code)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('unknown'))))
        .then((d) => setReferrerName(d.partner?.name || null))
        .catch(() => { setReferrerName(null); setReferralBad(true); });
    }, 400);
    return () => clearTimeout(timer);
  }, [referralCode]);

  const [branchError,setBranchError]=useState("");
  const handleSignUp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    if (registrationSettings && !registrationSettings.enabled) {
      setError(registrationSettings.message || 'New user registration is temporarily on hold.');
      setIsLoading(false);
      return;
    }

    const formData = new FormData(e.currentTarget);
    const email = String(formData.get('email') || '').trim();
    const password = formData.get('password') as string;
    const firstName = String(formData.get('firstName') || '').trim();
    const lastName = String(formData.get('lastName') || '').trim();

    if (!strongPassword(password,email)) {
      setError('Use at least 8 characters, not only numbers and not your email.');
      setIsLoading(false);
      return;
    }

    if(!number){setError("Enter a valid WhatsApp number.");setIsLoading(false);return;}
    setBranchError('');
    const branchId=String(formData.get('branch_id')||'')||undefined;
    signingUp.current = true;
    const { error } = await signUp(email, password, firstName, lastName, referralCode,number,branchId,String(formData.get('home_city')||'').trim()||undefined);

    if (error) {
      signingUp.current = false;
      if(error.message==='Choose a branch from the list.'){
        setBranchError(error.message);
        document.getElementById('signup-branch')?.focus();
      } else setError(error.message);
    } else {
      clearReferral();
      setSuccess('Your account is ready.');
    }
    setIsLoading(false);
  };

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    const formData = new FormData(e.currentTarget);
    const newPassword = formData.get('newPassword') as string;
    const confirmPassword = formData.get('confirmPassword') as string;

    if (newPassword !== confirmPassword) {
      setError('The two passwords are different.');
      setIsLoading(false);
      return;
    }

    if (!strongPassword(newPassword)) {
      setError('Use at least 8 characters, not only numbers and not your email.');
      setIsLoading(false);
      return;
    }

    // Coming from an emailed reset link: the link itself proves who it is.
    const resetToken = new URLSearchParams(window.location.search).get('reset_token');
    if (resetToken) {
      const { error: resetError } = await (supabase.auth as any).resetPasswordWithToken(resetToken, newPassword);
      setIsLoading(false);
      if (resetError) {
        setError(resetError.message);
      } else {
        window.history.replaceState({}, document.title, '/auth');
        setIsRecoveryMode(false);
        setSuccess('Password changed. Sign in with your new password.');
      }
      return;
    }

    const { error } = await updatePassword(newPassword);
    
    if (error) {
      setError(error.message);
      setIsLoading(false);
    } else {
      setSuccess('Password changed.');
      // Wait a moment then let the useEffect handle the redirect based on role
      setIsLoading(false);
      setIsRecoveryMode(false);
    }
  };

  if (isRecoveryMode) return <Access><form className="st-form" onSubmit={handleUpdatePassword}>
    <div className="st-tight"><h1>Choose a new password</h1><p className="fm-help">At least 8 characters, not only numbers.</p></div>
    <div className="st-field"><label htmlFor="newPassword">New password</label><input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} required/></div>
    <div className="st-field"><label htmlFor="confirmPassword">New password again</label><input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required/></div>
    {notes}
    <div className="st-foot"><button className="st-btn" disabled={isLoading}>{isLoading ? 'Saving…' : 'Save password'}</button></div>
  </form></Access>;

  if (challenge) return <Access><SignInCode masked={challenge.masked} onBack={() => setChallenge(null)}
    onVerify={async (code) => {
      const { error } = await completeMfa(challenge.challengeId, code);
      if (error) throw new Error((error as any).message || 'That code did not work.');
    }}
    onResend={async () => {
      const { error } = await resendMfa(challenge.challengeId);
      if (error) throw new Error((error as any).message || 'Could not send a new code.');
    }}/></Access>;

  if (tab === 'reset') return <Access><div className="st-form">{back}
    <div className="st-tight"><h1>Forgot password?</h1><p className="fm-help">Choose how to reset it.</p></div><Recovery/></div></Access>;

  if (tab === 'signup') {
    const closed = registrationSettings && !registrationSettings.enabled;
    return <Access><form className="st-form" onSubmit={handleSignUp}>{back}
      <div className="st-tight"><h1>Create account</h1><p className="fm-help">Use your name as it is on your passport.</p></div>
      {closed && <div className="st-note" data-tone="danger"><p>{registrationSettings.message || 'New accounts are closed for now.'}</p>
        {registrationSettings.admin_contact && <p>{[registrationSettings.admin_contact.phone, registrationSettings.admin_contact.email].filter(Boolean).join(', ')}</p>}</div>}
      <div className="st-field"><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" autoComplete="given-name" required/></div>
      <div className="st-field"><label htmlFor="lastName">Last name</label><input id="lastName" name="lastName" autoComplete="family-name" required/></div>
      {identityField}
      <div className="st-field"><label htmlFor="signup-email">Email</label><input id="signup-email" name="email" type="email" autoComplete="email" required/><small>Offer letters go to this email.</small></div>
      <div className="st-field"><label htmlFor="signup-password">Create a password</label><input id="signup-password" name="password" type="password" autoComplete="new-password" minLength={8} required/><small>At least 8 characters, not only numbers.</small></div>
      <BranchPicker error={branchError} clear={()=>setBranchError('')}/>
      {showReferral ? <div className="st-field"><label htmlFor="signup-referral">Referral code</label>
        <input id="signup-referral" name="referralCode" autoComplete="off" autoCapitalize="characters" placeholder="For example RAJE-7K2M" value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())}/>
        {referrerName && <p className="fm-help">Referred by <strong>{referrerName}</strong></p>}
        {referralBad && <p className="st-note" data-tone="danger">We do not know that code. Check it, or clear it to continue.</p>}</div>
        : <button type="button" className="st-link" style={{alignSelf:'flex-start'}} onClick={()=>setShowReferral(true)}>I have a referral code</button>}
      {notes}
      <div className="st-foot"><button className="st-btn" disabled={isLoading || !!closed}>{isLoading ? 'Creating your account…' : 'Create my account'}</button><Agree/></div>
    </form></Access>;
  }

  return <Access><form className="st-form" onSubmit={handleSignIn}>
    {receipt && <DeletionReceipt receipt={receipt}/>}
    <h1>Sign in</h1>
    {identityField}
    <div className="st-field"><label htmlFor="signin-password">Password</label><input id="signin-password" name="password" type="password" autoComplete="current-password" required/></div>
    {notes}
    <button className="st-btn" disabled={isLoading}>{isLoading ? 'Signing in…' : 'Sign in'}</button>
    <button type="button" className="st-link" style={{alignSelf:'center'}} onClick={()=>show('reset')}>Forgot password?</button>
    <div className="st-foot"><p className="fm-help" style={{textAlign:'center'}}>New to Fly Masters?</p>
      <button type="button" className="st-btn st-soft" onClick={()=>show('signup')}>Create an account</button><Agree/></div>
  </form></Access>;
};

const Agree = () => <p className="fm-help" style={{textAlign:'center'}}>By continuing, you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>;

/** The second step of sign-in for an account that asks for a WhatsApp code. */
function SignInCode({ masked, onVerify, onResend, onBack }: { masked: string; onVerify: (code: string) => Promise<void>; onResend: () => Promise<void>; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [wait, setWait] = useState(30);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); } catch (problem: any) { setMessage(problem?.message || 'Please try again.'); setCode(''); } finally { setBusy(false); }
  };
  return <form className="st-form" onSubmit={(event) => { event.preventDefault(); if (code.length === 6) void run(() => onVerify(code)); }}>
    <button type="button" className="st-link st-back" onClick={onBack}><ChevronLeft size={18} aria-hidden/>Back</button>
    <div className="st-tight"><h1>Enter the code</h1><p className="fm-help">Sent on WhatsApp to {masked}</p></div>
    <CodeBoxes value={code} onChange={setCode} label="Six-digit WhatsApp code" disabled={busy}/>
    {message && <p role="alert" className="st-note" data-tone="danger">{message}</p>}
    {wait > 0 ? <p className="fm-help">You can ask for a new code in 0:{String(wait).padStart(2, '0')}.</p>
      : <button type="button" className="st-link" style={{alignSelf:'flex-start'}} disabled={busy} onClick={() => void run(async () => { await onResend(); setWait(30); setCode(''); })}>Send a new code</button>}
    <div className="st-foot"><button className="st-btn" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Continue'}</button></div>
  </form>;
}

export default Auth;
