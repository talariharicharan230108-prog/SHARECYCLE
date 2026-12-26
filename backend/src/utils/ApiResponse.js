'use strict';

/**
 * Standardized API response envelope for consistent client consumption.
 */
class ApiResponse {
  static send(res, statusCode, message, data = null, meta = null) {
    const payload = {
      success: statusCode >= 200 && statusCode < 300,
      message,
      ...(data !== null ? { data } : {}),
      ...(meta !== null ? { meta } : {}),
    };
    return res.status(statusCode).json(payload);
  }

  static ok(res, message = 'Success', data = null, meta = null) {
    return ApiResponse.send(res, 200, message, data, meta);
  }

  static created(res, message = 'Created successfully', data = null, meta = null) {
    return ApiResponse.send(res, 201, message, data, meta);
  }
}

module.exports = ApiResponse;
