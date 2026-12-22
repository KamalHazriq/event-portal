# Design rules

The short list of rules that keep the portal consistent and WCAG 2.2 AA.
Colours and fonts are tokens: see "Theme" in [ARCHITECTURE.md](ARCHITECTURE.md).

## Colour tokens

Set per theme in `config/event.json` (`branding.themes.light` and `.dark`),
written as CSS variables by `src/lib/theme.ts`, used through Tailwind names.

| Token                        | Tailwind                         | Use it for                                                                                                                                    |
| ---------------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `background`                 | `bg-canvas`                      | The page                                                                                                                                      |
| `surface`                    | `bg-surface`                     | Cards and panels                                                                                                                              |
| `surfaceMuted`               | `bg-muted`                       | Quiet fills: chips, rank circles                                                                                                              |
| `border`                     | `border-line`                    | Dividing lines and card edges. Too faint for a field's edge.                                                                                  |
| `fieldBorder`                | (automatic)                      | The edge of a text box or list box, 3:1 against the card. Applied by `styles/forms.css` to any `input`, `textarea` or `select` with `border`. |
| `text` / `textMuted`         | `text-ink` / `text-ink-soft`     | Body text / supporting text                                                                                                                   |
| `primary` / `primaryText`    | `bg-primary` / `text-on-primary` | The main button and its lettering                                                                                                             |
| `accent`                     | `text-accent`, focus ring        | Links in the header strip, the focus outline                                                                                                  |
| `live`, `success`, `warning` | `text-live` etc.                 | Status only, always with words                                                                                                                |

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

## Shared classes

`src/components/ui/classes.ts` gives the shared look as class strings, so any
element (button, Link, a, label, input) can use it in server or client code.
Pass extra classes last: when an extra sets the same property as the default
(another radius, padding, colour), the default steps aside.

| Helper                              | Use                                      |
| ----------------------------------- | ---------------------------------------- |
| `buttonClass(variant, size, extra)` | Buttons and links that look like buttons |
| `fieldClass(extra)`                 | Text boxes, text areas, list boxes       |
| `cardClass(extra)`                  | Content blocks: surface, rule, padding   |
| `capsLabelClass(extra)`             | A one or two word label in capitals      |

```tsx
<button className={buttonClass('primary')}>Send feedback</button>
<Link href="/agenda" className={buttonClass('secondary', 'sm', 'mt-3')}>Agenda</Link>
<input className={fieldClass('w-full')} />
<section className={cardClass('space-y-3')}>…</section>
```

### Button variants and sizes

| Variant     | Use                                      |
| ----------- | ---------------------------------------- |
| `primary`   | One per area: the action the page is for |
| `secondary` | Everything else                          |
| `danger`    | Cannot be undone (delete for good)       |
| `inverse`   | On the navy banner or another dark band  |

Sizes `sm`, `md` (default) and `lg` are all at least 44 px high.

Two other button kinds are CSS classes: `BackLink` (`nav-pill`, solid) for the
one back button, and `nav-step` (outlined) for previous and next.

### Hover and press

Buttons and inputs answer the pointer by themselves. A link or label opts in
with `btn` (added by `buttonClass`) or `pressable`; a card that is a link adds
`card-hover` to lift. Nothing depends on a corner radius class.

## Secretariat pages

Overview is the reference. Build other pages from the same pieces, in
`src/components/admin`:

| Piece             | Use it for                                                     |
| ----------------- | -------------------------------------------------------------- |
| `AdminPageHeader` | The blue band: icon, title, one line, and the longer text on ? |
| `StatRow`         | Number boxes, two across on a phone                            |
| `FoldCard`        | Things used now and then, and anything that deletes            |
| `GoldIcon`        | The gold icon on big buttons and page lists                    |
| `fileClass()`     | File boxes, so "Choose File" looks like a button               |

- Order: header, numbers, the main job or results, then folded cards.
- Headings are sentence case and bold, not grey capitals.
- One blue button per card. Other ways of doing the same thing are folded.
- Open a `FoldCard` when it holds a message or a question to answer.
- `eventIsOver()` (`src/lib/event-over.ts`) picks the wording and folds for
  after the event.

## Scales

Defined in `src/app/styles/tokens.css`.

| Scale          | Names                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Type           | `text-label` 12, `text-meta` 13, `text-body-sm` 15, `text-display-sm` 28, `-md` 36, `-lg` 40, `-xl` 46, `-2xl` 62 px                        |
| Letter spacing | `tracking-label`, `tracking-label-wide`                                                                                                     |
| Motion         | `--motion-fast` 140, `--motion-base` 220, `--motion-slow` 600, `--motion-slower` 900 ms; `--ease-pop`                                       |
| Corner radius  | Set per look (`--radius-lg` and friends in `look-ruled.css`): controls `rounded-lg`, cards `rounded-xl`                                     |
| Fixed colours  | `on-brand`, `on-brand-soft`, `on-brand-label` (on the navy banner), `danger`, `gold`, `silver`, `bronze`                                    |
| Layers         | `z-10` content, `z-20`/`z-30` overlays on a screen, `z-40` sticky bars, `z-50` dialogs, `z-[60]` and up only for the projector's own layers |

## Stylesheets

`src/app/globals.css` imports `src/app/styles/*.css` in cascade order. Keep the
order: later files override earlier ones on purpose (a look over the base,
Studio over Ruled).

## Still to decide

Whether to keep the Classic look after the event. Its font, Telegraf, is not
shipped, so it falls back to Segoe UI or Arial, and it has its own home page.
