import fs from 'node:fs';
import path from 'node:path';

/**
 * gulp-x-includer повторяет только `// include '...'`.
 * Строки `//- include '...'` он не трогает (проверено на dist/scripts.min.js),
 * поэтому здесь используется ровно такая же регулярка.
 */
const INCLUDE_RE = /\/\/\s*include\s*['"]([^'"]*)['"]\s*/g;

function readFile(filePath) {
	return fs.readFileSync(filePath, 'utf8');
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
 */
export function buildJs(filePath, options = {}) {
	const {
		projectRoot,
		overrides = new Map(),
		stack = []
	} = options;

	const abs = path.resolve(filePath);

	if (stack.includes(abs)) {
		throw new Error(
			`Циклический include JS: ${[...stack, abs].join(' -> ')}`
		);
	}

	const source = overrides.has(abs)
		? overrides.get(abs)
		: readFile(abs);

	return source.replace(INCLUDE_RE, (match, rel) => {
		const target = path.resolve(path.dirname(abs), rel);

		if (overrides.has(target)) {
			return overrides.get(target);
		}

		if (!fs.existsSync(target)) {
			throw new Error(
				`Include не найден: "${rel}" (${target}) в ${abs}`
			);
		}

		return buildJs(target, {
			projectRoot,
			overrides,
			stack: [...stack, abs]
		});
	});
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
 */
export async function buildScripts(projectRoot, isProd) {
	const commonPath = path.resolve(projectRoot, 'src/js/common.js');
	const libsPath = path.resolve(projectRoot, 'src/libs/libs-includ.js');

	const commonRaw = buildJs(commonPath, { projectRoot });
	const common = isProd ? await minifyJs(commonRaw) : commonRaw;

	const overrides = new Map([
		[path.resolve(projectRoot, 'dist/js/common.min.js'), common]
	]);

	const scriptsRaw = buildJs(libsPath, { projectRoot, overrides });
	const scripts = isProd ? await minifyJs(scriptsRaw) : scriptsRaw;

	return { common, scripts };
}
