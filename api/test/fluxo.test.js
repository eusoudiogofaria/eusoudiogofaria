// Teste do caminho completo de um pedido, sem rede:
// D1 simulado com SQLite em memória (node:sqlite) e fetch simulado para Asaas, Melhor Envio e n8n.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const conv = (sql) => sql.replace(/\?(\d+)/g, '?');
  return {
    prepare(sql) {
      let args = [];
      const ordem = [...sql.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]) - 1);
      const st = {
        bind(...a) { args = ordem.map((i) => a[i] ?? null); return st; },
        async first() { return db.prepare(conv(sql)).get(...args) ?? null; },
        async run() { const r = db.prepare(conv(sql)).run(...args); return { meta: { changes: r.changes } }; },
        async all() { return { results: db.prepare(conv(sql)).all(...args) }; },
      };
      return st;
    },
  };
}

function ambiente() {
  const eventos = [];
  const chamadas = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const corpo = init.body ? JSON.parse(init.body) : null;
    chamadas.push({ u, corpo, headers: init.headers });
    const resp = (d) => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.includes('/webhook/loja')) { eventos.push(corpo); return resp({ ok: true }); }
    if (u.endsWith('/customers')) return resp({ id: 'cus_1' });
    if (u.endsWith('/payments')) return resp({ id: 'pay_1', invoiceUrl: 'https://asaas.test/i/1' });
    if (u.includes('shipment/calculate')) return resp([{ id: 1, name: 'PAC', price: '18.50', delivery_time: 6, company: { name: 'Correios' } }]);
    if (u.includes('/me/cart')) return resp({ id: 'me_ord_1' });
    throw new Error('fetch inesperado: ' + u);
  };
  const env = {
    DB: d1(), PRECO_IMPRESSO: '59.90', SITE_URL: 'https://www.eusoudiogofaria.com.br', REMETENTE_CEP: '20000000',
    ASAAS_WEBHOOK_TOKEN: 'tok-asaas', N8N_WEBHOOK_URL: 'https://n8n.test/webhook/loja', N8N_TOKEN: 'tok-n8n',
    MELHORENVIO_WEBHOOK_SECRET: 'segredo-me', MELHORENVIO_TOKEN: 'tok-me', PAINEL_SENHA: 'senha-do-painel',
  };
  const pendentes = [];
  const ctx = { waitUntil: (p) => pendentes.push(p) };
  const chamar = async (path, { method = 'POST', body, headers = {} } = {}) => {
    const r = await worker.fetch(new Request('https://www.eusoudiogofaria.com.br' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) }), env, ctx);
    while (pendentes.length) await pendentes.shift();
    return { status: r.status, json: await r.json(), headers: r.headers };
  };
  return { env, chamar, eventos, chamadas };
}

async function assinar(segredo, corpo) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(corpo)))));
}

const CHECKOUT = {
  cliente: { nome: 'Mariana Souza', email: 'mariana@exemplo.com', cpf: '529.982.247-25', celular: '(21) 99999-0000' },
  endereco: { cep: '22240-003', rua: 'Rua das Laranjeiras', numero: '120', bairro: 'Laranjeiras', cidade: 'Rio de Janeiro', uf: 'RJ' },
};

test('pedido completo: criado → pago → postado → entregue, cada e-mail uma vez', async () => {
  const { chamar, eventos, chamadas } = ambiente();

  const c = await chamar('/api/checkout', { body: CHECKOUT });
  assert.equal(c.status, 200);
  const id = c.json.pedido;
  assert.equal(eventos.at(-1).evento, 'pedido.criado');
  assert.equal(eventos.at(-1).dados.pagamento_url, 'https://asaas.test/i/1');
  assert.equal(eventos.at(-1).dados.endereco.cidade, 'Rio de Janeiro');
  assert.equal(chamadas.find((x) => x.u.endsWith('/customers')).corpo.notificationDisabled, true, 'Asaas não manda e-mail próprio');
  // o n8n recebe o token
  assert.equal(chamadas.find((x) => x.u.includes('/webhook/loja')).headers['x-loja-token'], 'tok-n8n');

  // webhook do Asaas sem token é recusado
  assert.equal((await chamar('/api/webhook/asaas', { body: { event: 'PAYMENT_RECEIVED', payment: { externalReference: id } } })).status, 401);

  const pago = { event: 'PAYMENT_RECEIVED', payment: { externalReference: id, value: 59.9 } };
  await chamar('/api/webhook/asaas', { body: pago, headers: { 'asaas-access-token': 'tok-asaas' } });
  await chamar('/api/webhook/asaas', { body: pago, headers: { 'asaas-access-token': 'tok-asaas' } }); // repetido
  assert.equal(eventos.filter((e) => e.evento === 'pedido.pago').length, 1);
  assert.equal(eventos.at(-1).dados.frete_nome, 'Correios PAC');

  // n8n consulta o pedido (lembrete): precisa do token
  assert.equal((await chamar('/api/interno/pedido/' + id, { method: 'GET' })).status, 401);
  const st = await chamar('/api/interno/pedido/' + id, { method: 'GET', headers: { 'x-loja-token': 'tok-n8n' } });
  assert.equal(st.json.pedido.status, 'separar');

  // Melhor Envio: assinatura inválida é recusada
  const postado = JSON.stringify({ event: 'order.posted', data: { id: 'me_ord_1', tracking: 'AN123456789BR' } });
  assert.equal((await chamar('/api/webhook/melhorenvio', { body: postado, headers: { 'x-me-signature': 'errada' } })).status, 401);
  await chamar('/api/webhook/melhorenvio', { body: postado, headers: { 'x-me-signature': await assinar('segredo-me', postado) } });
  await chamar('/api/webhook/melhorenvio', { body: postado, headers: { 'x-me-signature': await assinar('segredo-me', postado) } });
  const env = eventos.filter((e) => e.evento === 'pedido.enviado');
  assert.equal(env.length, 1);
  assert.equal(env[0].dados.rastreio, 'AN123456789BR');
  assert.match(env[0].dados.rastreio_url, /melhorrastreio\.com\.br\/rastreio\/AN123456789BR$/);

  const entregue = JSON.stringify({ event: 'order.delivered', data: { id: 'me_ord_1' } });
  await chamar('/api/webhook/melhorenvio', { body: entregue, headers: { 'x-me-signature': await assinar('segredo-me', entregue) } });
  assert.equal(eventos.at(-1).evento, 'pedido.entregue');
  assert.deepEqual(eventos.map((e) => e.evento), ['pedido.criado', 'pedido.pago', 'pedido.enviado', 'pedido.entregue']);
});

test('vencido avisa uma vez; pagar depois de vencido ainda vale; reembolso avisa', async () => {
  const { chamar, eventos } = ambiente();
  const id = (await chamar('/api/checkout', { body: CHECKOUT })).json.pedido;
  const h = { 'asaas-access-token': 'tok-asaas' };
  await chamar('/api/webhook/asaas', { body: { event: 'PAYMENT_OVERDUE', payment: { externalReference: id } }, headers: h });
  await chamar('/api/webhook/asaas', { body: { event: 'PAYMENT_OVERDUE', payment: { externalReference: id } }, headers: h });
  assert.equal(eventos.filter((e) => e.evento === 'pagamento.vencido').length, 1);
  await chamar('/api/webhook/asaas', { body: { event: 'PAYMENT_CONFIRMED', payment: { externalReference: id } }, headers: h });
  assert.equal(eventos.filter((e) => e.evento === 'pedido.pago').length, 1);
  await chamar('/api/webhook/asaas', { body: { event: 'PAYMENT_REFUNDED', payment: { externalReference: id, value: 59.9 } }, headers: h });
  const r = eventos.find((e) => e.evento === 'pedido.reembolsado');
  assert.equal(r.dados.valor_reembolso, 59.9);
});

test('lead do balanço vai para o n8n com o capítulo e a página', async () => {
  const { chamar, eventos } = ambiente();
  await chamar('/api/lead', { body: { email: 'Leitor@Exemplo.com', soma: 14, fragil: 'saude' } });
  assert.deepEqual(eventos[0], { evento: 'lead.balanco', dados: { email: 'leitor@exemplo.com', soma: 14, fragil_nome: 'Saúde física', fragil_pagina: 58 } });
});

test('sem Melhor Envio: cobra sem cotar frete e o pedido pago fica para envio manual', async () => {
  const { env, chamar, eventos, chamadas } = ambiente();
  delete env.MELHORENVIO_TOKEN;
  const c = await chamar('/api/checkout', { body: {
    cliente: { nome: 'Ana Teste', email: 'ana@teste.com', cpf: '529.982.247-25', celular: '(21) 99999-0000' },
    endereco: { cep: '20040-020', rua: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Rio de Janeiro', uf: 'RJ' },
  } });
  assert.equal(c.status, 200);
  assert.equal(c.json.pagamentoUrl, 'https://asaas.test/i/1');
  const pg = await chamar('/api/webhook/asaas', { headers: { 'asaas-access-token': 'tok-asaas' }, body: { event: 'PAYMENT_RECEIVED', payment: { externalReference: c.json.pedido } } });
  assert.equal(pg.status, 200);
  assert.ok(!chamadas.some((x) => x.u.includes('melhorenvio')), 'não chama o Melhor Envio');
  const p = await env.DB.prepare('SELECT status FROM pedidos WHERE id = ?1').bind(c.json.pedido).first();
  assert.equal(p.status, 'pago');
  assert.deepEqual(eventos.map((e) => e.evento), ['pedido.criado', 'pedido.pago']);
});

test('painel: senha, lista com resumo e busca, enviado com rastreio e entregue avisam o cliente uma vez', async () => {
  const { env, chamar, eventos } = ambiente();
  delete env.MELHORENVIO_TOKEN; // como está hoje: envio manual
  const a = await chamar('/api/checkout', { body: CHECKOUT });
  const b = await chamar('/api/checkout', { body: { ...CHECKOUT, cliente: { ...CHECKOUT.cliente, nome: 'João Lima', email: 'joao@exemplo.com' } } });
  await chamar('/api/webhook/asaas', { headers: { 'asaas-access-token': 'tok-asaas' }, body: { event: 'PAYMENT_RECEIVED', payment: { externalReference: a.json.pedido } } });

  // sem cookie e com senha errada: nada
  assert.equal((await chamar('/api/painel/pedidos', { method: 'GET' })).status, 401);
  assert.equal((await chamar('/api/painel/entrar', { body: { senha: 'errada' } })).status, 401);
  assert.equal((await chamar('/api/painel/pedidos', { method: 'GET', headers: { cookie: 'painel=99999999999999.falsa' } })).status, 401);

  const e = await chamar('/api/painel/entrar', { body: { senha: 'senha-do-painel' } });
  assert.equal(e.status, 200);
  const setCookie = e.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly; Secure; SameSite=Strict/);
  const cookie = setCookie.split(';')[0];
  const get = (q = '') => chamar('/api/painel/pedidos' + q, { method: 'GET', headers: { cookie } });

  const l = await get();
  assert.equal(l.status, 200);
  assert.equal(l.json.pedidos.length, 2);
  assert.deepEqual({ vendidos: l.json.resumo.vendidos, receita: l.json.resumo.receita, enviar: l.json.resumo.enviar, aguardando: l.json.resumo.aguardando }, { vendidos: 1, receita: 59.9, enviar: 1, aguardando: 1 });
  assert.equal((await get('?status=enviar')).json.pedidos[0].id, a.json.pedido);
  assert.equal((await get('?q=joao')).json.pedidos[0].id, b.json.pedido);
  assert.equal((await get('?q=' + a.json.pedido.slice(0, 8).toUpperCase())).json.pedidos.length, 1);

  const env1 = (id) => `/api/painel/pedidos/${id}/enviado`;
  // não pago ainda não pode ser enviado; rastreio é obrigatório
  assert.equal((await chamar(env1(b.json.pedido), { headers: { cookie }, body: { rastreio: 'AB123456789BR' } })).status, 409);
  assert.equal((await chamar(env1(a.json.pedido), { headers: { cookie }, body: { rastreio: '' } })).status, 400);

  const antes = eventos.length;
  const s = await chamar(env1(a.json.pedido), { headers: { cookie }, body: { rastreio: 'ab 123 456 789 br' } });
  assert.equal(s.status, 200);
  assert.equal(s.json.pedido.status, 'enviado');
  assert.equal(s.json.pedido.rastreio, 'AB123456789BR');
  assert.equal((await chamar(env1(a.json.pedido), { headers: { cookie }, body: { rastreio: 'AB123456789BR' } })).status, 409, 'não avisa duas vezes');
  const t = await chamar(`/api/painel/pedidos/${a.json.pedido}/entregue`, { headers: { cookie } });
  assert.equal(t.json.pedido.status, 'entregue');
  assert.deepEqual(eventos.slice(antes).map((x) => x.evento), ['pedido.enviado', 'pedido.entregue']);
  assert.equal(eventos[antes].dados.rastreio, 'AB123456789BR');

  // sem a senha configurada, o painel fica fechado
  delete env.PAINEL_SENHA;
  assert.equal((await get()).status, 401);
  assert.equal((await chamar('/api/painel/entrar', { body: { senha: '' } })).status, 503);
});
