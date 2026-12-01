import fs from 'node:fs';
import path from 'node:path';
import { build as viteBuild } from 'vite';
import { BUILDER_ROOT, config } from './config.mjs';
import { compileAllPages } from './pages.mjs';
import { prepareProdCss, finalizeProdCss } from './css.mjs';
import { cssConfig, cssTarget } from './vite-css.mjs';
import { buildScripts } from './js.mjs';
import {
	buildImages,
	writeManifest,
	webpifyHtml,
	applyManifest
} from './images.mjs';
import { buildSprite } from './sprite.mjs';
import { generateFonts } from './fonts.mjs';
import {
	optimizeHtmlImages,
	buildFontPreloadLinks,
	injectIntoHead,
	minifyHtmlString
} from './html.mjs';
import {
	copyDirTree,
	ensureDir,
	walkFiles,
	contentHash,
	hashFileName,
	precompressDist
} from './utils.mjs';

const VIRTUAL_CSS = '\0virtual:vite-builder-styles.css';

function writeOut(file, contents) {
	ensureDir(path.dirname(file));
	fs.writeFileSync(file, contents);
}

/**
 * Пишет ассет с content-hash в имени и добавляет запись в манифест.
 * Например: css/main.min.css -> css/main.<hash>.min.css.
 */
function writeHashedAsset(dist, logicalRel, contents, manifest) {
	const hashedRel = hashFileName(logicalRel, contentHash(contents));

	writeOut(path.join(dist, hashedRel), contents);
	manifest[logicalRel] = hashedRel;

	return hashedRel;
}

function copyFonts(project, manifest) {
	const fontsDir = path.join(project.root, config.fonts.src);

	if (!fs.existsSync(fontsDir)) return 0;

	const files = walkFiles(fontsDir).filter(file =>
		file.endsWith('.woff2')
	);

	for (const file of files) {
		const rel = path
			.relative(fontsDir, file)
			.split(path.sep)
			.join('/');
		const buffer = fs.readFileSync(file);

		writeHashedAsset(
			project.dist,
			`${config.fonts.out}/${rel}`,
			buffer,
			manifest
		);
	}

	return files.length;
}

function copyLibs(project) {
	const libsDir = path.join(project.root, config.libs.src);

	if (!fs.existsSync(libsDir)) return;

	copyDirTree(
		libsDir,
		path.join(project.dist, config.libs.out),
		(_file, rel) => {
			const base = path.basename(rel);
			return !config.libs.exclude.includes(base);
		}
	);
}

/**
 * Полный prod-пайплайн — порт build из gulpfile.cjs, плюс хеширование,
 * preload-шрифты, автоматические width/height/loading и precompress.
 *
 * CSS сюда приходит уже обработанным Vite (PostCSS + Lightning CSS).
 */
async function runPipeline(project, builtCss, options = {}) {
	const { root, dist } = project;
	const manifest = {};

	fs.rmSync(dist, { recursive: true, force: true });
	ensureDir(dist);

	// 1. svg-спрайт -> assets/icons/symbol/sprite.<hash>.svg
	const sprite = await buildSprite(root);

	if (sprite) {
		writeHashedAsset(
			dist,
			`${config.svg.out}/${config.svg.sprite}`,
			sprite.contents,
			manifest
		);
	}

	// 2. шрифты: только woff2, с content-hash
	const fontCount = copyFonts(project, manifest);

	// 3. библиотеки, кроме служебного libs-includ.js
	copyLibs(project);

	// 4. изображения: webp + hash + manifest + размеры
	const images = await buildImages(project);
	Object.assign(manifest, images.manifest);

	// 5. css: Vite уже применил PostCSS и минификацию.
	//    Возвращаем url(), подставляем webp/хеши шрифтов и картинок,
	//    затем хешируем сам CSS.
	const finalCss = finalizeProdCss(builtCss, manifest);
	writeHashedAsset(dist, config.styles.dest, finalCss, manifest);

	// 6. js: include-склейка + terser + хеш
	const { common, scripts } = await buildScripts(root, true);

	for (const [logicalRel, code] of [
		[config.js.destCommon, common],
		[config.js.destLibs, scripts]
	]) {
		writeHashedAsset(
			dist,
			logicalRel,
			applyManifest(code, manifest),
			manifest
		);
	}

	// 7. html: все страницы из index.pug + webp/хеши + размеры изображений
	const pages = compileAllPages(root, true);
	const preloadLinks = buildFontPreloadLinks(root, manifest);

	console.log('PAGES:', pages.map(page => page.fileName).join(', '));

	for (const page of pages) {
		let html = webpifyHtml(page.html);

		html = optimizeHtmlImages(html, images.dimensions);
		html = injectIntoHead(html, preloadLinks);
		html = applyManifest(html, manifest);

		if (options.minifyHtml ?? config.html.minify) {
			html = await minifyHtmlString(html);
		}

		writeOut(path.join(dist, page.fileName), html);
	}

	// 8. манифест всех ассетов
	writeManifest(root, manifest);

	// 9. gzip/brotli рядом с текстовыми ассетами
	if (options.precompress ?? config.build.precompress) {
		const compressed = precompressDist(dist);
		console.log('PRECOMPRESS:', compressed, 'files');
	}

	console.log('ASSETS:', Object.keys(manifest).length);
	console.log('FONTS:', fontCount);
	console.log('DONE:', new Date());
}

/**
 * Vite build:
 *  - entry импортирует виртуальный CSS, поэтому Vite сам прогоняет
 *    PostCSS (preset-env + autoprefixer + группировка медиазапросов)
 *    и Lightning CSS;
 *  - готовый CSS забираем в generateBundle;
 *  - остальное (pug, webp, спрайт, склейка JS) — в closeBundle.
 */
export async function runProdBuild(project, options = {}) {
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

					await runPipeline(project, builtCss, options);
				}
			}
		]
	});
}

export async function clean(project) {
	fs.rmSync(project.dist, { recursive: true, force: true });
	console.log('CLEAN:', project.dist);
}
