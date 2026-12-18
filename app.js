/**
 * OSE Banner — интерфейс редактора: режимы «Баннер» и «Иконки Stream Deck»,
 * превью, пресеты в localStorage и скачивание файлов.
 * Вся графика и раскладка файлов — в OseBanner, упаковка в архив — в OseZip.
 */
(function () {
    'use strict';

    const DEFAULTS = OseBanner.DEFAULTS;
    const SIZE_PRESETS = OseBanner.SIZE_PRESETS;

    const canvas = document.getElementById('bannerCanvas');
    const MAX_DISPLAY_WIDTH = 960;
    const STORAGE_KEY = 'ose_banner_presets';
    const SCHEME_STORAGE_KEY = 'ose_banner_schemes';
    const SCHEME_PREFIX = 'my:';

    const els = {
        text: document.getElementById('bannerText'),
        width: document.getElementById('bannerWidth'),
        height: document.getElementById('bannerHeight'),
        bg: document.getElementById('colorBg'),
        left: document.getElementById('colorLeft'),
        right: document.getElementById('colorRight'),
        textColor: document.getElementById('colorText'),
        fontSize: document.getElementById('fontSize'),
        letterSpacing: document.getElementById('letterSpacing'),
        font: document.getElementById('fontChoice'),
        steepness: document.getElementById('steepness'),
        sizePreset: document.getElementById('sizePreset'),
        iconLabels: document.getElementById('iconLabels'),
        iconSize: document.getElementById('iconSizePx'),
        iconPreset: document.getElementById('iconPreset'),
        iconLetterSpacing: document.getElementById('iconLetterSpacing'),
        iconTextWidth: document.getElementById('iconTextWidth'),
        iconInset: document.getElementById('iconInset'),
        iconPressed: document.getElementById('iconPressed'),
        iconRetina: document.getElementById('iconRetina'),
        appText: document.getElementById('appText'),
        appName: document.getElementById('appName'),
        appLetterSpacing: document.getElementById('appLetterSpacing'),
        appTextWidth: document.getElementById('appTextWidth'),
        appInset: document.getElementById('appInset'),
    };

    let currentAlign = DEFAULTS.align;
    let currentMode = 'banner';
    const alignButtons = document.querySelectorAll('.align-btn');

    // ---------- Состояние редактора ----------
    // Один и тот же объект используется для рендера и для сохранения в пресеты
    function currentState() {
        return {
            text: els.text.value,
            width: els.width.value,
            height: els.height.value,
            bg: els.bg.value,
            left: els.left.value,
            right: els.right.value,
            textColor: els.textColor.value,
            fontSize: els.fontSize.value,
            letterSpacing: els.letterSpacing.value,
            font: els.font.value,
            steepness: els.steepness.value,
            align: currentAlign,
            iconLabels: els.iconLabels.value,
            iconSize: els.iconSize.value,
            iconLetterSpacing: els.iconLetterSpacing.value,
            iconTextWidth: els.iconTextWidth.value,
            iconInset: els.iconInset.value,
            iconPressed: els.iconPressed.value,
            iconRetina: els.iconRetina.checked,
            appText: els.appText.value,
            appName: els.appName.value,
            appLetterSpacing: els.appLetterSpacing.value,
            appTextWidth: els.appTextWidth.value,
            appInset: els.appInset.value,
        };
    }

    function applyState(s) {
        els.text.value = s.text;
        els.width.value = s.width;
        els.height.value = s.height;
        els.bg.value = s.bg;
        els.left.value = s.left;
        els.right.value = s.right;
        els.textColor.value = s.textColor;
        els.fontSize.value = s.fontSize;
        els.letterSpacing.value = s.letterSpacing;
        els.font.value = s.font;
        els.steepness.value = s.steepness;
        document.getElementById('steepnessValue').textContent = s.steepness + '%';
        currentAlign = s.align || 'center';
        alignButtons.forEach(b => b.classList.toggle('active', b.dataset.align === currentAlign));
        // Пресеты, сохранённые до появления режима иконок, не содержат этих полей
        if (s.iconLabels !== undefined) els.iconLabels.value = s.iconLabels;
        if (s.iconSize !== undefined) els.iconSize.value = s.iconSize;
        if (s.iconLetterSpacing !== undefined) els.iconLetterSpacing.value = s.iconLetterSpacing;
        if (s.iconTextWidth !== undefined) els.iconTextWidth.value = s.iconTextWidth;
        if (s.iconInset !== undefined) els.iconInset.value = s.iconInset;
        if (s.iconPressed !== undefined) els.iconPressed.value = s.iconPressed;
        if (s.iconRetina !== undefined) els.iconRetina.checked = s.iconRetina;
        if (s.appText !== undefined) els.appText.value = s.appText;
        if (s.appName !== undefined) els.appName.value = s.appName;
        if (s.appLetterSpacing !== undefined) els.appLetterSpacing.value = s.appLetterSpacing;
        if (s.appTextWidth !== undefined) els.appTextWidth.value = s.appTextWidth;
        if (s.appInset !== undefined) els.appInset.value = s.appInset;
        syncSchemeSelection();
        renderActive();
    }

    // ---------- Рендер баннера ----------
    function resizeCanvas() {
        const size = OseBanner.bannerSize(currentState());
        canvas.width = size.width;
        canvas.height = size.height;
        const displayWidth = Math.min(MAX_DISPLAY_WIDTH, size.width);
        canvas.style.width = displayWidth + 'px';
        canvas.style.height = (displayWidth * (size.height / size.width)) + 'px';
    }

    function generateMaterialBanner() {
        resizeCanvas();
        OseBanner.renderMaterial(canvas, OseBanner.bannerOptions(currentState()));
    }

    // ---------- Превью иконок ----------
    function renderIconPreview() {
        const state = currentState();
        const grid = document.getElementById('iconGrid');
        const labels = OseBanner.iconLabels(state.iconLabels);
        const size = OseBanner.iconSizePx(state);
        const previewPx = Math.min(size, 96);
        const states = OseBanner.iconStates(state.iconPressed);
        grid.innerHTML = '';

        if (!labels.length) {
            const empty = document.createElement('div');
            empty.className = 'info';
            empty.textContent = 'Введите хотя бы одну подпись — каждая строка станет отдельной иконкой';
            grid.appendChild(empty);
            return;
        }

        labels.forEach((label, i) => {
            const cell = document.createElement('div');
            cell.className = 'icon-cell';

            const name = document.createElement('span');
            name.className = 'icon-name';
            name.textContent = label;
            cell.appendChild(name);

            const row = document.createElement('div');
            row.className = 'icon-states';

            states.forEach(st => {
                const box = document.createElement('div');
                box.className = 'icon-state';

                const c = document.createElement('canvas');
                c.width = size;
                c.height = size;
                c.style.width = previewPx + 'px';
                c.style.height = previewPx + 'px';

                const o = OseBanner.iconStateOptions(state, label, size, st.state);
                const fits = OseBanner.fitText(c.getContext('2d'), o.text.split('\n'), o).fits;
                OseBanner.renderMaterial(c, o);

                box.title = fits
                    ? 'Скачать PNG (' + st.caption + '): ' + label
                    : 'Текст не помещается: сократите подпись, уменьшите межбуквенный интервал или увеличьте ширину текста';
                if (!fits) box.classList.add('icon-state-warn');

                box.appendChild(c);
                if (states.length > 1) {
                    const caption = document.createElement('span');
                    caption.textContent = st.caption;
                    box.appendChild(caption);
                }
                box.addEventListener('click', () => downloadIconPng(label, i, st));
                row.appendChild(box);
            });

            cell.appendChild(row);
            grid.appendChild(cell);
        });
    }

    // ---------- Превью иконки приложения ----------
    const APP_ICON_PREVIEW_SIZE = 512;
    const APP_ICON_PREVIEW_STRIP = [16, 32, 64];

    function renderAppIconPreview() {
        const state = currentState();

        const big = document.getElementById('appIconCanvas');
        big.width = APP_ICON_PREVIEW_SIZE;
        big.height = APP_ICON_PREVIEW_SIZE;
        OseBanner.renderMaterial(big, OseBanner.appIconOptions(state, APP_ICON_PREVIEW_SIZE));

        // Мелкие размеры — чтобы видеть, читается ли иконка в панели задач и в доке
        const strip = document.getElementById('appIconSizes');
        strip.innerHTML = '';
        APP_ICON_PREVIEW_STRIP.forEach(size => {
            const box = document.createElement('div');
            box.className = 'app-icon-size';

            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            c.style.width = size + 'px';
            c.style.height = size + 'px';
            OseBanner.renderMaterial(c, OseBanner.appIconOptions(state, size));

            const caption = document.createElement('span');
            caption.textContent = size + ' px';

            box.appendChild(c);
            box.appendChild(caption);
            strip.appendChild(box);
        });
    }

    // ---------- Скачивание ----------
    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = filename;
        link.href = url;
        link.click();
        URL.revokeObjectURL(url);
    }

    function downloadBanner() {
        const state = currentState();
        const link = document.createElement('a');
        link.download = OseBanner.bannerBaseName(state) + '.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
    }

    function downloadSVG() {
        const state = currentState();
        const svg = OseBanner.buildSVG(OseBanner.bannerOptions(state));
        downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), OseBanner.bannerBaseName(state) + '.svg');
    }

    function downloadIconPng(label, index, stateInfo) {
        const state = currentState();
        const st = stateInfo || { state: 'normal', suffix: '' };
        const tmp = OseBanner.renderIconCanvas(state, label, OseBanner.iconSizePx(state), st.state);
        const link = document.createElement('a');
        link.download = OseBanner.iconBaseName(label, index) + st.suffix + '.png';
        link.href = tmp.toDataURL('image/png');
        link.click();
    }

    async function downloadIconsZip(format) {
        const state = currentState();
        const files = await OseBanner.buildIconFiles(state, format);
        if (!files.length) return;
        downloadBlob(OseZip.buildZip(files), OseBanner.packFileName(state, format));
    }

    async function downloadAppIconPack() {
        const state = currentState();
        const files = await OseBanner.buildAppIconFiles(state);
        if (!files.length) return;
        downloadBlob(OseZip.buildZip(files), OseBanner.appIconPackName(state));
    }

    // ---------- Сброс к настройкам по умолчанию ----------
    function resetAppIconFields() {
        els.appText.value = DEFAULTS.appText;
        els.appName.value = DEFAULTS.appName;
        els.appLetterSpacing.value = DEFAULTS.appLetterSpacing;
        els.appTextWidth.value = DEFAULTS.appTextWidth;
        els.appInset.value = DEFAULTS.appInset;
    }

    function resetIconFields() {
        els.iconLabels.value = DEFAULTS.iconLabels;
        els.iconSize.value = DEFAULTS.iconSize;
        els.iconLetterSpacing.value = DEFAULTS.iconLetterSpacing;
        els.iconTextWidth.value = DEFAULTS.iconTextWidth;
        els.iconInset.value = DEFAULTS.iconInset;
        els.iconPressed.value = DEFAULTS.iconPressed;
        els.iconRetina.checked = DEFAULTS.iconRetina;
        els.iconPreset.value = '';
    }

    function resetAll() {
        els.text.value = DEFAULTS.text;
        els.width.value = DEFAULTS.width;
        els.height.value = DEFAULTS.height;
        els.bg.value = DEFAULTS.bg;
        els.left.value = DEFAULTS.left;
        els.right.value = DEFAULTS.right;
        els.textColor.value = DEFAULTS.textColor;
        els.fontSize.value = DEFAULTS.fontSize;
        els.letterSpacing.value = DEFAULTS.letterSpacing;
        els.font.value = DEFAULTS.font;
        els.steepness.value = DEFAULTS.steepness;
        els.sizePreset.value = '';
        document.getElementById('steepnessValue').textContent = DEFAULTS.steepness + '%';
        currentAlign = DEFAULTS.align;
        alignButtons.forEach(b => b.classList.toggle('active', b.dataset.align === DEFAULTS.align));
        resetIconFields();
        resetAppIconFields();
        syncSchemeSelection();
        renderActive();
    }

    // ---------- Переключение режимов: баннер / иконки / иконка приложения ----------
    const MODES = ['banner', 'icons', 'appicon'];

    function renderActive() {
        if (currentMode === 'icons') {
            renderIconPreview();
        } else if (currentMode === 'appicon') {
            renderAppIconPreview();
        } else {
            generateMaterialBanner();
        }
    }

    function setMode(mode) {
        currentMode = MODES.indexOf(mode) >= 0 ? mode : 'banner';
        const showBanner = currentMode === 'banner';
        const showIcons = currentMode === 'icons';
        const showAppIcon = currentMode === 'appicon';

        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === currentMode);
        });
        document.getElementById('bannerTop').hidden = !showBanner;
        document.getElementById('bannerBottom').hidden = !showBanner;
        document.getElementById('iconTop').hidden = !showIcons;
        document.getElementById('iconBottom').hidden = !showIcons;
        document.getElementById('appIconTop').hidden = !showAppIcon;
        document.getElementById('appIconBottom').hidden = !showAppIcon;
        canvas.hidden = !showBanner;
        document.getElementById('bannerInfo').hidden = !showBanner;
        document.getElementById('iconPreview').hidden = !showIcons;
        document.getElementById('appIconPreview').hidden = !showAppIcon;

        renderActive();
    }

    // ---------- Свои пресеты в localStorage ----------
    function loadPresetsFromStorage() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        } catch (e) {
            return {};
        }
    }

    function refreshPresetSelect() {
        const presets = loadPresetsFromStorage();
        const select = document.getElementById('presetSelect');
        select.innerHTML = '<option value="">— сохранённые пресеты —</option>';
        Object.keys(presets).forEach(name => {
            const opt = document.createElement('option');
            opt.value = name;
            opt.textContent = name;
            select.appendChild(opt);
        });
    }

    // ---------- Цветовые схемы ----------
    function loadSchemesFromStorage() {
        try {
            return JSON.parse(localStorage.getItem(SCHEME_STORAGE_KEY) || '{}');
        } catch (e) {
            return {};
        }
    }

    function currentColors() {
        return {
            bg: els.bg.value,
            left: els.left.value,
            right: els.right.value,
            textColor: els.textColor.value,
        };
    }

    // Готовые схемы из ядра + свои, сохранённые в браузере
    function allSchemes() {
        const list = Object.keys(OseBanner.COLOR_SCHEMES).map(key => ({
            value: key,
            label: OseBanner.COLOR_SCHEMES[key].label,
            colors: OseBanner.COLOR_SCHEMES[key].colors,
            custom: false,
        }));
        const custom = loadSchemesFromStorage();
        Object.keys(custom).forEach(name => {
            list.push({ value: SCHEME_PREFIX + name, label: name, colors: custom[name], custom: true });
        });
        return list;
    }

    function isCustomSchemeValue(value) {
        return (value || '').indexOf(SCHEME_PREFIX) === 0;
    }

    function colorsEqual(a, b) {
        return ['bg', 'left', 'right', 'textColor'].every(key =>
            String(a[key] || '').toLowerCase() === String(b[key] || '').toLowerCase());
    }

    // Какая схема сейчас активна: пусто, если цвета правили вручную
    function findSchemeValue() {
        const colors = currentColors();
        const match = allSchemes().find(s => colorsEqual(s.colors, colors));
        return match ? match.value : '';
    }

    function updateSchemeButtons() {
        const select = document.getElementById('schemeSelect');
        document.getElementById('deleteSchemeBtn').disabled = !isCustomSchemeValue(select.value);
    }

    function syncSchemeSelection() {
        document.getElementById('schemeSelect').value = findSchemeValue();
        updateSchemeButtons();
    }

    function refreshSchemeSelect() {
        const builtinGroup = document.getElementById('schemeBuiltinGroup');
        const customGroup = document.getElementById('schemeCustomGroup');
        builtinGroup.innerHTML = '';
        customGroup.innerHTML = '';

        let customCount = 0;
        allSchemes().forEach(s => {
            const opt = document.createElement('option');
            opt.value = s.value;
            opt.textContent = s.label;
            if (s.custom) {
                customCount++;
                customGroup.appendChild(opt);
            } else {
                builtinGroup.appendChild(opt);
            }
        });

        customGroup.hidden = customCount === 0;
        syncSchemeSelection();
    }

    function applyColors(colors) {
        els.bg.value = colors.bg;
        els.left.value = colors.left;
        els.right.value = colors.right;
        els.textColor.value = colors.textColor;
    }

    document.getElementById('schemeSelect').addEventListener('change', () => {
        const select = document.getElementById('schemeSelect');
        const scheme = allSchemes().find(s => s.value === select.value);
        if (scheme) {
            applyColors(scheme.colors);
            renderActive();
        }
        updateSchemeButtons();
    });

    document.getElementById('saveSchemeBtn').addEventListener('click', () => {
        const nameInput = document.getElementById('schemeName');
        const name = (nameInput.value || '').trim();
        if (!name) { nameInput.focus(); return; }
        const schemes = loadSchemesFromStorage();
        schemes[name] = currentColors();
        localStorage.setItem(SCHEME_STORAGE_KEY, JSON.stringify(schemes));
        nameInput.value = '';
        refreshSchemeSelect();
        document.getElementById('schemeSelect').value = SCHEME_PREFIX + name;
        updateSchemeButtons();
    });

    document.getElementById('deleteSchemeBtn').addEventListener('click', () => {
        const select = document.getElementById('schemeSelect');
        if (!isCustomSchemeValue(select.value)) return;
        const name = select.value.slice(SCHEME_PREFIX.length);
        const schemes = loadSchemesFromStorage();
        delete schemes[name];
        localStorage.setItem(SCHEME_STORAGE_KEY, JSON.stringify(schemes));
        refreshSchemeSelect();
    });

    // ---------- Выравнивание ----------
    alignButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            currentAlign = btn.dataset.align;
            alignButtons.forEach(b => b.classList.toggle('active', b === btn));
            renderActive();
        });
    });

    // ---------- Слайдер наклона: показываем значение ----------
    els.steepness.addEventListener('input', () => {
        document.getElementById('steepnessValue').textContent = els.steepness.value + '%';
        renderActive();
    });

    // ---------- Пресеты размера ----------
    els.sizePreset.addEventListener('change', () => {
        const p = SIZE_PRESETS[els.sizePreset.value];
        if (p) {
            els.width.value = p.w;
            els.height.value = p.h;
            renderActive();
        }
    });

    els.iconPreset.addEventListener('change', () => {
        const size = parseInt(els.iconPreset.value, 10);
        if (size) {
            els.iconSize.value = size;
            renderActive();
        }
    });

    // ---------- Работа с пресетами ----------
    document.getElementById('savePresetBtn').addEventListener('click', () => {
        const nameInput = document.getElementById('presetName');
        const name = (nameInput.value || '').trim();
        if (!name) { nameInput.focus(); return; }
        const presets = loadPresetsFromStorage();
        presets[name] = currentState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
        nameInput.value = '';
        refreshPresetSelect();
        document.getElementById('presetSelect').value = name;
    });

    document.getElementById('loadPresetBtn').addEventListener('click', () => {
        const select = document.getElementById('presetSelect');
        const presets = loadPresetsFromStorage();
        if (select.value && presets[select.value]) {
            applyState(presets[select.value]);
        }
    });

    document.getElementById('deletePresetBtn').addEventListener('click', () => {
        const select = document.getElementById('presetSelect');
        if (!select.value) return;
        const presets = loadPresetsFromStorage();
        delete presets[select.value];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
        refreshPresetSelect();
    });

    // ---------- Слушатели и первичный рендер ----------
    [els.text, els.width, els.height, els.fontSize, els.letterSpacing, els.font].forEach(el => {
        el.addEventListener('input', renderActive);
    });

    // Ручная правка любого цвета означает, что выбранная схема больше не действует
    [els.bg, els.left, els.right, els.textColor].forEach(el => {
        el.addEventListener('input', () => {
            syncSchemeSelection();
            renderActive();
        });
    });

    [els.iconLabels, els.iconSize, els.iconLetterSpacing, els.iconTextWidth, els.iconInset].forEach(el => {
        el.addEventListener('input', renderActive);
    });

    [els.appText, els.appName, els.appLetterSpacing, els.appTextWidth, els.appInset].forEach(el => {
        el.addEventListener('input', renderActive);
    });

    els.iconPressed.addEventListener('change', renderActive);
    els.iconRetina.addEventListener('change', renderActive);

    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });

    canvas.addEventListener('click', downloadBanner);
    document.getElementById('downloadBtn').addEventListener('click', downloadBanner);
    document.getElementById('downloadSvgBtn').addEventListener('click', downloadSVG);
    document.getElementById('resetBtn').addEventListener('click', resetAll);
    document.getElementById('resetIconsBtn').addEventListener('click', () => {
        resetIconFields();
        renderActive();
    });
    document.getElementById('downloadIconsPngBtn').addEventListener('click', () => downloadIconsZip('png'));
    document.getElementById('downloadIconsSvgBtn').addEventListener('click', () => downloadIconsZip('svg'));
    document.getElementById('resetAppIconBtn').addEventListener('click', () => {
        resetAppIconFields();
        renderActive();
    });
    document.getElementById('downloadAppIconsBtn').addEventListener('click', downloadAppIconPack);

    // Стартовые цвета берём из умолчаний ядра, а не из разметки:
    // так схема по умолчанию и поля ввода не разъезжаются
    applyColors(DEFAULTS);
    refreshSchemeSelect();
    refreshPresetSelect();
    setMode('banner');
})();
