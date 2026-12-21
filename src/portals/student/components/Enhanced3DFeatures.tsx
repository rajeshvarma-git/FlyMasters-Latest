import {
  Brain, Target, FileCheck, GraduationCap,
  Globe2, Users, Award, TrendingUp
} from 'lucide-react';
const features = [
  {
    icon: Brain,
    title: 'AI-Powered Matching',
    description: 'Our advanced AI analyzes your profile and recommends the best-fit universities for your goals.',
    color: 'text-blue-500'
  },
  {
    icon: Target,
    title: 'Personalized Guidance',
    description: 'Get one-on-one counseling from experienced advisors who understand your unique journey.',
    color: 'text-purple-500'
  },
  {
    icon: FileCheck,
    title: 'Document Support',
    description: 'Complete assistance with applications, SOPs, LORs, and visa documentation.',
    color: 'text-green-500'
  },
  {
    icon: GraduationCap,
    title: 'University Selection',
    description: 'Access to 1,000+ universities across 30+ countries with detailed insights.',
    color: 'text-orange-500'
  },
  {
    icon: Globe2,
    title: 'Visa Assistance',
    description: 'Expert guidance through the entire visa application and interview process.',
    color: 'text-red-500'
  },
  {
    icon: Users,
    title: 'Student Community',
    description: 'Join thousands of students and connect with peers studying in your dream country.',
    color: 'text-pink-500'
  },
  {
    icon: Award,
    title: 'Scholarship Search',
    description: 'Discover and apply for scholarships that match your academic profile.',
    color: 'text-yellow-500'
  },
  {
    icon: TrendingUp,
    title: 'Career Services',
    description: 'Post-study work guidance and career counseling for international opportunities.',
    color: 'text-cyan-500'
  }
];

export default function Features(){
  return <section className="pub-wrap">
    <h2>Why Choose Fly Masters</h2>
    <p>Comprehensive support at every step of your study abroad journey</p>
    <div className="pub-features">
      {features.map(({icon:Icon,title,description})=><article key={title} className="pub-panel">
        <Icon aria-hidden/><h3>{title}</h3><p>{description}</p>
      </article>)}
    </div>
    <ul className="pub-metrics">{['98% Success Rate','50K+ Students Guided','1K+ Universities','30+ Countries'].map(text=><li key={text}>{text}</li>)}</ul>
  </section>
}
