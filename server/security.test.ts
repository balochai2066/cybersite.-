import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  hashPassword,
  resolveSafeUserPath,
  signToken,
  validateEmail,
  validatePasswordStrength,
  verifyPassword,
  verifyToken,
} from './security';

test('hashPassword and verifyPassword authenticate matching passwords and reject wrong ones', () => {
  const hash = hashPassword('CyberVault!2026');
  assert.equal(verifyPassword('CyberVault!2026', hash), true);
  assert.equal(verifyPassword('WrongPassword1', hash), false);
  assert.equal(verifyPassword('CyberVault!2026', 'malformed'), false);
});

test('validatePasswordStrength and validateEmail enforce required formats', () => {
  assert.equal(validateEmail('alex@cybersite.app'), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(validatePasswordStrength('short1').valid, false);
  assert.equal(validatePasswordStrength('onlyletters').valid, false);
  assert.equal(validatePasswordStrength('StrongPass1').valid, true);
});

test('signToken and verifyToken verify signatures and reject tampered or expired tokens', () => {
  const secret = 'test-secret-key';
  const validToken = signToken(
    { sub: 'user-1', email: 'alex@cybersite.app', type: 'session', exp: Date.now() + 60_000 },
    secret,
  );
  const decoded = verifyToken(validToken, secret);
  assert.equal(decoded?.sub, 'user-1');

  assert.equal(verifyToken(validToken + 'tamper', secret), null);
  assert.equal(verifyToken(validToken, 'wrong-secret'), null);

  const expiredToken = signToken(
    { sub: 'user-1', email: 'alex@cybersite.app', type: 'session', exp: Date.now() - 1000 },
    secret,
  );
  assert.equal(verifyToken(expiredToken, secret), null);
});

test('resolveSafeUserPath confines files strictly inside user directory', () => {
  const base = '/tmp/cybersite-vault';
  const resolved = resolveSafeUserPath(base, 'user-123', 'abc.pdf');
  assert.equal(resolved, path.resolve(base, 'user-123', 'abc.pdf'));

  assert.throws(() => resolveSafeUserPath(base, 'user-123', '../../etc/passwd'));
  assert.throws(() => resolveSafeUserPath(base, '../other', 'file.txt'));
});
