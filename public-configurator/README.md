# ErgoKeeb Live Trackball Configurator (Public WebHID App)

A **zero-backend, \$0/month static web app** for ErgoKeeb Shopify & Etsy customers to tune their dual-trackball keyboards in real time using Chrome/Edge WebHID — **no firmware compiling or `.uf2` flashing required**.

## Features
- **Instant WebHID Live Tuning** (QMK Raw HID `0xE0` protocol, 100% compatible with Vial on the same keyboard)
- **Persistent RP2040 EEPROM Storage** (`EECONFIG_USER_DATA_SIZE = 64`) — settings survive unplugging and reboots
- **Both Left & Right Trackballs**:
  - 4 Modes: **Cursor Only**, **Scroll Only**, **Both (Cursor + Scroll)**, and **Disabled**
  - **Per-Layer Mode Overrides** (`L0`–`L5`+) on both sides
  - Independent CPI (`100–4000`), Right Snipe CPI, CPI Step, Vertical/Horizontal Scroll Divisors, V/H Inversion, Horizontal Scroll toggle, and Axis Lock
- **Auto-Mouse Layer**: Enable/Disable, Target Layer, Timeout (ms), Movement Threshold, and Scroll-Trigger toggle
- **Customer Presets + Shareable Config URLs (`?cfg=...`) + JSON Import/Export + Live Trackball Test Pad**

---

## Free Hosting Options (\$0/month)

### Option A: Cloudflare Pages (Recommended — Free Custom Domain `config.ergokeeb.com`)
1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Direct Upload** (or connect your GitHub repo and set **Build output directory** to `public-configurator` with no build command).
2. Point your custom domain `config.ergokeeb.com` to the Pages project.
3. Done — HTTPS is automatic (WebHID requires HTTPS or `localhost`).

### Option B: GitHub Pages (Free)
1. Push `public-configurator/` to your GitHub repo (or a dedicated public repo `ergokeeb/configurator`).
2. Enable **Settings → Pages** and deploy the `public-configurator` folder.

### Option C: Embed in Your Shopify Store
After deploying to Cloudflare Pages (`https://config.ergokeeb.com`), embed it in a Shopify page (`ergokeeb.com/pages/trackball-config`) with:
```html
<iframe
  src="https://config.ergokeeb.com"
  allow="hid"
  style="width:100%; min-height:1100px; border:none; border-radius:12px;"
></iframe>
```
*(Note: `allow="hid"` is required for WebHID inside an iframe!)*
