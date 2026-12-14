import { useState } from 'react';
import { Utensils } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ResilientImage({ src, alt, className = '', fallbackTitle }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-orange-500/[0.07] dark:bg-white/[0.03] text-[#71717A] dark:text-zinc-400 p-6 text-center ${className}`}
      >
        <Utensils className="w-8 h-8 text-orange-500/80 dark:text-amber-400/80 mb-2" />
        <span className="text-sm font-medium text-[#52525B] dark:text-zinc-300">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
