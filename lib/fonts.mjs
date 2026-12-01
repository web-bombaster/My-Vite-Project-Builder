import fs from 'node:fs';
import path from 'node:path';

/** Сортированный список woff2-файлов проекта (имена без пути). */
export function getFontFiles(projectRoot) {
	const fontsDir = path.join(projectRoot, 'src/assets/fonts');

	if (!fs.existsSync(fontsDir)) return [];

	return fs
		.readdirSync(fontsDir)
		.filter(file => file.endsWith('.woff2'))
		.sort();
}

/**
 * Имя файла кодирует семейство, насыщенность и стиль:
 * OpenSans-SemiBold.woff2 -> семейство OpenSans, weight 600.
 */
export function parseFontFile(file) {
	const fileName = file.replace('.woff2', '');
	const parts = fileName.split('-');
	const family = parts[0];
	const weightName = parts[1] || 'Regular';
	const lower = weightName.toLowerCase();

	let weight = 400;

	if (lower.includes('thin')) weight = 100;
	else if (lower.includes('extralight')) weight = 200;
	else if (lower.includes('light')) weight = 300;
	else if (lower.includes('regular')) weight = 400;
	else if (lower.includes('medium')) weight = 500;
	else if (lower.includes('semibold')) weight = 600;
	else if (lower.includes('extrabold')) weight = 800;
	else if (lower.includes('bold')) weight = 700;
	else if (lower.includes('black')) weight = 900;

	return {
		file,
		fileName,
		family,
		weightName,
		weight,
		style: lower.includes('italic') ? 'italic' : 'normal'
	};
}

export function getFonts(projectRoot) {
	return getFontFiles(projectRoot).map(parseFontFile);
}

/**
 * Порт generateFonts из gulpfile.cjs.
 *
 * Сканирует src/assets/fonts/*.woff2 и генерирует
 * src/sass/base/_fonts.scss с @font-face.
 *
 * Файл пишется только если содержимое изменилось: так watcher
 * не зацикливается на собственной записи. Если шрифты удалили,
 * сгенерированный партиал очищается, чтобы не оставалось stale @font-face.
 */
export function generateFonts(projectRoot) {
	const fontsDir = path.join(projectRoot, 'src/assets/fonts');
	const scssFile = path.join(projectRoot, 'src/sass/base/_fonts.scss');

	if (!fs.existsSync(fontsDir)) return false;

	const fontFiles = getFontFiles(projectRoot);

	let fontFaceContent = '';

	for (const file of fontFiles) {
		const { family, weight, style } = parseFontFile(file);

		fontFaceContent += `
@font-face {
	font-family: "${family}";
	src: url("../assets/fonts/${file}") format("woff2");
	font-weight: ${weight};
	font-style: ${style};
	font-display: swap;
}
`;
	}

	const current = fs.existsSync(scssFile)
		? fs.readFileSync(scssFile, 'utf8')
		: '';

	if (current === fontFaceContent) return false;

	fs.mkdirSync(path.dirname(scssFile), { recursive: true });
	fs.writeFileSync(scssFile, fontFaceContent);
	return true;
}
