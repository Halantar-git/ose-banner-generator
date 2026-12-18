/**
 * OSE Banner — ядро генератора: баннеры и иконки клавиш Stream Deck.
 *
 * Ядро работает с обычным объектом настроек (state) и не трогает DOM приложения —
 * создаёт только собственные canvas-элементы. Публичный API: window.OseBanner.
 *
 * Пример встраивания:
 *   const state = { text: 'OPEN STREAM', width: 1920, height: 480, steepness: 5 };
 *   const preview = document.querySelector('#preview');
 *   preview.width = state.width;
 *   preview.height = state.height;
 *   OseBanner.renderMaterial(preview, OseBanner.bannerOptions(state));
 *   const svg = OseBanner.buildSVG(OseBanner.bannerOptions(state));
 *
 * Поля state и их значения по умолчанию — см. OseBanner.DEFAULTS.
 * Для асинхронной выгрузки пака иконок: await OseBanner.buildIconFiles(state, 'png').
 */
(function (root) {
    'use strict';

    const FONT_STACKS = {
        default: '"Roboto", "Segoe UI", "Arial", sans-serif',
        impact: '"Impact", "Arial Narrow", sans-serif',
        mono: '"Consolas", "Courier New", monospace',
        serif: '"Georgia", "Times New Roman", serif',
    };

    const SIZE_PRESETS = {
        boosty: { w: 1920, h: 480 },
        twitch: { w: 1200, h: 480 },
        youtube: { w: 2048, h: 1152 },
        square: { w: 1080, h: 1080 },
    };

    // Готовые цветовые схемы: фон, две боковые фигуры, цвет текста
    const COLOR_SCHEMES = {
        material3: {
            label: 'Material Design 3',
            // baseline-токены Material 3, тёмная тема
            colors: {
                bg: '#141218',        // surface
                left: '#d0bcff',      // primary
                right: '#efb8c8',     // tertiary
                textColor: '#e6e1e5', // on surface
            },
        },
        material3light: {
            label: 'Material Design 3 (светлая)',
            // те же роли из светлой схемы Material 3
            colors: {
                bg: '#fef7ff',        // surface
                left: '#6750a4',      // primary
                right: '#7d5260',     // tertiary
                textColor: '#1d1b20', // on surface
            },
        },
        ose: {
            label: 'OSE синий',
            colors: { bg: '#111318', left: '#005faf', right: '#386595', textColor: '#ffffff' },
        },
        twitch: {
            label: 'Twitch',
            colors: { bg: '#0e0e10', left: '#9146ff', right: '#5c2e9e', textColor: '#ffffff' },
        },
        youtube: {
            label: 'YouTube',
            colors: { bg: '#0f0f0f', left: '#ff0033', right: '#a30021', textColor: '#ffffff' },
        },
        boosty: {
            label: 'Boosty',
            colors: { bg: '#10141c', left: '#ff6a00', right: '#b34a00', textColor: '#ffffff' },
        },
        github: {
            label: 'GitHub',
            // токены Primer, тёмная тема
            colors: {
                bg: '#0d1117',        // canvas.default
                left: '#2f81f7',      // accent.fg
                right: '#a371f7',     // purple
                textColor: '#e6edf3', // fg.default
            },
        },
        neon: {
            label: 'Неон',
            colors: { bg: '#07130f', left: '#00e58a', right: '#0b7f5a', textColor: '#eafff6' },
        },
        sunset: {
            label: 'Закат',
            colors: { bg: '#1a0f14', left: '#ff7a45', right: '#ff3d81', textColor: '#fff7f0' },
        },
        retro: {
            label: 'Ретро',
            colors: { bg: '#150b2e', left: '#ff2d95', right: '#00c2ff', textColor: '#ffffff' },
        },
        graphite: {
            label: 'Графит',
            colors: { bg: '#121212', left: '#4a4f57', right: '#2c3036', textColor: '#f2f4f7' },
        },
        light: {
            label: 'Светлая',
            colors: { bg: '#f2f4f7', left: '#005faf', right: '#7fa8d4', textColor: '#111318' },
        },
    };

    const DEFAULTS = {
        text: 'OPEN STREAM ENVIRONMENT',
        width: 1920,
        height: 480,
        // цвета по умолчанию — схема «Material Design 3»
        ...COLOR_SCHEMES.material3.colors,
        fontSize: 72,
        letterSpacing: 12,
        align: 'center',
        font: 'default',
        steepness: 5,
        iconLabels: 'MIC\nCAM\nSCENE 1',
        iconSize: 72,
        iconLetterSpacing: 6,
        iconTextWidth: 78,
        iconInset: 20,
        iconPressed: 'invert',
        iconRetina: true,
        // иконка приложения (Windows / macOS / Linux)
        appText: 'OSE',
        appName: 'ose-banner',
        appLetterSpacing: 6,
        appTextWidth: 78,
        appInset: 20,
    };

    // Папка внутри архива: те же пути прописаны в manifest.json
    const ICON_FOLDER = 'icons/';

    // UUID у клавиш должны быть латиницей, поэтому кириллицу транслитерируем
    const TRANSLIT = {
        а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i',
        й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
        у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '',
        э: 'e', ю: 'yu', я: 'ya',
    };

    // ---------- Утилиты ----------
    function slugify(text) {
        return (text || 'banner')
            .toLowerCase()
            .trim()
            .replace(/[^a-z0-9а-яё]+/gi, '_')
            .replace(/^_+|_+$/g, '') || 'banner';
    }

    function translit(text) {
        return (text || '').toLowerCase().split('')
            .map(ch => (TRANSLIT[ch] !== undefined ? TRANSLIT[ch] : ch))
            .join('');
    }

    // ---------- Цвета для нажатого состояния ----------
    function hexToRgb(hex) {
        const raw = (hex || '').replace('#', '');
        const full = raw.length === 3 ? raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2] : raw;
        return {
            r: parseInt(full.slice(0, 2), 16) || 0,
            g: parseInt(full.slice(2, 4), 16) || 0,
            b: parseInt(full.slice(4, 6), 16) || 0,
        };
    }

    function rgbToHex(c) {
        const part = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
        return '#' + part(c.r) + part(c.g) + part(c.b);
    }

    function lighten(hex, amount) {
        const c = hexToRgb(hex);
        return rgbToHex({
            r: c.r + (255 - c.r) * amount,
            g: c.g + (255 - c.g) * amount,
            b: c.b + (255 - c.b) * amount,
        });
    }

    function mixColors(hexA, hexB, t) {
        const a = hexToRgb(hexA);
        const b = hexToRgb(hexB);
        return rgbToHex({
            r: a.r + (b.r - a.r) * t,
            g: a.g + (b.g - a.g) * t,
            b: a.b + (b.b - a.b) * t,
        });
    }

    // Относительная яркость по WCAG: 0..1, с гамма-коррекцией
    function luminance(hex) {
        const c = hexToRgb(hex);
        const channel = value => {
            const v = value / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
    }

    // Контраст двух цветов по WCAG: от 1 до 21
    function contrastRatio(hexA, hexB) {
        const a = luminance(hexA);
        const b = luminance(hexB);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }

    // Из нескольких цветов текста выбираем самый контрастный на данном фоне
    function bestTextColor(background, candidates) {
        return candidates.reduce((best, color) =>
            contrastRatio(color, background) > contrastRatio(best, background) ? color : best,
        candidates[0]);
    }

    // Настройки с цветами выбранной схемы; неизвестная схема не меняет state
    function withScheme(state, name) {
        const scheme = COLOR_SCHEMES[name];
        if (!scheme) return Object.assign({}, state);
        return Object.assign({}, state, {
            bg: scheme.colors.bg,
            left: scheme.colors.left,
            right: scheme.colors.right,
            textColor: scheme.colors.textColor,
        });
    }

    // ---------- Опции рендера ----------
    // Наклон граней трапеции: 0% = прямоугольник, больше = сильнее скос
    function getInsets(state, mid = 0.20) {
        const steep = (parseInt(state.steepness, 10) || 0) / 100;
        return {
            topInset: mid + steep,
            bottomInset: mid - steep,
        };
    }

    function styleOptions(state) {
        return {
            bg: state.bg || DEFAULTS.bg,
            left: state.left || DEFAULTS.left,
            right: state.right || DEFAULTS.right,
            textColor: state.textColor || DEFAULTS.textColor,
            fontStack: FONT_STACKS[state.font] || FONT_STACKS.default,
            align: state.align || DEFAULTS.align,
        };
    }

    // Размер баннера с теми же ограничениями, что и у полей ввода
    function bannerSize(state) {
        return {
            width: Math.max(50, parseInt(state.width, 10) || DEFAULTS.width),
            height: Math.max(50, parseInt(state.height, 10) || DEFAULTS.height),
        };
    }

    // Параметры рендера большого баннера
    function bannerOptions(state) {
        const size = bannerSize(state);
        return Object.assign(styleOptions(state), {
            width: size.width,
            height: size.height,
            text: (state.text || '').toUpperCase(),
            fontSize: parseInt(state.fontSize, 10) || DEFAULTS.fontSize,
            minFontSize: 12,
            fontStep: 2,
            letterSpacing: parseInt(state.letterSpacing, 10) || 0,
            textWidth: 0.86,   // доля ширины канваса, отведённая под текст
            textHeight: 0.8,
            shadowScale: 1,
            ...getInsets(state),
        });
    }

    // Общие параметры квадратной иконки: кегль и интервалы пропорциональны размеру
    function squareOptions(state, label, size, geometry) {
        const spacingPct = Math.min(30, Math.max(0, parseFloat(geometry.spacingPct) || 0));
        const widthPct = Math.min(96, Math.max(40, parseFloat(geometry.widthPct) || geometry.fallbackWidth));
        const insetPct = Math.min(45, Math.max(0, parseFloat(geometry.insetPct) || 0));
        return Object.assign(styleOptions(state), {
            width: size,
            height: size,
            text: (label || '').toUpperCase(),
            fontSize: size,
            minFontSize: size / 9,
            fontStep: size / 36,
            letterSpacing: size * spacingPct / 100,
            textWidth: widthPct / 100,
            textHeight: geometry.textHeight,
            shadowScale: size / 480,
            ...getInsets(state, insetPct / 100),
        });
    }

    // Параметры рендера одной иконки клавиши Stream Deck
    function iconOptions(state, label, size) {
        return squareOptions(state, label, size, {
            spacingPct: state.iconLetterSpacing,
            widthPct: state.iconTextWidth,
            fallbackWidth: DEFAULTS.iconTextWidth,
            insetPct: state.iconInset,
            textHeight: 0.86,
        });
    }

    // Параметры рендера иконки приложения — тот же квадрат, но под свой размер и подпись
    function appIconOptions(state, size) {
        return squareOptions(state, state.appText, size, {
            spacingPct: state.appLetterSpacing,
            widthPct: state.appTextWidth,
            fallbackWidth: DEFAULTS.appTextWidth,
            insetPct: state.appInset,
            textHeight: 0.86,
        });
    }

    // Параметры рендера иконки с учётом состояния клавиши (normal | pressed)
    function iconStateOptions(state, label, size, keyState) {
        const o = iconOptions(state, label, size);
        if (keyState !== 'pressed') return o;

        if (state.iconPressed === 'invert') {
            // Фон становится цветом фигуры, фигуры — цветом фона,
            // а текст берём тот, что читается на новом фоне
            const bg = o.left;
            return Object.assign({}, o, {
                bg: bg,
                left: o.bg,
                right: o.bg,
                textColor: bestTextColor(bg, [o.textColor, o.bg]),
            });
        }

        if (state.iconPressed === 'bright') {
            return Object.assign({}, o, {
                bg: mixColors(o.bg, o.left, 0.35),
                left: lighten(o.left, 0.3),
                right: lighten(o.right, 0.3),
            });
        }

        return o;
    }

    // ---------- Рендер на canvas ----------
    // Отдельный контекст для измерений: нужен SVG-экспорту, создаётся по требованию
    let measureCtx = null;
    function measureContext() {
        if (!measureCtx) {
            measureCtx = document.createElement('canvas').getContext('2d');
        }
        return measureCtx;
    }

    // Подбор кегля: уменьшаем шрифт, пока текст не впишется в отведённую область
    function fitText(tctx, lines, o) {
        const maxTextWidth = o.width * o.textWidth;
        const maxTextHeight = o.height * o.textHeight;

        function measureLine(line, size) {
            tctx.font = `bold ${size}px ${o.fontStack}`;
            let width = 0;
            for (let i = 0; i < line.length; i++) {
                width += tctx.measureText(line[i]).width + (i < line.length - 1 ? o.letterSpacing : 0);
            }
            return width;
        }

        let activeFontSize = o.fontSize;
        while (activeFontSize > o.minFontSize) {
            const lh = activeFontSize * 1.2;
            const totalHeight = lh * lines.length;
            const widestLine = Math.max(...lines.map(l => measureLine(l, activeFontSize)));
            if (widestLine <= maxTextWidth && totalHeight <= maxTextHeight) break;
            activeFontSize -= o.fontStep;
        }

        const lineHeight = activeFontSize * 1.2;
        const totalHeight = lineHeight * lines.length;
        const widestLine = Math.max(...lines.map(l => measureLine(l, activeFontSize)));
        const fits = widestLine <= maxTextWidth && totalHeight <= maxTextHeight;

        return { activeFontSize, lineHeight, totalHeight, fits };
    }

    function drawShapes(tctx, w, h, o) {
        const s = o.shadowScale;
        const topL = w * o.topInset, topR = w * (1 - o.topInset);
        const botL = w * o.bottomInset, botR = w * (1 - o.bottomInset);

        tctx.save();
        tctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        tctx.shadowBlur = 24 * s;
        tctx.shadowOffsetX = 0;
        tctx.shadowOffsetY = 8 * s;
        tctx.fillStyle = o.left;
        tctx.beginPath();
        tctx.moveTo(0, 0);
        tctx.lineTo(topL, 0);
        tctx.lineTo(botL, h);
        tctx.lineTo(0, h);
        tctx.closePath();
        tctx.fill();
        tctx.restore();

        tctx.save();
        tctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
        tctx.shadowBlur = 20 * s;
        tctx.shadowOffsetX = 0;
        tctx.shadowOffsetY = 6 * s;
        tctx.fillStyle = o.right;
        tctx.beginPath();
        tctx.moveTo(w, 0);
        tctx.lineTo(topR, 0);
        tctx.lineTo(botR, h);
        tctx.lineTo(w, h);
        tctx.closePath();
        tctx.fill();
        tctx.restore();
    }

    function drawText(tctx, w, h, o) {
        if (!(o.text || '').trim()) return;

        const lines = o.text.split('\n');
        const fit = fitText(tctx, lines, o);
        const lineHeight = fit.lineHeight;
        const startY = h / 2 - fit.totalHeight / 2 + lineHeight / 2;
        const edge = (1 - o.textWidth) / 2;
        const leftBound = w * edge;
        const rightBound = w * (1 - edge);
        const s = o.shadowScale;

        tctx.save();
        tctx.textAlign = 'center';
        tctx.textBaseline = 'middle';
        tctx.fillStyle = o.textColor;
        tctx.font = `bold ${fit.activeFontSize}px ${o.fontStack}`;
        tctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
        tctx.shadowBlur = 10 * s;
        tctx.shadowOffsetX = 0;
        tctx.shadowOffsetY = 4 * s;

        lines.forEach((line, li) => {
            if (!line) return;
            let totalLineWidth = 0;
            for (let i = 0; i < line.length; i++) {
                totalLineWidth += tctx.measureText(line[i]).width + (i < line.length - 1 ? o.letterSpacing : 0);
            }
            const halfFirst = tctx.measureText(line[0]).width / 2;
            let startPointX;
            if (o.align === 'left') {
                startPointX = leftBound + halfFirst;
            } else if (o.align === 'right') {
                startPointX = rightBound - totalLineWidth + halfFirst;
            } else {
                startPointX = (w - totalLineWidth) / 2 + halfFirst;
            }
            const y = startY + li * lineHeight;
            for (let i = 0; i < line.length; i++) {
                tctx.fillText(line[i], startPointX, y);
                if (i < line.length - 1) {
                    startPointX += tctx.measureText(line[i]).width / 2 + tctx.measureText(line[i + 1]).width / 2 + o.letterSpacing;
                }
            }
        });
        tctx.restore();
    }

    function renderMaterial(targetCanvas, o) {
        const tctx = targetCanvas.getContext('2d');
        const w = targetCanvas.width;
        const h = targetCanvas.height;
        tctx.clearRect(0, 0, w, h);
        tctx.fillStyle = o.bg;
        tctx.fillRect(0, 0, w, h);
        drawShapes(tctx, w, h, o);
        drawText(tctx, w, h, o);
    }

    // Склеивает куски в один массив байт (для контейнеров ICO/ICNS)
    function concatBytes(parts) {
        const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
        let offset = 0;
        parts.forEach(part => { out.set(part, offset); offset += part.length; });
        return out;
    }

    // Рендер opций в PNG-байты (общий путь для паков иконок)
    function renderOptionsPng(options, size) {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        renderMaterial(canvas, options);
        return new Promise(resolve => {
            canvas.toBlob(blob => {
                if (!blob) { resolve(null); return; }
                blob.arrayBuffer().then(buffer => resolve(new Uint8Array(buffer)));
            }, 'image/png');
        });
    }

    // Готовый canvas с одной иконкой (для превью и одиночного скачивания)
    function renderIconCanvas(state, label, size, keyState) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        renderMaterial(c, iconStateOptions(state, label, size, keyState));
        return c;
    }

    // ---------- SVG-экспорт (для доредактирования в Inkscape) ----------
    function buildSVG(o) {
        const w = o.width, h = o.height;
        const s = o.shadowScale;
        const n = v => Number(v.toFixed(2));

        const topL = w * o.topInset, topR = w * (1 - o.topInset);
        const botL = w * o.bottomInset, botR = w * (1 - o.bottomInset);

        let textEls = '';
        if ((o.text || '').trim()) {
            const lines = o.text.split('\n');
            const fit = fitText(measureContext(), lines, o);
            const edge = (1 - o.textWidth) / 2;
            const leftBound = w * edge, rightBound = w * (1 - edge);
            const startY = h / 2 - fit.totalHeight / 2 + fit.lineHeight / 2;

            const anchor = o.align === 'left' ? 'start' : o.align === 'right' ? 'end' : 'middle';
            const xPos = o.align === 'left' ? leftBound : o.align === 'right' ? rightBound : w / 2;

            lines.forEach((line, li) => {
                if (!line) return;
                const y = startY + li * fit.lineHeight;
                const escaped = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                textEls += `<text x="${xPos.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" ` +
                    `dominant-baseline="central" font-family='${o.fontStack}' font-weight="bold" ` +
                    `font-size="${n(fit.activeFontSize)}" letter-spacing="${n(o.letterSpacing)}" fill="${o.textColor}" ` +
                    `filter="url(#textShadow)">${escaped}</text>\n`;
            });
        }

        return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <filter id="shapeShadowL" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="${n(10 * s)}" result="blur"/>
    <feOffset in="blur" dx="0" dy="${n(8 * s)}" result="off"/>
    <feFlood flood-color="#000000" flood-opacity="0.35" result="fl"/>
    <feComposite in="fl" in2="off" operator="in" result="sh"/>
    <feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="shapeShadowR" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="${n(9 * s)}" result="blur"/>
    <feOffset in="blur" dx="0" dy="${n(6 * s)}" result="off"/>
    <feFlood flood-color="#000000" flood-opacity="0.25" result="fl"/>
    <feComposite in="fl" in2="off" operator="in" result="sh"/>
    <feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="textShadow" x="-40%" y="-40%" width="180%" height="180%">
    <feGaussianBlur in="SourceAlpha" stdDeviation="${n(3 * s)}" result="blur"/>
    <feOffset in="blur" dx="0" dy="${n(4 * s)}" result="off"/>
    <feFlood flood-color="#000000" flood-opacity="0.2" result="fl"/>
    <feComposite in="fl" in2="off" operator="in" result="sh"/>
    <feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
</defs>
<rect x="0" y="0" width="${w}" height="${h}" fill="${o.bg}"/>
<polygon points="0,0 ${n(topL)},0 ${n(botL)},${h} 0,${h}" fill="${o.left}" filter="url(#shapeShadowL)"/>
<polygon points="${w},0 ${n(topR)},0 ${n(botR)},${h} ${w},${h}" fill="${o.right}" filter="url(#shapeShadowR)"/>
${textEls}</svg>`;
    }

    // ---------- Имена файлов ----------
    function bannerBaseName(state) {
        return slugify((state.text || '').split('\n')[0]);
    }

    function iconLabels(raw) {
        return (raw || '')
            .split('\n')
            .map(l => l.trim())
            .filter(l => l.length > 0);
    }

    function iconSizePx(state) {
        const size = parseInt(state.iconSize, 10) || DEFAULTS.iconSize;
        return Math.min(512, Math.max(32, size));
    }

    function iconBaseName(label, index) {
        const slug = slugify(label);
        return (slug && slug !== 'banner') ? slug : 'icon_' + (index + 1);
    }

    // Состояния клавиши: 0 — обычное, 1 — нажатое
    function iconStates(pressedMode) {
        const states = [{ state: 'normal', suffix: '', caption: 'обычная' }];
        if (pressedMode !== 'none') {
            states.push({ state: 'pressed', suffix: '_pressed', caption: 'нажата' });
        }
        return states;
    }

    // Подписи с уникальными именами файлов (совпадают с именами в архиве)
    function iconEntries(labels) {
        const usedNames = {};
        return labels.map((label, i) => {
            let name = iconBaseName(label, i);
            if (usedNames[name]) {
                usedNames[name] += 1;
                name = name + '_' + usedNames[name];
            } else {
                usedNames[name] = 1;
            }
            return { label: label, name: name };
        });
    }

    function packFileName(state, format) {
        return 'streamdeck_icons_' + iconSizePx(state) + 'px_' + format + '.zip';
    }

    // Список файлов пака: иконки (состояния × масштабы) + заготовка manifest.json.
    // ZIP собирает вызывающая сторона (в приложении — OseZip.buildZip).
    async function buildIconFiles(state, format) {
        const entries = iconEntries(iconLabels(state.iconLabels));
        if (!entries.length) return [];

        const size = iconSizePx(state);
        const encoder = new TextEncoder();
        const states = iconStates(state.iconPressed);
        // SVG масштабируется без потерь, поэтому @2x имеет смысл только для PNG
        const scales = (format === 'png' && state.iconRetina !== false) ? [1, 2] : [1];
        const files = [];

        for (const entry of entries) {
            for (const st of states) {
                for (const scale of scales) {
                    const px = size * scale;
                    const suffix = st.suffix + (scale > 1 ? '@2x' : '');
                    const o = iconStateOptions(state, entry.label, px, st.state);

                    if (format === 'svg') {
                        files.push({ name: ICON_FOLDER + entry.name + suffix + '.svg', data: encoder.encode(buildSVG(o)) });
                    } else {
                        const data = await renderOptionsPng(o, px);
                        if (!data) continue;
                        files.push({ name: ICON_FOLDER + entry.name + suffix + '.png', data: data });
                    }
                }
            }
        }

        files.push({
            name: 'manifest.json',
            data: encoder.encode(buildManifest(entries, size, states.length > 1)),
        });

        return files;
    }

    // ---------- Заготовка manifest.json для плагина Stream Deck ----------
    // Пути к картинкам указываются без расширения: Stream Deck сам подхватит
    // <имя>.png и <имя>@2x.png (а в новых версиях SDK ещё и <имя>.svg).
    function buildManifest(entries, size, withPressed) {
        const uuidPrefix = 'com.example.ose';
        const usedUuids = {};

        const actions = entries.map((e, i) => {
            let suffix = translit(e.name).replace(/[^a-z0-9]+/gi, '.').replace(/^\.+|\.+$/g, '');
            if (!suffix || /^[0-9]/.test(suffix)) {
                suffix = 'key.' + (suffix || (i + 1));
            }
            if (usedUuids[suffix]) {
                usedUuids[suffix] += 1;
                suffix = suffix + '.' + usedUuids[suffix];
            } else {
                usedUuids[suffix] = 1;
            }

            const states = [{ Image: ICON_FOLDER + e.name, TitleAlignment: 'middle' }];
            if (withPressed) {
                states.push({ Image: ICON_FOLDER + e.name + '_pressed', TitleAlignment: 'middle' });
            }
            return {
                UUID: uuidPrefix + '.' + suffix,
                Name: e.label,
                Tooltip: e.label,
                Icon: ICON_FOLDER + e.name,
                States: states,
            };
        });

        const manifest = {
            SDKVersion: 2,
            Name: 'OSE Stream Deck Icons (заготовка)',
            Version: '1.0.0',
            Author: 'Open Stream Environment',
            Description: 'Черновой манифест, собранный генератором иконок (' + size + 'px). Замените Name, Author, UUID и CodePath на свои значения.',
            Category: 'OSE',
            Icon: ICON_FOLDER + (entries[0] ? entries[0].name : 'icon'),
            CodePath: 'plugin.html',
            PropertyInspectorPath: 'propertyinspector.html',
            Software: { MinimumVersion: '6.0' },
            OS: [
                { Platform: 'windows', MinimumVersion: '10' },
                { Platform: 'mac', MinimumVersion: '10.15' },
            ],
            Actions: actions,
        };

        return JSON.stringify(manifest, null, 2) + '\n';
    }

    // ---------- Иконки приложения: Windows (.ico), macOS (.icns), Linux ----------
    // Размеры и типы элементов собраны по требованиям платформ
    const APP_ICON = {
        windows: [16, 24, 32, 48, 64, 128, 256],
        linux: [16, 24, 32, 48, 64, 128, 256, 512],
        // OSType → размер картинки: icp* — базовые, ic* — те же пиксели для 2x
        macos: [
            { type: 'icp4', size: 16 },
            { type: 'icp5', size: 32 },
            { type: 'ic11', size: 32 },
            { type: 'icp6', size: 64 },
            { type: 'ic12', size: 64 },
            { type: 'ic07', size: 128 },
            { type: 'ic13', size: 256 },
            { type: 'ic08', size: 256 },
            { type: 'ic09', size: 512 },
            { type: 'ic14', size: 512 },
            { type: 'ic10', size: 1024 },
        ],
        base: 1024,   // размер основы для SVG
    };

    // Все размеры пака без повторов — по одному рендеру на размер
    function appIconSizes() {
        const sizes = APP_ICON.windows
            .concat(APP_ICON.linux, APP_ICON.macos.map(item => item.size));
        return Array.from(new Set(sizes)).sort((a, b) => a - b);
    }

    // Имя приложения для файлов: латиница, дефисы
    function appBaseName(state) {
        const name = translit((state.appName || '').trim().toLowerCase())
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        return name || 'ose-banner';
    }

    // ICO (Windows): заголовок, каталог записей, затем PNG-данные каждой иконки
    function buildIco(entries) {
        const directorySize = 6 + entries.length * 16;
        const header = new Uint8Array(directorySize);
        const view = new DataView(header.buffer);
        view.setUint16(0, 0, true);              // reserved
        view.setUint16(2, 1, true);              // type: 1 = иконка
        view.setUint16(4, entries.length, true); // число картинок

        let offset = directorySize;
        entries.forEach((entry, index) => {
            const at = 6 + index * 16;
            const dimension = entry.size >= 256 ? 0 : entry.size;   // 0 означает 256
            header[at] = dimension;
            header[at + 1] = dimension;
            header[at + 2] = 0;                  // палитра не нужна
            header[at + 3] = 0;
            view.setUint16(at + 4, 1, true);     // planes
            view.setUint16(at + 6, 32, true);    // бит на пиксель
            view.setUint32(at + 8, entry.data.length, true);
            view.setUint32(at + 12, offset, true);
            offset += entry.data.length;
        });

        return concatBytes([header].concat(entries.map(entry => entry.data)));
    }

    // ICNS (macOS): сигнатура, общая длина, затем элементы OSType + длина + PNG
    function buildIcns(entries) {
        const encoder = new TextEncoder();
        const parts = [];

        entries.forEach(entry => {
            const header = new Uint8Array(8);
            header.set(encoder.encode(entry.type), 0);
            new DataView(header.buffer).setUint32(4, 8 + entry.data.length, false);  // big-endian
            parts.push(header, entry.data);
        });

        const body = concatBytes(parts);
        const head = new Uint8Array(8);
        head.set(encoder.encode('icns'), 0);
        new DataView(head.buffer).setUint32(4, 8 + body.length, false);

        return concatBytes([head, body]);
    }

    // Ярлык для Linux: имя файла иконки совпадает с appBaseName
    function desktopEntry(state, name) {
        const display = (state.appName || '').trim() || 'OSE Banner';
        return [
            '[Desktop Entry]',
            'Type=Application',
            'Name=' + display,
            'Comment=' + display + ' — иконки в стиле OSE Banner',
            'Exec=' + name,
            'Icon=' + name,
            'Terminal=false',
            'Categories=Graphics;2DGraphics;',
            'StartupWMClass=' + name,
            '',
        ].join('\n');
    }

    // Пояснения внутри архива
    function appIconReadme(state, name) {
        const label = (state.appText || '').trim().toUpperCase();
        return [
            'Набор иконок приложения «' + name + '»',
            label ? 'Подпись на иконке: ' + label : null,
            '',
            'Windows',
            '  windows/' + name + '.ico — многоразмерная иконка (16…256 px):',
            '  подключите её к .exe (rcedit, ресурсы проекта, сборка Tauri/Electron).',
            '',
            'macOS',
            '  macos/' + name + '.icns — набор от 16 до 1024 px.',
            '  Замените им иконку внутри <App>.app/Contents/Resources/',
            '  (файл, на который указывает CFBundleIconFile в Info.plist).',
            '',
            'Linux',
            '  linux/hicolor/<N>x<N>/apps/' + name + '.png → ~/.local/share/icons/hicolor/',
            '  linux/hicolor/scalable/apps/' + name + '.svg → векторная версия',
            '  linux/' + name + '.desktop → ~/.local/share/applications/ (поправьте Name и Exec)',
            '',
            'app.svg — исходник 1024×1024 для правки в Inkscape/Figma.',
            '',
        ].filter(line => line !== null).join('\n');
    }

    // Список файлов пака иконок приложения
    async function buildAppIconFiles(state) {
        const name = appBaseName(state);
        const sizes = appIconSizes();
        const png = {};

        for (const size of sizes) {
            png[size] = await renderOptionsPng(appIconOptions(state, size), size);
        }
        if (sizes.some(size => !png[size])) return [];

        const encoder = new TextEncoder();
        const svg = encoder.encode(buildSVG(appIconOptions(state, APP_ICON.base)));
        const files = [
            { name: 'windows/' + name + '.ico', data: buildIco(APP_ICON.windows.map(size => ({ size: size, data: png[size] }))) },
            { name: 'macos/' + name + '.icns', data: buildIcns(APP_ICON.macos.map(item => ({ type: item.type, data: png[item.size] }))) },
        ];

        APP_ICON.linux.forEach(size => {
            files.push({ name: 'linux/hicolor/' + size + 'x' + size + '/apps/' + name + '.png', data: png[size] });
        });
        files.push({ name: 'linux/hicolor/scalable/apps/' + name + '.svg', data: svg });
        files.push({ name: 'linux/' + name + '.desktop', data: encoder.encode(desktopEntry(state, name)) });
        files.push({ name: 'app.svg', data: svg });
        files.push({ name: 'README.txt', data: encoder.encode(appIconReadme(state, name)) });

        return files;
    }

    function appIconPackName(state) {
        return appBaseName(state) + '-app-icons.zip';
    }

    root.OseBanner = {
        // константы и умолчания
        FONT_STACKS: FONT_STACKS,
        SIZE_PRESETS: SIZE_PRESETS,
        DEFAULTS: DEFAULTS,
        COLOR_SCHEMES: COLOR_SCHEMES,
        ICON_FOLDER: ICON_FOLDER,
        // опции рендера
        getInsets: getInsets,
        styleOptions: styleOptions,
        withScheme: withScheme,
        bannerSize: bannerSize,
        bannerOptions: bannerOptions,
        iconOptions: iconOptions,
        iconStateOptions: iconStateOptions,
        squareOptions: squareOptions,
        appIconOptions: appIconOptions,
        // рендер
        fitText: fitText,
        drawShapes: drawShapes,
        drawText: drawText,
        renderMaterial: renderMaterial,
        renderIconCanvas: renderIconCanvas,
        measureContext: measureContext,
        // экспорт
        buildSVG: buildSVG,
        buildIconFiles: buildIconFiles,
        buildManifest: buildManifest,
        buildAppIconFiles: buildAppIconFiles,
        // имена и состояния
        slugify: slugify,
        translit: translit,
        bannerBaseName: bannerBaseName,
        iconLabels: iconLabels,
        iconSizePx: iconSizePx,
        iconBaseName: iconBaseName,
        iconStates: iconStates,
        iconEntries: iconEntries,
        packFileName: packFileName,
        appBaseName: appBaseName,
        appIconSizes: appIconSizes,
        appIconPackName: appIconPackName,
        buildIco: buildIco,
        buildIcns: buildIcns,
        desktopEntry: desktopEntry,
        appIconReadme: appIconReadme,
        APP_ICON: APP_ICON,
        // цвета
        hexToRgb: hexToRgb,
        rgbToHex: rgbToHex,
        lighten: lighten,
        mixColors: mixColors,
        luminance: luminance,
        contrastRatio: contrastRatio,
    };
})(typeof window !== 'undefined' ? window : globalThis);
