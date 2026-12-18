'use strict';

/**
 * Тесты ядра: схемы, опции рендера, SVG, ZIP, пак иконок и манифест.
 * Ожидаемые числа выведены из настроек (наклон граней, размеры, интервалы),
 * поэтому проверки читаются как документация к поведению.
 */

const h = require('./helpers');
const { check, section } = h;

const documentStub = h.makeDocument();
const OseBanner = h.loadCore(documentStub);
const OseZip = h.loadZip();

const MD3 = { bg: '#141218', left: '#d0bcff', right: '#efb8c8', textColor: '#e6e1e5' };
const BASE = Object.assign({}, OseBanner.DEFAULTS, { text: 'OPEN STREAM' });

// Доли вроде 0.2 + 0.05 в double сравнивать точно нельзя
const near = (a, b) => Math.abs(a - b) < 1e-9;

function defaultsColors() {
    return {
        bg: OseBanner.DEFAULTS.bg,
        left: OseBanner.DEFAULTS.left,
        right: OseBanner.DEFAULTS.right,
        textColor: OseBanner.DEFAULTS.textColor,
    };
}

async function run() {
    // ---------- схемы ----------
    section('Ядро: цветовые схемы');
    const schemes = OseBanner.COLOR_SCHEMES;

    check('схема Material Design 3 есть', !!schemes.material3);
    check('схема по умолчанию — Material Design 3',
        JSON.stringify(defaultsColors()) === JSON.stringify(MD3) &&
        JSON.stringify(schemes.material3.colors) === JSON.stringify(MD3),
        JSON.stringify(defaultsColors()));
    check('в каждой схеме 4 цвета в формате #rrggbb',
        Object.keys(schemes).every(key =>
            ['bg', 'left', 'right', 'textColor'].every(role => /^#[0-9a-f]{6}$/i.test(schemes[key].colors[role]))),
        Object.keys(schemes).join(', '));
    check('у каждой схемы есть название',
        Object.keys(schemes).every(key => typeof schemes[key].label === 'string' && schemes[key].label.length > 0));
    check('тёмная схема Material Design 3 повторяет официальные токены',
        JSON.stringify(schemes.material3.colors) === JSON.stringify(MD3),
        JSON.stringify(schemes.material3.colors));
    check('светлая схема Material Design 3 повторяет официальные токены',
        JSON.stringify(schemes.material3light.colors) === JSON.stringify({
            bg: '#fef7ff', left: '#6750a4', right: '#7d5260', textColor: '#1d1b20',
        }),
        JSON.stringify(schemes.material3light.colors));
    check('схема GitHub повторяет токены Primer',
        JSON.stringify(schemes.github.colors) === JSON.stringify({
            bg: '#0d1117', left: '#2f81f7', right: '#a371f7', textColor: '#e6edf3',
        }),
        JSON.stringify(schemes.github.colors));
    check('схемы не повторяют цвета друг друга',
        new Set(Object.keys(schemes).map(key => JSON.stringify(schemes[key].colors))).size === Object.keys(schemes).length);

    const neon = OseBanner.withScheme(BASE, 'neon');
    check('withScheme подставляет цвета схемы',
        neon.bg === schemes.neon.colors.bg && neon.left === schemes.neon.colors.left &&
        neon.right === schemes.neon.colors.right && neon.textColor === schemes.neon.colors.textColor);
    check('withScheme сохраняет остальные поля', neon.text === BASE.text && neon.width === BASE.width);
    check('withScheme не мутирует исходные настройки', BASE.bg === MD3.bg && BASE.left === MD3.left);
    check('withScheme с неизвестной схемой возвращает копию без изменений',
        OseBanner.withScheme(BASE, 'нет-такой').bg === MD3.bg && OseBanner.withScheme(BASE, 'нет-такой').text === BASE.text);

    // ---------- опции и геометрия ----------
    section('Ядро: опции рендера');
    const banner = OseBanner.bannerOptions(BASE);
    check('размер берётся из настроек', banner.width === 1920 && banner.height === 480);
    check('наклон 5% даёт 25% сверху и 15% снизу',
        near(banner.topInset, 0.25) && near(banner.bottomInset, 0.15),
        banner.topInset + ' / ' + banner.bottomInset);
    check('баннер: цвета из настроек', banner.bg === MD3.bg && banner.left === MD3.left && banner.textColor === MD3.textColor);

    const icon = OseBanner.iconOptions(BASE, 'MIC', 72);
    check('иконка: квадрат по размеру', icon.width === 72 && icon.height === 72);
    check('иконка: кегль стартует от размера, шаг и минимум пропорциональны',
        icon.fontSize === 72 && icon.fontStep === 2 && icon.minFontSize === 8);
    check('иконка: интервал в процентах от размера (6%)', icon.letterSpacing === 4.32);
    check('иконка: тени масштабируются с размером', icon.shadowScale === 0.15);

    // ---------- подгонка кегля ----------
    section('Ядро: подгонка кегля');
    const fit = (label, size) => OseBanner.fitText(h.makeCtx(), [label], OseBanner.iconOptions(BASE, label, size)).activeFontSize;
    check('MIC на 72 → 24', fit('MIC', 72) === 24, fit('MIC', 72));
    check('MIC на 144 → 48 (@2x ровно вдвое)', fit('MIC', 144) === 48, fit('MIC', 144));
    check('CAM на 72 → 20', fit('CAM', 72) === 20, fit('CAM', 72));
    check('одна буква на 72 → 50', fit('M', 72) === 50, fit('M', 72));
    const longLabel = OseBanner.fitText(h.makeCtx(), ['SCENE 1'], OseBanner.iconOptions(BASE, 'SCENE 1', 72));
    check('длинная подпись упирается в минимум и помечается как непоместившаяся',
        longLabel.activeFontSize === 8 && longLabel.fits === false, longLabel.activeFontSize);
    const shortLabel = OseBanner.fitText(h.makeCtx(), ['MIC'], OseBanner.iconOptions(BASE, 'MIC', 72));
    check('короткая подпись помечается как поместившаяся', shortLabel.fits === true);

    // ---------- SVG ----------
    section('Ядро: SVG');
    const bannerSvg = OseBanner.buildSVG(banner);
    check('баннер: левый скат', bannerSvg.includes('points="0,0 480,0 288,480 0,480"'));
    check('баннер: правый скат', bannerSvg.includes('points="1920,0 1440,0 1632,480 1920,480"'));
    check('баннер: фон', bannerSvg.includes('<rect x="0" y="0" width="1920" height="480" fill="#141218"/>'));
    check('баннер: цвета фигур и текста',
        bannerSvg.includes('fill="#d0bcff"') && bannerSvg.includes('fill="#efb8c8"') && bannerSvg.includes('fill="#e6e1e5"'));
    check('баннер: кегль и интервал', bannerSvg.includes('font-size="72"') && bannerSvg.includes('letter-spacing="12"'));
    check('баннер: тени фигур и текста',
        bannerSvg.includes('stdDeviation="10"') && bannerSvg.includes('stdDeviation="9"') &&
        bannerSvg.includes('stdDeviation="3"') && bannerSvg.includes('dy="8"'));
    check('баннер: размеры канваса', bannerSvg.startsWith('<svg viewBox="0 0 1920 480" width="1920" height="480"'));
    check('баннер: текст переносится в <text>', bannerSvg.includes('>OPEN STREAM</text>'));

    const iconSvg = OseBanner.buildSVG(icon);
    check('иконка: скаты на 72px', iconSvg.includes('points="0,0 18,0 10.8,72 0,72"') && iconSvg.includes('points="72,0 54,0 61.2,72 72,72"'));
    check('иконка: кегль 24 и интервал 4.32', iconSvg.includes('font-size="24"') && iconSvg.includes('letter-spacing="4.32"'));
    check('иконка: тень масштабирована', iconSvg.includes('stdDeviation="1.5"'));
    const icon2xSvg = OseBanner.buildSVG(OseBanner.iconOptions(BASE, 'MIC', 144));
    check('иконка @2x: геометрия и кегль вдвое больше',
        icon2xSvg.includes('points="0,0 36,0 21.6,144 0,144"') &&
        icon2xSvg.includes('font-size="48"') && icon2xSvg.includes('letter-spacing="8.64"'));

    const pressedSvg = OseBanner.buildSVG(OseBanner.iconStateOptions(BASE, 'MIC', 72, 'pressed'));
    check('нажатая иконка (инверсия): фон и фигуры меняются местами',
        pressedSvg.includes('<rect x="0" y="0" width="72" height="72" fill="#d0bcff"/>') &&
        pressedSvg.includes('fill="#141218"'));
    check('нажатая иконка (инверсия): текст тёмный на светлом фоне',
        pressedSvg.includes('fill="#141218" filter="url(#textShadow)"'));

    const lightPressed = OseBanner.iconStateOptions(OseBanner.withScheme(BASE, 'material3light'), 'MIC', 72, 'pressed');
    check('светлая схема: в нажатой иконке текст светлый на тёмной фигуре',
        lightPressed.bg === '#6750a4' && lightPressed.textColor === '#fef7ff',
        lightPressed.bg + ' / ' + lightPressed.textColor);
    check('контраст по WCAG: чёрное на белом',
        Math.round(OseBanner.contrastRatio('#000000', '#ffffff')) === 21);
    check('контраст по WCAG: одинаковая яркость даёт 1',
        OseBanner.contrastRatio('#6750a4', '#6750a4') === 1);
    const pressedPairs = Object.keys(schemes).map(key => {
        const pressed = OseBanner.iconStateOptions(OseBanner.withScheme(BASE, key), 'MIC', 72, 'pressed');
        return { key: key, ratio: OseBanner.contrastRatio(pressed.textColor, pressed.bg) };
    });
    check('в нажатом состоянии текст читается у всех схем (контраст ≥ 4.5)',
        pressedPairs.every(pair => pair.ratio >= 4.5),
        pressedPairs.map(pair => pair.key + ' ' + pair.ratio.toFixed(1)).join(', '));
    const brightSvg = OseBanner.buildSVG(OseBanner.iconStateOptions(
        Object.assign({}, BASE, { iconPressed: 'bright' }), 'MIC', 72, 'pressed'));
    check('нажатая иконка (подсветка): фон подмешивает акцент, фигуры светлеют',
        brightSvg.includes('fill="#564e69"') && brightSvg.includes('fill="#ded0ff"'));
    const noPressed = OseBanner.buildSVG(OseBanner.iconStateOptions(
        Object.assign({}, BASE, { iconPressed: 'none' }), 'MIC', 72, 'pressed'));
    check('нажатая иконка при режиме «не создавать» не отличается от обычной', noPressed === iconSvg);

    // ---------- ZIP ----------
    section('Ядро: ZIP');
    check('CRC32 эталонного значения', OseZip.crc32(new TextEncoder().encode('hello')) === 0x3610a686);
    const zipFiles = [
        { name: 'icons/mic.png', data: new TextEncoder().encode('первые байты') },
        { name: 'icons/сцена@2x.png', data: new Uint8Array([0, 1, 2, 250, 255]) },
    ];
    const parsed = h.filesFromZip(OseZip.buildZip(zipFiles));
    check('архив: имена файлов сохранены', JSON.stringify(parsed.map(f => f.name)) === JSON.stringify(zipFiles.map(f => f.name)),
        parsed.map(f => f.name).join(', '));
    check('архив: содержимое совпадает', parsed.every((f, i) => f.data.equals(Buffer.from(zipFiles[i].data))));

    // ---------- пак иконок и манифест ----------
    section('Ядро: пак иконок и манифест');
    const packState = Object.assign({}, BASE, {
        iconLabels: 'MIC\nСЦЕНА 2\nMIC',
        iconSize: 72,
        iconPressed: 'invert',
        iconRetina: true,
    });

    const svgPack = await OseBanner.buildIconFiles(packState, 'svg');
    const svgNames = svgPack.map(f => f.name);
    check('пак SVG: оба состояния, дубли и кириллица',
        svgNames.includes('icons/mic.svg') && svgNames.includes('icons/mic_pressed.svg') &&
        svgNames.includes('icons/сцена_2.svg') && svgNames.includes('icons/mic_2.svg'),
        svgNames.join(', '));
    check('пак SVG: без @2x (вектор не нуждается) и с манифестом',
        svgNames.every(name => !name.includes('@2x')) && svgNames.includes('manifest.json'));

    const pngPack = await OseBanner.buildIconFiles(packState, 'png');
    const pngNames = pngPack.map(f => f.name);
    check('пак PNG: @2x-копии есть',
        pngNames.includes('icons/mic.png') && pngNames.includes('icons/mic@2x.png') &&
        pngNames.includes('icons/mic_pressed@2x.png'));
    check('пак PNG: по файлу на каждую подпись, состояние и масштаб',
        pngPack.length === 3 * 2 * 2 + 1, pngPack.length);

    const plainPack = await OseBanner.buildIconFiles(Object.assign({}, packState, { iconRetina: false, iconPressed: 'none' }), 'png');
    check('без нажатого состояния и без @2x остаётся по одному файлу на подпись',
        plainPack.length === 3 + 1, plainPack.length);
    check('без подписей пак пуст', (await OseBanner.buildIconFiles(Object.assign({}, packState, { iconLabels: '  \n ' }), 'svg')).length === 0);

    const manifestRaw = svgPack[svgPack.length - 1].data;
    const manifest = JSON.parse(Buffer.from(manifestRaw).toString('utf8'));
    check('манифест: действие на каждую подпись', manifest.Actions.length === 3, manifest.Actions.length);
    check('манифест: два состояния у клавиши, второе — нажатое',
        manifest.Actions[0].States.length === 2 && manifest.Actions[0].States[1].Image === 'icons/mic_pressed');
    check('манифест: дубликат подписи получает своё имя',
        manifest.Actions[2].Name === 'MIC' && manifest.Actions[2].States[0].Image === 'icons/mic_2');
    check('манифест: UUID латиницей и уникальны',
        manifest.Actions.every(a => /^[a-z0-9.]+$/.test(a.UUID)) &&
        new Set(manifest.Actions.map(a => a.UUID)).size === 3,
        manifest.Actions.map(a => a.UUID).join(', '));
    check('манифест: кириллица транслитерирована',
        manifest.Actions.some(a => a.UUID === 'com.example.ose.scena.2'),
        manifest.Actions.map(a => a.UUID).join(', '));
    check('манифест: пути без расширения',
        manifest.Actions.every(a => a.States.every(s => !/\.(png|svg)$/.test(s.Image))));
    check('манифест: каждый путь подтверждён файлом пака',
        manifest.Actions.every(a => a.States.every(s => svgNames.includes(s.Image + '.svg'))));
    check('манифест: имя архива', OseBanner.packFileName(packState, 'png') === 'streamdeck_icons_72px_png.zip');

    // ---------- иконки приложения ----------
    section('Ядро: иконки приложения (Windows, macOS, Linux)');
    check('размеры пака: от 16 до 1024 без повторов',
        JSON.stringify(OseBanner.appIconSizes()) === JSON.stringify([16, 24, 32, 48, 64, 128, 256, 512, 1024]),
        OseBanner.appIconSizes().join(', '));
    check('имя файлов: латиница и дефисы',
        OseBanner.appBaseName({ appName: 'Моё Приложение' }) === 'moe-prilozhenie' &&
        OseBanner.appBaseName({ appName: '' }) === 'ose-banner' &&
        OseBanner.appBaseName({ appName: 'ose-banner' }) === 'ose-banner',
        OseBanner.appBaseName({ appName: 'Моё Приложение' }));

    const appIcon = OseBanner.appIconOptions(BASE, 512);
    check('иконка приложения: квадрат и пропорциональная геометрия',
        appIcon.width === 512 && appIcon.height === 512 && appIcon.letterSpacing === 30.72 && appIcon.fontStep === 512 / 36);
    check('иконка приложения: подпись берётся из appText', appIcon.text === 'OSE' &&
        OseBanner.appIconOptions(Object.assign({}, BASE, { appText: 'x' }), 512).text === 'X');
    check('иконка приложения: скаты как у иконок клавиш',
        near(OseBanner.appIconOptions(BASE, 512).topInset, 0.25) &&
        near(OseBanner.appIconOptions(BASE, 512).bottomInset, 0.15));

    const icoEntries = OseBanner.APP_ICON.windows.map(size => ({ size: size, data: h.fakePng(size) }));
    const ico = OseBanner.buildIco(icoEntries);
    const icoView = new DataView(ico.buffer);
    check('ICO: заголовок — тип иконки и число картинок',
        icoView.getUint16(0, true) === 0 && icoView.getUint16(2, true) === 1 &&
        icoView.getUint16(4, true) === OseBanner.APP_ICON.windows.length);
    check('ICO: длина файла = каталог + данные',
        ico.length === 6 + icoEntries.length * 16 + icoEntries.reduce((sum, e) => sum + e.data.length, 0));
    check('ICO: каждая запись ведёт на свою картинку нужного размера',
        icoEntries.every((entry, index) => {
            const at = 6 + index * 16;
            const offset = icoView.getUint32(at + 12, true);
            const length = icoView.getUint32(at + 8, true);
            const png = ico.subarray(offset, offset + length);
            return ico[at] === (entry.size >= 256 ? 0 : entry.size) &&   // 256 пишется нулём
                length === entry.data.length && h.isPng(png) && h.pngSize(png) === entry.size;
        }));

    const icnsEntries = OseBanner.APP_ICON.macos.map(item => ({ type: item.type, data: h.fakePng(item.size) }));
    const icns = OseBanner.buildIcns(icnsEntries);
    const icnsView = new DataView(icns.buffer);
    check('ICNS: сигнатура и общая длина',
        Buffer.from(icns.subarray(0, 4)).toString('latin1') === 'icns' &&
        icnsView.getUint32(4, false) === icns.length);
    const types = [];
    let position = 8;
    let icnsOk = true;
    while (position < icns.length) {
        const type = Buffer.from(icns.subarray(position, position + 4)).toString('latin1');
        const length = icnsView.getUint32(position + 4, false);
        const png = icns.subarray(position + 8, position + length);
        const expected = OseBanner.APP_ICON.macos.find(item => item.type === type);
        if (!expected || length !== 8 + png.length || !h.isPng(png) || h.pngSize(png) !== expected.size) icnsOk = false;
        types.push(type);
        position += length;
    }
    check('ICNS: элементы разбираются, размер PNG совпадает с типом',
        icnsOk && types.length === OseBanner.APP_ICON.macos.length, types.join(', '));
    check('ICNS: есть 16, 512 и 1024 px',
        types.includes('icp4') && types.includes('ic09') && types.includes('ic10'));

    const appPack = await OseBanner.buildAppIconFiles(BASE);
    const appNames = appPack.map(file => file.name);
    check('пак: контейнеры Windows и macOS',
        appNames.includes('windows/ose-banner.ico') && appNames.includes('macos/ose-banner.icns'), appNames.join(', '));
    check('пак: PNG по стандартным путям Linux',
        appNames.includes('linux/hicolor/16x16/apps/ose-banner.png') &&
        appNames.includes('linux/hicolor/256x256/apps/ose-banner.png') &&
        appNames.includes('linux/hicolor/512x512/apps/ose-banner.png'));
    check('пак: вектор, ярлык и исходник',
        appNames.includes('linux/hicolor/scalable/apps/ose-banner.svg') &&
        appNames.includes('linux/ose-banner.desktop') && appNames.includes('app.svg'));
    check('пак: пояснения внутри архива', appNames.includes('README.txt'));

    const icoFile = appPack.find(file => file.name.endsWith('.ico')).data;
    check('пак: .ico перечисляет все размеры Windows',
        new DataView(icoFile.buffer, icoFile.byteOffset).getUint16(4, true) === OseBanner.APP_ICON.windows.length);
    const icnsFile = appPack.find(file => file.name.endsWith('.icns')).data;
    check('пак: .icns начинается с сигнатуры',
        Buffer.from(icnsFile.subarray(0, 4)).toString('latin1') === 'icns');
    check('пак: SVG одинаков в обоих местах',
        Buffer.from(appPack.find(f => f.name === 'app.svg').data).equals(Buffer.from(appPack.find(f => f.name.endsWith('scalable/apps/ose-banner.svg')).data)));

    const desktop = Buffer.from(appPack.find(file => file.name.endsWith('.desktop')).data).toString('utf8');
    check('ярлык Linux: секция, имя, иконка и запрет терминала',
        desktop.includes('[Desktop Entry]') && desktop.includes('Name=ose-banner') &&
        desktop.includes('Icon=ose-banner') && desktop.includes('Terminal=false'));
    const readme = Buffer.from(appPack.find(file => file.name === 'README.txt').data).toString('utf8');
    check('README: пути для трёх платформ',
        readme.includes('windows/ose-banner.ico') && readme.includes('Contents/Resources') &&
        readme.includes('~/.local/share/icons/hicolor'));
    check('имя архива собирается из имени приложения',
        OseBanner.appIconPackName(BASE) === 'ose-banner-app-icons.zip');
}

module.exports = { run };
