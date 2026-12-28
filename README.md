# Kinesis Lab — 3D Modeling Technique Hub & Biomechanical Animation Studio

A modular **3D Modeling & Animation Technique Hub** paired with a real-time **3D Biomechanical Animation Studio**.

Choose, swap, customize, or import different 3D character modeling and animation techniques **before entering the studio** — so if you don't like one workflow, you can hide it, edit it, or plug in another (such as [`CheshireMew/character-3d`](https://github.com/CheshireMew/character-3d) or any public GitHub skill/repo).

## Pre-Studio Technique Hub (27 Pre-Bundled Reputable Techniques)

- **10 Industry-Standard Modeling Methodologies**: Digital Sculpting → Retopology → Baking, Box / Polygon Modeling, Subdivision Surface (Sub-D), Base-Mesh + Layered Kitbashing, Hard-Surface Boolean & Bevel, NURBS / Curve / Hair-Card Modeling, Cloth-Pattern Simulation, Procedural / Geometry Nodes, Parametric CAD, and Photogrammetry / 3D Scan Cleanup.
- **14 Reputable Open-Source GitHub 3D Pipelines & Skills**: [`CheshireMew/character-3d`](https://github.com/CheshireMew/character-3d), [`arjun988/blender-skills`](https://github.com/arjun988/blender-skills), [`EL4CTEO/blender-skills`](https://github.com/EL4CTEO/blender-skills), [`RobLe3/cc-blender-skill`](https://github.com/RobLe3/cc-blender-skill), [`ProfRino/Blender-MCP-Assembly-Skill`](https://github.com/ProfRino/Blender-MCP-Assembly-Skill), [`digitalkeed/blender-agent-skills`](https://github.com/digitalkeed/blender-agent-skills), [`zhuyansen/awesome-3d-skills`](https://github.com/zhuyansen/awesome-3d-skills), [`ahujasid/mcp-for-blender`](https://github.com/ahujasid/mcp-for-blender), [`EL4CTEO/rust-blender-mcp`](https://github.com/EL4CTEO/rust-blender-mcp), [`mifsopo1/MifBlender`](https://github.com/mifsopo1/MifBlender), [`Tencent-Hunyuan/Hunyuan3D-2.1`](https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1), [`microsoft/TRELLIS`](https://github.com/microsoft/TRELLIS), [`VAST-AI-Research/UniRig`](https://github.com/VAST-AI-Research/UniRig), and [`Seed3D/Puppeteer`](https://github.com/Seed3D/Puppeteer).
- **Core Biomechanical & Studio Workflows**: **7-Tip Biomechanical Locomotion** (`@maxt3chno`), **AI Mesh Cleanup & Retopology**, and **Stylized Character & Secondary Physics Rig**.
- **Add / Import / Hide / Swap**: Hide any built-in technique you dislike, import any public GitHub repo URL via **`+ Add Technique` → Fetch Repo**, or export/import your curated Technique Pack (`.json`).
- **Studio Adapts to Your Active Technique**:
  - Automatically applies layout (`Split` vs. `Single`), turnaround camera (`3/4`, `Front`, `Side`, `Back`, `Hands`), shading (`Shaded`, `Clay`, `X-Ray`), **Playbook** checklist tab, and merges your active modeling technique into the **Unified AI Prompt Compiler**.

---

## 7 Biomechanical Animation Pillars Inside the Studio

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
