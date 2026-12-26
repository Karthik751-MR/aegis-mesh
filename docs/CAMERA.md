# Rewind camera preparation · Phase 03B.3A

For the optional Phase 03B.3B processing path see [marker vision](MARKER_VISION.md). The phase 03B.3A details below describe preparation alone.

Sign in at [Rewind](http://127.0.0.1:5173/rewind) after following the [local setup](../README.md). Start demo uses generated shapes. No camera or AI runtime is needed. Choose a pattern, resolution and processing rate before starting. Use Present to hide navigation and Stop demo to change inputs. Failure never switches sources.

## Trust boundary

Rewind owns the video element, local device choice, session controller, frame sources and scene processor under frontend/src/rewind. Core owns identity, policy, consent records and audit. The FastAPI router exchanges only [control messages](API_CONTRACTS.md). Neither the API nor PostgreSQL receives pixels, device IDs, labels, regions, metrics or browser permission state. No image upload, audio, recording, frame export or browser storage. Browser and operating system memory management remain outside application control.

An operator or administrator with governance.own and consent.manage must select Camera, check fresh consent and press Start Camera. A browser grant alone cannot start anything. Resolution is a preference. A selected device ID is exact and stays in the browser. A random attempt binds the Core grant to one start in this client. Core checks both rewind.preview and the parent rewind.camera policy version. A viewer can use synthetic mode.

A grant lasts at most 120 seconds from submission, shortened by session limits. Checks run two seconds after each response with a three-second request timeout and no automatic retries. Polling does not renew idle time. Revocation detection can therefore lag by roughly five seconds plus scheduling delays. The client also tracks a conservative local expiry. Core controls backend access. It cannot authenticate camera hardware, force a modified browser to release tracks, or prove that a person clicked consent. A grant records authorization, never evidence of capture.

Stop cancels animation, timers and listeners, releases all tracks, detaches video, clears working buffers and requests revocation. Navigation, unmount, hidden pages, page exit, track loss, permission changes, failed checks and processing errors end the session. A browser prompt may outlive cancellation. The controller blocks another pending prompt and discards any late stream. Startup times out after 20 seconds and a running source times out after 2.5 seconds without fresh frames. A failed stop request leaves the server ticket subject to expiry. No automatic resume.

## Frame processing

A FrameSource returns the latest video or canvas with native dimensions and sequence. A display callback samples distinct frames at 5, 10 or 15 fps. There is one synchronous processor and zero waiting frames. Preview rate counts observed changes per second. Browser video counters fall back to media time where unavailable, so this is an estimate of display updates. Skips count observed frames rejected by the sampler. Unobserved source gaps are separate.

Region sliders use source percentages. Round each endpoint independently in source pixels and subtract for width and height. The preview preserves aspect ratio. Mirroring changes only the display left edge to 100 − left − width. Reset selects the central 80% on both axes. Changing source dimensions or crop resets temporal comparison.

SceneProcessor samples the selected area at 96 × 54. This bounded main-thread readback keeps the interface simple. The fixed analysis raster can change apparent edge strength with aspect ratio. For each pixel use rounded 0.299R + 0.587G + 0.114B. Brightness is mean luma on 0–255, dark below 40 and bright above 215. Edge strength averages absolute horizontal and vertical neighbor differences. Motion averages absolute differences from the preceding processed luma plane. Below 3 is steady. These experimental thresholds are sensitive to noise, lighting and texture. They establish no recognition accuracy. Only one previous 5,184-byte plane and up to 300 recent latency values are retained between calls. Median and P95 use nearest ranks.

A future OpenCV adapter should implement FrameProcessor with a worker, one in-flight job, cancellation and explicit buffer disposal if computation grows. Any future physical recovery path needs separately authorized observations, planning and independent verification in Core. No objects, arrangements or physical actions are inferred here.

## Synthetic verification

Run `make test-vision` and `make benchmark-vision-synthetic` separately. Unit tests mock tracks. Browser tests replace media devices with generated canvas video and use disposable test accounts. Patterns include stationary, normal, dark, bright, blur, motion, resolution swap, interruption, removal and simulated 350 ms busy periods. The slow pattern drops work without blocking the UI. Visual baselines show deterministic idle patterns in [dark](../frontend/auth-e2e/auth.spec.ts-snapshots/rewind-dark-linux.png), [light](../frontend/auth-e2e/auth.spec.ts-snapshots/rewind-light-linux.png) and [mobile](../frontend/auth-e2e/auth.spec.ts-snapshots/rewind-mobile-linux.png) layouts.

## Separate manual acceptance on Fedora

Only proceed with fresh permission for a specific camera and session. Use an empty workspace with synthetic shapes, close other camera apps and disable screen sharing. Never save screenshots or frames.

1. With a configured local database run `make db-up`, `make db-check` and `make dev`. Sign in with an authorized role. Verify the camera indicator stays off during navigation, refresh and theme changes.
2. Choose Camera and a permitted device. Verify missing consent prevents start. Check consent, press Start Camera and deny the browser prompt. Verify the camera stays off.
3. With renewed consent allow video. Check the browser indicator, absence of microphone use, actual resolution, duration, measured rates, grid, mirror, region and reset. Confirm network requests contain control data only. Stop and verify the indicator clears.
4. Use a fresh authorized start for each interruption test. Switch tabs, navigate away, sign out, revoke consent from another session or wait for expiry. Verify release and no restart. Cancel a pending prompt and verify a late grant releases immediately. End by revoking browser permission.

Use the loopback origin consistently. If no device appears, check browser site settings and KDE camera privacy controls. Device names may remain hidden before permission. Close competing video apps, reconnect the selected device or try 640 × 480. For policy errors verify account permissions and both rules. For persistent stalls lower the rate. Use `make doctor` for separate metadata diagnostics. Sandbox visibility cannot establish physical availability. Never change drivers, SELinux or device permissions to bypass denial. Physical acceptance remains unverified.

## Synthetic Chrome measurements · 2026-12-26

Final standalone run on the Fedora host with a generated motion canvas, nominal 30 fps input and 10 fps sampler. Each row measures the same 96 × 54 scene processor including crop and readback. Times exclude pattern generation and rendering. No physical input or model inference.

| Source | Duration | Median | P95 | Processed | Effective fps | Skipped | Waiting frames | Reported JS heap (decimal MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 640 × 480 | 6.003 s | 0.30 ms | 0.40 ms | 61 | 10.16 | 120 | 0 | 33.33 → 40.97 |
| 1280 × 720 | 6.013 s | 0.50 ms | 0.70 ms | 61 | 10.14 | 120 | 0 | 40.97 → 47.51 |

Both runs saw zero source sequence gaps. Effective fps divides processed count by duration and includes the initial sample. Waiting depth is zero by construction. The two rows shared a browser page. Heap snapshots include unrelated page allocations, exclude some browser buffers and were taken without forced garbage collection. These short runs cannot establish long-term memory stability.
