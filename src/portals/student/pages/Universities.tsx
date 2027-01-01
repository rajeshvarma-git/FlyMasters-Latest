import { FEE_NOTE } from '../../../shared/feeNote.mjs';
import { mastersFirst, popularFirst } from '../redesign/courses.mjs';
import { PHONE_DISPLAY, PHONE_LINK } from '@student/lib/contact';
import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Header from '@student/components/Header';
import { searchUniversities, universityCourses, type PublicCourse, type PublicUniversity, type SearchFilters, type SearchOptions, type SearchPage } from '@student/lib/publicUniversities';
import { Search, Filter, MapPin, Clock, Award, GraduationCap, ArrowRight, Users, Globe, TrendingUp } from 'lucide-react';
import { Button } from '@student/components/ui/button';
import { Input } from '@student/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@student/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@student/components/ui/card';
import { Badge } from '@student/components/ui/badge';
import ChatButton from '@student/components/ChatButton';

const NO_FILTERS: SearchFilters = { q: '', country: '', level: '', field: '', max_fee: '' };
const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/** One university with its first courses. "View more" reads the rest from the database. */
function UniversityCard({ university, filters }: { university: PublicUniversity; filters: SearchFilters }) {
  const [all, setAll] = useState<PublicCourse[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const courses = all || university.programs;
  const left = university.programs_total - courses.length;

  const load = async () => {
    setBusy(true);
    setError('');
    try {
      const page = await universityCourses(university.ids, filters, all?.length || 0);
      setAll([...(all || []), ...page.rows]);
      setMore(page.more);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Courses could not load. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="bg-card/80 backdrop-blur-sm border-primary/20 hover:border-primary/40 transition-all duration-300">
      <CardHeader>
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-xl mb-2 flex flex-wrap items-center gap-2">
              {university.name}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-4 text-muted-foreground text-sm">
              <div className="flex items-center gap-1">
                <MapPin className="w-4 h-4" />
                {[university.city, university.country].filter(Boolean).join(', ')}
              </div>
              {university.rank && (
                <div className="flex items-center gap-1">
                  <Award className="w-4 h-4" />
                  QS rank #{university.rank}{university.rank_year ? ` (${university.rank_year})` : ''}
                </div>
              )}
              {university.type && <Badge variant="outline">{university.type}</Badge>}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <div className="space-y-4">
          <h4 className="font-semibold flex items-center gap-2">
            <GraduationCap className="w-4 h-4" />
            Available Programs ({university.programs_total})
          </h4>

          <div className="grid gap-3">
            {courses.map(course => (
              <div key={course.id} className="border rounded-lg p-4 bg-background/50">
                <div className="flex justify-between items-start gap-3 mb-2">
                  <h5 className="font-medium">{course.name}</h5>
                  {course.level && <Badge variant="outline">{label(course.level)}</Badge>}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-muted-foreground">
                  {course.fee_text && <div>Fee: {course.fee_text}</div>}
                  {course.duration && (
                    <div className="flex items-center gap-1">
                      <Clock className="w-4 h-4" />
                      {course.duration}
                    </div>
                  )}
                  {course.ielts && <div>IELTS: {course.ielts}</div>}
                </div>
                {course.scholarship && (
                  <div className="mt-2 flex gap-2">
                    <Badge variant="secondary" className="text-xs">Scholarship Available</Badge>
                  </div>
                )}
              </div>
            ))}

            {university.programs_total === 0 && <p className="text-sm text-muted-foreground">Ask our counselors about courses at this university.</p>}
            {(all ? more : left > 0) && (
              <Button variant="outline" size="sm" className="group" disabled={busy} onClick={() => void load()}>
                {busy ? 'Loading…' : `View ${left} More Programs`}
                <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
        </div>

        {/* University Actions */}
        <div className="mt-6 pt-4 border-t border-border/50">
          <div className="flex flex-wrap gap-3">
            <ChatButton />
            <Button asChild variant="outline" size="sm" className="flex-1">
              <a href={`mailto:krishna@flymasters.in?subject=${encodeURIComponent('Brochure request: ' + university.name)}`}>Request Brochure</a>
            </Button>
            <Button asChild variant="outline" size="sm" className="flex-1"><Link to="/auth">Apply Now</Link></Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const Universities: React.FC = () => {
  const [filters, setFilters] = useState<SearchFilters>(() => {
    const params = new URLSearchParams(window.location.search);
    return { ...NO_FILTERS, q: params.get('q') || '', country: params.get('country') || '' };
  });
  // What the results on screen were searched with. Typing waits a moment before it searches.
  const [asked, setAsked] = useState(filters);
  const [page, setPage] = useState<SearchPage | null>(null);
  const [options, setOptions] = useState<SearchOptions>({ countries: [], levels: [], fields: [] });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const control = new AbortController();
    const mine = ++latest.current;
    setLoading(true);
    setError('');
    const timer = window.setTimeout(() => {
      searchUniversities(filters, 0, control.signal).then((next) => {
        if (mine !== latest.current) return;
        setPage(next);
        setAsked(filters);
        if (next.options) setOptions(next.options);
      }).catch((problem) => {
        if (mine === latest.current && !control.signal.aborted) setError(problem instanceof Error ? problem.message : 'Universities could not load. Please try again.');
      }).finally(() => { if (mine === latest.current) setLoading(false); });
    }, page ? 350 : 0);
    return () => { window.clearTimeout(timer); control.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, attempt]);

  const showMore = async () => {
    if (!page) return;
    const mine = latest.current;
    setLoadingMore(true);
    try {
      const next = await searchUniversities(asked, page.rows.length);
      if (mine === latest.current) setPage({ ...page, rows: [...page.rows, ...next.rows], more: next.more });
    } catch (problem) {
      if (mine === latest.current) setError(problem instanceof Error ? problem.message : 'More universities could not load. Please try again.');
    } finally {
      setLoadingMore(false);
    }
  };

  const set = (change: Partial<SearchFilters>) => setFilters((current) => ({ ...current, ...change }));
  const resetFilters = () => setFilters(NO_FILTERS);
  const rows = page?.rows || [];

  return (
    <>
      {/* SEO Head */}
      <Header />
      <title>Top Universities Worldwide - Study Abroad | Fly Masters</title>
      
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
        {/* Hero Section */}
        <section className="relative py-20 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-background -z-10" />
          
          <div className="container mx-auto px-6 text-center">
            <div className="max-w-4xl mx-auto">
              <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md rounded-full px-4 py-2 border border-white/30 mb-6">
                <Globe className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium">500+ Partner Universities</span>
              </div>
              
              <h1 className="text-5xl lg:text-6xl font-bold leading-tight mb-6">
                Discover World's
                <span className="gradient-text block">Top Universities</span>
              </h1>
              
              <p className="text-xl text-muted-foreground leading-relaxed mb-8 max-w-3xl mx-auto">
                Explore prestigious universities across 25+ countries. From Ivy League to top European institutions, find your perfect academic home with our AI-powered matching system.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
                <ChatButton />
                
                <Button asChild variant="glass" size="xl" className="group">
                  <a href="#search">
                    Explore All Universities
                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </a>
                </Button>
              </div>

              {/* Quick Stats */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                <div className="text-center">
                  <div className="text-3xl font-bold gradient-text">500+</div>
                  <div className="text-sm text-muted-foreground">Partner Universities</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold gradient-text">25+</div>
                  <div className="text-sm text-muted-foreground">Countries</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold gradient-text">98%</div>
                  <div className="text-sm text-muted-foreground">Success Rate</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold gradient-text">50K+</div>
                  <div className="text-sm text-muted-foreground">Students Placed</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="container mx-auto px-4 pb-20">

        {/* Search and Filters */}
        <Card id="search" className="mb-8 scroll-mt-20 bg-card/80 backdrop-blur-sm border-primary/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Filter className="w-5 h-5" />
              Search & Filter Universities
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search Bar */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input
                aria-label="Search universities, cities, or programs"
                placeholder="Search universities, cities, or programs..."
                maxLength={120}
                value={filters.q}
                onChange={(e) => set({ q: e.target.value })}
                className="pl-10"
              />
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Select value={filters.country || 'all'} onValueChange={(value) => set({ country: value === 'all' ? '' : value, max_fee: '' })}>
                <SelectTrigger aria-label="Country">
                  <SelectValue placeholder="Country" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Countries</SelectItem>
                  {popularFirst(options.countries, country => country.name).map(country => (
                    <SelectItem key={country.name} value={country.name}>{country.name} ({country.n})</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.level || 'all'} onValueChange={(value) => set({ level: value === 'all' ? '' : value })}>
                <SelectTrigger aria-label="Degree Type">
                  <SelectValue placeholder="Degree Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Degrees</SelectItem>
                  {mastersFirst(options.levels).map(degree => (
                    <SelectItem key={degree} value={degree}>{label(degree)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={filters.field || 'all'} onValueChange={(value) => set({ field: value === 'all' ? '' : value })}>
                <SelectTrigger aria-label="Field of Study">
                  <SelectValue placeholder="Field of Study" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Fields</SelectItem>
                  {options.fields.map(field => (
                    <SelectItem key={field} value={field}>{field}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                type="number"
                min="0"
                aria-label="Maximum course fee"
                placeholder={!filters.country ? 'Max Fee (pick a country)' : page?.currency && asked.country === filters.country ? `Max Fee (${page.currency})` : 'Max Fee'}
                disabled={!filters.country}
                value={filters.max_fee}
                onChange={(e) => set({ max_fee: e.target.value })}
              />

            </div>
            <div className="flex flex-wrap gap-3">
              <Button className="flex-1 sm:flex-none sm:min-w-40" onClick={() => { setAttempt((n) => n + 1); document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' }); }}>
                <Search className="w-4 h-4 mr-2" />
                Search
              </Button>
              <Button variant="outline" onClick={resetFilters}>
                Reset Filters
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Results Count */}
        <div id="results" className="mb-6 scroll-mt-24">
          <p className="text-muted-foreground" aria-live="polite">
            {!page ? (loading ? 'Loading universities...' : '')
              : page.similar ? `No exact match for "${asked.q}". Closest universities:`
              : `Showing ${rows.length} of ${page.total.toLocaleString()} universities`}
            {page && loading ? ' · Searching…' : ''}
          </p>
          {rows.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{FEE_NOTE}</p>}
          {error && (
            <p role="alert" className="mt-3 text-destructive">
              {error} <Button variant="outline" size="sm" onClick={() => setAttempt((n) => n + 1)}>Try Again</Button>
            </p>
          )}
        </div>

        {/* University Cards */}
        <div className="grid gap-6">
          {rows.map(university => (
            <UniversityCard key={university.ids[0] + JSON.stringify(asked)} university={university} filters={page?.similar ? NO_FILTERS : asked} />
          ))}
        </div>

        {page?.more && (
          <div className="mt-8 text-center">
            <Button variant="outline" size="lg" disabled={loadingMore || loading} onClick={() => void showMore()}>
              {loadingMore ? 'Loading…' : 'Show More Universities'}
            </Button>
          </div>
        )}

        {page && !loading && !error && rows.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground mb-4">No universities found matching your criteria.</p>
            <Button variant="outline" onClick={resetFilters}>
              Clear Filters
            </Button>
          </div>
        )}

        {/* Why Choose Our Universities Section */}
        <section className="mt-20">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Why Choose Our Partner Universities?</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              We've carefully selected top-tier institutions that offer the best opportunities for international students.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8 mb-12">
            <Card className="text-center bg-card/50 backdrop-blur-sm">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Award className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-xl font-semibold mb-2">Top Rankings</h3>
                <p className="text-muted-foreground">Universities ranked in top 200 globally with excellent academic reputation.</p>
              </CardContent>
            </Card>
            
            <Card className="text-center bg-card/50 backdrop-blur-sm">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Users className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-xl font-semibold mb-2">Student Support</h3>
                <p className="text-muted-foreground">Comprehensive support services for international students throughout their journey.</p>
              </CardContent>
            </Card>
            
            <Card className="text-center bg-card/50 backdrop-blur-sm">
              <CardContent className="pt-8">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <TrendingUp className="w-8 h-8 text-primary" />
                </div>
                <h3 className="text-xl font-semibold mb-2">Career Outcomes</h3>
                <p className="text-muted-foreground">High employment rates and excellent career prospects for graduates.</p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* CTA Section */}
        <section className="mt-20 text-center">
          <Card className="bg-gradient-primary p-12">
            <div className="max-w-2xl mx-auto text-white">
              <h2 className="text-3xl font-bold mb-4">
                Ready to Find Your Perfect University?
              </h2>
              <p className="text-lg mb-8 opacity-90">
                Get personalized university recommendations based on your academic profile, budget, and career goals. Our AI will help you find the perfect match.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <ChatButton />
                <Button asChild variant="outline" size="lg" className="bg-white text-primary hover:bg-white/90"><a href={PHONE_LINK}>📞 Call {PHONE_DISPLAY}</a></Button>
              </div>
            </div>
          </Card>
        </section>
        </div>
      </div>
    </>
  );
};

export default Universities;
