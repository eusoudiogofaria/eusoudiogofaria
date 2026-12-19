// Gera os fluxos do n8n (JSON) a partir de emails/modelos.js.
//   node infra/n8n/gerar-fluxo.mjs   →  infra/n8n/fluxos/*.json
// Depois, no servidor:  n8n import:workflow --separate --input=/caminho/fluxos
//
// Fluxo "Loja · E-mails"
//   Webhook POST /webhook/loja (cabeçalho X-Loja-Token)
//     → Preparar: separa o que sai agora e o que é agendado
//     → agora ............................ Montar e-mail → Resend, e Montar WhatsApp → Meta (se houver celular e modelo)
//     → lembrete (pedido.criado) ......... espera 20 h → consulta a API → ainda aguardando? → lembrete
//     → acompanhamento (pedido.entregue) . espera 10 dias → "como está a leitura?"
// Fluxo "Loja · Erros": qualquer falha nos fluxos da loja vira um e-mail para a equipe.
// Fluxo "Loja · Remessa": na virada do dia, o arquivo dos pedidos pagos vai por e-mail para a transportadora.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const semModule = (t) => t.replace(/\nif \(typeof module[^\n]*\n?/, '\n');
const modelos = semModule(readFileSync(join(aqui, 'emails/modelos.js'), 'utf8'));
const mensagensWa = semModule(readFileSync(join(aqui, '../whatsapp/mensagens.js'), 'utf8'));

// ---- configuração (não há segredos aqui; as chaves ficam nas credenciais do n8n)
const CFG = {
  remetente: 'Além do Lucro <alemdolucro@eusoudiogofaria.com.br>', // só envia; não recebe respostas
  responderPara: 'contato@eusoudiogofaria.com.br', // se alguém clicar em responder, vai para o suporte
  equipe: 'contato@eusoudiogofaria.com.br', // recebe o aviso de pedido pago e os alertas de erro
  api: 'https://www.eusoudiogofaria.com.br/api', // API da loja (consulta o status do pedido)
  esperaLembreteHoras: 20,
  esperaAcompanhamentoDias: 10,
};
const CRED = {
  token: { id: 'lojaTokenApi0001', name: 'Loja · token da API' },
  resend: { id: 'resendApiKey0001', name: 'Resend' },
  whatsapp: { id: 'whatsappToken001', name: 'WhatsApp · token da Meta' },
};
const WA_NUMERO_ID = '1432223109980617'; // +55 21 97444-7046

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const pos = (x, y) => [x, y];

// --------------------------------------------------------------- código dos nós
const codPreparar = `// Recebe { evento, dados } da API e decide o que sai agora e o que fica agendado.
const corpo = $json.body || $json;
const evento = String(corpo.evento || '');
const dados = corpo.dados || {};
if (!evento) throw new Error('Evento ausente');
const saida = [{ json: { quando: 'agora', evento, dados } }];
if (evento === 'pedido.pago') saida.push({ json: { quando: 'agora', evento: 'equipe.novo_pedido', dados } });
if (evento === 'pedido.criado') saida.push({ json: { quando: 'lembrete', evento: 'pagamento.lembrete', dados } });
if (evento === 'pedido.entregue') saida.push({ json: { quando: 'acompanhamento', evento: 'leitura.acompanhamento', dados } });
return saida;`;

const codMontar = `// Modelos de e-mail: cópia de infra/n8n/emails/modelos.js (gerada por gerar-fluxo.mjs). Edite lá e gere de novo.
${modelos}
const CFG = ${JSON.stringify({ equipe: CFG.equipe })};
const saida = [];
for (const item of $input.all()) {
  const { evento, dados } = item.json;
  const m = montarEmail(evento, dados, CFG);
  if (!m || !m.para) continue;
  const chave = [evento, dados.id || dados.email || '', m.para].join(':');
  saida.push({ json: {
    idempotencia: chave.slice(0, 256),
    email: {
      from: ${JSON.stringify(CFG.remetente)},
      reply_to: ${JSON.stringify(CFG.responderPara)},
      to: [m.para],
      subject: m.assunto,
      html: m.html,
      text: m.texto,
      tags: m.tags,
      ...(m.anexos.length ? { attachments: m.anexos.map((a) => ({ filename: a.nome, path: a.url })) } : {}),
    },
  } });
}
return saida;`;

const codLembrete = `// Usa os dados atuais do pedido (vindos da API) para montar o lembrete.
const p = $json.pedido || {};
return { json: { evento: 'pagamento.lembrete', dados: p } };`;

const codMontarWa = `// Mensagens de WhatsApp: cópia de infra/whatsapp/mensagens.js (gerada por gerar-fluxo.mjs). Edite lá e gere de novo.
${mensagensWa}
const saida = [];
for (const item of $input.all()) {
  const m = montarWhatsApp(item.json.evento, item.json.dados);
  if (m) saida.push({ json: m });
}
return saida;`;

// --------------------------------------------------------------- nós
// WhatsApp: roda depois do e-mail. Sem celular, ou evento sem modelo, não sai nada.
const montarWa = (n, x, y, nome) => ({
  id: id(n), name: nome, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(x, y),
  parameters: { jsCode: codMontarWa },
});
const enviarWa = (n, x, y, nome) => ({
  id: id(n), name: nome, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(x, y),
  parameters: {
    method: 'POST', url: `https://graph.facebook.com/v23.0/${WA_NUMERO_ID}/messages`,
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.mensagem) }}',
    options: {},
  },
  credentials: { httpHeaderAuth: CRED.whatsapp },
  retryOnFail: true, maxTries: 2, waitBetweenTries: 5000,
});
const resend = (n, x, y, nome = 'Enviar pelo Resend') => ({
  id: id(n), name: nome, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(x, y),
  parameters: {
    method: 'POST', url: 'https://api.resend.com/emails',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
    sendHeaders: true, headerParameters: { parameters: [{ name: 'Idempotency-Key', value: '={{ $json.idempotencia }}' }] },
    sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.email) }}',
    options: { batching: { batch: { batchSize: 2, batchInterval: 1100 } }, retry: undefined },
  },
  credentials: { httpHeaderAuth: CRED.resend },
  retryOnFail: true, maxTries: 3, waitBetweenTries: 5000,
});
const montar = (n, x, y, nome) => ({
  id: id(n), name: nome, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(x, y),
  parameters: { jsCode: codMontar },
});

const nos = [
  {
    id: id(1), name: 'Evento da loja', type: 'n8n-nodes-base.webhook', typeVersion: 2.1, position: pos(0, 300),
    webhookId: '5b0f3c1e-7a42-4d6b-9e5f-2c8a1d4e6f01',
    parameters: { httpMethod: 'POST', path: 'loja', authentication: 'headerAuth', responseMode: 'onReceived', options: {} },
    credentials: { httpHeaderAuth: CRED.token },
  },
  { id: id(2), name: 'Preparar', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(240, 300), parameters: { jsCode: codPreparar } },
  {
    id: id(3), name: 'Quando enviar', type: 'n8n-nodes-base.switch', typeVersion: 3.2, position: pos(480, 300),
    parameters: {
      rules: {
        values: ['agora', 'lembrete', 'acompanhamento'].map((q) => ({
          conditions: {
            options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
            conditions: [{ leftValue: '={{ $json.quando }}', rightValue: q, operator: { type: 'string', operation: 'equals' } }],
            combinator: 'and',
          },
          renameOutput: true, outputKey: q,
        })),
      },
      options: {},
    },
  },
  montar(4, 760, 120, 'Montar e-mail'),
  resend(5, 1000, 120),

  { id: id(6), name: `Esperar ${CFG.esperaLembreteHoras} h`, type: 'n8n-nodes-base.wait', typeVersion: 1.1, position: pos(760, 320), webhookId: '5b0f3c1e-7a42-4d6b-9e5f-2c8a1d4e6f02', parameters: { amount: CFG.esperaLembreteHoras, unit: 'hours' } },
  {
    id: id(7), name: 'Consultar pedido', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(1000, 320),
    parameters: {
      url: `=${CFG.api}/interno/pedido/{{ $json.dados.id }}`,
      authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: {},
    },
    credentials: { httpHeaderAuth: CRED.token },
    retryOnFail: true, maxTries: 3, waitBetweenTries: 5000,
  },
  {
    id: id(8), name: 'Ainda aguardando?', type: 'n8n-nodes-base.if', typeVersion: 2.2, position: pos(1240, 320),
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 },
        conditions: [{ leftValue: '={{ $json.pedido.status }}', rightValue: 'aguardando', operator: { type: 'string', operation: 'equals' } }],
        combinator: 'and',
      },
      options: {},
    },
  },
  { id: id(9), name: 'Dados do lembrete', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(1480, 300), parameters: { jsCode: codLembrete, mode: 'runOnceForEachItem' } },
  montar(10, 1720, 300, 'Montar lembrete'),
  resend(11, 1960, 300, 'Enviar lembrete'),

  { id: id(12), name: `Esperar ${CFG.esperaAcompanhamentoDias} dias`, type: 'n8n-nodes-base.wait', typeVersion: 1.1, position: pos(760, 520), webhookId: '5b0f3c1e-7a42-4d6b-9e5f-2c8a1d4e6f03', parameters: { amount: CFG.esperaAcompanhamentoDias, unit: 'days' } },
  montar(13, 1000, 520, 'Montar acompanhamento'),
  resend(14, 1240, 520, 'Enviar acompanhamento'),

  montarWa(16, 760, -60, 'Montar WhatsApp'),
  enviarWa(17, 1000, -60, 'Enviar WhatsApp'),
  montarWa(18, 1720, 140, 'Montar WhatsApp do lembrete'),
  enviarWa(19, 1960, 140, 'Enviar WhatsApp do lembrete'),

  {
    id: id(15), name: 'Sobre este fluxo', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: pos(-40, -120),
    parameters: {
      width: 720, height: 340, color: 7,
      content: `## Loja · E-mails\nA API da loja chama **POST /webhook/loja** com o cabeçalho \`X-Loja-Token\` e o corpo \`{ "evento": "...", "dados": { ...pedido } }\`.\n\nEventos: pedido.criado · pedido.pago · pedido.enviado · pedido.entregue · pagamento.vencido · pedido.reembolsado · nota.emitida · lead.balanco\n\nAgendados: lembrete de pagamento ${CFG.esperaLembreteHoras} h depois do pedido (só se ainda não pagou) e "como está a leitura?" ${CFG.esperaAcompanhamentoDias} dias depois da entrega.\n\nWhatsApp: os eventos com modelo aprovado também saem por WhatsApp quando o pedido tem celular.\n\n**Os modelos não são editados aqui.** A fonte é \`infra/n8n/emails/modelos.js\` (e-mail) e \`infra/whatsapp/mensagens.js\` (WhatsApp) no repositório. Depois de editar, rode \`node infra/n8n/gerar-fluxo.mjs\` e importe de novo.`,
    },
  },
];

const conexoes = {
  'Evento da loja': { main: [[{ node: 'Preparar', type: 'main', index: 0 }]] },
  Preparar: { main: [[{ node: 'Quando enviar', type: 'main', index: 0 }]] },
  'Quando enviar': { main: [
    [{ node: 'Montar e-mail', type: 'main', index: 0 }, { node: 'Montar WhatsApp', type: 'main', index: 0 }],
    [{ node: `Esperar ${CFG.esperaLembreteHoras} h`, type: 'main', index: 0 }],
    [{ node: `Esperar ${CFG.esperaAcompanhamentoDias} dias`, type: 'main', index: 0 }],
  ] },
  'Montar e-mail': { main: [[{ node: 'Enviar pelo Resend', type: 'main', index: 0 }]] },
  [`Esperar ${CFG.esperaLembreteHoras} h`]: { main: [[{ node: 'Consultar pedido', type: 'main', index: 0 }]] },
  'Consultar pedido': { main: [[{ node: 'Ainda aguardando?', type: 'main', index: 0 }]] },
  'Ainda aguardando?': { main: [[{ node: 'Dados do lembrete', type: 'main', index: 0 }], []] },
  'Dados do lembrete': { main: [[{ node: 'Montar lembrete', type: 'main', index: 0 }, { node: 'Montar WhatsApp do lembrete', type: 'main', index: 0 }]] },
  'Montar WhatsApp': { main: [[{ node: 'Enviar WhatsApp', type: 'main', index: 0 }]] },
  'Montar WhatsApp do lembrete': { main: [[{ node: 'Enviar WhatsApp do lembrete', type: 'main', index: 0 }]] },
  'Montar lembrete': { main: [[{ node: 'Enviar lembrete', type: 'main', index: 0 }]] },
  [`Esperar ${CFG.esperaAcompanhamentoDias} dias`]: { main: [[{ node: 'Montar acompanhamento', type: 'main', index: 0 }]] },
  'Montar acompanhamento': { main: [[{ node: 'Enviar acompanhamento', type: 'main', index: 0 }]] },
};

const FLUXO_ERROS = 'lojaErros0000001';
const emails = {
  id: 'lojaEmails000001', name: 'Loja · E-mails', active: false, nodes: nos, connections: conexoes,
  settings: { availableInMCP: true, executionOrder: 'v1', timezone: 'America/Sao_Paulo', errorWorkflow: FLUXO_ERROS, saveDataSuccessExecution: 'all', saveManualExecutions: true },
  pinData: {}, tags: [],
};

// --------------------------------------------------------------- fluxo de erros
const codErro = `const e = $json.execution || {};
const w = $json.workflow || {};
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const msg = (e.error && (e.error.message || e.error.description)) || 'erro sem mensagem';
return [{ json: {
  idempotencia: 'erro:' + (e.id || Date.now()),
  email: {
    from: ${JSON.stringify(CFG.remetente)},
    to: [${JSON.stringify(CFG.equipe)}],
    subject: '[n8n] Falha no fluxo ' + (w.name || ''),
    html: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5"><p><b>Fluxo:</b> ' + esc(w.name) + '</p><p><b>Nó:</b> ' + esc(e.lastNodeExecuted) + '</p><p><b>Erro:</b> ' + esc(msg) + '</p>' + (e.url ? '<p><a href="' + e.url + '">Abrir a execução no n8n</a></p>' : '') + '</div>',
    text: 'Fluxo: ' + w.name + '\\nNó: ' + e.lastNodeExecuted + '\\nErro: ' + msg + (e.url ? '\\n' + e.url : ''),
    tags: [{ name: 'tipo', value: 'alerta' }],
  },
} }];`;
const erros = {
  id: FLUXO_ERROS, name: 'Loja · Erros', active: false,
  nodes: [
    { id: id(101), name: 'Falha em um fluxo', type: 'n8n-nodes-base.errorTrigger', typeVersion: 1, position: pos(0, 0), parameters: {} },
    { id: id(102), name: 'Montar alerta', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(240, 0), parameters: { jsCode: codErro } },
    resend(103, 480, 0, 'Enviar alerta'),
  ],
  connections: {
    'Falha em um fluxo': { main: [[{ node: 'Montar alerta', type: 'main', index: 0 }]] },
    'Montar alerta': { main: [[{ node: 'Enviar alerta', type: 'main', index: 0 }]] },
  },
  settings: { availableInMCP: true, executionOrder: 'v1', timezone: 'America/Sao_Paulo' }, pinData: {}, tags: [],
};

// --------------------------------------------------------------- fluxo da remessa (transportadora)
// Todo dia às 00:01 (Brasília) pede à API a remessa do dia (pedidos pagos ainda sem remessa, mais as que
// ficaram sem envio) e manda o arquivo por e-mail à transportadora, com cópia para a equipe.
// O painel usa o webhook /webhook/loja-remessa para gerar ou reenviar na hora (espera a resposta).
const codRemessa = `// Uma remessa por e-mail. Sem e-mail da transportadora configurado no painel, vai só para a equipe, com aviso.
const corpo = $json.body || $json;
const equipe = ${JSON.stringify(CFG.equipe)};
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const saida = [];
for (const r of corpo.remessas || []) {
  const para = r.para || null;
  const qtd = r.total === 1 ? '1 pedido' : r.total + ' pedidos';
  const linhas = (r.pedidos || []).map((p) => '<tr><td style="padding:4px 12px 4px 0">#' + esc(p.numero) + '</td><td style="padding:4px 12px 4px 0">' + esc(p.nome) + '</td><td style="padding:4px 0">' + esc(p.cidade) + '/' + esc(p.uf) + '</td></tr>').join('');
  saida.push({ json: {
    remessa_id: r.id,
    para,
    idempotencia: ['remessa', r.id, para || 'equipe', corpo.manual ? Date.now() : 'diaria'].join(':'),
    email: {
      from: ${JSON.stringify(CFG.remetente)},
      reply_to: ${JSON.stringify(CFG.responderPara)},
      to: [para || equipe],
      ...(para && para !== equipe ? { cc: [equipe] } : {}),
      subject: (para ? '' : '[SEM E-MAIL DA TRANSPORTADORA] ') + 'Remessa Além do Lucro · ' + r.data + ' · ' + qtd,
      html: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#161412">'
        + (para ? '' : '<p style="color:#A23B2A"><b>O e-mail da transportadora não está configurado no painel.</b> Este arquivo não foi enviado a ela; configure em Remessas e reenvie.</p>')
        + '<p>Olá. Segue em anexo a remessa nº ' + r.id + ' do livro <b>Além do Lucro</b>, com ' + qtd + ' para entrega (arquivo no modelo padrão).</p>'
        + '<table style="border-collapse:collapse;font-size:14px">' + linhas + '</table>'
        + '<p>Dúvidas: ' + ${JSON.stringify(CFG.responderPara)} + '.</p></div>',
      text: 'Remessa nº ' + r.id + ' do livro Além do Lucro, ' + qtd + ', arquivo em anexo.\\n' + (r.pedidos || []).map((p) => '#' + p.numero + ' ' + p.nome + ' (' + p.cidade + '/' + p.uf + ')').join('\\n'),
      attachments: [{ filename: r.arquivo.nome, content: r.arquivo.base64 }],
      tags: [{ name: 'tipo', value: 'remessa' }],
    },
  } });
}
return saida;`;

const remessa = {
  id: 'lojaRemessa00001', name: 'Loja · Remessa', active: false,
  nodes: [
    {
      id: id(201), name: 'Virada do dia (00:01)', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: pos(0, 0),
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '1 0 * * *' }] } },
    },
    {
      id: id(202), name: 'Gerar remessa do dia', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(240, 0),
      parameters: {
        method: 'POST', url: `${CFG.api}/interno/remessa/diaria`,
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: {},
      },
      credentials: { httpHeaderAuth: CRED.token },
      retryOnFail: true, maxTries: 3, waitBetweenTries: 5000,
    },
    {
      id: id(203), name: 'Envio pelo painel', type: 'n8n-nodes-base.webhook', typeVersion: 2.1, position: pos(0, 220),
      webhookId: '5b0f3c1e-7a42-4d6b-9e5f-2c8a1d4e6f10',
      parameters: { httpMethod: 'POST', path: 'loja-remessa', authentication: 'headerAuth', responseMode: 'lastNode', responseData: 'firstEntryJson', options: {} },
      credentials: { httpHeaderAuth: CRED.token },
    },
    { id: id(204), name: 'Montar e-mail da remessa', type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(480, 100), parameters: { jsCode: codRemessa } },
    resend(205, 720, 100, 'Enviar remessa'),
    {
      id: id(206), name: 'Registrar envio na API', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(960, 100),
      parameters: {
        method: 'POST', url: `=${CFG.api}/interno/remessa/{{ $('Montar e-mail da remessa').item.json.remessa_id }}/enviada`,
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: "={{ JSON.stringify({ para: $('Montar e-mail da remessa').item.json.para, email_id: $json.id }) }}",
        options: {},
      },
      credentials: { httpHeaderAuth: CRED.token },
      retryOnFail: true, maxTries: 3, waitBetweenTries: 5000,
    },
    {
      id: id(207), name: 'Sobre este fluxo', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: pos(-40, -260),
      parameters: {
        width: 760, height: 230, color: 7,
        content: `## Loja · Remessa (transportadora)\nTodo dia às **00:01** pede à API a remessa do dia (pedidos pagos ainda sem remessa + remessas que ficaram sem envio) e manda o arquivo CSV, no modelo padrão da transportadora, para o e-mail configurado no painel (com cópia para ${CFG.equipe}). Sem e-mail configurado, vai só para a equipe com aviso.\n\nO painel (/painel → Remessas) chama **POST /webhook/loja-remessa** para gerar ou reenviar na hora e espera a resposta.\n\nGerado por \`infra/n8n/gerar-fluxo.mjs\`. Não edite aqui.`,
      },
    },
  ],
  connections: {
    'Virada do dia (00:01)': { main: [[{ node: 'Gerar remessa do dia', type: 'main', index: 0 }]] },
    'Gerar remessa do dia': { main: [[{ node: 'Montar e-mail da remessa', type: 'main', index: 0 }]] },
    'Envio pelo painel': { main: [[{ node: 'Montar e-mail da remessa', type: 'main', index: 0 }]] },
    'Montar e-mail da remessa': { main: [[{ node: 'Enviar remessa', type: 'main', index: 0 }]] },
    'Enviar remessa': { main: [[{ node: 'Registrar envio na API', type: 'main', index: 0 }]] },
  },
  settings: { availableInMCP: true, executionOrder: 'v1', timezone: 'America/Sao_Paulo', errorWorkflow: FLUXO_ERROS, saveDataSuccessExecution: 'all', saveManualExecutions: true },
  pinData: {}, tags: [],
};

const dir = join(aqui, 'fluxos'); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'loja-emails.json'), JSON.stringify(emails, null, 2));
writeFileSync(join(dir, 'loja-erros.json'), JSON.stringify(erros, null, 2));
writeFileSync(join(dir, 'loja-remessa.json'), JSON.stringify(remessa, null, 2));
console.log('fluxos gerados em', dir);
