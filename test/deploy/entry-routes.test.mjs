import test from 'node:test';
import assert from 'node:assert/strict';
import { redirectTarget, primary, legacy } from '../../deploy/entry-routes.mjs';

test('redirect project entries only, preserving query, marker and deep path hosts', () => {
  for (const origin of [...legacy, primary, 'http://127.0.0.1:4318']) {
    for (const path of ['/CoScroll', '/CoScroll/', '/coscroll', '/coscroll/']) {
      const query = '?project=lotus-sutra-zanshi&tag=a%2Fb&tag=C';
      assert.equal(redirectTarget(origin, path + query, '/CoScroll/' + query),
        (legacy.includes(origin) ? primary : origin) + '/CoScroll/' + query);
    }
    for (const suffix of ['release-health.json', '_next/static/does-not-exist.js']) {
      assert.equal(redirectTarget(origin, '/coscroll/' + suffix, '/CoScroll/' + suffix), origin + '/CoScroll/' + suffix);
    }
  }
});
