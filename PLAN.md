## 1. Core Stack & Versions

- **Runtime & Framework:** Bun, Expo SDK 58+ (React Native `>=0.88.0`), TypeScript Strict Mode.
- **State & UI Architecture:** `effect@^4.1.7`, `@effect/ui`, `@effect/ui-native` (`Native.component`, `UiSchema.TaggedEnum`, `Command.make`, pure `update`).
- **Styling & Icons:** NativeWind v4 + dynamic 5-theme provider (`src/theme/themes.ts`) + `lucide-react-native`.
- **Authentication (Optional OAuth):** `expo-auth-session`, `expo-web-browser`, `expo-crypto`, `expo-secure-store` (for Google & GitHub OAuth 2.0 PKCE sign-in, persisted securely on device).
- **On-Device Processing Engines:**
  - `pdf-lib` (Merge, Split, Rotate, Watermark PDF, Image-to-PDF)
  - `react-native-pdf-thumbnail` (PDF pages to JPG/PNG)
  - `expo-image-manipulator` (Compress, Resize, Crop, JPG/PNG/WEBP conversion, EXIF metadata stripping)
  - `expo-print` (Markdown/HTML to PDF)
  - `jszip` (Create & extract `.zip` archives 100% on-device)
  - `qrcode` / `react-native-svg` (Generate high-res PNG/SVG QR codes offline)

---

## 2. Directory Structure (`src/`)

```text
ukit-mobile/
├── .agents/
│   └── skills/
│       └── effect-ui-architecture/
│           └── SKILL.md
├── src/
│   ├── app/                          # Expo Router screens ONLY
│   │   ├── _layout.tsx               # Root Theme + Effect Runtime Provider
│   │   └── (tabs)/
│   │       ├── _layout.tsx           # Material 3 Bottom Tab Bar (Home, History, Settings)
│   │       ├── index.tsx             # Home (Smart Dropzone + Category Chips + Tool Grid)
│   │       ├── history.tsx           # Local History & Storage Cleaner
│   │       └── settings.tsx          # Google/GitHub Auth, 5-Theme Switcher & Defaults
│   ├── core/                         # Effect Service Layers (Dependency Injection)
│   │   ├── AuthLayer.ts              # Google & GitHub OAuth PKCE + SecureStore session
│   │   ├── FileSystemLayer.ts        # expo-file-system & expo-sharing wrapper
│   │   ├── PickerLayer.ts          # expo-document-picker & expo-image-picker wrapper
│   │   └── EnginesLayer.ts         # pdf-lib, image-manipulator, print, jszip, exif, qr
│   ├── features/
│   │   ├── workspace/                # Main @effect/ui-native Component
│   │   ├── home/                     # Tool Grid Filter @effect/ui-native Component
│   │   ├── history/                  # History & Cache @effect/ui-native Component
│   │   └── settings/                 # Auth & 5-Theme Switcher @effect/ui-native Component
│   ├── components/
│   │   └── ui/                       # Material 3 primitives (M3Card, M3Button, M3Chip, M3Progress)
│   ├── theme/
│   │   └── themes.ts                 # 5 switchable themes (charcoal default, light, amoled, nordic, sage)
│   └── utils/
│       └── mimeDetector.ts           # Maps extensions/MIME types -> available uKit tools
├── tests/
│   ├── mocks/
│   │   └── react-native.ts
│   └── Workspace.story.test.ts       # Deterministic story tests (@effect/ui/testing)
├── AGENT.md
├── DESIGN.md
├── PLAN.md
└── package.json
```
