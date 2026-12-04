# 1-of-1 Three.js Replica Guide & Master Prompt (`Ricks Clips` / `@ZelvaStudio` 2.5D Hybrid Style)

> **Reference Shorts Analyzed (Frame-by-Frame):**
> - **Reference 1:** `https://youtube.com/shorts/NpRAk-5VKlo` — *"Why Astronauts Can't Flush in Space"* (`61s`, `9:16`)
> - **Reference 2:** `https://youtube.com/shorts/7dGWuCeZ8Ic` — *"The Prisoner Who Tunneled Into a Bank"* (`55s`, `9:16`)
>
> **Skill Repositories Integrated:**
> - `cloudai-x/threejs-skills` (`three@0.186` modern APIs: `Timer`, `ACESFilmicToneMapping`, `RenderPipeline` / bloom, `WebGLRenderer` / `WebGPURenderer`)
> - `AustinZ21/cinematic-skills` (explicit camera start, move, stop, and scene invariants)
> - `JuneYaooo/rea-video` (shot-by-shot `VIDEO.md` timeline decomposition)
> - `bradautomates/claude-video` (frame + transcript verification)
> - `anthropics/skills/tree/main/skills/webapp-testing` (Playwright headless canvas frame capture & visual QA)

---

## 1. Visual Anatomy of the Style (What Makes It 1-of-1)

### A. Characters: 2D Ink-Outlined Stickmen Living in 3D Space
Do **not** model realistic 3D humanoids. Characters are **flat 2D vector/canvas-drawn sprites placed on 3D planes** (`PlaneGeometry` with `alphaTest: 0.5`, `side: THREE.DoubleSide`, `castShadow: true`) so they cast **real 3D shadows** onto 3D floors and walls:
1. **Torso:** Rounded pill/capsule (`height:width ≈ 1.9:1`), `3.5px–4.5px` uniform black ink outline (`#111111`), flat or subtle 2-stop vertical cel-gradient fill (e.g., `#F59E0B` prison orange, `#EAB308` yellow vest, `#DC2626` red suit, `#7C3AED` purple suit, `#FFFFFF` lab/flight shirt). Add crisp 2D badges, collars, buttons, or `"NEW GUY"` name tags.
2. **Head:** Large circular/slightly oval cream-white circle (`#FFFDF8`) with `#111111` ink outline, stylized hair tuft/bun/cap, and **high-contrast 2D facial rig**:
   - **Eyes:** Oversized white ovals with black ink borders; pupils dart, shrink on shock, or half-close under heavy eyebrows on suspicion/smugness.
   - **Mouth:** Swap-frame expressions (`O` shock, gritted teeth, smirk, animated vowel shapes synced to narration).
   - **Sweat drops / Stress lines:** 2D cyan/white teardrop decals near temple on panic.
3. **Limbs:** Pure black rubber-hose tube strokes (`#0F0F12`, rounded caps, 2-segment elbows/knees, no realistic fingers—simple rounded mittens/blobs).
4. **Animation Style:** Snappy pose-to-pose motion (`easeOutBack` on pops, subtle `sin(t * 4)` breathing/floating bob in zero-G, rapid limb swing on walking/digging).

### B. Environments & Props: Painterly Cel-Textured 3D Worlds
Every room, vehicle, tunnel, and prop is **real 3D geometry** (`BoxGeometry`, `CylinderGeometry`, `ExtrudeGeometry`, `LatheGeometry`) textured with **procedural `CanvasTexture` painterly / panel / halftone art** (never flat plastic, never photorealistic PBR):
- **Edges & Ink Definition:** Add crisp dark panel seams, painted rivets, or subtle inverted-hull/edge outlines (`EdgesGeometry` with dark `#111111` `LineBasicMaterial`) on key props (vault door, prison bars, toilet, shovel, beds).
- **Cutaway / Cross-Section Shots (Signature Signature Move):** Build multi-layered 3D subterranean/hull cutaways so the camera can pull back and show **two worlds at once** (e.g., street + bank above, layered orange/tan soil strata `#EA580C / #F59E0B / #FEF3C7` with brick shaft & tunnel below).
- **Diegetic 3D Screens:** Put readable emissive `CanvasTexture` UI inside the 3D scene (`NO FLUSHING TONIGHT`, `OFF COURSE`, `CAM 24 REC`, `CURRENCY 87%`, phone `No GPS Signal` screen).

### C. Lighting Setup (Exact Breakdown)
1. **Key Sunlight / Window Beam (`DirectionalLight`):**
   - Color `#FFF4E0` (warm daylight) or `#DCEEFF` (cool space/facility), intensity `2.4`, `castShadow = true`, `shadow.mapSize.set(2048, 2048)`, `shadow.bias = -0.0005`.
   - **God-Ray / Window Shafts:** Place an angled translucent cone/plane (`MeshBasicMaterial`, `transparent: true`, `opacity: 0.14`, `blending: THREE.AdditiveBlending`, `depthWrite: false`) slicing diagonally from prison/cockpit windows across the character.
2. **Cool Ambient / Sky-Ground Fill (`HemisphereLight`):**
   - Sky `#7DD3FC`, Ground `#1E293B`, intensity `0.85` — keeps shadows rich slate-blue instead of muddy black.
3. **Practical Accent Lights (`PointLight`):**
   - Warm orange glow (`#FB923C`) inside underground dig holes/fires.
   - Red/green indicator glow (`#EF4444` / `#22C55E`) on consoles, alarms, and thruster exhaust.
4. **Renderer & Color Pipeline (`three@0.186`):**
   - `renderer.toneMapping = THREE.ACESFilmicToneMapping`, `toneMappingExposure = 1.15`, `outputColorSpace = THREE.SRGBColorSpace`.
   - Subtle selective bloom (`RenderPipeline` / `UnrealBloomPass`, threshold `0.85`, strength `0.45`, radius `0.35`) ONLY for emissive screens, sunlight flares, rocket plumes, and ice sparkles.

### D. Camera Language & Scene Direction (`9:16` Vertical `1080×1920`)
- **FOV:** `40°–45°` (`PerspectiveCamera(42, 1080 / 1920, 0.1, 500)`).
- **Shot Pacing:** Hard cut or `0.2s` cross-fade every `1.5s–3.0s` — **never** leave a static camera for >2 seconds.
- **5 Signature Camera Moves:**
  1. **Action Hook Push-In:** Start medium-close on stickman doing a physical verb (`flush`, `dig`), push in `8%` over `1.5s`.
  2. **Vertical / Cutaway Reveal Pan:** Smooth `easeInOutCubic` crane pull-back revealing the full cross-section (cell → underground strata → vault, or bathroom → full spaceship in orbit).
  3. **Whip-Orbit Macro:** Rapid 90°–180° orbit around a hero prop (e.g., water droplet freezing into hexagonal ice crystal in space).
  4. **Dutch Tilt Shock (`±4°` roll):** Snap camera roll slightly on plot twists / alarms.
  5. **POV / Screen Insert:** Tight framing on a handheld phone (`No GPS`) or cockpit HUD (`OFF COURSE`).

### E. Script Structure (`55–61s`, `140–160 words`, `~160 WPM`)
1. **0–3s Hook:** Immediate visual rule or bizarre premise (`"One flush in space can push a spaceship off course..."` / `"He dug a tunnel out of prison—straight into a bank vault."`).
2. **3–12s Setup & Stakes:** Establish location, side characters, and rule.
3. **12–28s The Twist / Complication:** Protagonist breaks the rule or makes a shocking choice (`steals only $1,000 and crawls BACK into prison`).
4. **28–48s Escalation / Mechanism:** Visual cross-section or macro proof showing *how/why* (`micro-thruster ice crystals`, `guards tearing the cell apart`, `smuggling cash in lunchboxes`).
5. **48–60s Payoff Punchline:** Final comedic or mind-blowing twist.

---

## 2. Master Prompt for Gemini / Antigravity (Copy-Paste Ready)

```markdown
You are building a deterministic, broadcast-ready 3D-rendered YouTube Short (1080x1920, 9:16 vertical, 60fps, 55–60 seconds) in **Three.js (`three@0.186`)** using an exact 1-of-1 replica of the **Ricks Clips / @ZelvaStudio 2.5D Hybrid Animation Style** (2D ink-outlined stickmen inside richly lit, painterly-textured 3D environments).

## Mandatory Tech Stack & Rules
- Use **Three.js r186** (`Timer` instead of `Clock`, `ACESFilmicToneMapping`, `SRGBColorSpace`, `PCFSoftShadowMap` 2048x2048).
- **Zero external AI video generators** and **zero external 3D model downloads** — generate 100% of 3D geometry, procedural painterly `CanvasTexture` surfaces, 2D animated stickman sprite sheets/layers, lighting, volumetric god-rays, particles, and camera keyframes directly in clean modular JavaScript/TypeScript.
- Build a deterministic `renderAtTime(tSeconds)` timeline controller (`0 <= t <= duration`) so the scene renders identically both in live interactive preview and headless Playwright frame-by-frame PNG/MP4 capture.

## Style Invariants (Must Never Break)
1. **2D Stickman Characters in 3D Space:**
   - Render characters onto high-DPI offscreen HTML5 Canvases (`512x1024`) mapped onto 3D `PlaneGeometry` rigs with `alphaTest: 0.5`, `castShadow: true`, `receiveShadow: false`.
   - Each character MUST have:
     - Uniform `#111111` ink outline (`4px–5px` on 512px canvas), rounded pill torso with 2-stop cel-shaded color + outfit details (collar, buttons, badge/name tag).
     - Large round `#FFFDF8` head, stylized hair tuft/hat, oversized expressive eyes (pupils track target, shrink on shock, half-lid brows on suspicion), and dynamic mouth swap shapes.
     - Thin pure-black `#0F0F12` rubber-hose arms and legs with elbow/knee bend joints and rounded mitten hands.
2. **Painterly-Textured 3D Worlds & Props:**
   - Generate procedural painterly `CanvasTexture` maps (subtle brushstroke grain, bevel shading, panel seams, rivets, soil strata, brick patterns, checkerboard tiles) for all 3D walls, floors, furniture, vehicles, and cutaways.
   - Add crisp dark edge definition (`EdgesGeometry` dark lines or painted trim) so 3D geometry blends seamlessly with the 2D ink characters.
   - Include at least one **diegetic readable 3D screen/sign** (`CanvasTexture` monitor, wall chart, or phone UI) and one **signature scale/cutaway reveal** (underground cross-section or exterior vehicle/orbit pull-back).
3. **Lighting & Atmosphere:**
   - Warm key `DirectionalLight` (`#FFF4E0`, intensity `2.4`) casting crisp grounded shadows from the 2D character planes onto 3D floors.
   - Cool `HemisphereLight` (`#7DD3FC` sky / `#1E293B` ground, intensity `0.85`).
   - Diagonal translucent volumetric window light shafts (`AdditiveBlending`, opacity `0.12–0.16`).
   - Selective `PointLight` practicals (warm `#FB923C` for underground/fire/lamps, `#EF4444` for alarms, `#38BDF8` for screens) + subtle bloom on emissives only.
4. **Cinematic Camera Direction (`PerspectiveCamera(42, 1080/1920, 0.1, 500)`):**
   - Never leave a camera static for more than 2 seconds.
   - Every shot in the JSON storyboard MUST specify exact `startPos`, `endPos`, `startLookAt`, `endLookAt`, `easing`, and `rollDeg` (use `±4°` Dutch tilt on shock beats).
   - Alternate every `1.5s–3.0s` between: Medium Action Hook -> Cutaway/Scale Pull-Back -> Character Reaction Close-Up -> Macro/Screen Insert -> Payoff Wide.
5. **5-Beat Story Script & Word-Synced Captions:**
   - Structure narration as: `0–3s Hook` -> `3–12s Setup` -> `12–28s Twist` -> `28–48s Visual Proof/Escalation` -> `48–58s Payoff Punchline` (~145–155 words total).
   - Overlay clean bottom-third **1–2 word centered bold white captions** with heavy black stroke (`-webkit-text-stroke` / `#000` shadow), zero background box, synced to narration timestamps.

## Deliverables to Generate
1. `src/story/storyboard.ts` — Full 5-act script, narrator cues, and shot-by-shot camera/character/lighting timeline (`duration: 56s`).
2. `src/engine/stickmanRenderer.ts` — High-DPI procedural 2D Canvas character rig (poses, eye expressions, mouth shapes, walk/dig/shock/talk cycles) returning Three.js `CanvasTexture`.
3. `src/engine/painterlyTextures.ts` — Procedural painterly `CanvasTexture` generators (metal panels, soil strata cutaway, brick, checkerboard tile, wood, diegetic HUD screens).
4. `src/engine/sceneBuilder.ts` — Full 3D sets, lighting rig, volumetric light shafts, particle systems, and `renderAtTime(t)` deterministic animation loop (`three@0.186`).
5. `src/app/` or `index.html` + Playwright export script (`scripts/renderFrames.mjs`) that captures `1080x1920` frames at 60fps and muxes with `ffmpeg` into a final YouTube Short MP4, plus a visual QA check confirming zero blank frames, visible grounded shadows, and crisp captions.

## Topic to Produce
[INSERT YOUR STORY / TOPIC IDEA HERE — e.g., "Why One Tiny Mistake in GTA 5 / Space / Prison Changed Everything"]
```

---

## 3. Recommended End-to-End Pipeline Using the 5 Skill Repos
1. **Plan & Decompose (`JuneYaooo/rea-video` + `bradautomates/claude-video`):** Break any reference Short into a `VIDEO.md` shot list (exact timestamps, camera start/stop, lighting cues, caption beats).
2. **Direct Shots (`AustinZ21/cinematic-skills`):** Lock each shot's `startPos`, `endPos`, `lookAt`, and invariants before writing Three.js code so Gemini never guesses camera motion.
3. **Generate 3D Scene (`cloudai-x/threejs-skills`):** Use `three@0.186` APIs (`Timer`, `ACESFilmicToneMapping`, `RenderPipeline`) with deterministic `renderAtTime(t)`.
4. **Verify & Export (`anthropics/skills/webapp-testing`):** Run Playwright at `1080x1920` viewport, step `renderAtTime(t)` across key timestamps, capture screenshots + frames, verify grounded shadows & legible captions, and mux with `ffmpeg -r 60 -c:v libx264 -pix_fmt yuv420p` into a ready-to-upload Short.
