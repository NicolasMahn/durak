import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseAction } from '../bot';
import type { Game } from '../types';
import { playOn, winShare } from './simulate';
import { seeded, table } from './testing';

const DEALS = 250;

/** Real rounds that never ended: whoever took the four equal cards attacked with them next. */
const CIRCLES = {
  'an empty stock': table({
    hands: ['Ac Kd Qc Qs Kc 7c 7h 7s 7d', 'Qh As Jd Jh 10s 10h 10c 10d', 'Ah Ad Kh 6h 9d'],
    trump: 'Qd',
    attacker: 1,
  }),
  'cards to draw but full hands': table({
    hands: ['9h Js 8s As 9d Ks 7h 7c 7s 7d', '8c 9c Jc 8h Kc Qs 6h 6s 6c 6d', 'Kd Qc Jh 10c Qh Ah'],
    trump: 'Ad',
    attacker: 1,
    stock: 10,
  }),
};

for (const [situation, start] of Object.entries(CIRCLES)) {
  test(`bots do not pass the same cards around forever with ${situation}`, () => {
    const random = seeded(1);
    let game: Game = start;
    for (let moves = 0; game.round.bout; moves++) {
      assert.ok(moves < 1000, 'the round does not end');
      game = playOn(game, (view) => chooseAction(view, random));
    }
  });
}

for (const players of [2, 4] as const) {
  test(`each level is the fool less often than the one below it, with ${players} players`, () => {
    const hard = winShare('hard', 'normal', players, DEALS);
    assert.ok(hard > 0.55, `hard against normal: ${hard}`);
    const normal = winShare('normal', 'easy', players, DEALS);
    assert.ok(normal > 0.55, `normal against easy: ${normal}`);
  });
}
