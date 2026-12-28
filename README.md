# Kinesis Lab — 3D Biomechanical Animation Studio

An interactive, real-time 3D web lab and studio built to solve the classic failure modes of AI-generated 3D character animations — broken hands, sliding feet, knee snaps, stiff counter-rotation, robotic arms, and looping hitches.

Directly inspired by the 7 biomechanical principles that turn weak AI 3D animation prompts into production-ready skeletal locomotion:

1. **Locomotion Biomechanics Research Briefs** — Grounded movement models (inverted-pendulum walk vs. spring-mass run, gait phases, spinal coupling, arm kinetic chains) built into 7 curated locomotion presets before keyframes are generated.
2. **Calibrated Gait Parameters** — Live physical controls for cadence (SPM), stride length (m), torso forward lean, stance duty factor, CoM bounce, step width, foot clearance, and crouch offset with real-time derived velocity (`m/s`, `km/h`) and cycle duration.
3. **Anatomical Joint Limits (ROM Clamping)** — Physiological range-of-motion guards for elbow flexion (`>= 0°`), wrist flexion/extension, wrist radial/ulnar deviation (eliminating broken AI hands), forearm pronation, knee hinge flexion, ankle pitch, hip reach, and spinal twist — with live visual ROM gauges and joint breach highlighting.
4. **Hybrid Foot-Planting IK + Hip-Driven FK Leg Recovery** — Analytical 2-bone Law-of-Cosines IK with forward knee pole vector and soft-extension knee damping locks stance feet cleanly on `y = 0` (with heel-strike → flat-foot → forefoot-ball pivot kinematics), blending smoothly into hip-driven FK recovery during swing.
5. **Pelvis–Torso Counter-Rotation & Head Stabilization** — Independent axial pelvis yaw, pelvic obliquity (hip drop), lateral CoM sway, opposing thoracic counter-rotation, and vestibulo-ocular head gaze stabilization.
6. **Cascading Arm Follow-Through & Phase Offsets** — Tunable phase lag across Shoulder → Elbow → Wrist with live SVG phase-wave telemetry and relaxed natural finger curl.
7. **Automated Biomechanical QA Audit** — Full-cycle diagnostic harness checking **Foot Sliding (`mm/s`)**, **Joint Snapping (`°/s`)**, **Anatomical ROM Compliance**, **Loop Seam Continuity (`C0/C1`)**, and **Ground Plane Clearance**, comparing a **Left: Bad Prompt (Naive FK)** baseline against the **Right: Proper 7-Tip Setup** in real time.

---

## Key Features

- **Real-Time Split Compare (`Bad Prompt` vs `Proper Setup`) & Single Studio View** with synchronized OrbitControls, calibrated 1.00 m scrolling treadmill floor, and camera presets (`3/4`, `Side`, `Front`, `Top`, `Hands Close-Up`).
- **Custom 3D Model Loader & Retargeter** — Drag and drop any `.glb` or `.gltf` rigged humanoid (Mixamo, ReadyPlayerMe, VRM, Unreal/Blender standard naming) to auto-normalize scale and drive it live with the biomechanical solver.
- **Biomechanical Debug Overlays** — Toggle Foot IK Contact Rings, Center-of-Mass Plumb Laser & Head Gaze Ray, Motion Trails (ankles, wrist, head), X-Ray Skeleton view, and live ROM-breach joint highlights.
- **7-Tip AI Prompt Compiler** — Generates copy-ready, structured biomechanical animation specifications for Three.js, Blender Python (`bpy`), Unity/Unreal, or universal AI 3D coding agents.
- **Production Exports**:
  - **Animated `.glb`** — Baked 60 fps seamlessly looping glTF 2.0 binary (`GLTFExporter`)
  - **Keyframes `.json`** — Full parameters, biomechanics brief, QA report, and 60-frame track dump
  - **Blender `.py`** — Ready-to-run `bpy` script setting anatomical `LIMIT_ROTATION` constraints and cyclic keyframes
  - **QA Audit `.md`** — Side-by-side Naive vs. Proper verification report

---

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite in your browser.

### Run Automated Biomechanical QA Tests

```bash
npm test
```

### Build for Production

```bash
npm run build
```

---

## Architecture

```text
src/
├── biomechanics/
│   ├── types.ts              # Typed 7-tip locomotion, ROM, and QA schemas
│   ├── presets.ts            # Tip 1: Biomechanics research briefs & 7 movement presets
│   ├── limits.ts             # Tip 3: Physiological joint ROM limits & clamping engine
│   ├── ikSolver.ts           # Tip 4: Analytical 2-bone leg IK with pole vector & soft knee
│   ├── locomotionSolver.ts   # Tips 2–6: Hybrid IK/FK solver + Naive "Bad Prompt" baseline
│   └── qaAuditor.ts          # Tip 7: Full-cycle QA verification engine
├── engine/
│   ├── rigDimensions.ts      # 1.76 m human anthropometric skeleton proportions
│   ├── mannequinRig.ts       # Sculpted 3D articulated humanoid rig + overlays
│   ├── glbRetargeter.ts      # GLB/GLTF loader & humanoid bone auto-retargeter
│   └── studioViewport.ts     # Dual-scene Split Compare & Single Studio WebGL renderer
├── export/
│   ├── promptCompiler.ts     # 7-tip AI animation prompt & rig spec generator
│   └── exporters.ts          # Animated .glb, JSON keyframes, Blender .py, QA Markdown
├── ui/
│   └── phaseChart.ts         # Tip 6 arm kinetic-chain phase lag SVG chart
└── __tests__/
    └── biomechanics.test.ts  # Vitest biomechanical & QA verification suite
```

## License

MIT
