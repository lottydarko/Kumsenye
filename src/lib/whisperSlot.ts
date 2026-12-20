import type { WhisperTranscript, WhisperWord } from '../types/danceBrain';
import { KUMSENYE_FPS } from '../types/kumsenye';

/**
 * Addendum 3 — §12 WHISPER PLUG-IN SLOT:
 * Accepts `{ words: [{ w, t0, t1 }] }` transcripts (JSON file or paste), validates timings,
 * extracts speech phrase breaks (>= 0.28 s silence between words) to feed Amendment 21 Breath
 * inhale cues, and provides frame-rate-locked jaw articulation amplitude hints.
 */
export function parseWhisperTranscriptJson(
  rawText: string,
  sourceName = 'whisper-transcript.json'
): WhisperTranscript {
  const parsed = JSON.parse(rawText) as {
    words?: Array<{ w?: unknown; word?: unknown; t0?: unknown; start?: unknown; t1?: unknown; end?: unknown }>;
  };
  if (!parsed || !Array.isArray(parsed.words)) {
    throw new Error('Expected JSON with { "words": [{ "w": string, "t0": number, "t1": number }] }.');
  }

  const words: WhisperWord[] = [];
  for (const item of parsed.words) {
    if (!item || typeof item !== 'object') continue;
    const text = String(item.w ?? item.word ?? '').trim();
    const t0 = Number(item.t0 ?? item.start);
    const t1 = Number(item.t1 ?? item.end);
    if (!text || !Number.isFinite(t0) || !Number.isFinite(t1) || t1 < t0) continue;
    words.push({ w: text, t0: Math.max(0, t0), t1: Math.max(t0, t1) });
  }

  words.sort((a, b) => a.t0 - b.t0);
  if (words.length === 0) {
    throw new Error('No valid timed words found in Whisper JSON.');
  }

  const phraseBreaksSec: number[] = [];
  for (let i = 1; i < words.length; i += 1) {
    const gap = words[i].t0 - words[i - 1].t1;
    if (gap >= 0.28) {
      // Midpoint of silence pause triggers phrase-boundary breath inhale
      phraseBreaksSec.push(Math.round(((words[i - 1].t1 + words[i].t0) * 0.5) * 100) / 100);
    }
  }

  const durationSec = Math.max(...words.map((w) => w.t1));
  return {
    words,
    durationSec,
    phraseBreaksSec,
    sourceName,
  };
}

/**
 * Samples aligned word & jaw syllable modulation at a given clip timestamp (seconds).
 * Drives natural mouth articulation bursts only where spoken words occur in the transcript.
 */
export function sampleWhisperAtTime(
  transcript: WhisperTranscript | null | undefined,
  timeSec: number
): { activeWord: string | null; jawModulation: number; nearPhraseBreak: boolean } {
  if (!transcript || transcript.words.length === 0) {
    return { activeWord: null, jawModulation: 0, nearPhraseBreak: false };
  }
  const nearPhraseBreak = transcript.phraseBreaksSec.some(
    (b) => Math.abs(timeSec - b) <= 0.16
  );

  const w = transcript.words.find((item) => timeSec >= item.t0 && timeSec <= item.t1);
  if (!w) {
    return { activeWord: null, jawModulation: 0, nearPhraseBreak };
  }

  const span = Math.max(0.06, w.t1 - w.t0);
  const progress = Math.max(0, Math.min(1, (timeSec - w.t0) / span));
  const syllableCount = Math.max(1, Math.min(4, Math.ceil(w.w.replace(/[^a-z]/gi, '').length / 3)));
  const pulse = Math.abs(Math.sin(progress * Math.PI * syllableCount));
  return {
    activeWord: w.w,
    jawModulation: Math.round((0.18 + pulse * 0.42) * 100) / 100,
    nearPhraseBreak,
  };
}

/** Aligns transcript words onto 24 fps frame indices for timeline captions/export. */
export function alignWhisperToFrames(
  transcript: WhisperTranscript,
  totalFrames: number
): Array<{ frameIndex: number; word: string; jawHint: number }> {
  const out: Array<{ frameIndex: number; word: string; jawHint: number }> = [];
  for (let f = 0; f < totalFrames; f += 1) {
    const t = f / KUMSENYE_FPS;
    const hit = sampleWhisperAtTime(transcript, t);
    if (hit.activeWord) {
      out.push({ frameIndex: f, word: hit.activeWord, jawHint: hit.jawModulation });
    }
  }
  return out;
}
