'use client';

import { useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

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
  const [pointing, setPointing] = useState(false);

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
    const where = sharePosition();
    const top = where === 'top';
    const menu = where === 'menu';
    return (
      <section
        aria-label="Add to home screen"
        className={`rounded-xl border border-line bg-surface p-4 ${className}`}
      >
        <p className="font-bold text-ink">Put it on your home screen</p>
        <p className="mt-1 text-sm text-ink-soft">
          Opens full screen, like an app, and lets alerts reach your iPhone.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPointing(true)}
            className={buttonClass('primary', 'sm')}
          >
            Show me where Share is
          </button>
        </div>
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
            All the steps
          </summary>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-ink-soft">
            <li>
              Tap <strong className="text-ink">Share</strong> (the square with an arrow
              {top ? ', at the top right' : ''}).
              {top ? null : (
                <>
                  {' '}
                  On newer iPhones it is inside the <strong className="text-ink">⋯</strong> menu at
                  the bottom.
                </>
              )}
            </li>
            <li>
              Choose <strong className="text-ink">Add to Home Screen</strong> (tap View More or
              scroll if you do not see it). Leave Open as Web App on, then tap Add.
            </li>
            <li>Open the app from its new icon. This is also needed for alerts on an iPhone.</li>
          </ol>
        </details>

        {/* Drawn over the whole page (a portal): inside the card a parent's
            transform or overflow would clip it, and nothing showed. */}
        {pointing && typeof document !== 'undefined'
          ? createPortal(
              <div
                role="dialog"
                aria-label="Where to tap"
                className={`fixed z-[80] flex flex-col items-center gap-1 ${
                  top
                    ? 'top-2 right-3 items-end'
                    : menu
                      ? 'right-3 bottom-2 items-end'
                      : 'inset-x-0 bottom-2'
                }`}
              >
                {top ? (
                  <span aria-hidden="true" className="animate-bounce pr-4 text-4xl text-primary">
                    ↗
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPointing(false)}
                  className={buttonClass('primary', 'md', 'shadow-lg')}
                >
                  {menu
                    ? 'Tap ⋯, then Share, then Add to Home Screen'
                    : 'Tap Share, then Add to Home Screen'}
                  <span className="block text-sm font-normal ">Tap here to hide this</span>
                </button>
                {top ? null : (
                  <span
                    aria-hidden="true"
                    className={`animate-bounce text-4xl text-primary ${menu ? 'pr-4' : ''}`}
                  >
                    {menu ? '↘' : '↓'}
                  </span>
                )}
              </div>,
              document.body,
            )
          : null}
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
