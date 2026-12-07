'use client';

import { useSyncExternalStore } from 'react';

import {
  installSnapshot,
  promptInstall,
  subscribeInstall,
  type InstallState,
} from '@/lib/install-prompt';
import { buttonClass } from '@/components/ui/classes';

/**
 * A button to put the portal on the home screen, so it opens full screen
 * like an app (and, on an iPhone, so alerts can work at all). Shows the
 * real install prompt where the browser has one, the steps on an iPhone,
 * and nothing where neither applies or it is already installed.
 */
/**
 * Where to point for Share. Safari on iOS 26 (Version/26 and later) hides
 * Share inside the ⋯ menu at the bottom right of its compact tab bar; older
 * Safari on an iPhone has Share in the bottom bar; other browsers and the
 * iPad put it at the top right.
 */
function sharePosition(): 'top' | 'bottom' | 'menu' {
  const ua = navigator.userAgent;
  const otherBrowser = /CriOS|FxiOS|EdgiOS/.test(ua);
  const iPad =
    /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (otherBrowser || iPad) return 'top';
  const safari = /Version\/(\d+)/.exec(ua);
  return safari && Number(safari[1]) >= 26 ? 'menu' : 'bottom';
}

export function InstallApp({
  className = '',
  laptopSteps = false,
}: {
  className?: string;
  /** Also show the menu steps on a laptop where the browser offers no button (the secretariat). */
  laptopSteps?: boolean;
}) {
  const state = useSyncExternalStore<InstallState>(
    subscribeInstall,
    installSnapshot,
    () => 'unknown',
  );

  if (state === 'unknown' || state === 'unavailable' || state === 'installed') return null;

  if (state === 'desktop-steps') {
    if (!laptopSteps) return null;
    const edge = /Edg\//.test(navigator.userAgent);
    return (
      <section
        aria-label="Install the app"
        className={`rounded-xl border border-line bg-surface p-4 ${className}`}
      >
        <p className="font-bold text-ink">Install it as an app on this laptop</p>
        <p className="mt-1 text-sm text-ink-soft">
          {edge ? (
            <>
              Open the menu <strong className="text-ink">⋯</strong> (top right), then{' '}
              <strong className="text-ink">Apps</strong>, then{' '}
              <strong className="text-ink">Install this site as an app</strong>.
            </>
          ) : (
            <>
              Open the menu <strong className="text-ink">⋮</strong> (top right), then{' '}
              <strong className="text-ink">Cast, save and share</strong>, then{' '}
              <strong className="text-ink">Install page as app</strong>. Name it Secretariat.
            </>
          )}{' '}
          It then opens in its own window from the desktop or taskbar.
        </p>
      </section>
    );
  }

  if (state === 'samsung-steps' || state === 'android-steps') {
    const samsung = state === 'samsung-steps';
    return (
      <section
        aria-label="Add to home screen"
        className={`rounded-xl border border-line bg-surface p-4 ${className}`}
      >
        <p className="font-bold text-ink">Put it on your home screen</p>
        <p className="mt-1 text-sm text-ink-soft">Opens full screen, like an app.</p>
        <details className="group mt-2">
          <summary className={buttonClass('secondary', 'sm', 'cursor-pointer list-none')}>
            Show me how
          </summary>
          <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm text-ink-soft">
            {samsung ? (
              <>
                <li>
                  Tap the <strong className="text-ink">menu</strong> (☰, three lines, at the bottom
                  right or top right).
                </li>
                <li>
                  Choose <strong className="text-ink">Add page to</strong>, then{' '}
                  <strong className="text-ink">Home screen</strong>, then Add.
                </li>
              </>
            ) : (
              <>
                <li>
                  Tap the <strong className="text-ink">menu</strong> (⋮, three dots, at the top
                  right).
                </li>
                <li>
                  Choose <strong className="text-ink">Install app</strong> or{' '}
                  <strong className="text-ink">Add to Home screen</strong>.
                </li>
              </>
            )}
            <li>Open it from the new icon. Already there? Just open it from the icon.</li>
          </ol>
        </details>
      </section>
    );
  }

  if (state === 'ios-steps') {
    // No pointer at Safari's buttons: they sit outside the page and move
    // between iOS versions, so an arrow could only guess. Short steps that
    // cover both layouts instead.
    const top = sharePosition() === 'top';
    return (
      <section
        aria-label="Add to home screen"
        className={`rounded-xl border border-line bg-surface p-4 ${className}`}
      >
        <p className="font-bold text-ink">Put it on your home screen</p>
        <p className="mt-1 text-sm text-ink-soft">
          Opens full screen, like an app, and lets alerts reach your iPhone.
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-soft">
          <li>
            {top ? (
              <>
                Tap <strong className="text-ink">Share</strong> at the top right.
              </>
            ) : (
              <>
                Tap <strong className="text-ink">Share</strong> (square with an arrow) at the
                bottom, or tap <strong className="text-ink">⋯</strong> first if you do not see it.
              </>
            )}
          </li>
          <li>
            Tap <strong className="text-ink">Add to Home Screen</strong> (under View More if
            hidden), then <strong className="text-ink">Add</strong>.
          </li>
          <li>Open it from the new icon.</li>
        </ol>
      </section>
    );
  }

  return (
    <section
      aria-label="Install the app"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 ${className}`}
    >
      <p className="min-w-0 flex-1 text-ink">
        <span className="font-bold">Install the app.</span>{' '}
        <span className="text-ink-soft">
          One tap to open it, full screen, from your home screen.
        </span>
      </p>
      <button
        type="button"
        onClick={() => void promptInstall()}
        className={buttonClass('primary', 'lg')}
      >
        Install
      </button>
    </section>
  );
}
