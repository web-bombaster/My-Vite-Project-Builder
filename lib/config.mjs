import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
		}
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
		out: 'assets/images',
		// gulp: **/*.{jpg,jpeg,png,webp,svg}
		extensions: ['.jpg', '.jpeg', '.png', '.webp', '.svg']
	},
	svg: {
		src: 'src/assets/icons',
		out: 'assets/icons',
		sprite: 'symbol/sprite.svg'
	},
	fonts: {
		src: 'src/assets/fonts',
		out: 'assets/fonts'
	},
	libs: {
		src: 'src/libs',
		out: 'libs'
	},
	rev: {
		dir: 'rev',
		manifest: 'rev-manifest.json'
	}
};

export const browserList = [
	'last 2 versions',
	'> 0.5%',
	'not dead',
	'not IE 11'
];
