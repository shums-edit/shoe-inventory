// Inventory page: stock cards, filters and low-stock alert.

import { $, esc, key, nf, pairs, rs, shoe, sortSizes } from '../core/helpers.js';
import { S } from '../core/state.js';
import { go } from './layout.js';

export const inv = { q: '', colour: '', size: '', show: 'all' };

export function inventoryView(m) {
  m.innerHTML = `<div class="head"><h1>Inventory</h1><span class="muted" id="invSum"></span></div><div id="lowBox"></div>
    <div class="grid filters"><input id="q" type="search" placeholder="Search brand or code" aria-label="Search brand or code" value="${esc(inv.q)}">
    <select id="fc" aria-label="Colour"></select><select id="fs" aria-label="Size"></select>
    <select id="fw" aria-label="Show"><option value="all">All shoes</option><option value="in">In stock</option><option value="low">Low stock</option><option value="out">Finished</option></select></div><div id="invList"></div>`;
  $('#q').oninput = (e) => {
    inv.q = e.target.value;
    drawInventory();
  };
  $('#fc').onchange = (e) => {
    inv.colour = e.target.value;
    drawInventory();
  };
  $('#fs').onchange = (e) => {
    inv.size = e.target.value;
    drawInventory();
  };
  $('#fw').value = inv.show;
  $('#fw').onchange = (e) => {
    inv.show = e.target.value;
    drawInventory();
  };
  drawInventory();
}

export const isLow = (n) => n <= S.settings.lowLimit;

export function drawInventory() {
  if (!$('#invList')) return;
  if (!S.ready.has('items')) {
    $('#invList').innerHTML = '<div class="empty">Loading stock…</div>';
    return;
  }
  const items = [...S.items].sort(
    (a, b) =>
      a.brand.localeCompare(b.brand, 'en', { numeric: true }) ||
      a.colour.localeCompare(b.colour) ||
      a.code.localeCompare(b.code),
  );
  const colours = [...new Map(items.map((i) => [i.colourKey, i.colour]))].sort((a, b) =>
    a[1].localeCompare(b[1]),
  );
  const sizes = sortSizes(new Set(items.flatMap((i) => Object.keys(i.sizes))));
  if (!colours.some((c) => c[0] === inv.colour)) inv.colour = '';
  if (!sizes.includes(inv.size)) inv.size = '';
  $('#fc').innerHTML =
    '<option value="">All colours</option>' +
    colours.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
  $('#fc').value = inv.colour;
  $('#fs').innerHTML =
    '<option value="">All sizes</option>' +
    sizes.map((s) => `<option value="${esc(s)}">Size ${esc(s)}</option>`).join('');
  $('#fs').value = inv.size;

  const low = items
    .map((i) => ({ i, z: sortSizes(Object.keys(i.sizes)).filter((s) => isLow(i.sizes[s])) }))
    .filter((x) => x.z.length);
  const wasOpen = $('#lowBox details')?.open;
  $('#lowBox').innerHTML = low.length
    ? `<details class="alert" ${wasOpen ? 'open' : ''}><summary>Low stock: ${low.length} ${low.length === 1 ? 'shoe needs' : 'shoes need'} buying</summary><ul>${low
        .map(
          ({ i, z }) =>
            `<li><b>${esc(shoe(i))}</b>: ${i.total === 0 ? 'finished' : z.map((s) => (i.sizes[s] ? `size ${esc(s)}, only ${pairs(i.sizes[s])} left` : `size ${esc(s)}, finished`)).join('; ')}</li>`,
        )
        .join('')}</ul></details>`
    : '';

  const k = key(inv.q),
    at = (i) => (inv.size ? (i.sizes[inv.size] ?? -1) : i.total);
  const show = items.filter(
    (i) =>
      (!k || key(i.brand).includes(k) || key(i.code).includes(k)) &&
      (!inv.colour || i.colourKey === inv.colour) &&
      (!inv.size || inv.size in i.sizes) &&
      (inv.show === 'all' ||
        (inv.show === 'in' && at(i) > 0) ||
        (inv.show === 'out' && at(i) === 0) ||
        (inv.show === 'low' && (inv.size ? isLow(at(i)) : Object.values(i.sizes).some(isLow)))),
  );
  $('#invSum').textContent =
    `${pairs(show.reduce((a, i) => a + at(i), 0))} in stock${inv.size ? ' in size ' + inv.size : ''}, ${show.length} ${show.length === 1 ? 'shoe' : 'shoes'}`;
  $('#invList').innerHTML = !items.length
    ? `<div class="empty"><h2>No stock yet</h2><p>Shoes appear here after you add a purchase.</p><button class="btn go" id="firstBuy">Add first purchase</button></div>`
    : !show.length
      ? `<div class="empty"><h2>No shoes match</h2><p>Try a different brand, colour or size.</p></div>`
      : `<div class="labels">${show
          .map(
            (
              i,
            ) => `<article class="label"><div class="t"><div><h3>${esc(i.brand)}</h3><div>${esc(i.colour)}${i.code ? ` <span class="muted">· Code ${esc(i.code)}</span>` : ''}</div></div>
      <div class="qty num">${nf.format(i.total)}<small>${i.total === 0 ? 'finished' : i.total === 1 ? 'pair left' : 'pairs left'}</small></div></div>
      <div class="ladder">${sortSizes(Object.keys(i.sizes))
        .map(
          (s) =>
            `<div class="sz ${i.sizes[s] === 0 ? 'out' : isLow(i.sizes[s]) ? 'low' : ''} ${inv.size && inv.size !== s ? 'dim' : ''}"><b>${esc(s)}</b><span class="num">${i.sizes[s]}</span></div>`,
        )
        .join('')}</div>
      <div class="foot num"><span>Purchased ${nf.format(i.purchased)}</span><span>Sold ${nf.format(i.sold)}</span><span>Last cost ${rs(i.lastCost)}</span></div></article>`,
          )
          .join('')}</div>`;
  const fb = $('#firstBuy');
  if (fb) fb.onclick = () => go('purchase');
}
