/**
 * Lightweight, zero-dependency local ZIP builder (STORE mode).
 * JPEG and WebP files are already compressed, so STORE mode is fast,
 * reliable offline, and produces virtually identical archive sizes.
 */
(function (global) {
  'use strict';

  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function getDosDateTime(date) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime =
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((date.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  function deduplicateName(name, usedNames) {
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
    const dotIndex = name.lastIndexOf('.');
    const base = dotIndex > 0 ? name.slice(0, dotIndex) : name;
    const ext = dotIndex > 0 ? name.slice(dotIndex) : '';
    let counter = 2;
    let candidate = `${base}-${counter}${ext}`;
    while (usedNames.has(candidate)) {
      counter += 1;
      candidate = `${base}-${counter}${ext}`;
    }
    usedNames.add(candidate);
    return candidate;
  }

  /**
   * Builds a ZIP Blob from an array of { name: string, blob: Blob }.
   * @param {Array<{name: string, blob: Blob}>} entries
   * @returns {Promise<Blob>}
   */
  async function createZipBlob(entries) {
    const encoder = new TextEncoder();
    const usedNames = new Set();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const { dosTime, dosDate } = getDosDateTime(new Date());

    for (const entry of entries) {
      const safeName = deduplicateName(entry.name, usedNames);
      const nameBytes = encoder.encode(safeName);
      const dataBytes = new Uint8Array(await entry.blob.arrayBuffer());
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + filename)
      const localHeader = new ArrayBuffer(30);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034b50, true); // Local file header signature
      lv.setUint16(4, 20, true);         // Version needed to extract (2.0)
      lv.setUint16(6, 0x0800, true);     // General purpose bit flag (UTF-8)
      lv.setUint16(8, 0, true);          // Compression method: STORE
      lv.setUint16(10, dosTime, true);   // Last mod file time
      lv.setUint16(12, dosDate, true);   // Last mod file date
      lv.setUint32(14, crc, true);       // CRC-32
      lv.setUint32(18, size, true);      // Compressed size
      lv.setUint32(22, size, true);      // Uncompressed size
      lv.setUint16(26, nameBytes.length, true); // File name length
      lv.setUint16(28, 0, true);         // Extra field length

      localParts.push(new Uint8Array(localHeader), nameBytes, dataBytes);

      // Central directory header (46 bytes + filename)
      const centralHeader = new ArrayBuffer(46);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014b50, true); // Central file header signature
      cv.setUint16(4, 20, true);         // Version made by
      cv.setUint16(6, 20, true);         // Version needed to extract
      cv.setUint16(8, 0x0800, true);     // General purpose bit flag (UTF-8)
      cv.setUint16(10, 0, true);         // Compression method: STORE
      cv.setUint16(12, dosTime, true);   // Last mod file time
      cv.setUint16(14, dosDate, true);   // Last mod file date
      cv.setUint32(16, crc, true);       // CRC-32
      cv.setUint32(20, size, true);      // Compressed size
      cv.setUint32(24, size, true);      // Uncompressed size
      cv.setUint16(28, nameBytes.length, true); // File name length
      cv.setUint16(30, 0, true);         // Extra field length
      cv.setUint16(32, 0, true);         // File comment length
      cv.setUint16(34, 0, true);         // Disk number start
      cv.setUint16(36, 0, true);         // Internal file attributes
      cv.setUint32(38, 0, true);         // External file attributes
      cv.setUint32(42, offset, true);    // Relative offset of local header

      centralParts.push(new Uint8Array(centralHeader), nameBytes);
      offset += 30 + nameBytes.length + size;
    }

    let centralSize = 0;
    for (const part of centralParts) {
      centralSize += part.length;
    }

    // End of central directory record (22 bytes)
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);         // EOCD signature
    ev.setUint16(4, 0, true);                  // Number of this disk
    ev.setUint16(6, 0, true);                  // Disk where central directory starts
    ev.setUint16(8, entries.length, true);     // Entries on this disk
    ev.setUint16(10, entries.length, true);    // Total entries
    ev.setUint32(12, centralSize, true);       // Size of central directory
    ev.setUint32(16, offset, true);            // Offset of start of central directory
    ev.setUint16(20, 0, true);                 // Comment length

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
      type: 'application/zip',
    });
  }

  global.LocalZip = { createZipBlob };
})(window);
