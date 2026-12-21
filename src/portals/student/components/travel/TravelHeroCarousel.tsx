import {publicImage} from '@shared/publicMedia';
import slide5 from '@student/public/travel-5.jpg';
import slide4 from '@student/public/travel-4.jpg';
import slide3 from '@student/public/travel-3.jpg';
import slide2 from '@student/public/travel-2.png';
import slide1 from '@student/public/travel-1.jpg';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@student/components/ui/button';

interface CarouselSlide {
  id: number;
  title: string;
  subtitle: string;
  image: string;
  category: string;
}

const slides: CarouselSlide[] = [
  {
    id: 1,
    title: 'Tropical Paradise Awaits',
    subtitle: 'Explore pristine beaches and crystal-clear waters',
    image: slide1,
    category: 'Beaches'
  },
  {
    id: 2,
    title: 'Sacred Temple Tours',
    subtitle: 'Discover spiritual destinations and ancient heritage',
    image: slide2,
    category: 'Temples'
  },
  {
    id: 3,
    title: 'Adventure Awaits',
    subtitle: 'Trek through mountains and experience thrilling adventures',
    image: slide3,
    category: 'Adventure'
  },
  {
    id: 4,
    title: 'Corporate Excellence',
    subtitle: 'Professional travel solutions for your business needs',
    image: slide4,
    category: 'Corporate'
  },
  {
    id: 5,
    title: 'Holiday Escapes',
    subtitle: 'Create unforgettable memories with your loved ones',
    image: slide5,
    category: 'Holidays'
  }
];

export default function TravelHeroCarousel() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setDirection(1);
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  const slideVariants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 1000 : -1000,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      x: direction < 0 ? 1000 : -1000,
      opacity: 0,
    }),
  };

  const handlePrev = () => {
    setDirection(-1);
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = () => {
    setDirection(1);
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  return (
    <div className="relative w-full h-[60vh] md:h-[70vh] overflow-hidden rounded-3xl bg-muted/20">
      <AnimatePresence initial={false} custom={direction}>
        <motion.div
          key={currentIndex}
          custom={direction}
          variants={slideVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            x: { type: 'spring', stiffness: 300, damping: 30 },
            opacity: { duration: 0.5 },
          }}
          className="absolute inset-0"
        >
          {/* Image */}
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${publicImage(slides[currentIndex].image)})` }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/50 to-transparent" />
          </div>

          {/* Content */}
          <div className="absolute inset-0 flex flex-col justify-end px-6 pb-16 md:px-16">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <div className="inline-block px-4 py-2 rounded-full bg-primary/20 backdrop-blur-sm border border-primary/30 mb-4">
                <span className="text-primary font-semibold text-sm">{slides[currentIndex].category}</span>
              </div>
              <h2 className="text-4xl md:text-6xl font-bold text-foreground mb-4">
                {slides[currentIndex].title}
              </h2>
              <p className="text-lg md:text-xl text-muted-foreground max-w-2xl">
                {slides[currentIndex].subtitle}
              </p>
            </motion.div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Navigation Buttons */}
      <div className="absolute inset-y-0 left-4 right-4 flex items-center justify-between pointer-events-none">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Previous destination" onClick={handlePrev}
          className="pointer-events-auto rounded-full bg-card/80 backdrop-blur-sm hover:bg-card shadow-lg"
        >
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Next destination" onClick={handleNext}
          className="pointer-events-auto rounded-full bg-card/80 backdrop-blur-sm hover:bg-card shadow-lg"
        >
          <ChevronRight className="h-6 w-6" />
        </Button>
      </div>

      {/* Dots Indicator */}
      <div className="absolute bottom-1 left-1/2 transform -translate-x-1/2 flex gap-2">
        {slides.map((_, index) => (
          <button
            aria-label={"Show destination "+(index+1)} key={index}
            onClick={() => {
              setDirection(index > currentIndex ? 1 : -1);
              setCurrentIndex(index);
            }}
            className={`min-w-12 min-h-12 grid place-items-center rounded-full transition-all ${
              index === currentIndex
                ? 'bg-primary'
                : 'bg-muted-foreground/30 hover:bg-muted-foreground/50'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
