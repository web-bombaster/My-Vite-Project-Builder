import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { BUILDER_ROOT, config } from './config.mjs';
import { ensureDir, walkFiles, contentHash, mapLimit } from './utils.mjs';

const RASTER_RE = /\.(jpe?g|png)$/i;

/**
 * gulp-rev: md5(content).slice(0, 10) в hex.
 * Оставлено для совместимости с прежним именованием картинок.
 */
export function revHash(buffer) {
	return contentHash(buffer);
}

function hashedImageName(fileName, hash) {
	const ext = path.extname(fileName);
	return `${fileName.slice(0, -ext.length)}-${hash}${ext}`;
}

function cacheKey(buffer, quality) {
	return contentHash(
		Buffer.concat([
			buffer,
			Buffer.from(
				`|webp|q=${quality}|sharp=${sharp.versions.sharp || ''}`
			)
		])
	);
}

async function readDimensions(buffer) {
	try {
		const meta = await sharp(buffer).metadata();
		return meta.width && meta.height
			? { width: meta.width, height: meta.height }
			: null;
	} catch {
		return null;
	}
}

/**
 * Перекодирует raster в WebP с кешем в vite/.cache/<project>/images.
 * Кеш-ключ: содержимое исходника + параметры sharp + версия sharp.
 */
async function convertToWebp(buffer, cacheDir) {
	const quality = config.images.quality;
	const key = cacheKey(buffer, quality);
	const cachedFile = path.join(cacheDir, `${key}.webp`);
	const metaFile = path.join(cacheDir, `${key}.json`);

	if (fs.existsSync(cachedFile)) {
		let dimensions = null;

		try {
			const parsed = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
			if (parsed?.width && parsed?.height) dimensions = parsed;
		} catch {
			// sidecar отсутствует или повреждён — прочитаем размеры из файла
		}

		if (!dimensions) {
			dimensions = await readDimensions(cachedFile);

			if (dimensions) {
				fs.writeFileSync(metaFile, JSON.stringify(dimensions));
			}
		}

		if (dimensions) {
			return {
				buffer: fs.readFileSync(cachedFile),
				dimensions,
				cached: true
			};
		}

		// Кеш битый — пересоберём
		fs.rmSync(cachedFile, { force: true });
	}

	const { data, info } = await sharp(buffer)
		.webp({ quality })
		.toBuffer({ resolveWithObject: true });

	ensureDir(cacheDir);
	fs.writeFileSync(cachedFile, data);

	const dimensions = { width: info.width, height: info.height };
	fs.writeFileSync(metaFile, JSON.stringify(dimensions));

	return { buffer: data, dimensions, cached: false };
}

async function processImage(file, ctx) {
	const rel = path.relative(ctx.srcDir, file).split(path.sep).join('/');
	let buffer = fs.readFileSync(file);
	let outputRel = rel;
	let dimensions = null;

	if (RASTER_RE.test(rel) && config.images.webp) {
		let converted;

		try {
			converted = await convertToWebp(buffer, ctx.cacheDir);
		} catch (error) {
			throw new Error(`[images] ${rel}: ${error.message}`);
		}

		buffer = converted.buffer;
		outputRel = rel.replace(RASTER_RE, '.webp');
		dimensions = converted.dimensions;
	} else {
		dimensions = await readDimensions(buffer);
	}

	const hash = contentHash(buffer);
	const outputName = hashedImageName(outputRel, hash);
	const target = path.join(ctx.outDir, outputName);

	ensureDir(path.dirname(target));
	fs.writeFileSync(target, buffer);

	const logical = `${config.images.out}/${outputRel}`;
	const hashed = `${config.images.out}/${outputName}`;

	return { logical, hashed, dimensions };
}

/**
 * Production-обработка изображений:
 *  - jpg/jpeg/png -> webp (sharp, config.images.quality);
 *  - к имени добавляется md5-хеш (как gulp-rev);
 *  - размеры возвращаются для автоматических width/height в HTML;
 *  - собирается rev-manifest для подмены путей.
 *
 * @returns {Promise<{manifest: Record<string,string>, dimensions: Record<string,{width:number,height:number}>}>}
 */
export async function buildImages(project, { concurrency } = {}) {
	const srcDir = path.join(project.root, config.images.src);
	const outDir = path.join(project.dist, config.images.out);
	const cacheDir = path.join(BUILDER_ROOT, '.cache', project.name, 'images');

	if (!fs.existsSync(srcDir)) {
		return { manifest: {}, dimensions: {} };
	}

	ensureDir(outDir);
	ensureDir(cacheDir);

	const files = walkFiles(srcDir).filter(file =>
		config.images.extensions.includes(path.extname(file).toLowerCase())
	);

	const results = await mapLimit(
		files,
		concurrency ?? config.images.concurrency,
		file => processImage(file, { srcDir, outDir, cacheDir })
	);

	const manifest = {};
	const dimensions = {};

	for (const result of results) {
		manifest[result.logical] = result.hashed;
		if (result.dimensions) dimensions[result.logical] = result.dimensions;
	}

	return { manifest, dimensions };
}

/**
 * Порт шага «в проде меняем png/jpg/jpeg на webp» из html().
 */
export function webpifyHtml(html) {
	if (!config.images.webp) return html;
	return html.replace(
		/(\/?assets\/images\/[^"'()\s]+)\.(?:png|jpe?g)(?=["'\s)])/gi,
		'$1.webp'
	);
}

/**
 * Порт шага «в проде меняем JPG/PNG на WebP» из styles().
 */
export function webpifyCss(css) {
	if (!config.images.webp) return css;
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
