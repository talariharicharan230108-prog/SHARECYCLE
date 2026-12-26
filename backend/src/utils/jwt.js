'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');

/**
 * Signs a short-lived, issuer/audience-scoped JWT.
 * Embeds `tv` (tokenVersion) so logout, suspension, or password changes
 * immediately invalidate all previously issued tokens without needing Redis.
 */
function signAccessToken(user) {
  const payload = {
    sub: String(user._id),
    role: user.role,
    tv: user.tokenVersion ?? 0,
    jti: crypto.randomUUID(),
  };

  return jwt.sign(payload, config.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: config.jwt.expiresIn,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.secret, {
    algorithms: ['HS256'],
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
};
