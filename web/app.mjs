import {catalogue, selection, compare, resolve, mediumLabel, pretty, number, scopeLabel, link, search, assignYear, isPreview, yearOf} from './model.mjs';
import {examples, maxSuggestions} from './config.mjs';

const $ = id => document.getElementById(id);
const node = (tag, text='', name='') => {
  const item = document.createElement(tag);
  if (name) item.className = name;
  if (text !== '') item.textContent = text;
  return item;
};
function action(label, run) {
  const button = node('button',label);
  button.type = 'button';
  button.addEventListener('click',run);
  return button;
}
function anchor(text, href) {
  const a = node('a',text);
  a.href = href;
  return a;
}
function addOptions(id, ids, label = value => value) {
  $(id).replaceChildren(...ids.map(value => new Option(label(value), value)));
}
const media = {any:'All formats',paper:'Paper / mixed',digital:'Digital only'};
const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dated = iso => monthNames[+iso.slice(5,7)-1] + ' ' + +iso.slice(8) + ', ' + iso.slice(0,4);
const noun = (n,word) => number(n) + ' ' + word + (n === 1 ? '' : 's');

function record(row, state, preview = false) {
  const item = node('details','','record');
  item.id = 'set-' + row.code;
  const head = node('summary');
  const name = node('span','','set-name');
  name.append(node('strong',row.name), node('small',[row.code, pretty(row.type), row.isOnlineOnly ? 'Digital only' : '', row.isForeignOnly ? 'Outside US' : ''].filter(Boolean).join(' · ')));
  const day = node('time',dated(row.releaseDate).split(',')[0]);
  day.dateTime = row.releaseDate;
  if (preview) day.append(node('small',yearOf(row)));
  const size = node('span', number(row.baseSetSize), 'size');
  const flagged = row.baseSetSize === 0 || row.totalSetSize < row.baseSetSize;
  if (flagged) size.append(node('small','Check'));
  head.append(day,name,size);
  const body = node('div','','body');
  body.append(node('p',[dated(row.releaseDate), mediumLabel(row), row.block ? 'Block · '+row.block : ''].filter(Boolean).join(' · ')));
  body.append(node('p', 'Base size ' + number(row.baseSetSize) + ' · Total size ' + number(row.totalSetSize)));
  if (!row.baseSetSize) body.append(node('p','The source shows a zero base size. This may reflect missing coverage.','warn'));
  if (row.totalSetSize < row.baseSetSize) body.append(node('p','MTGJSON reports a smaller total than base size. Treat both as uncertain.','warn'));
  const links = node('p','','links');
  if (!preview) links.append(anchor('Link to '+row.code,link(state,row.code)));
  links.append(anchor('MTGJSON · '+row.code+' JSON','https://mtgjson.com/api/v5/'+encodeURIComponent(row.code)+'.json'));
  body.append(links);
  item.append(head,body);
  return item;
}

function yearPanel(id, year, summary, state, scale) {
  const panel = $(id);
  const top = node('div','','overview');
  const heading = node('h2',year);
  const {rows,base,months,byMonth,zero,smaller} = summary;
  const count = node('p',noun(rows.length,'set')+' · '+noun(months,'month')+' with releases');
  const total = node('strong',number(base)+' base cards');
  top.append(heading,count,total);
  panel.replaceChildren(top);
  if (!rows.length) {
    count.textContent = 'No matching codes';
    total.remove();
    panel.append(node('p','Try another year or broaden the type and format.','empty'));
    return;
  }
  const calendar = node('div','','calendar');
  byMonth.forEach((n,i) => {
    const month = node('div');
    month.title = monthNames[i] + ' ' + year + ' · ' + noun(n,'set');
    month.setAttribute('role','img');
    month.setAttribute('aria-label',month.title);
    const bar = node('i');
    bar.style.height = (n/scale * 32)+'px';
    month.append(node('small', n||''),bar,node('span',monthNames[i]));
    calendar.append(month);
  });
  const labels = node('div','','labels');
  labels.append(node('span','Date'),node('span','Set · Code · Type'),node('span','Base'));
  panel.append(calendar);
  if (zero || smaller) panel.append(node('p','Check flagged sizes before comparing the sum.','warn'));
  panel.append(labels,...rows.map(row => record(row,state)));
}

function mount(snapshot) {
  const catalog = catalogue(snapshot);
  const {years,types,previews,edition} = catalog;
  if ($('inventory').dataset.edition !== edition) throw Error('Cached editions disagree');
  let state;
  const yearEnd = years.at(-1);
  const cut = yearEnd === edition.slice(0,4) && !edition.endsWith('-12-31');
  const yearLabel = y => y === yearEnd && cut ? y + ' *' : y;
  addOptions('year',years,yearLabel);
  addOptions('compare',years,yearLabel);
  addOptions('type',types,scopeLabel);
  addOptions('medium',catalog.media,m => media[m]);
  $('edition').textContent = 'MTGJSON · ' + dated(edition) + (cut ? ' · ' + yearEnd + ' is partial' : '');
  $('previews').hidden = !previews.length;
  $('preview-title').textContent = noun(previews.length,'preview') + ' outside the comparison';
  $('later').replaceChildren(...previews.map(row => record(row,null,true)));

  const markers = years.map(y => {
    const bar = action('',() => change(assignYear(state,'year',y)));
    const label = node('span',y);
    const column = node('i');
    const count = node('small');
    bar.append(count, column, label);
    return {bar,y,column,count};
  });
  $('bars').replaceChildren(...markers.map(m => m.bar));
  $('bars').style.setProperty('--years',years.length);
  const presets = examples.map(([text, values]) => {
    const current = selection(catalog,values);
    const button = action(text,() => change(current));
    $('examples').append(button);
    return {button,current};
  });

  function paint(next) {
    state = next;
    for (const [id,value] of Object.entries(state)) $(id).value = value;
    for (const {button,current} of presets) button.setAttribute('aria-pressed', link(state) === link(current));
    const {left,right,grouped,scale,peak,count} = compare(catalog,state);
    $('scope').textContent = [years[0]+'–'+yearEnd, scopeLabel(state.type), media[state.medium], noun(count,'code')].join(' · ');
    for (const {bar,y,count,column} of markers) {
      const n = grouped.get(y).length;
      const side = y === state.year ? 'a' : y === state.compare ? 'b' : '';
      bar.className = side;
      bar.setAttribute('aria-pressed',String(side === 'a'));
      bar.title = yearLabel(y)+' · '+noun(n,'code')+(side === 'b' ? ' · Swap years' : ' · Use as first year');
      bar.setAttribute('aria-label',bar.title);
      column.style.setProperty('--fraction',n/peak);
      count.textContent = n;
    }
    const delta = right.rows.length - left.rows.length;
    const phrase = delta === 0 ? 'the same number of sets as' :
      number(Math.abs(delta)) + (delta > 0 ? ' more ' : ' fewer ') + (Math.abs(delta) === 1 ? 'set' : 'sets') + ' than';
    const describe = y => cut && y === yearEnd ? y + ' (partial)' : y;
    $('difference').textContent = !count ? 'No matches. Try all types or all formats.' :
      !left.rows.length && !right.rows.length ? 'No matches for these years. Choose a bar with sets.' :
      describe(state.compare)+' has '+phrase+' '+describe(state.year)+'.';
    $('scope-note').hidden = !left.rows.length && !right.rows.length;
    yearPanel('first',state.year,left,state,scale);
    yearPanel('second',state.compare,right,state,scale);
    $('permalink').href = link(state);
    $('copy').textContent = 'Copy link';
    $('matches').hidden = true;
    $('search').value = '';
  }

  function change(next) {
    paint(next);
    window.history.replaceState(null,'',link(state));
  }
  function showRow(row) {
    const item = $('set-'+row.code);
    if (isPreview(row,edition)) $('previews').open = true;
    item.open = true;
    item.querySelector('summary').focus({preventScroll:true});
    item.scrollIntoView({block:'center'});
  }
  function readLink() {
    const {state: next,row} = resolve(catalog,location.hash);
    paint(next);
    if (row) showRow(row);
  }
  for (const id of ['year','compare']) $(id).onchange = e => change(assignYear(state,id,e.target.value));
  for (const id of ['type','medium']) $(id).onchange = e => change({...state,[id]:e.target.value});

  function searchForSet() {
    const box = $('matches'), text = $('search').value.trim();
    box.hidden = !text;
    if (!text) return;
    const rows = search(snapshot.sets,text);
    const note = !rows.length ? 'No match. Try a code or another spelling.' :
      rows.length > maxSuggestions ? 'First '+maxSuggestions+' of '+rows.length+' matches. Type more to narrow.' : noun(rows.length,'result');
    const feedback = node('p',note + (rows.length ? ' Choosing a match can broaden the filters.' : ''));
    feedback.setAttribute('role','status');
    box.replaceChildren(feedback);
    for (const row of rows.slice(0,maxSuggestions)) {
      const future = isPreview(row,edition);
      const button = action('', () => {
        box.hidden = true;
        $('search').value = '';
        if (!future) {
          const selected = resolve(catalog,link(state,row.code));
          paint(selected.state);
          window.history.replaceState(null,'',link(state,row.code));
        }
        showRow(row);
      });
      button.append(node('strong',row.name),node('small',[row.code,dated(row.releaseDate),pretty(row.type),future?'Preview':''].filter(Boolean).join(' · ')));
      box.append(button);
    }
  }
  $('search').oninput = searchForSet;
  $('search').onfocus = searchForSet;
  $('search').onkeydown = e => {
    if (['Enter','ArrowDown'].includes(e.key) && !$('matches').hidden) {
      e.preventDefault();
      const first = $('matches').querySelector('button');
      if (e.key === 'Enter') first?.click();
      else first?.focus();
    }
  };
  const finder = document.querySelector('.finder');
  finder.addEventListener('keydown',e => {
    if (e.key === 'Escape') {
      $('search').focus();
      $('matches').hidden = true;
    }
  });
  finder.addEventListener('focusout',e => {
    if (e.relatedTarget && !finder.contains(e.relatedTarget)) $('matches').hidden = true;
  });
  document.addEventListener('click',e => {
    if (!finder.contains(e.target)) $('matches').hidden = true;
  });
  $('jump').onclick = () => {
    $('results').focus({preventScroll:true});
    $('results').scrollIntoView({block:'start'});
  };
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('permalink').href);
      $('copy').textContent = 'Copied';
    } catch {
      $('copy').textContent = 'Copy the link beside this button';
      $('permalink').focus();
    }
  };
  window.addEventListener('hashchange',() => {
    if (!location.hash || location.hash.includes('=')) readLink();
  });
  $('loading').hidden = true;
  $('workspace').hidden = false;
  readLink();
}

try {
  $('loading').hidden = false;
  const response = await fetch('./data/sets.json');
  if (!response.ok) throw Error('Could not read set list');
  mount(await response.json());
} catch (error) {
  $('workspace').hidden = true;
  $('loading').hidden = false;
  $('loading').textContent = 'The saved edition could not be opened. Reload the page or follow the source links below.';
  console.error(error);
}
