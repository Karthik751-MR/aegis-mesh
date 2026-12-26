# Aegis Rewind · Marker workspace v1

Rewind recognizes printed **DICT_4X4_50** identities and measures planar geometry in the browser. It cannot infer what a marker is attached to. There is no depth estimation, markerless recognition, visual language model, actuator or physical planner.

## Offline demonstration

1. With the existing virtual environment and configured database, run `make db-up`, `make db-check` and `make dev`. Sign in at [Rewind](http://127.0.0.1:5173/rewind). Use `pnpm install --frozen-lockfile` under frontend after pulling the updated lockfile.
2. Select **Object tracking** and leave Synthetic selected. Choose six objects and four anchors. Press **Start demo**. No hardware or AI runtime is needed.
3. Wait for six stable sightings. Select **Reference arrangement**, choose tolerances and press **Remember arrangement**. Expand the validated reference to inspect normalized coordinates and headings.
4. Choose **State comparison**. Select a target ID and try Move, Rotate, Move and rotate, Exchange, Hide or Duplicate. Each choice renders a fresh scenario relative to Original. Restore scene returns the initial pixels. Camera shift moves the entire scene while the four anchors preserve board coordinates.
5. Remove an anchor to see comparisons pause. Try dim lighting, glare, noise, blur, a smaller size, perspective and partial occlusion. Empty and Negative contain no codes. Stop before selecting 12 or 16 objects. **Present** hides navigation. **Stop demo** ends the session and erases the reference.

[Dark comparison](../frontend/auth-e2e/auth.spec.ts-snapshots/markers-dark-linux.png) · [Light comparison](../frontend/auth-e2e/auth.spec.ts-snapshots/markers-light-linux.png)

## Printing and calibration

Open **Marker setup** or download the [A4 PDF](../frontend/public/markers/rewind.pdf) and [individual SVGs](../frontend/public/markers/). Print single-sided on matte white paper at actual size, with scaling off. Check the PDF black squares measure 42 mm. Page one contains IDs 0–5 and page two adds 6–17. Keep at least 6 mm of white space on all sides, with the label outside it. SVGs use a 48 mm square. Cut around the margin, keep each marker flat and use one distinct identity per object.

Page three gives the clockwise layout of 46 top left, 47 top right, 48 bottom right and 49 bottom left. For a larger workspace mount the four anchors around its perimeter in this order. Keep anchor centers on a rectangle and object faces in the same plane. Allow enough space for the objects and their margins. The A4 layout illustrates placement and is not sized to fit the entire extended set. Avoid glare and shadows.

Run `make generate-markers` to recreate the PDF, SVGs and generated code table from the pinned OpenCV dictionary. `make test-marker` uses the existing Fedora pdftoppm utility to rasterize all pages and Chrome to decode the pages and SVGs. The independent payload check compares all 50 codes with the first rotation in [OpenCV 4.12 predefined dictionaries](https://github.com/opencv/opencv/blob/4.12.0/modules/objdetect/src/aruco/predefined_dictionaries.hpp). This checks the generator against published bits, while print decoding uses the runtime implementation.

## Pixel path and dependencies

CameraSession owns acquisition, display, timers and cancellation. VisionSession consumes frames from video or generated canvas. It uses the same MarkerDetector for either source. The 96 × 54 diagnostic path remains separate. Recognition samples at most once every 100 ms, crops the normalized region in source pixels, scales down proportionally when necessary to fit 1280 × 960 and transfers one RGBA buffer to a dedicated worker. No waiting queue. Busy frames are discarded. Only pixels reach the detector. Expected identities, reference positions and synthetic scenarios stay out of the worker.

[TechStark OpenCV.js](https://github.com/TechStark/opencv-js) 4.12.0-release.1 is pinned with integrity in the pnpm lockfile. It is the only added package. The [Apache 2.0 license](../frontend/public/markers/OPENCV-LICENSE.txt) ships with the application. We considered js-aruco2 for a smaller JavaScript implementation. The verified OpenCV build supplies both the standard dictionary generator and detector, simplifying compatibility with printed assets. The trade-off is a separate 10.87 MB production JS asset including WebAssembly and 128 MiB of linear memory per active worker. Vite emits a local URL. Only a recognition worker loads that asset. No runtime CDN, Python vision library, GPU inference or external service is used.

The worker converts RGBA to gray and invokes aruco_ArucoDetector.detectMarkers with the predefined dictionary. Native matrices and vector items are deleted in a finally block. Termination releases the worker and its detector instance. More than 64 decoded candidates, initialization failure or a ten-second worker timeout fail closed. Delayed results from an old crop, session or synthetic selection are discarded. Results older than one second are discarded and stale inventory is withdrawn. The renderer never supplies a substitute identity.

## Coordinates and evidence

Each version 1 snapshot includes frame sequence, monotonic browser time in ms, source dimensions, coordinate mode and rows. Rows include ordered source corners, projective center, normalized image center, mean opposing edge lengths in pixels, shortest side, side ratio, heading, tracking state and streak. The timestamp describes sampling, not sensor exposure. The in-memory plane includes numeric anchor points and transformation helpers. A future Core contract should serialize only validated numeric observations and their coordinate space.

Crop offsets and scale are reversed before measuring geometry. The SVG shares the video's aspect ratio and viewport. Mirroring affects drawing only. Coordinates increase rightward and downward. The top edge sets clockwise heading in degrees, with circular angular distance. In image mode the heading uses source pixels and reference position uses image fractions. A camera change can look like object motion in this mode.

Four current unique anchors must form an ordered convex quadrilateral inside the image. Reject short edges below 0.15 normalized units, successive cross products below 0.05, singular solves and excessive corner round-trip error. Solve eight projective constraints with partial pivoting to map the anchor centers onto the unit square. Compute the reverse map for reference display. Recompute each frame. With any missing or invalid anchor, comparison abstains. Unit-square angles can differ from physical angles on a rectangular board. Four correspondences alone cannot detect every plausible rearrangement of anchors. Keep them fixed. No metric scale is implied.

An edge below 18 source pixels or shortest/longest side ratio below 0.45 makes a detection uncertain. Duplicated IDs are ambiguous. Stable matching requires 3, 5 or 8 observations. Movement above 0.012 normalized units or 5° restarts the streak. Otherwise blend equal weights of current and previous position and shortest angular difference. The overlay blends nearby corners within 0.6% of source width to reduce jitter without altering raw measurements. Inventory and comparisons use smoothed pose. A missed identity is temporarily unobserved for one second, then lost. History expires at 2.5 seconds. Missing reference IDs remain unconfirmed. There is no proof of physical absence.

Only stable, unique observations can enter a nonempty session reference. Check the inventory for completely unseen objects before saving. The versioned reference stores poses, calibration mode, anchor geometry, revision and tolerances. Changing tolerances takes effect on capture or replacement. Compare Euclidean distance in normalized coordinates and circular heading distance independently. Defaults are 4% and 15°. Mutual proximity to the other's reference suggests an exchange. These continuous positions have no invented slot IDs. Counts for displacement and rotation overlap. Colors are supplemented with IDs, shapes and textual evidence.

## Permission and lifetime

Live analysis needs an operator or administrator with the current permissions, explicit marker consent, Start Camera and separate browser permission. Switching from preparation ends the previous capture. Core authorizes rewind.markers and binds the camera, preview, analysis and reference policy versions. Check and stop messages must use the same scope. The [existing lease limits and browser trust boundary](CAMERA.md) apply. No raw images, detected positions, tracking history, identity labels or references are submitted to Core. The existing persistent storage action remains closed. Synthetic input accesses no protected media or backend analysis operation.

Stop, session termination, source changes, loss of authorization, page exit, hiding and unmount release resources. A region change or resolution transition invalidates tracking and reference data. Missing anchors invalidate calibration while preserving the reference for reacquisition. Reset workspace restarts tracking and clears the remembered arrangement. Clear reference removes only the baseline.

## Separate physical acceptance · unverified

Obtain fresh permission for each specific device and invocation first. Use a private, empty work area with only the printed fixtures. Never capture screen images, store frames or expose personal material.

1. Complete the [camera checklist](CAMERA.md) with separate consent. Start a new Object tracking session using Camera. Verify an unchecked application grant blocks activation even after browser permission.
2. At the actual reported resolution verify all anchors and six distinct labels. Check corners, orientation, mirror, grid, ROI and stable position against the printed layout. Record only non-sensitive aggregate notes.
3. Remember the arrangement. Move and rotate one piece, swap two others, cover a marker briefly, duplicate an ID and remove an anchor. Check that unchanged objects remain correct and uncertain cases abstain. Return the pieces and verify from fresh sightings.
4. Without moving the anchors, gently change camera viewpoint. Check the calibrated overlay and abstention on lost geometry. Stop immediately if a private item enters view.
5. Stop and verify the camera indicator clears, the reference disappears and no automatic restart occurs. With fresh consent separately test revocation and interruption. Use the Fedora troubleshooting steps in the camera guide.

Future markerless detection needs independent data, licensing, evaluation and consent. Future Core planning must revalidate freshness, uncertainty and policy before issuing any guidance. Neither capability is included here.

## 03B.3B.1 · Reliability

The [observation rules](OBSERVATION_QUALITY.md) now gate reference capture and pose comparisons. Open Setup and measurements to inspect exposure, contrast, marker stability and rate. Double dashed circles identify missing reference sightings. Choose Combine visual disturbances to layer light, reflection, blur, noise, horizontal shift and scale over one base change. Use [manual physical acceptance](OBSERVATION_QUALITY.md#manual-fedora-acceptance--unverified) only under separate authorization.
