import autoprefixer from 'autoprefixer';
import sortMediaQueries from 'postcss-sort-media-queries';
import { browserList } from './config.mjs';

/**
 * CSS-таргеты для минификатора Vite (Lightning CSS).
 * Safari 15 добавлен намеренно: иначе Lightning CSS переводит max-width
 * в современный range-синтаксис (width<=...) и убирает часть префиксов.
 */
export const cssTarget = ['chrome100', 'firefox100', 'safari15', 'edge100'];

/**
 * Vite CSS: PostCSS-обработка (autoprefixer + группировка медиазапросов).
 *
 * У Vite нет встроенной группировки медиазапросов, поэтому она делается
 * PostCSS-плагином внутри css.postcss — то есть в том же пайплайне Vite.
 * sort: () => 0 сохраняет исходный порядок, только объединяя одинаковые
 * медиазапросы.
 */
export const cssConfig = {
	transformer: 'postcss',
	preprocessorOptions: {
		scss: {
			api: 'modern-compiler'
		}
	},
	postcss: {
		plugins: [
			autoprefixer({
				cascade: false,
				flexbox: 'no-2009',
				overrideBrowserslist: browserList
			}),
			sortMediaQueries({
				sort: () => 0
			})
		]
	}
};
