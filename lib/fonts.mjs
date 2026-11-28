import fs from 'node:fs';
import path from 'node:path';

/**
 * Порт generateFonts из gulpfile.cjs.
 *
 * Сканирует src/assets/fonts/*.woff2 и генерирует
 * src/sass/base/_fonts.scss с @font-face.
 *
 * Файл пишется только если содержимое изменилось: так watcher
 * не зацикливается на собственной записи.
 */
export function generateFonts(projectRoot) {
	const fontsDir = path.join(projectRoot, 'src/assets/fonts');
	const scssFile = path.join(projectRoot, 'src/sass/base/_fonts.scss');

	if (!fs.existsSync(fontsDir)) return false;

	// sort для предсказуемого порядка (в проектах порядок алфавитный)
	const fontFiles = fs
		.readdirSync(fontsDir)
		.filter(file => file.endsWith('.woff2'))
		.sort();

	if (fontFiles.length === 0) return false;

	let fontFaceContent = '';

	fontFiles.forEach(file => {
		const fileName = file.replace('.woff2', '');
		const parts = fileName.split('-');

		const fontName = parts[0];
		const weightName = parts[1] || 'Regular';

		let fontWeight = 400;
		let fontStyle = 'normal';

		const weight = weightName.toLowerCase();

		if (weight.includes('thin')) fontWeight = 100;
		else if (weight.includes('extralight')) fontWeight = 200;
		else if (weight.includes('light')) fontWeight = 300;
		else if (weight.includes('regular')) fontWeight = 400;
		else if (weight.includes('medium')) fontWeight = 500;
		else if (weight.includes('semibold')) fontWeight = 600;
		else if (weight.includes('extrabold')) fontWeight = 800;
		else if (weight.includes('bold')) fontWeight = 700;
		else if (weight.includes('black')) fontWeight = 900;

		if (weight.includes('italic')) {
			fontStyle = 'italic';
		}

		fontFaceContent += `
@font-face {
	font-family: "${fontName}";
	src: url("../assets/fonts/${file}") format("woff2");
	font-weight: ${fontWeight};
	font-style: ${fontStyle};
	font-display: swap;
}
`;
	});

	const current = fs.existsSync(scssFile)
		? fs.readFileSync(scssFile, 'utf8')
		: '';

	if (current === fontFaceContent) return false;

	fs.mkdirSync(path.dirname(scssFile), { recursive: true });
	fs.writeFileSync(scssFile, fontFaceContent);
	return true;
}
