#!/usr/bin/env node
import { getProject, config } from './lib/config.mjs';
import { runDev } from './lib/dev.mjs';
import { runProdBuild, clean } from './lib/prod.mjs';

const args = process.argv.slice(2);

function getOption(name) {
	const inline = args.find(arg => arg.startsWith(`--${name}=`));

	if (inline) return inline.slice(name.length + 3);

	const index = args.indexOf(`--${name}`);

	if (index !== -1) return args[index + 1];

	return null;
}

function hasFlag(name) {
	return args.includes(`--${name}`);
}

const projectName = getOption('project');

if (hasFlag('help') || hasFlag('h')) {
	console.log(`Использование:
  node build.mjs --project=<имя-папки-проекта>            # dev-сервер + watch
  node build.mjs --project=<имя-папки-проекта> --prod     # production-сборка
  node build.mjs --project=<имя-папки-проекта> --clean    # очистить dist

Опции:
  --port=3000        порт dev-сервера (по умолчанию 3000)
  --host             слушать на 0.0.0.0
  --root=<dir>       папка с проектами (по умолчанию — родитель этой сборки)
  --no-precompress   не создавать .gz/.br рядом с ассетами
  --no-webp          не конвертировать jpg/png в WebP
  --no-minify-html   не минифицировать HTML
`);
	process.exit(0);
}

if (!projectName) {
	console.error('Укажи проект: node build.mjs --project=project-name');
	process.exit(1);
}

const workspaceRoot = getOption('root') || undefined;
const project = getProject(projectName, workspaceRoot);

if (hasFlag('no-webp')) {
	config.images.webp = false;
}

try {
	if (hasFlag('clean') && !hasFlag('prod')) {
		await clean(project);
	} else if (hasFlag('prod')) {
		await runProdBuild(project, {
			precompress: !hasFlag('no-precompress'),
			minifyHtml: !hasFlag('no-minify-html')
		});
	} else {
		const port = Number(getOption('port')) || 3000;
		await runDev(project, { port, host: hasFlag('host') });
	}
} catch (error) {
	console.error(error);
	process.exit(1);
}
