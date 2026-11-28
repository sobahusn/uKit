## 1. Design Philosophy & Visual Identity

**uKit** combines the structured tool-grid clarity of **iLovePDF** with the single-focus efficiency of **Cobalt.tools** and **Squoosh**, rendered in a **Minimalist Neo-Brutalist** visual language:

- **Language:** 100% English UI copy across all screens, labels, tooltips, and error states.
- **Tactile & Honest UI:** Crisp `1.5px–2px` solid borders, high-contrast ink on matte dark surfaces, zero drop-shadow blur, and tight corner radii (`4px`–`8px`).
- **Hard-Edge Depth:** Interactive cards and primary buttons use a solid `3px` hard offset shadow (`shadowOffset: { width: 3, height: 3 }`, `shadowOpacity: 1`, `shadowRadius: 0`) that depresses (`translateX: 2, translateY: 2`) on press.
- **Monospace Technical Precision:** File sizes, page counts, dimensions, and compression ratios are strictly displayed in tabular monospace typography.

---

## 2. Color & Typography Tokens

### Color Palette

- `bg.canvas`: `#252627` (Primary matte charcoal canvas)
- `bg.surface`: `#2E3032` (Tool tiles, cards, bottom sheet surfaces)
- `bg.elevated`: `#3A3D40` (Active toggles, input fields, pressed surfaces)
- `ink.primary`: `#F2EFE9` (Warm off-white primary text & icons)
- `ink.secondary`: `#A1A1AA` (Subtitles, file metadata, inactive tabs)
- `border.hard`: `#F2EFE9` (Primary brutalist borders & hard offset shadows)
- `border.muted`: `#45484C` (Secondary dividers & grid hairlines)
- `accent.primary`: `#E5A93C` (Industrial amber for primary CTAs, active tabs, and dropzone highlight)
- `accent.ink`: `#18181B` (High-contrast dark text placed on `#E5A93C` surfaces)
- `status.success`: `#4ADE80` (Byte savings indicator & completion badge)
- `status.danger`: `#F87171` (Destructive cache wipe & error alerts)

### Typography Scale

- **Brand Wordmark:** `22px`, Bold (`700`), tight tracking (`-0.8px`), `uKit`
- **Screen / Section Title:** `18px`, Bold (`700`), uppercase tracking (`0.5px`)
- **Tile & Action Label:** `14px`, SemiBold (`600`), `#F2EFE9`
- **Body / File Name:** `13px`, Medium (`500`), `numberOfLines={1}`, `ellipsizeMode="middle"`
- **Technical Monospace (`JetBrains Mono` / `Space Mono` / system `monospace`):** `11px–12px`, tabular-nums (`fontVariant: ['tabular-nums']`)

---

## 3. Navigation Architecture (`src/app/`)

### A. Bottom Tab Bar (`src/app/(tabs)/_layout.tsx`)

A fixed `64px` brutalist bottom navigation bar with a `2px` top border (`#F2EFE9`) and zero floating blur:

1. **`Home` (`index.tsx`):** Smart Quick-Dropzone + Categorized Tool Grid (iLovePDF-inspired layout).
2. **`History` (`history.tsx`):** Local processed file log, storage usage meter, and cache cleaner.
3. **`Settings` (`settings.tsx`):** App preferences, default compression/page rules, offline status, and Account / Profile section.

### B. Hamburger Quick-Jump Drawer (Triggered from Home Header)

- **Trigger:** Top-left brutalist square button (`40px × 40px`, `1.5px` border `#F2EFE9`) with a `Menu` icon (`lucide-react-native`).
- **Drawer Layout:** Slide-over left panel (`78%` screen width, `2px` right border `#F2EFE9`, `#252627` background) providing instant 1-tap jumps to every tool without scrolling:
  - **PDF TOOLS:** `Merge PDF`, `Split PDF`, `Rotate PDF`, `PDF to Image`, `Image to PDF`
  - **IMAGE TOOLS:** `Compress Image`, `Convert Format`, `Resize & Crop`
  - **MARKUP TOOLS:** `Markdown to PDF`
  - **SYSTEM:** `Clear Temp Cache`, `About uKit (Offline v1.0)`

---

## 4. Screen-by-Screen Wireframe Specifications

### Screen 1: Home (`src/app/(tabs)/index.tsx`)

Combines a top **Smart Quick-Drop Banner** (Cobalt.tools efficiency) with a **2-Column Tool Grid** (iLovePDF discoverability):

1. **Top Header Bar:**
   - Left: Hamburger Menu Button (`40×40px`) + `uKit` Wordmark.
   - Right: Monospace status pill `[ 100% OFFLINE ]` with a `1px` border (`#45484C`).
2. **Hero Smart Dropzone Card (Top):**
   - Full-width brutalist card (`bg.surface`, `2px` dashed border `#E5A93C`, hard offset shadow `#F2EFE9`).
   - Headline: `"DROP OR SELECT FILES"` + Subtext `"Auto-detects format — PDF, Images, Markdown"`.
   - Dual inline trigger buttons: `[ + DOCUMENTS ]` & `[ + GALLERY ]`.
   - _Behavior:_ Picking a file here skips tool browsing and opens the **Contextual Action Sheet** pre-filtered to valid actions for that file type.
3. **Categorized Tool Grid (iLovePDF-Inspired, Brutalist Styled):**
   - Filter Tabs (Horizontal scrollable pills): `ALL`, `PDF`, `IMAGE`, `MARKUP`.
   - **2-Column Grid (`gap: 12px`):** Each tool tile is a tactile square-ish card (`bg.surface`, `1.5px` solid border `#F2EFE9`, `3px` hard shadow) containing:
     - Top-left: Monochrome/amber `24px` icon (`lucide-react-native`) inside a `36×36px` bordered badge.
     - Top-right: Monospace format tag (e.g., `PDF→JPG`, `IMG`, `MERGE`).
     - Bottom: Bold tool title (e.g., `Merge PDF`, `Compress Image`) + 1-line micro-description (e.g., `"Combine multiple PDFs into one"`).
   - _Behavior:_ Tapping a specific tile opens the file picker pre-filtered to that tool's accepted MIME types and launches the workspace directly in that tool's configuration mode.

---

### Screen 2: Active Workspace Modal / Sheet (`Workspace.view.tsx`)

Triggered immediately after file selection from either the Smart Dropzone or a Tool Tile:

1. **File Queue Strip:**
   - Compact list of selected files showing monospace extension badge (`[PDF]`), truncated filename, original byte size (`4.20 MB`), remove `[X]` button, and drag-to-reorder handles (`GripVertical`) when ordering matters (`Merge PDF`, `Image to PDF`).
   - `+ Add Files` button at the bottom of the strip.
2. **Contextual Action Switcher:**
   - If opened via Smart Dropzone, displays horizontal brutalist pills of all valid actions for the detected MIME type.
3. **Tool-Specific Controls Panel (Boxed with `1.5px` border `#45484C`):**
   - _Compress Image:_ Brutalist segmented presets (`[40% COMPACT]`, `[70% BALANCED]`, `[85% SHARP]`) + numeric quality stepper/slider.
   - _Convert Format:_ 3-column radio tiles (`JPG`, `PNG`, `WEBP`).
   - _Split PDF:_ Monospace input box (`e.g. 1-3, 5, 8`) + total page readout (`TOTAL: 12 PAGES`).
   - _Rotate PDF:_ Angle selector buttons (`90° CW`, `180°`, `270° CCW`).
   - _Image to PDF:_ Paper size selector (`FIT IMAGE`, `A4`, `LETTER`).
4. **Sticky Bottom Execution Bar:**
   - Full-width brutalist CTA button (`#E5A93C` fill, `#18181B` bold uppercase text, `2px` `#F2EFE9` border, `4px` hard shadow): `"RUN CONVERSION →"`.
5. **Processing & Completed States:**
   - _Processing:_ Blocky segmented progress bar (`#E5A93C`) + monospace percentage (`[ 65% ]`) + `[ CANCEL ]` button.
   - _Completed:_ High-contrast result box showing byte delta (`4.20 MB → 980 KB`) and green brutalist pill `[-76.6% SAVED]`, followed by two primary actions: `[ SHARE ]` (`expo-sharing`) and `[ SAVE TO DEVICE ]` (`expo-file-system`).

---

### Screen 3: History & Cache (`src/app/(tabs)/history.tsx`)

1. **Storage Meter Card:**
   - Displays total local cache size used by `ukit_temp/` in monospace (`USED: 24.8 MB`) with a blocky progress bar and a right-aligned destructive button `[ CLEAR CACHE ]` (`#F87171`).
2. **Processed Files List:**
   - Brutalist list rows separated by `1.5px` borders (`#45484C`).
   - Each row displays: Format badge (`[PDF]`), output filename, timestamp + final size (`1.2 MB • 14:20`), and quick icon buttons for `Share` and `Delete`.

---

### Screen 4: Settings & Account (`src/app/(tabs)/settings.tsx`)

Structured in clean brutalist grouped sections with `1.5px` borders:

1. **Account / Local Profile Card:**
   - Displays local device workspace profile (Avatar placeholder with brutalist border, editable Display Name / Local Workspace Label, and status badge `LOCAL MODE — NO CLOUD SYNC`).
   - Future-ready slot for Cloud Sync / Backup toggle (disabled/marked `v2.0` so v1.0 remains 100% offline).
2. **Conversion Defaults:**
   - Default Image Compression Quality (`70%`)
   - Default PDF Page Size (`A4` / `Fit`)
   - Auto-delete temp files after sharing (`ON / OFF` brutalist toggle switch)
3. **Storage & System:**
   - Export directory path info, `"Purge All History & Cache"`, and App Version (`uKit v1.0.0 — Expo SDK 58`).

---

## 5. Feature & Navigation Iconography Mapping (`lucide-react-native`)

All icons must use `lucide-react-native` with `strokeWidth={2}` and `#F2EFE9` or `#E5A93C` color tokens:

### A. Bottom Tab Bar & Header Navigation

| Menu / Trigger               | Icon Component      | Rationale                                           |
| :--------------------------- | :------------------ | :-------------------------------------------------- |
| **Home (Tab 1)**             | `LayoutGrid`        | Categorized tool grid & workspace hub               |
| **History (Tab 2)**          | `History`           | Chronological local conversion logs                 |
| **Settings (Tab 3)**         | `SlidersHorizontal` | Conversion defaults, cache & local account settings |
| **Hamburger Drawer Trigger** | `Menu`              | Top-left quick-jump drawer trigger                  |
| **Offline Status Badge**     | `WifiOff`           | 100% on-device offline privacy indicator            |

### B. PDF Tools (`src/app/(tabs)/index.tsx` & Quick Drawer)

| Tool / Action    | Icon Component | Format Tag |
| :--------------- | :------------- | :--------- |
| **Merge PDF**    | `FilePlus2`    | `MERGE`    |
| **Split PDF**    | `Scissors`     | `SPLIT`    |
| **Rotate PDF**   | `RotateCw`     | `ROTATE`   |
| **PDF to Image** | `FileImage`    | `PDF→IMG`  |
| **Image to PDF** | `Images`       | `IMG→PDF`  |

### C. Image Optimization Tools

| Tool / Action      | Icon Component | Format Tag |
| :----------------- | :------------- | :--------- |
| **Compress Image** | `Minimize2`    | `COMPRESS` |
| **Convert Format** | `RefreshCw`    | `CONVERT`  |
| **Resize & Crop**  | `Crop`         | `CROP`     |

### D. Markup & Document Tools

| Tool / Action       | Icon Component | Format Tag |
| :------------------ | :------------- | :--------- |
| **Markdown to PDF** | `FileCode2`    | `MD→PDF`   |

### E. Contextual Workspace & System Actions

| UI Action                 | Icon Component | Usage Context                                         |
| :------------------------ | :------------- | :---------------------------------------------------- |
| **Smart Dropzone Upload** | `FolderUp`     | Hero dropzone center icon                             |
| **Browse Documents**      | `FolderOpen`   | Secondary dropzone trigger button                     |
| **Photo Gallery**         | `ImagePlus`    | Secondary dropzone trigger button                     |
| **Reorder Handle**        | `GripVertical` | Drag handle on multi-file queue rows                  |
| **Share Output**          | `Share2`       | Primary post-conversion action (`expo-sharing`)       |
| **Save to Device**        | `Download`     | Secondary post-conversion action (`expo-file-system`) |
| **Clear Cache / Delete**  | `Trash2`       | Destructive cache wipe & item delete                  |
| **Local Account Profile** | `UserSquare2`  | Settings screen local workspace profile card          |

```

```
