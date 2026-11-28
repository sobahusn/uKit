## 1. Product Summary & Core Capabilities

**uKit** is an offline-first all-in-one file utility app for Android and iOS. All UI copy, code comments, and error messages must strictly be in **English**. Users either drop/pick files into a **Contextual Smart Dropzone** or choose from a categorized **Brutalist Tool Grid**:

1. **PDF Manipulation (`pdf-lib` & `react-native-pdf-thumbnail`):**
   - Merge multiple PDFs (with drag-to-reorder).
   - Split/extract specific page ranges (e.g., `1-3, 5`).
   - Rotate pages (`90°`, `180°`, `270°`).
   - Image(s) to PDF (`A4`, `Letter`, or `Fit Image`).
   - PDF pages to high-res `JPG`/`PNG` images.
2. **Image Optimization & Conversion (`expo-image-manipulator`):**
   - Smart compression with quality presets/slider (`10%–95%`) and before/after byte delta.
   - Format conversion (`JPG <-> PNG <-> WEBP`).
   - Resize & aspect-ratio crop (`1:1`, `4:3`, `16:9`, `Free`).
3. **Markup to PDF (`expo-print`):**
   - Convert Markdown or HTML text/files into printable PDFs.
4. **System Utilities (`expo-file-system` & `expo-sharing`):**
   - Local processed history, storage meter, and one-tap cache cleanup.
   - Local workspace profile & conversion defaults in Settings.

---

## 2. Directory Structure (`src/` layout)

```text
ukit-mobile/
├── .agents/
│   └── skills/
│       └── effect-ui-architecture/
│           └── SKILL.md
├── src/
│   ├── app/                          # Expo Router screens ONLY
│   │   ├── _layout.tsx               # Root Stack & Effect Runtime Provider
│   │   └── (tabs)/
│   │       ├── _layout.tsx           # Brutalist Bottom Tab Bar (Home, History, Settings)
│   │       ├── index.tsx             # Home (Hamburger Drawer + Smart Dropzone + Tool Grid)
│   │       ├── history.tsx           # Local History & Cache Manager
│   │       └── settings.tsx          # Settings & Local Account Profile
│   ├── core/                         # Effect Service Layers (Dependency Injection)
│   │   ├── FileSystemLayer.ts        # Wraps expo-file-system & expo-sharing
│   │   ├── PickerLayer.ts          # Wraps expo-document-picker & expo-image-picker
│   │   └── EnginesLayer.ts         # Wraps pdf-lib, expo-image-manipulator, expo-print, pdf-thumbnail
│   ├── features/
│   │   ├── workspace/                # Main @effect/ui-native Component
│   │   │   ├── Workspace.schema.ts   # WorkspaceModel & TaggedEnum Messages
│   │   │   ├── Workspace.commands.ts # Async Effect Commands (Pick, Process, Save, Share)
│   │   │   ├── Workspace.update.ts # Pure state reducer
│   │   │   └── Workspace.view.tsx    # Native.component brutalist UI
│   │   ├── home/                     # Home Drawer & Tool Filter @effect/ui-native Component
│   │   ├── history/                  # History & Cache @effect/ui-native Component
│   │   └── settings/                 # Settings & Profile @effect/ui-native Component
│   ├── components/
│   │   └── ui/                       # Brutalist UI primitives (#252627 / #F2EFE9 / #E5A93C)
│   └── utils/
│       └── mimeDetector.ts           # Maps extensions/MIME types -> available uKit actions
├── tests/
│   ├── mocks/
│   │   └── react-native.ts           # Lightweight RN stub for Node/Vitest execution
│   └── Workspace.story.test.ts       # Deterministic state transition tests (@effect/ui/testing)
├── AGENT.md
├── DESIGN.md
├── PLAN.md
├── app.json
├── metro.config.js
├── tsconfig.json
├── vitest.config.ts
└── package.json
```
