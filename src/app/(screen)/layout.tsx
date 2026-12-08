import type { Metadata } from 'next';

import { NetworkArt } from '@/components/NetworkArt';
import { getEventConfig } from '@/lib/config';
import { resolveTheme } from '@/lib/theme';

/** Installs as its own full screen app. */
export const metadata: Metadata = { manifest: '/screen/app.webmanifest' };

/**
 * The projector shell. No header, no navigation, nothing to click: just the
 * view, filling the screen in the big screen theme from config (dark by
 * default, while phones stay light).
 */
export default function ScreenLayout({ children }: { children: React.ReactNode }) {
  const config = getEventConfig();
  const theme = resolveTheme(config.branding, 'bigScreen');

  return (
    <div data-theme={theme} className="relative min-h-dvh bg-canvas font-sans text-ink">
      {/* The portal's network lines, faint behind every view on the projector. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 opacity-50">
        <NetworkArt />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
