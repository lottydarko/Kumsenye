import { useState } from 'react';
import { Box, Clock } from 'lucide-react';
import type { CastHead } from '../types/kumsenye';

interface HeadPortraitProps {
  head: CastHead;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Renders a premade cast reference plate with strict zero-broken-image fallback.
 * Never renders procedural/primitive cartoon faces — obeys Kumsenye's premade-heads law.
 */
export function HeadPortrait({ head, className = '', size = 'md' }: HeadPortraitProps) {
  const [failed, setFailed] = useState(false);

  const initials = head.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase();

  if (head.portraitUrl && !failed) {
    return (
      <div
        className={`relative overflow-hidden bg-[#181a1e] border border-white/10 ${className}`}
      >
        <img
          src={head.portraitUrl}
          alt={`${head.name} premade studio reference plate`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      </div>
    );
  }

  // Honest typographic catalog card for morph statues and queued portraits (never a fake face).
  const isQueued = head.kind === 'queued-portrait';
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden border border-white/10 ${
        isQueued
          ? 'bg-gradient-to-br from-[#1b1d22] to-[#131418]'
          : 'bg-gradient-to-br from-[#20232a] to-[#15171c]'
      } ${className}`}
    >
      <div className="flex flex-col items-center gap-1.5 text-center px-3">
        {isQueued ? (
          <Clock className={size === 'sm' ? 'h-4 w-4 text-[#707784]' : 'h-5 w-5 text-[#a1a7b3]'} />
        ) : (
          <Box className={size === 'sm' ? 'h-4 w-4 text-[#a1a7b3]' : 'h-5 w-5 text-[#e09f3e]'} />
        )}
        <span
          className={`font-display font-semibold tracking-tight text-[#eceef0] ${
            size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-xl' : 'text-sm'
          }`}
        >
          {initials}
        </span>
        {size !== 'sm' && (
          <span className="text-[11px] text-[#707784] leading-tight">
            {isQueued ? 'Hunyuan3D queued' : 'GLB morph head'}
          </span>
        )}
      </div>
    </div>
  );
}
