import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { BUILDER_ROOT, config } from './config.mjs';
import { buildDevCss } from './css.mjs';
import { cssConfig } from './vite-css.mjs';
import { buildScripts } from './js.mjs';
import { buildSprite } from './sprite.mjs';
import { generateFonts } from './fonts.mjs';
import { compilePage, getPages } from './pages.mjs';
import { isWithin, mimeFor, send } from './utils.mjs';

const VITE_CLIENT = '<script type="module" src="/@vite/client"></script>';

function injectClient(html) {
	if (html.includes('</head>')) {
		return html.replace('</head>', `\t${VITE_CLIENT}\n</head>`);
	}
	return `${VITE_CLIENT}\n${html}`;
}

function serveFile(res, filePath) {
	res.statusCode = 200;
	res.setHeader('Content-Type', mimeFor(filePath));
	res.setHeader('Cache-Control', 'no-store');
	fs.createReadStream(filePath).pipe(res);
}

export async function runDev(project, { port = 3000, host = false } = {}) {
	// как gulp: перед стартом генерируем @font-face
	generateFonts(project.root);

	// заполняется в configureServer: preprocessCSS нужен resolved config
	let viteConfig = null;

	const state = {
		css: null,
		cssPromise: null,
		js: null,
		jsPromise: null,
		sprite: null,
		spritePromise: null
	};

	function getCss() {
		if (state.css) return Promise.resolve(state.css);
		if (!state.cssPromise) {
			state.cssPromise = buildDevCss(project.root, viteConfig)
				.then(result => {
					state.css = result;
					return result;
				})
				.finally(() => {
					state.cssPromise = null;
				});
		}
		return state.cssPromise;
	}

	function getJs() {
		if (state.js) return Promise.resolve(state.js);
		if (!state.jsPromise) {
			state.jsPromise = buildScripts(project.root, false)
				.then(result => {
					state.js = result;
					return result;
				})
				.finally(() => {
					state.jsPromise = null;
				});
		}
		return state.jsPromise;
	}

	function getSprite() {
		if (state.sprite !== null) return Promise.resolve(state.sprite);
		if (!state.spritePromise) {
			state.spritePromise = buildSprite(project.root)
				.then(result => {
					state.sprite = result === null ? false : result;
					return state.sprite;
				})
				.finally(() => {
					state.spritePromise = null;
				});
		}
		return state.spritePromise;
	}

	function serveFrom(baseDir, relativeUrl, res) {
		const rel = relativeUrl.replace(/^\/+/, '');
		const target = path.resolve(baseDir, rel);

		if (!isWithin(baseDir, target) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
			send(res, 404, 'Not found');
			return;
		}

		serveFile(res, target);
	}

	async function handleRequest(pathname, res) {
		// styles
		if (pathname === '/css/main.min.css') {
			const { css } = await getCss();
			send(res, 200, css, 'text/css; charset=utf-8');
			return true;
		}

		if (pathname === '/css/main.min.css.map') {
			const { map } = await getCss();
			if (!map) {
				send(res, 404, 'Not found');
			} else {
				send(res, 200, map, 'application/json; charset=utf-8');
			}
			return true;
		}

		// scripts
		if (pathname === '/js/common.min.js' || pathname === '/js/scripts.min.js') {
			const { common, scripts } = await getJs();
			send(
				res,
				200,
				pathname === '/js/common.min.js' ? common : scripts,
				'application/javascript; charset=utf-8'
			);
			return true;
		}

		// svg sprite
		if (pathname === `/assets/icons/${config.svg.sprite}`) {
			const sprite = await getSprite();
			if (!sprite) {
				send(res, 404, 'Not found');
			} else {
				send(res, 200, sprite, 'image/svg+xml');
			}
			return true;
		}

		// libs/
		if (pathname.startsWith('/libs/')) {
			serveFrom(
				path.join(project.root, config.libs.src),
				pathname.slice('/libs'.length),
				res
			);
			return true;
		}

		// assets/ (images, fonts, отдельные иконки)
		if (pathname.startsWith('/assets/')) {
			serveFrom(
				path.join(project.root, 'src/assets'),
				pathname.slice('/assets'.length),
				res
			);
			return true;
		}

		// html-страницы
		const pages = getPages(project.root);

		let target = pathname;

		if (target === '/') {
			target = '/index.html';

			// если index.html нет — отдаём первую страницу
			if (!pages.some(item => `/${item.fileName}` === target) && pages.length) {
				target = `/${pages[0].fileName}`;
			}
		}

		const page = pages.find(item => `/${item.fileName}` === target);

		if (page) {
			const { html } = compilePage(page, project.root, false);
			send(res, 200, injectClient(html), 'text/html; charset=utf-8');
			return true;
		}

		return false;
	}

	let reloadTimer = null;
	const pendingKinds = new Set();

	function scheduleFlush(server) {
		clearTimeout(reloadTimer);
		reloadTimer = setTimeout(async () => {
			const kinds = new Set(pendingKinds);
			pendingKinds.clear();

			const cssChanged = kinds.has('css') || kinds.has('fonts');
			const hardReload =
				kinds.has('html') ||
				kinds.has('js') ||
				kinds.has('icons') ||
				kinds.has('assets');

			if (kinds.has('fonts')) {
				generateFonts(project.root);
			}

			// CSS/шрифты: пересобираем и обновляем stylesheet без
			// перезагрузки страницы (CSS HMR).
			if (cssChanged) {
				state.css = null;

				try {
					await getCss();
				} catch (error) {
					console.error('[css]', error);

					server.ws.send({
						type: 'error',
						err: {
							message: error.message || String(error),
							stack: error.stack || ''
						}
					});

					return;
				}
			}

			if (kinds.has('js')) state.js = null;

			if (kinds.has('icons')) {
				state.sprite = null;
				await getSprite();
			}

			// Pug/JS/иконки/картинки требуют полной перезагрузки.
			if (hardReload) {
				server.ws.send({ type: 'full-reload' });
				return;
			}

			// Только CSS (и/или шрифты).
			if (cssChanged) {
				server.ws.send({
					type: 'update',
					updates: [
						{
							type: 'css-update',
							path: 'css/main.min.css',
							acceptedPath: 'css/main.min.css',
							timestamp: Date.now()
						}
					]
				});
			}
		}, 100);
	}

	function setupWatcher(server) {
		const roots = ['src/pug', 'src/sass', 'src/js', 'src/libs', 'src/assets']
			.map(rel => path.join(project.root, rel))
			.filter(dir => fs.existsSync(dir));

		server.watcher.add(roots);

		server.watcher.on('all', (event, file) => {
			if (event !== 'add' && event !== 'change' && event !== 'unlink') return;
			if (!isWithin(project.root, file)) return;

			const rel = path.relative(project.root, file).split(path.sep).join('/');

			if (process.env.VITE_BUILDER_DEBUG) {
				console.log('[watch]', event, rel);
			}

			let kind = null;

			if (rel.startsWith('src/pug/')) kind = 'html';
			else if (rel.startsWith('src/sass/')) kind = 'css';
			else if (rel.startsWith('src/js/') || rel.startsWith('src/libs/')) kind = 'js';
			else if (rel.startsWith('src/assets/icons/')) kind = 'icons';
			else if (rel.startsWith('src/assets/fonts/')) kind = 'fonts';
			else if (rel.startsWith('src/assets/')) kind = 'assets';

			if (!kind) return;

			pendingKinds.add(kind);
			scheduleFlush(server);
		});
	}

	const plugin = {
		name: 'vite-layout-dev',
		apply: 'serve',
		configureServer(server) {
			viteConfig = server.config;

			// Наши URL'ы обрабатываем до внутренних middleware Vite.
			server.middlewares.use(async (req, res, next) => {
				try {
					const url = new URL(req.url, 'http://localhost');
					const pathname = decodeURIComponent(url.pathname);

					const handled = await handleRequest(pathname, res);

					if (!handled) next();
				} catch (error) {
					console.error(error);
					if (!res.headersSent) {
						send(res, 500, String(error.stack || error));
					}
				}
			});

			setupWatcher(server);
		}
	};

	const server = await createServer({
		configFile: false,
		root: project.root,
		cacheDir: path.join(BUILDER_ROOT, '.cache', project.name, 'dev'),
		publicDir: false,
		appType: 'custom',
		logLevel: 'info',
		css: cssConfig,
		dev: {
			sourcemap: {
				css: true
			}
		},
		server: {
			port,
			host: host === true ? '0.0.0.0' : 'localhost',
			strictPort: false
		},
		plugins: [plugin]
	});

	await server.listen();

	console.log('PROJECT ROOT:', project.root);
	console.log(
		'PAGES:',
		getPages(project.root).map(page => page.fileName).join(', ')
	);

	server.printUrls();

	return server;
}
