import fs from 'node:fs';
import path from 'node:path';
import pug from 'pug';
import { config } from './config.mjs';

/**
 * Порт getPageTypes из gulpfile.cjs:
 * находим ветки `if pageType === '...'` и значение по умолчанию
 * `- var pageType = '...'`. Закомментированные (//-) строки игнорируем.
 */
export function getPageTypes(source) {
	const code = source
		.split('\n')
		.filter(line => !/^\s*\/\/-/.test(line))
		.join('\n');

	const types = new Set();
	const branchRe = /pageType\s*===\s*['"]([^'"]+)['"]/g;

	let match;

	while ((match = branchRe.exec(code)) !== null) {
		types.add(match[1]);
	}

	const defaultMatch = code.match(
		/-?\s*var\s+pageType\s*=\s*['"]([^'"]+)['"]/
	);

	if (defaultMatch) {
		types.add(defaultMatch[1]);
	}

	return [...types];
}

/** Порт createPageFile: подставляем нужный pageType в исходник. */
export function createPageSource(source, pageType) {
	const hasPageTypeVar = /-?\s*var\s+pageType\s*=\s*['"][^'"]*['"]/.test(source);

	return hasPageTypeVar
		? source.replace(
			/(-?\s*var\s+pageType\s*=\s*)['"][^'"]*['"]/,
			`$1'${pageType}'`
		)
		: `- var pageType = '${pageType}';\n${source}`;
}

export function getPages(projectRoot) {
	const indexPath = path.join(projectRoot, config.html.src);
	const source = fs.readFileSync(indexPath, 'utf8');
	const pageTypes = getPageTypes(source);
	const pages = [];

	// Если pageType в шаблоне нет — собираем index.pug как одну страницу.
	if (pageTypes.length === 0) {
		return [{ type: null, fileName: 'index.html', source }];
	}

	for (const type of pageTypes) {
		const outputName =
			config.html.pageNames[type] || `${type}.html`;

		pages.push({
			type,
			fileName: outputName,
			source
		});
	}

	return pages;
}

/**
 * Компилирует одну страницу из строки. filename указывает на
 * src/pug/pages/index.pug, поэтому относительные include
 * (../blocks/..., ../data/...) разрешаются правильно.
 */
export function compilePage({ source, type, fileName }, projectRoot, isProd) {
	const indexPath = path.join(projectRoot, config.html.src);
	const pageSource =
		type === null ? source : createPageSource(source, type);

	return {
		fileName,
		type,
		html: pug.compile(pageSource, {
			filename: indexPath,
			pretty: !isProd,
			cache: false,
			// В dev даём информативные ошибки; в prod лишний код не нужен
			compileDebug: !isProd
		})()
	};
}

export function compileAllPages(projectRoot, isProd) {
	const pages = getPages(projectRoot);
	return pages.map(page => compilePage(page, projectRoot, isProd));
}
