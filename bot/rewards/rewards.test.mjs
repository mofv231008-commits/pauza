import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { playerId, solvesTower, grantSQL } from './worker.mjs';

test('only a legal solution earns a reward', () => {
  const moves = [[0,2],[0,1],[2,1],[0,2],[1,0],[1,2],[0,2]];
  assert.ok(solvesTower(moves));
  assert.equal(solvesTower(moves.slice(1)), false);
  assert.equal(solvesTower([[3,0], ...moves]), false);
  assert.equal(solvesTower({score:100}), false);
});

test('duplicate claims, insufficient funds, separate days and players', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
  const grant = db.prepare(grantSQL);
  const claim = (user,day) => grant.run({'1':'token','2':user,'3':day,'4':2,'5':7}).changes;
  assert.equal(claim('a','day1'),1);
  assert.equal(claim('a','day1'),0);
  assert.equal(claim('b','day1'),1);
  assert.equal(claim('a','day2'),1);
  assert.equal(claim('c','day2'),0);
  assert.equal(db.prepare('select sum(amount) total from pauza_rewards_v2').get().total,6);
});

test('signed Telegram identity, expiry and bot binding', async () => {
  const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
  const pub = await crypto.subtle.exportKey('raw', keys.publicKey);
  const signed = '42:WebAppData\nauth_date=1234567890\nuser={"id":123}';
  const sig = await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(signed));
  const data = new URLSearchParams({user:'{"id":123}',auth_date:'1234567890',signature:Buffer.from(sig).toString('base64url')});
  const now = 1234567890000;
  assert.equal(await playerId(data.toString(),'42',pub,now),'123');
  assert.equal(await playerId(data.toString(),'43',pub,now),null);
  assert.equal(await playerId(data.toString(),'42',pub,now+3601000),null);
  data.set('user','{"id":124}');
  assert.equal(await playerId(data.toString(),'42',pub,now),null);
});

test('the 100 PAUZA pilot stops after 1000 daily rewards', async () => {
  const {DAILY_UNITS, toUnits} = await import('./worker.mjs');
  assert.equal(DAILY_UNITS, toUnits('0.1'));
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
  const insert = db.prepare(grantSQL);
  const claim = player => insert.run({'1':'token','2':String(player),'3':'2026-12-03','4':DAILY_UNITS,'5':toUnits('100')}).changes;
  for (let player = 1; player <= 1000; player++) assert.equal(claim(player),1);
  assert.equal(claim(1001),0);
  assert.equal(db.prepare('SELECT SUM(amount) AS total FROM pauza_rewards_v2').get().total,100000000000);
});
