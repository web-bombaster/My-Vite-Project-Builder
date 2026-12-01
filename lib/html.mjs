import { minify } from 'html-minifier-terser';
import { config } from './config.mjs';
import { getFonts } from './fonts.mjs';

const IMG_RE = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;

function getAttribute(tag, name) {
	const re = new RegExp(
		'\\b' +
			name +
			'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s"\'=<>`]+))',
		'i'
	);
	const match = tag.match(re);
	return match ? match[1] ?? match[2] ?? match[3] : null;
}

function hasAttribute(tag, name) {
	return new RegExp(`(?:^|\\s)${name}\\s*=`, 'i').test(tag);
}

function appendAttributes(tag, attributes) {
	if (attributes.length === 0) return tag;

	const suffix = attributes
		.map(([name, value]) => ` ${name}="${value}"`)
		.join('');

	return /\/>$/.test(tag)
		? tag.replace(/\/>$/, `${suffix}/>`)
		: tag.replace(/>$/, `${suffix}>`);
}

/** Приводит URL из разметки к ключу манифеста: /assets/images/a.webp -> assets/images/a.webp */
function normalizeAssetPath(url) {
	if (!url) return null;

	const trimmed = url.trim();

	if (!trimmed || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(trimmed)) {
		return null;
	}

	return trimmed
		.split(/[?#]/)[0]
		.replace(/^\.?\//, '');
}

/**
 * Добавляет к <img>:
 *  - width/height из реальных размеров (борьба с CLS);
 *  - loading="lazy" (кроме fetchpriority="high" и data-no-lazy);
 *  - decoding="async".
 * Существующие атрибуты не перетираются.
 */
export function optimizeHtmlImages(html, dimensions = {}, options = {}) {
	const autoDimensions =
		options.autoDimensions ?? config.images.autoDimensions;
	const autoLazy = options.autoLazy ?? config.images.autoLazy;

	return html.replace(IMG_RE, tag => {
		const additions = [];
		const src = getAttribute(tag, 'src');
		const logical = normalizeAssetPath(src);
		const size = logical ? dimensions[logical] : null;

		if (autoDimensions && size) {
			if (!hasAttribute(tag, 'width')) {
				additions.push(['width', size.width]);
			}
			if (!hasAttribute(tag, 'height')) {
				additions.push(['height', size.height]);
			}
		}

		if (!hasAttribute(tag, 'decoding')) {
			additions.push(['decoding', 'async']);
		}

		const fetchPriority = getAttribute(tag, 'fetchpriority');

		if (
			autoLazy &&
			!hasAttribute(tag, 'loading') &&
			!hasAttribute(tag, 'data-no-lazy') &&
			String(fetchPriority).toLowerCase() !== 'high'
		) {
			additions.push(['loading', 'lazy']);
		}

		return appendAttributes(tag, additions);
	});
}

/** Ссылки preload для критичных начертаний шрифтов. */
export function buildFontPreloadLinks(
	projectRoot,
	manifest = {},
	weights = config.fonts.preloadWeights
) {
	const fonts = getFonts(projectRoot).filter(
		font => font.style === 'normal' && weights.includes(font.weight)
	);

	return fonts
		.map(font => {
			const logical = `${config.fonts.out}/${font.file}`;
			const href = manifest[logical] || logical;
			return `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>`;
		})
		.join('\n');
}

export function injectIntoHead(html, snippet) {
	if (!snippet) return html;

	if (html.includes('</head>')) {
		return html.replace('</head>', `\t${snippet}\n</head>`);
	}

	return `${snippet}\n${html}`;
}

const MINIFY_OPTIONS = {
	collapseWhitespace: true,
	conservativeCollapse: true,
	removeComments: true,
	useShortDoctype: true,
	keepClosingSlash: true,
	caseSensitive: true,
	removeAttributeQuotes: false,
	removeEmptyAttributes: false,
	removeRedundantAttributes: false,
	collapseBooleanAttributes: false,
	sortAttributes: false,
	sortClassName: false,
	minifyCSS: false,
	minifyJS: false,
	ignoreCustomComments: [/^!/, /^\[if/, /^<!\[endif/]
};

/** Минификация итогового HTML. При ошибке возвращает исходник. */
export async function minifyHtmlString(html) {
	try {
		return await minify(html, MINIFY_OPTIONS);
	} catch (error) {
		console.warn(
			'[html] минификация не удалась, HTML оставлен как есть:',
			error.message
		);
		return html;
	}
}
