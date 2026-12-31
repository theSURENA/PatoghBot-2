'use strict';

// A default, installed before parsers and routers, including error responses.
// Individual public media handlers can still supply an explicit cache policy.
module.exports = function privateResponse(_req, res, next) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
};
