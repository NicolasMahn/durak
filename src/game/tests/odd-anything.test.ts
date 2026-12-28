import { test } from 'node:test';
import { chooseOddly, simulate } from './simulate';

test('rounds of players who move oddly stay sound and end', () => {
  simulate('anything', chooseOddly);
});
