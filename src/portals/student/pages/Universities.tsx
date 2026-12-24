import { PublicFrame } from '@student/public/PublicFrame';
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin } from 'lucide-react';
import { Input } from '@student/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@student/components/ui/select';
import { supabase } from '@student/integrations/supabase/client';
import { filterUniversities, tidyUniversities } from '@student/public/filterUniversities';
import { destinationName } from '@student/public/facts';

interface University {
  id: string;
  name: string;
  country: string;
  city: string;
  state_province: string;
  description: string;
  is_tie_up: boolean;
  university_type: string;
  website_url: string;
}

const Universities: React.FC = () => {
  const [failed,setFailed]=useState(false);
  const [visible,setVisible]=useState(25);
  const [universities, setUniversities] = useState<University[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<string>(()=>new URLSearchParams(location.search).get('country') || 'all');

  const countries = [...new Set(universities.map(uni => uni.country).filter(Boolean))].sort((a,b)=>destinationName(a).localeCompare(destinationName(b)));
  const filteredUniversities = filterUniversities(universities, searchTerm, selectedCountry);

  useEffect(() => {
    fetchUniversities();
  }, []);

  useEffect(() => {
    setVisible(25);
  }, [searchTerm, selectedCountry]);

  const fetchUniversities = async () => {
    try {
      setLoading(true);
      setFailed(false);

      const { data: universitiesData, error: uniError } = await supabase
        .from('universities')
        .select('*')
        .eq('is_active', true);

      if (uniError) throw uniError;

      setUniversities(tidyUniversities<University>(universitiesData || []));
    } catch (error) {
      console.error('Error fetching universities:', error);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedCountry('all');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 py-8">
        <div className="container mx-auto px-4">
          <div className="text-center">Loading universities...</div>
        </div>
      </div>
    );
  }

  if (failed) {
    return (
      <section className="pub-sheet"><div className="pub-panel space-y-4" role="alert">
        <h1>We could not load the universities</h1>
        <p>Please check your connection and try again.</p>
        <button className="pub-link" onClick={fetchUniversities}>Try again</button>
      </div></section>
    );
  }

  return (
    <>
      <title>Find universities abroad | Fly Masters</title>
      <div className="min-h-screen">
        <section className="pub-wrap pub-search">
          <h1>Find universities</h1>
          <p>Search {universities.length.toLocaleString('en-IN')} listings in {countries.length} countries. A counselor checks course, fee and intake with you before you apply.</p>
          <form className="pub-panel pub-search-form" role="search" onSubmit={event=>event.preventDefault()}>
            <label className="pub-search-text">
              <span>University or city</span>
              <span className="pub-search-box"><Search aria-hidden size={18}/>
                <Input type="search" aria-label="University or city" placeholder="Toronto, Dublin, Oxford"
                  value={searchTerm} onChange={event=>setSearchTerm(event.target.value)}/></span>
            </label>
            <div className="pub-search-country">
              <span>Country</span>
              <Select value={selectedCountry} onValueChange={setSelectedCountry}>
                <SelectTrigger aria-label="Country"><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All countries</SelectItem>
                  {countries.map(country=><SelectItem key={country} value={country}>{destinationName(country)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </form>
          <div className="pub-count" role="status">
            <strong>{filteredUniversities.length.toLocaleString('en-IN')} {filteredUniversities.length===1?'university':'universities'}</strong>
            {(searchTerm || selectedCountry!=='all') && <button type="button" onClick={resetFilters}>Clear search</button>}
          </div>
        </section>

        <div className="pub-wrap pub-results">
          <ul>
            {filteredUniversities.slice(0,visible).map(university=>(
              <li key={university.id} className="pub-panel">
                <span className="pub-uni-mark" aria-hidden>{university.name.trim().charAt(0).toUpperCase()}</span>
                <div>
                  <h2>{university.name}</h2>
                  <p><MapPin aria-hidden size={16}/>{[university.city,university.country && destinationName(university.country)].filter(Boolean).join(', ')}</p>
                  {university.is_tie_up && <span className="pub-kicker">Partner university</span>}
                </div>
                <Link to="/auth" aria-label={'Check courses at '+university.name}>Check courses and fees</Link>
              </li>
            ))}
          </ul>

          {filteredUniversities.length===0 && (
            <div className="pub-panel pub-empty">
              <h2>No results{searchTerm.trim()?' for "'+searchTerm.trim()+'"':''}</h2>
              <p>Check the spelling, or search all countries.</p>
              <button type="button" className="pub-link alt" onClick={resetFilters}>Clear search</button>
            </div>
          )}
          {filteredUniversities.length>visible && <button type="button" className="pub-link alt pub-more" onClick={()=>setVisible(n=>n+25)}>Show 25 more</button>}

          <section className="pub-next">
            <h2>Not sure where to start?</h2>
            <p>Tell us your marks, budget and preferred country. A counselor will suggest universities that suit you.</p>
            <div className="pub-links">
              <Link className="pub-link" to="/auth">Get my free plan</Link>
              <a href="tel:+919010425365">Call +91 90104 25365</a>
            </div>
          </section>
        </div>
      </div>
    </>
  );
};

export default function UniversitiesPage(){
  return <PublicFrame page="Universities"><Universities/></PublicFrame>;
}
