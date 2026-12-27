# ErgoKeeb Live Configurator — User Manual

**Web Configurator:** https://config.ergokeeb.com/  
**Online Printable Manual:** https://config.ergokeeb.com/manual.html

Customize your ErgoKeeb keyboard (and any Vial-compatible keyboard) directly in your browser over **WebHID** — no software installation, drivers, or firmware flashing required.

---

## 1. Quick Start & Browser Requirements

- **Supported Browsers:** Google Chrome, Microsoft Edge, Brave, or Opera on desktop. *(Safari and Firefox do not currently support WebHID.)*
- **Cable:** Use a **USB-C data cable** plugged directly into your computer (avoid charge-only cables).
- **Theme Switcher:** Click **☀️ Light / 🌙 Dark** in the header anytime to toggle between the white and dark themes.
- **Saving Behavior:**
  - **Keymap, Combos, Tap Dance, Key Overrides, and QMK Settings** save automatically to your keyboard.
  - **Trackball & Scroll** and **Lighting (VialRGB)** preview live — remember to click **Save to Keyboard (EEPROM)** so your changes stay after unplugging!

---

## 2. Connecting Your Keyboard

1. Visit `https://config.ergokeeb.com/` over HTTPS.
2. Plug in your keyboard via USB-C (for split boards, make sure the TRRS/TRS cable connects both halves).
3. Click **Connect Keyboard (WebHID)** in the top-right corner.
4. Select your keyboard from the browser popup and click **Connect**.
5. Your keyboard's exact layout, matrix size, layers, custom keycodes, rotary encoders, combos, tap dance, macros, RGB, and QMK settings load automatically.

> Without a keyboard plugged in, **Demo Mode** lets you safely preview sample boards (`EKCorne TB`, `Corne v4 Right Trackball · 44-Key`, and `EKBOX 3×5+3`).

---

## 3. Keymap Editor

- **Switch Layers:** Choose any layer pill (`L0 · BASE`, `L1 · NAV`, `L2 · NUM`, `L3 · SYM`, `L4 · MOUSE`, `L5 · EXTRA`, etc.).
- **Split Visual vs. Matrix Grid:** View your board's exact physical layout (including rotated thumb clusters & rotary encoders) or raw row/column cells.
- **Remap Any Key:** Click a key on the canvas, then select its replacement in the **Keycode Picker** below (`Basic`, `Symbols & Nav`, `Mods & Layers`, `Mouse & Trackball`, `Macros & TD`, `Media & RGB`, and `Board Custom`).
- **Dual-Role Quick Builders:**
  - **Layer-Tap `LT(L, K)`:** Tap for key `K`, hold for layer `L`.
  - **Mod-Tap `MT(M, K)`:** Tap for key `K`, hold for modifier `M`.
- **Raw QMK / Hex Input:** Enter keycodes like `KC_ESC`, `LT(1,KC_SPC)`, or `0x7E00` and click **Apply**.
- **Backup & Restore:** Use **Export Layout JSON** / **Import Layout JSON** to back up and restore your complete layout.
- **Load `vial.json`:** Load an external Vial layout definition file if needed.

---

## 4. Trackball & Scroll (Dual-Trackball ErgoKeeb Firmware)

Available on ErgoKeeb firmware with live `0xE0` trackball HID support (e.g., `rev4_1_trackball_dual`):

- **4 Modes per Side (Left & Right):** `Cursor Only`, `Scroll Only`, `Both (C+S)`, or `Disabled`.
- **Per-Layer Overrides:** Automatically switch either trackball's mode on specific layers (e.g., Right = Cursor on `L0 BASE`, Right = Scroll on `L1 NAV`). Use the **Preview Layer** pills to inspect each layer.
- **CPI & Snipe:** Tune Left CPI, Right CPI, Snipe Precision CPI (while holding `SNIPE`), and CPI Up/Down step.
- **Scroll Feel:** Adjust Vertical/Horizontal Scroll Divisors (lower = faster), Invert Vertical/Horizontal, Horizontal Scroll Enable, and Axis Lock.
- **Auto-Mouse Layer:** Automatically activates your Mouse layer (default `L4`) when moving the trackball and exits after the timeout (ms).
- **Presets & Share Links:** Apply built-in presets (*ErgoKeeb Default*, *macOS Natural*, *Right Scroll (L1)*, *Left-Handed*, *4K Precision*) or click **Copy Share Link** (`?cfg=...`) to share your settings.
- **Save to Keyboard (EEPROM):** Click this button before unplugging to keep your trackball settings permanently.

---

## 5. Combos

Press 2–4 trigger keys simultaneously to emit a single output keycode (e.g., `Q + W` → `Esc`). Select a slot, pick Trigger Keys 1–4 and the Output Key, then click **Save Combo**.

## 6. Tap Dance

Assign up to four actions to a single key (`TD(0)`–`TD(N)`): **On Tap**, **On Hold**, **On Double Tap**, and **On Tap + Hold**, plus a custom **Tapping Term (ms)**. After saving, place `TD(n)` on your keymap under **Macros & TD**.

## 7. Macros

Build sequences of **Type Text**, **Tap Key**, **Key Down**, **Key Up**, and **Delay (ms)**. Keep an eye on the **Macro Memory Budget** bar. Saving macros requires the keyboard to be **Unlocked** (see Section 11). Assign `M0`–`M15` on your keymap under **Macros & TD**.

## 8. Key Overrides

Remap a key when specific modifiers are held (e.g., `Shift + Backspace` → `Delete`). Configure Trigger Key, Replacement Key, Active Layers, Trigger/Negative/Suppressed Modifiers, check **Enabled**, and click **Save Override**.

## 9. Lighting (VialRGB)

Choose any supported RGB Matrix effect and tune **Brightness**, **Speed**, **Hue**, and **Saturation** live with the HSV swatch. Click **Save Lighting to EEPROM** to persist after unplugging.

## 10. QMK Settings

Adjust Tapping Term, Permissive Hold, Hold On Other Key Press, Retro Tapping, Quick Tap Term, Chordal Hold, Flow Tap Term, Combo Term, One-Shot Timeout/Tap Toggle, Tap Code Delay, Tapping Toggle (TT), and Auto-Shift Timeout live.

## 11. Vial Security Unlock / Lock

Sensitive operations (**saving Macros**, assigning **`QK_BOOT`**, and the live **Switch Matrix Tester**) require unlocking your keyboard for security:
1. Click **Unlock Keyboard** in the header (or follow the automatic prompt).
2. Hold the highlighted unlock keys together until the progress bar reaches 100%.
3. Click **Lock Keyboard** anytime when finished.

## 12. Switch Matrix & Trackball Tester

- **Switch Matrix Tester:** Click **Start Live Matrix Poll (WebHID)** (requires unlocked) and press every physical switch to verify green check-off.
- **Trackball & Scroll Feel Tester:** Roll both trackballs and click mouse buttons inside the pad to verify CPI, scroll direction, and buttons (`L`, `R`, `M`, `B4`, `B5`).

---

## 13. Troubleshooting & FAQ

- **WebHID unavailable:** Open in desktop Chrome, Edge, Brave, or Opera over `https://`.
- **Keyboard not shown in popup:** Use a USB-C data cable, close the Vial desktop app or other VIA tabs, and on Linux ensure QMK/Vial `udev` rules are installed.
- **Settings lost on unplug:** Click **Save to Keyboard (EEPROM)** on the Trackball and Lighting tabs.
- **Macros won't save:** Unlock your keyboard first using **Unlock Keyboard**.
- **Right half unresponsive:** Unplug USB-C, reseat the TRRS/TRS cable firmly on both halves, then reconnect USB-C.

Need help? Contact **support@ergokeeb.com**.
