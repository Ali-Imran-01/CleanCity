'use strict';

const fs = require('fs');

/** Detects the real image type from the first bytes of a file (never trust the client's MIME type). */
function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

/** True when the file on disk really is the image type the browser claimed. */
async function fileMatchesMime(filePath, declaredMime) {
  let handle;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, 12, 0);
    return detectImageType(header.subarray(0, bytesRead)) === declaredMime;
  } catch (error) {
    return false;
  } finally {
    if (handle) await handle.close();
  }
}

module.exports = { detectImageType, fileMatchesMime };
