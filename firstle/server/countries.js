let names;
try { names = new Intl.DisplayNames(['ru'], { type: 'region', fallback: 'none' }); } catch { /* Older browsers show the code. */ }

export function countryLabel(code) {
  if (code === 'T1') return 'Tor — страна скрыта';
  if (typeof code !== 'string' || !/^[A-Z]{2}$/.test(code) || ['XX', 'ZZ', 'EU', 'UN'].includes(code)) return 'Не определена';
  try { return names ? names.of(code) || 'Не определена' : code; } catch { return 'Не определена'; }
}
