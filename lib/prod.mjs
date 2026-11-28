import fs from 'node:fs';
import path from 'node:path';
import { build as viteBuild } from 'vite';
import { BUILDER_ROOT, config } from './config.mjs';
import { compileAllPages } from './pages.mjs';
import { prepareProdCss, finalizeProdCss } from './css.mjs';
import { cssConfig, cssTarget } from './vite-css.mjs';
import { buildScripts } from './js.mjs';
import { buildImages, writeManifest, webpifyHtml, applyManifest } from './images.mjs';
import { buildSprite } from './sprite.mjs';
import { generateFonts } from './fonts.mjs';
import { copyDirTree, ensureDir } from './utils.mjs';

const VIRTUAL_CSS = '\0virtual:vite-builder-styles.css';

function writeOut(file, contents) {
	ensureDir(path.dirname(file));
	fs.writeFileSync(file, contents);
}

/**
 * Полный prod-пайплайн — порт build из gulpfile.cjs:
 *   clean -> generateFonts -> svg/fonts/libs -> images ->
 *   styles -> commonJs/libsJs -> html.
 *
 * CSS сюда приходит уже обработанным Vite (PostCSS + Lightning CSS).
 */
async function runPipeline(project, builtCss) {
	const { root, dist } = project;

	fs.rmSync(dist, { recursive: true, force: true });
	ensureDir(dist);

	// 1. svg-спрайт
	const sprite = await buildSprite(root);

	// 2. шрифты (только woff2, как в gulp)
	copyDirTree(
		path.join(root, config.fonts.src),
		path.join(dist, config.fonts.out),
		file => file.endsWith('.woff2')
	);

	// 3. библиотеки
	copyDirTree(
		path.join(root, config.libs.src),
		path.join(dist, config.libs.out)
	);

	// 4. изображения: webp + hash + manifest
	const manifest = await buildImages(root, { isProd: true });
	writeManifest(root, manifest);

	// 5. css: Vite уже применил PostCSS и минификацию.
	//    Осталось вернуть url() и подставить webp/хеши.
	writeOut(
		path.join(dist, config.styles.dest),
		finalizeProdCss(builtCss, manifest)
	);

	// 6. js: include-склейка + terser
	const { common, scripts } = await buildScripts(root, true);
	writeOut(path.join(dist, config.js.destCommon), common);
	writeOut(path.join(dist, config.js.destLibs), scripts);

	// 7. спрайт
	if (sprite) {
		writeOut(
			path.join(dist, config.svg.out, config.svg.sprite),
			sprite
		);
	}

	// 8. html: все страницы из index.pug + подмена webp/хешей
	const pages = compileAllPages(root, true);

	console.log('PAGES:', pages.map(page => page.fileName).join(', '));

	for (const page of pages) {
		let html = webpifyHtml(page.html);
		html = applyManifest(html, manifest);
		writeOut(path.join(dist, page.fileName), html);
	}

	console.log('DONE:', new Date());
}

/**
 * Vite build:
 *  - entry импортирует виртуальный CSS, поэтому Vite сам прогоняет
 *    PostCSS (autoprefixer + группировка медиазапросов) и Lightning CSS;
 *  - готовый CSS забираем в generateBundle;
 *  - остальное (pug, webp, спрайт, склейка JS) — в closeBundle.
 */
export async function runProdBuild(project) {
	console.log('START TIME:', new Date());
	console.log('PROJECT ROOT:', project.root);

	// _fonts.scss должен существовать до компиляции Sass
	generateFonts(project.root);

	const cacheDir = path.join(BUILDER_ROOT, '.cache', project.name, 'build');
	ensureDir(cacheDir);

	const entry = path.join(cacheDir, 'entry.mjs');
	fs.writeFileSync(
		entry,
		`import 'virtual:vite-builder-styles.css';\nexport default 0;\n`
	);

	const preparedCss = prepareProdCss(project.root);
	let builtCss = null;

	await viteBuild({
		configFile: false,
		root: project.root,
		cacheDir,
		publicDir: false,
		appType: 'custom',
		logLevel: 'warn',
		css: cssConfig,
		build: {
			outDir: project.dist,
			emptyOutDir: false,
			write: false,
			minify: false,
			cssMinify: 'lightningcss',
			cssTarget,
			rolldownOptions: {
				input: entry,
				onwarn(warning, warn) {
					// пустой служебный entry — это нормально
					if (warning.code === 'EMPTY_BUNDLE') return;
					warn(warning);
				}
			}
		},
		plugins: [
			{
				name: 'vite-layout-styles',
				enforce: 'pre',
				resolveId(id) {
					if (id === 'virtual:vite-builder-styles.css') {
						return VIRTUAL_CSS;
					}
				},
				load(id) {
					if (id === VIRTUAL_CSS) return preparedCss;
				}
			},
			{
				name: 'vite-layout-prod',
				apply: 'build',
				generateBundle(_options, bundle) {
					for (const [fileName, item] of Object.entries(bundle)) {
						if (item.type !== 'asset' || !fileName.endsWith('.css')) {
							continue;
						}

						builtCss =
							typeof item.source === 'string'
								? item.source
								: Buffer.from(item.source).toString('utf8');
					}
				},
				async closeBundle() {
					if (builtCss === null) {
						throw new Error('Vite build не вернул CSS-ассет');
					}

					await runPipeline(project, builtCss);
				}
			}
		]
	});
}

export async function clean(project) {
	fs.rmSync(project.dist, { recursive: true, force: true });
	console.log('CLEAN:', project.dist);
}
