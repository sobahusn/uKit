````markdown
# Implementation Plan: uKit Mobile (v1.0 — 100% On-Device)

## 1. Product Summary & Core Capabilities

**uKit** is an offline-first all-in-one file utility app for Android and iOS. Users drop or pick files in a single **Contextual Smart Dropzone**, and the app auto-detects file types to present only valid on-device actions:

1. **PDF Manipulation (`pdf-lib` & `react-native-pdf-thumbnail`):**
   - Merge multiple PDFs (with drag-to-reorder).
   - Split/extract specific page ranges (e.g., `1-3, 5`).
   - Rotate pages (90°/180°/270°).
   - Image(s) to PDF (A4, Letter, or Fit-to-Image).
   - PDF pages to high-res JPG/PNG images.
2. **Image Optimization & Conversion (`expo-image-manipulator`):**
   - Smart compression with quality slider (0–100%) and before/after byte comparison.
   - Format conversion (`JPG <-> PNG <-> WEBP`).
   - Resize & aspect-ratio crop (`1:1`, `4:3`, `16:9`, `Free`).
3. **Markup to PDF (`expo-print`):**
   - Convert Markdown or HTML text/files into clean printable PDFs.
4. **System Utilities (`expo-file-system` & `expo-sharing`):**
   - Local processed history & one-tap cache cleanup.
   - Instant native OS share sheet & local device save.

---

## 2. Directory Structure (`src/` layout)

```text
ukit-mobile/
├── src/
│   ├── app/                          # Expo Router screens ONLY
│   │   ├── _layout.tsx               # Root SafeAreaProvider, StatusBar, Effect Runtime
│   │   ├── index.tsx                 # Main screen (Contextual Smart Dropzone)
│   │   └── history.tsx               # Local conversion history & cache cleaner
│   ├── core/                         # Effect Service Layers (Dependency Injection)
│   │   ├── FileSystemLayer.ts        # Wraps expo-file-system & expo-sharing
│   │   ├── PickerLayer.ts            # Wraps expo-document-picker & expo-image-picker
│   │   └── EnginesLayer.ts           # Wraps pdf-lib, expo-image-manipulator, expo-print, pdf-thumbnail
│   ├── features/
│   │   ├── workspace/                # Main Elm-style State Machine
│   │   │   ├── Workspace.schema.ts   # WorkspaceModel & TaggedEnum Messages
│   │   │   ├── Workspace.commands.ts # Async Effect Commands (Pick, Process, Save, Share)
│   │   │   ├── Workspace.update.ts   # Pure state reducer
│   │   │   └── Workspace.view.tsx    # Native UI built on @effect/ui-kit
│   │   └── history/
│   │       ├── History.schema.ts
│   │       └── History.view.tsx
│   ├── components/
│   │   └── ui/                       # Styled wrappers for @effect/ui-kit (Button, Progress, Slider, SortableList)
│   ├── theme/
│   │   └── tokens.ts                 # Dark-mode palette (#252627 surface, #f2efe9 ink)
│   └── utils/
│       └── mimeDetector.ts           # Maps extensions/MIME types -> available uKit actions
├── tests/
│   ├── mocks/
│   │   └── react-native.ts           # Lightweight RN stub for Node/Vitest execution
│   └── Workspace.story.test.ts       # Deterministic state transition tests (@effect/ui/testing)
├── AGENT.md
├── PLAN.md
├── app.json
├── metro.config.js
├── tsconfig.json
├── vitest.config.ts
└── package.json
```
````
