import React, { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  locale?: boolean;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  locale = true,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState<number>(value);
  const prevRef = useRef<number>(value);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    if (startVal === endVal) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      prevRef.current = endVal;
      setDisplay(endVal);
      return;
    }

    const duration = 520;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      setDisplay(current);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = endVal;
        setDisplay(endVal);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  const rounded =
    decimals > 0 ? Number(display.toFixed(decimals)) : Math.round(display);
  const formatted = locale
    ? rounded.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : decimals > 0
      ? rounded.toFixed(decimals)
      : String(rounded);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

interface AnimatedCircularRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  startColor?: string;
  endColor?: string;
  trackClassName?: string;
  children?: React.ReactNode;
}

export function AnimatedCircularRing({
  percentage,
  size = 128,
  strokeWidth = 10,
  startColor = '#38BDF8',
  endColor = '#8B5CF6',
  trackClassName = 'stroke-zinc-200 dark:stroke-white/[0.08]',
  children,
}: AnimatedCircularRingProps) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className={trackClassName}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          style={{
            filter: `drop-shadow(0 0 8px ${startColor}66)`,
          }}
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          {children}
        </div>
      )}
    </div>
  );
}

interface AnimatedProgressBarProps {
  percentage: number;
  heightClass?: string;
  barStyle?: React.CSSProperties;
  barClassName?: string;
}

export function AnimatedProgressBar({
  percentage,
  heightClass = 'h-2',
  barStyle,
  barClassName = 'bg-gradient-to-r from-[#38BDF8] via-[#6366F1] to-[#8B5CF6]',
}: AnimatedProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, percentage));

  return (
    <div
      className={`w-full ${heightClass} bg-zinc-200/80 dark:bg-white/[0.07] rounded-full overflow-hidden`}
    >
      <motion.div
        className={`h-full rounded-full ${barClassName}`}
        style={barStyle}
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

interface HulyDotsLoaderProps {
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function HulyDotsLoader({ label, size = 'sm', className = '' }: HulyDotsLoaderProps) {
  const dotDim = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5';
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className={`huly-dot rounded-full bg-orange-400 ${dotDim}`} />
        <span className={`huly-dot rounded-full bg-amber-400 ${dotDim}`} />
        <span className={`huly-dot rounded-full bg-orange-500 ${dotDim}`} />
      </span>
      {label && <span>{label}</span>}
    </span>
  );
}
