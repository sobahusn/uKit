<div align="center">

<img src="assets/splash-icon.png" alt="uKit Mobile Logo" width="96" height="96" />

# uKit

**Your Complete Offline File & Document Studio — Zero Cloud. Zero Tracking. 100% On-Device.**

[![Version](https://img.shields.io/badge/Version-1.1.0-82B1FF?style=flat-square)](https://github.com/sobahusn/ukit/releases/tag/v1.1.0)
[![Platform](https://img.shields.io/badge/Platform-Android%20APK-3DDC84?style=flat-square&logo=android&logoColor=white)](#download--get-started)
[![Offline First](https://img.shields.io/badge/100%25-Offline-4ADE80?style=flat-square)](#why-ukit)
[![Expo SDK](https://img.shields.io/badge/Expo_SDK-58%2B-000020?style=flat-square&logo=expo)](#build-from-source)
[![Material Design 3](https://img.shields.io/badge/Material_Design-3-6750A4?style=flat-square)](#why-ukit)
[![Trakteer](https://img.shields.io/badge/Support-Trakteer-BE1E2D?style=flat-square)](https://trakteer.id/sobahusn)
[![SociaBuzz](https://img.shields.io/badge/Support-SociaBuzz-10B981?style=flat-square)](https://sociabuzz.com/sobahusn/tribe)
[![License](https://img.shields.io/badge/License-MIT-94A3B8?style=flat-square)](#license)

[Download APK](#download--get-started) · [Core Capabilities](#core-capabilities) · [Privacy & Security](#privacy--security) · [Build from Source](#build-from-source)

</div>

---

## Why uKit?

Most mobile file utilities force a frustrating trade-off: upload your sensitive contracts, IDs, and personal documents to unknown cloud servers, or endure paywalls, watermarks, and intrusive ads just to merge two PDFs.

**uKit** is built for people who want desktop-grade document power in their pocket without ever leaving their device.

- **Air-Gapped Local Execution:** Every PDF render, compression pass, pixel-level redaction burn, SHA-256 cryptographic seal, and image optimization runs locally on your device's CPU and GPU. Zero servers, zero telemetry, zero internet required.
- **60fps Tactile Craft:** Powered by native-thread `react-native-reanimated` v4 physics, instant 1-frame switching across **5 curated Material Design 3 themes** (_Charcoal_, _Material Light_, _AMOLED Obsidian_, _Nordic Slate_, _Sage Forest_), and a non-blocking floating circular conversion pill so you can browse freely while jobs run.
- **Instant `Downloads/ukit` Workflow:** Processed outputs export straight to your device's `Downloads/ukit` folder with one tap, tracked in a redesigned **History** tab featuring **List & Grid views**, **4-way sorting**, **Multi-Select**, and a theme-matched **Yes / Cancel** confirmation dialog.

---

## Core Capabilities

### PDF Studio

A complete, tactile PDF workbench designed for touch:

- **Organize PDF:** Reorder pages effortlessly with 60fps long-press drag-and-drop, switch between Full-Screen 2-column and Minimized 3-column preview grids, scrub large documents with the interactive Fast-Scrollbar, or tap any page to inspect it in a pinch-to-zoom lightbox.
- **Merge & Split:** Combine multi-PDF queues in exact order, or extract custom page ranges and visual selections.
- **Edit & Annotate:** Add text boxes, highlights, freehand strokes, geometric shapes, and image stamps directly onto PDF pages.
- **Rotate, Watermark & Protect:** Rotate pages (`90°`, `180°`, `270°`), apply custom diagonal watermarks, and encrypt PDFs with password protection.
- **3-Tier Compression:** Shrink file sizes with **Light**, **Recommended**, or **Extreme** presets combining structural `pdf-lib` object-stream optimization with adaptive page re-sampling and automatic temporary-buffer cleanup.

### Privacy & Security

Built-in cryptographic and visual privacy tools that work completely offline:

- **GhostRedact:** Draws irreversible black-bar redactions burned directly into page pixels so hidden text can never be selected or recovered, paired with deep EXIF/XMP/Info metadata purging and an instant audit report.
- **ProofSeal:** Stamps PDFs with an offline SHA-256 tamper-evident seal and verifies document integrity locally in seconds.

### UCam Scanner, Images & Archives

- **UCam Document Scanner:** Capture multi-page physical documents via camera or photo library with **Original**, **Document Contrast**, **Monochrome**, and **Magic Color** enhancement presets plus A4/full auto-cropping.
- **Smart Image Optimizer:** Batch-compress JPG, PNG, and WebP files with live byte-savings readouts, convert formats, strip EXIF metadata, and crop with rule-of-thirds aspect guides (`1:1`, `4:3`, `16:9`, Free).
- **ZIP & Markdown Tools:** Inspect or extract ZIP archives safely (with zip-slip protection), bundle files into new ZIPs, generate offline QR code PNGs, and render Markdown documents cleanly to PDF or HTML.

---

## Download & Get Started

### Install on Android (`v1.1.0`)

1. Open the [**GitHub Releases (`v1.1.0`)**](https://github.com/sobahusn/ukit/releases/tag/v1.1.0) page and download **`uKit-Mobile-v1.1.0.apk`**.
2. Tap the downloaded APK on your Android device (allow _"Install unknown apps"_ if prompted).
3. Launch **uKit** — enjoy the branded startup transition, explore the 3-slide welcome tour (replayable anytime under **Settings → About**), and start processing files offline right away.

### Security & APK Verification

Because `uKit-Mobile-v1.1.0.apk` is signed and distributed directly via GitHub Releases rather than the Google Play Store, Android's Google Play Protect may show an _"App isn't recognized"_ prompt during sideloading. After verifying the APK checksum below, tap **`More details`** → **`Install anyway`**.

```bash
sha256sum uKit-Mobile-v1.1.0.apk
```

Compare the output against the `SHA-256` checksum published on the [`v1.1.0` GitHub Release](https://github.com/sobahusn/ukit/releases/tag/v1.1.0) before installing.

---

## Build from Source

uKit Mobile is engineered with **Bun**, **Expo SDK 58+**, **TypeScript (`strict`)**, and **Effect (`^4.2.0` + `@effect/ui-native`)** using pure state machines, typed `Command.Service` side effects, and Effect Service `Layers`.

```bash
# 1. Install dependencies
bun install

# 2. Start the Expo development server
bunx expo start

# 3. Run strict TypeScript, lint, and Vitest checks
bunx tsc --noEmit
bunx expo lint
bun run test

# 4. Build an Android APK or production bundle via EAS
bunx eas-cli build --platform android --profile apk
bunx eas-cli build --platform android --profile production
```

---

## Support the Project

uKit Mobile is free, open-source, ad-free, and 100% offline. If uKit saves you time, consider supporting indie development:

- **Trakteer:** [trakteer.id/sobahusn](https://trakteer.id/sobahusn)
- **SociaBuzz:** [sociabuzz.com/sobahusn/tribe](https://sociabuzz.com/sobahusn/tribe)

---

## License

MIT
