import { PublicFrame } from '@student/public/PublicFrame';
import { lazy, Suspense, useRef, useState, useEffect, type ReactNode } from "react";
function DeferredSection({children}:{children:ReactNode}) {
  const ref=useRef<HTMLDivElement>(null);
  const [visible,show]=useState(false);
  useEffect(()=>{
    if (!ref.current || !window.IntersectionObserver) { show(true); return; }
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){ show(true); observer.disconnect(); }
    },{rootMargin:"240px"});
    observer.observe(ref.current);
    return ()=>observer.disconnect();
  },[]);
  const placeholder=<div className="min-h-96 animate-pulse bg-slate-50" aria-hidden="true"/>;
  return <div ref={ref}>{visible?<Suspense fallback={placeholder}>{children}</Suspense>:placeholder}</div>;
}
import { VoiceInvite } from "@student/components/VoiceInvite";
import Features from "@student/components/Features";
const Enhanced3DFeatures = lazy(() => import("@student/components/Enhanced3DFeatures"));
import ServicesSection from "@student/components/ServicesSection";
const StatsSection = lazy(() => import("@student/components/StatsSection"));
const TestimonialsSection = lazy(() => import("@student/components/TestimonialsSection"));
const VideoTestimonialsSection = lazy(() => import("@student/components/VideoTestimonialsSection"));
const YouTubeSection = lazy(() => import("@student/components/YouTubeSection"));
import CTASection from "@student/components/CTASection";
const ChatDemo = lazy(() => import("@student/components/ChatDemo"));
import ContactSection from "@student/components/ContactSection";
import EnhancedCountryGuides from "@student/components/EnhancedCountryGuides";
const SocialMediaLinks = lazy(() => import("@student/components/SocialMediaLinks"));
import WhatsAppButton from "@student/components/WhatsAppButton";
const CompanyExperience = lazy(() => import("@student/components/CompanyExperience"));
const StudentGallery = lazy(() => import("@student/components/StudentGallery"));
const FoundersSection = lazy(() => import("@student/components/FoundersSection"));
import { AdminTestComponent } from "@student/components/AdminTestComponent";
import { useAuth } from "@student/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@student/components/ui/card";
import { Button } from "@student/components/ui/button";
import { Link } from "react-router-dom";
import { Shield, ArrowRight } from "lucide-react";
import SEOHead from "@student/components/SEOHead";

const Index = () => {
  const { user, isAdmin } = useAuth();

  return (
    <div className="min-h-screen w-full overflow-x-hidden">
      <SEOHead
        title="Fly Masters - AI-Powered Study Abroad Guidance | University Selection & Visa Assistance"
        description="Find your perfect university match with AI-powered recommendations. Get expert guidance for studying abroad, visa assistance, and application support. Join 50,000+ students who achieved their dreams."
        keywords="study abroad, university selection, visa assistance, AI university matching, study overseas, international education"
      />


      <div className="pub-home">
      <div className="w-full">
        <section className="pub-hero">
          <div className="pub-wrap">
            <p className="pub-kicker">Free counselling · Hyderabad &amp; Vizag</p>
            <h1>Study abroad, <span>one step at a time</span></h1>
            <p>Universities matched to your marks and budget. A counselor who does the paperwork with you.</p>
            <div className="pub-links">
              <Link className="pub-link" to="/auth">Get my free plan <ArrowRight size={18}/></Link>
              <Link className="pub-link alt" to="/chat">Ask the assistant</Link>
            </div>
            <dl className="pub-metrics">
              {[['50,000+','Students Guided'],['1,000+','Universities'],['30+','Countries'],['98%','Success Rate']].map(([value,label])=>
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </div>
        </section>
        <section className="pub-wrap pub-intro">
          <h2>Your Dream University Awaits You</h2>
          <p>AI-powered guidance to find your perfect university match. Expert counseling for studying abroad with visa assistance and application support.</p>
          <div className="pub-links"><Link to="/chat">Start AI Chat</Link><Link to="/destinations/united-states">Explore Destinations</Link><VoiceInvite/></div>
        </section>

        {/* First CTA Section */}
        <CTASection
          sectionKey="cta_section_1"
          variant="primary"
        />

        <DeferredSection><Enhanced3DFeatures /></DeferredSection>

        {/* Stats Section */}
        <DeferredSection><StatsSection /></DeferredSection>

        {/* Services Section */}
        <div id="services"><ServicesSection /></div>

        {/* Country Guides */}
        <div id="countries"><EnhancedCountryGuides /></div>

        {/* Company Experience Timer */}
        <DeferredSection><CompanyExperience /></DeferredSection>

        {/* Main CTA Section */}
        <CTASection
          sectionKey="cta_section_2"
          variant="gradient"
          className="relative"
        />

        {/* Testimonials */}
        <DeferredSection><TestimonialsSection /></DeferredSection>

        {/* Student Gallery */}
        <DeferredSection><StudentGallery /></DeferredSection>

        {/* Founders Section */}
        <DeferredSection><FoundersSection /></DeferredSection>

        {/* Video Testimonials */}
        <DeferredSection><VideoTestimonialsSection /></DeferredSection>

        {/* YouTube Section */}
        <DeferredSection><YouTubeSection /></DeferredSection>

        {/* Chat Demo */}
        <DeferredSection><ChatDemo /></DeferredSection>

        {/* Social Media Links */}
        <DeferredSection><SocialMediaLinks /></DeferredSection>

        {/* Contact Section */}
        <div id="contact"><ContactSection /></div>

        {/* WhatsApp Sticky Button */}
        <WhatsAppButton variant="sticky" />

        {/* Admin Access Panel - Only show for logged in users */}
        {user && (
          <section className="py-12 px-4 bg-muted/30">
            <div className="container mx-auto max-w-4xl">
              <div className="grid gap-6 md:grid-cols-2">
                <AdminTestComponent />

                {isAdmin && (
                  <Card className="glass-card">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Shield className="w-5 h-5 text-primary" />
                        Admin Dashboard
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-muted-foreground mb-4">
                        Access the admin dashboard to manage users, student leads, website content, and analytics.
                      </p>
                      <Button asChild className="w-full">
                        <Link reloadDocument to="/admin" className="flex items-center gap-2">
                          Access Admin Dashboard
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </section>
        )}
      </div>
      </div>
    </div>
  );
};

export default function IndexPage(){
  return <PublicFrame page="Index"><Index/></PublicFrame>;
}
