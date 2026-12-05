'use strict';
'require baseclass';
'require ui';

/*
 * luci-theme-zora — sidebar / tab menu renderer.
 *
 * Renders the LuCI menu tree into the LCARS sidebar (#topmenu),
 * the mode switcher (#modemenu, only when more than one top level
 * mode exists) and the page tab strip (#tabmenu).
 */
return baseclass.extend({
	__init__() {
		ui.menu.load().then(L.bind(this.render, this));
		this.bindNavToggle();
	},

	render(tree) {
		let node = tree;
		let url = '';

		this.renderModeMenu(tree);

		if (L.env.dispatchpath.length >= 3) {
			for (let i = 0; i < 3 && node; i++) {
				node = node.children[L.env.dispatchpath[i]];
				url = url + (url ? '/' : '') + L.env.dispatchpath[i];
			}

			if (node)
				this.renderTabMenu(node, url);
		}
	},

	bindNavToggle() {
		const body = document.body;
		const toggle = document.querySelector('[data-zora-nav-toggle]');

		const setOpen = (open) => {
			body.classList.toggle('z-nav-open', open);

			if (toggle)
				toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
		};

		if (toggle)
			toggle.addEventListener('click', () => setOpen(!body.classList.contains('z-nav-open')));

		document.querySelectorAll('[data-zora-nav-close]').forEach((el) => {
			el.addEventListener('click', () => setOpen(false));
		});

		document.addEventListener('keydown', (ev) => {
			if (ev.key === 'Escape' && body.classList.contains('z-nav-open'))
				setOpen(false);
		});
	},

	renderTabMenu(tree, url, level) {
		const container = document.querySelector('#tabmenu');
		const ul = E('ul', { 'class': 'tabs' });
		const children = ui.menu.getChildren(tree);
		let activeNode = null;

		children.forEach((child) => {
			const isActive = (L.env.dispatchpath[3 + (level || 0)] == child.name);
			const className = 'tabmenu-item-%s%s'.format(child.name, isActive ? ' active' : '');

			ul.appendChild(E('li', { 'class': className }, [
				E('a', { 'href': L.url(url, child.name) }, [ _(child.title) ])
			]));

			if (isActive)
				activeNode = child;
		});

		if (ul.children.length == 0)
			return E([]);

		container.appendChild(ul);
		container.style.display = '';

		if (activeNode)
			this.renderTabMenu(activeNode, url + '/' + activeNode.name, (level || 0) + 1);

		return ul;
	},

	renderMainMenu(tree, url, level) {
		const lvl = level || 0;
		const ul = lvl ? E('ul', { 'class': 'slide-menu' }) : document.querySelector('#topmenu');
		const children = ui.menu.getChildren(tree);

		if (children.length == 0 || lvl > 1)
			return E([]);

		children.forEach((child) => {
			const isActive = (L.env.dispatchpath[lvl + 1] == child.name);
			const submenu = this.renderMainMenu(child, url + '/' + child.name, lvl + 1);
			const hasSub = !!submenu.firstElementChild;

			let link;

			if (!lvl && hasSub) {
				link = E('a', {
					'class': 'menu',
					'href': '#',
					'role': 'button',
					'aria-expanded': isActive ? 'true' : 'false',
					'click': (ev) => {
						ev.preventDefault();
						const li = ev.currentTarget.parentNode;
						const open = !li.classList.contains('open');
						li.classList.toggle('open', open);
						ev.currentTarget.setAttribute('aria-expanded', open ? 'true' : 'false');
					}
				}, [ E('span', { 'class': 'z-nav-label' }, [ _(child.title) ]) ]);
			}
			else {
				link = E('a', {
					'href': L.url(url, child.name),
					'aria-current': isActive ? 'page' : null
				}, [ E('span', { 'class': 'z-nav-label' }, [ _(child.title) ]) ]);
			}

			const classes = [
				'z-nav-%s'.format(child.name),
				isActive ? 'active' : '',
				(isActive && hasSub) ? 'open' : '',
				hasSub ? 'has-sub' : ''
			].filter(Boolean).join(' ');

			ul.appendChild(E('li', { 'class': classes }, [ link, submenu ]));
		});

		ul.style.display = '';

		return ul;
	},

	renderModeMenu(tree) {
		const ul = document.querySelector('#modemenu');
		const children = ui.menu.getChildren(tree);

		children.forEach((child, index) => {
			const isActive = L.env.requestpath.length
				? child.name === L.env.requestpath[0]
				: index === 0;

			ul.appendChild(E('li', { 'class': isActive ? 'active' : '' }, [
				E('a', { 'href': L.url(child.name) }, [ _(child.title) ])
			]));

			if (isActive)
				this.renderMainMenu(child, child.name);
		});

		if (ul.children.length > 1)
			ul.style.display = '';
	}
});
