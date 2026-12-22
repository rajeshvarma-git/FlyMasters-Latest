import {Link} from 'react-router-dom';
import {PublicFrame} from '@student/public/PublicFrame';

export default function NotFound(){
  return <PublicFrame page="NotFound">
    <section className="pub-sheet pub-panel space-y-5">
      <p className="pub-kicker">404 · Page not found</p>
      <h1>This page isn’t here</h1>
      <p>The link may be old. Start again from home or ask us.</p>
      <div className="pub-links">
        <Link to="/" className="pub-link">Go to home</Link>
        <a className="pub-link alt" href="https://wa.me/919010425365">WhatsApp us</a>
      </div>
    </section>
  </PublicFrame>
}
