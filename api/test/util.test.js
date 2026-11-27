import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpfValido, soDigitos } from '../src/util.js';

test('cpfValido aceita CPF válido e recusa inválidos', () => {
  assert.equal(cpfValido('52998224725'), true);
  assert.equal(cpfValido('52998224724'), false);
  assert.equal(cpfValido('11111111111'), false);
  assert.equal(cpfValido('123'), false);
});
test('soDigitos limpa máscara', () => {
  assert.equal(soDigitos('529.982.247-25'), '52998224725');
  assert.equal(soDigitos(null), '');
});
