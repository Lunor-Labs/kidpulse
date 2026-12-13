'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { GIFT_CARD_MIN_GIFTS } from '@/lib/giftCard';
import { cn } from '@/lib/utils';

const SAMPLES = [
  { file: 'safari', label: 'Safari animals' },
  { file: 'race-cars', label: 'Race cars' },
  { file: 'princess', label: 'Princess crown and balloons' },
  { file: 'under-the-sea', label: 'Under the sea' },
  { file: 'little-goose', label: 'Little goose and flowers' },
  { file: 'pastel', label: 'Pastel clouds' },
];

const SLIDE_EVERY_MS = 3500;

const arrowClass =
  'absolute top-1/2 z-10 h-10 w-10 -translate-y-1/2 rounded-full bg-white/95 text-xl font-bold text-brand-indigo shadow-md transition-colors hover:bg-brand-indigo hover:text-white';

/** Sample thank-you cards, sliding by themselves until the customer takes over. */
export function GiftCardSamples() {
  const track = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [takenOver, setTakenOver] = useState(false);

  function slideTo(index: number) {
    const el = track.current;
    const slide = el?.children[index];
    if (!el || !(slide instanceof HTMLElement)) return;
    // Scrolls the row only; scrollIntoView would also move the page.
    const left = slide.offsetLeft - (el.clientWidth - slide.offsetWidth) / 2;
    el.scrollTo({ left, behavior: 'smooth' });
  }

  function choose(index: number) {
    setTakenOver(true);
    slideTo((index + SAMPLES.length) % SAMPLES.length);
  }

  function handleScroll() {
    const el = track.current;
    if (!el) return;
    const middle = el.scrollLeft + el.clientWidth / 2;
    const distances = Array.from(el.children, (slide) =>
      slide instanceof HTMLElement
        ? Math.abs(slide.offsetLeft + slide.offsetWidth / 2 - middle)
        : Infinity
    );
    setActive(distances.indexOf(Math.min(...distances)));
  }

  useEffect(() => {
    if (hovered || takenOver) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => slideTo((active + 1) % SAMPLES.length), SLIDE_EVERY_MS);
    return () => clearTimeout(timer);
  }, [active, hovered, takenOver]);

  return (
    <section aria-labelledby="gift-card-title" className="mb-5">
      <h2 id="gift-card-title" className="font-chewy text-[1.2rem] text-brand-indigo">
        Thank-you cards with {GIFT_CARD_MIN_GIFTS}+ gifts
      </h2>
      <p className="mb-2 text-[0.85rem] text-brand-ink-soft">
        {`Order ${GIFT_CARD_MIN_GIFTS} or more gifts and we'll design a thank-you card with your child's name and add one to every gift. Here are some we've made.`}
      </p>

      <div
        className="relative rounded-[18px] bg-brand-cream/60 py-4"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onTouchStart={() => setTakenOver(true)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
      >
        <ul
          ref={track}
          onScroll={handleScroll}
          className="relative flex snap-x snap-mandatory gap-2 overflow-x-auto px-[22%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {SAMPLES.map((sample, i) => (
            <li
              key={sample.file}
              className={cn(
                'relative aspect-[7/10] w-full shrink-0 snap-center overflow-hidden rounded-[14px] shadow-lg transition-all duration-500 motion-reduce:transition-none',
                i === active ? 'scale-100' : 'scale-[0.86] opacity-60'
              )}
            >
              <Image
                src={`/images/gift-cards/${sample.file}.webp`}
                alt={`Sample thank-you card: ${sample.label}`}
                fill
                sizes="280px"
                draggable={false}
                className="object-cover"
              />
            </li>
          ))}
        </ul>
        <button
          type="button"
          aria-label="Previous card"
          className={cn(arrowClass, 'left-2')}
          onClick={() => choose(active - 1)}
        >
          ‹
        </button>
        <button
          type="button"
          aria-label="Next card"
          className={cn(arrowClass, 'right-2')}
          onClick={() => choose(active + 1)}
        >
          ›
        </button>
        <div className="mt-3 flex justify-center">
          {SAMPLES.map((sample, i) => (
            <button
              key={sample.file}
              type="button"
              aria-label={`Show ${sample.label}`}
              aria-current={i === active}
              onClick={() => choose(i)}
              className="p-1.5"
            >
              <span
                className={cn(
                  'block h-2 rounded-full transition-all',
                  i === active ? 'w-5 bg-brand-indigo' : 'w-2 bg-brand-indigo/25'
                )}
              />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
