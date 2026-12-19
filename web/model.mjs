import {defaults, mainTypes} from './config.mjs';

export const yearOf = row => row.releaseDate.slice(0, 4);
export const isPreview = (row, edition) => Boolean(row.isPartialPreview || row.releaseDate > edition);
export const pretty = value => value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
export const number = n => n.toLocaleString('en-CA');
export const mediumLabel = row => row.isOnlineOnly ? 'Digital only' : 'Paper / mixed';
export const scopeLabel = type => type === 'all' ? 'All types' :
  type === 'main' ? mainTypes.map(pretty).join(' + ') : pretty(type);

export function catalogue(snapshot) {
  if (!Array.isArray(snapshot.sets) || snapshot.sets.length !== snapshot.count ||
      new Set(snapshot.sets.map(row => row.code)).size !== snapshot.count) {
    throw Error('Incomplete snapshot');
  }
  const {sets, edition} = snapshot;
  const ordered = sets.slice().sort((a, b) =>
    a.releaseDate.localeCompare(b.releaseDate) || a.code.localeCompare(b.code));
  const previews = ordered.filter(row => isPreview(row, edition));
  const history = ordered.filter(row => !isPreview(row, edition));
  if (!history.length || snapshot.previewCount !== previews.length) throw Error('Edition mismatch');
  const first = +yearOf(history[0]), last = +yearOf(history.at(-1));
  const years = Array.from({length:last-first+1}, (_, i) => String(first + i));
  const types = ['main','all', ...new Set(history.map(row => row.type).sort())];
  const media = ['any','paper','digital'];
  return {edition, years, previews, history, types, media};
}

export function selection(catalog, input = {}) {
  const choose = (key, list, fallback) =>
    [input[key], defaults[key], fallback].find(item => list.includes(item));
  const {years,types,media} = catalog;
  const year = choose('year', years, years[0]);
  const others = years.filter(y => y !== year);
  return {
    year,
    compare: choose('compare', others, others.at(-1)) ?? year,
    type: choose('type', types, types[0]),
    medium: choose('medium', media, media[0])
  };
}

export function assignYear(state, key, year) {
  const other = key === 'year' ? 'compare' : 'year';
  return {...state, [key]:year, [other]:year === state[other] ? state[key] : state[other]};
}

export function filter(rows, {type,medium}) {
  return rows.filter(row =>
    (type === 'all' || (type === 'main' ? mainTypes.includes(row.type) : row.type === type)) &&
    (medium === 'any' || row.isOnlineOnly === (medium === 'digital')));
}

export function summarize(rows) {
  const byMonth = Array(12).fill(0);
  let base = 0, zero = 0, smaller = 0;
  for (const row of rows) {
    byMonth[Number(row.releaseDate.slice(5,7))-1]++;
    base += row.baseSetSize;
    if (!row.baseSetSize) zero++;
    if (row.totalSetSize < row.baseSetSize) smaller++;
  }
  return {rows, base, zero, smaller, byMonth, months: byMonth.filter(Boolean).length};
}

export function compare(catalog, state) {
  const rows = filter(catalog.history, state);
  const grouped = new Map(catalog.years.map(year => [year, []]));
  for (const row of rows) grouped.get(yearOf(row)).push(row);
  const left = summarize(grouped.get(state.year));
  const right = summarize(grouped.get(state.compare));
  const peak = Math.max(...Array.from(grouped.values(), group => group.length), 1);
  const scale = Math.max(...left.byMonth, ...right.byMonth, 1);
  return {left,right,grouped,peak,scale,count:rows.length};
}

const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu,'')
  .replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function search(rows, query) {
  const text = normalize(query);
  if (!text) return [];
  const words = text.split(' ');
  const score = row => normalize(row.code) === text ? 0 : normalize(row.name) === text ? 1 :
    normalize(row.name).startsWith(text) ? 2 : 3;
  return rows.filter(row => {
    const data = normalize([row.code,row.name,row.block,yearOf(row),row.type].join(' '));
    return words.every(word => data.includes(word));
  }).sort((a,b) => score(a)-score(b) || a.releaseDate.localeCompare(b.releaseDate));
}

// Permalinks never include the visitor’s free-text search.
export function link(state, code = '') {
  const {year,compare,type,medium} = state;
  const params = new URLSearchParams({year,compare,type,medium});
  if (code) params.set('set', code);
  return '#' + params;
}

export function resolve(catalog, hash) {
  const {set, ...params} = Object.fromEntries(new URLSearchParams(hash.replace(/^#/, '')));
  let state = selection(catalog, params);
  const row = catalog.history.find(r => r.code === set?.toUpperCase());
  if (row) {
    if (yearOf(row) !== state.compare) state = assignYear(state, 'year', yearOf(row));
    if (!filter([row], state).length) state = {...state, type:'all', medium:'any'};
  }
  return {state, row};
}
