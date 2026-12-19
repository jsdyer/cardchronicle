import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogue, selection, compare, link, resolve, search, filter, assignYear, summarize} from '../web/model.mjs';
import {examples} from '../web/config.mjs';

const raw = JSON.parse(readFileSync(new URL('../web/data/sets.json', import.meta.url)));
const data = catalogue(raw);
const start = selection(data);
const codes = rows => rows.map(r=>r.code);

test('dates stay attached to the reviewed edition and partial previews stay out of all years', () => {
  assert.equal(data.edition,'2026-12-18');
  assert.equal(data.years.at(-1),'2026');
  assert.equal(data.history.length,879);
  assert.equal(data.previews.length,6);
  const previews = new Set(codes(data.previews));
  assert.ok(!data.history.some(row => previews.has(row.code)));
  assert.equal(compare(data,selection(data,{type:'all'})).count,879);
  const changed = structuredClone(raw);
  changed.sets[0].isPartialPreview = true;
  changed.sets.at(-1).isPartialPreview = false;
  changed.previewCount++;
  const after = catalogue(changed);
  assert.equal(after.previews.length,7);
  assert.equal(after.history.length,878);
});

test('default 30-year comparison reconciles rows, summed base sizes and monthly counts', () => {
  const {left,right,count,peak,scale} = compare(data,start);
  assert.deepEqual(codes(left.rows),['LEA','LEB','2ED','ARN']);
  assert.deepEqual(codes(right.rows),['ONE','MOM','MAT','WOE','LCI']);
  assert.equal(left.base,977);
  assert.equal(right.base,1179);
  assert.equal(left.months,3);
  assert.equal(right.months,5);
  assert.deepEqual(left.byMonth,[0,0,0,0,0,0,0,1,0,1,0,2]);
  assert.equal(count,145);
  assert.equal(peak,8);
  assert.equal(scale,2);
});

test('digital flag and type filters partition codes independently', () => {
  const all = filter(data.history,{type:'all',medium:'any'});
  const digital = filter(data.history,{type:'all',medium:'digital'});
  const other = filter(data.history,{type:'all',medium:'paper'});
  assert.equal(digital.length,62);
  assert.equal(other.length+digital.length,all.length);
  assert.deepEqual(codes(filter(data.history,{type:'expansion',medium:'digital'})),['OM1']);
  assert.equal(filter(data.history,{type:'core',medium:'digital'}).length,0);
  for (const type of data.types) for (const medium of data.media) {
    const state = selection(data,{type,medium});
    const {grouped,count} = compare(data,state);
    assert.equal([...grouped.values()].flat().length,count);
    assert.ok([...grouped].every(([year,rows])=>rows.every(row=>row.releaseDate.startsWith(year))));
  }
});

test('nonstandard sizes stay visible and are flagged separately', () => {
  const a = summarize(data.history);
  assert.equal(a.zero,98);
  assert.equal(a.smaller,70);
  const {left} = compare(data, selection(data,{year:'1994'}));
  assert.equal(left.zero,1);
  assert.ok(codes(left.rows).includes('FWB'));
  assert.deepEqual(codes(left.rows.filter(row=>row.isForeignOnly)),['FBB']);
});

test('unknown or repeated years have a valid fallback and selecting the other year swaps', () => {
  assert.deepEqual(selection(data,{year:'0000',compare:'2027',type:'anything',medium:'unknown'}),start);
  assert.notEqual(selection(data,{year:'2023'}).compare,'2023');
  assert.deepEqual(assignYear(start,'year','2023'),{...start,year:'2023',compare:'1993'});
});

test('set search handles punctuation, block names, exact code preferences and full names', () => {
  assert.equal(search(raw.sets,'mirage')[0].code,'MIR');
  assert.equal(search(raw.sets,'LeA')[0].name,'Limited Edition Alpha');
  assert.equal(search(raw.sets,'collector’s edition 1993').length,2);
  assert.equal(search(raw.sets,'expansion 1993')[0].code,'ARN');
  assert.equal(search(raw.sets,'??').length,0);
  assert.equal(search(raw.sets,'<script>alert(1)</script>').length,0);
});

test('safe permalinks re-open codes across years and filters and omit text searches', () => {
  const digital = selection(data,{type:'all',medium:'digital'});
  const url = link({...digital,search:'secret'},'ARN');
  assert.ok(!url.includes('secret'));
  const {state,row} = resolve(data,url);
  assert.equal(row.code,'ARN');
  assert.equal(state.medium,'any');
  assert.ok(codes(compare(data,state).left.rows).includes('ARN'));
  assert.equal(resolve(data,'#set=loe<script>').row,undefined);
  assert.equal(resolve(data,'#set=PF27').row,undefined);
  assert.equal(resolve(data,'#set=MIR').state.year,'1996');
});

test('comparison presets work and a new year and type need no new hardcoded controls', () => {
  for (const [name,params] of examples) {
    const s = selection(data,params);
    const {left,right} = compare(data,s);
    assert.ok(left.rows.length && right.rows.length,name);
    assert.deepEqual(resolve(data,link(s)).state,s);
  }
  const row = {...raw.sets[0],releaseDate:'2028-08-11',code:'TEST2',type:'new_type'};
  const next = catalogue({...raw,edition:'2028-08-12',sets:[row,...raw.sets],count:raw.count+1});
  assert.equal(next.years.at(-1),'2028');
  assert.deepEqual(codes(compare(next,selection(next,{year:'2028',type:'new_type'})).left.rows),['TEST2']);
  assert.equal(next.history.length,880);
});

test('partial, duplicate and reordered snapshots', () => {
  assert.throws(()=>catalogue({...raw,sets:raw.sets.slice(1)}));
  assert.throws(()=>catalogue({...raw,sets:[raw.sets[1],...raw.sets.slice(1)]}));
  assert.deepEqual(catalogue({...raw,sets:raw.sets.slice().reverse()}),data);
});
