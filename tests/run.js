'use strict';

/**
 * Запуск всех тестов: node tests/run.js  (или npm test)
 */

const h = require('./helpers');

(async () => {
    console.log('OSE Banner — тесты');
    await require('./core.test.js').run();
    await require('./app.test.js').run();
    require('./structure.test.js').run();
    process.exit(h.summary() ? 1 : 0);
})();
