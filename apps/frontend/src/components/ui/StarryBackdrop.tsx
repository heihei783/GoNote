const STARS = [
  { left: '8%', top: '12%', size: 4, delay: '0s', dur: '3.2s' },
  { left: '19%', top: '26%', size: 3, delay: '0.8s', dur: '4.1s' },
  { left: '31%', top: '9%', size: 5, delay: '1.4s', dur: '3.6s' },
  { left: '46%', top: '18%', size: 3, delay: '0.3s', dur: '4.5s' },
  { left: '62%', top: '11%', size: 4, delay: '1.9s', dur: '3.4s' },
  { left: '74%', top: '24%', size: 5, delay: '0.6s', dur: '3.9s' },
  { left: '87%', top: '14%', size: 3, delay: '2.1s', dur: '4.2s' },
  { left: '14%', top: '54%', size: 4, delay: '1.1s', dur: '3.8s' },
  { left: '53%', top: '42%', size: 3, delay: '1.7s', dur: '4.6s' },
  { left: '82%', top: '49%', size: 4, delay: '0.4s', dur: '3.5s' },
];

const PETALS = [
  { left: '12%', bottom: '12%', color: 'text-amber-300/60 dark:text-amber-300/70', delay: '0s' },
  { left: '28%', bottom: '8%', color: 'text-sky-400/50 dark:text-sky-300/65', delay: '1.5s' },
  { left: '68%', bottom: '10%', color: 'text-violet-400/50 dark:text-amber-200/65', delay: '0.8s' },
  { left: '85%', bottom: '15%', color: 'text-amber-400/50 dark:text-cyan-300/65', delay: '2.2s' },
];

/**
 * Pure-CSS animated starry sky & floating star-flowers layer.
 * Zero external network images, 100% offline-ready.
 */
export function StarryBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden z-0">
      {/* Twinkling stars (night) / sunlit sparkles (day) */}
      {STARS.map((s, idx) => (
        <span
          key={idx}
          className="absolute rounded-full bg-amber-300/70 dark:bg-white anime-twinkle"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            animationDelay: s.delay,
            animationDuration: s.dur,
            boxShadow: '0 0 8px rgba(253, 224, 71, 0.7)',
          }}
        />
      ))}

      {/* Gentle shooting star streak in dark mode */}
      <span className="hidden dark:block absolute top-[14%] left-[15%] h-[2px] w-24 rounded-full bg-gradient-to-r from-transparent via-amber-200 to-white opacity-0 anime-shooting-star" />

      {/* Cute floating 4-point star-flowers near the bottom meadow */}
      {PETALS.map((p, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className={`absolute h-5 w-5 anime-float ${p.color}`}
          style={{ left: p.left, bottom: p.bottom, animationDelay: p.delay }}
          fill="currentColor"
        >
          <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z" />
        </svg>
      ))}
    </div>
  );
}
