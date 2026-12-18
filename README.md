# OSE Banner Generator

Генератор обложек, иконок клавиш Stream Deck и иконок приложения в «материальном»
стиле OSE: фон, две скошенные боковые фигуры, крупная надпись с автоподгонкой кегля.

Разметка и стили открываются напрямую: достаточно двойного клика по `index.html`.
Скрипты подключены как обычные (`<script src>`, не ES-модули), поэтому всё работает
из `file://` без локального сервера.

## Файлы

| Файл | Назначение |
|---|---|
| `index.html` | Разметка редактора: canvas, превью иконок, панель настроек |
| `styles.css` | Стили тёмной темы |
| `ose-banner.js` | **Ядро**: опции рендера, рисование на canvas, SVG, имена файлов, пак иконок, заготовка `manifest.json`. Публичный API — `window.OseBanner` |
| `ose-zip.js` | ZIP-райтер без сжатия (метод store) — `window.OseZip` |
| `app.js` | Интерфейс: три режима («Баннер», «Иконки Stream Deck», «Иконка приложения»), превью, пресеты и схемы в `localStorage`, скачивание |
| `tests/` | Тесты на Node (без зависимостей): `node tests/run.js` или `npm test` |
| `package.json` | Только команда `npm test`, зависимостей нет |

Ядро не обращается к DOM приложения (создаёт только собственные `canvas`), поэтому
его можно подключить к своей странице и нарисовать баннер со своими настройками.

## Встраивание ядра

```html
<script src="ose-banner.js"></script>
<script>
  const state = { text: 'OPEN STREAM', width: 1200, height: 480 };

  const canvas = document.querySelector('#preview');
  canvas.width = state.width;
  canvas.height = state.height;
  OseBanner.renderMaterial(canvas, OseBanner.bannerOptions(state));

  // вектор для дальнейшей правки в Inkscape/Figma
  const svg = OseBanner.buildSVG(OseBanner.bannerOptions(state));

  // пак иконок: иконки + заготовка манифеста, одним архивом
  const files = await OseBanner.buildIconFiles(state, 'png');
  const blob = OseZip.buildZip(files);
</script>
```

Поля `state` и их значения по умолчанию — `OseBanner.DEFAULTS` (`text`, `width`,
`height`, `bg`, `left`, `right`, `textColor`, `fontSize`, `letterSpacing`, `align`,
`font`, `steepness`, `iconLabels`, `iconSize`, `iconLetterSpacing`, `iconTextWidth`,
`iconInset`, `iconPressed`, `iconRetina`, `appText`, `appName`, `appLetterSpacing`,
`appTextWidth`, `appInset`). Незаданные цвета берутся из умолчаний.

## API ядра

- **опции рендера** — `bannerOptions`, `iconOptions`, `iconStateOptions`, `appIconOptions`, `squareOptions`, `bannerSize`, `styleOptions`, `withScheme`, `getInsets`;
- **рисование** — `renderMaterial(canvas, options)`, `renderIconCanvas(state, label, size, keyState)`, `fitText`, `drawShapes`, `drawText`;
- **экспорт** — `buildSVG`, `buildIconFiles`, `buildAppIconFiles`, `buildManifest`, `buildIco`, `buildIcns`;
- **имена и состояния** — `bannerBaseName`, `iconLabels`, `iconBaseName`, `iconEntries`, `iconSizePx`, `iconStates`, `packFileName`, `appBaseName`, `appIconSizes`, `appIconPackName`, `desktopEntry`, `appIconReadme`, `slugify`, `translit`;
- **цвет** — `hexToRgb`, `rgbToHex`, `lighten`, `mixColors`, `luminance`, `contrastRatio`.

## Цветовые схемы

Готовые палитры лежат в ядре (`OseBanner.COLOR_SCHEMES`): `material3`, `material3light`,
`ose`, `twitch`, `youtube`, `boosty`, `github`, `neon`, `sunset`, `retro`, `graphite`,
`light`. Каждая схема — это четыре цвета: `bg`, `left`, `right`, `textColor`. Обе схемы
Material Design 3 собраны из официальных baseline-токенов: тёмная — `surface`, `primary`,
`tertiary`, `on surface`, светлая — те же роли из светлого набора; схема GitHub — из
токенов Primer тёмной темы (`canvas.default`, `accent.fg`, `purple`, `fg.default`).
Цвета тёмной схемы M3 продублированы в `OseBanner.DEFAULTS` — там же, где всё остальное
стартовое. Применить схему к настройкам:

```js
const state = OseBanner.withScheme({ text: 'OPEN STREAM', width: 1200, height: 480 }, 'neon');
```

В редакторе схемы выбираются в поле «Цветовая схема» (применяются сразу при выборе),
свои сохраняются под своим именем в `localStorage` (`ose_banner_schemes`) и лежат
в списке отдельной группой «Мои схемы». Ручная правка любого цвета снимает выбор
схемы — список показывает только то сочетание, которое реально применено.

Цвет текста на нажатой клавише выбирается по контрасту WCAG: из `textColor` и `bg`
берётся тот, что лучше читается на новом фоне (`contrastRatio` из API). У всех схем
контраст в нажатом состоянии не ниже 4.5 — это проверяется тестом. Раньше решение
принималось по «наивной» яркости, и в светлых схемах (`light`, светлая MD3) текст
на нажатой иконке оказывался почти нечитаемым (контраст 2.7–2.9).

## Архив с иконками

```
icons/mic.png            icons/mic_pressed.png        manifest.json
icons/mic@2x.png         icons/mic_pressed@2x.png
```

`@2x` включён по умолчанию и касается только PNG (SVG масштабируется сам).
В `manifest.json` пути указаны без расширения — Stream Deck сам подхватит
`<имя>.png` и `<имя>@2x.png`. Второе состояние клавиши (`_pressed`) попадает
в массив `States`; `@2x` пишется отдельными файлами.

## Иконки приложения (Windows, macOS, Linux)

Режим «Иконка приложения» собирает один архив под все три платформы
(`await OseBanner.buildAppIconFiles(state)`):

```
windows/ose-banner.ico                многоразмерный ICO: 16, 24, 32, 48, 64, 128, 256
macos/ose-banner.icns                 ICNS: icp4…icp6, ic07…ic10 и 2x-типы ic11…ic14
linux/hicolor/16x16/apps/…png         PNG по стандартным путям hicolor (16…512)
linux/hicolor/scalable/apps/…svg      векторная версия
linux/ose-banner.desktop              ярлык (Name, Exec, Icon)
app.svg                               исходник 1024×1024 для правки в Inkscape/Figma
README.txt                            куда что класть под каждой ОС
```

Имя файлов берётся из поля «Имя приложения» и транслитерируется в латиницу с
дефисами (`Моё Приложение` → `moe-prilozhenie`), подпись на иконке — из отдельного
поля. Контейнеры собираются без внешних библиотек: `OseBanner.buildIco([{ size, data }])`
и `OseBanner.buildIcns([{ type, data }])` принимают PNG-байты и возвращают `Uint8Array`;
картинки рендерятся по одному разу на размер (от 16 до 1024 — девять рендеров).

## Тесты

```
npm test            # или: node tests/run.js
```

Зависимостей нет — тесты идут на Node и поднимают приложение на поддельном DOM,
canvas и `localStorage` (`tests/helpers.js`). Поэтому проверки проходят без браузера
и без установленных шрифтов: метрики шрифта в стенде линейны по кеглю, а ожидаемые
кегли и координаты скатов выведены из настроек (наклон 5% → 25% сверху, 15% снизу).

- `tests/core.test.js` — схемы и `withScheme` (включая сверку обеих схем Material Design 3
  с официальными токенами), опции рендера, подгонка кегля, геометрия и цвета SVG
  (включая `@2x` и оба режима нажатого состояния), читаемость нажатого состояния
  по контрасту, ZIP с CRC32, имена файлов пака и содержимое `manifest.json`,
  а также разбор собранных `.ico` и `.icns`: заголовки, длины, смещения и совпадение
  размера картинки с записью контейнера;
- `tests/app.test.js` — запуск, переключение трёх режимов, превью с предупреждением
  о непоместившемся тексте, полный цикл цветовых схем (сохранение, применение,
  снятие выбора при ручной правке, удаление, защита готовых), скачивание архива
  с иконками и набора иконок приложения;
- `tests/structure.test.js` — связность файлов: все `id` из `app.js` есть в разметке,
  скрипты подключены в нужном порядке, нет инлайн-кода, ядро не ищет элементы DOM,
  классы из JS описаны в CSS.

## Ограничения

- **ICO и ICNS — своя сборка.** Структура, длины, смещения и соответствие PNG
  размеру записи покрыты тестами, но на живых Windows и macOS иконки ещё не
  открывались; при сборке десктопного приложения стоит проверить их там.
- **Шрифты.** Подгонка кегля зависит от установленного шрифта: без Roboto метрики
  другие и надпись на другой машине встанет иначе. Чтобы результат был
  воспроизводимым, шрифт стоит приложить к странице через `@font-face`.
- **Пресеты** живут в `localStorage` и привязаны к origin, а не к файлу.
