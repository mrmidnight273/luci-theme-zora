#
# luci-theme-zora — USS Montana NCC-1889 // Zora Core
#
# Tactical LCARS-inspired LuCI theme with three switchable alert modes
# and a live bridge telemetry strip.
#
# Licensed under the Apache License, Version 2.0.
#

include $(TOPDIR)/rules.mk

LUCI_TITLE:=Zora Theme (USS Montana NCC-1889 tactical bridge)
LUCI_DEPENDS:=+luci-base

# apk (OpenWrt 25.x/26.x) requires a strictly numeric version; opkg accepts it too.
# Resulting package version: 1.0.0-r1
PKG_VERSION:=1.0.0
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=Zora Core Engineering

# Builds without git history still need a deterministic translation version.
PKG_PO_VERSION:=$(PKG_VERSION)-r$(PKG_RELEASE)

# The stylesheet relies on custom properties, color-mix(), clip-path and
# layered gradients that csstidy mangles. Ship it as authored.
CONFIG_LUCI_CSSTIDY:=
LUCI_MINIFY_CSS:=0

# Ship ucode template sources rather than SDK-specific precompiled bytecode,
# so a single package works across 24.10 and snapshot/26.x runtimes.
CONFIG_LUCI_UTMIN:=
LUCI_MINIFY_UT:=0

define Package/luci-theme-zora/postrm
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || {
	uci -q delete luci.themes.Zora
	case "$$(uci -q get luci.main.mediaurlbase)" in
		/luci-static/zora*)
			uci -q set luci.main.mediaurlbase='/luci-static/bootstrap'
			;;
	esac
	uci commit luci
}
exit 0
endef

# In-tree (feeds/luci/themes/) use ../../luci.mk instead.
include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
