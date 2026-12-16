import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePostRef } from './pushLink.ts';

const id = '6a8c947a6b1c57f66db9cd34';

test('accepts a site link, a path or a bare id', () => {
  assert.equal(parsePostRef(`https://camoimapp.com/posts/${id}`), id);
  assert.equal(parsePostRef(`https://camoimapp.com/posts/${id}?x=1`), id);
  assert.equal(parsePostRef(`/posts/${id}`), id);
  assert.equal(parsePostRef(`  ${id.toUpperCase()} `), id);
});

test('empty is "no link"; anything else is rejected', () => {
  assert.equal(parsePostRef(''), '');
  assert.equal(parsePostRef('   '), '');
  assert.equal(parsePostRef('https://camoimapp.com/boards/free'), null);
  assert.equal(parsePostRef(`https://camoimapp.com/stays/${id}`), null);
  assert.equal(parsePostRef('hello'), null);
});
