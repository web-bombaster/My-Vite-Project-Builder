import fs from 'node:fs';
import path from 'node:path';
import * as sass from 'sass';
import { preprocessCSS } from 'vite';
import { config, scssOptions } from './config.mjs';
import { applyManifest, webpifyCss } from './images.mjs';

/**
 * URL в CSS, которые Vite не должен пытаться разрешить в ассеты:
 * data:, http(s):, //, #fragment и уже абсолютные /пути.
 */
const URL_RE = /url\(\s*(?:(["'])(.*?)\1|([^)\s]+))\s*\)/g;
const EXTERNAL_PREFIX = 'https://vite-builder.invalid/';

function isExternal(url) {
	return /^(?:data:|https?:|\/\/|#|\/)/i.test(url);
}

function replaceLocalUrls(css, mapUrl) {
	return css.replace(URL_RE, (match, quote, quoted, unquoted) => {
		const url = quoted ?? unquoted;

		if (!url || isExternal(url)) return match;

		const q = quote ?? '';

		return `url(${q}${mapUrl(url)}${q})`;
	});
}

/**
 * dev: относительные пути из scss (../assets/...) делаем абсолютными
 * от корня сайта. CSS отдаётся по /css/main.min.css, а /assets/*
 * раздаёт dev-сервер.
 */
export function localizeCssUrls(css) {
	return replaceLocalUrls(css, url => {
		const clean = url.replace(/^(?:\.\.?\/)+/, '');
		return `/${clean}`;
	});
}

/**
 * prod: временно уводим локальные url() во «внешний» вид, чтобы Vite
 * не эмитил картинки/шрифты повторно. После сборки префикс снимается.
 */
export function externalizeCssUrls(css) {
	return replaceLocalUrls(css, url => `${EXTERNAL_PREFIX}${url}`);
}

export function restoreCssUrls(css) {
	return css.split(EXTERNAL_PREFIX).join('');
}

/**
 * dev CSS полностью через Vite: Sass (preprocessCSS) + PostCSS
 * (autoprefixer, группировка медиазапросов) + sourcemap.
 *
 * @param {string} projectRoot
 * @param {import('vite').ResolvedConfig} viteConfig
 */
export async function buildDevCss(projectRoot, viteConfig) {
	const entry = path.join(projectRoot, config.styles.src);
	const source = fs.readFileSync(entry, 'utf8');

	const result = await preprocessCSS(source, entry, viteConfig);

	let css = localizeCssUrls(result.code);

	css = `${css.replace(/\s*$/, '')}\n/*# sourceMappingURL=${config.styles.mapName} */\n`;

	const map = result.map
		? typeof result.map === 'string'
			? result.map
			: JSON.stringify(result.map)
		: null;

	return { css, map };
}

/**
 * prod: Sass компилируем установленной (последней) версией sass,
 * дальше CSS идёт через Vite build — PostCSS + Lightning CSS.
 */
export function prepareProdCss(projectRoot) {
	const entry = path.join(projectRoot, config.styles.src);

	const compiled = sass.compile(entry, {
		loadPaths: scssOptions.loadPaths,
		quietDeps: scssOptions.quietDeps,
		style: 'expanded',
		sourceMap: false
	});

	return externalizeCssUrls(compiled.css);
}

/**
 * Возвращает url() на место и подставляет webp/хеши.
 */
export function finalizeProdCss(css, manifest) {
	let result = restoreCssUrls(css);
	result = webpifyCss(result);
	result = applyManifest(result, manifest);
	return result;
}
