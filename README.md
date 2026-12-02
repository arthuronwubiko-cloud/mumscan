# MumCode Scan

A calm, privacy-first **QR & Barcode Scanner + Creator** built with **React 19 + TypeScript + Vite**, designed to be effortless for everyday use across **Web (PWA)**, **macOS Desktop (Electron)**, and **iPhone 13+ / iOS 16+ (Capacitor)**.

- **Structure Blueprint:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- **UI Styling System:** [docs/UI_DESIGN_SYSTEM.md](./docs/UI_DESIGN_SYSTEM.md)
- **Top 50 Store Benchmark:** [docs/TOP50_BENCHMARK.md](./docs/TOP50_BENCHMARK.md)

---

## Key Features

- **Effortless Scanning:** Live camera with automatic focus, rear-camera selection on iPhone, flashlight toggle, photo import, drag-and-drop image scan, and clipboard paste (`Cmd+V` / macOS `Cmd+Shift+V`).
- **Link Safety Check (Anti-Quishing):** Inspects URLs before opening — flags suspicious IP addresses, embedded `@` tricks, punycode (`xn--`) lookalikes, unencrypted HTTP, shortened links, and unsafe URI schemes.
- **Plain-English Smart Actions:** Understands Websites, Wi-Fi cards (with show/copy password), Contacts (`vCard`/`MeCard`), Email, Phone, SMS, Map Locations, Calendar Events, and Retail Product Barcodes (`EAN-13`, `UPC-A`).
- **Scan Multiple Items (Batch Mode):** Rapid continuous scanning with automatic duplicate cooldown.
- **Built-in QR Creator:** Generate clean QR codes for Websites, Wi-Fi, Contacts, Notes, Email, and Phone with PNG & SVG downloads.
- **Gen X–Friendly Readability:** Warm Linen & Botanical Sage styling, `Fraunces` + `Plus Jakarta Sans` typography, `>= 48px` labeled buttons, and a persistent **`A / A+` Larger Text** toggle.

---

## Quick Start Commands

### 1. Install Dependencies
```bash
npm install
```

### 2. Run on Web & Preview on iPhone 13+ Safari (Same Wi-Fi)
```bash
npm run dev
```
Open the Local URL on your Mac, or open the Network URL in Safari on your mother's iPhone (note: iOS Safari requires HTTPS for live camera access over LAN, while **Scan from Photos** works immediately over HTTP and **Add to Home Screen** installs it cleanly once hosted over HTTPS).

### 3. Run Unit Tests & Production Build
```bash
npm run typecheck
npm test
npm run build
```

### 4. Run on macOS Desktop (Electron)
In terminal 1:
```bash
npm run dev
```
In terminal 2:
```bash
npm run desktop:dev
```
Package a macOS `.dmg` / `.zip` installer (Apple Silicon + Intel):
```bash
npm run desktop:build
```

### 5. Build Native iPhone 13+ App (iOS 16+, requires Xcode)
Once **Xcode** is installed from the Mac App Store:
```bash
npm run ios:init
```
Apply camera & photo usage strings from `platform/ios/Info.plist.template` and `platform :ios, '16.0'` from `platform/ios/Podfile.template`, then:
```bash
npm run ios:sync
npm run ios:open
```
Connect the iPhone 13+ via USB, choose it as the run destination in Xcode, and press **Run**.
