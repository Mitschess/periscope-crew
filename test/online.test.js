import test from 'node:test'; import assert from 'node:assert/strict';
import { guestLine, hostLine } from '../public/js/online.js';
test('a friend from the internet can only come aboard the boat with the code', () => {
  const j = JSON.parse(guestLine(JSON.stringify({ t: 'join', name: 'Budi', room: '', color: 2, boat: 'typhoon', train: true, from: 5 }), 'ABCD')); assert.deepEqual(j, { t: 'join', name: 'Budi', color: 2, room: 'ABCD' });
  assert.equal(JSON.parse(guestLine('{"t":"look","room":"WXYZ"}', 'ABCD')).room, 'ABCD'); assert.equal(JSON.parse(guestLine('{"t" : "\\u006aoin","room":""}', 'ABCD')).room, 'ABCD');
});
test('strange or oversized lines are dropped, play and voice pass', () => {
  const say = '{"t":"chat","text":"halo"}'; assert.equal(guestLine(say, 'ABCD'), say); for (const bad of ['', 'x', '5', 'null', '{', ' '.repeat(5000)]) assert.equal(guestLine(bad, 'ABCD'), null); const v = new ArrayBuffer(300); assert.equal(guestLine(v, 'ABCD'), v); assert.equal(guestLine(new ArrayBuffer(900), 'ABCD'), null); assert.equal(guestLine(undefined, 'ABCD'), null);
});
test('the addresses in the house of the host stay there', () => {
  const w = JSON.stringify({ t: 'welcome', id: 3, key: 'k', room: 'ABCD', links: ['http://192.168.1.5:3000'] }); assert.ok(!hostLine(w).includes('192.168')); assert.equal(JSON.parse(hostLine(w)).key, 'k'); const s = '{"t":"s","now":1}'; assert.equal(hostLine(s), s);
});
