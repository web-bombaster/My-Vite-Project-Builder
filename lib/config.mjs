import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import browserslist from 'browserslist';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Папка самой сборки (…/rbru/vite). */
export const BUILDER_ROOT = path.resolve(__dirname, '..');

/**
 * Папка, внутри которой лежат проекты (как `root` в gulpfile.cjs).
 * Сборка лежит рядом с проектами, поэтому корень — родитель папки vite.
 */
export const WORKSPACE_ROOT = path.resolve(BUILDER_ROOT, '..');

export function getProject(name, workspaceRoot = WORKSPACE_ROOT) {
	if (!name) {
		throw new Error('Укажи проект: node build.mjs --project=project-name');
	}

	const root = path.resolve(workspaceRoot, name);

	if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
		throw new Error(`Проект не найден: ${root}`);
	}

	return {
		name,
		root,
		dist: path.join(root, 'dist'),
		src: path.join(root, 'src'),
	};
}

/**
 * Единственный источник browserslist — поле `browserslist` в package.json
 * сборщика. Его же используют autoprefixer, postcss-preset-env и Lightning CSS.
 */
const builderPackage = JSON.parse(
	fs.readFileSync(path.join(BUILDER_ROOT, 'package.json'), 'utf8')
);

export const browserQueries = Array.isArray(builderPackage.browserslist)
	? builderPackage.browserslist
	: ['last 2 versions', '> 0.5%', 'not dead', 'not IE 11'];

export const browserList = browserslist(browserQueries);

/**
 * Vite `build.cssTarget` принимает только esbuild-имена браузеров.
 * Преобразуем разрешённый browserslist в минимальные версии для каждого
 * поддерживаемого Vite браузера, чтобы Lightning CSS работал по тому же
 * списку, что и autoprefixer.
 */
const ESBUILD_BROWSERS = {
	chrome: 'chrome',
	edge: 'edge',
	firefox: 'firefox',
	safari: 'safari',
	ios_saf: 'ios',
	opera: 'opera'
};

export function browsersToCssTarget(browsers = browserList) {
	const picked = new Map();

	for (const entry of browsers) {
		const [name, version] = String(entry).split(' ');
		const target = ESBUILD_BROWSERS[name];

		if (!target || !version) continue;

		// browserslist может отдавать диапазон: 18.5-18.7
		const [majorRaw, minorRaw = '0'] = version
			.split('-')[0]
			.split('.');
		const major = Number(majorRaw);
		const minor = Number(minorRaw);

		if (!Number.isFinite(major) || !Number.isFinite(minor)) continue;

		const current = picked.get(target);

		if (
			!current ||
			major < current.major ||
			(major === current.major && minor < current.minor)
		) {
			picked.set(target, { major, minor });
		}
	}

	return [...picked].map(
		([name, { major, minor }]) =>
			`${name}${major}${minor ? `.${minor}` : ''}`
	);
}

export const cssTarget = browsersToCssTarget(browserList);

/**
 * Опции Sass для dev (Vite preprocessCSS) и prod (sass.compile).
 * Держим их в одном месте, чтобы режимы не расходились.
 */
export const scssOptions = {
	api: 'modern-compiler',
	loadPaths: [],
	quietDeps: true
};

/**
 * Конфиг путей. Повторяет config из gulpfile.cjs, но пути считаются
 * от корня проекта. Имена output-файлов тоже сохранены.
 */
export const config = {
	html: {
		src: 'src/pug/pages/index.pug',
		pagesDir: 'src/pug/pages',
		watch: 'src/pug/**/*.pug',
		dest: 'dist',
		// home -> index.html, остальные -> <pageType>.html
		pageNames: {
			home: 'index.html'
		},
		// Минификация итогового HTML (prod)
		minify: true
	},
	styles: {
		// В gulp компилируется main.scss (партиалы с "_" sass пропускает).
		src: 'src/sass/main.scss',
		watch: 'src/sass/**/*.+(scss|sass)',
		dest: 'css/main.min.css',
		mapName: 'main.min.css.map'
	},
	js: {
		common: 'src/js/common.js',
		libs: 'src/libs/libs-includ.js',
		watch: 'src/js/**/*.js',
		destCommon: 'js/common.min.js',
		destLibs: 'js/scripts.min.js'
	},
	images: {
		src: 'src/assets/images',
		webp: true,
		out: 'assets/images',
		// gulp: **/*.{jpg,jpeg,png,webp,svg}
		extensions: ['.jpg', '.jpeg', '.png', '.webp', '.svg'],
		quality: 80,
		// Сколько картинок обрабатывать параллельно
		concurrency: 4,
		// Автоматически добавлять width/height к <img> (если их нет)
		autoDimensions: true,
		// Автоматически добавлять loading="lazy" к <img> (если его нет)
		autoLazy: true
	},
	svg: {
		src: 'src/assets/icons',
		out: 'assets/icons',
		sprite: 'symbol/sprite.svg'
	},
	fonts: {
		src: 'src/assets/fonts',
		out: 'assets/fonts',
		// Начертания, для которых в prod добавляется <link rel="preload">
		preloadWeights: [400]
	},
	libs: {
		src: 'src/libs',
		out: 'libs',
		// Служебный файл сборщика не должен попадать в dist
		exclude: ['libs-includ.js']
	},
	rev: {
		dir: 'rev',
		manifest: 'rev-manifest.json'
	},
	build: {
		// Создавать .gz/.br рядом с текстовыми ассетами
		precompress: true
	}
};
