'use strict';

const multer = require('multer');
const { ApiError, detectImageMimeFromMagicBytes, safeUnlinkMany } = require('../utils/helpers');
const { ALLOWED_IMAGE_MIMES } = require('../constants');

/**
 * Wraps Multer upload middleware to return clean 400 ApiErrors and validate
 * real magic bytes so spoofed extensions are rejected and immediately deleted.
 */
function createImageUploadGuard(multerInstance, fieldName, maxCount) {
  const handler = multerInstance.array(fieldName, maxCount);

  return (req, res, next) => {
    handler(req, res, async (err) => {
      if (err) {
        if (req.files?.length) await safeUnlinkMany(req.files);
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return next(ApiError.badRequest('Uploaded image exceeds the allowed size limit.', null, 'FILE_TOO_LARGE'));
          }
          if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            return next(ApiError.badRequest(`Maximum of ${maxCount} images allowed in field "${fieldName}".`, null, 'TOO_MANY_FILES'));
          }
          return next(ApiError.badRequest(`Upload error: ${err.message}`, null, 'UPLOAD_ERROR'));
        }
        return next(err);
      }

      const files = req.files || [];
      if (files.length === 0) return next();

      try {
        for (const file of files) {
          const detectedMime = await detectImageMimeFromMagicBytes(file.path);
          if (!detectedMime || !ALLOWED_IMAGE_MIMES.includes(detectedMime)) {
            await safeUnlinkMany(files);
            return next(
              ApiError.badRequest(
                `File "${file.originalname}" failed content verification. Upload valid JPEG, PNG, or WebP images only.`,
                null,
                'INVALID_FILE_CONTENT'
              )
            );
          }
          file.verifiedMimeType = detectedMime;
        }
        return next();
      } catch (verifyErr) {
        await safeUnlinkMany(files);
        return next(verifyErr);
      }
    });
  };
}

module.exports = createImageUploadGuard;
