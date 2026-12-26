# Rewind observation quality · 03B.3B.1

The browser evaluates generated or authorized camera pixels in memory. Only the existing authorization contract crosses the browser boundary. A decoded ID describes a printed pattern. Neither an item identity nor a physical action is authenticated. Core remains responsible for policy, planning and independent verification. No physical correction instructions are produced.

## Sampling and thresholds

VisionSession takes the latest crop at most every 100 ms, with one worker request outstanding and no backlog. It scales down only beyond 1280 × 960, maintaining aspect ratio. Before transfer, ObservationGuard samples every max(1, floor(width/240)) pixels along both axes. Luma uses integer RGB weights 77, 150, 29 divided by 256. The history holds one sampled grid, the prior plane, a capped streak, 15 processing times and the tracker's previous snapshot. Reset clears history. Recognition FPS uses completed samples. These are development heuristics with no physical calibration.

- P99 below 36 flags darkness. P99 minus P1 below 12 flags low contrast, with a bright warning if P1 ≥225. Samples ≥250 count toward clipping. An 8 by 6 grid counts tiles entirely ≥250 and tiles with range below 12. White paper can satisfy both conditions. These counts are diagnostics, never proof of glare.
- With P1 ≥200 and span 12–40 inclusive, linearly stretch that interval to 0–255 with clamping on the transferred copy. No second pass, synthesized detail or change to the preview. Preserve original measurements. Require a new confirmation window on transitions between enhanced and ordinary input.
- Otherwise a strongest adjacent horizontal or vertical difference below min(35, 0.16 × span) indicates weak edges. A single sharp edge can hide local blur. Mean absolute sample change above 22 can reflect movement or illumination. A shift of any anchor over 0.025 in normalized image space pauses the view. Slow drift can escape this check.
- Check minimum source side 18 px, shortest/longest ratio ≥0.45, edge clearance 2 px and object center inside the plane. An absent code can mean occlusion, clipping, focus loss or removal. An enlarged dashed circle marks its expected location. Check visibility first.
- The four ordered centers must form a convex quadrilateral with edges ≥0.15 and consecutive cross products ≥0.05 in normalized image coordinates. Check rectified areas of equal printed anchors using their additional corners. Minimum below 55% of maximum blocks use. This is a gross inconsistency check. The four centers determine all eight homography parameters and cannot independently establish accuracy.

## Decision order

1. Drop results on reset, changed configuration or age ≥1 s from monotonic capture. Clear the display on expiry. Reject repeated sequence numbers and non-increasing timestamps. Resolution and region changes invalidate the reference. Stop clears it. Replacement requires an explicit button.
2. Check calibration before pose. Retain duplicate and visibility labels before evaluating movement. A gap under one second can be temporarily unobserved, then lost until 2.5 s. The reference continues to require missing IDs after history expires. Never reuse a lost pose as evidence.
3. No current observations, stale data or failed required calibration mean Unavailable. Motion, ambiguity, missing required sightings or unsettled data mean Uncertain. Stable enhanced readings are Degraded. Require 3, 5 or 8 consistent frames for Reliable. A step over 0.012 normalized distance or 5° resets marker stability. The tracker averages consecutive poses with circular angle deltas. Fail immediately and require fresh confirmation after a quality interruption.
4. Compare against the stored limits. Within 0.005 of the distance limit or 2° of the angular limit, abstain. This dead band and delayed re-entry limit oscillation without carrying forward a prior verdict. A provisional research comparison can score enhanced pixels. The workspace suppresses all pose results and connecting lines when degraded or any required pose is unresolved. Only a reliable calibrated view with every row correct can show an observed match. Image-only comparisons assume a fixed camera and cannot verify restoration.

## Spatial checks

Distance is sqrt((dx/width)² + (dy/height)²) in the reference plane. A 12 px change along a 400 × 200 front-facing rectangle is 3% horizontally and 6% vertically. A 5% displacement triggers at 2% and 4%, passes at 6% and 10%. A 15° change triggers at 5° and 10°, abstains at 15° and passes at 30°. The angle between 179° and −179° is 2°. Headings describe the unit-square projection, which also distorts oblique angles on rectangular boards.

Synthetic checks in quality.test.tsx show a 60 px single-anchor placement error on a 400 px square biases an independent center by over 3% despite a perfect corner fit. A pinhole example with an object 100 px off-axis at 20% of camera distance above the plane gives 25 px apparent movement (6.25%). This demonstrates residual risk. Use fixed rectangular anchors and coplanar faces. Restart after any layout change. No metric scale or depth is inferred.

## Manual Fedora acceptance · unverified

Open **Marker setup → Physical acceptance**. Keep the checklist open under Object tracking during tests. Each result defaults to Unverified. Choose Pass only after observing the expected behavior, Fail for a contradiction, and leave untested steps Unverified. Results live in page state only. Reset or exit to discard them. No export or upload.

1. Use the [existing assets](MARKER_VISION.md). Check 100% PDF scale, 42 mm black squares, white margins and separate matte IDs. Remove private items, provide diffuse light, center the laptop camera above a flat surface and frame all margins. Fix 46–49 clockwise from top left. Use six distinct pieces 0–5 at anchor height.
2. Only with fresh device-specific permission and an authorized account, choose Camera and four anchors, review scoped consent and press Start Camera. Check video only, all six IDs, usable lighting and stable plane. Use defaults 3 frames, 4%, 15°. Remember once. Return to the same layout after each challenge.
3. Move one piece about a tenth of the workspace width, exchange two pieces, then rotate one a quarter turn in separate trials. Expect the correct IDs and change types after settling. Cover one briefly. Expect a pause, no removal or match, then a fresh comparison.
4. Shift the camera while keeping anchors in view. Expect a pause for visible motion and re-establishment of the plane. Vary light until evidence fails. Check the warning and recovery. Cover 47, then show two copies of one ID separately from other challenges. Require calibration refusal and duplicate ambiguity respectively. A missed duplicate is a failure if it permits a false match.
5. Restore all six and verify a fresh observed match. Stop Camera, verify the indicator clears, worker and reference disappear and no automatic restart occurs. Stop immediately on privacy concerns. Preview expires after two minutes. Repeat consent, setup and reference for each additional session. Never infer a pass from synthetic results.
