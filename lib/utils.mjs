import fs from 'node:fs';
import path from 'node:path';

export function ensureDir(dir) {
	fs.mkdirSync(dir, { recursive: true });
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
