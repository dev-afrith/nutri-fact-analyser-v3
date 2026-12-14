import React from 'react';

interface CinematicBackdropProps {
  variant?: 'hero' | 'dashboard';
}

const HERO_PARTICLES = [
  { left: '46%', top: '72%', size: 2.5, dur: '6.5s', delay: '0s', px: '12px' },
  { left: '53%', top: '65%', size: 3, dur: '7.2s', delay: '0.8s', px: '-14px' },
  { left: '49%', top: '82%', size: 2, dur: '5.8s', delay: '1.5s', px: '8px' },
  { left: '42%', top: '58%', size: 2.5, dur: '8.4s', delay: '0.4s', px: '-10px' },
  { left: '57%', top: '76%', size: 2, dur: '6.9s', delay: '2.1s', px: '16px' },
  { left: '51%', top: '48%', size: 3, dur: '7.6s', delay: '1.1s', px: '-8px' },
  { left: '38%', top: '68%', size: 2, dur: '9.2s', delay: '2.8s', px: '10px' },
  { left: '62%', top: '62%', size: 2.5, dur: '8.1s', delay: '0.6s', px: '-12px' },
  { left: '48%', top: '34%', size: 2, dur: '6.4s', delay: '3.2s', px: '6px' },
  { left: '54%', top: '42%', size: 2.5, dur: '7.8s', delay: '1.9s', px: '-16px' },
  { left: '31%', top: '78%', size: 2, dur: '9.6s', delay: '1.4s', px: '14px' },
  { left: '68%', top: '74%', size: 2, dur: '8.9s', delay: '2.5s', px: '-14px' },
];

const DASHBOARD_PARTICLES = [
  { left: '18%', top: '32%', size: 2, dur: '9.5s', delay: '0s', px: '10px' },
  { left: '34%', top: '74%', size: 2, dur: '11s', delay: '2s', px: '-12px' },
  { left: '58%', top: '26%', size: 2.5, dur: '10s', delay: '1.2s', px: '14px' },
  { left: '76%', top: '62%', size: 2, dur: '12s', delay: '3.4s', px: '-10px' },
  { left: '86%', top: '28%', size: 2, dur: '9.8s', delay: '0.6s', px: '-16px' },
  { left: '24%', top: '86%', size: 2, dur: '10.6s', delay: '4.1s', px: '8px' },
  { left: '66%', top: '82%', size: 2.5, dur: '11.4s', delay: '2.6s', px: '12px' },
  { left: '46%', top: '44%', size: 1.5, dur: '8.8s', delay: '1.7s', px: '-8px' },
];

export function CinematicBackdrop({ variant = 'dashboard' }: CinematicBackdropProps) {
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      >
        {/* Soft Warm Atmospheric Edge Glows */}
        <div
          className="huly-orb-1 absolute -top-24 -left-24 w-[480px] h-[480px] rounded-full opacity-25 dark:opacity-35 blur-[120px]"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 146, 60, 0.35) 0%, rgba(254, 215, 170, 0.15) 50%, transparent 70%)',
          }}
        />
        <div
          className="huly-orb-2 absolute top-1/4 -right-24 w-[500px] h-[500px] rounded-full opacity-20 dark:opacity-30 blur-[130px]"
          style={{
            background:
              'radial-gradient(circle, rgba(255, 138, 101, 0.3) 0%, rgba(253, 186, 116, 0.15) 52%, transparent 72%)',
          }}
        />

        {/* Warm Organic Amber & Creamy Orange Center Glow */}
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[640px] max-w-full">
          {/* Wide Soft Creamy Halo */}
          <div
            className="absolute -top-12 bottom-0 left-1/2 -translate-x-1/2 w-[480px] blur-[90px] opacity-25 dark:opacity-40"
            style={{
              background:
                'linear-gradient(180deg, rgba(251, 146, 60, 0.35) 0%, rgba(253, 186, 116, 0.25) 40%, rgba(255, 138, 101, 0.15) 75%, transparent 100%)',
            }}
          />
          {/* Horizon Base Warm Bloom */}
          <div
            className="absolute bottom-8 left-1/2 -translate-x-1/2 w-[560px] h-[180px] rounded-full blur-[75px] opacity-20 dark:opacity-45"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(251, 146, 60, 0.4) 0%, rgba(254, 215, 170, 0.2) 45%, transparent 72%)',
            }}
          />
        </div>

        {/* Subtle Architectural Grid Veil */}
        <div
          className="absolute inset-0 opacity-[0.035] dark:opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(249, 115, 22, 0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(249, 115, 22, 0.4) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(ellipse 70% 65% at 50% 35%, black 20%, transparent 100%)',
          }}
        />

        {/* Warm Floating Embers */}
        {HERO_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="huly-particle absolute rounded-full bg-amber-400 dark:bg-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.85)]"
            style={
              {
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                '--dur': p.dur,
                '--delay': p.delay,
                '--px': p.px,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden select-none z-0"
    >
      {/* Top Center Subtle Warm Ambient Spill */}
      <div
        className="absolute -top-36 left-1/2 -translate-x-1/2 w-[840px] h-[340px] rounded-full blur-[115px] opacity-15 dark:opacity-30"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(249, 115, 22, 0.45) 0%, rgba(245, 158, 11, 0.22) 45%, transparent 75%)',
        }}
      />

      {/* Slowly Drifting Warm Amber & Tangerine Orbs */}
      <div
        className="huly-orb-1 absolute top-[12%] -left-24 w-[460px] h-[460px] rounded-full blur-[130px] opacity-15 dark:opacity-25"
        style={{
          background:
            'radial-gradient(circle, rgba(249, 115, 22, 0.4) 0%, rgba(245, 158, 11, 0.15) 55%, transparent 75%)',
        }}
      />
      <div
        className="huly-orb-2 absolute bottom-[-10%] right-[-6%] w-[520px] h-[520px] rounded-full blur-[135px] opacity-15 dark:opacity-25"
        style={{
          background:
            'radial-gradient(circle, rgba(234, 88, 12, 0.4) 0%, rgba(251, 191, 36, 0.15) 55%, transparent 75%)',
        }}
      />

      {/* Ambient Floating Micro-Embers (Dark Mode Only) */}
      <div className="hidden dark:block">
        {DASHBOARD_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="huly-particle absolute rounded-full bg-amber-400/75 shadow-[0_0_6px_rgba(245,158,11,0.7)]"
            style={
              {
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                '--dur': p.dur,
                '--delay': p.delay,
                '--px': p.px,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
