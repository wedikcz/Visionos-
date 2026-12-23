import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJsonStringify, computeSha256Hex } from './crypto';

test('computeSha256Hex matches standard NIST SHA-256 vectors', async () => {
  const emptyDigest = await computeSha256Hex('');
  assert.equal(
    emptyDigest,
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );

  const abcDigest = await computeSha256Hex('abc');
  assert.equal(
    abcDigest,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
});

test('canonicalJsonStringify and computeSha256Hex are invariant to object key order', async () => {
  const objA = { b: 2, a: 1, nested: { z: true, y: [3, { k: 'v', m: 0 }] } };
  const objB = { nested: { y: [3, { m: 0, k: 'v' }], z: true }, a: 1, b: 2 };

  assert.equal(canonicalJsonStringify(objA), canonicalJsonStringify(objB));
  const hashA = await computeSha256Hex(objA);
  const hashB = await computeSha256Hex(objB);
  assert.equal(hashA, hashB);
  assert.equal(hashA.length, 64);
});

test('computeSha256Hex changes digest when payload changes', async () => {
  const hashApproved = await computeSha256Hex({ approval_id: 'appr-1', decision: 'APPROVED' });
  const hashRejected = await computeSha256Hex({ approval_id: 'appr-1', decision: 'REJECTED' });
  assert.notEqual(hashApproved, hashRejected);
});
