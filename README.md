# Funzora Motion Lab

**More than just play.** A local Magic Mirror prototype for Funzora in Mahara, Kadawatha. One player moves in front of a webcam and Leo the lion, Zora the tiger or Bop the robot follows their pose on the 3D stage. Choose a character in the stage’s upper-left corner.

## Run locally

Use Node.js 22.12 or newer and a current desktop Chromium browser with WebGL 2. The prototype also has a local CPU fallback for browsers that cannot run the GPU worker.

```sh
cd ~/developer/funzora/funzora-motion-lab
npm ci
npm run dev
```

Open [the local development server](http://localhost:5173). If npm reports a registry authentication error in your local configuration, use `npm --userconfig=/dev/null --registry=https://registry.npmjs.org ci` for this project. Installation fetches npm packages. The checked-in Holistic Landmarker, Pose Landmarker Lite and Face Landmarker models and the WASM and worker prepared from the npm installation are served locally. The application can run offline after installation.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

Use [the local production preview](http://localhost:4173) to test the built application or benchmark on the installation hardware. Vite binds to localhost. When serving `dist/` with another local server, preserve the Content Security Policy and Permissions Policy headers from `vite.config.ts` and serve WASM as `application/wasm`.

## Tracking modes

Choose a tracker while the camera is stopped. **Holistic** runs the local MediaPipe [Holistic Landmarker model](https://storage.googleapis.com/mediapipe-models/holistic_landmarker/holistic_landmarker/float16/1/holistic_landmarker.task) in one CPU worker. It samples the body, face and hands together. Each valid hand refines the wrist direction using the vector from wrist to middle knuckle. The skeleton footer counts the palms used in the current sample. The avatars have no individual finger controls. Face animation can be switched off, though the combined model still processes faces locally.

**Pose + Face** uses separate workers and can be faster. It can also crop around distant faces. If the Holistic worker fails, the app falls back to local Pose Lite on the main thread and a separate face worker when expressions are enabled. Compare inference FPS and latency with the actual camera and lighting before deciding which mode to use.

## Try the Magic Mirror

1. Choose **Default camera** for the Mac’s built-in webcam, or select a device under **Camera source**. Click **Start camera** and allow the browser to use it. If needed, grant the browser camera access in macOS **System Settings → Privacy & Security → Camera** and reopen the browser.
2. Stand facing the camera in even light, with some space around your hands and feet. Hold still briefly while the stage says **Calibrating**. It should then say **Tracking live**.
3. Raise one hand, then the other. With **Mirror** on, your character raises the hand on the same side of the screen as the mirrored preview. Turn **Mirror** off to match the non-mirrored camera view.
4. Try waving, a small jump, a squat, leaning your head, stepping sideways, or kicking gently in place. Clap with your hands visible in front of your chest to trigger the sparkle burst.
5. Step out of view and check that the character eases back to idle. Step in again to resume. Use **Recalibrate** after changing the camera or player distance. **Reset character** clears the current pose and smoothing history. Live poses resume on the next valid sample.
6. **Character only** hides the development panels while keeping the camera status and stop control accessible. **Fullscreen** expands the current layout. Click **Stop camera** when done.

Upper-body motion is available if your feet are out of frame. Full-body framing is needed for stable ground alignment, squats, kicks and jumps. Hands and feet can lose accuracy during fast motion or occlusion. The whole-body model estimates joint positions and does not provide individual finger tracking.

## Facial expressions

**Expressions** is enabled by default. Click the smile button on the stage to turn facial animation on or off independently of the body. When the button reads **Face live**, smile, wink with either eye, raise your eyebrows, frown, open your mouth, or make an O with your lips. The same controls animate Leo, Zora and Bop. Mirror mode swaps left and right facial movements as well as limbs.

Face tracking can work at a desk with only your head in frame. For full-body play, face the camera in good light. If the face is too small, move closer. During a brief miss, the character holds its expression for up to 290 ms and then relaxes into its idle smile. If the face worker is unavailable, body tracking can continue.

In Pose + Face mode a separate local worker samples the same camera stream up to about 22 times per second and drops frames while busy. It uses the pose landmarks to crop around the player when possible. The worker translates MediaPipe blendshape scores into eight animation controls and discards the frame. It sends only those controls to the renderer, which smooths them and drives Leo’s and Zora’s facial meshes and Bop’s visor. The camera and AI performance readouts refer to the camera and body tracking pipeline.

## Architecture

| Module | Responsibility |
| --- | --- |
| `camera/` | Opt-in camera lifecycle, device selection, frame timing and a single in-flight inference frame. |
| `tracking/`, `workers/` | MediaPipe Holistic or Pose Landmarker in VIDEO mode. Pose Lite uses GPU-first inference in a classic Web Worker, CPU retry when the GPU is unavailable and a local main-thread CPU fallback for browsers that cannot run the worker. |
| `motion/` | Visibility gating, One Euro filtering, mirror mapping, player calibration and quaternion retargeting into a fixed-size rig. |
| `characters/` | Articulated Three.js character and a semantic rig adapter with bind offsets, parent relationships and floor contact points. |
| `rendering/` | Independent Three.js render loop and 2D pose view. Character joints update through mutable references between inference results. |
| `gestures/`, `games/`, `effects/` | Reusable gesture detection, Magic Mirror event routing and clap particles. |
| `store/` | Zustand controls, camera and tracking status, and periodic performance summaries. |

The worker returns normalized image landmarks for display and calibration, and 3D world landmarks for animation. Mirroring reflects the horizontal axis and swaps paired joints. The limb solver uses fixed segment lengths and limits the joint bends. The character holds confirmed foot contacts in stage coordinates and corrects ground penetration. Calibrated foot and hip movements indicate takeoff, and gravity determines the jump arc. During short occlusions a joint can reuse its last reliable point. Missing tracking beyond a short grace period eases the character to idle.

Debug metrics refresh twice per second. Confidence averages shoulder and hip visibility. Processing latency estimates time from the browser’s capture or presentation timestamp to the render callback that first uses the pose. An external high-frame-rate recording of a consented test would be needed to measure motion-to-photon latency. Targets for the eventual installation are 60 render FPS, 25–30 inference FPS, and under 100 ms motion-to-photon latency. Benchmark with the intended camera, display, distance, lighting and player range before making hardware decisions.

## Character animation

Leo is the default character. The original textured Meshy model had no skeleton. The optimized copy in `public/characters/leo.glb` has 16 joints including the tail and seven custom expression shapes. The rig shares the existing bone names and uses matching leg lengths and shoe contacts in `FootPlacement.ts` and `Leo.tsx`. Expressions deform the original smiling face, so closed lips and blinks are approximations.

The articulated tiger uses local Funzora turnaround artwork in `public/characters/zora.png`. The mapping in `zoraGeometry.ts` uses pixel coordinates from that 1672 × 941 sheet. Update the profiles and texture coordinates together if the illustration or layout changes. The header and favicon use Funzora website assets.

All three characters share the joint driver in `AnimatedRig.tsx`. The camera-off greeting gives way to live posing on startup. The shoulder rises during an overhead reach, the feet level on contact, and the fixed stage framing reserves room for jumps and lateral movement. Reduced motion disables the idle greeting and secondary animation.

## Motion stability

Calibrate standing upright with both feet visible. Hold still for a few seconds and read **Raw joint jitter** and **Filtered joint jitter** under **Performance**. They report frame-to-frame angular RMS for the main body joints during low-motion samples. A dash means there were too few quiet samples in that interval. **Rejected landmarks** counts spikes discarded in the interval. **Foot lock error** estimates the distance between a rendered ankle and its world-space anchor in stage centimeters. These values are useful for comparison on the same camera and are estimates of tracking and rig motion.

Raise one arm slowly, hold it up, squat with both feet visible, then hop and land. The stage framing stays fixed. Confidence gating, outlier rejection, adaptive filters and joint rotation limits stabilize the pose. Two-bone inverse kinematics constrains the direction of the bend and solves for anchored feet. A hop requires both ankles to leave the calibrated floor and the hips to rise. After takeoff, stage gravity drives the descent and a short landing compression absorbs the contact. Zora’s weighted elbow and knee meshes bend with the same rig. Blinks and winks use different opening and closing thresholds, and the mouth and brows use small dead zones.

This is single-camera retargeting. Feet obscured by furniture or outside the frame cannot supply reliable ground contact. The current Zora still uses procedural body meshes with the original textures. An artist-authored continuous skin can replace those meshes using the same rig controls. Interactive objects and environmental physics are a separate milestone.

## Privacy and participation

The camera opens only after **Start camera** and browser permission. A live indicator remains visible in both layouts. The app processes frames and landmarks in memory, with no recording, uploads, analytics, identity matching or microphone. Stop releases the media tracks and both workers and clears expression values. Turning off **Expressions** clears the animation controls and, in Pose + Face mode, stops the face worker. At Funzora, an operator should explain the camera to the child and accompanying adult before opting in.

## Future work

- Add an adapter for Toby’s rigged GLB with a bone map, bind-pose transforms and sole contacts. Apply the same contract to Lia, Zora and future characters. Blender can be used to refine assets before import.
- Reuse gesture events and calibrated hand locations for Balloon Pop, followed by collision, scoring, timers and audio for additional games.
- Add persistent per-player tracking IDs in memory, player assignment and one rig per tracked player for 2–4 players.
- Benchmark on physical hardware and add local kiosk startup, operator controls and recovery from camera disconnects.

## Tracking resources

The locally supplied models are Google’s MediaPipe Pose Landmarker Lite and Face Landmarker, both float16 revision 1. [Face model](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) · [Face Landmarker documentation](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker)

The WASM files come from the pinned `@mediapipe/tasks-vision` package. [Model download](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) · [MediaPipe Pose Landmarker documentation](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker)
