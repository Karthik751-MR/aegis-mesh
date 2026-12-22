# Phase 03B.4C rendered interface audit

The review started from 673fa90 with a synthetic administrator in Chrome.
We tracked 16 issues by cause or user-visible symptom. Four reported failures
could not be reproduced exactly. Twelve additional findings were confirmed
by inspection, browser testing or review of intermediate candidates.

## Reported rendering problems

1. Active sidebar labels and icons. The old dark foreground computed to
   #53e2c1 over a 10% tint on #0e1420. The current route now uses an opaque
   surface, paired text, icon ink, weight and an edge marker.
2. Empty module badges. Text existed at 11.5px with opacity 1. Planned badges
   used #a2afc2 on an 8% tint over #121b29. Solid status pairs and larger labels
   now communicate what is simulated.
3. Blank module icons. SVG paths were present and inherited the expected
   currentColor stroke in the clean profile. Separate surfaces and foregrounds
   retain recognizable module glyphs in both themes.
4. White dark-mode tiles. Computed base color was transparent under a 165°
   mixed gradient ending at #121b29. The board now uses opaque status fills,
   explicit text, numbers, symbols, lock marks and selected and next outlines.

The original captures showed readable ink in all four cases. These observations
do not prove what caused disappearance on the original desktop. No change to
KDE, system fonts, GPU or the user's browser profile was made.

## Confirmed findings and changes

5. The info API still returned phase 1. Separate release 0.1.0 from development
   milestone 03B.4C and describe simulations as services in Core.
6. Dashboard contained only account details and shortcuts. It now uses scoped
   readiness, approved model inventory, skills and recent requests with empty
   and unavailable states. Administrative details remain permission gated.
7. Dense secondary text included 11.5–12px labels. Increase body, navigation,
   controls, badges and supporting text and allow wrapping.
8. The selected light governance tab measured 4.47:1 (#007961 on #dfeded).
   Use the paired active colors across navigation and governance.
9. Shared button utilities referred to unmapped theme names. Map the utilities
   to shell properties and pair destructive text with its background. Disabled
   recovery actions retained a bright primary fill during review. Give disabled
   controls a separate border and muted treatment.
10. Dashboard was separated from workspace navigation and viewers saw a
    restricted destination. Group routes and filter links by access.
11. Remounting the board on edits lost keyboard focus. Keep the board mounted
    and invalidate selection by state version. Avoid a page-sized focus outline
    on the programmatically focused main landmark.
12. Tile names could diverge from visible slot and action labels. Use visible
    text with extra orientation and lock descriptions. Label the reference
    strip using image semantics.
13. Preview lacked native modal focus handling and the scrollable technical
    report failed axe keyboard access. Use a modal dialog and a focusable report.
14. Repeated comparison fields obscured the recommendation. Summarize outcomes,
    expose all three plans through disclosures and explain prerequisites from
    scenario labels. Keep recorded replay distinct from inference.
15. A loaded model conflict was explained only after a request. Show loaded and
    requested names, block conflicting submissions and provide status refresh.
    The service controls idle unloading. No client eviction or countdown.
16. The six-slot presentation consumed too much height and a candidate clipped
    guide content. Compact short screens and check the last tile and Apply next
    against the viewport. Preserve reset, fullscreen and exit controls.

## Coverage and evidence

Checked Overview, Dashboard, Core, Ghost, Rewind, Echo, Settings, Recovery
History, Skill Library, login, registration, profile, security, administrator
review, unauthorized and missing routes. Governance coverage includes the
simulator, requests, consents, inbox, policies, confirmation and events.
Model Management includes benchmark analysis, switching and offline states.
Recovery includes all three editors, preview, replay, expanded verification
and the technical report. Administrator coverage is broadest. Viewer and
operator checks target access, long names and unnecessary requests.

In both themes the layout matrix covers Overview, Dashboard, Governance,
Models and Recovery at 360×800, 390×844, 430×932, 768×1024, 1024×768,
1280×720, 1366×768, 1366×635, 1440×900 and 1920×1080. Chrome zoom on Overview,
Dashboard and Recovery yielded 1920, 1536, 1280 and 960 CSS pixels at 100%,
125%, 150% and 200%. Projector checks use 1280×720, 1366×768 and 1920×1080.

The local review folder `.aegis/ui/` holds before and after Chrome screenshots
and a two-column `before-after.jpg` with original on the left. The
[reviewed references](../frontend/auth-e2e/auth.spec.ts-snapshots) include
[light Overview](../frontend/auth-e2e/auth.spec.ts-snapshots/overview-light-linux.png),
[dark Dashboard](../frontend/auth-e2e/auth.spec.ts-snapshots/dashboard-dark-linux.png)
and [presentation](../frontend/auth-e2e/auth.spec.ts-snapshots/presentation-linux.png).
The runtime fixture shows a model conflict deliberately. Compare layout
independently of fixture values. See [test procedure](VISUAL_TESTING.md).

Chrome 159.0.8154.58 passed six accessibility tests covering 78 scans with
zero reported axe violations. The lowest sampled contrast in the additional
computed checks was 5.90:1 rounded down. This minimum applies only to those
sampled elements. The clean visual comparison passed all 16 references.
