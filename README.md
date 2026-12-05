# luci-theme-zora

**USS Montana NCC-1889 // Zora Core** — a tactical, LCARS-inspired LuCI theme for
OpenWrt 24.10 and 25.x/26.x (snapshot). Builds as `.ipk` (opkg) or `.apk` (apk)
through the standard `luci.mk`.

- Zero external resources — no web fonts, no CDNs, no remote images. System sans-serif
  for labels, `ui-monospace, 'Cascadia Code', 'JetBrains Mono', monospace` for data.
- Three alert modes switchable at runtime, persisted in `localStorage`.
- Chamfered "tactical" panels with corner brackets instead of rounded cards.
- Monospace, `tabular-nums` data tables everywhere (DHCP leases, WireGuard peers,
  firewall zones, `pbr` rules, any `.cbi-section-table`).
- Live bridge telemetry strip polled every 5 s.
- Custom login with a pure-CSS starfield / subspace grid backdrop.

## Alert modes

Set on `<html data-theme="…">`, stored in `localStorage["zora.alert"]`, switched from
the telemetry strip (`OPS` | `BLACK ALERT` | `RED ALERT`) or the login page.

| Mode | `data-theme` | BG | Cards | Borders | Primary | Secondary | Text |
|---|---|---|---|---|---|---|---|
| USS Montana Ops (default) | `bridge` | `#090D16` | `#111827` | `#1E293B` | `#00FFD5` | `#F2A900` | `#E2E8F0` |
| Section 31 Stealth | `black-alert` | `#07010F` | `#100422` | `#2E1065` | `#BF00FF` | `#00FFD5` | `#E2E8F0` |
| Tactical Warning | `red-alert` | `#140505` | `#220808` | `#7F1D1D` | `#EF4444` | `#F59E0B` | `#FEE2E2` |

The saved mode is applied by an inline script in `<head>` before the stylesheet paints,
so there is no flash of the default palette.

## Telemetry strip

Rendered server-side in the header (placeholders), filled asynchronously by
`zora-telemetry.js` via `rpc.declare` + `L.Poll` (5 s). Every readout fails
independently and never blocks the page; polling is skipped while the tab is hidden.

| Readout | Source | States |
|---|---|---|
| Uptime, load 1m | `system` → `info` | live, ticks locally between polls |
| WAN | `network.interface.wan` → `status` | `UP` / `DOWN` (pulsing) / `NO IFACE` |
| ctrld DNS | `service` → `list {name:"ctrld"}` | `NOMINAL` / `OFFLINE` (pulses if installed but stopped) |
| SQM // CAKE | `uci` → `get {config:"sqm"}` + `file` → `list /var/run/sqm` | `CAKE ACTIVE` / `STANDBY` / `DISABLED` / `N/A` |

The ubus/uci/file grants are in `root/usr/share/rpcd/acl.d/luci-theme-zora.json`
(root already has them; the group matters for non-root LuCI users).
Clicking LuCI's “Refreshing” indicator pauses the poll, including the strip.

## Layout

```
Makefile                                         luci.mk package (apk + opkg)
ucode/template/themes/zora/header.ut             shell, sidebar, top bar, telemetry strip
ucode/template/themes/zora/footer.ut             footer, loads menu + telemetry modules
ucode/template/themes/zora/sysauth.ut            custom login page
htdocs/luci-static/zora/cascade.css              the whole theme (single stylesheet)
htdocs/luci-static/zora/favicon.svg
htdocs/luci-static/resources/menu-zora.js        sidebar / tab / mode menu renderer
htdocs/luci-static/resources/zora-telemetry.js   telemetry + alert-mode switcher
root/etc/uci-defaults/99-luci-theme-zora         registers + activates the theme
root/usr/share/rpcd/acl.d/luci-theme-zora.json   rpcd ACL for the telemetry calls
```

Templates are ucode (`.ut`): OpenWrt 23.05+ render ucode natively, while Lua `.htm`
templates would require the optional `luci-lua-runtime`.

## Build

Out of tree (SDK or buildroot with the `luci` feed installed):

```sh
git clone https://github.com/mrmidnight273/luci-theme-zora.git package/luci-theme-zora
make menuconfig   # LuCI → Themes → luci-theme-zora
make package/luci-theme-zora/compile V=s
```

In-tree (inside `feeds/luci/themes/`), change the last include in the `Makefile`
to `include ../../luci.mk`.

## Install / activate

On install (and first boot of an image) `uci-defaults` registers
`luci.themes.Zora=/luci-static/zora` and sets it as `luci.main.mediaurlbase`.
Removing the package deletes the entry and falls back to Bootstrap if Zora was active.

## License

Apache-2.0
