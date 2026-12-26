import { PHONE_DISPLAY, PHONE_LINK } from '@student/lib/contact';
import { Link } from 'react-router-dom';
import { Phone, Star } from 'lucide-react';
import { Button } from '@student/components/ui/button';
import type { Destination } from '@student/lib/destinations';

/**
 * The country page for a country that has universities in the catalogue but no written guide yet.
 * Same hero layout as the full guide, leading straight to that country's universities.
 */
export function DestinationUniversities({ destination }: { destination: Destination }) {
  const many = destination.universities === 1 ? '1 university' : `${destination.universities} universities`;
  return (
    <section className="relative py-20 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-accent/10 to-transparent" />
      <div className="container mx-auto px-6 relative z-10">
        <div className="text-center">
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            Study in <span className="gradient-text">{destination.title}</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto mb-8">
            We list {many} in {destination.title}. Browse their courses, fees and entry requirements, or ask our counselors to shortlist the right ones for you.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link to={destination.href}>
              <Button size="lg" variant="outline" className="bg-background text-foreground">See universities in {destination.title}</Button>
            </Link>
            <Link to="/chat">
              <Button size="lg" className="gap-2">
                <Star className="w-5 h-5" />
                Get Personalized Guidance
              </Button>
            </Link>
            <a href={PHONE_LINK}>
              <Button size="lg" variant="outline" className="gap-2">
                <Phone className="w-5 h-5" />
                Call: {PHONE_DISPLAY}
              </Button>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
