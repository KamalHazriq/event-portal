/**
 * The shared look of buttons, text boxes, cards and small labels, as class
 * strings. Plain functions rather than components, so they work on any
 * element (button, Link, a, label, input) in server and client code alike,
 * and a page keeps its own markup.
 *
 * The rules behind the choices are in docs/DESIGN-SYSTEM.md.
 */

/** Which property a class sets, for the ones a caller may want to change. */
const SIZES =
  'xs|sm|base|lg|xl|2xl|3xl|label|meta|body-sm|display-sm|display-md|display-lg|display-xl|display-2xl';
const GROUPS: [string, RegExp][] = [
  ['display', /^(?:flex|inline-flex|block|inline-block|grid|hidden|inline)$/],
  ['radius', /^rounded(?:-[a-z0-9]+)?$/],
  ['minh', /^min-h-/],
  ['p', /^p-/],
  ['px', /^px-/],
  ['py', /^py-/],
  ['size', new RegExp(`^text-(?:${SIZES})$`)],
  ['weight', /^font-(?:thin|light|normal|medium|semibold|bold|extrabold|black)$/],
  ['bg', /^bg-/],
  ['color', new RegExp(`^text-(?!(?:left|center|right|justify)$)(?!(?:${SIZES})$)`)],
  ['justify', /^justify-/],
  ['gap', /^gap-/],
  // A border colour, not a width or style ("border", "border-2", "border-t" stay).
  [
    'borderColour',
    /^border-(?!(?:\d+|[xytrbl]|[xytrbl]-\d+|solid|dashed|dotted|double|none|hidden|collapse|separate)$)/,
  ],
  ['tracking', /^tracking-/],
];

function groupOf(cls: string): string | null {
  // Only plain classes take part: "sm:px-6" or "hover:bg-x" never replace a base class.
  if (cls.includes(':')) return null;
  for (const [name, test] of GROUPS) if (test.test(cls)) return name;
  return null;
}

/**
 * Joins class lists, dropping blanks. When the caller's `extra` sets the same
 * property as a base class (another radius, height, padding, colour...), the
 * base class is left out, so the two never fight.
 */
export function cx(base: string, extra = ''): string {
  const extras = extra.split(/\s+/).filter(Boolean);
  const taken = new Set(extras.map(groupOf).filter((g): g is string => g !== null));
  const bases = base
    .split(/\s+/)
    .filter(Boolean)
    .filter((c) => {
      const group = groupOf(c);
      return group === null || !taken.has(group);
    });
  return [...bases, ...extras].join(' ');
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'inverse';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_BASE =
  'btn inline-flex max-w-full items-center justify-center gap-2 text-balance break-words rounded-lg text-center no-underline disabled:cursor-not-allowed disabled:opacity-50';

const BUTTON_SIZES: Record<ButtonSize, string> = {
  // Every size is at least 44 px high: the desk and Stage control are used fast.
  sm: 'min-h-11 px-3.5 text-sm',
  md: 'min-h-11 px-4',
  lg: 'min-h-12 px-5',
};

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  /** The one action an area is for. */
  primary: 'bg-primary text-on-primary font-bold',
  /** Everything else. */
  secondary: 'border border-line text-ink font-semibold',
  /** Undo all, delete, clear: things that cannot be taken back. */
  danger: 'bg-danger text-white font-bold',
  /** On a coloured or dark band, such as the home banner. */
  inverse: 'border border-white/35 text-white font-semibold hover:border-white',
};

/** A button, or a link that looks like one. */
export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  extra = '',
): string {
  return cx(`${BUTTON_BASE} ${BUTTON_SIZES[size]} ${BUTTON_VARIANTS[variant]}`, extra);
}

/**
 * A text box, text area or list box. Its edge colour comes from the
 * fieldBorder token (globals.css), so it shows 3:1 against the card.
 */
export function fieldClass(extra = ''): string {
  return cx(
    'min-h-11 rounded-lg border border-line bg-canvas px-3 text-ink placeholder:text-ink-soft focus:border-primary',
    extra,
  );
}

/** A content block: the card surface with its rule. */
export function cardClass(extra = ''): string {
  return cx('rounded-xl border border-line bg-surface p-4', extra);
}

/**
 * A small label in capitals. Only for a word or two (a status, a group
 * name): longer labels read better in sentence case.
 */
export function capsLabelClass(extra = ''): string {
  return cx('text-xs font-bold uppercase tracking-label', extra);
}

/** A file box whose "Choose File" looks like the other buttons. */
export function fileClass(extra = ''): string {
  return cx(
    'min-h-11 max-w-full text-sm text-ink file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-line file:bg-canvas file:px-4 file:font-semibold file:text-ink hover:file:border-primary',
    extra,
  );
}
