import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { config } from './config.mjs';
import { ensureDir, walkFiles } from './utils.mjs';

const RASTER_RE = /\.(jpe?g|png)$/i;

/**
 * gulp-rev: md5(content).slice(0, 10) в hex.
 */
export function revHash(buffer) {
	return crypto.createHash('md5').update(buffer).digest('hex').slice(0, 10);
}

function hashedName(fileName, hash) {
	const ext = path.extname(fileName);
	return `${fileName.slice(0, -ext.length)}-${hash}${ext}`;
}

/**
 * Порт images() из gulpfile.cjs для продакшена:
 *  - jpg/jpeg/png -> webp (sharp, quality 80);
 *  - к имени каждого файла добавляется md5-хеш (как gulp-rev);
 *  - собирается rev-manifest.json, чтобы потом подменить пути в html/css.
 *
 * @returns {Promise<Record<string,string>>} manifest
 */
export async function buildImages(projectRoot, { isProd }) {
	const srcDir = path.join(projectRoot, config.images.src);
	const outDir = path.join(projectRoot, 'dist', config.images.out);

	if (!fs.existsSync(srcDir)) return {};

	ensureDir(outDir);

	const manifest = {};
	const files = walkFiles(srcDir).filter(file =>
		config.images.extensions.includes(path.extname(file).toLowerCase())
	);

	for (const file of files) {
		const rel = path.relative(srcDir, file).split(path.sep).join('/');
		let buffer = fs.readFileSync(file);
		let outputRel = rel;

		if (isProd && RASTER_RE.test(rel)) {
			buffer = await sharp(buffer).webp({ quality: 80 }).toBuffer();
			outputRel = rel.replace(RASTER_RE, '.webp');
		}

		// dev-копия без хешей (как gulp в dev-режиме)
		if (!isProd) {
			const target = path.join(outDir, rel);
			ensureDir(path.dirname(target));
			fs.writeFileSync(target, buffer);
			continue;
		}

		const hash = revHash(buffer);
		const outputName = hashedName(outputRel, hash);

		const target = path.join(outDir, outputName);
		ensureDir(path.dirname(target));
		fs.writeFileSync(target, buffer);

		// ключи и значения такие же, как у gulp-rev:
		// assets/images/foo.webp -> assets/images/foo-<hash>.webp
		manifest[`${config.images.out}/${outputRel}`] = `${config.images.out}/${outputName}`;
	}

	return manifest;
}

/**
 * Порт шага «в проде меняем png/jpg/jpeg на webp» из html().
 */
export function webpifyHtml(html) {
	return html.replace(
		/(\/?assets\/images\/[^"'()\s]+)\.(?:png|jpe?g)(?=["'\s)])/gi,
		'$1.webp'
	);
}

/**
 * Порт шага «в проде меняем JPG/PNG на WebP» из styles().
 */
export function webpifyCss(css) {
	return css.replace(
		/(url\(\s*['"]?)([^'")\s]+)\.(?:png|jpe?g)(['"]?\s*\))/gi,
		'$1$2.webp$3'
	);
}

/**
 * Порт revRewrite: подставляет хешированные имена из манифеста.
 * Ищем ключи как подстроки — так сохраняются префиксы вида "../" и "/".
 */
export function applyManifest(content, manifest = {}) {
	const keys = Object.keys(manifest).sort((a, b) => b.length - a.length);

	let result = content;

	for (const key of keys) {
		if (!result.includes(key)) continue;
		result = result.split(key).join(manifest[key]);
	}

	return result;
}

export function writeManifest(projectRoot, manifest) {
	const dir = path.join(projectRoot, 'dist', config.rev.dir);
	ensureDir(dir);

	// gulp-rev пишет манифест с отсортированными ключами
	const sorted = {};
	for (const key of Object.keys(manifest).sort()) {
		sorted[key] = manifest[key];
	}

	fs.writeFileSync(
		path.join(dir, 'rev-manifest.json'),
		JSON.stringify(sorted, null, 2)
	);
}
