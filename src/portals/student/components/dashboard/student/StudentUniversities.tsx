import {fetchUniversityInfo,type PublishedUniversity} from '@student/lib/universityInfoApi';
import {bands,bandFor,suits} from '../../../redesign/matches.mjs';
import { universityLink } from "@student/lib/universityBrowser";
import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '@student/hooks/useAuth';
import { supabase, universityPage } from '@student/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@student/components/ui/card';
import { Input } from '@student/components/ui/input';
import { Button } from '@student/components/ui/button';
import { Badge } from '@student/components/ui/badge';
import { useToast } from '@student/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@student/components/ui/dialog';
import { UniversityInfoView } from './UniversityInfoView';
import { GraduationCap, Search, MapPin, Heart, ExternalLink, ArrowLeft, ArrowRight, ArrowUp, ArrowDown } from 'lucide-react';
import { matchesAnyCountry, normalizeCountry } from '@student/lib/universityRecommendations';
import { rankedIds, saveRanking } from '@student/lib/shortlistDecisions';

interface University {
  matched_program?: string | null;
  id: string;
  name: string;
  country: string;
  city: string | null;
  website_url: string | null;
  ranking: number | null;
  global_ranking?: number | null;
  ranking_source?: string;
  ranking_year?: number;
  is_active: boolean;
  university_type: string | null;
  description: string | null;
}

export function StudentUniversities() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [universities, setUniversities] = useState<University[]>([]);
  const [preferredCountries, setPreferredCountries] = useState<string[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [ready,setReady]=useState(false);
  const [more,setMore]=useState(false);
  const [offset,setOffset]=useState(0);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [countries,setCountries]=useState<string[]>([]);
  const [names,setNames]=useState<Record<string,string>>({});
  const [loading, setLoading] = useState(true);
  const [params,setParams]=useSearchParams();
  const [searchTerm, setSearchTerm] = useState(params.get('q') || '');
  const [selectedCountry, setSelectedCountry] = useState('profile');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [ranking, setRanking] = useState(false);
  const viewing=universities.find(row=>row.id===params.get('school'));
  const [band,setBand]=useState('All');
  const [level,setLevel]=useState('');
  const [intake,setIntake]=useState('');
  const [info,setInfo]=useState<Record<string,PublishedUniversity['info']>>({});
  const [checking,setChecking]=useState(false);
  const [lookupFailed,setLookupFailed]=useState(false);
  const matching=universities.filter(row=>(band==='All'||bandFor(row)===band)&&suits(row,info[row.id],level,intake));
  useEffect(()=>{
    let stale=false;
    setLookupFailed(false);
    const pending=universities.filter(row=>!(row.id in info));
    if(!(level||intake)||!pending.length){setChecking(false);return;}
    setChecking(true);
    // Only look up published details on explicit filter selection, four at a time.
    const worker=async()=>{
      while(!stale && pending.length){
        const row=pending.shift()!;
        try{
          const value=await fetchUniversityInfo(row.id);
          if(!stale)setInfo(old=>({...old,[row.id]:value.info || null}));
        }catch{if(!stale)setLookupFailed(true);}
      }
    };
    Promise.all(Array.from({length:4},worker)).then(()=>{if(!stale)setChecking(false)});
    return ()=>{stale=true};
  },[universities,!!(level||intake)]);
  const clearFilters=()=>{resetPage();setLevel('');setIntake('');setBand('All');setSelectedCountry('');};
  const chips=(label:string,values:string[],selected:string,change:(v:string)=>void)=>
    <fieldset><legend className="font-bold mb-2">{label}</legend><div className="flex flex-wrap gap-2">
      {values.map(v=><button type="button" key={v} aria-pressed={selected===v}
        className="fm-secondary aria-pressed:!bg-[var(--ink)] aria-pressed:!text-[var(--surface)]"
        onClick={()=>change(selected===v?'':v)}>{v}</button>)}
    </div></fieldset>;
  const [filters,setFilters]=useState(false);

  const move = async (index: number, delta: number) => {
    const before = [...favoriteIds];
    const after = [...before];
    const next = index + delta;
    if (ranking || savingId || next < 0 || next >= before.length) return;
    [after[index], after[next]] = [after[next], after[index]];
    setRanking(true);
    try {
      await saveRanking(before, after);
      setFavoriteIds(new Set(after));
    } catch (error) {
      toast({ title: error instanceof Error ? error.message : 'Could not save order', variant: 'destructive' });
      await fetchFavorites();
    } finally {
      setRanking(false);
    }
  };

  useEffect(() => {
    if(user) fetchPageData();
  }, [user?.id]);

  const incomingQuery=params.get('q');
  useEffect(()=>{
    if(incomingQuery && incomingQuery!==searchTerm){
      resetPage();
      setSearchTerm(incomingQuery);
      setSelectedCountry('');
    }
  },[incomingQuery]);

  const fetchPageData = async () => {
    try {
      setLoading(true);
      const [leadResult, profileResult] = await Promise.all([
        user
          ? supabase.from('student_leads').select('preferred_countries, preferences').eq('user_id', user.id).maybeSingle()
          : Promise.resolve({ data: null }),
        user
          ? supabase.from('profiles').select('interested_countries').eq('user_id', user.id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const lead = leadResult.data;
      const extras = ((lead?.preferences as Record<string, any> | null) || {});
      const saved = [profileResult.data?.interested_countries, lead?.preferred_countries, extras.interested_countries]
        .find(list => Array.isArray(list) && list.length) as string[] | undefined;
      const destinations = Array.from(new Set((saved || []).map((item) => normalizeCountry(item)).filter(Boolean)));

      setPreferredCountries(destinations);

      setSelectedCountry(!params.has('q') && destinations.length > 0 ? 'profile' : '');
    } catch (error) {
      console.error('Error fetching universities:', error);
    } finally {
      setReady(true);
    }
  };

  const fetchFavorites = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('user_favorites')
      .select('*')
      .eq('user_id', user.id);

    if (!error && data) {
      setFavoriteIds(new Set(rankedIds(data)));
    }
  };

  useEffect(() => {
    if (user) fetchFavorites();
  }, [user?.id]);

  const toggleFavorite = async (universityId: string) => {
    if (!user) {
      toast({
        title: 'Sign in required',
        description: 'Please sign in to save universities.',
        variant: 'destructive',
      });
      return;
    }

    const isFavorite = favoriteIds.has(universityId);
    setSavingId(universityId);

    try {
      if (isFavorite) {
        const { error } = await supabase
          .from('user_favorites')
          .delete()
          .eq('user_id', user.id)
          .eq('university_id', universityId);
        if (error) throw error;
        setFavoriteIds((prev) => {
          const next = new Set(prev);
          next.delete(universityId);
          return next;
        });
        toast({ title: 'Removed from saved universities' });
      } else {
        const { error } = await supabase
          .from('user_favorites')
          .insert({ user_id: user.id, university_id: universityId });
        if (error) throw error;
        await fetchFavorites();
        toast({ title: 'Saved to your favorites' });
      }
    } catch (error: any) {
      toast({
        title: 'Could not update favorites',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setSavingId(null);
    }
  };

  useEffect(()=>{
    if(!ready)return;
    let stale=false;
    setBusy(true);setFailed(false);
    const timer=setTimeout(async()=>{
      try{
        const filter=selectedCountry==='profile'?preferredCountries:selectedCountry?[selectedCountry]:[];
        const page=await universityPage(filter,searchTerm,offset);
        if(stale)return;
        if(page.countries)setCountries(page.countries);
        setNames(old=>({...old,...page.saved,...Object.fromEntries(page.rows.map((u:University)=>[u.id,u.name]))}));
        setUniversities(old=>offset?[...old,...page.rows]:page.rows);
        setMore(page.more);
      }catch{if(!stale)setFailed(true);}
      finally{if(!stale){setBusy(false);setLoading(false);}}
    },searchTerm&&!offset?250:0);
    return ()=>{stale=true;clearTimeout(timer);};
  },[ready,preferredCountries,selectedCountry,searchTerm,offset,retry]);
  function resetPage(){setOffset(0);setUniversities([]);setMore(false);}

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if(viewing)return <article className="fm-panel space-y-4" data-testid="university-panel">
    <button className="text-blue-700 font-bold" onClick={()=>setParams({}, {replace:true})}><ArrowLeft aria-hidden className="mr-1 inline" size={18}/>Matches</button>
    <h1 className="fm-title">{viewing.name}</h1>
    <p>{[viewing.city,viewing.country].filter(Boolean).join(', ')}</p>
    <UniversityInfoView key={viewing.id} universityId={viewing.id}/>
    {viewing.website_url && /^https?:\/\//i.test(viewing.website_url) &&
      <a className="block py-3 text-blue-700" onClick={universityLink} href={viewing.website_url} target="_blank" rel="noopener noreferrer">University website<ExternalLink aria-hidden className="ml-1 inline" size={16}/></a>}
    <button className="fm-action" disabled={ranking||!!savingId} onClick={()=>void toggleFavorite(viewing.id)}>
      {favoriteIds.has(viewing.id)?'Remove from My list':'Save to My list'}
    </button>
    <Link className="block py-3 text-blue-700" to="/student/shortlists">My list<ArrowRight aria-hidden className="ml-1 inline" size={16}/></Link>
  </article>;

  return (
    <div className="space-y-6">
      <header>
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-3xl font-bold">Matches</h1>
            <Link className="inline-flex items-center min-h-12 font-bold text-blue-700" to="/student/shortlists">My list<ArrowRight aria-hidden className="ml-1 inline" size={16}/></Link>
          </div>
          <p className="text-muted-foreground">
            {preferredCountries.length > 0
              ? `Matched to your profile destinations: ${preferredCountries.join(', ')}`
              : 'Save study destinations on My Profile to personalize this list'}
          </p>
      </header>

      {favoriteIds.size > 0 && (
        <Card className="p-4 space-y-3">
          <h2 className="font-semibold">My preferences</h2>
          <p className="text-sm text-muted-foreground">Rank your choices here. Adding a choice does not start an application.</p>
          <ol className="space-y-2" aria-live="polite">
            {[...favoriteIds].map((id, i) => {
              const name = names[id] || 'Unavailable university';
              return <li key={id} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <span className="w-full min-w-0 sm:w-auto sm:flex-1">{i + 1}. {name}</span>
                {[-1, 1].map(delta => (
                  <Button key={delta} size="sm" variant="outline"
                    aria-label={`Move ${name} ${delta < 0 ? 'up' : 'down'}`}
                    disabled={ranking || !!savingId || i + delta < 0 || i + delta >= favoriteIds.size}
                    onClick={() => void move(i, delta)}>{delta < 0 ? <ArrowUp aria-hidden size={18}/> : <ArrowDown aria-hidden size={18}/>}</Button>
                ))}
                <Button size="sm" variant="ghost" disabled={ranking || !!savingId}
                  aria-label={`Remove ${name}`} onClick={() => void toggleFavorite(id)}>Remove</Button>
              </li>;
            })}
          </ol>
          <Link className="text-sm text-primary" to="/student/shortlists">Review choices and request help</Link>
        </Card>
      )}

      <Card className="glass-card">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  aria-label="Search universities or programmes" placeholder="Search universities or programmes"
                  value={searchTerm}
                  onChange={(e) => {resetPage();setSearchTerm(e.target.value);}}
                  className="pl-10"
                />
              </div>
            </div>
            <button className="fm-secondary" onClick={()=>setFilters(true)}>Filters · {selectedCountry==='profile'?'My destinations':selectedCountry||'All countries'}{level&&' · '+level}{intake&&' · '+intake}</button>
            <Dialog open={filters} onOpenChange={setFilters}>
              <DialogContent className="fm fm-sheet max-h-[90dvh] overflow-y-auto">
                <DialogHeader><DialogTitle>Filters</DialogTitle><DialogDescription>Choose your destination</DialogDescription></DialogHeader>
            <select
              aria-label="Destination" value={selectedCountry}
              onChange={(e) => {resetPage();setSelectedCountry(e.target.value);}}
              className="px-3 py-2 border rounded-md bg-background"
            >
              {preferredCountries.length > 0 && (
                <option value="profile">My destinations ({preferredCountries.join(', ')})</option>
              )}
              <option value="">All catalog countries</option>
              {countries.map((country) => (
                <option key={country} value={country}>{country}</option>
              ))}
            </select>
                {chips('Level',['Bachelors','Masters','PhD','Diploma'],level,setLevel)}
                {chips('Intake',['Jan','May','Sep','Fall','Spring'],intake,setIntake)}
                {lookupFailed && <p className="fm-help" role="status">Some published details could not be loaded.</p>}
                <div className="flex gap-2"><button className="fm-secondary" onClick={clearFilters}>Clear</button>
                  <Button disabled={busy||checking} className="fm-primary flex-1" onClick={()=>setFilters(false)}>{busy||checking?'Checking…':'Show results'}</Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>

      <div role="group" aria-label="Academic fit" className="flex flex-wrap gap-2">
        {['All',...bands,'Unrated'].map(label=><button key={label} type="button" aria-pressed={label===band}
          className="fm-secondary aria-pressed:!bg-[var(--ink)] aria-pressed:!text-[var(--surface)]"
          onClick={()=>setBand(label)}>{label}</button>)}
      </div>
      <p className="fm-help">Unrated universities have no published fit assessment. Your counselor can review them with you.</p>
      {!busy && !checking && !!universities.length && !matching.length && <p role="status">No matches in the loaded results. Try another group or filter.</p>}
      {failed && <Button className="fm-primary" onClick={()=>setRetry(n=>n+1)}>Could not load universities. Retry</Button>}
      {universities.length === 0 ? (busy ? <p>Loading universities…</p> : failed ? null :
        <Card className="glass-card">
          <CardContent className="text-center py-12">
            <GraduationCap className="w-16 h-16 mx-auto mb-4 opacity-50" />
            <h3 className="text-lg font-semibold mb-2">
              {universities.length === 0 ? 'No Universities Yet' : 'No Universities Found'}
            </h3>
            <p className="text-muted-foreground">
              {selectedCountry === 'profile' && !searchTerm && !universities.some(u=>matchesAnyCountry(u.country,preferredCountries))
                ? 'Catalogue being added for these countries: ' + preferredCountries.join(', ')
                : preferredCountries.length === 0
                ? 'Add interested countries on My Profile to see matching universities.'
                : universities.length === 0
                ? 'No universities have been added for your destinations yet. Your counselor will add them from the admin portal.'
                : 'Try another country filter or update destinations on My Profile.'}
            </p>
            <div className="flex justify-center gap-2 mt-4">
              {preferredCountries.length === 0 ? (
                <Button asChild className="fm-primary">
                  <Link to="/student/profile">Update My Profile</Link>
                </Button>
              ) : (
                <Button
                  className="fm-primary"
                  onClick={() => {
                    clearFilters();setSearchTerm('');
                    setSelectedCountry('');
                  }}
                >
                  Show all
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {matching.map((university) => {
            const isFavorite = favoriteIds.has(university.id);
            return (
              <Card key={university.id} className="glass-card hover:shadow-lg transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      {bandFor(university)!=='Unrated' && <span className="fm-chip">{bandFor(university)}</span>}<CardTitle className="text-lg line-clamp-2">{university.name}</CardTitle>
                      {university.matched_program?.trim() && <p className="text-sm break-words">Matched programme: {university.matched_program}</p>}
                      <CardDescription className="flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3" />
                        {university.city ? `${university.city}, ` : ''}{university.country}
                      </CardDescription>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={ranking || !!savingId}
                      onClick={() => toggleFavorite(university.id)}
                      aria-pressed={isFavorite} className="min-w-12"
                      aria-label={(isFavorite ? 'Remove from favorites: ' : 'Save university: ')+university.name}
                    >
                      <Heart className={`w-4 h-4 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {Number.isInteger(university.global_ranking) && Number(university.global_ranking)>0 && university.ranking_year && university.ranking_source==="QS" ? (
                      <Badge variant="secondary">QS {university.ranking_year} · #{university.global_ranking}</Badge>
                    ) : null}
                    {university.university_type ? (
                      <Badge variant="outline">{university.university_type}</Badge>
                    ) : null}
                    {matchesAnyCountry(university.country, preferredCountries) ? (
                      <Badge>Matches your destination</Badge>
                    ) : null}
                  </div>

                  {university.description ? (
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {university.description}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Contact your counselor for fees and admission details.
                    </p>
                  )}

                  <div className="flex gap-2 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      data-testid="view-university"
                      onClick={() => { setParams({school:university.id,...(searchTerm?{q:searchTerm}:{})}); window.scrollTo(0,0); }}
                    >
                      View University
                    </Button>
                    {university.website_url ? (
                      <Button variant="ghost" size="sm" asChild>
                        <a aria-label={`Website of ${university.name}`} onClick={universityLink} href={university.website_url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {more && !failed && <Button className="fm-secondary" disabled={busy} onClick={()=>setOffset(universities.length)}>{busy?'Loading…':'Load more'}</Button>}

    </div>
  );
}
