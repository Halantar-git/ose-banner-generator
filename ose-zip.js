/**
 * OSE Zip — минимальный ZIP-райтер (метод store, без сжатия).
 *
 * Нужен, чтобы сохранять пак иконок и заготовку манифеста одним архивом
 * без внешних зависимостей. Имена пишутся в UTF-8 (флаг 0x0800),
 * поэтому кириллица в названиях файлов читается корректно.
 *
 *   const blob = OseZip.buildZip([{ name: 'icons/mic.png', data: new Uint8Array(...) }]);
 */
(function (root) {
    'use strict';

    const CRC_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
            let c = i;
            for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            table[i] = c >>> 0;
        }
        return table;
    })();

    function crc32(bytes) {
        let c = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
        return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function dosDateTime(date) {
        return {
            time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
            date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
        };
    }

    function buildZip(files) {
        const encoder = new TextEncoder();
        const stamp = dosDateTime(new Date());
        const localParts = [];
        const centralParts = [];
        let offset = 0;

        files.forEach(file => {
            const nameBytes = encoder.encode(file.name);
            const data = file.data;
            const crc = crc32(data);

            const local = new Uint8Array(30 + nameBytes.length);
            const lv = new DataView(local.buffer);
            lv.setUint32(0, 0x04034b50, true);  // сигнатура локального заголовка
            lv.setUint16(4, 20, true);          // версия
            lv.setUint16(6, 0x0800, true);      // флаг UTF-8 в именах
            lv.setUint16(8, 0, true);           // метод 0 = без сжатия
            lv.setUint16(10, stamp.time, true);
            lv.setUint16(12, stamp.date, true);
            lv.setUint32(14, crc, true);
            lv.setUint32(18, data.length, true);
            lv.setUint32(22, data.length, true);
            lv.setUint16(26, nameBytes.length, true);
            lv.setUint16(28, 0, true);
            local.set(nameBytes, 30);

            const central = new Uint8Array(46 + nameBytes.length);
            const cv = new DataView(central.buffer);
            cv.setUint32(0, 0x02014b50, true);  // сигнатура записи каталога
            cv.setUint16(4, 20, true);
            cv.setUint16(6, 20, true);
            cv.setUint16(8, 0x0800, true);
            cv.setUint16(10, 0, true);
            cv.setUint16(12, stamp.time, true);
            cv.setUint16(14, stamp.date, true);
            cv.setUint32(16, crc, true);
            cv.setUint32(20, data.length, true);
            cv.setUint32(24, data.length, true);
            cv.setUint16(28, nameBytes.length, true);
            cv.setUint32(42, offset, true);     // смещение локального заголовка
            central.set(nameBytes, 46);

            localParts.push(local, data);
            centralParts.push(central);
            offset += local.length + data.length;
        });

        const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
        const end = new Uint8Array(22);
        const ev = new DataView(end.buffer);
        ev.setUint32(0, 0x06054b50, true);      // конец центрального каталога
        ev.setUint16(8, files.length, true);
        ev.setUint16(10, files.length, true);
        ev.setUint32(12, centralSize, true);
        ev.setUint32(16, offset, true);

        return new Blob([...localParts, ...centralParts, end], { type: 'application/zip' });
    }

    root.OseZip = {
        crc32: crc32,
        dosDateTime: dosDateTime,
        buildZip: buildZip,
    };
})(typeof window !== 'undefined' ? window : globalThis);
