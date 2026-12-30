# Checkin design system

## Principles

The logger is the primary surface. Content supports one current intention:
log, review, or explore. Motion is optional, and every semantic state has a
text label in addition to color.

## Typography

- Prose: `--font-sans` (`Avenir Next`, `Segoe UI`, system sans-serif).
- Values and technical identifiers: `--font-mono`.
- Functional text must be at least 12 px at standard browser scale.
- Display text is fluid; controls remain fixed and must reflow at 400% zoom.
- Callsigns, frequencies, dates and RST values use monospace. Sentences do not.

## Spacing and density

The spacing tokens in [`public/styles.css`](../public/styles.css) form a
4/8/12/16/24/32/48 px scale. Compact density is used for the Net session bar,
tables and repeated log rows. Comfortable density is used for forms, dialogs
and empty states.

## Surfaces and states

- Paper is the page canvas; surface is the interactive canvas.
- Controls use one border and a visible orange focus ring.
- Loading uses `aria-busy` plus plain-language progress. Never use color alone.
- Warning and error remain available after the triggering action fails.
- Absence, loading, server error, external-service degradation and unsupported
  map rendering are separate states.

## Color

The interface is monochrome: a neutral scale of Paper (`#F4F4F2`), Surface
(`#FCFCFB`), Ink (`#1C1C1E`), Muted (`#55555A`) and Line (`#C9C9C6`) in light
mode, with the dark theme inverting the same scale. A single muted teal accent
(`#2F6B63` light, `#7FB5AC` dark) is reserved for primary actions, the focus
ring, success and live states, and the VHF band chip. The base colors are
exposed as `--palette-*` tokens. Theme tokens live in `:root` and
`:root[data-theme="dark"]`. Brand, success, warning and destructive actions use
dedicated tokens. Band colors are:

| Category | Tokens |
| --- | --- |
| HF | `--hf`, `--hf-bg` |
| VHF/UHF | `--vhf`, `--vhf-bg` |
| Digital | `--digital`, `--digital-bg` |
| Neutral | `--neutral-chip`, `--neutral-chip-bg` |

Do not introduce color combinations without checking a 4.5:1 text contrast
ratio in both themes.

## Icons

Icons are local, decorative SVGs supplied by
[`public/icons.js`](../public/icons.js). Every icon-only control has an
accessible name. Leaflet remains an optional map-only dependency; loading,
error and no-location states continue to expose all contacts as a text list.

## Motion and focus

- Fast state changes use `--duration-fast`; page-level changes use
  `--duration-normal`.
- No animation is required to understand progress.
- `prefers-reduced-motion` and the in-app animation preference disable motion.
- Keyboard focus uses a 3 px orange outline and must remain visible on Net and
  dark surfaces.
