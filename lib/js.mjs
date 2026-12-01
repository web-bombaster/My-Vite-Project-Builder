import fs from 'node:fs';
import path from 'node:path';
import {
	GenMapping,
	addSegment,
	setSourceContent,
	toEncodedMap
} from '@jridgewell/gen-mapping';

/**
 * gulp-x-includer повторяет только `// include '...'`.
 * Строки `//- include '...'` он не трогает (проверено на dist/scripts.min.js),
 * поэтому здесь используется ровно такая же регулярка.
 */
const INCLUDE_RE = /\/\/\s*include\s*['"]([^'"]*)['"]\s*/g;

function readFile(filePath) {
	return fs.readFileSync(filePath, 'utf8');
}

function mapSourcePath(projectRoot, abs) {
	const rel = path.relative(projectRoot, abs).split(path.sep).join('/');

	if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
		return `/${rel}`;
	}

	return abs.split(path.sep).join('/');
}

function lineStarts(source) {
	const starts = [0];

	for (let index = 0; index < source.length; index += 1) {
		if (source[index] === '\n') starts.push(index + 1);
	}

	return starts;
}

function positionAt(starts, offset) {
	let low = 0;
	let high = starts.length - 1;

	while (low <= high) {
		const mid = (low + high) >> 1;

		if (starts[mid] <= offset) low = mid + 1;
		else high = mid - 1;
	}

	const line = Math.max(0, high);

	return { line, column: offset - starts[line] };
}

function createMapState(file) {
	return {
		map: new GenMapping({ file }),
		line: 0,
		column: 0
	};
}

/**
 * Добавляет текст в вывод и отмечает в source map начало каждой строки.
 * Колонки точные только в начале строки — для стектрейсов этого достаточно.
 */
function appendText(state, text, source, sourceLine, sourceColumn) {
	if (!text) return;

	const lines = text.split('\n');

	for (let index = 0; index < lines.length; index += 1) {
		if (index > 0) {
			state.line += 1;
			state.column = 0;
		}

		const line = lines[index];

		if (line.length > 0) {
			addSegment(
				state.map,
				state.line,
				state.column,
				source,
				sourceLine + index,
				index === 0 ? sourceColumn : 0
			);
		}

		state.column += line.length;
	}
}

/**
 * Текстовая склейка include-файлов — как gulp-x-includer.
 *
 * @param {string} filePath
 * @param {object} options
 * @param {string} options.projectRoot
 * @param {Map<string,string>} [options.overrides] содержимое
 *        виртуальных/уже собранных файлов (например dist/js/common.min.js)
 * @param {string[]} [options.stack] защита от циклов
 * @param {object|null} [options.mapState] состояние source map
 */
export function buildJs(filePath, options = {}) {
	const {
		projectRoot,
		overrides = new Map(),
		stack = [],
		mapState = null
	} = options;

	let abs = path.resolve(filePath);
	let override = overrides.get(abs);

	// Объект-оверрайд указывает на исходный файл. Нужен, чтобы в dev
	// source map склеенного scripts.min.js ссылался на отдельные
	// src/js/myscripts/*.js, а не на общий dist/js/common.min.js.
	if (override && typeof override === 'object' && override.filePath) {
		abs = path.resolve(override.filePath);
		override = overrides.get(abs);
	}

	if (stack.includes(abs)) {
		throw new Error(
			`Циклический include JS: ${[...stack, abs].join(' -> ')}`
		);
	}

	const source =
		typeof override === 'string' ? override : readFile(abs);

	const sourceName = mapState
		? mapSourcePath(projectRoot, abs)
		: null;
	const starts = mapState ? lineStarts(source) : null;

	if (mapState) {
		setSourceContent(mapState.map, sourceName, source);
	}

	let result = '';
	let cursor = 0;

	for (const match of source.matchAll(INCLUDE_RE)) {
		const literal = source.slice(cursor, match.index);

		if (mapState) {
			const position = positionAt(starts, cursor);
			appendText(
				mapState,
				literal,
				sourceName,
				position.line,
				position.column
			);
		}

		result += literal;

		const rel = match[1];
		const target = path.resolve(path.dirname(abs), rel);

		if (!overrides.has(target) && !fs.existsSync(target)) {
			throw new Error(
				`Include не найден: "${rel}" (${target}) в ${abs}`
			);
		}

		result += buildJs(target, {
			projectRoot,
			overrides,
			stack: [...stack, abs],
			mapState
		});

		cursor = match.index + match[0].length;
	}

	const tail = source.slice(cursor);

	if (mapState) {
		const position = positionAt(starts, cursor);
		appendText(
			mapState,
			tail,
			sourceName,
			position.line,
			position.column
		);
	}

	result += tail;
	return result;
}

export async function minifyJs(code) {
	const { minify } = await import('terser');
	const result = await minify(code);
	return result.code ?? code;
}

/**
 * Собирает src/js/common.js и src/libs/libs-includ.js.
 *
 * libs-includ.js может инклюдить dist/js/common.min.js — в gulp это
 * работает за счёт порядка сборки. Мы подставляем уже собранный common,
 * чтобы результат не зависел от наличия старого dist.
 *
 * В dev (`sourceMap: true`) возвращаются карты и комментарии
 * sourceMappingURL; в prod карты не нужны.
 */
export async function buildScripts(
	projectRoot,
	isProd,
	{ sourceMap = false } = {}
) {
	const commonPath = path.resolve(projectRoot, 'src/js/common.js');
	const libsPath = path.resolve(projectRoot, 'src/libs/libs-includ.js');

	const commonMapState = sourceMap
		? createMapState('common.min.js')
		: null;
	const commonRaw = buildJs(commonPath, {
		projectRoot,
		mapState: commonMapState
	});
	const common = isProd ? await minifyJs(commonRaw) : commonRaw;

	const overrides = new Map([
		[
			path.resolve(projectRoot, 'dist/js/common.min.js'),
			sourceMap ? { filePath: commonPath } : common
		]
	]);

	const scriptsMapState = sourceMap
		? createMapState('scripts.min.js')
		: null;
	const scriptsRaw = buildJs(libsPath, {
		projectRoot,
		overrides,
		mapState: scriptsMapState
	});
	const scripts = isProd ? await minifyJs(scriptsRaw) : scriptsRaw;

	const withMapComment = (code, fileName) =>
		sourceMap
			? `${code}\n//# sourceMappingURL=${fileName}.map\n`
			: code;

	return {
		common: withMapComment(common, 'common.min.js'),
		scripts: withMapComment(scripts, 'scripts.min.js'),
		commonMap: commonMapState
			? JSON.stringify(toEncodedMap(commonMapState.map))
			: null,
		scriptsMap: scriptsMapState
			? JSON.stringify(toEncodedMap(scriptsMapState.map))
			: null
	};
}
