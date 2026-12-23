// Gera uma prévia HTML de cada e-mail em ./previas, com dados de exemplo.
// node infra/n8n/emails/previa.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const aqui = dirname(fileURLToPath(import.meta.url));
const { montarEmail, MODELOS } = createRequire(import.meta.url)('./modelos.js');

const pedido = {
  id: '3f9c2a71-5b8e-4d0a-9c11-7e2f4b6a8d90', nome: 'Mariana Souza Lima', email: 'mariana@exemplo.com', celular: '21999990000',
  valor_total: 59.9, frete_nome: 'Correios PAC', pagamento_url: 'https://www.asaas.com/i/exemplo', vencimento: '2026-12-01', pago_em: '2026-11-29 10:12:00',
  rastreio: 'AN123456789BR', valor_reembolso: 59.9,
  endereco: { rua: 'Rua das Laranjeiras', numero: '120', complemento: 'apto 302', bairro: 'Laranjeiras', cidade: 'Rio de Janeiro', uf: 'RJ', cep: '22240003' },
  nota: { numero: '000123', chave: '33261112345678000199550010000001231000001234', pdf_url: 'https://exemplo.com/nfe.pdf', xml_url: 'https://exemplo.com/nfe.xml' },
};
const lead = { email: 'leitor@exemplo.com', fragil_nome: 'Saúde física', fragil_pagina: 58 };
const dir = join(aqui, 'previas'); mkdirSync(dir, { recursive: true });
const itens = [];
for (const ev of Object.keys(MODELOS)) {
  const m = montarEmail(ev, ev.startsWith('lead') ? lead : pedido, { equipe: 'contato@eusoudiogofaria.com.br' });
  const arq = ev.replace('.', '-') + '.html';
  writeFileSync(join(dir, arq), m.html);
  itens.push(`<li><a href="${arq}">${ev}</a> — ${m.assunto.replace(/</g, '&lt;')}</li>`);
}
const parcial = montarEmail('pedido.reembolsado', { ...pedido, valor_reembolso: 10, reembolso_parcial: true });
writeFileSync(join(dir, 'pedido-reembolsado-parcial.html'), parcial.html);
itens.push(`<li><a href="pedido-reembolsado-parcial.html">pedido.reembolsado (parcial)</a> — ${parcial.assunto}</li>`);
writeFileSync(join(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><title>E-mails</title><body style="font-family:system-ui;padding:32px"><h1>E-mails da loja</h1><ul style="line-height:2">${itens.join('')}</ul>`);
console.log(itens.length, 'prévias em', dir);
