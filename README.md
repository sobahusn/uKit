# uKit Mobile (`v1.1.0`)

![Version](https://img.shields.io/badge/Version-1.1.0-82B1FF?style=flat-square)
![Expo SDK](https://img.shields.io/badge/Expo_SDK-58%2B-000020?style=flat-square&logo=expo)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript)
![Effect](https://img.shields.io/badge/Effect-v4.2.0-18181B?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-4ADE80?style=flat-square)

**uKit Mobile** is a 100% offline-first, on-device file utility suite built with **Expo SDK 58+**, **Effect (`^4.2.0`)**, **`@effect/ui`**, and **`@effect/ui-native`**. Process, redact, seal, compress, and convert PDFs, images, archives, and Markdown documents locally with zero cloud uploads or backend servers.

---

## Key Features (`v1.1.0`)

### Brand Identity & First-Run Experience
- **Minimalist Geometric "U" Brand Logo:** Theme-adaptive vector monogram (`UkitLogo` via `react-native-svg`) paired with matching static Android launcher, adaptive, and splash icon assets (`assets/`).
- **Animated Branded Loading Screen:** Theme-aware startup screen (`AppLoadingScreen`) with spring scale-in, ambient pulse ring, and smooth `expo-splash-screen` handoff while settings and storage atoms hydrate.
- **Interactive 3-Slide Welcome Screen:** First-launch onboarding carousel (`WelcomeScreen`) persisted offline via `hasCompletedOnboardingAtom`, with a **"Replay Welcome Screen"** option under **Settings → About**.

### Complete Offline PDF Suite (`pdf-lib` & `pdf.js` WebView Renderer)
- **Organize PDF:** 60fps long-press drag-and-drop page reordering, Full-Screen 2-column / Minimized 3-column preview grid (`PdfPageGrid`), interactive Fast-Scrollbar, and tap-to-zoom lightbox.
- **Merge & Split PDF:** Merge multi-PDF queues or split by page ranges and visual page selections.
- **Rotate & Watermark PDF:** Rotate pages (`90°`, `180°`, `270°`) and stamp custom diagonal watermarks.
- **Compress PDF:** Structural `useObjectStreams` optimization plus page re-sampling presets (**Light**, **Recommended**, **Extreme**) with proactive WebView/temp-buffer eviction for large PDFs.
- **Protect PDF:** Password-based PDF encryption on-device.
- **Edit & Annotate PDF:** Add text boxes, highlights, freehand drawings, shapes, and image stamps directly onto PDF pages.

### Offline Security & Privacy Tools
- **GhostRedact:** Irreversible pixel-burn redaction (`PdfJsWebView` canvas rasterization + black-box burn) combined with deep EXIF/XMP/Info metadata purging and structured audit reporting.
- **ProofSeal:** Offline SHA-256 tamper-evident PDF stamping and local integrity verification.

### Image, UCam Scanner & Archive Tools
- **Smart Image Optimizer:** Compress JPG, PNG, and WebP images with live byte-savings readouts, format conversion, EXIF stripping, and interactive aspect-locked cropping (`1:1`, `4:3`, `16:9`, Free).
- **UCam Document Scanner:** Multi-page camera capture or library import with enhancement presets (Original, Document Contrast, Monochrome, Magic Color) and A4/full auto-cropping.
- **ZIP & Markdown Tools:** Safe archive inspection/extraction (zip-slip protection), ZIP creation, QR code PNG generation, and Markdown-to-PDF/HTML rendering.

### UX & Storage Architecture
- **Interactive Home & Non-Blocking Background Execution:** 60fps Reanimated `FeatureCarousel` and a non-blocking floating circular `BackgroundConversionPill` (`pointerEvents="box-none"`) so you can browse tabs freely while conversions run.
- **Default `Downloads/ukit` Export Path:** Automatic Android SAF `Download/ukit` subfolder resolution and persistence (with clean fallback to `Documents/ukit/`), configurable in **Settings → Save Location**.
- **Upgraded History Tab:** Switch between **List View** and 2-column **Grid View**, sort by **Newest First**, **Oldest First**, **Name (A–Z)**, or **Largest Size**, and manage items with **Multi-Select** (`Select All` / `Deselect All`, batch Share, and theme-matched **Yes / Cancel** confirmation dialog).
- **Settings-Managed Temporary Cache:** Real-time cache usage meter (`temporaryCacheAtom`) inside **Settings → Storage & Cache** with proportional progress fill and confirmation dialog.
- **5 Instant 1-Frame Material Design 3 Themes:** **Charcoal**, **Material Light**, **AMOLED Obsidian**, **Nordic Slate**, and **Sage Forest** with zero-flicker 1-frame switching.

---

## Tech Stack

- **Runtime & Package Manager:** Bun (`1.4.4`)
- **Framework:** Expo SDK 58 (`expo ~58.1.1`), Expo Router, React Native (`0.88.1`), TypeScript (`strict` + `exactOptionalPropertyTypes`)
- **Architecture & State:** Effect (`^4.2.0`), `@effect/ui-native` (`Native.component`, `UiSchema`, `Command.Service`, Effect Service `Layers`, `Atom`)
- **Styling, Motion & Gestures:** Custom Material 3 theme engine (`src/theme/`), `react-native-reanimated` v4, `react-native-gesture-handler`, `react-native-svg`, `lucide-react-native`
- **On-Device Engines:** `pdf-lib`, `jszip`, `qrcode`, `pdfjs-dist`, `react-native-webview`
- **Testing:** Vitest (`^5.1.2`) + Effect Story & Layer tests

---

## Development, Testing & Release Workflow

### Prerequisites

- [Bun](https://bun.sh/) `1.4.x`
- Android Studio / Xcode or an [EAS](https://expo.dev/eas) account for native builds (`expo-camera`, SAF, and native splash)

### Install & Run Locally

```bash
# Install dependencies
bun install

# Start the Expo dev server (or run native Android/iOS builds)
bunx expo start
bunx expo run:android
```

### Quality & Health Checks

```bash
bunx tsc --noEmit     # Strict TypeScript check
bunx expo lint        # ESLint check
bun run test          # Vitest + Effect Story test suite
bunx expo-doctor      # Dependency & Expo config diagnostics
```

### Release & EAS Android APK Build (`v1.1.0`)

```bash
# 1. Build standalone internal APK via EAS
bunx eas-cli build --platform android --profile preview

# 2. Merge release branch into main and create annotated release tag
git checkout main
git merge --no-ff feat/v1.1.0-release
git tag -a v1.1.0 -m "uKit Mobile v1.1.0"
```

Both `preview` and `apk` profiles in `eas.json` are configured with `"distribution": "internal"` and `"android": { "buildType": "apk" }` for direct device installation and GitHub Release (`v1.1.0`) distribution.

---

## Project Architecture

```text
src/
├── app/
│   ├── (tabs)/              # Expo Router tabs: Home, UCam, History, Settings
│   └── _layout.tsx          # Root boot coordinator, SplashScreen, AppLoadingScreen & WelcomeScreen
├── components/ui/           # Reusable @effect/ui-native, SVG & Reanimated primitives
├── core/
│   ├── EffectUiRuntime.tsx  # Native renderer bridge & Effect Layer composition
│   ├── EnginesLayer.ts      # Offline PDF, Image, Markup, Archive & QR engines
│   ├── FileSystemLayer.ts   # Scoped cache, SAF Downloads/ukit exports & extension enforcement
│   ├── HistoryLayer.ts      # Local operation history, sorting & batch deletion
│   ├── OnboardingStore.ts   # First-launch onboarding atom & boot hydration state
│   ├── PickerLayer.ts       # Document, gallery & camera pickers
│   ├── SettingsLayer.ts     # Persisted preferences, 1-frame theme stream & defaults
│   ├── pdf/                 # Compress, Organize, Annotate, Protect, GhostRedact, ProofSeal, PdfJsWebView
│   ├── storage/             # Recursive cache metrics & Downloads/ukit SAF helpers
│   └── utils/               # Shared pure base64 & buffer helpers
├── features/                # Feature state machines (*.schema, *.commands, *.update, *.view)
│   ├── home/
│   ├── onboarding/
│   ├── workspace/
│   ├── ucam/
│   ├── history/
│   └── settings/
├── theme/                   # Material 3 theme palettes & Reanimated theme context
└── utils/                   # MIME detection, formatters & cross-OS path sanitizers
```

---

## License

MIT
