import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Sheet } from '../redesign/ui';
import { useGlobalSearch, SearchResult } from '@student/hooks/useGlobalSearch';

interface GlobalSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRole?: string | null;
  userId?: string;
}

export function GlobalSearch({ open, onOpenChange, userRole, userId }: GlobalSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { search, recentSearches, saveRecentSearch, isLoading } = useGlobalSearch({ 
    userRole: userRole || null, 
    userId, open
  });
  const navigate = useNavigate();

  // Perform search when query changes
  useEffect(() => {
    if(!open){setResults([]);setQuery('');return;}
    let live=true;
    const performSearch = async () => {
      if (query.trim()) {
        const searchResults = await search(query);
        if(!live)return;
        setResults(searchResults);
      } else {
        setResults([]);
      }
      setSelectedIndex(0);
    };

    const debounce = setTimeout(performSearch, 300);
    return () => {live=false;clearTimeout(debounce)};
  }, [query,search,open]);

  // Handle keyboard navigation
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    const displayResults = query.trim() ? results : recentSearches;
    
    if(!displayResults.length && e.key.startsWith('Arrow'))return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev + 1) % displayResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev - 1 + displayResults.length) % displayResults.length);
    } else if (e.key === 'Enter' && displayResults[selectedIndex]) {
      e.preventDefault();
      handleSelectResult(displayResults[selectedIndex]);
    } else if (e.key === 'Escape') {
      onOpenChange(false);
    }
  }, [query, results, recentSearches, selectedIndex, onOpenChange]);

  const handleSelectResult = (result: SearchResult) => {
    saveRecentSearch(result);
    navigate(result.path);
    onOpenChange(false);
    setQuery('');
  };

  const displayResults = query.trim() ? results : recentSearches;

  return <Sheet open={open} onClose={() => onOpenChange(false)} title="Search">
    <div className="st-search"><Search size={18} aria-hidden/><input type="search" aria-label="Search everything" placeholder="Pages, universities, documents or chat" value={query}
      onChange={(e) => setQuery(e.target.value)} onKeyDown={handleKeyDown} autoFocus/></div>
    {!query.trim() && displayResults.length > 0 && <h3>Recent</h3>}
    {displayResults.length > 0 ? <div className="st-list">{displayResults.map((result, index) =>
      <button key={result.id} type="button" className="st-item" aria-current={selectedIndex === index || undefined} style={selectedIndex === index ? { background: 'var(--blue-tint)' } : undefined} onClick={() => handleSelectResult(result)} onMouseEnter={() => setSelectedIndex(index)}>
        <span className="st-grow st-tight"><span className="st-strong">{result.title}</span>{result.description && <span className="fm-help">{result.description}</span>}</span></button>)}</div>
      : <p role="status" className="fm-help">{isLoading ? 'Searching…' : query.trim() ? 'Nothing found. Try another word.' : 'Type a course, a university, a document or a word from your chat.'}</p>}
  </Sheet>;
}
