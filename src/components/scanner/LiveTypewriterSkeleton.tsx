import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, ShieldCheck } from 'lucide-react';

interface TypewriterRowProps {
  label: string;
  unit?: string;
  delayMs?: number;
}

function TypewriterMacroRow({ label, unit, delayMs = 0 }: TypewriterRowProps) {
  const [displayedText, setDisplayedText] = useState('');
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    let timeoutId: NodeJS.Timeout;
    let intervalId: NodeJS.Timeout;

    timeoutId = setTimeout(() => {
      let index = 0;
      intervalId = setInterval(() => {
        index++;
        setDisplayedText(label.slice(0, index));
        if (index >= label.length) {
          clearInterval(intervalId);
          setComplete(true);
        }
      }, 25);
    }, delayMs);

    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [label, delayMs]);

  return (
    <div className="flex flex-col justify-center p-2.5 rounded-xl bg-zinc-100/70 dark:bg-white/[0.03] border border-zinc-200/60 dark:border-white/[0.06] transition-all">
      <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center min-h-[16px]">
        {displayedText}
        {!complete && (
          <span className="inline-block w-1 h-3 ml-0.5 bg-orange-500/80 dark:bg-amber-400/80 animate-pulse" />
        )}
      </span>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-orange-600 dark:text-amber-300">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500/70 dark:bg-amber-400/70 animate-ping" />
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500/80 dark:bg-amber-400/80 animate-pulse delay-75" />
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500/90 dark:bg-amber-400/90 animate-pulse delay-150" />
        </span>
        {unit && <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono">{unit}</span>}
      </div>
    </div>
  );
}

export function LiveTypewriterSkeleton() {
  const [headerText, setHeaderText] = useState('');

  useEffect(() => {
    const fullText = 'AI Vision analyzing meal components...';
    let idx = 0;
    const interval = setInterval(() => {
      idx++;
      setHeaderText(fullText.slice(0, idx));
      if (idx >= fullText.length) {
        clearInterval(interval);
      }
    }, 28);
    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.25 }}
      className="space-y-4 py-1"
    >
      {/* Top Status Header with typewriter heading */}
      <div className="p-4 rounded-2xl bg-zinc-50/90 dark:bg-white/[0.03] border border-orange-400/25 dark:border-amber-400/20 shadow-[0_4px_20px_-8px_rgba(253,186,116,0.25)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-orange-500/10 dark:bg-amber-400/10 border border-orange-500/25 flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-orange-600 dark:text-amber-300 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
            <div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 flex items-center">
                <span>{headerText}</span>
                <span className="inline-block w-1 h-3.5 ml-1 bg-orange-500 dark:bg-amber-400 animate-pulse" />
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Parsing visual density, regional ingredients & portion estimates
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/10 dark:bg-amber-400/10 border border-orange-400/25 text-[10px] font-medium text-orange-700 dark:text-amber-300">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 dark:bg-amber-400 animate-ping" />
            <span>Fast Stream</span>
          </div>
        </div>

        {/* Glowing Scan Progress Bar */}
        <div className="mt-3.5 w-full h-1 rounded-full bg-zinc-200/80 dark:bg-white/[0.08] overflow-hidden relative">
          <div className="ai-scan-progress-bar absolute inset-y-0 w-2/5 rounded-full bg-gradient-to-r from-transparent via-orange-400 to-amber-300 shadow-[0_0_12px_rgba(253,186,116,0.85)]" />
        </div>
      </div>

      {/* Simulated Recognized Dish 1 with Staged Typing Macro Rows */}
      <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/60 dark:bg-white/[0.02] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/60 dark:border-white/[0.06]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Dish 01: Identifying item...
            </span>
            <span className="inline-block w-1 h-3 bg-orange-400 animate-pulse" />
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            Est. Portion: <span className="text-orange-600 dark:text-amber-300">··· g</span>
          </span>
        </div>

        {/* 5-Column Typewriter Macro Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <TypewriterMacroRow label="Calories" unit="kcal" delayMs={50} />
          <TypewriterMacroRow label="Protein" unit="g" delayMs={120} />
          <TypewriterMacroRow label="Carbohydrates" unit="g" delayMs={190} />
          <TypewriterMacroRow label="Healthy Fats" unit="g" delayMs={260} />
          <TypewriterMacroRow label="Dietary Fiber" unit="g" delayMs={330} />
        </div>
      </div>

      {/* Simulated Recognized Dish 2 (Accompaniment / Secondary component) */}
      <div className="p-4 rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/60 dark:bg-white/[0.02] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-zinc-200/60 dark:border-white/[0.06]">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              Dish 02: Detecting side or curry...
            </span>
            <span className="inline-block w-1 h-3 bg-orange-400 animate-pulse" />
          </div>
          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
            Est. Portion: <span className="text-orange-600 dark:text-amber-300">··· g</span>
          </span>
        </div>

        {/* 5-Column Typewriter Macro Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <TypewriterMacroRow label="Calories" unit="kcal" delayMs={200} />
          <TypewriterMacroRow label="Protein" unit="g" delayMs={280} />
          <TypewriterMacroRow label="Carbohydrates" unit="g" delayMs={360} />
          <TypewriterMacroRow label="Healthy Fats" unit="g" delayMs={440} />
          <TypewriterMacroRow label="Dietary Fiber" unit="g" delayMs={520} />
        </div>
      </div>

      {/* Allergen Guardrail Verification Live Check */}
      <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/[0.06] border border-amber-500/20 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
          <ShieldCheck className="w-3.5 h-3.5 text-orange-600 dark:text-amber-400 shrink-0" />
          <span>Cross-referencing active user allergy guardrails...</span>
        </div>
        <span className="font-mono text-[11px] text-orange-600 dark:text-amber-300">···</span>
      </div>
    </motion.div>
  );
}
