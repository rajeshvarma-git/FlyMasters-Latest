import {getMyCase} from '../../../lib/caseChatApi';
import {loadStudentInbox} from '../../../lib/studentInbox';
import {Journey,ActionCard,nextStep,type Step} from '../../../redesign/Journey';
import { universityLink } from "@student/lib/universityBrowser";
import { LoadFailure } from "@shared/ScreenState";
import { statusInfo } from '@shared/applicationJourney';
import { fetchAssignedChecklists, requiredDocumentProgress } from '@student/lib/crmApi';
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Heart,
  List,
  MapPin,
  Pencil,
  Plane,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '@student/hooks/useAuth';
import { supabase } from '@student/integrations/supabase/client';
import { useToast } from '@student/hooks/use-toast';
import { screenRead } from "@shared/lib/screenReads";
import { getMyRecommendations, type MyRecommendations, type RecommendedUniversity } from '@student/lib/caseChatApi';
import { studentFirstName } from './studentIdentity';

type Counts = { statuses:string[]; step: Step; saved: number; documents: number | string; applications: number };

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function UniversityCard({ uni, onToggle, saving }: { saving:boolean; uni: RecommendedUniversity; onToggle: () => void }) {
  return (
    <div className="flex flex-col rounded-xl border border-border/60 bg-card p-4 shadow-sm">
      {uni.imageUrl && <img src={uni.imageUrl} alt={`${uni.name} image`} loading="lazy" className="mb-3 h-32 w-full rounded-lg bg-muted object-contain" onError={(event) => { event.currentTarget.hidden = true; }} />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{uni.name}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3 shrink-0" /> {uni.location}
          </p>
        </div>
        <button
          type="button"
          disabled={saving} onClick={onToggle}
          aria-label={uni.saved ? `Remove ${uni.name} from saved` : `Save ${uni.name}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
            uni.saved ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-border hover:bg-muted'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${uni.saved ? 'fill-rose-500 text-rose-500' : ''}`} />
          {uni.saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
        <p className="flex items-center gap-1.5">
          <GraduationCap className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="text-foreground">{uni.programs[0]}</span> · {uni.duration}
        </p>
        {/\d/.test(uni.tuitionFee || '') && <p className="text-foreground">Tuition: {uni.tuitionFee}</p>}
        <p className="flex items-center gap-1.5">
          <Plane className="h-3.5 w-3.5 shrink-0 text-primary" /> {uni.postStudyVisa}
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0 text-primary" /> {uni.deadline} · {uni.languageReq}
        </p>
      </div>
      <div className="mt-auto flex items-center justify-between pt-3 text-xs">
        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{uni.ranking}</span>
        {uni.website && (
          <a onClick={universityLink} href={uni.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 font-medium text-primary hover:underline">
            Website <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    </div>
  );
}

export function StudentDashboard() {
  const {search}=useLocation();
  const [contact,setContact]=useState('');
  const [updates,setUpdates]=useState<string[]>([]);
  const { user, userProfile, profileLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rec, setRec] = useState<MyRecommendations | null>(null);
  const [recError, setRecError] = useState('');
  const [applicationLabels, setApplicationLabels] = useState<string[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [leadName,setLeadName]=useState<{id:string;first_name:string}|null>(null);
  const name = studentFirstName(user, userProfile) || studentFirstName(user,leadName?.id===user?.id?leadName:null);

  const loadCounts = useCallback(async (active: () => boolean) => {
    if (!user) return;
    const [choices, favRes, docRes, appRes, assigned, lead] = await Promise.all([
      supabase.from('university_shortlists').select('student_consent,student_decision,status,application_id'),
      supabase.from('user_favorites').select('id', { count: 'exact' }).eq('user_id', user.id),
      supabase.from('documents').select('id', { count: 'exact' }).eq('user_id', user.id),
      supabase.from('applications').select('id, university_name, status', { count: 'exact' }).eq('user_id', user.id),
      fetchAssignedChecklists().catch(() => null),
      supabase.from('student_leads').select('assigned_counselor_id,first_name').eq('user_id',user.id).maybeSingle(),
    ]);
    if (!active()) return;
    if (choices.error || appRes.error) {
      setOverviewFailed(true);
      return;
    }
    setLeadName({id:user.id,first_name:lead.data?.first_name || ""});
    const consent = (choices.data || []).some(row => !row.student_consent && !row.application_id &&
      row.student_decision !== 'declined' && !['consented','applied','declined'].includes(row.status || ''));
    setApplicationLabels((appRes.data || []).map(app => [app.university_name, statusInfo(app.status).label].filter(Boolean).join(' — ')));
    setCounts({
      statuses:(appRes.data||[]).map(app=>app.status),
      step: nextStep(assigned, (appRes.data || []).map(app => app.status), consent, !lead.error && !lead.data?.assigned_counselor_id),
      saved: favRes.count || 0,
      documents: assigned?.activated ? requiredDocumentProgress(assigned.checklists) + "%" : docRes.count || 0,
      applications: appRes.count || 0,
    });
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    let active=true;
    getMyCase().then(({owner})=>{if(active)setContact(owner?.role==='counselor'?owner.name:'')}).catch(()=>{});
    loadStudentInbox(user.id).then(rows=>{
      if(active)setUpdates(rows.filter(row=>Date.parse(row.created_at)>=Date.now()-7*86400000).slice(0,3).map(row=>row.title));
    }).catch(()=>{});
    screenRead("recommendations" , user.id, getMyRecommendations)
      .then(setRec)
      .catch((e) => setRecError(e instanceof Error ? e.message : 'Could not load your recommendations'));
    setCounts(null);
    setOverviewFailed(false);
    loadCounts(() => active).catch(() => { if (active) setOverviewFailed(true); });
    return ()=>{active=false};
  }, [user?.id, loadCounts]);

  const [saving,setSaving]=useState(false);
  const toggleSave = async (uni: RecommendedUniversity) => {
    if (!user) return;
    const next = !uni.saved;
    const flip = (value: boolean) =>
      setRec((r) => r && { ...r, universities: r.universities.map((u) => (u.id === uni.id ? { ...u, saved: value } : u)) });
    if(saving) return;
    setSaving(true);
    flip(next);
    try {
      const { error } = next
        ? await supabase.from('user_favorites').insert({ user_id: user.id, university_id: uni.id })
        : await supabase.from('user_favorites').delete().eq('user_id', user.id).eq('university_id', uni.id);
      if (error) throw error;
      setCounts((c) => c && { ...c, saved: Math.max(0, c.saved + (next ? 1 : -1)) });
      toast({ title: next ? `Saved ${uni.name}` : `Removed ${uni.name}` });
    } catch {
      flip(!next);
      toast({ title: 'Could not update your saved universities', variant: 'destructive' });
    } finally { setSaving(false); }
  };

  if (overviewFailed) return <LoadFailure message="Your study progress could not be loaded."/>;
  if (profileLoading || !counts) return (
    <div role="status" aria-label="Loading study progress" className="space-y-5 motion-safe:animate-pulse">
      {[72,112,196].map(height => <div key={height} className="rounded-2xl bg-[var(--line)]" style={{height}}/>)}
    </div>
  );
  const step = counts.step;
  const known = rec?.known;
  const plan = known
    ? [
        known.country && { label: 'Destination', value: known.country },
        known.qualification && { label: 'Completed', value: known.qualification },
        known.field && { label: 'Field', value: known.field },
      ].filter(Boolean) as { label: string; value: string }[]
    : [];
  const unis = rec?.universities || [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 min-w-0">
      {/* 1. Greeting + plan */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl md:text-3xl font-bold">
            {greeting()}{name ? ', '+name : ''}
          </h1>
          {plan.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {plan.map((p) => (
                <span key={p.label} className="rounded-full bg-muted px-2.5 py-1 text-xs">
                  <span className="text-muted-foreground">{p.label}:</span> <span className="font-medium">{p.value}</span>
                </span>
              ))}
              <Link to="/student/profile" className="inline-flex items-center gap-1 px-1.5 text-xs font-medium text-primary hover:underline">
                <Pencil className="h-3 w-3" /> Edit
              </Link>
            </div>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">Tell us where you want to study and we'll match universities for you.</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => navigate('/student/messages')}
          className="fm-secondary inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold"
        >
          <Sparkles className="h-4 w-4" /> Ask your AI advisor
        </button>
      </div>

      {counts && <Journey statuses={counts.statuses} expanded={search==="?journey=open"}/>}
      {step && <Link className="block" to={step.to}><ActionCard step={step}/></Link>}
      {user?.email && <Link className="block rounded-xl bg-blue-50 p-4 text-blue-900" to="/student/profile?section=email">Check your email for offer letters <ArrowRight aria-hidden className="inline" size={16}/></Link>}
      {contact && <Link className="block fm-panel" to="/student/messages"><p className="fm-help">Your counselor</p><strong className="flex items-center justify-between gap-2">{contact}<span className="inline-flex items-center gap-1 text-[var(--link-dark)]">Chat<ArrowRight aria-hidden size={16}/></span></strong></Link>}
      {!!updates.length && <Link className="block fm-panel" to="/student/notifications"><h2 className="fm-section">This week</h2>
        {updates.map((title,index)=><p className="mt-2" key={index}>{title}</p>)}</Link>}
      {unis.some(uni=>/\d/.test(uni.tuitionFee || "")) && (
        <section className="rounded-xl border border-border/60 bg-card p-4 sm:p-5">
          <h2 className="font-semibold">Study costs</h2>
          {unis.filter(uni=>/\d/.test(uni.tuitionFee || "")).map(uni=>(
            <p key={uni.id} className="mt-2 text-sm">{uni.name} · Tuition {uni.tuitionFee}</p>
          ))}
          <Link to="/student/messages" className="mt-3 inline-flex text-sm font-medium text-primary hover:underline">Ask your advisor for a cost breakdown</Link>
        </section>
      )}
      {/* 2. Recommended universities (same as the chat) */}
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2 sm:flex-nowrap">
          <div className="w-full min-w-0 sm:w-auto">
            <h2 className="text-lg font-semibold">Recommended for you</h2>
            <p className="text-xs text-muted-foreground">Course matches use your destination, intended degree and subject. Country-only suggestions need course review. Confirm eligibility, fees and intake with your counselor.</p>
          </div>
          <Link to="/student/universities" className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-[var(--link-dark)] hover:underline">
            All universities<ArrowRight aria-hidden size={16}/>
          </Link>
        </div>
        {!rec && !recError && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-muted" />)}
          </div>
        )}
        {recError && <LoadFailure message={recError}/>}
        {rec && unis.length === 0 && (
          <div className="rounded-xl border border-dashed p-6 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-2 text-sm font-medium">
              {rec.missing.length
                ? 'Your matches will appear here once the AI advisor knows a little more about you.'
                : `We don't have universities in ${known?.country || 'your destination'} listed yet.`}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {rec.missing.length ? 'It only takes a minute in the chat.' : 'Your counselor will build a shortlist for you.'}
            </p>
            <button
              type="button"
              onClick={() => navigate('/student/messages')}
              className="mt-3 rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              {rec.missing.length ? 'Open the chat' : 'Message your advisor'}
            </button>
          </div>
        )}
        {unis.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {unis.map((u) => (
              <UniversityCard saving={saving} key={u.id} uni={u} onToggle={() => toggleSave(u)} />
            ))}
          </div>
        )}
      </section>



      {/* 4. Counters */}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: Heart, label: 'Saved universities', value: counts?.saved, to: '/student/universities' },
          { icon: FileText, label: 'Documents', value: counts?.documents, to: '/student/documents' },
          { icon: List, label: 'Applications', value: counts?.applications, to: '/student/applications' },
        ].map((s) => (
          <Link key={s.label} to={s.to} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/60 bg-card p-4 shadow-sm hover:bg-muted/40">
            <s.icon className="h-4 w-4 shrink-0 text-primary" />
            <p className="text-2xl font-bold leading-none">{s.value ?? '—'}</p>
            <p className="text-sm text-muted-foreground">{s.label}</p>
            {s.label === 'Applications' && applicationLabels.map((label, i) => <p key={i} className="w-full min-w-0 break-words text-xs">{label}</p>)}
          </Link>
        ))}
      </div>
    </div>
  );
}
