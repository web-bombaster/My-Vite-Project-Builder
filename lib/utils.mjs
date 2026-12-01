import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export function ensureDir(dir) {
	fs.mkdirSync(dir, { recursive: true });
}

/** Короткий content-hash для имён ассетов. */
export function contentHash(input) {
	return crypto.createHash('md5').update(input).digest('hex').slice(0, 10);
}

/**
 * Вставляет хеш в имя файла: css/main.min.css -> css/main.<hash>.min.css,
 * js/scripts.min.js -> js/scripts.<hash>.min.js.
 * Для остальных: OpenSans-Regular.woff2 -> OpenSans-Regular.<hash>.woff2.
 */
export function hashFileName(fileName, hash) {
	const dir = path.posix.dirname(fileName);
	const base = path.posix.basename(fileName);
	const ext = path.posix.extname(base);
	const stem = base.slice(0, -ext.length);
	const hashedStem = stem.endsWith('.min')
		? `${stem.slice(0, -'.min'.length)}.${hash}.min`
		: `${stem}.${hash}`;

	return (dir === '.' ? '' : `${dir}/`) + hashedStem + ext;
}

/**
 * Параллельная обработка массива с ограничением конкурентности.
 * Порядок результатов совпадает с порядком входных элементов.
 */
export async function mapLimit(items, limit, mapper) {
	const concurrency = Math.max(1, Math.min(limit || 1, items.length || 1));
	const results = new Array(items.length);
	let nextIndex = 0;

	async function worker() {
		while (true) {
			const index = nextIndex++;
			if (index >= items.length) return;
			results[index] = await mapper(items[index], index);
		}
	}

	await Promise.all(
		Array.from({ length: concurrency }, () => worker())
	);

	return results;
}

const COMPRESSIBLE_EXT = new Set([
	'.html',
	'.css',
	'.js',
	'.mjs',
	'.json',
	'.svg',
	'.txt',
	'.xml',
	'.map'
]);

/**
 * Создаёт .gz и .br рядом с текстовыми файлами dist.
 * Служебный шаг: сами файлы остаются на месте.
 */
export function precompressDist(distDir) {
	let total = 0;

	for (const file of walkFiles(distDir)) {
		const ext = path.extname(file).toLowerCase();

		if (!COMPRESSIBLE_EXT.has(ext)) continue;

		const buffer = fs.readFileSync(file);

		// Совсем маленькие файлы сжимать бессмысленно
		if (buffer.length < 1024) continue;

		fs.writeFileSync(
			`${file}.gz`,
			zlib.gzipSync(buffer, { level: 9 })
		);

		fs.writeFileSync(
			`${file}.br`,
			zlib.brotliCompressSync(buffer, {
				params: {
					[zlib.constants.BROTLI_PARAM_QUALITY]: 11
				}
			})
		);

		total += 1;
	}

	return total;
}

/** Рекурсивно вернуть все файлы в директории. */
export function walkFiles(dir) {
	if (!fs.existsSync(dir)) return [];

	const result = [];
	const entries = fs.readdirSync(dir, { withFileTypes: true });

	for (const entry of entries) {
		const full = path.join(dir, entry.name);

		if (entry.isDirectory()) {
			result.push(...walkFiles(full));
		} else if (entry.isFile()) {
			result.push(full);
		}
	}

	return result;
}

/** Не выходим за пределы baseDir при раздаче файлов. */
export function isWithin(baseDir, target) {
	const rel = path.relative(baseDir, target);
	return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function copyFile(src, dest) {
	ensureDir(path.dirname(dest));
	fs.copyFileSync(src, dest);
}

export function copyDirTree(srcDir, destDir, filter = () => true) {
	for (const file of walkFiles(srcDir)) {
		const rel = path.relative(srcDir, file);
		if (!filter(file, rel)) continue;
		copyFile(file, path.join(destDir, rel));
	}
}

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.map': 'application/json; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.mjs': 'application/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.ico': 'image/x-icon',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
	'.otf': 'font/otf',
	'.eot': 'application/vnd.ms-fontobject'
};

export function mimeFor(file) {
	return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

export function send(res, status, body, type = 'text/plain; charset=utf-8') {
	res.statusCode = status;
	res.setHeader('Content-Type', type);
	res.setHeader('Cache-Control', 'no-store');
	res.end(body);
}
