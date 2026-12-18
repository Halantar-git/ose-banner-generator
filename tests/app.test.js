'use strict';

/**
 * Тесты интерфейса: запуск, переключение режимов, превью иконок,
 * цветовые схемы (выбор, сохранение, удаление) и скачивание архива.
 * Приложение поднимается на поддельном DOM из helpers.js.
 */

const h = require('./helpers');
const { check, section } = h;

const MD3 = { bg: '#141218', left: '#d0bcff', right: '#efb8c8', textColor: '#e6e1e5' };
const LAVENDER = { bg: '#1b1425', left: '#8a6cff', right: '#5b46b3', textColor: '#f3f0ff' };

function readColors(el) {
    return {
        bg: el('colorBg').value,
        left: el('colorLeft').value,
        right: el('colorRight').value,
        textColor: el('colorText').value,
    };
}

function setColors(el, colors) {
    el('colorBg').value = colors.bg;
    el('colorLeft').value = colors.left;
    el('colorRight').value = colors.right;
    el('colorText').value = colors.textColor;
}

async function run() {
    const modeButtons = [h.makeElement('modeBanner'), h.makeElement('modeIcons'), h.makeElement('modeAppIcon')];
    modeButtons[0].dataset.mode = 'banner';
    modeButtons[1].dataset.mode = 'icons';
    modeButtons[2].dataset.mode = 'appicon';

    const app = h.bootApp({ selectors: { '.mode-btn': modeButtons, '.align-btn': [] } });
    const el = app.el;
    const schemes = app.OseBanner.COLOR_SCHEMES;

    // ---------- запуск ----------
    section('Интерфейс: запуск');
    check('баннер отрисован в размере из полей', el('bannerCanvas').width === 1920 && el('bannerCanvas').height === 480);
    check('стартовые цвета — умолчания ядра (Material Design 3)',
        JSON.stringify(readColors(el)) === JSON.stringify(MD3), JSON.stringify(readColors(el)));
    check('стартовая схема выбрана в списке', el('schemeSelect').value === 'material3', el('schemeSelect').value);
    check('в списке все готовые схемы',
        el('schemeBuiltinGroup').children.length === Object.keys(schemes).length,
        el('schemeBuiltinGroup').children.length + ' из ' + Object.keys(schemes).length);
    check('обе схемы Material Design 3 доступны для выбора',
        el('schemeBuiltinGroup').children.map(opt => opt.value).includes('material3light'));
    check('своих схем нет, блок скрыт', el('schemeCustomGroup').hidden === true && el('schemeCustomGroup').children.length === 0);
    check('удаление готовой схемы заблокировано', el('deleteSchemeBtn').disabled === true);

    // ---------- режимы ----------
    section('Интерфейс: режимы');
    modeButtons[1].click();
    check('режим иконок: панель баннера скрыта', el('bannerTop').hidden === true && el('bannerBottom').hidden === true);
    check('режим иконок: панель иконок показана', el('iconTop').hidden === false && el('iconBottom').hidden === false);
    check('режим иконок: вместо баннера сетка превью',
        el('bannerCanvas').hidden === true && el('iconPreview').hidden === false && el('bannerInfo').hidden === true);
    check('активной осталась одна кнопка режима',
        modeButtons[0].classList.contains('active') === false && modeButtons[1].classList.contains('active') === true);

    const cells = el('iconGrid').children;
    const stateBoxes = index => cells[index].children[1].children;
    check('превью: по клетке на подпись', cells.length === 3, cells.length);
    check('превью: в клетке подпись клавиши', cells[0].children[0].textContent === 'MIC');
    check('превью: два состояния на клавишу', stateBoxes(0).length === 2, stateBoxes(0).length);
    check('превью: подписи состояний',
        stateBoxes(0).map(box => box.children[1].textContent).join(' / ') === 'обычная / нажата');
    check('превью: короткая подпись без предупреждения',
        stateBoxes(0)[0].classList.contains('icon-state-warn') === false);
    check('превью: длинная подпись помечена предупреждением',
        stateBoxes(2)[0].classList.contains('icon-state-warn') === true);

    modeButtons[0].click();
    check('возврат к баннеру', el('bannerCanvas').hidden === false && el('bannerTop').hidden === false && el('iconPreview').hidden === true);

    // ---------- схемы ----------
    section('Интерфейс: цветовые схемы');
    el('resetBtn').click();
    check('сброс возвращает Material Design 3', el('schemeSelect').value === 'material3', el('schemeSelect').value);
    check('сброс возвращает цвета умолчаний', JSON.stringify(readColors(el)) === JSON.stringify(MD3));

    setColors(el, LAVENDER);
    el('colorBg').dispatch('input');
    check('ручная правка цвета снимает выбор схемы', el('schemeSelect').value === '', el('schemeSelect').value);

    el('schemeName').value = 'Лаванда';
    el('saveSchemeBtn').click();
    const stored = JSON.parse(app.storage.getItem('ose_banner_schemes') || '{}');
    check('своя схема сохранена в localStorage', JSON.stringify(stored['Лаванда']) === JSON.stringify(LAVENDER),
        JSON.stringify(stored));
    check('своя схема появилась в списке',
        el('schemeCustomGroup').children.length === 1 && el('schemeCustomGroup').children[0].value === 'my:Лаванда');
    check('блок «Мои схемы» раскрылся', el('schemeCustomGroup').hidden === false);
    check('выбрана только что сохранённая схема', el('schemeSelect').value === 'my:Лаванда');
    check('свою схему можно удалить', el('deleteSchemeBtn').disabled === false);
    check('поле имени очищено', el('schemeName').value === '');
    check('полные пресеты не затронуты', app.storage.getItem('ose_banner_presets') === null);

    el('schemeSelect').value = 'material3';
    el('schemeSelect').dispatch('change');
    check('готовая схема применилась', JSON.stringify(readColors(el)) === JSON.stringify(MD3), JSON.stringify(readColors(el)));
    check('у готовой схемы удаление снова заблокировано', el('deleteSchemeBtn').disabled === true);

    el('schemeSelect').value = 'my:Лаванда';
    el('schemeSelect').dispatch('change');
    check('своя схема применилась', JSON.stringify(readColors(el)) === JSON.stringify(LAVENDER));

    el('deleteSchemeBtn').click();
    check('своя схема удалена из localStorage', Object.keys(JSON.parse(app.storage.getItem('ose_banner_schemes') || '{}')).length === 0);
    check('пункт списка пропал, блок скрылся',
        el('schemeCustomGroup').children.length === 0 && el('schemeCustomGroup').hidden === true);
    check('выбор сброшен: цвета больше ничьи', el('schemeSelect').value === '');

    el('schemeSelect').value = 'material3';
    el('schemeSelect').dispatch('change');
    el('deleteSchemeBtn').click();
    check('готовые схемы удалить нельзя',
        Object.keys(schemes).length === Object.keys(app.OseBanner.COLOR_SCHEMES).length &&
        Object.keys(JSON.parse(app.storage.getItem('ose_banner_schemes') || '{}')).length === 0);

    // ---------- скачивание ----------
    section('Интерфейс: скачивание архива');
    el('downloadIconsPngBtn').click();
    await new Promise(resolve => setTimeout(resolve, 0));

    check('архив собран и отдан на скачивание',
        app.url.created.length === 1 && app.url.created[0].type === 'application/zip',
        app.url.created.length + ' blob');
    const names = h.filesFromZip(app.url.created[0]).map(file => file.name);
    check('в архиве иконки и манифест',
        names.includes('manifest.json') && names.includes('icons/mic.png') && names.includes('icons/cam.png'),
        names.join(', '));
    check('нажатое состояние попало в архив', names.includes('icons/mic_pressed.png'));
    check('@2x-копии попали в архив', names.includes('icons/mic@2x.png') && names.includes('icons/mic_pressed@2x.png'));

    // ---------- иконка приложения ----------
    section('Интерфейс: иконка приложения');
    modeButtons[2].click();
    check('режим включился: видны только настройки приложения',
        el('appIconTop').hidden === false && el('appIconBottom').hidden === false &&
        el('bannerTop').hidden === true && el('iconTop').hidden === true && el('bannerCanvas').hidden === true);
    check('активна ровно одна кнопка режима',
        modeButtons.filter(btn => btn.classList.contains('active')).length === 1 &&
        modeButtons[2].classList.contains('active') === true);
    check('превью: полотно 512', el('appIconCanvas').width === 512 && el('appIconCanvas').height === 512);
    check('превью: мелкие размеры для проверки читаемости',
        el('appIconSizes').children.map(box => box.children[1].textContent).join(', ') === '16 px, 32 px, 64 px',
        el('appIconSizes').children.length);
    check('превью: мелкие иконки отрисованы в своём размере',
        el('appIconSizes').children[0].children[0].width === 16 &&
        el('appIconSizes').children[2].children[0].width === 64);

    el('appName').value = 'Моё Приложение';
    el('appName').dispatch('input');
    el('downloadAppIconsBtn').click();
    await new Promise(resolve => setTimeout(resolve, 0));

    check('набор отдан одним архивом',
        app.url.created.length === 2 && app.url.created[1].type === 'application/zip',
        app.url.created.length + ' blob');
    const packNames = h.filesFromZip(app.url.created[1]).map(file => file.name);
    check('имя приложения транслитерировано в путях',
        packNames.includes('windows/moe-prilozhenie.ico') && packNames.includes('macos/moe-prilozhenie.icns'),
        packNames.join(', '));
    check('Linux-раскладка на месте',
        packNames.includes('linux/hicolor/256x256/apps/moe-prilozhenie.png') &&
        packNames.includes('linux/moe-prilozhenie.desktop'));
}

module.exports = { run };
