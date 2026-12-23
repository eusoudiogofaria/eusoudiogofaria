// Teste do caminho completo de um pedido, sem rede:
// D1 simulado com SQLite em memória (node:sqlite) e fetch simulado para Asaas, Melhor Envio e n8n.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import worker from '../src/index.js';
import { reembolsoAsaas } from '../src/util.js';

const { montarEmail } = createRequire(import.meta.url)('../../infra/n8n/emails/modelos.js');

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
        async run() { const r = db.prepare(conv(sql)).run(...args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; },
        async all() { return { results: db.prepare(conv(sql)).all(...args) }; },
      };
      return st;
    },
  };
}

function ambiente() {
  const eventos = [];
  const chamadas = [];
  const remessasN8n = [];
  let remessaN8nFalha = false;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    const corpo = init.body ? JSON.parse(init.body) : null;
    chamadas.push({ u, corpo, headers: init.headers });
    const resp = (d) => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.includes('/webhook/loja-remessa')) { remessasN8n.push(corpo); return remessaN8nFalha ? new Response('falhou', { status: 500 }) : resp({ ok: true }); }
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
    N8N_REMESSA_URL: 'https://n8n.test/webhook/loja-remessa',
    MELHORENVIO_WEBHOOK_SECRET: 'segredo-me', MELHORENVIO_TOKEN: 'tok-me', PAINEL_SENHA: 'senha-do-painel',
  };
  const pendentes = [];
  const ctx = { waitUntil: (p) => pendentes.push(p) };
  const chamar = async (path, { method = 'POST', body, headers = {} } = {}) => {
    const r = await worker.fetch(new Request('https://www.eusoudiogofaria.com.br' + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) }), env, ctx);
    while (pendentes.length) await pendentes.shift();
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, json: tipo.includes('json') ? await r.json() : null, texto: tipo.includes('json') ? null : await r.text(), headers: r.headers };
  };
  return { env, chamar, eventos, chamadas, remessasN8n, falharRemessa: (v) => { remessaN8nFalha = v; } };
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
  assert.equal((await chamar(env1(a.json.pedido), { headers: { cookie }, body: { rastreio: '12' } })).status, 400);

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

test('remessa: virada do dia junta os pagos, arquivo no modelo, envio registrado; painel gera e reenvia', async () => {
  const { env, chamar, remessasN8n, falharRemessa } = ambiente();
  delete env.MELHORENVIO_TOKEN;
  const tok = { 'x-loja-token': 'tok-n8n' };
  const pagar = (id) => chamar('/api/webhook/asaas', { headers: { 'asaas-access-token': 'tok-asaas' }, body: { event: 'PAYMENT_RECEIVED', payment: { externalReference: id } } });
  const a = (await chamar('/api/checkout', { body: CHECKOUT })).json.pedido;
  const b = (await chamar('/api/checkout', { body: { ...CHECKOUT, cliente: { ...CHECKOUT.cliente, nome: 'João Lima' } } })).json.pedido;
  const c = (await chamar('/api/checkout', { body: CHECKOUT })).json.pedido; // não paga
  await pagar(a); await pagar(b);

  assert.equal((await chamar('/api/interno/remessa/diaria', {})).status, 401);
  const d1 = await chamar('/api/interno/remessa/diaria', { headers: tok });
  assert.equal(d1.json.remessas.length, 1);
  const r1 = d1.json.remessas[0];
  assert.equal(r1.total, 2);
  assert.equal(r1.para, null, 'sem e-mail da transportadora ainda');
  const csv = Buffer.from(r1.arquivo.base64, 'base64').toString('utf8');
  assert.equal(csv.trim().split('\r\n').length, 3);
  assert.match(csv, /João Lima;Rua das Laranjeiras;120;;Laranjeiras;Rio de Janeiro;RJ;22240003/);
  assert.match(r1.arquivo.nome, /^remessa-alem-do-lucro-\d{4}-\d{2}-\d{2}-1\.csv$/);

  // enviado só para a equipe (sem transportadora): continua aberta e volta na próxima virada, sem pedido repetido
  assert.equal((await chamar('/api/interno/remessa/1/enviada', { headers: tok, body: { para: null } })).json.registrado, false);
  const d2 = await chamar('/api/interno/remessa/diaria', { headers: tok });
  assert.deepEqual(d2.json.remessas.map((r) => [r.id, r.total]), [[1, 2]]);

  // com o e-mail configurado e o envio confirmado, os pedidos vão para "transportadora"
  const e = await chamar('/api/painel/entrar', { body: { senha: 'senha-do-painel' } });
  const cookie = e.headers.get('set-cookie').split(';')[0];
  assert.equal((await chamar('/api/painel/config', { headers: { cookie }, body: { transportadora_email: 'Pedidos@Transportadora.com' } })).status, 200);
  assert.equal((await chamar('/api/interno/remessa/diaria', { headers: tok })).json.remessas[0].para, 'pedidos@transportadora.com');
  await chamar('/api/interno/remessa/1/enviada', { headers: tok, body: { para: 'pedidos@transportadora.com', email_id: 're_1' } });
  const st = async (id) => (await env.DB.prepare('SELECT status FROM pedidos WHERE id = ?1').bind(id).first()).status;
  assert.equal(await st(a), 'transportadora');
  assert.equal(await st(c), 'aguardando');
  assert.deepEqual((await chamar('/api/interno/remessa/diaria', { headers: tok })).json.remessas, [], 'nada novo, nada aberto');

  // painel: lista, arquivo, gerar agora sem pedidos, pagar outro e gerar agora, reenviar com falha
  const lista = await chamar('/api/painel/remessas', { method: 'GET', headers: { cookie } });
  assert.equal(lista.json.remessas[0].enviada_para, 'pedidos@transportadora.com');
  assert.equal(lista.json.transportadora_email, 'pedidos@transportadora.com');
  const arq = await chamar('/api/painel/remessas/1/arquivo', { method: 'GET', headers: { cookie } });
  assert.match(arq.headers.get('content-disposition'), /remessa-alem-do-lucro-.*-1\.csv/);
  assert.match(arq.texto, /^DESTINATARIO;ENDERECO;/);
  assert.equal((await chamar('/api/painel/remessas/enviar', { headers: { cookie }, body: { para: 'pedidos@transportadora.com' } })).status, 409);
  await pagar(c);
  const g = await chamar('/api/painel/remessas/enviar', { headers: { cookie }, body: { para: 'pedidos@transportadora.com' } });
  assert.equal(g.status, 200);
  assert.equal(g.json.remessa.id, 2);
  assert.equal(remessasN8n.at(-1).remessas[0].total, 1);
  assert.equal(remessasN8n.at(-1).manual, true);
  falharRemessa(true);
  const f = await chamar('/api/painel/remessas/enviar', { headers: { cookie }, body: { remessa_id: 1, para: 'equipe@exemplo.com' } });
  assert.equal(f.status, 502);
  assert.equal((await chamar('/api/painel/remessas/enviar', { headers: { cookie }, body: { para: 'x' } })).status, 400);
  assert.equal((await chamar('/api/painel/remessas', { method: 'GET' })).status, 401);
});

/** O e-mail como sai do nó "Montar e-mail" do fluxo gerado, que é o que o n8n roda. */
function emailDoFluxo(evento, dados) {
  const fluxo = JSON.parse(readFileSync(new URL('../../infra/n8n/fluxos/loja-emails.json', import.meta.url), 'utf8'));
  const codigo = fluxo.nodes.find((n) => n.name === 'Montar e-mail').parameters.jsCode;
  return new Function('$input', codigo)({ all: () => [{ json: { evento, dados } }] })[0].json.email;
}

test('reembolso: quanto foi devolvido e se foi parcial', () => {
  const r = (pg, parcial = true) => { const { parcial: p, valor } = reembolsoAsaas({ value: 59.9, ...pg }, 59.9, parcial); return [p, valor]; };
  const itens = (...v) => ({ refunds: v.map(([value, status]) => ({ value, status })) });
  assert.deepEqual(r({ refundedValue: 10 }), [true, 10]);
  assert.deepEqual(r(itens([10, 'DONE'], [5, 'DONE'], [20, 'PENDING'], [3, 'CANCELLED'])), [true, 15]);
  assert.deepEqual(r({ refundedValue: 10, ...itens([10, 'DONE'], [5, 'DONE']) }), [true, 15], 'o maior dos dois');
  assert.deepEqual(r({ refundedValue: 20, ...itens([5, 'DONE']) }), [true, 20]);
  assert.deepEqual(r({ refunds: null }), [true, null], 'parcial sem valor conhecido nunca usa o valor da cobrança');
  assert.deepEqual(r(itens([10, 'PENDING'])), [true, null]);
  assert.deepEqual(r(itens([20, 'DONE'], [39.9, 'DONE'])), [false, 59.9], 'parciais que somam tudo');
  assert.deepEqual(r({ refunds: null }, false), [false, 59.9]);
  assert.deepEqual(r(itens([20, 'DONE'], [39.9, 'PENDING']), false), [false, 59.9], 'total com uma parte ainda em andamento');
  assert.deepEqual(r({ refundedValue: 60.5, value: 59.9 }, false), [false, 60.5]);
  assert.deepEqual(reembolsoAsaas({}, 59.9, false).valor, undefined);
});

test('e-mail do reembolso parcial: com o valor devolvido, ou sem número quando ele não veio', async () => {
  for (const [event, pg, extra, tem, naoTem] of [
    ['PAYMENT_PARTIALLY_REFUNDED', { refunds: [{ value: 10, status: 'DONE' }] }, { valor_reembolso: 10, reembolso_parcial: true }, /reembolso parcial de (<strong>)?R\$ 10,00/, /59,90/],
    ['PAYMENT_PARTIALLY_REFUNDED', {}, { valor_reembolso: null, reembolso_parcial: true }, /Fizemos um reembolso parcial referente/, /R\$/],
    ['PAYMENT_REFUNDED', {}, { valor_reembolso: 59.9 }, /Fizemos o reembolso de (<strong>)?R\$ 59,90/, /parcial/i],
  ]) {
    const { chamar, eventos } = ambiente();
    const id = (await chamar('/api/checkout', { body: CHECKOUT })).json.pedido;
    const asaas = (ev) => chamar('/api/webhook/asaas', { body: { event: ev, payment: { externalReference: id, value: 59.9, ...pg } }, headers: { 'asaas-access-token': 'tok-asaas' } });
    await asaas('PAYMENT_RECEIVED'); await asaas(event); await asaas(event);
    const [aviso, ...outros] = eventos.filter((e) => e.evento === 'pedido.reembolsado');
    assert.equal(outros.length, 0);
    const { valor_reembolso, ...resto } = aviso.dados;
    assert.deepEqual({ valor_reembolso, ...('reembolso_parcial' in resto ? { reembolso_parcial: resto.reembolso_parcial } : {}) }, extra);
    const m = montarEmail(aviso.evento, aviso.dados);
    const f = emailDoFluxo(aviso.evento, aviso.dados);
    assert.deepEqual([f.subject, f.html, f.text], [m.assunto, m.html, m.texto], 'o fluxo foi gerado de novo');
    for (const t of [m.html, m.texto]) { assert.match(t, tem); assert.doesNotMatch(t, naoTem); }
    assert.equal(/parcial/i.test(m.assunto), event === 'PAYMENT_PARTIALLY_REFUNDED');
  }
});

test('e-mail do reembolso com o aviso da API antiga (sem dizer se foi parcial) continua o de sempre', () => {
  const base = { id: 'aaaaaaaa-1', nome: 'Mariana', email: 'm@exemplo.com', valor_total: 59.9 };
  assert.match(montarEmail('pedido.reembolsado', { ...base, valor_reembolso: 10 }).texto, /Fizemos o reembolso de R\$ 10,00 do pedido/);
  assert.match(montarEmail('pedido.reembolsado', base).texto, /Fizemos o reembolso de R\$ 59,90 do pedido/);
});
