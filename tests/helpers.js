'use strict';

/**
 * Общий стенд для тестов: поддельные canvas, DOM и localStorage.
 *
 * Метрики шрифта в makeCtx() линейны по кеглю — это делает проверки кегля и
 * раскладки воспроизводимыми без реального шрифта (в браузере цифры те же
 * при том же шрифте, но зависят от установленных гарнитур).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

// ---------- отчёт ----------
let passed = 0;
const failed = [];

function section(title) {
    console.log('\n' + title);
}

function check(name, ok, extra) {
    if (ok) {
        passed += 1;
        console.log('  OK    ' + name);
    } else {
        failed.push(name);
        console.log('  FAIL  ' + name + (extra !== undefined ? '  → ' + extra : ''));
    }
}

function summary() {
    console.log('');
    if (failed.length) {
        console.log('ПРОВАЛЕНО ' + failed.length + ' из ' + (passed + failed.length) + ':');
        failed.forEach(name => console.log('  - ' + name));
    } else {
        console.log('Все проверки пройдены: ' + passed);
    }
    return failed.length;
}

// ---------- чтение исходников приложения ----------
function source(name) {
    return fs.readFileSync(path.join(ROOT, name), 'utf8');
}

// ---------- поддельный 2D-контекст ----------
const CHAR_FACTORS = {
    M: 0.92, I: 0.3, C: 0.72, A: 0.72, S: 0.66, E: 0.62, ' ': 0.3, '1': 0.6, K: 0.72,
};

function makeCtx() {
    const round = v => Math.round(v * 100) / 100;
    return {
        font: '', fillStyle: '', textAlign: '', textBaseline: '',
        shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
        calls: [],
        save() { this.calls.push(['save']); },
        restore() { this.calls.push(['restore']); },
        beginPath() { this.calls.push(['beginPath']); },
        closePath() { this.calls.push(['closePath']); },
        moveTo(x, y) { this.calls.push(['moveTo', round(x), round(y)]); },
        lineTo(x, y) { this.calls.push(['lineTo', round(x), round(y)]); },
        fill() { this.calls.push(['fill', this.fillStyle]); },
        fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h, this.fillStyle]); },
        clearRect(x, y, w, h) { this.calls.push(['clearRect', x, y, w, h]); },
        fillText(text, x, y) { this.calls.push(['fillText', text, round(x), round(y), this.font]); },
        measureText(ch) {
            const m = /([\d.]+)px/.exec(this.font);
            const px = m ? parseFloat(m[1]) : 1;
            return { width: px * (CHAR_FACTORS[ch] !== undefined ? CHAR_FACTORS[ch] : 0.7) };
        },
    };
}

// ---------- поддельный Blob: склеивает части, как настоящий ----------
class FakeBlob {
    constructor(parts, options) {
        this.parts = parts || [];
        this.type = options && options.type;
    }

    async arrayBuffer() {
        const size = part => (part.byteLength !== undefined ? part.byteLength : part.length);
        const out = new Uint8Array(this.parts.reduce((sum, part) => sum + size(part), 0));
        let offset = 0;
        for (const part of this.parts) {
            const view = part instanceof ArrayBuffer
                ? new Uint8Array(part)
                : new Uint8Array(part.buffer, part.byteOffset, part.length);
            out.set(view, offset);
            offset += view.length;
        }
        return out.buffer;
    }

    async text() {
        return Buffer.from(await this.arrayBuffer()).toString('utf8');
    }
}

// Минимальный «PNG»: сигнатура и IHDR с настоящими размерами —
// так тесты могут сверить картинку с записью контейнера (ICO/ICNS)
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function fakePng(width) {
    const data = new Uint8Array(24 + Math.max(8, width));
    data.set(PNG_SIGNATURE, 0);
    const view = new DataView(data.buffer);
    view.setUint32(8, 13, false);              // длина IHDR
    data.set([0x49, 0x48, 0x44, 0x52], 12);    // 'IHDR'
    view.setUint32(16, width, false);           // ширина
    view.setUint32(20, width, false);           // высота
    return data;
}

function isPng(data) {
    return PNG_SIGNATURE.every((byte, index) => data[index] === byte);
}

function pngSize(data) {
    return new DataView(data.buffer, data.byteOffset).getUint32(16, false);
}

// Разбор архива, собранного OseZip: возвращает [{ name, data }]
function filesFromZip(blob) {
    const parts = blob.parts;
    const files = [];
    let i = 0;
    while (i < parts.length &&
           parts[i] instanceof Uint8Array &&
           parts[i].length >= 4 &&
           new DataView(parts[i].buffer, parts[i].byteOffset).getUint32(0, true) === 0x04034b50) {
        const local = parts[i];
        const nameLength = new DataView(local.buffer, local.byteOffset).getUint16(26, true);
        files.push({
            name: Buffer.from(local.subarray(30, 30 + nameLength)).toString('utf8'),
            data: Buffer.from(parts[i + 1]),
        });
        i += 2;
    }
    return files;
}

// ---------- поддельные элементы и document ----------
function classListStub() {
    const classes = new Set();
    return {
        add: name => classes.add(name),
        remove: name => classes.delete(name),
        contains: name => classes.has(name),
        toggle(name, force) {
            const on = force === undefined ? !classes.has(name) : !!force;
            if (on) classes.add(name); else classes.delete(name);
            return on;
        },
        _classes: classes,
    };
}

function makeElement(id) {
    const el = {
        id: id, value: '', checked: false, hidden: false, disabled: false,
        textContent: '', className: '', title: '', style: {}, dataset: {},
        children: [], handlers: {}, classList: classListStub(),
        addEventListener(type, handler) {
            (this.handlers[type] = this.handlers[type] || []).push(handler);
        },
        dispatch(type) {
            (this.handlers[type] || []).forEach(handler => handler({ type: type }));
        },
        click() { this.dispatch('click'); },
        appendChild(child) { this.children.push(child); return child; },
        focus() {},
        getContext() { return this._ctx || (this._ctx = makeCtx()); },
        toDataURL() { return 'data:image/png;base64,AAAA'; },
        toBlob(callback) { callback(new FakeBlob([fakePng(this.width || 1).buffer])); },
    };

    // как в настоящем DOM: присвоение innerHTML заменяет содержимое
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
        get() { return html; },
        set(value) { html = String(value); el.children.length = 0; },
    });

    return el;
}

function makeDocument(selectors, values) {
    const cache = {};
    return {
        getElementById(id) {
            if (!cache[id]) {
                const el = makeElement(id);
                // стартовые значения полей, как в разметке index.html
                if (values && values[id] !== undefined) {
                    if (typeof values[id] === 'boolean') el.checked = values[id];
                    else el.value = String(values[id]);
                }
                cache[id] = el;
            }
            return cache[id];
        },
        createElement() { return makeElement(null); },
        querySelectorAll(selector) { return (selectors && selectors[selector]) || []; },
        _cache: cache,
    };
}

function makeStorage(initial) {
    const data = Object.assign({}, initial);
    return {
        getItem: key => (key in data ? data[key] : null),
        setItem: (key, value) => { data[key] = String(value); },
        removeItem: key => { delete data[key]; },
        _data: data,
    };
}

function makeUrl() {
    const created = [];
    return {
        created: created,
        createObjectURL(blob) { created.push(blob); return 'blob:fake'; },
        revokeObjectURL() {},
    };
}

// ---------- загрузка браузерных скриптов в песочницу ----------
function loadScript(name, shadow) {
    const sandbox = { window: {} };
    const args = Object.assign({}, shadow);
    const names = ['window'].concat(Object.keys(args));
    const values = [sandbox.window].concat(Object.values(args));
    new Function(names.join(','), source(name)).apply(null, values);
    return sandbox.window;
}

function loadCore(documentStub) {
    return loadScript('ose-banner.js', { document: documentStub, Blob: FakeBlob }).OseBanner;
}

function loadZip() {
    return loadScript('ose-zip.js', { Blob: FakeBlob }).OseZip;
}

// Умолчания ядра берём из отдельного экземпляра модуля: он нужен,
// чтобы заполнить поля так же, как это делает разметка index.html
const DEFAULTS = loadCore(makeDocument()).DEFAULTS;

function markupValues() {
    return {
        bannerText: DEFAULTS.text,
        bannerWidth: DEFAULTS.width,
        bannerHeight: DEFAULTS.height,
        colorBg: DEFAULTS.bg,
        colorLeft: DEFAULTS.left,
        colorRight: DEFAULTS.right,
        colorText: DEFAULTS.textColor,
        fontSize: DEFAULTS.fontSize,
        letterSpacing: DEFAULTS.letterSpacing,
        fontChoice: DEFAULTS.font,
        steepness: DEFAULTS.steepness,
        iconLabels: DEFAULTS.iconLabels,
        iconSizePx: DEFAULTS.iconSize,
        iconLetterSpacing: DEFAULTS.iconLetterSpacing,
        iconTextWidth: DEFAULTS.iconTextWidth,
        iconInset: DEFAULTS.iconInset,
        iconPressed: DEFAULTS.iconPressed,
        iconRetina: DEFAULTS.iconRetina,
        appText: DEFAULTS.appText,
        appName: DEFAULTS.appName,
        appLetterSpacing: DEFAULTS.appLetterSpacing,
        appTextWidth: DEFAULTS.appTextWidth,
        appInset: DEFAULTS.appInset,
    };
}

// Поднять приложение (app.js) на поддельном DOM
function bootApp(options) {
    options = options || {};
    const documentStub = options.document ||
        makeDocument(options.selectors, options.values || markupValues());
    const storage = options.storage || makeStorage();
    const url = makeUrl();
    const OseBanner = loadCore(documentStub);
    const OseZip = loadZip();

    loadScript('app.js', {
        document: documentStub,
        localStorage: storage,
        OseBanner: OseBanner,
        OseZip: OseZip,
        Blob: FakeBlob,
        URL: url,
    });

    return {
        document: documentStub,
        storage: storage,
        url: url,
        OseBanner: OseBanner,
        OseZip: OseZip,
        el: id => documentStub.getElementById(id),
    };
}

module.exports = {
    section, check, summary,
    source,
    makeCtx, FakeBlob, filesFromZip, fakePng, isPng, pngSize,
    makeElement, makeDocument, makeStorage, makeUrl, markupValues,
    loadScript, loadCore, loadZip, bootApp,
};
