import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Bot, Send, Trash2, User } from 'lucide-react';
import { HulyDotsLoader } from '../components/motion/AnimatedPrimitives';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/ToastProvider';
import { sendNutritionChat } from '../services/geminiService';
import { round1 } from '../services/nutritionEngine';
import { FormattedMessage } from '../components/chat/FormattedMessage';
import {
  ChatMessage,
  DailyTotals,
  NutrientGapItem,
  NutritionTargets,
  UserProfile,
} from '../types/nutrition';

interface ChatbotViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  todayTotals: DailyTotals;
  nutrientGaps: NutrientGapItem[];
  messages: ChatMessage[];
  onUpdateMessages: (messages: ChatMessage[]) => void;
}

const QUICK_PROMPTS = [
  'What should I eat to boost iron today?',
  'Suggest a high-protein vegetarian breakfast',
  'Is dosa suitable for my goal?',
  'Plan a safe dinner using my remaining macros',
];

export function ChatbotView({
  profile,
  targets,
  todayTotals,
  nutrientGaps,
  messages,
  onUpdateMessages,
}: ChatbotViewProps) {
  const { toast } = useToast();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const remainingCalories = Math.max(0, targets.calories - todayTotals.calories);
  const remainingProtein = Math.max(0, round1(targets.proteinG - todayTotals.proteinG));
  const activeGaps = nutrientGaps
    .filter((g) => g.status === 'Dietary Intake Gap')
    .map((g) => g.label);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError('');
    const userMsg: ChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    onUpdateMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const reply = await sendNutritionChat({
        messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        profile,
        targets,
        todayTotals,
        nutrientGaps,
      });

      const assistantMsg: ChatMessage = {
        id: `msg_a_${Date.now()}`,
        role: 'assistant',
        text: reply,
        timestamp: new Date().toISOString(),
      };
      onUpdateMessages([...nextHistory, assistantMsg]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach AI Nutrition Coach.';
      setError(msg);
      toast({ title: 'Coach unavailable', description: msg, variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const performClear = () => {
    onUpdateMessages([
      {
        id: `msg_reset_${Date.now()}`,
        role: 'assistant',
        text: `Conversation cleared. I'm synced with your ${profile.dietaryPreference} ${profile.fitnessGoal} profile and today's remaining ${remainingCalories} kcal / ${remainingProtein}g protein. How can I help?`,
        timestamp: new Date().toISOString(),
      },
    ]);
    setConfirmClear(false);
    toast({ title: 'Chat history cleared', variant: 'info' });
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-11.5rem)] min-h-[540px] saas-card saas-card-static rounded-2xl overflow-hidden">
      {/* Live Injected Context Header */}
      <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/75 dark:bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-display font-semibold text-sm text-zinc-900 dark:text-white">
            Context-Aware AI Nutrition Coach
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
            {profile.dietaryPreference} · {profile.fitnessGoal} · Left: {remainingCalories} kcal &amp;{' '}
            {remainingProtein}g protein
            {profile.allergies.length > 0 ? ` · Avoid: ${profile.allergies.join(', ')}` : ''}
            {activeGaps.length > 0 ? ` · Gaps: ${activeGaps.slice(0, 3).join(', ')}` : ''}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmClear(true)}
          className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-center shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Reset Chat</span>
        </button>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-transparent">
        {messages.length === 0 && (
          <div className="text-center py-10 max-w-md mx-auto">
            <div className="w-11 h-11 rounded-2xl bg-[#B5E48C]/15 border border-[#B5E48C]/35 shadow-[0_0_24px_-6px_rgba(181,228,140,0.35)] flex items-center justify-center mx-auto mb-3">
              <Bot className="w-5 h-5 text-[#2E5813] dark:text-[#B5E48C]" />
            </div>
            <div className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">
              Ask about meals, portions, or intake gaps
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Every reply incorporates your saved profile, allergies, remaining calories/protein, and today&apos;s nutrient gaps.
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
            >
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  isUser
                    ? 'bg-gradient-to-br from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] text-[#14200D] shadow-[0_0_16px_-4px_rgba(181,228,140,0.5)]'
                    : 'bg-[#B5E48C]/15 border border-[#B5E48C]/30 text-[#2E5813] dark:text-[#B5E48C]'
                }`}
              >
                {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              <div className={`max-w-[82%] sm:max-w-[74%] space-y-1 ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? 'bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] text-[#14200D] font-medium shadow-[0_4px_18px_-6px_rgba(181,228,140,0.45)] whitespace-pre-wrap'
                      : 'bg-zinc-50/90 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] text-zinc-800 dark:text-zinc-200 shadow-sm'
                  }`}
                >
                  <FormattedMessage text={msg.text} isUser={isUser} />
                </div>
                <div
                  className={`text-[10px] text-zinc-500 font-mono px-1 ${
                    isUser ? 'text-right' : 'text-left'
                  }`}
                >
                  {formatTime(msg.timestamp)}
                </div>
              </div>
            </motion.div>
          );
        })}

        {sending && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#B5E48C]/15 border border-[#B5E48C]/30 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C]" />
            </div>
            <div className="rounded-2xl px-4 py-3 bg-zinc-50/90 dark:bg-white/[0.04] border border-[#B5E48C]/25 text-xs text-zinc-600 dark:text-[#D8F3B0]">
              <HulyDotsLoader label="Analyzing your profile, allergies, and remaining macros..." />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Quick Prompts & Composer */}
      <div className="p-4 border-t border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/75 dark:bg-white/[0.02] space-y-3">
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => sendMessage(q)}
              className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-medium"
            >
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a personalized nutrition question..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-[#0E0C10] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#B5E48C]/35 focus:border-[#B5E48C]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="btn-huly-primary px-4 py-2.5 rounded-xl disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>

        <div className="text-[11px] text-zinc-500">
          Provides whole-food dietary guidance only. Never diagnoses medical conditions or prescribes supplements.
        </div>
      </div>

      <ConfirmModal
        open={confirmClear}
        title="Reset conversation history?"
        description="This clears your saved AI Nutrition Coach messages. Your profile and daily food logs will not be affected."
        confirmLabel="Reset Chat"
        tone="danger"
        onConfirm={performClear}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
