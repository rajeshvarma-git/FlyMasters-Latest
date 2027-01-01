import {FEE_NOTE} from '../../../../../shared/feeNote.mjs';
import {choiceGroup} from '@student/lib/choiceGroup.mjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { LoadFailure } from '@shared/ScreenState';
import { statusInfo } from '@shared/applicationJourney';
import { useAuth } from '@student/hooks/useAuth';
import { useToast } from '@student/hooks/use-toast';
import { supabase, universityPage } from '@student/integrations/supabase/client';
import { universityLink } from '@student/lib/universityBrowser';
import { keyFacts, locationLine, overview, programTitle } from '@student/lib/universityInfo';
import { collectStudentShortlistKeys, shortlistBelongsToStudent } from '@student/lib/studentShortlists';
import { rankedIds, saveRanking, decideShortlist, fetchShortlistDetails, requestApplicationStart, shortlistMyPick, type ShortlistDetails } from '@student/lib/shortlistDecisions';
import { useCounselor, useSummary } from '../../../redesign/summary';
import { Chip, Empty, Loading, Pair, Screen, Sheet, shortDate } from '../../../redesign/ui';
import { UniversityInfoView } from './UniversityInfoView';

/**
 * My list - the student's own choices in the order they prefer, and what the
 * counselor or the AI advisor suggests. Neither is an application. "Yes, apply"
 * gives the counselor permission; only the counselor can start an application,
 * and once they do the row shows its real stage and links to Applications.
 */

type ShortlistRow = {
  id: string;
  university_id: string | null;
  university_name: string | null;
  course_name: string | null;
  location: string | null;
  status: string | null;
  source?: string | null;
  student_consent: boolean;
  student_decision?: string | null;
  student_decision_at?: string | null;
  counselor_id: string | null;
  source_counselor_id?: string | null;
  counselor_notes: string | null;
  priority_level: string | null;
  estimated_fees: number | null;
  application_deadline: string | null;
  application_id?: string | null;
  application_status?: string | null;
  application_start_requested_at?: string | null;
  student_consent_date?: string | null;
  shortlisted_at: string | null;
  created_at: string | null;
  course_link?: string | null;
};

type SavedUniversity = { source?: string; id: string; name: string; country: string; city: string | null; website_url: string | null; course_name?: string | null };

type ApplicationRow = { id: string; shortlist_id?: string | null; university_id?: string | null; university_name?: string | null; status: string; counselor_comments?: string | null; updated_at?: string | null; created_at?: string | null };

type Item =
  | { kind: 'shortlist'; key: string; row: ShortlistRow }
  | { kind: 'saved'; key: string; uni: SavedUniversity };

function decisionOf(row: ShortlistRow): 'applied' | 'accepted' | 'declined' | 'pending' {
  const status = String(row.status || '').toLowerCase();
  if (status === 'applied' || row.application_id) return 'applied';
  if (status === 'declined' || row.student_decision === 'declined') return 'declined';
  if (row.student_consent || status === 'consented') return 'accepted';
  return 'pending';
}

export function UniversityShortlists() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { who, Who } = useCounselor();
  const { reload } = useSummary();
  const [shortlists, setShortlists] = useState<ShortlistRow[]>([]);
  const [saved, setSaved] = useState<SavedUniversity[]>([]);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [counselorNames, setCounselorNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [failed, setFailed] = useState(false);
  const [openKey, setOpenKey] = useState('');
  const [asking, setAsking] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  /** Every saved university in the student's order, as stored. The server refuses an order made from an older one. */
  const [order, setOrder] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<Record<string, ShortlistDetails>>({});

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: rows, error }, { data: leads }, { data: favs }, catalogPage, { data: apps }] = await Promise.all([
        supabase.from('university_shortlists').select('*').order('created_at', { ascending: false }),
        supabase.from('student_leads').select('id, user_id, email'),
        supabase.from('user_favorites').select('*').eq('user_id', user.id),
        universityPage([], '', 0),
        supabase.from('applications').select('*').eq('user_id', user.id),
      ]);
      const keys = collectStudentShortlistKeys(user, leads || []);
      if (error) throw error;
      const mine = ((rows || []) as ShortlistRow[]).filter((row) => shortlistBelongsToStudent(row, user, keys));
      setShortlists(mine);

      const savedNames: Record<string,string> = catalogPage.saved || {};
      const byId = new Map<string,SavedUniversity>(catalogPage.rows.map((u:SavedUniversity)=>[String(u.id),u]));
      const favoriteIds = rankedIds(favs || []).map(String).filter(id=>savedNames[id] || byId.has(id));
      // Names are returned for all favourites. Fetch missing details only for those names.
      const missing = [...new Set(favoriteIds.filter(id=>!byId.has(id)).map(id=>savedNames[id]))];
      for(let i=0;i<missing.length;i+=4){
        await Promise.all(missing.slice(i,i+4).map(async name=>{
          const page=await universityPage([],name,0).catch(()=>null);
          for(const row of page?.rows || [])byId.set(String(row.id),row);
        }));
      }
      const origins = new Map((favs || []).map((row:any)=>[String(row.university_id),row.source]));
      const courses = new Map((favs || []).map((row: any) => [String(row.university_id), row.course_name || null]));
      setOrder(rankedIds(favs || []).map(String));
      setSaved(favoriteIds.map(id=>({...(byId.get(id) || {id,name:savedNames[id],city:null,country:'',website_url:null}),id,source:origins.get(id) as string,course_name:courses.get(id) as string | null})));
      setFailed(false);
      setApplications((apps || []) as ApplicationRow[]);
      // The real university and programme behind each recommendation (catalogue records, not copies).
      fetchShortlistDetails().then(setCatalog).catch((error) => console.error('Could not load university details:', error));

      const ids = [...new Set(mine.map((row) => row.source_counselor_id || row.counselor_id).filter(Boolean))] as string[];
      if (ids.length) {
        const { data: people } = await supabase.from('profiles').select('user_id, first_name, last_name').in('user_id', ids);
        const names: Record<string, string> = {};
        (people || []).forEach((p: any) => {
          const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
          if (name) names[String(p.user_id)] = name;
        });
        setCounselorNames(names);
      }
    } catch (error) {
      console.error('Error loading shortlists:', error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void load();
    // Your counsellor may start or move an application while you are here.
    const poll = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => window.clearInterval(poll);
  }, [user, load]);

  const items = useMemo<Item[]>(() => {
    const list: Item[] = shortlists.map((row) => ({ kind: 'shortlist', key: `s-${row.id}`, row }));
    // A saved university already on the shortlist is shown once, as the shortlist entry.
    const onList = new Set(shortlists.map((row) => String(row.university_id || '')));
    const onListNames = new Set(shortlists.map((row) => String(row.university_name || '').trim().toLowerCase()));
    saved
      .filter((uni) => !onList.has(uni.id) && !onListNames.has(uni.name.trim().toLowerCase()))
      .forEach((uni) => list.push({ kind: 'saved', key: `f-${uni.id}`, uni }));
    return list;
  }, [shortlists, saved]);

  const universityOf = (item: Item) => item.kind === 'saved' ? item.uni.id : String(item.row.university_id || '');
  const applicationFor = (row: ShortlistRow) => {
    const linked = applications.find((app) =>
      (row.application_id && app.id === row.application_id)
      || String(app.shortlist_id || '') === row.id,
    );
    if (linked) return linked;
    // Legacy rows may predate application_id. Recover only when the stable
    // university id identifies exactly one of this student's applications.
    if (!row.university_id) return null;
    const matches = applications.filter((app) => String(app.university_id || '') === String(row.university_id));
    return matches.length === 1 ? matches[0] : null;
  };

  const isOver = (item: Item) => item.kind === 'shortlist' && ['rejected', 'withdrawn'].includes(applicationFor(item.row)?.status || item.row.application_status || '');
  const groups = useMemo(() => {
    const mine: Item[] = [], suggested: Item[] = [], declined: Item[] = [];
    for (const item of items) {
      const state = item.kind === 'saved' ? 'pending' : decisionOf(item.row);
      const group = choiceGroup(item.kind,item.kind==='saved'?item.uni.source:item.row.source,state);
      if(group==='declined') declined.push(item);
      else if(group==='mine'||group==='saved') mine.push(item);
      else suggested.push(item);
    }
    const place = (item: Item) => { const at = order.indexOf(universityOf(item)); return at < 0 ? order.length : at; };
    // A choice whose application is over no longer needs a rank.
    const mineSorted = mine.sort((x, y) => Number(isOver(x)) - Number(isOver(y)) || place(x) - place(y));
    return { mine: mineSorted, suggested, declined };
  }, [items, order, applications]);

  const run = async (key: string, action: () => Promise<unknown>, done: string) => {
    setBusyKey(key);
    try {
      await action();
      toast({ title: done });
      setOpenKey('');
      await load();
      reload();
    } catch (error: any) {
      toast({ title: 'Not saved', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setBusyKey('');
    }
  };

  /** The student's permission for the counselor to apply. */
  const allow = (item: Item) => item.kind === 'saved'
    ? shortlistMyPick({ university_id: item.uni.id, university_name: item.uni.name, course_name: item.uni.course_name || undefined,
        location: [item.uni.city, item.uni.country].filter(Boolean).join(', ') })
    : decideShortlist(item.row.id, 'accept');
  const keep = (item: Item) => run(item.key, async () => {
    await allow(item);
    // An added suggestion joins the ranked choices. Its permission is already saved if this fails.
    const id = universityOf(item);
    if (id && !order.includes(id)) await supabase.from('user_favorites').insert({ user_id: user!.id, university_id: id, course_name: courseOf(item) || null } as any);
  }, 'Added to my list');
  const refuse = (item: Item) => item.kind === 'saved'
    ? run(item.key, async () => {
        const { error } = await supabase.from('user_favorites').delete().eq('user_id', user!.id).eq('university_id', item.uni.id);
        if (error) throw error;
      }, 'Removed from my list')
    : run(item.key, () => decideShortlist(item.row.id, 'decline'), item.row.source === 'student' ? 'Removed from my list' : 'Suggestion removed');
  const undo = (item: Item, done: string) => item.kind === 'shortlist' ? run(item.key, () => decideShortlist(item.row.id, 'undo'), done) : undefined;
  // Only the counselor starts an application. This asks them to.
  const askToStart = (row: ShortlistRow) => run('s-' + row.id, () => requestApplicationStart(row.id), Who + ' has been asked to start this application');

  const askForAll = async () => {
    const list = groups.mine.filter((item) => chosen.includes(item.key));
    setBusyKey('all');
    let sent = 0;
    try {
      for (const item of list) { await allow(item); sent++; }
      toast({ title: Who + ' can now apply for you', description: sent + (sent === 1 ? ' course sent.' : ' courses sent.') });
      setAsking(false);
    } catch (error: any) {
      toast({ title: sent ? sent + ' of ' + list.length + ' sent' : 'Not sent', description: error?.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setBusyKey('');
      await load();
      reload();
    }
  };

  // Moves one choice past its neighbour on this page. Choices that are not shown keep their place.
  const move = async (item: Item, delta: number) => {
    const ranked = groups.mine.filter((item) => !isOver(item)).map(universityOf).filter((id) => order.includes(id));
    const from = universityOf(item), to = ranked[ranked.indexOf(from) + delta];
    if (!to || busyKey) return;
    const next = [...order];
    next[order.indexOf(from)] = to;
    next[order.indexOf(to)] = from;
    setBusyKey(item.key);
    setOrder(next);
    try { await saveRanking(order, next); }
    catch (error: any) {
      setOrder(order);
      toast({ title: 'Order not saved', description: error?.message || 'Please try again.', variant: 'destructive' });
      await load();
    } finally { setBusyKey(''); }
  };

  if (loading) return <Loading label="Loading my list"/>;
  const back = { to: '/student/universities', label: 'Courses' };
  if (failed && !items.length) return <Screen title="My list" back={back}><LoadFailure message="Your list could not be loaded." retry={() => void load()}/></Screen>;

  function courseOf(item: Item) { return item.kind === 'saved' ? item.uni.course_name || '' : programTitle(item.row, catalog[item.row.id]).split(' · ')[0].trim(); }
  const schoolOf = (item: Item) => item.kind === 'saved' ? item.uni.name : item.row.university_name || 'University';
  const placeOf = (item: Item) => item.kind === 'saved' ? [item.uni.city, item.uni.country].filter(Boolean).join(', ') : locationLine(item.row, catalog[item.row.id]);
  const titleOf = (item: Item) => courseOf(item) || schoolOf(item);
  const underOf = (item: Item) => [courseOf(item) && schoolOf(item), placeOf(item), (item.kind==='saved'?item.uni.source:item.row.source)==='ai'?'Suggested by AI':''].filter(Boolean).join(', ');
  const nameOfCounselor = (item: Item) => item.kind === 'shortlist' ? counselorNames[String(item.row.source_counselor_id || item.row.counselor_id || '')]?.split(/\s+/)[0] || '' : '';
  const stateOf = (item: Item) => {
    const app = item.kind === 'shortlist' ? applicationFor(item.row) : null;
    const status = app?.status || (item.kind === 'shortlist' && item.row.application_status) || '';
    const decision = item.kind === 'saved' ? 'pending' as const : decisionOf(item.row);
    return { app, status, decision, waiting: !app && !status && decision === 'pending' };
  };
  const unasked = groups.mine.filter((item) => stateOf(item).waiting);
  const ranked = groups.mine.filter((item) => order.includes(universityOf(item)) && !isOver(item));
  const opened = items.find((item) => item.key === openKey);
  const names = [...new Set(groups.suggested.map(nameOfCounselor).filter(Boolean))];
  const suggestTitle = groups.suggested.every((item) => (item.kind === 'saved' ? item.uni.source : item.row.source) === 'ai') ? 'The AI advisor suggests' : (names.length === 1 ? names[0] : Who) + ' suggests';

  const line = (item: Item) => {
    const { app, status, decision } = stateOf(item);
    return app || status ? <Chip tone={status === 'rejected' || status === 'withdrawn' ? 'neutral' : 'info'}>{statusInfo(status).label}</Chip>
      : decision === 'accepted' ? <Chip tone="success">{Who} can apply</Chip> : null;
  };

  return <Screen title="My list" sub="Favourite first. Your counselor applies in this order." back={back}
    foot={unasked.length > 0 && <><p className="fm-help">This gives {who} permission to apply for you.</p>
      <button type="button" className="st-btn" disabled={!!busyKey} onClick={() => { setChosen(unasked.map((item) => item.key)); setAsking(true); }}>Ask {who} to apply</button></>}>
    {groups.mine.length > 0 ? <ol className="st-list" aria-label="My choices">{groups.mine.map((item, index) => {
      const at = ranked.indexOf(item);
      return <li key={item.key} className="st-item st-choice-row">
        <span className="st-num" aria-hidden>{index + 1}</span>
        <button type="button" className="st-open" data-testid="view-university" onClick={() => setOpenKey(item.key)}><span className="st-strong">{titleOf(item)}</span><span className="fm-help">{underOf(item)}</span>{line(item)}</button>
        {at >= 0 && ranked.length > 1 && <span className="st-move">{[-1, 1].map((delta) => <button key={delta} type="button" className="st-icon" disabled={!!busyKey || at + delta < 0 || at + delta >= ranked.length}
          aria-label={'Move ' + titleOf(item) + (delta < 0 ? ' up' : ' down')} onClick={() => void move(item, delta)}>{delta < 0 ? <ArrowUp size={18} aria-hidden/> : <ArrowDown size={18} aria-hidden/>}</button>)}</span>}
      </li>;
    })}</ol> : <Empty title="Save your first course" action={<Link className={'st-btn' + (groups.suggested.length ? ' st-soft' : '')} to="/student/universities">See my courses</Link>}>Tap the heart on a course and it appears here.</Empty>}

    {groups.suggested.length > 0 && <section className="st-stack" aria-labelledby="suggested">
      <div className="st-tight"><h2 id="suggested">{suggestTitle}</h2><p className="fm-help">Adding one gives {who} permission to apply for it.</p></div>
      {groups.suggested.map((item) => <article key={item.key} className="st-card st-stack">
        <button type="button" className="st-open" data-testid="view-university" onClick={() => setOpenKey(item.key)}><h3>{titleOf(item)}</h3><span className="fm-help">{underOf(item)}</span>
          {item.kind === 'shortlist' && item.row.application_deadline && <span className="fm-help">Apply by {shortDate(item.row.application_deadline)}</span>}</button>
        <div className="st-two st-actions"><button type="button" className="st-btn st-soft" disabled={!!busyKey} onClick={() => void keep(item)}>Add to my list</button>
          <button type="button" className="st-btn st-line" disabled={!!busyKey} onClick={() => void refuse(item)}>No, thanks</button></div>
      </article>)}
    </section>}

    {groups.declined.length > 0 && <details className="st-more"><summary className="st-link">Removed ({groups.declined.length})</summary>
      <div className="st-list">{groups.declined.map((item) => <div key={item.key} className="st-item"><span className="st-grow st-tight"><span className="st-strong">{titleOf(item)}</span><span className="fm-help">{underOf(item)}</span></span>
        <button type="button" className="st-link" disabled={!!busyKey} onClick={() => void undo(item, 'Back in my list')}>Bring back</button></div>)}</div></details>}

    <Sheet open={asking} onClose={() => setAsking(false)} title={'Ask ' + who + ' to apply'} sub={'Choose the courses ' + who + ' may apply for. You can take this back until an application starts.'}>
      <div className="st-list">{unasked.map((item) => <label key={item.key} className="st-check"><input type="checkbox" checked={chosen.includes(item.key)} onChange={(event) => setChosen((list) => event.target.checked ? [...list, item.key] : list.filter((key) => key !== item.key))}/>
        <span className="st-tight"><span className="st-strong">{titleOf(item)}</span><span className="fm-help">{underOf(item)}</span></span></label>)}</div>
      <button type="button" className="st-btn" disabled={!!busyKey || !chosen.length} onClick={() => void askForAll()}>{busyKey ? 'Sending…' : 'Yes, apply for me'}</button>
    </Sheet>

    <Sheet open={!!opened} onClose={() => setOpenKey('')} title={opened ? titleOf(opened) : ''} sub={opened ? underOf(opened) || undefined : undefined}>{opened && (() => {
      const row = opened.kind === 'shortlist' ? opened.row : null;
      const more = row ? catalog[row.id] : null;
      const { app, status, decision, waiting } = stateOf(opened);
      const facts = row ? keyFacts(row, more) : [];
      const site = opened.kind === 'saved' ? opened.uni.website_url : more?.university?.website_url;
      const busy = !!busyKey;
      return <div className="st-stack" data-testid="university-panel">
        {line(opened) && <div>{line(opened)}</div>}
        {row?.counselor_notes && <p className="st-note">{row.counselor_notes}</p>}
        {facts.length > 0 && <div className="st-list">{facts.map((fact) => <Pair key={fact.label} label={fact.label} value={fact.label === 'Application deadline' ? shortDate(fact.value) || fact.value : fact.value}/>)}</div>}
        {facts.some((fact) => /fee|cost/i.test(fact.label)) && <p className="fm-help">{FEE_NOTE}</p>}
        {overview(more) && <p className="fm-help">{overview(more)}</p>}
        <details className="st-more"><summary className="st-link">About the university</summary><UniversityInfoView universityId={opened.kind === 'saved' ? opened.uni.id : row!.university_id || more?.university_id || null}/></details>
        {[[site, 'University website'], [row?.course_link, 'Course page']].map(([url, label]) => url && /^https?:\/\//i.test(url) && <a key={label} className="st-link" onClick={universityLink} href={url} target="_blank" rel="noopener noreferrer">{label}</a>)}
        {app ? <Link className="st-btn" to={'/student/applications#' + encodeURIComponent(app.id)}>See the application</Link>
          : waiting && groups.suggested.includes(opened) ? <><button type="button" className="st-btn" disabled={busy} onClick={() => void keep(opened)}>Add to my list</button><button type="button" className="st-btn st-line" disabled={busy} onClick={() => void refuse(opened)}>No, thanks</button></>
          : waiting ? <button type="button" className="st-btn st-line" disabled={busy} onClick={() => void refuse(opened)}>Remove from my list</button>
          : decision === 'accepted' && row ? <>{row.application_start_requested_at ? <p className="st-note">You asked {who} to start this on {shortDate(row.application_start_requested_at)}.</p>
              : <button type="button" className="st-btn" disabled={busy} onClick={() => void askToStart(row)}>Ask {who} to start now</button>}
            <button type="button" className="st-btn st-line" disabled={busy} onClick={() => void undo(opened, 'Permission taken back')}>Take back permission</button></> : null}
      </div>;
    })()}</Sheet>
  </Screen>;
}
