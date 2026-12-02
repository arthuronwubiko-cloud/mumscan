# Top 50 App Store & Google Play QR Scanner Benchmark

This starter template synthesizes the strongest UX patterns, safety controls, and multi-format utilities across the **Top 50 QR & Barcode scanner apps** on the Apple App Store and Google Play Store—while deliberately removing their most common frustrations.

---

## 1. Benchmark Landscape (6 App Archetypes)

| Archetype | Representative Store Leaders | Core Strengths Adopted |
|---|---|---|
| **Everyday Consumer Scanners** | *QRbot (TeaCapps)*, *QR & Barcode Scanner (Gamma Play)*, *QR Reader for iPhone (TapMedia)*, *Quick Scan*, *Simple Design QR Scanner*, *InShot QR Scanner* | Instant point-and-shoot auto-focus, zero-button capture, flashlight toggle, clean photo-library import |
| **Cybersecurity & Anti-Quishing** | *Kaspersky QR Scanner*, *Trend Micro Safe QR*, *Bitdefender / Norton Safe Web patterns* | Pre-navigation link inspection, warnings before opening redirects/IP links/spoofed domains, zero blind auto-redirects |
| **Power & Business Inventory** | *Orca Scan*, *Scandit Express*, *Scanbot SDK*, *Cognex Barcode Scanner*, *NeoReader* | Continuous **Batch Mode** scanning, retail 1D barcode coverage (`EAN-13`, `UPC-A`, `Code 128`), CSV/JSON/TXT exports |
| **Privacy-First & Open Source** | *Binary Eye*, *ZXing Barcode Scanner*, *SecScanQR* | 100% offline decoding, minimal permissions (camera only when active), no telemetry, no ad SDKs |
| **QR Creation & Sharing Suites** | *Qrafter*, *QR Tiger*, *ScanLife*, *Adobe Express QR* | Built-in generator for Websites, Wi-Fi cards, vCards, Email, Phone, and Notes with instant PNG/SVG export |
| **Native OS Engines** | *Apple Code Scanner (Control Center)*, *Google Lens* | Clean, reassuring bottom-sheet cards with plain-English contextual actions |

---

## 2. Anti-Patterns Deliberately Eliminated

1. **Aggressive Interstitial Ads & Tracking SDKs** — Zero ads, zero analytics beacons, zero third-party ad networks.
2. **Blind Auto-Redirects** — Every scanned URL stops at the **Link Safety Check** card first so you always see the real destination domain before tapping **Open Website**.
3. **Invasive Permissions** — Never asks for Contacts, Location, or full Photo Library access unless you choose to import an image.
4. **Paywalling Basic Features** — Wi-Fi scanning, Batch Mode, Saved History search, and CSV/JSON/TXT export work out of the box.
5. **Cryptic Tech Jargon** — Symbologies (`EAN_13`, `VCARD`, `HTTP`) are translated into plain human labels (*"Product Barcode (EAN-13)"*, *"Contact Card"*, *"Unencrypted Website"*).

---

## 3. Feature Matrix: Starter Template (Phase 1) vs. Next Phase (Phase 2)

| Capability | Phase 1 (Included Now) | Phase 2 (Ready to Extend) |
|---|---|---|
| Live Camera Multi-Format Scanning | QR, Data Matrix, Aztec, PDF417, EAN-13/8, UPC-A/E, Code 128/39/93, ITF via ZXing + native `BarcodeDetector` | Native iOS `AVFoundation` / Apple VisionKit Capacitor plugin for sub-100ms low-light lock |
| Photo & Clipboard Scan | File picker, drag-and-drop image, `Cmd+V` paste, macOS `Cmd+Shift+V` clipboard scan | macOS menu-bar popover & screen-region screenshot scanner |
| Quishing Link Shield | Local heuristic engine (dangerous schemes, IP hosts, `@` credentials, punycode `xn--`, HTTP, shorteners, suspicious TLDs) | Optional live Safe Browsing / Threat-Intel API lookup |
| Smart Contextual Actions | Website, Wi-Fi (with password toggle/copy), vCard/MeCard, Email, Phone, SMS, Map Geo, Calendar Event, Product Barcode lookup | Direct iOS `NEHotspotConfiguration` one-tap Wi-Fi join |
| QR Generator | Website, Wi-Fi, Contact, Note, Email, Phone with color presets & SVG/PNG download | Branded logo overlay & printable PDF flyer cards |
| History & Exports | Offline search, category filters, Favorites, formula-safe CSV, JSON, TXT export | Encrypted iCloud sync & Face ID / Touch ID lock |
