import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clsx } from 'clsx';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Tracks continuous window scroll progress (0..1) and scroll direction for subtle
 * scroll-linked parallax and perspective transitions that respond bi-directionally
 * as the user scrolls up and down.
 */
export function useScrollMetrics() {
  const [metrics, setMetrics] = useState({ scrollY: 0, progress: 0, scrolled: false });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      setMetrics({
        scrollY: y,
        progress: Math.min(1, Math.max(0, y / maxScroll)),
        scrolled: y > 16,
      });
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return metrics;
}

/**
 * Tracks how far a showcase frame has scrolled into view (0 = entering bottom, 1 = centered/settled)
 * so scrolling up and down smoothly reverses scale & elevation in real time.
 */
export function useElementScrollProgress<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [ratio, setRatio] = useState(1);

  useEffect(() => {
    if (typeof window === 'undefined' || prefersReducedMotion()) {
      setRatio(1);
      return;
    }

    let rafId = 0;
    const measure = () => {
      rafId = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      // 0 when top is at 95% of viewport; 1 when top reaches 42% of viewport
      const start = vh * 0.95;
      const end = vh * 0.40;
      const raw = (start - rect.top) / Math.max(1, start - end);
      setRatio(Math.min(1, Math.max(0, raw)));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(measure);
      }
    };

    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return { ref, ratio };
}

/**
 * Bi-directional IntersectionObserver reveal wrapper that smoothly transitions
 * elements in when scrolled into view and subtly settles back when scrolled out.
 */
export function ScrollReveal({
  children,
  className,
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => prefersReducedMotion());

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setVisible(entry.isIntersecting || entry.boundingClientRect.top < 0);
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={clsx(
        'transition-all duration-500 ease-out will-change-transform',
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5',
        className,
      )}
    >
      {children}
    </div>
  );
}
