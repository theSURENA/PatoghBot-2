// Errors that carry an HTTP status are our own (not found, plan limit, not connected).
// Anything without one is treated as an upstream (Kick, Donofa, Telegram) failure.
function httpError(status, message) {
  const err = new Error(message);
  err.httpStatus = status;
  return err;
}

module.exports = { httpError };
