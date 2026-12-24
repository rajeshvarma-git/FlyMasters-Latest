import {Link} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import {destinations,destinationName,destinationSlug} from './facts';

export function DestinationLinks({current}:{current?:string}){
  return <ul className="pub-destinations" aria-label="Study destinations">
    {destinations.filter(country=>country!==current).map(country=><li key={country}>
      <Link to={'/destinations/'+destinationSlug(country)}>{destinationName(country)}<ArrowRight aria-hidden size={18}/></Link>
    </li>)}
  </ul>;
}
