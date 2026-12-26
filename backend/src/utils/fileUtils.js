'use strict';

const fs = require('fs').promises;
const path = require('path');

/**
 * Verifies the real file content using magic bytes so spoofed extensions
 * (e.g., an executable renamed to photo.jpg) are detected and rejected.
 */
async function detectImageMimeFromMagicBytes(filePath) {
  let handle;
  try {
    handle = await fs.open(filePath, 'r');
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);
    if (bytesRead < 4) return null;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytesRead >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return 'image/png';
    }

    // WebP: "RIFF" ???? "WEBP"
    if (
      bytesRead >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }

    return null;
  } finally {
    if (handle) {
      await handle.close();
    }
  }
}

/**
 * Strictly validates that a requested filename resolves inside baseDir
 * (prevents directory traversal such as ../../.env).
 */
function resolveSafeFilePath(baseDir, filename) {
  if (!filename || typeof filename !== 'string') return null;
  const baseName = path.basename(filename);
  if (baseName !== filename || baseName.includes('\0') || baseName.startsWith('.')) {
    return null;
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, baseName);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

async function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    await fs.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

async function safeUnlinkMany(files = []) {
  await Promise.allSettled(
    files.map((file) => {
      const target = typeof file === 'string' ? file : file?.path;
      return safeUnlink(target);
    })
  );
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

module.exports = {
  detectImageMimeFromMagicBytes,
  resolveSafeFilePath,
  safeUnlink,
  safeUnlinkMany,
  fileExists,
};
