import fs from 'node:fs';
import path from 'node:path';
import { optimize } from 'svgo';
import { config } from './config.mjs';
import { walkFiles } from './utils.mjs';

function escapeXml(value) {
	return String(value)
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function parseAttributes(source) {
	const attrs = {};
	const re = /([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
	let match;

	while ((match = re.exec(source)) !== null) {
		attrs[match[1]] = match[2] ?? match[3];
	}

	return attrs;
}

function parseRootSvg(svg, file) {
	const match = svg.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i);

	if (!match) {
		throw new Error(
			`[sprite] ${path.basename(file)}: не удалось найти корневой <svg>`
		);
	}

	return { attrs: parseAttributes(match[1]), inner: match[2] };
}

function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Изолирует id внутри иконки, чтобы <defs>/<clipPath> разных иконок
 * не конфликтовали в одном спрайте.
 */
function namespaceIds(inner, prefix) {
	const ids = new Set();

	for (const match of inner.matchAll(/\bid\s*=\s*"([^"]+)"/g)) {
		ids.add(match[1]);
	}

	let result = inner;

	for (const id of ids) {
		const escaped = escapeRegExp(id);

		result = result.replace(
			new RegExp(`\\bid\\s*=\\s*"${escaped}"`, 'g'),
			`id="${prefix}__${id}"`
		);
		result = result.replace(
			new RegExp(`url\\(#${escaped}\\)`, 'g'),
			`url(#${prefix}__${id})`
		);
		result = result.replace(
			new RegExp(`((?:xlink:)?href)\\s*=\\s*"#${escaped}"`, 'g'),
			`$1="#${prefix}__${id}"`
		);
	}

	return result;
}

function buildSymbol(file, source, usedIds) {
	const result = optimize(source, {
		path: file,
		multipass: true,
		plugins: ['preset-default', 'removeDimensions']
	});

	const { attrs, inner } = parseRootSvg(result.data, file);
	const id = path.basename(file, '.svg').trim();

	if (!id) {
		throw new Error(`[sprite] ${file}: пустое имя иконки`);
	}

	if (usedIds.has(id)) {
		throw new Error(
			`[sprite] Дублируется id иконки "${id}" (${file}). ` +
				'Переименуйте один из svg-файлов.'
		);
	}
	usedIds.add(id);

	let viewBox = attrs.viewBox;

	if (!viewBox && attrs.width && attrs.height) {
		const width = Number.parseFloat(attrs.width);
		const height = Number.parseFloat(attrs.height);

		if (Number.isFinite(width) && Number.isFinite(height)) {
			viewBox = `0 0 ${width} ${height}`;
		}
	}

	if (!viewBox) {
		throw new Error(
			`[sprite] ${path.basename(file)}: нет viewBox. ` +
				'Добавьте viewBox (или width/height) в SVG.'
		);
	}

	const symbolAttrs = Object.entries(attrs)
		.filter(
			([name]) =>
				name !== 'xmlns' &&
				!name.startsWith('xmlns:') &&
				name !== 'width' &&
				name !== 'height' &&
				name !== 'viewBox' &&
				name !== 'id' &&
				name !== 'version'
		)
		.map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
		.join('');

	const namespacedInner = namespaceIds(inner, id);

	return `<symbol id="${escapeXml(id)}" viewBox="${escapeXml(viewBox)}"${symbolAttrs}>${namespacedInner}</symbol>`;
}

/**
 * Собирает symbol-спрайт из src/assets/icons/**\/*.svg.
 * Используется актуальный svgo; ошибки разбора/оптимизации не глотаются.
 *
 * Возвращает { contents, count } или null, если иконок нет.
 */
export async function buildSprite(projectRoot) {
	const iconsDir = path.join(projectRoot, config.svg.src);

	if (!fs.existsSync(iconsDir)) return null;

	const files = walkFiles(iconsDir).filter(file => file.endsWith('.svg'));

	if (files.length === 0) return null;

	const usedIds = new Set();
	const symbols = [];

	for (const file of files) {
		const source = fs.readFileSync(file, 'utf8');

		try {
			symbols.push(buildSymbol(file, source, usedIds));
		} catch (error) {
			if (error.message.startsWith('[sprite]')) throw error;
			throw new Error(
				`[sprite] ${path.basename(file)}: ${error.message}`
			);
		}
	}

	return {
		contents:
			`<svg xmlns="http://www.w3.org/2000/svg" ` +
			`xmlns:xlink="http://www.w3.org/1999/xlink" ` +
			`style="display:none">${symbols.join('')}</svg>`,
		count: files.length
	};
}
