# uKit Mobile

![Expo SDK](https://img.shields.io/badge/Expo_SDK-58%2B-000020?style=flat-square&logo=expo)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript)
![Effect](https://img.shields.io/badge/Effect-v4.1.7%2B-18181B?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-4ADE80?style=flat-square)

**uKit Mobile** is a 100% offline-first, on-device file utility suite and LAN peer-to-peer transfer app built with Expo SDK 58, Effect v4, and `@effect/ui-native`. Process PDFs, optimize and crop images, scan physical documents, generate QR codes, manage archives, and share files across local Wi-Fi without cloud uploads or backend servers.

---

## Key Features

### PDF Engine (`pdf-lib` & `react-native-pdf-thumbnail`)
- Merge multiple PDFs with 60fps smooth drag-and-drop queue ordering.
- Split PDFs by page ranges or interactive page selection strips with full-screen zoom viewer.
- Rotate pages (`90°`, `180°`, `270°`), stamp custom diagonal watermarks, render PDF pages to JPG/PNG, and convert Markdown/HTML or multi-image batches into PDF documents.

### Image Optimization & Custom Crop (`expo-image-manipulator`)
- Compress images with preset or fine-grained quality controls and live byte-savings readout.
- Convert across JPG, PNG, and WebP formats with locked output file extensions.
- Interactive large-canvas cropper (`1:1`, `4:3`, `16:9`, and free aspect ratios) with pixel-accurate preview-to-source coordinate mapping and one-tap EXIF metadata stripping.

### UCam Smart Document Scanner (`expo-camera`)
- Capture multi-page physical documents directly from the device camera or photo library.
- Apply on-device scan enhancement presets (Original, Document Contrast, Monochrome, Magic Color) and A4/full auto-cropping.
- Export scanned batches directly to PDF or hand them off to the main Workspace or uShare.

### uShare — LAN P2P File Transfer (LocalSend-Inspired)
- Zero-config device discovery over UDP multicast (`224.0.0.167:53317`) plus manual IPv4 peer probing.
- Ephemeral per-session RSA/X.509 TLS identity generation (`node-forge`) with SHA-256 certificate fingerprint verification and optional 4–6 digit PIN brute-force rate limiting.
- Send multiple files, nested folder hierarchies (preserving relative paths), or plain text / links, and receive incoming OS Share Sheet intents (`ukit://share`).
- Background execution resilience via Android Foreground Service (`dataSync`) and iOS Background Fetch guards.

### 5 Switchable Material 3 Themes
- **Charcoal** (warm matte dark default), **Material Light**, **AMOLED Obsidian**, **Nordic Slate**, and **Sage Forest**.
- Smooth `react-native-reanimated` color cross-fade (`130ms`), synchronized status bar contrast, configurable haptic feedback, and instant auto-saved workspace defaults.

### Optional Account Sign-In
- Optional local-only OAuth session support for Google and GitHub via `expo-auth-session` and encrypted persistence in `expo-secure-store`. No backend account is required to use any offline tool.

---

## Tech Stack

- **Runtime & Package Manager:** Bun (`1.4.4`)
- **Framework:** Expo SDK 58 (`expo ~58.1.0`), Expo Router, React Native (`0.88.1`), TypeScript (`strict` + `exactOptionalPropertyTypes`)
- **Architecture & State:** Effect (`^4.1.7`), `@effect/ui`, `@effect/ui-native` (`Native.component`, `UiSchema`, `Command.Service`, Effect Service `Layers`)
- **Styling, Motion & Gestures:** Custom Material 3 theme engine (`src/theme/`), `react-native-reanimated`, `react-native-gesture-handler`, `lucide-react-native`
- **On-Device Engines & Networking:** `pdf-lib`, `jszip`, `qrcode`, `node-forge`, `react-native-pdf-thumbnail`, `react-native-tcp-socket`, `react-native-udp`
- **Testing:** Vitest (`^5.1.2`) + Effect Story & Protocol tests

---

## Getting Started

### Prerequisites
- [Bun](https://bun.sh/) `1.4.x`
- Android Studio / Xcode or an [EAS](https://expo.dev/eas) account for native builds (required for `react-native-tcp-socket`, `react-native-udp`, `react-native-pdf-thumbnail`, and `expo-camera`)

### Install & Run Locally

```bash
# Install dependencies
bun install

# Start the Expo dev server (or target Android / iOS native builds)
bunx expo start
bunx expo run:android
```

### Quality Checks

```bash
bunx tsc --noEmit     # Strict TypeScript check
bunx expo lint        # ESLint check
bun run test          # Vitest test suite
bunx expo-doctor      # Dependency & Expo config diagnostics
```

### Build a Standalone Android APK (EAS)

```bash
bunx eas-cli build --platform android --profile preview
```

Both `preview` and `apk` profiles in `eas.json` are configured with `"distribution": "internal"` and `"android": { "buildType": "apk" }` for direct device installation.

---

## Project Architecture

```text
src/
├── app/
│   ├── (tabs)/              # Expo Router tabs: Home, UCam, uShare, History, Settings
│   ├── _layout.tsx          # Root EffectUiProvider & AnimatedThemeProvider wrapper
│   └── share.tsx            # Deep-link & OS Share Sheet entry route (ukit://share)
├── components/ui/           # Reusable @effect/ui-native & Reanimated primitives
├── core/
│   ├── EffectUiRuntime.tsx  # Native renderer bridge & Effect Layer composition
│   ├── EnginesLayer.ts      # Offline PDF, Image, Markup, Archive & QR engines
│   ├── FileSystemLayer.ts   # Scoped cache, SAF exports & extension enforcement
│   ├── PickerLayer.ts       # Document, gallery & camera pickers
│   ├── SettingsLayer.ts     # Persisted preferences, defaults & theme stream
│   ├── HistoryLayer.ts      # Local operation history & cache tracking
│   ├── AuthLayer.ts         # Optional Google/GitHub OAuth via expo-secure-store
│   └── transfer/            # uShare UDP discovery, TLS pinning, HTTP/TCP server & client
├── features/                # Feature state machines (*.schema, *.commands, *.update, *.view)
│   ├── home/
│   ├── workspace/
│   ├── ucam/
│   ├── ushare/
│   ├── history/
│   └── settings/
├── theme/                   # Material 3 theme palettes & Reanimated theme context
└── utils/                   # MIME detection, formatters & cross-OS path sanitizers
```

---

## License

MIT © 2026 [M. Sobahus Sururin Ni'am (sobahusn)](LICENSE)
