import {Phone} from 'lucide-react';
import {AdvisorAnswer} from '../../../redesign/AdvisorAnswer';
import {Intake} from '../../../redesign/Intake';
import {isStoreReview} from "@student/lib/studentPreviewMock";
import {useChatScroll} from "@shared/components/useChatScroll";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, GraduationCap, Headphones, User, BookOpen, PencilLine, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent } from '@student/components/ui/card';
import EnhancedTypingIndicator from '@student/components/chat/EnhancedTypingIndicator';
import UniversityResults from '@student/components/chat/UniversityResults';
import ExpertHelpSection from '@student/components/chat/ExpertHelpSection';
import ChatInput from '@student/components/chat/ChatInput';
import type { UniversityRecommendation } from '@student/lib/universityRecommendations';
import { AdvisorOpening, WhatsAppVerificationGate } from '@student/components/whatsapp/WhatsAppVerificationGate';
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

function time(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function Avatar({ role }: { role: string }) {
  if (role === 'student') {
    return (
      <div className="flex-shrink-0 w-10 h-10 rounded-full bg-accent-cyan flex items-center justify-center ml-3 shadow-card">
        <User className="w-5 h-5 text-white" />
      </div>
    );
  }
  const Icon = role === 'telecaller' ? Headphones : role === 'counselor' ? GraduationCap : Bot;
  const bg = role === 'ai' ? 'bg-gradient-primary' : 'bg-emerald-600';
  return (
    <div className={`flex-shrink-0 w-10 h-10 rounded-full ${bg} flex items-center justify-center mr-3 shadow-card`}>
      <Icon className="w-5 h-5 text-white" />
    </div>
  );
}

const CALL_REQUEST = 'Please call me about my study plans.';
type DisplayMessage = CaseMessage & { summaryVersion?: string | null; expectedField?: string | null; local_status?: 'failed'; client_message_id?: string };

function Bubble({ m, onRetry }: { m: DisplayMessage; onRetry?: () => void }) {
  const isUser = m.sender_role === 'student';
  const isStaff = m.sender_role === 'telecaller' || m.sender_role === 'counselor' || m.sender_role === 'admin';
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4 animate-scale-in`}>
      {!isUser && <Avatar role={m.sender_role} />}
      <div
        className={`max-w-[85%] sm:max-w-[75%] p-4 rounded-2xl break-words shadow-card ${
          isUser
            ? 'bg-gradient-primary text-white rounded-br-md'
            : isStaff
              ? 'bg-emerald-50 border border-emerald-100 text-foreground rounded-bl-md'
              : 'bg-card backdrop-blur-sm border border-border/50 text-foreground rounded-bl-md'
        }`}
      >
        {isStaff && (
          <p className="text-xs font-semibold text-emerald-700 mb-1">
            {m.sender_name || 'Fly Masters'} · {ROLE_LABEL[m.sender_role]}
          </p>
        )}
        {m.sender_role==='ai' ? <AdvisorAnswer body={m.body.includes('Please check your details:')
            ? m.body.split('To change one answer, reply Edit followed by')[0].trim()
            : m.body} source={m.source}/> :
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{m.body}</p>}
        {m.source === 'faq' && (m.sender_role !== 'ai' || m.review_status === 'approved' || m.review_status === 'corrected') && (
          <p className="text-[11px] mt-2 text-muted-foreground flex items-center gap-1">
            {m.review_status === 'corrected' ? (
              <><PencilLine className="w-3 h-3" /> Corrected by {m.reviewed_by_name || 'your advisor'}</>
            ) : m.review_status === 'approved' ? (
              <><CheckCircle2 className="w-3 h-3" /> Checked by {m.reviewed_by_name || 'your advisor'}</>
            ) : (
              <><BookOpen className="w-3 h-3" /> From Fly Masters FAQs</>
            )}
          </p>
        )}
        <span className={`text-xs mt-2 block ${isUser ? 'opacity-80' : 'opacity-60'}`}>
          {time(m.created_at)}
          {m.channel === 'whatsapp' ? ' · via WhatsApp' : ''}
        </span>
        {m.local_status === 'failed' && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 text-xs font-medium underline underline-offset-2 opacity-90 hover:opacity-100"
          >
            Not sent — Retry
          </button>
        )}
      </div>
      {isUser && <Avatar role="student" />}
    </div>
  );
}

interface StudentCaseChatProps {
  onboarding?: boolean;
  /** Fills its parent (the floating chat panel) with smaller spacing. */
  compact?: boolean;
  /** Called when a link in compact mode asks to open the full Messages page. */
  onOpenFull?: () => void;
  /** Lets the floating panel show who is helping in its own header. */
  onOwnerChange?: (owner: CaseOwner | null) => void;
}

export function StudentCaseChat(props: StudentCaseChatProps = {}) {
  if (isStoreReview()) return <VerifiedStudentCaseChat {...props} />;
  return <WhatsAppVerificationGate><VerifiedStudentCaseChat {...props} /></WhatsAppVerificationGate>;
}

export function VerifiedStudentCaseChat({ onboarding, compact = false, onOpenFull, onOwnerChange }: StudentCaseChatProps) {
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [owner, setOwner] = useState<CaseOwner | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [intakeDone, setIntakeDone] = useState(false);
  const [sending, setSending] = useState(false);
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

  useEffect(() => {
    onOwnerChange?.(owner);
  }, [owner, onOwnerChange]);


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

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (loadError) {
    const ref=loadError.match(/FM-[a-z0-9-]+/i)?.[0];
    return (
      <Card className="p-6 text-center text-muted-foreground max-w-4xl mx-auto">
        <p role="alert">{loadError === 'Students only' ? 'This chat is for student accounts.' : 'We couldn’t open your chat. Please try again.'}
          {ref && <span className="block text-xs break-all">Ref {ref}</span>}
        </p>
        <button className="fm-secondary block mx-auto mt-3" onClick={()=>void load().catch(()=>{})}>Retry</button>
      </Card>
    );
  }

  const requested = messages.some(m => m.sender_role === 'student' && !m.local_status &&
    /^(?:please )?call me(?: about my study plans)?[.!?]*$/i.test(m.body.trim()) &&
    Date.parse(m.created_at) > Date.now() - 24 * 60 * 60 * 1000);
  const lastRecIndex = messages.map((m) => m.kind).lastIndexOf('recommendations');

  const body = (
    <>
          {!compact && !onboarding && <ChatHeading owner={owner} call={intakeDone && <button type="button" className="ml-auto shrink-0 grid place-items-center rounded-full border w-12 h-12" disabled={sending || requested}
              aria-label={requested ? 'Call requested' : 'Request a call'} title={requested ? 'Call requested' : 'Request a call'}
              onClick={()=>send(CALL_REQUEST)}><Phone aria-hidden size={20}/></button>}/>}
          <div ref={scroll.box} onScroll={scroll.onScroll}
            className={`flex-1 overflow-y-auto space-y-1 bg-gradient-to-b from-background/50 to-background ${compact ? 'p-3' : 'p-4 sm:p-6'}`}
            role="log"
            aria-label="Chat conversation"
            aria-live="polite"
          >
            {onboarding && <AdvisorOpening />}
            {messages.map((m, index) => {
              if (m.kind === 'system') {
                return (
                  <div key={m.id} className="flex justify-center my-4">
                    <div className="max-w-[90%] rounded-full bg-primary/10 text-primary px-4 py-2 text-xs sm:text-sm text-center">
                      {m.body}
                    </div>
                  </div>
                );
              }
              if (m.kind === 'recommendations') {
                const unis = (m.data?.universities || []) as UniversityRecommendation[];
                if (compact) {
                  return (
                    <div key={m.id}>
                      <Bubble m={m} />
                      {unis.length > 0 && (
                        <div className="-mt-2 mb-4 ml-[52px] rounded-xl border border-border/60 bg-card p-3 text-sm">
                          <ul className="space-y-1">
                            {unis.map((u) => (
                              <li key={u.id} className="flex items-start gap-2">
                                <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-primary" />
                                <span><span className="font-medium">{u.name}</span> <span className="text-muted-foreground">· {u.location}</span></span>
                              </li>
                            ))}
                          </ul>
                          {onOpenFull && (
                            <button type="button" onClick={onOpenFull} className="mt-2 text-xs font-medium text-primary hover:underline">
                              See full details →
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }
                return (
                  <div key={m.id}>
                    <Bubble m={m} />
                    {unis.length > 0 && (
                      <div className="animate-scale-in mb-4">
                        <UniversityResults universities={unis} />
                      </div>
                    )}
                    {index === lastRecIndex && (
                      <div className="animate-slide-in-left mb-4">
                        <ExpertHelpSection />
                      </div>
                    )}
                  </div>
                );
              }
              return <Bubble key={m.id} m={m} onRetry={m.local_status === 'failed' ? () => send(m.body, m.client_message_id, m.expectedField, m.summaryVersion) : undefined} />;
            })}
            {sending && <EnhancedTypingIndicator />}

          </div>
            {scroll.unseen && <button type="button" className="self-center rounded-full bg-blue-700 px-4 py-2 text-white" onClick={scroll.jump}>New messages ↓</button>}

          {onboarding && !intakeDone && field.current && <Intake summary={[...messages].reverse().find(m=>m.sender_role==='ai' && m.body.includes('Please check your details:'))?.body} field={field.current} busy={sending} send={send}/>}
          {!intakeDone && ["country","field","target_degree"].includes(field.current || "") && <small className="px-4">Type Not sure or Other: followed by your own answer.</small>}
          {intakeDone && (onboarding || compact || requested) && (
            <div className="flex flex-wrap gap-3 px-4 py-2 text-sm">
              {onboarding && <a className="rounded-full bg-primary px-4 py-2 text-primary-foreground" href="/student">Open dashboard</a>}
              {(onboarding || compact) && <button type="button" className="rounded-full border px-4 py-2" disabled={sending || requested}
                onClick={() => send(CALL_REQUEST)}><Phone aria-hidden className="inline mr-2" size={18}/>{requested ? 'Call requested' : 'Request a call'}</button>}
              {requested && <CallReceipt/>}
            </div>
          )}
          {/* Discard a draft if polling replaces the question or summary in another tab. */}
          <div className="fm-chat-composer">
            <ChatInput key={summary.current ?? field.current ?? 'advisor'} onSendMessage={send} isLoading={sending} otpMode={false} phoneNumber="" />
          </div>
    </>
  );

  if (compact) {
    return <div className="flex h-full min-h-0 flex-col">{body}</div>;
  }

  return (
    <div className={`max-w-4xl mx-auto p-2 sm:p-4 ${onboarding ? 'h-[600px] sm:h-[700px]' : 'h-full min-h-0'} flex flex-col animate-scale-in`} role="main">
      <Card className="flex-1 flex flex-col shadow-hover backdrop-blur-sm border-border/50 min-h-0">
        <CardContent className="flex-1 flex flex-col p-0 min-h-0">{body}</CardContent>
      </Card>
    </div>
  );
}

export function ChatHeading({owner,call}:{owner:CaseOwner|null;call?:React.ReactNode}){
  const staff=owner && owner.role!=='ai' ? owner : null;
  return <header className="flex items-center gap-2 border-b px-4 py-3"><div className="min-w-0 break-words">
    <h1 className="text-lg">{staff?.name || 'Fly Masters assistant'}</h1>
    <p className="text-sm text-slate-600">{staff ? 'Your '+ROLE_LABEL[staff.role].toLowerCase() : 'Your counselor reads this chat'}</p></div>{call}
  </header>;
}

export function CallReceipt(){
  return <p role="status">Your call request is in this chat. You can keep asking questions here.</p>;
}
