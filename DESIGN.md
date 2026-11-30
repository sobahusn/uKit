## 1. Design Philosophy & Visual Identity

**uKit** combines the categorized tool-grid clarity of **iLovePDF** with the single-focus efficiency of **Cobalt.tools** and **Squoosh**, styled in a **Minimalist Material Design 3 (Material You)** aesthetic:

- **Language:** 100% English UI copy across all screens, labels, tooltips, and error states.
- **Clean Tonal Hierarchy:** Soft tonal surface elevation (`surfaceContainerLow`, `surfaceContainer`, `surfaceContainerHigh`), smooth rounded corners (`12px`–`20px`), subtle `1px` hairlines (`outlineVariant`), and gentle elevation shadows instead of harsh borders.
- **No Hamburger Drawer:** Navigation is streamlined into a 3-tab Material bottom bar (`Home`, `History`, `Settings`) with category filter chips on the Home screen.
- **Tabular Monospace Metadata:** File sizes, page counts, dimensions, and byte savings use `tabular-nums` for crisp alignment.

---

## 2. Five Switchable Themes (`src/theme/themes.ts`)

Users can switch themes dynamically in **Settings -> Appearance** (persisted locally via `expo-file-system` / `expo-sqlite` or `AsyncStorage` and managed via an `@effect/ui-native` Theme state machine):

1. **`charcoal` (Default — Warm Matte Dark):**
   - `bg.canvas`: `#252627` | `bg.surface`: `#2E3032` | `bg.elevated`: `#383A3D`
   - `ink.primary`: `#F2EFE9` | `ink.secondary`: `#A1A1AA` | `accent.primary`: `#E5A93C` (Warm Amber)
2. **`material-light` (Clean Daylight — Material 3 Light):**
   - `bg.canvas`: `#F8F9FA` | `bg.surface`: `#FFFFFF` | `bg.elevated`: `#F1F3F4`
   - `ink.primary`: `#1F1F1F` | `ink.secondary`: `#5F6368` | `accent.primary`: `#1A73E8` (Material Blue)
3. **`amoled-obsidian` (Pure Black Battery Saver):**
   - `bg.canvas`: `#000000` | `bg.surface`: `#121212` | `bg.elevated`: `#1E1E1E`
   - `ink.primary`: `#FFFFFF` | `ink.secondary`: `#9E9E9E` | `accent.primary`: `#BB86FC` (Material Purple)
4. **`nordic-slate` (Cool Deep Slate Dark):**
   - `bg.canvas`: `#1E222A` | `bg.surface`: `#262B35` | `bg.elevated`: `#313744`
   - `ink.primary`: `#ECEFF4` | `ink.secondary`: `#9AA5B8` | `accent.primary`: `#88C0D0` (Frost Cyan)
5. **`sage-forest` (Calm Organic Dark):**
   - `bg.canvas`: `#1B221E` | `bg.surface`: `#232C27` | `bg.elevated`: `#2D3832`
   - `ink.primary`: `#EDF2EE` | `ink.secondary`: `#9BA89F` | `accent.primary`: `#6BCB9B` (Sage Mint)

### Semantic Tokens (Shared Across Themes)

- `status.success`: `#34A853` (Light) / `#4ADE80` (Dark)
- `status.danger`: `#EA4335` (Light) / `#F87171` (Dark)
- `status.warning`: `#FBBC04` (Light) / `#FACC15` (Dark)

---

## 3. Navigation Architecture (`src/app/(tabs)/`)

A clean Material 3 Bottom Navigation Bar (`height: 68px`, pill-shaped active indicator behind icon, `12px` medium labels):

1. **`Home` (`index.tsx`):** Smart Quick-Dropzone + Category Filter Chips + 2-Column Material Tool Grid.
2. **`History` (`history.tsx`):** Local processed file log, storage usage bar, and cache cleaner.
3. **`Settings` (`settings.tsx`):** Google & GitHub Account Auth card, 5-Theme Switcher, Conversion Defaults, and Storage settings.

---

## 4. Screen-by-Screen Wireframe Specifications

### Screen 1: Home (`src/app/(tabs)/index.tsx`)

1. **Top App Bar:**
   - Left: `uKit` Wordmark (`22px`, Bold) + subtle tonal pill `Offline Ready` (`WifiOff` icon).
   - Right: Compact User Avatar chip (shows signed-in Google/GitHub avatar or `Guest` icon; tapping navigates to `Settings`).
2. **Hero Smart Dropzone Card:**
   - Elevated Material card (`borderRadius: 20`, subtle `1px` dashed inner frame).
   - Center icon (`FolderUp`, `32px`), Title `"Drop or Select Files"`, Subtitle `"Auto-detects PDF, Images, ZIP, or Markdown"`.
   - Two Material filled/tonal action buttons: `Browse Files` (`FolderOpen`) and `Photo Gallery` (`ImagePlus`).
3. **Categorized Tool Grid (iLovePDF-Inspired, Material 3 Styled):**
   - Filter Chips: `All`, `PDF`, `Image`, `Archive & Utils`.
   - **2-Column Grid (`gap: 12px`):** Rounded Material cards (`borderRadius: 16`, `bg.surface`) with:
     - Tonal icon container (`40×40px`, `borderRadius: 12`) + top-right format badge (`PDF→IMG`, `ZIP`, `EXIF`).
     - Tool Title (`15px`, SemiBold) + 1-line subtitle (`12px`, `ink.secondary`).

### Screen 2: Active Workspace Sheet (`Workspace.view.tsx`)

1. **File Queue List:** Rounded file cards showing format chip, truncated filename, byte size, remove button, and drag-to-reorder handles (`GripVertical`).
2. **Contextual Action Chips:** Horizontal scrollable Material chips showing all valid tools for the selected file type.
3. **Tool-Specific Controls Card:**
   - _Compress Image:_ Material slider (`10%–95%`) + quick chips (`Compact 40%`, `Balanced 70%`, `High 85%`).
   - _Convert Image:_ Segmented button group (`JPG`, `PNG`, `WEBP`).
   - _Split / Reorder PDF:_ Page range input (`e.g. 1-3, 5`) + visual page delete/rotate toggles.
   - _Watermark PDF:_ Text input (`e.g. CONFIDENTIAL`), opacity slider, and position selector (`Center Diagonal`, `Bottom Right`).
   - _Strip EXIF Metadata:_ Shows detected metadata tags (GPS, Camera Model, Timestamp) with a one-tap `"Remove All Metadata"` action.
   - _ZIP Archive:_ Extract contents or bundle multiple selected files into a single `.zip`.
4. **Bottom Action Button:** Full-width Material filled button (`borderRadius: 14`, `height: 52px`): `"Run Conversion"`.
5. **Completed State:** Smooth result card showing byte delta (`4.20 MB → 980 KB`), green savings badge (`-76.6%`), `"Share"` button, and `"Save to Device"` button.

### Screen 3: History (`src/app/(tabs)/history.tsx`)

- **Storage Card:** Shows `ukit_temp/` usage with a Material linear progress indicator and `"Clear Cache"` tonal danger button.
- **Recent Files List:** Clean Material list rows with format avatar, filename, timestamp, byte size, `Share`, and `Delete` actions.

### Screen 4: Settings & Account (`src/app/(tabs)/settings.tsx`)

1. **Account & Authentication Card:**
   - **Signed-Out State:** Clean Material card explaining optional sign-in (_"Sign in to sync your preferences and unlock cloud backup in future updates. All file tools work 100% offline."_) with two official-style OAuth buttons:
     - `"Continue with Google"`
     - `"Continue with GitHub"`
   - **Signed-In State:** Displays provider badge (`Google` or `GitHub`), user avatar, display name, email, and `"Sign Out"` button.
2. **Appearance (5-Theme Switcher):**
   - Interactive horizontal swatch cards showing live color previews (`canvas`, `surface`, `accent`) for all 5 themes (`Warm Charcoal [Default]`, `Material Light`, `AMOLED Obsidian`, `Nordic Slate`, `Sage Forest`) with an active checkmark.
3. **Conversion Defaults & Storage:**
   - Default compression quality (`70%`), default PDF paper size (`A4`), auto-clean temp cache toggle, and `"Purge All Local Data"`.

---

## 5. Feature & Iconography Mapping (`lucide-react-native`)

| Category           | Tool / Menu Name       | Icon Component | Tag         |
| :----------------- | :--------------------- | :------------- | :---------- |
| **Navigation**     | Home Tab               | `LayoutGrid`   | —           |
| **Navigation**     | History Tab            | `History`      | —           |
| **Navigation**     | Settings Tab           | `Settings`     | —           |
| **PDF**            | Merge PDF              | `FilePlus2`    | `MERGE`     |
| **PDF**            | Split PDF              | `Scissors`     | `SPLIT`     |
| **PDF**            | Rotate & Organize PDF  | `RotateCw`     | `ORGANIZE`  |
| **PDF**            | Watermark PDF          | `Stamp`        | `WATERMARK` |
| **PDF**            | PDF to Image           | `FileImage`    | `PDF→IMG`   |
| **PDF**            | Image to PDF           | `Images`       | `IMG→PDF`   |
| **Image**          | Compress Image         | `Minimize2`    | `COMPRESS`  |
| **Image**          | Convert Format         | `RefreshCw`    | `CONVERT`   |
| **Image**          | Resize & Crop          | `Crop`         | `CROP`      |
| **Image**          | Strip EXIF Metadata    | `ShieldAlert`  | `PRIVACY`   |
| **Archive & Docs** | Markdown to PDF        | `FileCode2`    | `MD→PDF`    |
| **Archive & Docs** | ZIP Compress / Extract | `FileArchive`  | `ZIP`       |
| **Archive & Docs** | QR Code Generator      | `QrCode`       | `QR`        |
