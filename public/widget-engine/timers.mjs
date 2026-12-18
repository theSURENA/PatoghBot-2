// Minimal preview stub (original public/widget-engine/ was absent in the imported repo).
export function jalaliDay(ts = Date.now()) {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function validDay(_day) {
  return true;
}

export function inSeason(_options) {
  return true;
}
