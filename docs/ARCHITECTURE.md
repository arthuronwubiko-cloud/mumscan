# Structural Architecture Template (`MumCode Scan`)

This document defines the **structural and platform architecture**, intentionally separated from [UI_DESIGN_SYSTEM.md](./UI_DESIGN_SYSTEM.md) so core scanning, parsing, and security logic stays independent of styling.

---

## 1. Multi-Platform Architecture

```mermaid
flowchart TD
    Core["Shared TypeScript Core (src/core: scannerEngine, parser, safety, generator, storage)"]
    Bridge["Platform Capability Bridge (src/platform/bridge.ts)"]
    UI["React 19 UI Views (src/components/*)"]

    Web["Web PWA (Vite + Safari / Chrome + Camera / Photos)"]
    Mac["macOS Desktop (Electron hardened preload + Cmd+Shift+V clipboard scan)"]
    IOS["iPhone 13+ / iOS 16+ (Capacitor WebView + Info.plist / Podfile templates)"]

    Core --> UI
    Bridge --> UI
    UI --> Web
    UI --> Mac
    UI --> IOS
```

---

## 2. Target Device Compatibility Matrix

| Platform | Target Devices & OS | Runtime Engine | Camera & Image Input |
|---|---|---|---|
| **Web PWA** | Any modern desktop/mobile browser (including iPhone Safari "Add to Home Screen") | Vite static bundle (`dist/`) | `getUserMedia` + `BarcodeDetector` / `@zxing/browser`, Photo picker, Paste |
| **macOS Desktop** | MacBook & iMac (Apple Silicon `arm64` & Intel `x64`, macOS 13+) | Electron (`electron/main.cjs`, `electron/preload.cjs`) | Mac FaceTime / Continuity Camera, Drag-Drop, `Cmd+Shift+V` Clipboard Scan |
| **iPhone Mobile** | iPhone 13, 13 mini, 13 Pro, 13 Pro Max, iPhone 14/15/16+ (iOS 16.0+) | Capacitor (`capacitor.config.ts`) + `platform/ios/` templates | Rear wide camera (`facingMode: environment`), Torch toggle, iOS Photo Library |

> **Xcode Note:** Compiling the native `.ipa` for iPhone 13+ requires **Xcode** installed on macOS (`xcode-select` currently points to Command Line Tools only). In the meantime, the Web PWA works directly on iPhone 13+ Safari over HTTPS or local network, and `platform/ios/` holds the ready-to-merge iOS 16.0 templates.

---

## 3. Directory Responsibility Map

- `src/types/scan.ts` — Shared TypeScript interfaces for formats, parsed records, safety warnings, and desktop IPC.
- `src/core/safety.ts` — **Quishing Link Shield** ruleset (`analyzeUrlSafety`). Pure functions, zero network calls.
- `src/core/parser.ts` — Deterministic payload decoder (`parseScanPayload`) supporting URL, Wi-Fi, vCard/MeCard, Email, Phone, SMS, Geo, Calendar, and retail barcodes.
- `src/core/scannerEngine.ts` — Camera lifecycle, rear-lens selection, flashlight detection, batch cooldown deduplication, and multi-pass image decoding (including inverted contrast retry).
- `src/core/generator.ts` — Payload string builders and crisp QR rendering to SVG and PNG.
- `src/core/storage.ts` — Local browser/WebView persistence plus RFC-4180 + formula-injection-safe CSV, JSON, and TXT exporters.
- `src/platform/bridge.ts` — Single adapter deciding how copy, share, haptics, file download, and safe external opening behave on Web, Electron, and iOS.
- `electron/` — Hardened desktop main process (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, protocol allowlist `https:`, `http:`, `mailto:`, `tel:`, `sms:`).
- `platform/ios/` — Reference `Info.plist.template` and `Podfile.template` (`platform :ios, '16.0'`) ready for `npm run ios:init`.

---

## 4. Security Boundaries

1. **No Blind Navigation:** Scanned URLs never auto-launch in a browser; users review the Link Safety Check card first.
2. **Electron Sandboxing:** Renderer cannot access Node APIs directly; `window.mumDesktop` only exposes `openExternal` (strict protocol whitelist) and `readClipboardImage`.
3. **Spreadsheet Safety:** CSV exports prefix cells starting with `=`, `+`, `-`, `@`, tab, or CR with `'` to neutralize CSV formula injection in Excel or Numbers.
4. **Local-First Storage:** All scan history remains strictly on-device in `localStorage`.
