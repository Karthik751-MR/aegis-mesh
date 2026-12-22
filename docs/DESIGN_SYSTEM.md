# Aegis Mesh interface

The shell owns the theme in `frontend/src/style.css`. Dark is the base and
`.shell.light` changes the values and native color scheme. Tailwind v4
`@theme inline` maps shared utilities to the same runtime properties.
Keep dialogs inside the themed tree. Use the shared button variants and
Lucide strokes that inherit foreground color. Preserve the logo and mesh art.

| Purpose | Surface / ink | Dark | Light |
|---|---|---|---|
| Page | bg / text | 0b1120 / f1f5f9 | f3f6fa / 102038 |
| Panel | panel / muted | 121e30 / b8c6da | ffffff / 43556d |
| Raised or secondary | raised / text | 1c2b41 / f1f5f9 | e8eff7 / 102038 |
| Sidebar | side / sidebar-foreground | 0f172a / b8c6da | ffffff / 43556d |
| Selected or accent | active / active-text | 16463f / a1ffec | cef3e9 / 004e41 |
| Primary | primary / primary-foreground | 53e2c1 / 082821 | 006552 / ffffff |
| Success | success / success-foreground | 184237 / 84f3be | daf5e8 / 07583c |
| Warning | warning / warning-foreground | 4b3619 / ffda8a | fff0c8 / 704000 |
| Danger | danger / danger-foreground | 532739 / ffb2bd | ffe6ec / 941832 |
| Information | info / info-foreground | 183558 / a2ceff | e2edff / 194f9b |
| Divider / control border | border / control | 324259 / 7187a4 | cbd6e3 / 62758b |
| Focus outline | focus | 73dfff | 005ba5 |

Use the CSS prefix `--` with each name. Keep meaningful outlines distinct
from decorative separators. Aim for 4.5:1 body text and 3:1 qualifying large
text, control boundaries and meaningful graphics against their actual backdrops.
Pair status with words or symbols. Use a visible focus outline, a current-route
marker, native disabled semantics and a distinct disabled treatment. Avoid
parent opacity and translucent status fills. Honor reduced motion and user zoom.

Use bundled Inter Variable with a sans-serif fallback. Body copy uses
0.9375rem and 1.55 line height. Prefer 2–2.25rem page titles, 20–24px section
heads, 16–18px card titles and 13–14px secondary text. Reserve smaller type
for compact markers. Group related controls with short gaps and allow wrapping.
Use fluid content widths and a drawer on small screens. Keep focus reachable
in scrollable areas. In presentation mode preserve the six slots, target,
diagnosis and action above secondary details. See [visual checks](VISUAL_TESTING.md).
