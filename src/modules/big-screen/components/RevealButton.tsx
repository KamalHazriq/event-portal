'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';

import { playRevealChime, startRiser, unlockSound } from '@/modules/lucky-draw/sound';
import { serverReachable } from '@/lib/reachable';

import { podiumControl } from '../actions';
import type { PodiumStageKind } from '../logic';

type Kind = Exclude<PodiumStageKind, 'done'> | 'open';

// How long the projector takes over each stage (drum roll and all) before the next press.
/** A buzz where the device has one (Android phones and tablets; iPads have no vibration). */
function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // No vibration here.
  }
}

/** How long the button must be held. The ring's fill animation lasts the same. */
const HOLD_MS = 1500;

const SETTLE_MS: Record<Kind, number> = {
  open: 1500,
  rest: 2500,
  bronze: 4500,
  silver: 5000,
  gold: 9000,
};

/**
 * A glowing hexagon the VIP presses and holds (about 1.5 seconds, a ring
 * fills) to reveal the next stage of the podium. Letting go early cancels,
 * so a brush of the screen does nothing. Space or Enter held down works too.
 */
export function RevealButton({ kind, label, step }: { kind: Kind; label: string; step: number }) {
  const router = useRouter();
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  // The rising hum while the button is held.
  const hum = useRef<(() => void) | null>(null);
  const stopHum = () => {
    hum.current?.();
    hum.current = null;
  };
  // The hold is timed here, not by the ring's animation: a device set to
  // reduce motion shortens animations, and a quick tap must never reveal.
  const timer = useRef<number | null>(null);
  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      stopHum();
      clearTimer();
    },
    [],
  );

  // Follow Stage control: if someone presses there, this page catches up.
  useEffect(() => {
    if (holding || busy) return;
    // Only when the server answers, so a Wi-Fi drop never leaves the iPad on
    // the browser's "no connection" page.
    const t = window.setInterval(() => {
      void serverReachable().then((ok) => {
        if (ok) router.refresh();
      });
    }, 4000);
    return () => window.clearInterval(t);
  }, [holding, busy, router]);

  const fire = () => {
    clearTimer();
    stopHum();
    // Sound and buzz are extras: nothing they do can stop the reveal.
    try {
      playRevealChime();
    } catch {
      // No sound.
    }
    buzz([80, 60, 160]);
    setHolding(false);
    setBusy(true);
    const form = new FormData();
    form.set('action', kind === 'open' ? 'open' : 'next');
    setFailed(false);
    startTransition(async () => {
      // A dropped connection must never show an error page on stage: say so
      // quietly instead, and the VIP can hold again.
      try {
        await podiumControl(form);
      } catch {
        setFailed(true);
      }
    });
    window.setTimeout(() => {
      setBusy(false);
      void serverReachable().then((ok) => {
        if (ok) router.refresh();
      });
    }, SETTLE_MS[kind]);
  };

  const off = busy || pending;
  const start = () => {
    if (off || timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(fire, HOLD_MS);
    // The press itself turns the sound on (browsers need a touch first).
    try {
      unlockSound();
      stopHum();
      hum.current = startRiser(HOLD_MS / 1000);
    } catch {
      // No sound.
    }
    buzz(20);
  };
  const stop = () => {
    clearTimer();
    stopHum();
    setHolding(false);
  };

  return (
    <div className="flex flex-col items-center gap-6" key={step}>
      <button
        type="button"
        aria-label={`${label}. Press and hold.`}
        aria-disabled={off}
        className={`reveal-hex reveal-${kind} ${holding ? 'is-holding' : ''} ${off ? 'is-busy' : ''}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          start();
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') stop();
        }}
        onBlur={stop}
      >
        <span aria-hidden="true" className="reveal-hex-glow" />
        <span aria-hidden="true" className="reveal-hex-face">
          <span className="reveal-hex-icon">
            {kind === 'gold' ? '👑' : kind === 'open' ? '✦' : kind === 'rest' ? '★' : '🏅'}
          </span>
        </span>
        <svg aria-hidden="true" viewBox="0 0 100 100" className="reveal-ring keep-motion">
          <circle cx="50" cy="50" r="47" className="reveal-ring-track" />
          <circle cx="50" cy="50" r="47" pathLength={100} className="reveal-ring-fill" />
        </svg>
      </button>
      <div aria-live="polite">
        <p className="text-3xl font-bold text-ink sm:text-4xl">{off ? 'Revealing…' : label}</p>
        <p className="mt-2 text-lg text-ink-soft">
          {off
            ? 'Watch the big screen'
            : failed
              ? 'That did not go through. Please hold the button again.'
              : 'Press and hold the button'}
        </p>
      </div>
    </div>
  );
}
