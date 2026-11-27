import { countryLabel } from './countries.js';

const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat('ru-RU');
const dates = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Tashkent', dateStyle: 'short', timeStyle: 'short' });
let offset = 0;
let busy = false;
let nextAvailable = false;
function duration(ms) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return `${hours ? `${hours} ч ` : ''}${minutes} мин ${seconds % 60} с`;
}
async function refresh() {
  if (busy) return;
  busy = true;
  $('refresh').disabled = $('previous').disabled = $('next').disabled = true;
  $('period').disabled = true;
  $('status').textContent = 'Обновляю…';
  try {
    const response = await fetch(`/api/stats?days=${$('period').value}&offset=${offset}`, { cache: 'no-store' });
    if (response.status === 401) { location.assign('/stats'); return; }
    if (!response.ok) throw new Error(response.status === 403 ? 'Этот аккаунт не имеет доступа к статистике.' : 'Не удалось загрузить статистику. Попробуйте ещё раз.');
    const data = await response.json();
    $('players').textContent = number.format(data.summary.players);
    $('games').textContent = number.format(data.summary.games);
    $('time').textContent = duration(data.summary.active_ms);
    $('rows').replaceChildren();
    for (const row of data.rows) {
      const tr = document.createElement('tr');
      const values = [row.player_id, row.ip || 'IP недоступен', countryLabel(row.country), number.format(row.games), duration(row.active_ms), dates.format(row.first_seen), dates.format(row.last_seen)];
      for (const value of values) { const td = document.createElement('td'); td.textContent = value; tr.append(td); }
      $('rows').append(tr);
    }
    $('empty').hidden = data.totalRows !== 0;
    $('page').textContent = data.totalRows ? `${offset + 1}–${Math.min(offset + data.pageSize, data.totalRows)} из ${number.format(data.totalRows)}` : '';
    nextAvailable = offset + data.pageSize < data.totalRows;
    $('updated').textContent = `Обновлено: ${dates.format(data.generatedAt)}`;
    $('status').textContent = '';
  } catch (error) { $('status').textContent = error.message; }
  finally {
    busy = false;
    $('refresh').disabled = $('period').disabled = false;
    $('previous').disabled = offset === 0;
    $('next').disabled = !nextAvailable;
  }
}
$('period').addEventListener('change', () => { offset = 0; refresh(); });
$('refresh').addEventListener('click', refresh);
$('previous').addEventListener('click', () => { offset = Math.max(0, offset - 100); refresh(); });
$('next').addEventListener('click', () => { offset += 100; refresh(); });
refresh();
