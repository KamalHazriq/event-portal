/**
 * The portal's style: how it is set, not what colour it is.
 *
 * The colours always come from the theme in the event config. The style is
 * a separate layer over them: typefaces, corners, rules, depth and the home
 * page's layout.
 *
 * Every style uses the same pages and layout (the new Home, the floating top
 * bar, the blue bands); what changes is the finish:
 *
 * - classic: the first look. Telegraf, glows, lifted cards, the aurora.
 * - ruled: Host Grotesk and Instrument Sans, flat cards outlined in a firm
 *   rule, soft 8 px corners, no glows or shadows, and an editorial home page.
 * - studio: Ruled's pages, with a minimal tech finish: light, tight display
 *   type, square tiles, mono code labels, an accent square on the main
 *   buttons, a glass hexagon and a stats grid on the home page.
 *
 * The config sets the default; the secretariat can switch it for the whole
 * site from the dashboard (a stored setting), and switch back.
 */
export const STYLES = ['classic', 'ruled', 'studio'] as const;
export type PortalStyle = (typeof STYLES)[number];

export const STYLE_KEY = 'look.style';

export const STYLE_INFO: Record<PortalStyle, { title: string; description: string }> = {
  classic: {
    title: 'Classic',
    description: 'The original finish: soft glows, lifted cards and the moving background.',
  },
  ruled: {
    title: 'Ruled',
    description: 'Clean and editorial: new typefaces, flat outlined cards, no glows.',
  },
  studio: {
    title: 'Studio',
    description:
      'Minimal tech: light large type, square tiles, code labels and a glass hexagon. Built on Ruled.',
  },
};

/** The base style the stylesheet follows (data-style); Studio adds data-look on top. */
export function baseStyle(style: PortalStyle): 'classic' | 'ruled' {
  return style === 'classic' ? 'classic' : 'ruled';
}

export function isPortalStyle(value: unknown): value is PortalStyle {
  return typeof value === 'string' && (STYLES as readonly string[]).includes(value);
}

/** The stored choice if it is one we know, else the config's default. */
export function resolveStyle(
  stored: string | null | undefined,
  fallback: PortalStyle,
): PortalStyle {
  return isPortalStyle(stored) ? stored : fallback;
}

/** The opening splash on attendee phones: on unless the secretariat turns it off. */
export const SPLASH_KEY = 'look.splash';

/** The session flag that says this browser has seen the splash. */
export const SPLASH_SEEN = 'ps-splash-seen';

/** Pages that never show the splash: the welcome and sign in steps, and check in links. */
export function splashAllowedOn(pathname: string): boolean {
  return !/^\/(welcome|c|pass)(\/|$)/.test(pathname);
}

/* ------------------------------------------------------------- text size */

/** The text size on attendee pages, set by the secretariat. */
export const TEXT_SIZE_KEY = 'look.textSize';

/**
 * Each size as a share of the phone's own text size. Kept within a small
 * range, so every page still fits at 320 px wide.
 */
export const TEXT_SIZES = {
  smaller: { percent: 93.75, label: 'Smaller' },
  standard: { percent: 100, label: 'Standard' },
  larger: { percent: 106.25, label: 'Larger' },
  largest: { percent: 112.5, label: 'Largest' },
} as const;

export type TextSize = keyof typeof TEXT_SIZES;

export function isTextSize(value: unknown): value is TextSize {
  return typeof value === 'string' && Object.hasOwn(TEXT_SIZES, value);
}

/** The stored size, or standard when nothing (or something unknown) is stored. */
export function resolveTextSize(raw: string | null | undefined): TextSize {
  return isTextSize(raw) ? raw : 'standard';
}
