import { ChevronLeft, ChevronRight, Percent } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { parsePromoBanners } from "../utils/promos";

interface PromoScrollerProps {
  rawPromos?: string | null;
  onSelectCategory: (slug: string) => void;
}

export function PromoScroller({
  rawPromos,
  onSelectCategory,
}: PromoScrollerProps) {
  const promos = parsePromoBanners(rawPromos);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const scrollToSlide = useCallback(
    (index: number) => {
      const container = trackRef.current;
      if (!container) return;
      const cards = container.querySelectorAll<HTMLElement>(".fk-banner-card");
      const target = cards[index];
      if (!target) return;

      container.scrollTo({
        left: target.offsetLeft - container.offsetLeft,
        behavior: "smooth",
      });
      setActiveIndex(index);
    },
    []
  );

  const handleNext = useCallback(() => {
    const nextIdx = (activeIndex + 1) % promos.length;
    scrollToSlide(nextIdx);
  }, [activeIndex, promos.length, scrollToSlide]);

  const handlePrev = useCallback(() => {
    const prevIdx = (activeIndex - 1 + promos.length) % promos.length;
    scrollToSlide(prevIdx);
  }, [activeIndex, promos.length, scrollToSlide]);

  useEffect(() => {
    if (paused || promos.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % promos.length;
        const container = trackRef.current;
        const card = container?.querySelectorAll<HTMLElement>(".fk-banner-card")[
          next
        ];
        if (container && card) {
          container.scrollTo({
            left: card.offsetLeft - container.offsetLeft,
            behavior: "smooth",
          });
        }
        return next;
      });
    }, 3500);

    return () => window.clearInterval(timer);
  }, [paused, promos.length]);

  function handleManualScroll(): void {
    const container = trackRef.current;
    if (!container) return;
    const cards = Array.from(
      container.querySelectorAll<HTMLElement>(".fk-banner-card")
    );
    const scrollLeft = container.scrollLeft;
    let closestIdx = 0;
    let minDist = Number.POSITIVE_INFINITY;
    cards.forEach((card, i) => {
      const dist = Math.abs(card.offsetLeft - container.offsetLeft - scrollLeft);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = i;
      }
    });
    setActiveIndex(closestIdx);
  }

  return (
    <section
      className="fk-carousel-section"
      aria-label="Featured deals and offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="fk-carousel-wrap">
        <button
          type="button"
          className="fk-nav-arrow fk-nav-prev"
          onClick={handlePrev}
          aria-label="Previous offer"
        >
          <ChevronLeft size={20} />
        </button>

        <div
          ref={trackRef}
          className="fk-carousel-track"
          onScroll={handleManualScroll}
        >
          {promos.map((promo, index) => {
            const theme = promo.theme ?? "orange";
            return (
              <div
                key={`${promo.badge}-${index}`}
                role={promo.category ? "button" : undefined}
                tabIndex={promo.category ? 0 : undefined}
                className={`fk-banner-card fk-theme-${theme} ${
                  promo.category ? "fk-clickable" : ""
                }`}
                onClick={() => {
                  if (promo.category) {
                    onSelectCategory(promo.category);
                  }
                }}
                onKeyDown={(e) => {
                  if (promo.category && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onSelectCategory(promo.category);
                  }
                }}
              >
                <div className="fk-banner-left">
                  <span className="fk-offer-pill">
                    <Percent size={12} />
                    <span>{promo.badge}</span>
                  </span>
                  <h3 className="fk-banner-title">{promo.text}</h3>
                  {promo.subtitle && (
                    <p className="fk-banner-sub">{promo.subtitle}</p>
                  )}
                  {promo.offerStrip && (
                    <div className="fk-bank-strip">{promo.offerStrip}</div>
                  )}
                </div>

                {promo.imageUrl && (
                  <div className="fk-banner-art">
                    <img src={promo.imageUrl} alt={promo.text} />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="fk-nav-arrow fk-nav-next"
          onClick={handleNext}
          aria-label="Next offer"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <div className="fk-dots" role="tablist" aria-label="Deal slides">
        {promos.map((promo, index) => (
          <button
            key={`${promo.badge}-dot-${index}`}
            type="button"
            className={`fk-dot ${activeIndex === index ? "active" : ""}`}
            onClick={() => scrollToSlide(index)}
            aria-label={`Show deal ${index + 1}`}
            aria-selected={activeIndex === index}
          />
        ))}
      </div>
    </section>
  );
}
