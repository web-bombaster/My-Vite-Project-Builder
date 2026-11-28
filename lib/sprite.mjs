import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { config } from './config.mjs';
import { walkFiles } from './utils.mjs';

const require = createRequire(import.meta.url);

/**
 * Порт svg из gulpfile.cjs (gulp-svg-sprite).
 * Иконки из src/assets/icons/**\/*.svg собираются в
 * dist/assets/icons/symbol/sprite.svg (symbol mode).
 *
 * Возвращает Buffer со спрайтом или null, если иконок нет.
 */
export async function buildSprite(projectRoot) {
	const iconsDir = path.join(projectRoot, config.svg.src);

	if (!fs.existsSync(iconsDir)) return null;

	const files = walkFiles(iconsDir).filter(file => file.endsWith('.svg'));

	if (files.length === 0) return null;

	const SVGSpriter = require('svg-sprite');

	const svgConfig = {
		mode: {
			symbol: {
				sprite: 'sprite.svg',
				example: false
			}
		},
		shape: {
			transform: [
				{
					svgo: {
						plugins: [
							{ name: 'removeViewBox', active: false },
							{ name: 'removeDimensions', active: true }
						]
					}
				}
			]
		}
	};

	function createSpriter(conf) {
		return new SVGSpriter(conf);
	}

	async function compile(spriter) {
		// svg-sprite v2 поддерживает compileAsync; на всякий случай
		// оставляем fallback на callback-версию.
		if (typeof spriter.compileAsync === 'function') {
			const compiled = await spriter.compileAsync();
			// v2: { result, data }; cb-версия отдаёт result напрямую
			return compiled.result || compiled;
		}

		return new Promise((resolve, reject) => {
			spriter.compile((error, result) => {
				error ? reject(error) : resolve(result);
			});
		});
	}

	async function tryCompile(conf) {
		const spriter = createSpriter(conf);

		for (const file of files) {
			// имя должно быть «хвостом» абсолютного пути (требование svg-sprite)
			spriter.add(
				file,
				path.basename(file),
				fs.readFileSync(file, 'utf8')
			);
		}

		return compile(spriter);
	}

	let result;

	try {
		result = await tryCompile(svgConfig);
	} catch (error) {
		// В новых версиях svgo конфиг плагинов может отличаться —
		// тогда собираем спрайт с настройками по умолчанию.
		console.warn(
			'[sprite] не удалось применить svgo-конфиг, собираю по умолчанию:',
			error.message
		);
		result = await tryCompile({
			mode: svgConfig.mode
		});
	}

	return result.symbol.sprite.contents;
}
