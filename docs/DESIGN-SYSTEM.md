# Design rules

The short list of rules that keep the portal consistent and WCAG 2.2 AA.
Colours and fonts are tokens: see "Theme" in [ARCHITECTURE.md](ARCHITECTURE.md).

## Colour tokens

Set per theme in `config/event.json` (`branding.themes.light` and `.dark`),
written as CSS variables by `src/lib/theme.ts`, used through Tailwind names.

| Token | Tailwind | Use it for |
|---|---|---|
| `background` | `bg-canvas` | The page |
| `surface` | `bg-surface` | Cards and panels |
| `surfaceMuted` | `bg-muted` | Quiet fills: chips, rank circles |
| `border` | `border-line` | Dividing lines and card edges. Too faint for a field's edge. |
| `fieldBorder` | (automatic) | The edge of a text box or list box, 3:1 against the card. Applied by globals.css to any `input`, `textarea` or `select` with `border`. |
| `text` / `textMuted` | `text-ink` / `text-ink-soft` | Body text / supporting text |
| `primary` / `primaryText` | `bg-primary` / `text-on-primary` | The main button and its lettering |
| `accent` | `text-accent`, focus ring | Links in the header strip, the focus outline |
| `live`, `success`, `warning` | `text-live` etc. | Status only, always with words |

## Contrast rules

1. **Text in the primary blue uses `text-primary`.** On the dark theme that
   class gives a lighter tint of the blue, because the raw blue is under 4.5:1
   on dark. Use the raw blue (`text-[color:var(--c-primary)]`) only on white,
   such as a white button on a blue card.
2. **A field's edge is `fieldBorder`, never `border`.** Text boxes get it
   automatically when they carry the `border` class. Hover and focus keep the
   blue.
3. **Status colours pass 4.5:1 on every surface**, including `surfaceMuted`.
   Check new values with a contrast checker before changing them.
4. **Every colour change is checked on both themes.**

## Size and spacing

- **Tap targets are at least 44 px high** (`min-h-11`). AA only asks for 24 px,
  but the desk and Stage control are used fast, on phones.
- **Pages work at 320 px wide** with no sideways scroll.
- **Capitals** only for one-word status tags such as "Happening now" or
  "Today". Longer labels are in sentence case.

## Buttons

| Kind | Classes | Use |
|---|---|---|
| Main | `bg-primary text-on-primary rounded-lg min-h-11 px-4 font-bold` | One per area: the action the page is for |
| Secondary | `border border-line text-ink rounded-lg min-h-11 px-4 font-semibold` | Everything else |
| Back | `BackLink` (`nav-pill`, solid) | The one back button, top left |
| Previous / next | `nav-step` (outlined in the blue) | Walking through sessions |

## Planned after the event

Shared `Button`, `Field`, `Card` and `Eyebrow` components; tokens for the type
scale, letter spacing, corner radius, motion and layering; splitting
`globals.css`; and a decision on keeping the Classic look.
