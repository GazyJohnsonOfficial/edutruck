import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export interface CampusSlide {
  id: string;
  image: string;
  alt: string;
  location: string;
  quote: string;
  author: string;
  role: string;
}

export const CAMPUS_SLIDES: CampusSlide[] = [
  {
    id: 'academic-library',
    image: '/assets/images/academic_students_library_1797555136013.jpg',
    alt: 'Students collaborating in a sunlit modern academic library',
    location: 'School Library · Main Quad',
    quote:
      '“Attendance, assessments, report cards and fees finally live in one calm workspace that teachers and parents can actually rely on.”',
    author: 'Headteacher',
    role: 'Great Step Academy',
  },
  {
    id: 'lecture-hall',
    image: '/assets/images/campus_lecture_hall_1797555135905.jpg',
    alt: 'A grand school hall with warm lighting',
    location: 'Assembly Hall',
    quote:
      '“From morning register to end-of-term reports, every workflow is secure, auditable, and scoped to exactly the right people.”',
    author: 'School Administrator',
    role: 'Admin Office',
  },
  {
    id: 'science-lab',
    image: '/assets/images/university_science_lab_1797555135253.jpg',
    alt: 'Students working in a school science laboratory',
    location: 'Science Wing',
    quote:
      '“Parents get real-time updates by SMS and the parent app — no more chasing fee balances or attendance records by phone.”',
    author: 'Bursar',
    role: 'Finance Office',
  },
];

interface TestimonialCarouselProps {
  activeIndex: number;
  onSelect: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onPauseChange?: (paused: boolean) => void;
}

export function TestimonialCarousel({
  activeIndex,
  onSelect,
  onPrev,
  onNext,
  onPauseChange,
}: TestimonialCarouselProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const slide = CAMPUS_SLIDES[activeIndex] ?? CAMPUS_SLIDES[0];
  if (!slide) return null;

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#16211B] select-none"
      onMouseEnter={() => onPauseChange?.(true)}
      onMouseLeave={() => onPauseChange?.(false)}
      onFocusCapture={() => onPauseChange?.(true)}
      onBlurCapture={() => onPauseChange?.(false)}
    >
      {/* Crossfading full-bleed campus photography layers */}
      {CAMPUS_SLIDES.map((item, idx) => {
        const isActive = idx === activeIndex;
        return !failedImages[item.id] ? (
          <img
            key={item.id}
            src={item.image}
            alt={item.alt}
            aria-hidden={!isActive}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedImages((prev) => ({ ...prev, [item.id]: true }))
            }
            className={`absolute inset-0 w-full h-full object-cover object-center transition-all duration-700 ease-out ${
              isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03]'
            }`}
          />
        ) : (
          <div
            key={item.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 w-full h-full bg-gradient-to-br from-[#233329] via-[#2C3F33] to-[#162019] transition-opacity duration-700 ${
              isActive ? 'opacity-100' : 'opacity-0'
            }`}
          />
        );
      })}

      {/* Atmospheric rich academic gradient wash with dark emerald and deep navy tones */}
      <div
        className="absolute inset-0 bg-gradient-to-tr from-[#08120D]/92 via-[#112217]/55 to-[#1A2E22]/30 pointer-events-none"
        aria-hidden="true"
      />

      {/* Smooth right-edge blend into the pure white form column on desktop */}
      <div
        className="hidden md:block absolute inset-y-0 right-0 w-28 bg-gradient-to-l from-white via-white/50 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {/* Top scrim for campus location caption legibility */}
      <div
        className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {/* Bottom scrim for quote & attribution legibility */}
      <div
        className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#060D0A]/95 via-[#0A140F]/60 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {/* Top architectural caption + subtle slide bar indicators */}
      <div className="absolute top-4 sm:top-6 left-5 sm:left-10 md:left-12 right-5 sm:right-8 flex items-center justify-between gap-3 text-[11px] sm:text-[12px] text-white/95 tracking-[0.015em]">
        <span className="font-medium drop-shadow-sm truncate">{slide.location}</span>
        <div
          className="flex items-center gap-1.5 shrink-0"
          role="tablist"
          aria-label="Campus showcase slides"
        >
          {CAMPUS_SLIDES.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`View slide ${idx + 1}: ${item.location}`}
              onClick={() => onSelect(idx)}
              className={`h-[3px] rounded-full transition-all duration-300 cursor-pointer shadow-sm ${
                idx === activeIndex
                  ? 'w-7 bg-white'
                  : 'w-3 bg-white/40 hover:bg-white/70'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Quote & Navigation Controls */}
      <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:p-12 md:pl-12 lg:pl-16 text-white">
        <blockquote
          key={slide.id}
          className="font-editorial text-[15px] sm:text-[18px] lg:text-[21px] font-normal leading-[1.4] tracking-[-0.01em] text-white/95 indent-6 sm:indent-10 lg:indent-12 transition-opacity duration-500 drop-shadow-sm"
        >
          {slide.quote}
        </blockquote>

        <div className="mt-3.5 sm:mt-5 pt-3 sm:pt-4 border-t border-white/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12px] sm:text-[13px] text-white/90 min-w-0">
            <span className="font-medium truncate">{slide.author}</span>
            <span aria-hidden="true" className="text-white/60">
              ·
            </span>
            <span className="text-white/80 truncate">{slide.role}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous campus highlight"
              className="w-8 h-8 rounded-[6px] border border-white/30 bg-black/30 backdrop-blur-sm flex items-center justify-center text-white/90 hover:text-white hover:bg-white/20 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next campus highlight"
              className="w-8 h-8 rounded-[6px] border border-white/30 bg-black/30 backdrop-blur-sm flex items-center justify-center text-white/90 hover:text-white hover:bg-white/20 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
            >
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
