import postcssPresetEnv from 'postcss-preset-env';
import sortMediaQueries from 'postcss-sort-media-queries';
import { browserList, cssTarget, scssOptions } from './config.mjs';

export { cssTarget };

/**
 * Vite CSS: единый PostCSS-пайплайн для dev и prod.
 *
 * postcss-preset-env добавляет современный синтаксис (nesting и т.п.)
 * и внутри себя запускает autoprefixer с общим browserslist.
 * sortMediaQueries объединяет одинаковые медиазапросы, сохраняя порядок.
 */
export const cssConfig = {
	transformer: 'postcss',
	preprocessorOptions: {
		scss: scssOptions
	},
	postcss: {
		plugins: [
			postcssPresetEnv({
				stage: 3,
				browsers: browserList,
				autoprefixer: {
					cascade: false,
					flexbox: 'no-2009',
					overrideBrowserslist: browserList
				}
			}),
			sortMediaQueries({
				sort: () => 0
			})
		]
	}
};
