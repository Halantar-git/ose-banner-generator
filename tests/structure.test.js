'use strict';

/**
 * Тесты структуры проекта: связность разметки, стилей и скриптов.
 * Ловят переименованный id, забытый класс в CSS и обход ядром границ интерфейса.
 */

const h = require('./helpers');
const { check, section } = h;

function run() {
    section('Структура проекта');

    const html = h.source('index.html');
    const css = h.source('styles.css');
    const app = h.source('app.js');
    const core = h.source('ose-banner.js');

    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
    const refs = new Set([...app.matchAll(/getElementById\('([^']+)'\)/g)].map(m => m[1]));
    const missing = [...refs].filter(id => !ids.has(id));
    check('все id из app.js есть в разметке', missing.length === 0, missing.join(', '));

    check('разметка без инлайн-кода', !html.includes('<style>') && !/<script>/.test(html));
    check('заголовок страницы без чернового названия',
        /<title>OSE Banner/.test(html) && !/Boosty Banner Project Name/.test(html));
    check('у страницы есть шапка с названием',
        /<header class="app-header">/.test(html) && html.includes('class="app-title"'));
    check('стили подключены файлом', html.includes('<link rel="stylesheet" href="styles.css">'));
    check('скрипты подключены в порядке zip → ядро → интерфейс',
        html.indexOf('ose-zip.js') < html.indexOf('ose-banner.js') &&
        html.indexOf('ose-banner.js') < html.indexOf('app.js'));

    const open = (html.match(/<div\b/g) || []).length;
    const close = (html.match(/<\/div>/g) || []).length;
    check('теги div сбалансированы', open === close, open + '/' + close);

    const usedCore = new Set([...app.matchAll(/OseBanner\.([A-Za-z_]+)/g)].map(m => m[1]));
    const exportsBlock = core.slice(core.indexOf('root.OseBanner = {'));
    const notExported = [...usedCore].filter(name => !new RegExp('\\b' + name + '\\s*:').test(exportsBlock));
    check('интерфейс вызывает только экспортированное API ядра', notExported.length === 0, notExported.join(', '));
    check('архив собирается через OseZip', /OseZip\.buildZip\(/.test(app));
    check('ядро не ищет элементы разметки', !/getElementById/.test(core));

    ['icon-cell', 'icon-name', 'icon-states', 'icon-state', 'icon-state-warn',
     'app-icon-preview', 'app-icon-size', 'app-header', 'app-title', 'app-subtitle'].forEach(name => {
        check('в стилях есть класс .' + name, css.includes('.' + name));
    });
    check('в стилях есть правило для заблокированных кнопок', css.includes('button:disabled'));

    // Разметка и умолчания ядра не должны разъезжаться
    const markupChecked = /id="iconRetina" checked/.test(html);
    check('чекбокс @2x включён в разметке', markupChecked);
    check('кнопка удаления схемы изначально заблокирована',
        /id="deleteSchemeBtn"[^>]*disabled/.test(html));
}

module.exports = { run };
