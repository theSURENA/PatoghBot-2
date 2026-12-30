'use strict';

// Keep the status field nullable/string. Never serialize a thrown value here:
// it can contain request data and even have custom accessors or formatters.
function startupFailure() {
  console.error('startup failed');
  return 'startup_failed';
}

function registerFailureLogs(runtime) {
  runtime.on('uncaughtException', () => console.error('uncaughtException'));
  runtime.on('unhandledRejection', () => console.error('unhandledRejection'));
}

// One line per record, including in terminals and line-oriented log shippers.
// Drop the whole field on a credential marker, before truncation. A regex
// cannot classify arbitrary private data. Callers must still log metadata only.
const sensitive = /(?:authorization|set-cookie|cookie|(?:access|refresh|id|bot)[_-]?token|token|api[_-]?key|password|secret|client[_-]?secret)["']?\s*[:=]|\bbearer\s+|https?:\/\/\S+[?@]/i;
function logField(value, limit) {
  const text = String(value);
  if (sensitive.test(text)) return '[redacted]';
  return text.slice(0, limit).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');
}

module.exports = { startupFailure, registerFailureLogs, logField };
