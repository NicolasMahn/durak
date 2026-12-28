import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simulate } from './simulate';

test('bots use every trick where that is allowed, and only some are caught', () => {
  const { cheats, caught, accusedWrongly } = simulate('anything');
  assert.ok(caught > cheats / 5 && caught < (cheats * 4) / 5, `${caught} of ${cheats} were caught`);
  assert.equal(accusedWrongly, 0);
});
