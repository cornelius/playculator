import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parseValue,
  normalizeGame,
  playerTotal,
  standings,
  parseCategoryLines,
  categoryLines,
} from '../js/scoring.js';

const faraway = normalizeGame(JSON.parse(readFileSync(new URL('../games/faraway.json', import.meta.url)))).game;

test('all bundled game configs are valid', () => {
  const files = JSON.parse(readFileSync(new URL('../games/index.json', import.meta.url)));
  for (const f of files) {
    const cfg = JSON.parse(readFileSync(new URL(`../games/${f}`, import.meta.url)));
    assert.deepEqual(normalizeGame(cfg).errors, [], f);
  }
});

test('parseValue', () => {
  assert.equal(parseValue('12'), 12);
  assert.equal(parseValue(' 1,5 '), 1.5);
  assert.equal(parseValue('-3'), -3);
  assert.equal(parseValue(''), null);
  assert.equal(parseValue('-'), null);
  assert.equal(parseValue('abc'), null);
});

test('faraway: 8 region cards + sanctuaries, highest wins, lowest card sum breaks ties', () => {
  assert.equal(faraway.categories.length, 9);
  assert.equal(faraway.categories[0].label, 'Card 8');
  assert.equal(faraway.winner, 'highest');
  assert.equal(faraway.tiebreaker.winner, 'lowest');
});

test('playerTotal sums with multipliers', () => {
  const game = normalizeGame({
    name: 'X',
    categories: [{ label: 'A' }, { label: 'B', multiplier: 3 }, { label: 'C', multiplier: -1 }],
  }).game;
  assert.equal(playerTotal(game, { a: '2', b: '4', c: '5' }), 2 + 12 - 5);
  assert.equal(playerTotal(game, {}), 0);
});

test('standings with tiebreaker', () => {
  const scores = [
    { r8: '10', r7: '5' }, // 15
    { r8: '15' }, // 15
    { r8: '20' }, // 20
    { r8: '1' }, // 1
  ];
  const st = standings(faraway, scores, ['200', '150', '', '']);
  assert.deepEqual(
    st.map((r) => r.rank),
    [3, 2, 1, 4],
  );
});

test('standings share ranks on full tie', () => {
  const st = standings(faraway, [{ r8: '5' }, { r8: '5' }, { r8: '3' }], ['10', '10', '']);
  assert.deepEqual(
    st.map((r) => r.rank),
    [1, 1, 3],
  );
});

test('lowest-wins games', () => {
  const game = normalizeGame({ name: 'Golf', winner: 'lowest', categories: [{ label: 'Loch 1' }] }).game;
  const st = standings(game, [{ 'loch-1': '5' }, { 'loch-1': '3' }]);
  assert.deepEqual(
    st.map((r) => r.rank),
    [2, 1],
  );
});

test('normalizeGame reports errors and dedupes ids', () => {
  assert.ok(normalizeGame({}).errors.length > 0);
  assert.ok(normalizeGame({ name: 'X', categories: [] }).errors.length > 0);
  const g = normalizeGame({ name: 'X', categories: [{ label: 'A' }, { label: 'A' }] }).game;
  assert.deepEqual(
    g.categories.map((c) => c.id),
    ['a', 'a-2'],
  );
});

test('category line format round-trips', () => {
  const text = 'Gold; 3; per coin\nPenalties; -1\nRound 1';
  const cats = parseCategoryLines(text);
  assert.deepEqual(cats, [
    { label: 'Gold', multiplier: 3, hint: 'per coin' },
    { label: 'Penalties', multiplier: -1 },
    { label: 'Round 1' },
  ]);
  assert.equal(categoryLines(cats), text);
});

test('invalid tiebreaker winner is rejected, omitted defaults to highest', () => {
  const base = { name: 'X', categories: [{ label: 'A' }] };
  assert.ok(normalizeGame({ ...base, tiebreaker: { label: 'T', winner: 'lowset' } }).errors.length > 0);
  assert.equal(normalizeGame({ ...base, tiebreaker: { label: 'T' } }).game.tiebreaker.winner, 'highest');
});

test('invalid factor in category line is rejected', () => {
  const cats = parseCategoryLines('Gold; abc');
  assert.ok(normalizeGame({ name: 'X', categories: cats }).errors.length > 0);
  assert.deepEqual(parseCategoryLines('Gold; ; per coin'), [{ label: 'Gold', hint: 'per coin' }]);
});
