# Browser quality gates

Use the repository Python environment, pnpm installation under frontend,
Google Chrome on Linux and rootless Podman with the PostgreSQL 17 test image.
Run the commands separately from the repository root with the browser test
ports free. No development account, provider, display capture or live model
is needed.

1. Run `make check` for routine checks and `make test-auth` and
   `make test-playground-e2e` for the related authenticated journeys.
2. Run `make test-accessibility`. The six Playwright tests cover axe scans,
   role visibility, unavailable services, keyboard interactions, resizing and
   actual browser zoom. Review the named scan results and contrast ratios.
3. Run `make test-visual` for the pixel comparisons. Inspect failures in
   `frontend/test-results/` before another run replaces them.
4. For an intentional redesign retain a pre-change capture first. Generate
   candidates with `AEGIS_UPDATE_VISUAL=1 make test-visual`. Add
   `AEGIS_TEST_SCREENSHOTS=1` to also save large local captures under
   `.aegis/ui/after/`. Inspect each image, compare with the prior version,
   check for sensitive content and rerun without update flags. Commit only
   reviewed baselines. Never regenerate solely to clear a failure.

The Python harness migrates a disposable database, seeds synthetic roles and
starts the app. Playwright signs in through the UI. The new tests intercept
runtime inventory, diagnostics and benchmark history to stabilize dates and
hardware values. Recovery uses real Core simulation with recorded Experiment G
where indicated. Snapshots await loaded data and local fonts, use en-US, UTC,
reduced motion and hidden carets. Inspect [the 16 Linux references](../frontend/auth-e2e/auth.spec.ts-snapshots).
Overview, dashboard, governance, models and board use both themes. The other
views cover procedure, workflow, comparison, presentation and mobile board
and drawer. Navigation, icons and status badges are part of the screen images.
Full pages use 1440×900, presentation 1280×720 and mobile 390×844.
Playwright uses a 0.1 pixel color threshold and permits 60 differing pixels
per page or 35 in the drawer. Browser and font rasterization changes warrant review.

Axe runs WCAG A/AA tags through 2.2 and best practices. The suite also samples
computed colors and SVG strokes, compositing backgrounds and checking contrast
with separate text and graphical thresholds. Scans cannot establish conformance.
Review keyboard flow, readable labels, unexpected clipping, native menus and
projector legibility manually. Report device, browser and unresolved differences.
These gates remain separate so routine checks can run without a container host.

## Rewind

The visual gate now includes two desktop themes and a mobile generated pattern. The zoom suite covers Rewind at 100%, 125%, 150% and 200%. Camera browser tests check sticky stop visibility across the viewport matrix with generated video. Only with explicit synthetic screenshot authorization, use AEGIS_TEST_SCREENSHOTS=1 make test-camera-e2e to inspect additional active demo renders under ignored .aegis/vision. Do not capture live previews.

## Marker views

The 21 comparisons include generated displacement overlays in both themes. Only the variable elapsed-time field is hidden in the two new baseline captures. Unmasked responsive checks cover both themes, reduced motion, mirror, presentation and sticky stop. With explicit synthetic screenshot authorization, AEGIS_TEST_SCREENSHOTS=1 make test-rewind-e2e also captures 390, 768 and 1920 px layouts under ignored .aegis/vision.

## Visual inference · 03B.3C.2
Run `AEGIS_TEST_SCREENSHOTS=1 make test-vision-inference` separately for dark and light synthetic panels at 360, 768 and 1440 px under ignored .aegis/vision. These use a mock installation and intercepted response, real server PNGs and the labeled historical comparison. The test checks keyboard submission, cancellation, denial, no media requests and long text wrapping. The two Model Management baselines exercise offline vision and simulated text inventory. The two overview baselines reflect the milestone footer.

Reviewed the four changed baselines individually against 4376226. The model page now includes an exact PNG preview with offline controls, and the overview footer identifies 03B.3C.2. The browser zoom test opens the vision panel in both themes at 100%, 125%, 150% and 200%. The focused mock fixture labels its response as simulated. On 360 px the historical pair stacks and the long JSON wraps. The 768 and 1440 px panels place the pair side by side.

## Phase 03B.3C.2B · Live vision acceptance

Use only with explicit local inference and synthetic screenshot authorization, an idle managed host, sufficient resources and disposable PostgreSQL. Run `AEGIS_TEST_SCREENSHOTS=1 make test-vision-browser-live`. Only the authenticated diagram panel is captured to ignored .aegis/vision/live-{theme}{width}.png. No account panel, clock, live media, or raw output belongs in baselines. The media API is replaced with a test double and its history must remain empty. The model requests are real. The test cancels a 2B request, verifies an E result, observes the 4B conflict, waits for natural unload and verifies an F result. Only after a verified idle shutdown, run `make test-vision-browser-offline` for real outage and replay. The regular `make test-vision-inference` stays mocked.

Reviewed genuine panel captures in both themes at 360 × 800, 768 × 1024, 1440 × 900, 1366 × 635 and 1920 × 1080. Panels stack on mobile. Both responses, PNG, evidence and resource readings were visible with no horizontal overflow. The browser displayed 282 ms for 2B and 4,300 ms for 4B. These are demonstration timings outside the research run. One browser request was cancelled and its provider completion is unknown.

Compared against 949762d and reviewed the four changed candidates. Both overview footers reflect the new milestone. Both model pages include new model eligibility copy, architecture choices and comparison layout. Updated those four approved baselines only. All 21 comparisons then passed with the original thresholds and update mode off. The accessibility gate passed 90 scans with model page contrast minima of 7.58 and 6.76 and zoom through 200%.
