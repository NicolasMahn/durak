import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simulate } from './simulate';

test('bots play fair rounds at every kind of table to the end', () => {
  const { rounds, draws, cheats } = simulate('fair');
  assert.equal(cheats, 0);
  assert.ok(draws > 0 && draws < rounds / 4, `${draws} of ${rounds} rounds had no fool`);
});
