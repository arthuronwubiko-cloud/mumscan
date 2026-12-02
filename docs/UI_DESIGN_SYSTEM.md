# UI Styling & Design System Template (`Warm Linen & Botanical Sage`)

This document specifies the **visual design system, typography, accessibility scale, and ergonomic interaction layer**, kept strictly separate from [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 1. Audience & Aesthetic Direction

- **Intended Audience:** Built to feel inviting, calm, and refined for **Gen X women** and everyday users who value clarity over noisy tech dashboards.
- **Direction:** **Warm Linen & Botanical Sage** — tactile porcelain cards resting on warm ivory paper, paired with serene sage-teal actions and subtle terracotta editorial highlights. Zero neon clutter, zero harsh dark-mode glare, zero confusing icon-only buttons.

---

## 2. Color Tokens (`src/styles/tokens.css`)

| Role | Token | Hex | Usage |
|---|---|---|---|
| **Page Canvas** | `--bg-canvas` | `#FBF8F3` | Warm linen background across all screens |
| **Card Surface** | `--bg-panel` | `#FFFFFF` | Elevated Porcelain surfaces with crisp stone borders |
| **Soft Well** | `--bg-subtle` | `#F3ECE3` | Input fields, segmented controls, secondary pill backgrounds |
| **Primary Ink** | `--text-primary` | `#23201D` | Deep Espresso text (>13:1 contrast against canvas) |
| **Secondary Ink** | `--text-muted` | `#5C544D` | Clear Warm Taupe descriptions and metadata |
| **Primary Accent** | `--accent-primary` | `#26685C` | Botanical Sage-Teal — primary buttons, active tabs, viewfinder reticle |
| **Accent Hover** | `--accent-primary-hover` | `#1D5248` | High-feedback hover/active state |
| **Warm Highlight** | `--accent-warm` | `#C76A53` | Terracotta Rose — favorites, batch badges, warm accents |
| **Camera Lens** | `--bg-lens` | `#1D1B1A` | Soft obsidian kept inside the camera viewfinder only |
| **Link Shield: Safe** | `--status-safe` | `#1B6E3A` on `#E8F6EC` | Paired with shield-check icon & *"Looks safe to open"* |
| **Link Shield: Caution** | `--status-caution` | `#9A4D09` on `#FEF3E0` | Paired with alert-triangle icon & *"Double-check before opening"* |
| **Link Shield: Danger** | `--status-danger` | `#B91C1C` on `#FDEBEB` | Paired with octagon-alert icon & *"Stop — suspicious link"* |

---

## 3. Typography & Comfortable Reading Scale

| Layer | Font Stack | Weights | Purpose |
|---|---|---|---|
| **Editorial Titles** | `Fraunces, Georgia, serif` | `600`, `700` | Warm, classic serif headings with gentle stroke contrast |
| **UI & Controls** | `Plus Jakarta Sans, -apple-system, sans-serif` | `400`, `500`, `600`, `700` | Wide-aperture humanist sans-serif at `16px` base size (`1.55` line height) |
| **Codes & Keys** | `IBM Plex Mono, monospace` | `400`, `500` | Distinguishes `0`/`O` and `1`/`l` clearly in Wi-Fi passwords and URLs |

### Built-In Larger Text Accessibility (`A / A+`)
- A prominent **`Larger Text`** toggle in the header switches `<html data-text-size="large">`, smoothly increasing `--font-scale` from `1` to `1.15` across body copy, buttons, and parsed results, saved automatically in `localStorage`.

---

## 4. Effortless Ergonomics & Responsive Layout

1. **Always-Labeled Controls:** Every navigation item and primary action displays both an icon and a plain-English label (`Scan Code`, `Create QR`, `Saved Scans`, `Devices`).
2. **Generous Tap Targets:** All primary buttons and tabs use `min-height: 48px` (exceeding Apple's 44pt guideline) with distinct `1px` borders and visible `:focus-visible` rings.
3. **Adaptive Shells:**
   - **Desktop / Mac (`>= 860px`):** Left navigation rail + two-column workspace (camera viewfinder left, live Safety & Result card pinned right) + draggable macOS titlebar padding (`-webkit-app-region: drag`).
   - **iPhone 13+ / Mobile (`< 860px`):** Full-width top header respecting `env(safe-area-inset-top)`, generous single-column flow, and a sticky bottom tab bar honoring `env(safe-area-inset-bottom)`.
