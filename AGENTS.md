# Инструкции для ИИ-инструментов (AGENTS.md)

Этот репозиторий — сборщик вёрстки **verstka/vite** (My-Vite-Project-Builder): Pug + Sass + Vite, один сборщик на много проектов.

- Перед вёрсткой, созданием проекта или проверкой сборки прочитай скилл `skills/verstka-vite-builder/SKILL.md` (и `references/` по мере надобности). В Claude Code он же доступен глобально как `verstka-vite-builder` (симлинк в `~/.claude/skills/`).
- Команды запускаются из папки сборщика: `node build.mjs --project=<имя>` (dev, :3000), `node build.mjs --project=<имя> --prod`, `node build.mjs --project=<имя> --clean`. Проекты лежат рядом с папкой сборщика (или `--root=<папка>`).
- Сам сборщик (`build.mjs`, `lib/*.mjs`) общий для всех проектов — не меняй его под конкретный проект без явной просьбы пользователя.
- Рабочие файлы проверок — в `spec/` проекта (`.gitignore` «*»), временные папки `figma-to-site-*` удаляй после проверки.
