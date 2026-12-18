// Minimal preview stub (original public/widget-engine/ was absent in the imported repo).
export const alerts = {};
export const sounds = ['خاموش'];
export const templates = [];
export const frameFields = {};
export const variantFields = {};

export function options(_kind) {
  return {};
}

export function ruleFields(_type) {
  return {};
}

export function suggestedVariants(_o) {
  return [];
}

export function initialFields(schema = {}) {
  return Object.fromEntries(Object.keys(schema).map((k) => [k, '']));
}
