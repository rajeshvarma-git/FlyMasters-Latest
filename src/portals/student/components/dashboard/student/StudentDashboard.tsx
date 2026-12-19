import { universityLink } from "@student/lib/universityBrowser";
import { LoadFailure } from "@shared/ScreenState";
import { statusInfo } from '@shared/applicationJourney';
import { fetchAssignedChecklists, requiredDocumentProgress } from '@student/lib/crmApi';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { studentDisplayName } from './studentIdentity';

type Counts = { step: Step; saved: number; documents: number | string; applications: number };

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

type Step = { title: string; detail: string; action: string; to: string };

function nextStep(assigned: Awaited<ReturnType<typeof fetchAssignedChecklists>> | null, statuses: string[], consent: boolean): Step {
  const track = { action: 'View applications', to: '/student/applications' };
  if (statuses.some(s => ['offer_accepted','enrolled'].includes(s)))
    return { ...track, title: 'Offer accepted', detail: 'You have completed the application journey.' };
  const available = assigned?.checklists.flatMap(list => list.items).filter(item => item.upload_allowed && !item.already_available);
  const rejected = available?.find(item => item.status === 'resubmit');
  const upload = { action: 'Open documents', to: '/student/documents' };
  if (rejected) return { ...upload, title: 'Re-upload ' + rejected.document_type, detail: rejected.rejection_reason || 'Please provide a corrected file.' };
  if (consent) return { title:'Review your shortlist', detail:'Your counselor needs your consent before applying.', action:'Review choices', to:'/student/shortlists' };
  const missing = available?.filter(item => item.status === 'pending' && !item.document_id && item.is_required);
  if (missing?.length) return { ...upload, title:'Upload your documents', detail:[...new Set(missing.map(item => item.document_type))].join(', ') };
  if (statuses.some(s => !['withdrawn','rejected','draft'].includes(s)))
    return { ...track, title:'Track your applications', detail:'See the latest status from your counselor.' };
  return { title:'Build your shortlist', detail:'Save universities while you wait for your counselor.', action:'View shortlist', to:'/student/shortlists' };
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
        <p className="text-foreground">Tuition: {uni.tuitionFee}</p>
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
  const { user, userProfile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [rec, setRec] = useState<MyRecommendations | null>(null);
  const [recError, setRecError] = useState('');
  const [applicationLabels, setApplicationLabels] = useState<string[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const name = studentDisplayName(user, userProfile).split(/\s+/)[0];

  const loadCounts = useCallback(async () => {
    if (!user) return;
    const [choices, favRes, docRes, appRes, assigned] = await Promise.all([
      supabase.from('university_shortlists').select('student_consent,student_decision,status,application_id'),
      supabase.from('user_favorites').select('id', { count: 'exact' }).eq('user_id', user.id),
      supabase.from('documents').select('id', { count: 'exact' }).eq('user_id', user.id),
      supabase.from('applications').select('id, university_name, status', { count: 'exact' }).eq('user_id', user.id),
      fetchAssignedChecklists().catch(() => null),
    ]);
    const consent = (choices.data || []).some(row => !row.student_consent && !row.application_id &&
      row.student_decision !== 'declined' && !['consented','applied','declined'].includes(row.status || ''));
    setApplicationLabels((appRes.data || []).map(app => [app.university_name, statusInfo(app.status).label].filter(Boolean).join(' — ')));
    setCounts({
      step: nextStep(assigned, (appRes.data || []).map(app => app.status), consent),
      saved: favRes.count || 0,
      documents: assigned?.activated ? requiredDocumentProgress(assigned.checklists) + "%" : docRes.count || 0,
      applications: appRes.count || 0,
    });
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    screenRead("recommendations", user.id, getMyRecommendations)
      .then(setRec)
      .catch((e) => setRecError(e instanceof Error ? e.message : 'Could not load your recommendations'));
    loadCounts().catch(() => {});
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

  const step = counts?.step;
  const known = rec?.known;
  const plan = known
    ? [
        known.country && { label: 'Destination', value: known.country },
        known.qualification && { label: 'Level', value: known.qualification },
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
            {greeting()}, {name} 👋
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
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-95"
        >
          <Sparkles className="h-4 w-4" /> Ask your AI advisor
        </button>
      </div>

      {/* 2. Recommended universities (same as the chat) */}
      <section>
        <div className="mb-3 flex items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Recommended for you</h2>
            <p className="text-xs text-muted-foreground">Course matches use your destination, intended degree and subject. Country-only suggestions need course review. Confirm eligibility, fees and intake with your counselor.</p>
          </div>
          <Link to="/student/universities" className="shrink-0 text-sm font-medium text-primary hover:underline">
            All universities →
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

      <section className="rounded-xl border border-border/60 bg-card p-4 sm:p-5">
        <h2 className="font-semibold">Study costs</h2>
        <p className="mt-1 text-sm text-muted-foreground">Confirm these costs for your selected course and city before applying.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {['Course tuition', 'City living and housing', 'Application and visa fees', 'Health insurance', 'Travel', 'Scholarships'].map((label) => (
            <div key={label} className="rounded-lg bg-muted/50 p-3 text-sm">
              <p className="font-medium">{label}</p><p className="mt-1 text-xs text-muted-foreground">Awaiting verified details</p>
            </div>
          ))}
        </div>
        <Link to="/student/messages" className="mt-3 inline-flex text-sm font-medium text-primary hover:underline">Ask your advisor for a cost breakdown</Link>
      </section>

      {/* 3. One next step */}
      {step ? (
        <Link
          to={step.to}
          className="flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 p-5 text-white shadow-sm hover:opacity-95"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-white/75">Your next step</p>
            <p className="mt-1 text-lg font-semibold">{step.title}</p>
            <p className="mt-0.5 text-sm text-white/85">{step.detail}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-indigo-700">
            {step.action} <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      ) : (
        <div className="h-[104px] animate-pulse rounded-2xl bg-muted" />
      )}

      {/* 4. Counters */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: Heart, label: 'Saved universities', value: counts?.saved, to: '/student/universities' },
          { icon: FileText, label: 'Documents', value: counts?.documents, to: '/student/documents' },
          { icon: List, label: 'Applications', value: counts?.applications, to: '/student/applications' },
        ].map((s) => (
          <Link key={s.label} to={s.to} className="rounded-xl border border-border/60 bg-card p-4 shadow-sm hover:bg-muted/40">
            <s.icon className="h-4 w-4 text-primary" />
            <p className="mt-2 text-2xl font-bold leading-none">{s.value ?? '—'}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.label}</p>
            {s.label === 'Applications' && applicationLabels.map((label, i) => <p key={i} className="mt-1 break-words text-xs">{label}</p>)}
          </Link>
        ))}
      </div>
    </div>
  );
}
