# INTERPOLATITATE

An experimental image metamorphosis laboratory by Astral Trash. Import stills, sequence them, and bend the spaces between them.

## Run
Open `index.html` in a modern browser or publish the repository root as a static site. No build command, dependencies, account, or server are required. For Netlify the publish directory is `.`.

## Engine
- The 20×20 correspondence field uses a global sampled translation estimate plus independent coarse-to-fine luminance/gradient patch matching in both directions.
- A WebGL fragment shader inverse-warps both images and mixes them with adjustable blend softness. It is deliberately approximate, especially for unrelated images, occlusions, and repeating textures.
- Four engine modes: flow, block correspondence, vorticity warp, and an unmodified crossfade reference.
- The abuse panel performs seeded local correspondence corruption, spatial curl/stretch, region-specific time offsets, hard seams, RGB displacement, and contour interference. Exact keyframes are preserved.
- Default locked-edge mapping smoothly limits out-of-frame displacement; reflected and raw-smear modes are optional.
- Time Lab recursively renders parent-pair midpoints and inserts them into the keyframe sequence. One or two passes preserve running time, with optional ancestor bleed and per-generation mutation. Restore the sequence before the last bake if needed. A 16-new-frame/48-total-frame guard limits memory use.
- Feedback uses two GPU textures to carry the previous composited frame into the next frame, with frame-time-scaled persistence, advection, rotation, expansion, chromatic echo, four mechanisms, and optional keyframe protection. It is off by default, has four presets, and resets on scrubbing, loop wrap, resolution or setting changes. Recursion baking uses the core morph without live history.
- Drag or reorder keyframes, set individual durations, scrub, select timing curves and loop/ping-pong/once playback, and choose common aspect ratios.
- Save a PNG or record a canvas video using the browser's actual supported MP4/WebM formats.

Images are processed locally. Imported working images are capped at 1600 pixels on the long edge; video output currently tops out at 1440 pixels. WebGL-unavailable browsers use a clearly labeled crossfade fallback.

## Verification and limitations
The JavaScript syntax and synthetic translated-image bidirectional correspondence test pass in Node. Run `node test-math.cjs` to repeat. Both shaders compile and link in a Linux GLES2 context; a GPU test confirms recursive history compositing and exact zero-retention output (`python3 test-shaders.py`, requires EGL/GLES2). Browser interaction, mobile Safari and video export have not yet been verified on devices. Export is a real-time MediaRecorder capture, not deterministic offline encoding; under load it can drop frames. MP4 availability depends on the browser and cannot be guaranteed. The app does not yet include a neural interpolation model, project persistence, or deterministic offline video rendering. Feedback uses actual recorded frame intervals; a dropped frame or different frame rate can change the result.
