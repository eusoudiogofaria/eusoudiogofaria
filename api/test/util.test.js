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

import { arquivoRemessa, REMESSA_COLUNAS, base64Utf8 } from '../src/util.js';
import { readFileSync } from 'node:fs';

test('arquivo da remessa segue o modelo da transportadora', () => {
  const csv = arquivoRemessa([{
    id: 'a1b2c3d4-0000', nome: 'Ana; Souza', email: 'ana@x.com', celular: '(21) 99999-0000', cpf: '52998224725',
    endereco: JSON.stringify({ rua: 'Rua A', numero: '10', complemento: 'apto\n2', bairro: 'Centro', cidade: 'São Paulo', uf: 'SP', cep: '01310-100' }),
  }]);
  const [cab, linha, fim] = csv.split('\r\n');
  assert.equal(cab, REMESSA_COLUNAS.join(';'));
  assert.equal(fim, '');
  const c = Object.fromEntries(REMESSA_COLUNAS.map((k, i) => [k, linha.split(';')[i]]));
  assert.equal(linha.split(';').length, 56);
  assert.equal(c.DESTINATARIO, 'Ana Souza');
  assert.equal(c.COMPLEMENTO, 'apto 2');
  assert.equal(c.CIDADE, 'São Paulo');
  assert.equal(c.CEP, '01310100');
  assert.equal(c['E-MAIL'], 'ana@x.com');
  assert.equal(c.SERIE_NOTA, '10000');
  assert.equal(c['VALOR DO ITEM 1'], '100');
  assert.equal(c.OBSERVACAO_2, 'PEDIDO A1B2C3D4');
  assert.equal(Buffer.from(base64Utf8(csv), 'base64').toString('utf8'), csv);
  // cabeçalho idêntico ao do modelo que a transportadora mandou
  const modelo = readFileSync(new URL('../../infra/transportadora/modelo-padrao.csv', import.meta.url), 'utf8');
  assert.equal(cab, modelo.split(/\r?\n/)[0]);
});
