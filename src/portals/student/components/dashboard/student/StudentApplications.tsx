import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { LoadFailure } from '@shared/ScreenState';
import { useAuth } from '@student/hooks/useAuth';
import { supabase } from '@student/integrations/supabase/client';
import { useToast } from '@student/hooks/use-toast';
import { answerOffer } from '@student/lib/shortlistDecisions';
import { useCounselor, useSummary } from '../../../redesign/summary';
import { Chip, Empty, Loading, Pair, Screen, Sheet, Steps, shortDate, type StepItem, type Tone } from '../../../redesign/ui';
import {
  buildTimeline,
  journeyStepIndex,
  nextAction,
  statusInfo,
  type JourneyEvent,
} from '@shared/applicationJourney';

/**
 * My Applications - the student's read-only view of applications their
 * counselor has started. A saved or recommended university never shows up
 * here until the counselor starts it. Every stage and timeline entry comes
 * from the stored application and its stored events (the same records the
 * counselor and admin see), so a refresh shows exactly the same thing.
 */

type Application = {
  id: string;
  status: string;
  priority_level?: string | null;
  application_deadline?: string | null;
  reply_by?: string | null;
  intake_term?: string | null;
  notes?: string | null;
  counselor_comments?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  university_id?: string | null;
  university_name?: string | null;
  course_name?: string | null;
  country?: string | null;
  city?: string | null;
  shortlist_id?: string | null;
  started_by?: string | null;
  submitted_at?: string | null;
  status_changed_at?: string | null;
  student_offer_answer?: string | null;
  student_offer_answered_at?: string | null;
};

const notSuccessful = ['rejected', 'withdrawn'];
const place = (app: Application) => [app.city, app.country].filter(Boolean).join(', ');
/** Older records hold the course, its field and its subject in one line. The first part is the course. */
const courseName = (app: Application) => app.course_name?.split(' · ')[0].trim() || 'Course not set';
const starts = (app: Application) => app.intake_term ? (/^starts/i.test(app.intake_term) ? app.intake_term : 'Starts ' + app.intake_term) : '';

/** The four steps of one application, with the day each one happened. */
export function applicationSteps(app: Application, events: JourneyEvent[]): StepItem[] {
  const at = (...statuses: string[]) => shortDate(events.filter((e) => String(e.application_id) === app.id && statuses.includes(String(e.status)))
    .map((e) => e.updated_at || '').sort().pop());
  const index = journeyStepIndex(app.status);
  const state = (step: number) => index > step ? 'done' as const : index === step ? 'now' as const : 'next' as const;
  const sent = shortDate(app.submitted_at) || at('submitted_to_university');
  const decision = app.status === 'waitlisted' ? 'On the waiting list' : index >= 3 ? 'Decision received' : 'Waiting for a decision';
  const last = app.status === 'rejected' ? 'Not successful' : app.status === 'offer_accepted' ? 'Offer accepted' : app.status === 'enrolled' ? 'Enrolled' : app.status === 'offer_received' ? 'Offer received' : 'Offer';
  return [
    { title: index > 0 ? 'Counselor checked it' : app.status === 'returned' ? 'Something is needed from you' : 'Counselor is preparing it', state: state(0), when: index > 0 ? at('counselor_approved') : undefined },
    { title: index > 1 ? 'Sent to the university' : 'Send to the university', state: index === 1 ? 'now' : index > 1 ? 'done' : 'next', when: index > 1 ? sent : undefined },
    { title: decision, state: app.status === 'waitlisted' || index === 2 ? 'now' : index > 2 ? 'done' : 'next' },
    { title: last, state: app.status === 'rejected' ? 'stop' : ['offer_accepted', 'enrolled'].includes(app.status) ? 'done' : app.status === 'offer_received' ? 'now' : 'next',
      when: ['rejected', 'offer_received', 'offer_accepted', 'enrolled'].includes(app.status) ? at(app.status) : undefined },
  ];
}
function toneOf(status: string): Tone {
  return ['offer_received', 'offer_accepted', 'enrolled'].includes(status) ? 'success' : status === 'returned' ? 'warning' : notSuccessful.includes(status) ? 'neutral' : 'info';
}
/** Short, whole-line words for the label. The longer sentence is shown below it. */
const shortStatus: Record<string, string> = { in_progress: 'Being prepared', draft: 'Being prepared', pending_counselor: 'Being checked', submitted: 'Being checked', returned: 'Needs something',
  counselor_approved: 'Ready to send', submitted_to_university: 'Waiting for a decision', waitlisted: 'Waiting list' };
const statusText = (status: string) => shortStatus[status] || statusInfo(status).label;

export function StudentApplications() {
  const { user } = useAuth();
  const { who, Who } = useCounselor();
  const { reload } = useSummary();
  const { toast } = useToast();
  const location = useLocation();
  const [asking, setAsking] = useState<{ app: Application; answer: 'accept' | 'decline' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [applications, setApplications] = useState<Application[]>([]);
  const [events, setEvents] = useState<JourneyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!user) return;
    try {
      const [appsRes, eventsRes] = await Promise.all([
        supabase.from('applications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('application_status_updates').select('*').eq('student_id', user.id),
      ]);
      if (appsRes.error) throw appsRes.error;
      setApplications((appsRes.data || []) as Application[]);
      setEvents(((eventsRes.error ? [] : eventsRes.data) || []) as JourneyEvent[]);
      setLoadError('');
    } catch (error: any) {
      if (!silent) setLoadError(error?.message || 'Could not load your applications.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void load();
    // The counselor moves applications forward while you are here.
    const poll = window.setInterval(() => { if (!document.hidden) void load(true); }, 30000);
    return () => window.clearInterval(poll);
  }, [user, load]);

  const focusId = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  const timelines = useMemo(() => {
    const map = new Map<string, ReturnType<typeof buildTimeline>>();
    for (const app of applications) map.set(app.id, buildTimeline(app, events, { forStudent: true }).reverse());
    return map;
  }, [applications, events]);

  if (loading) return <Loading label="Loading your applications"/>;

  const waiting = (app: Application) => !['offer_accepted', 'enrolled', ...notSuccessful].includes(app.status);
  // An offer to answer first, then work in progress, then accepted offers. Closed ones come last.
  const group = (app: Application) => app.status === 'offer_received' ? 0 : waiting(app) ? 1 : notSuccessful.includes(app.status) ? 3 : 2;
  const sorted = [...applications].sort((x, y) => group(x) - group(y));
  const chosen = sorted.find((app) => app.id === focusId);
  const latestFor = (app: Application) => events.filter((e) => String(e.application_id) === app.id && e.is_visible_to_student !== false)
    .sort((x, y) => String(y.updated_at || '').localeCompare(String(x.updated_at || '')))[0];
  const neededFor = (app: Application) => { const latest = latestFor(app); return latest?.status === app.status ? latest?.documents_required || [] : []; };
  const link = (app: Application) => '/student/applications#' + encodeURIComponent(app.id);
  const talk = (app: Application, label: string, soft = false) => <Link className={'st-btn' + (soft ? ' st-soft' : '')} to="/student/messages"
    state={{ draft: 'I have a question about my application to ' + (app.university_name || 'the university') + '.' }}>{label}</Link>;
  const needed = (app: Application) => neededFor(app).length > 0 && <div className="st-between" style={{ flexWrap: 'wrap' }}>
    <span className="fm-help">Still needed: {neededFor(app).join(', ')}</span><Link className="st-link" to="/student/documents">Upload</Link></div>;

  async function answer(app: Application, value: 'accept' | 'decline' | null) {
    if (saving) return;
    setSaving(true);
    try {
      await answerOffer(app.id, value);
      toast({ title: value ? Who + ' has your answer' : 'Your answer was taken back' });
      setAsking(null);
    } catch (error) {
      toast({ title: 'Not saved', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      await load(true);
      reload();
      setSaving(false);
    }
  }
  /** Yes or no, or the answer already given. */
  const offerAnswer = (app: Application) => app.student_offer_answer ? <>
    <p className="st-note" data-tone={app.student_offer_answer === 'accept' ? 'success' : undefined}>You said {app.student_offer_answer === 'accept' ? 'yes' : 'no'} on {shortDate(app.student_offer_answered_at)}. {Who} replies to the university for you.</p>
    {talk(app, 'Talk to ' + who, true)}
    <button type="button" className="st-link" disabled={saving} onClick={() => void answer(app, null)}>Change my answer</button>
  </> : <>
    <button type="button" className="st-btn" disabled={saving} onClick={() => setAsking({ app, answer: 'accept' })}>Accept offer</button>
    <button type="button" className="st-btn st-line" disabled={saving} onClick={() => setAsking({ app, answer: 'decline' })}>Decline offer</button>
    {talk(app, 'Talk to ' + who, true)}
  </>;

  const detail = (app: Application) => {
    const next = nextAction(app, latestFor(app));
    const timeline = timelines.get(app.id) || [];
    const offer = app.status === 'offer_received';
    return <div className="st-stack" key={app.id}>
      <Chip tone={toneOf(app.status)}>{statusText(app.status)}</Chip>
      <div className="st-tight">
        <h2 className="fm-title">{offer ? (app.university_name || 'The university') + ' has offered you a place' : courseName(app)}</h2>
        <p>{offer ? courseName(app) : app.university_name || 'University'}</p>
        {place(app) && <p className="fm-help">{place(app)}</p>}
      </div>
      {offer && <div className="st-list">
        {app.intake_term && <Pair label="Starts" value={app.intake_term}/>}
        <Pair label="Reply by" value={shortDate(app.reply_by) || 'Ask ' + who}/>
      </div>}
      {!offer && app.status !== 'withdrawn' && <Steps items={applicationSteps(app, events)} label="Application progress"/>}
      {!offer && (app.intake_term || app.application_deadline) && <p className="fm-help">{[starts(app), shortDate(app.application_deadline) && 'Apply by ' + shortDate(app.application_deadline)].filter(Boolean).join('. ')}</p>}
      <p>{offer ? Who + ' has your offer letter. Ask to read it, with its conditions, before you answer.' : next?.text || statusInfo(app.status).summary}</p>
      {['offer_accepted', 'enrolled'].includes(app.status) && <p className="fm-help">Visa tracking is coming soon.</p>}
      {needed(app)}
      {offer ? offerAnswer(app) : talk(app, 'Talk to ' + who, true)}
      {timeline.length > 0 && <details className="st-more"><summary className="st-link">All updates</summary>
        <ol className="st-list" data-testid="application-timeline">{timeline.map((item) => <li key={item.id} className="st-item"><span className="st-grow st-tight"><span className="st-strong">{item.title}</span>
          {item.detail && <span className="fm-help">{item.detail}</span>}<span className="fm-help">{[shortDate(item.at), item.actorName].filter(Boolean).join(', ')}</span></span></li>)}</ol></details>}
    </div>;
  };

  if (loadError) return <Screen title="Applications" back={{ to: '/student', label: 'Home' }}><LoadFailure message={loadError} retry={() => void load()}/></Screen>;
  if (!applications.length) return <Screen title="Applications" sub={Who + ' applies for you. You see every step here.'} back={{ to: '/student', label: 'Home' }}>
    <Empty title="No applications yet" action={<Link className="st-btn" to="/student/shortlists">Open my list</Link>}>Choose your courses first. When {who} starts an application, it appears here.</Empty></Screen>;

  return <>
    {/* Phone: one application at a time once opened. Laptop: the list stays beside it. */}
    <div className={chosen ? 'st-only-wide' : undefined}><Screen title="Applications" sub={Who + ' applies for you. You see every step here.'} back={{ to: '/student', label: 'Home' }}>
      <div className="st-cols st-cols-pane">
        <div className="st-list st-only-wide">{sorted.map((app) => <Link key={app.id} className="st-item st-pick" to={link(app)} aria-current={(chosen || sorted[0]).id === app.id || undefined}>
          <span className="st-grow st-stack" style={{ gap: 6 }}><span className="st-tight"><span className="st-strong">{courseName(app)}</span><span className="fm-help">{app.university_name}</span></span><Chip tone={toneOf(app.status)}>{statusText(app.status)}</Chip></span></Link>)}</div>
        <div className="st-card st-only-wide">{detail(chosen || sorted[0])}</div>
        <div className="st-stack st-only-phone">{sorted.map((app) => <article key={app.id} id={'application-' + app.id} className="st-card st-stack">
          <div className="st-tight"><h2>{courseName(app)}</h2><p>{app.university_name || 'University'}</p><p className="fm-help">{[place(app), starts(app)].filter(Boolean).join('. ')}</p></div>
          {waiting(app) && app.status !== 'offer_received' ? <Steps items={applicationSteps(app, events)} label="Application progress"/> : <Chip tone={toneOf(app.status)}>{statusText(app.status)}</Chip>}
          {needed(app)}
          <Link className={'st-btn' + (app.status === 'offer_received' && !app.student_offer_answer ? '' : ' st-soft')} to={link(app)}>{app.status === 'offer_received' ? (app.student_offer_answer ? 'See my answer' : 'See my offer') : 'See details'}</Link>
        </article>)}</div>
      </div>
    </Screen></div>
    {chosen && <div className="st-only-phone"><section className="st-screen"><Link className="st-link st-back" to="/student/applications"><ChevronLeft size={18} aria-hidden/>Applications</Link>{detail(chosen)}</section></div>}
    <Sheet open={!!asking} onClose={() => setAsking(null)} title={asking?.answer === 'decline' ? 'Decline this offer?' : 'Accept this offer?'} sub={asking ? [courseName(asking.app), asking.app.university_name].filter(Boolean).join(', ') : undefined}>
      <p>{Who} gets your answer now and replies to the university. You can change it until then.</p>
      <button type="button" className="st-btn" disabled={saving} onClick={() => asking && void answer(asking.app, asking.answer)}>{asking?.answer === 'decline' ? 'Yes, decline' : 'Yes, accept'}</button>
      <button type="button" className="st-btn st-line" disabled={saving} onClick={() => setAsking(null)}>Not now</button>
    </Sheet>
  </>;
}
