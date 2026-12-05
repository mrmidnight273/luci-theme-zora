'use strict';
'require baseclass';
'require rpc';
'require poll';

/*
 * luci-theme-zora — Live Bridge Telemetry strip.
 *
 * Fills the #zora-telemetry strip rendered by themes/zora/header.ut.
 * All calls are asynchronous ubus RPCs scheduled through L.Poll every
 * 5 seconds; every call degrades independently, so a missing service,
 * interface or ACL never blocks the page or the other readouts.
 *
 * Readouts:
 *   uptime / load  <- system.info
 *   wan            <- network.interface.wan.status
 *   ctrld          <- service.list { name: "ctrld" }
 *   sqm            <- uci.get { config: "sqm" } + file.list /var/run/sqm
 *
 * Also wires the alert mode quick-switcher (data-theme on <html>,
 * persisted in localStorage under "zora.alert").
 */

const INTERVAL = 5;
const STORE_KEY = 'zora.alert';
const MODES = [ 'bridge', 'black-alert', 'red-alert' ];
const SQM_STATE_DIR = '/var/run/sqm';

const callSystemInfo = rpc.declare({
	object: 'system',
	method: 'info'
});

const callWanStatus = rpc.declare({
	object: 'network.interface.wan',
	method: 'status'
});

const callServiceList = rpc.declare({
	object: 'service',
	method: 'list',
	params: [ 'name' ]
});

const callUciGet = rpc.declare({
	object: 'uci',
	method: 'get',
	params: [ 'config' ]
});

const callFileList = rpc.declare({
	object: 'file',
	method: 'list',
	params: [ 'path' ]
});

/* Resolve to null instead of rejecting; non-object replies are ubus status codes. */
function settle(promise) {
	return Promise.resolve(promise).then(
		(res) => (L.isObject(res) ? res : null),
		() => null
	);
}

function fmtUptime(secs) {
	const s = Math.max(0, Math.floor(+secs || 0));

	return '%dd %02d:%02d:%02d'.format(
		Math.floor(s / 86400),
		Math.floor(s / 3600) % 24,
		Math.floor(s / 60) % 60,
		s % 60);
}

return baseclass.extend({
	__init__() {
		this.root = document.getElementById('zora-telemetry');

		if (!this.root)
			return;

		this.uptimeBase = null;
		this.uptimeStamp = 0;
		this.cells = {};

		this.root.querySelectorAll('[data-tm]').forEach((dl) => {
			this.cells[dl.getAttribute('data-tm')] = dl;
		});

		this.bindModeSwitcher();

		this.refresh = L.bind(this.refresh, this);

		/* First readout immediately, then every INTERVAL seconds via L.Poll. */
		this.refresh();
		poll.add(this.refresh, INTERVAL);

		if (!poll.active())
			poll.start();

		/* Local 1 Hz uptime tick between polls, purely cosmetic. */
		window.setInterval(L.bind(this.tickUptime, this), 1000);
	},

	/* --- alert modes ----------------------------------------------------- */

	getMode() {
		const m = document.documentElement.getAttribute('data-theme');
		return MODES.indexOf(m) > -1 ? m : MODES[0];
	},

	setMode(mode) {
		if (MODES.indexOf(mode) < 0)
			mode = MODES[0];

		document.documentElement.setAttribute('data-theme', mode);

		try { window.localStorage.setItem(STORE_KEY, mode); }
		catch (e) { /* private mode / storage disabled: session-only */ }

		this.syncModeButtons();

		document.dispatchEvent(new CustomEvent('zora-alert-mode', { detail: { mode } }));
	},

	syncModeButtons() {
		const cur = this.getMode();

		document.querySelectorAll('[data-zora-mode]').forEach((btn) => {
			btn.setAttribute('aria-pressed', btn.getAttribute('data-zora-mode') === cur ? 'true' : 'false');
		});
	},

	bindModeSwitcher() {
		this.root.querySelectorAll('[data-zora-mode]').forEach((btn) => {
			btn.addEventListener('click', () => this.setMode(btn.getAttribute('data-zora-mode')));
		});

		/* Keep multiple open tabs in sync. */
		window.addEventListener('storage', (ev) => {
			if (ev.key === STORE_KEY && MODES.indexOf(ev.newValue) > -1) {
				document.documentElement.setAttribute('data-theme', ev.newValue);
				this.syncModeButtons();
			}
		});

		this.syncModeButtons();
	},

	/* --- rendering ------------------------------------------------------- */

	setCell(key, text, state, title) {
		const dl = this.cells[key];

		if (!dl)
			return;

		const dd = dl.querySelector('dd');

		if (dd.textContent !== text)
			dd.textContent = text;

		dl.setAttribute('data-state', state || 'idle');

		if (title)
			dl.setAttribute('title', title);
		else
			dl.removeAttribute('title');
	},

	tickUptime() {
		if (this.uptimeBase == null || document.hidden)
			return;

		const elapsed = (Date.now() - this.uptimeStamp) / 1000;
		const dd = this.cells.uptime && this.cells.uptime.querySelector('dd');

		if (dd)
			dd.textContent = fmtUptime(this.uptimeBase + elapsed);
	},

	/* --- readouts -------------------------------------------------------- */

	refresh() {
		/* Don't spend RPCs on a background tab. */
		if (document.hidden || this.busy)
			return Promise.resolve();

		this.busy = true;

		return Promise.all([
			settle(callSystemInfo()).then(L.bind(this.renderSystem, this)),
			settle(callWanStatus()).then(L.bind(this.renderWan, this)),
			settle(callServiceList('ctrld')).then(L.bind(this.renderCtrld, this)),
			Promise.all([
				settle(callUciGet('sqm')),
				settle(callFileList(SQM_STATE_DIR))
			]).then(L.bind(this.renderSqm, this))
		]).catch(() => { /* never break the poll loop */ }).then(() => {
			this.busy = false;
		});
	},

	renderSystem(info) {
		if (!info) {
			this.uptimeBase = null;
			this.setCell('uptime', 'NO DATA', 'off');
			this.setCell('load', 'NO DATA', 'off');
			return;
		}

		this.uptimeBase = +info.uptime || 0;
		this.uptimeStamp = Date.now();
		this.setCell('uptime', fmtUptime(this.uptimeBase), 'ok');

		const load = Array.isArray(info.load) ? info.load : [];
		const l1 = (+load[0] || 0) / 65536;
		const l5 = (+load[1] || 0) / 65536;
		const l15 = (+load[2] || 0) / 65536;

		this.setCell('load', l1.toFixed(2),
			(l1 >= 4) ? 'crit' : (l1 >= 2) ? 'warn' : 'ok',
			'Load average: %.2f / %.2f / %.2f'.format(l1, l5, l15));
	},

	renderWan(st) {
		if (!st) {
			this.setCell('wan', 'NO IFACE', 'off', 'network.interface.wan not present');
			return;
		}

		if (!st.up) {
			this.setCell('wan', 'DOWN', 'crit',
				'WAN down%s'.format(st.device ? ' (%s)'.format(st.device) : ''));
			return;
		}

		const v4 = Array.isArray(st['ipv4-address']) && st['ipv4-address'][0];
		const dev = st.l3_device || st.device || '';

		this.setCell('wan', 'UP', 'ok',
			[ 'WAN up', dev, v4 ? '%s/%d'.format(v4.address, v4.mask) : null,
			  st.uptime != null ? 'for ' + fmtUptime(st.uptime) : null ]
				.filter(Boolean).join(' · '));
	},

	renderCtrld(list) {
		const svc = list && list.ctrld;

		if (!svc) {
			this.setCell('ctrld', 'OFFLINE', 'off', 'ctrld service not installed');
			return;
		}

		const instances = L.isObject(svc.instances) ? Object.values(svc.instances) : [];
		const running = instances.filter((i) => i && i.running);

		if (running.length) {
			const pid = running[0].pid;
			this.setCell('ctrld', 'NOMINAL', 'ok',
				'ctrld DNS proxy running%s'.format(pid ? ' (pid %d)'.format(pid) : ''));
		}
		else {
			this.setCell('ctrld', 'OFFLINE', 'crit', 'ctrld DNS proxy is not running');
		}
	},

	renderSqm(res) {
		const cfg = res[0], dir = res[1];
		const values = cfg && L.isObject(cfg.values) ? cfg.values : null;

		if (!values) {
			this.setCell('sqm', 'N/A', 'off', 'sqm-scripts not installed');
			return;
		}

		const queues = Object.keys(values)
			.map((k) => values[k])
			.filter((s) => s && s['.type'] === 'queue' && s.enabled === '1' && s.interface);

		if (!queues.length) {
			this.setCell('sqm', 'DISABLED', 'off', 'No enabled SQM queue');
			return;
		}

		const qdisc = String(queues[0].qdisc || 'cake').toUpperCase();
		const entries = (dir && Array.isArray(dir.entries)) ? dir.entries : null;

		if (entries == null) {
			/* State directory unreadable/missing: configured but not running. */
			this.setCell('sqm', 'STANDBY', 'warn',
				'%s configured on %s, no active state'.format(qdisc, queues.map((q) => q.interface).join(', ')));
			return;
		}

		const active = queues.filter((q) => entries.some((e) =>
			e && (e.name === q.interface + '.state' || String(e.name).indexOf(q.interface + '.') === 0)));

		if (active.length) {
			this.setCell('sqm', '%s ACTIVE'.format(qdisc), 'ok',
				'%s shaping on %s'.format(qdisc, active.map((q) => q.interface).join(', ')));
		}
		else {
			this.setCell('sqm', 'STANDBY', 'warn',
				'%s configured on %s, not running'.format(qdisc, queues.map((q) => q.interface).join(', ')));
		}
	}
});
