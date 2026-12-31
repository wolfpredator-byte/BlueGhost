// Cosa risulta sbloccato nelle pagine di Equipaggiamento (server/player.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOwned, ownedFilter } from '../server/player.js';

const voce = (id, extra) => ({ id, collectible: null, universal: false, tab: 't', type: 'Tipo', dmg: null, cls: 3, ...extra });
const finto = (groups) => ({ collectionIndex: () => groups });

test('Un frammento da sbloccare risulta attivo per Bungie, ma non è tuo', () => {
  const store = finto([[voce('1', { universal: true })], [voce('2', { universal: true })]]);
  const raw = { characterPlugSets: { data: { a: { plugs: { x: [{ plugItemHash: 1, enabled: true, canInsert: false }, { plugItemHash: 2, enabled: true, canInsert: true }] } } } } };
  const o = buildOwned(store, raw, 'sottoclassi');
  assert.deepEqual(o.owned, ['2']);
  assert.equal(o.total, 2);
  assert.equal(ownedFilter(store, raw, 'sottoclassi').no, '["1"]');
});

test('Basta un personaggio che ce l’ha; ciò che Bungie non segna non è né tuo né mancante', () => {
  const store = finto([[voce('1', { collectible: '10' })], [voce('2', { collectible: '20' })], [voce('3')]]);
  const raw = { characterCollectibles: { data: { a: { collectibles: { 10: { state: 1 }, 20: { state: 1 } } }, b: { collectibles: { 10: { state: 0 } } } } } };
  assert.deepEqual(ownedFilter(store, raw, 'armi'), { ok: '["1"]', no: '["2"]' });
  assert.deepEqual(buildOwned(store, raw, 'armi').unknown, ['3']);
});

test('Un’arma con il suo schema conta una volta sola, nel suo elemento', () => {
  const store = finto([[voce('1', { tab: 'schemi' }), voce('2', { collectible: '10', tab: 'armi', dmg: 7 })]]);
  const o = buildOwned(store, { profileCollectibles: { data: { collectibles: { 10: { state: 0 } } } } }, 'armi');
  assert.deepEqual([o.total, o.by.dmg[7], o.by.tab.armi], [1, [1, 1], [1, 1]]);
});
