import {FileText,Phone} from 'lucide-react';
import {Link,useLocation} from 'react-router-dom';
import {AdvisorAnswer} from '../../../redesign/AdvisorAnswer';
import {Intake,checkYourDetails} from '../../../redesign/Intake';
import {Empty,Go,Loading,timeOf,shortDate} from '../../../redesign/ui';
import {isStoreReview} from "@student/lib/studentPreviewMock";
import {useChatScroll} from "@shared/components/useChatScroll";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import ChatInput from '@student/components/chat/ChatInput';
import type { UniversityRecommendation } from '@student/lib/universityRecommendations';
import { WhatsAppVerificationGate } from '@student/components/whatsapp/WhatsAppVerificationGate';
import { getMyCase, sendCaseMessage, type CaseMessage, type CaseOwner } from '@student/lib/caseChatApi';

/**
 * The student's one conversation with Fly Masters, in the original AI chat's
 * look. The AI starts with what the profile already says and asks only
 * what's missing, then shows university recommendations. When a telecaller
 * and later a counselor are assigned, a notice appears and they reply in
 * this same chat. Questions later on are answered by the AI only from Fly
 * Masters' FAQs/policies (checked by staff); anything else goes to the
 * assigned person. Server side: server/routes/cases.mjs.
 */

const ROLE_LABEL: Record<string, string> = {
  telecaller: 'Telecaller',
  counselor: 'Counselor',
  admin: 'Fly Masters',
};

const CALL_REQUEST = 'Please call me about my study plans.';
type DisplayMessage = CaseMessage & { summaryVersion?: string | null; expectedField?: string | null; local_status?: 'failed'; client_message_id?: string };

const dayOf = (value: string) => {
  const date = new Date(value), today = new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toDateString() === today.toDateString() ? 'Today' : shortDate(value);
};

function Bubble({ m, showName, onRetry }: { m: DisplayMessage; showName: boolean; onRetry?: () => void }) {
  const mine = m.sender_role === 'student', ai = m.sender_role === 'ai';
  const checked = m.source === 'faq' && (m.review_status === 'approved' || m.review_status === 'corrected');
  return (
    <div className="st-msg" data-me={mine || undefined} data-ai={ai || undefined}>
      {!mine && showName && <span className="st-who">{ai ? 'AI advisor' : m.sender_name || 'Fly Masters'}{!ai && <span>, {(ROLE_LABEL[m.sender_role] || 'Fly Masters').toLowerCase()}</span>}</span>}
      <div className="st-bubble">{ai ? <AdvisorAnswer body={checkYourDetails(m.body)} source={m.source}/> : m.body}</div>
      <span className="st-time">{[timeOf(m.created_at), m.channel === 'whatsapp' && 'on WhatsApp', checked && (m.review_status === 'corrected' ? 'corrected by ' : 'checked by ') + (m.reviewed_by_name || 'your counselor')].filter(Boolean).join(', ')}</span>
      {m.local_status === 'failed' && onRetry && <button type="button" className="st-link" data-tone="danger" onClick={onRetry}>Not sent. Try again</button>}
    </div>
  );
}

interface StudentCaseChatProps {
  /** The first questions, before the student has an account to look at. */
  onboarding?: boolean;
}

export function StudentCaseChat(props: StudentCaseChatProps = {}) {
  if (isStoreReview()) return <VerifiedStudentCaseChat {...props} />;
  return <WhatsAppVerificationGate><VerifiedStudentCaseChat {...props} /></WhatsAppVerificationGate>;
}

/** Shown until the student writes for the first time. A tap fills the box, so it can be changed before sending. */
const STARTERS = ['Which documents do I need?', 'Help me choose a course', 'What happens next?'];

export function VerifiedStudentCaseChat({ onboarding }: StudentCaseChatProps) {
  const draft = (useLocation().state as { draft?: string } | null)?.draft;
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [owner, setOwner] = useState<CaseOwner | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [intakeDone, setIntakeDone] = useState(false);
  const [sending, setSending] = useState(false);
  const [starter, setStarter] = useState('');
  // The quick menu button stays above the message box, however tall it is.
  const composer = useCallback((el: HTMLDivElement | null) => {
    const root = document.documentElement;
    watch.current?.disconnect();
    if (!el) { root.style.removeProperty('--fm-low'); return; }
    watch.current = new ResizeObserver(() => root.style.setProperty('--fm-low', el.offsetHeight + 'px'));
    watch.current.observe(el);
  }, []);
  const watch = useRef<ResizeObserver | null>(null);
  const scroll=useChatScroll("student",messages.at(-1)?.id);

  const summary = useRef<string | null>(null);
  const field = useRef<string | null>(null);
  const busy = useRef(false);
  const revision = useRef(0);
  const load = useCallback(async () => {
    if (busy.current) return;
    const current = ++revision.current;
    const data = await getMyCase();
    if (revision.current !== current) return;
    summary.current = data.summary_version;
    field.current = data.intake_field;
    setMessages(prev=>[...data.messages,...prev.filter(m=>m.local_status==="failed" && !data.messages.some(r=>r.client_message_id===m.client_message_id))]);
    setOwner(data.owner);
    setIntakeDone(data.intake_complete);
    setLoadError('');
  }, []);

  useEffect(() => {
    load()
      .catch((error) => setLoadError(error instanceof Error ? error.message : 'Could not load your chat.'))
      .finally(() => setLoading(false));
    let polling=false;
    const poll = window.setInterval(() => {
      if (document.hidden || polling) return;
      if (document.visibilityState !== 'visible') return;
      polling=true;
      load().catch(() => {}).finally(()=>{polling=false;});
    }, 4000);
    return () => window.clearInterval(poll);
  }, [load]);

  const send = async (body: string, retryId?: string, expectedField = field.current, summaryVersion = summary.current) => {
    if (!body.trim() || busy.current) return;
    busy.current = true;
    revision.current++;
    setSending(true);
    const clientMessageId = retryId || crypto.randomUUID();
    const temp: DisplayMessage = {
      id: `temp-${clientMessageId}`,
      kind: 'text',
      sender_role: 'student',
      sender_id: null,
      sender_name: null,
      body,
      data: null,
      channel: 'app',
      source: null,
      sources: [],
      review_status: null,
      reviewed_by_name: null,
      created_at: new Date().toISOString(),
      expectedField, summaryVersion,
      client_message_id: clientMessageId,
    };
    setMessages((prev) => [...prev.filter((m) => m.client_message_id !== clientMessageId), temp]);
    try {
      const result = await sendCaseMessage(body, clientMessageId, expectedField, summaryVersion);
      summary.current = result.summary_version;
      field.current = result.intake_field;
      setOwner(result.owner);
      setIntakeDone(Boolean(result.intake_complete));
      setMessages((prev) => [...prev.filter((m) => m.id !== temp.id && !result.messages.some(reply => reply.id === m.id)), ...result.messages]);
      busy.current=false;
      void load().catch(()=>{});
    } catch (error) {
      setMessages((prev) => prev.map((m) => m.id === temp.id ? { ...m, local_status: 'failed' as const } : m));
      toast.error(error instanceof Error ? error.message : 'Message not sent. Use Retry to send the same message safely.');
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  if (loading) return <Loading label="Loading your chat"/>;

  if (loadError) {
    const ref=loadError.match(/FM-[a-z0-9-]+/i)?.[0];
    return <section className="st-screen"><div role="alert"><Empty title={loadError === 'Students only' ? 'This chat is for student accounts.' : 'We could not open your chat.'}
      action={<button type="button" className="st-btn" onClick={()=>void load().catch(()=>{})}>Try again</button>}>{ref ? 'Reference '+ref : 'Check your connection and try again.'}</Empty></div></section>;
  }

  const requested = messages.some(m => m.sender_role === 'student' && !m.local_status &&
    /^(?:please )?call me(?: about my study plans)?[.!?]*$/i.test(m.body.trim()) &&
    Date.parse(m.created_at) > Date.now() - 24 * 60 * 60 * 1000);

  if (onboarding && (intakeDone || field.current)) return <Intake done={intakeDone} field={field.current || ''} busy={sending} send={send}
    messages={messages.filter(m => m.kind === 'text')} requested={requested} onCall={()=>void send(CALL_REQUEST)}/>;

  const call = intakeDone && <button type="button" className="st-icon" disabled={sending || requested}
    aria-label={requested ? 'Call requested' : 'Ask for a call'} title={requested ? 'Call requested' : 'Ask for a call'} onClick={()=>void send(CALL_REQUEST)}><Phone aria-hidden size={20}/></button>;
  return (
    <section className="st-chat">
      <ChatHeading owner={owner} call={call}/>
      <div ref={scroll.box} onScroll={scroll.onScroll} className="st-log" role="log" aria-label="Chat conversation" aria-live="polite" tabIndex={0}>
        {messages.map((m, index) => {
          const before = messages[index - 1];
          const day = dayOf(m.created_at);
          const newDay = day && (!before || dayOf(before.created_at) !== day);
          const unis = m.kind === 'recommendations' ? (m.data?.universities || []) as UniversityRecommendation[] : [];
          return <React.Fragment key={m.id}>
            {newDay && <p className="st-day">{day}</p>}
            {m.kind === 'system' ? <p className="st-day">{m.body.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '')}</p>
              : <Bubble m={m} showName={newDay || !before || before.kind === 'system' || before.sender_role !== m.sender_role || before.sender_name !== m.sender_name}
                  onRetry={m.local_status === 'failed' ? () => void send(m.body, m.client_message_id, m.expectedField, m.summaryVersion) : undefined}/>}
            {unis.length > 0 && <div className="st-list st-matches">{unis.map(u => <Go key={u.id} title={u.name} sub={[u.programs?.[0]?.split(' · ').pop(), u.location].filter(Boolean).join(', ')} to={'/student/universities?'+new URLSearchParams({q:u.name})}/>)}</div>}
          </React.Fragment>;
        })}
        {sending && <p className="st-day" role="status">Sending…</p>}
      </div>
      {scroll.unseen && <button type="button" className="st-choice st-new" onClick={scroll.jump}>New messages ↓</button>}
      {/* Discard a draft if polling replaces the question or summary in another tab. */}
      <div className="fm-chat-composer" ref={composer}>
        {requested && <CallReceipt/>}
        {intakeDone && !draft && !starter && !messages.some(m => m.sender_role === 'student') && <div className="st-choices st-starters" role="group" aria-label="Questions to start with">
          {STARTERS.map(text => <button key={text} type="button" className="st-choice" onClick={()=>setStarter(text)}>{text}</button>)}</div>}
        {!intakeDone && field.current && ["country","field","target_degree"].includes(field.current) && <p className="fm-help">You can also write Not sure.</p>}
        <ChatInput key={(summary.current ?? field.current ?? 'advisor')+starter} onSendMessage={send} isLoading={sending} initial={starter || draft}
          before={<Link className="st-icon" to="/student/documents" aria-label="Send a document" title="Send a document"><FileText size={20} aria-hidden/></Link>}/>
      </div>
    </section>
  );
}

export function ChatHeading({owner,call}:{owner:CaseOwner|null;call?:React.ReactNode}){
  const staff=owner && owner.role!=='ai' ? owner : null;
  return <header className="st-chat-head"><div className="st-grow"><h1>{staff?.name || 'AI advisor'}</h1>
    <p className="fm-help">{staff ? 'Your '+(ROLE_LABEL[staff.role]||'counselor').toLowerCase()+'. The AI advisor helps here too.' : 'Quick answers, any time. Your counselor reads this chat.'}</p></div>{call}
  </header>;
}

export function CallReceipt(){
  return <p role="status" className="fm-help">Your call request is in this chat. You can keep asking questions here.</p>;
}
