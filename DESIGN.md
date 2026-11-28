## 1. Visual Aesthetic & Color Tokens

- **Design Language:** Minimalist, tactile, terminal-inspired utility tool. Zero visual clutter, no decorative gradients, no unnecessary emojis.
- **Color Palette:**
  - `bg.canvas`: `#252627` (Primary screen background)
  - `bg.surface`: `#2E3032` (Cards, dropzone container, bottom sheets)
  - `bg.elevated`: `#383A3D` (Active pills, pressed states, input fields)
  - `border.subtle`: `#3E4144` (1px crisp hairlines)
  - `text.primary`: `#F2EFE9` (Warm off-white primary ink)
  - `text.secondary`: `#A1A1AA` (Metadata, file sizes, captions)
  - `accent.primary`: `#E5A93C` (Warm amber for primary CTA & active progress)
  - `status.success`: `#4ADE80` (Size reduction badge, completion check)
  - `status.danger`: `#F87171` (Error banner, delete/clear cache)

## 2. Typography & Spacing

- **Font Hierarchy:**
  - Screen Title: `20px`, SemiBold (`600`), tracking `-0.4px`
  - Section / Action Label: `15px`, Medium (`500`)
  - Body / File Name: `14px`, Regular (`400`), `numberOfLines={1}`, `ellipsizeMode="middle"`
  - Monospace Metadata (File sizes, dimensions, page ranges): `12px`, tabular numbers (`fontVariant: ['tabular-nums']`)
- **Layout Grid:**
  - Screen horizontal padding: `20px`
  - Card border radius: `14px`
  - Action pill radius: `10px`
  - Minimum touch target: `44px × 44px` for all interactive buttons and pills.

## 3. Screen-by-Screen Wireframe Specifications

### A. Main Screen (`src/app/index.tsx` -> `Workspace.view.tsx`)

1. **Top Header Bar:**
   - Left: Wordmark `uKit` (`#F2EFE9`) + subtle offline badge (`OFFLINE` in `#A1A1AA`).
   - Right: History icon button (`Clock` from `lucide-react-native`) navigating to `/history`.
2. **State 1 — Idle (Contextual Dropzone):**
   - Centered dashed-border container (`borderStyle: 'dashed'`, `borderColor: '#3E4144'`, height `240px`).
   - Icon (`FilePlus2`, `32px`, `#E5A93C`), Title `"Pilih Dokumen atau Gambar"`, Subtitle `"PDF, JPG, PNG, WEBP, atau Markdown"`.
   - Two quick-trigger buttons inside/below dropzone: `"Jelajahi Berkas"` (`DocumentPicker`) and `"Galeri Foto"` (`ImagePicker`).
3. **State 2 — Configuring (Contextual Action Sheet):**
   - **Selected Files Strip:** Compact list showing file icon, truncated name, original byte size, remove (`X`) button, and `+ Tambah` button (for multi-file Merge PDF / Image-to-PDF). Drag handles appear when multiple files are selected.
   - **Contextual Action Pills:** Horizontal wrap or grid showing _only_ valid actions detected by `mimeDetector.ts` (e.g., for PDF: `Gabung PDF`, `Pisah Halaman`, `PDF ke Gambar`, `Putar`).
   - **Dynamic Parameter Controls (renders based on selected action):**
     - _Compress Image:_ Native slider (`10%` – `95%`) with preset pills (`Kecil 40%`, `Seimbang 70%`, `Tinggi 85%`).
     - _Convert Image:_ Segmented format selector (`JPG`, `PNG`, `WEBP`).
     - _Split PDF:_ Monospace text input for page ranges (placeholder: `Contoh: 1-3, 5`) + total page indicator.
     - _Image to PDF:_ Page size selector (`Fit Gambar`, `A4`, `Letter`).
   - **Bottom Sticky CTA:** Full-width primary button (`#E5A93C` fill, `#252627` bold text) labeled `"Proses Berkas"`.
4. **State 3 — Processing:**
   - Locked card displaying active file name, linear progress bar (`#E5A93C`), percentage indicator, and `"Batal"` text button.
5. **State 4 — Completed:**
   - Summary card showing Before vs. After size (e.g., `4.8 MB → 1.1 MB`) and percentage saved pill (`-77%` in `#4ADE80`).
   - Primary button: `"Bagikan"` (`expo-sharing`).
   - Secondary button: `"Simpan ke Perangkat"` (`expo-file-system`).
   - Ghost button: `"Proses Berkas Lain"` (resets state machine to `idle`).

### B. History & Cache Screen (`src/app/history.tsx`)

- **Header:** Back button + `"Riwayat Lokal"` + `"Bersihkan Cache"` destructive action (`#F87171`).
- **Storage Indicator:** Thin bar showing total space occupied by `ukit_temp/`.
- **List Items:** FlatList of locally generated files with format badge, output size, timestamp, and quick `Share` / `Delete` actions.
