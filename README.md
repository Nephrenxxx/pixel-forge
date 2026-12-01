# PIXEL FORGE v1.4.1 — PWA path fix

Этот архив исправляет установку PWA на GitHub Pages Project Site `https://USERNAME.github.io/REPOSITORY/`.

## Что исправлено

- Пути к иконкам согласованы с текущим репозиторием: PNG-иконки лежат в корне рядом с `index.html`, а не в папке `icons/`.
- `manifest.webmanifest` использует `./icon-192.png`, `./icon-512.png`, `./icon-maskable-512.png` и `./apple-touch-icon.png`.
- `index.html` ссылается на иконки в корне публикации.
- `service-worker.js` предварительно кеширует существующие файлы из корня сайта.
- Имя кеша обновлено до `pixel-forge-shell-v1.4.1`, чтобы заменить старую оболочку.
- Регистрация Service Worker использует `updateViaCache: 'none'`.

## Как применить на GitHub

1. Распакуйте архив.
2. Загрузите **все файлы из архива прямо в корень репозитория `Nephrenxxx/PIXEL-FORGE`**, рядом с текущим `index.html`. Не создавайте дополнительную папку `pixel-forge-pwa-fix-v1.4.1/`.
3. Подтвердите commit в ветку, из которой публикуется GitHub Pages (сейчас в репозитории `main`).
4. Дождитесь завершения публикации GitHub Pages.
5. На Android откройте Chrome → Настройки сайтов → `nephrenxxx.github.io` → очистите данные сайта, затем снова откройте `https://nephrenxxx.github.io/PIXEL-FORGE/`.
6. Дайте странице загрузиться, взаимодействуйте с ней и проверьте меню Chrome → «Установить приложение» / «Добавить на главный экран».

## Файлы в архиве

Все файлы находятся в корне ZIP, чтобы их можно было загрузить прямо в корень репозитория:

- `index.html`
- `styles.css`
- `app.js`
- `manifest.webmanifest`
- `service-worker.js`
- `icon-192.png`
- `icon-512.png`
- `icon-maskable-512.png`
- `apple-touch-icon.png`

## Важно

PWA можно установить только через HTTPS или localhost. GitHub Pages предоставляет HTTPS. Если после обновления Chrome всё ещё показывает «Это приложение нельзя установить», проверьте в DevTools → Application → Manifest, что манифест загружен, а иконки 192×192 и 512×512 отображаются без ошибок. В Chrome Android также может применяться собственная эвристика установки и ограничение по активности пользователя.
