// Funções puras, testáveis sem o ambiente do Worker.
export const soDigitos = (s) => String(s || '').replace(/\D/g, '');
export const round2 = (n) => Math.round(n * 100) / 100;
/**
 * Quanto o Asaas já devolveu da cobrança: o maior entre "refundedValue" e a soma dos reembolsos feitos (refunds, DONE).
 * Vazio quando o aviso não diz. Com "andamento", conta também os que ainda não foram concluídos.
 */
export function valorDevolvido(pg, andamento = false) {
  const conta = (x) => x?.status === 'DONE' || (andamento && x?.status !== 'CANCELLED');
  const soma = (Array.isArray(pg.refunds) ? pg.refunds : []).filter(conta).reduce((t, x) => t + (Number(x?.value) || 0), 0);
  return Math.max(Number(pg.refundedValue) || 0, round2(soma)) || null;
}
/**
 * O reembolso de um aviso do Asaas. Parciais que somam tudo o que foi pago são um total.
 * "valor" é o que se diz ao comprador: no total sem refundedValue, nunca menos que o valor da
 * cobrança (uma parte pode ainda estar em andamento); no parcial desconhecido fica vazio.
 */
export function reembolsoAsaas(pg, valorTotal, avisoParcial) {
  const devolvido = valorDevolvido(pg);
  const pago = round2(Math.max(Number(valorTotal) || 0, Number(pg.value) || 0));
  const parcial = avisoParcial && !(devolvido && round2(devolvido) >= pago);
  const valor = parcial || Number(pg.refundedValue) ? devolvido : Math.max(devolvido || 0, Number(pg.value) || 0) || undefined;
  return { parcial, devolvido, pago, valor };
}
export const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));
export const escapar = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
// compara segredos sem vazar o tamanho do prefixo igual pelo tempo de resposta
export function iguaisSeguro(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

// ---------------------------------------------------------------- remessa para a transportadora
// Arquivo no "MODELO PADRÃO" que a transportadora mandou: CSV com ponto e vírgula, uma linha por pedido,
// 56 colunas nesta ordem. Os valores fixos copiam a linha de exemplo do modelo; confirme com a transportadora.
export const REMESSA_COLUNAS = ['DESTINATARIO', 'ENDERECO', 'NUMERO', 'COMPLEMENTO', 'BAIRRO', 'CIDADE', 'UF', 'CEP', 'TELEFONE', 'FINANCEIRO', 'REGISTRO', 'PESO', 'ALTURA', 'LARGURA', 'COMPRIMENTO', 'CUBICO', 'NOTA', 'SERIE_NOTA', 'DECLARADO', 'VALOR_COBRAR', 'ADICIONAIS', 'CONTRATO', 'ADMINISTRATIVO', 'CARTAO', 'E-MAIL', 'OBSERVACAO_1', 'OBSERVACAO_2', 'OBSERVACAO_3', 'DES_OBJETO', 'ID_DO_VOLUME', 'QTD_DE_VOLUMES', 'COD_CLIENTE_VISUAL', 'TELEFONE_CELULAR', 'AOS CUIDADOS', 'IE/RG', 'CPF/CNPJ', 'OBSERVACAO_4', 'OBSERVACAO_5', 'ENTREGA_VIZINHO', 'DATA_NOTA', 'PROTOCOLO_NOTA', 'CHAVE_ACESSO', 'OBS_NOTA', 'DESCRICAO 1', 'QUANTIDADE 1', 'VALOR DO ITEM 1', 'DESCRICAO 2', 'QUANTIDADE 2', 'VALOR DO ITEM 2', 'DESCRICAO 3', 'QUANTIDADE 3', 'VALOR DO ITEM 3', 'DESCRICAO 4', 'QUANTIDADE 4', 'VALOR DO ITEM 4', 'RFID'];
export const REMESSA_FIXOS = { SERIE_NOTA: '10000', OBSERVACAO_1: 'LIVRO', DES_OBJETO: 'LIVRO', 'DESCRICAO 1': 'LIVRO', 'QUANTIDADE 1': '1', 'VALOR DO ITEM 1': '100' };

// ponto e vírgula e quebras de linha quebrariam a coluna; o resto vai como está
const celula = (v) => String(v ?? '').replace(/[;\r\n\t"]+/g, ' ').replace(/\s+/g, ' ').trim();

export function arquivoRemessa(pedidos) {
  const linhas = pedidos.map((p) => {
    let e = {};
    try { e = JSON.parse(p.endereco || '{}') || {}; } catch (x) {}
    const v = {
      ...REMESSA_FIXOS,
      DESTINATARIO: p.nome, ENDERECO: e.rua, NUMERO: e.numero, COMPLEMENTO: e.complemento, BAIRRO: e.bairro,
      CIDADE: e.cidade, UF: e.uf, CEP: soDigitos(e.cep), 'E-MAIL': p.email,
      OBSERVACAO_2: 'PEDIDO ' + String(p.id).slice(0, 8).toUpperCase(),
      TELEFONE_CELULAR: soDigitos(p.celular), 'CPF/CNPJ': soDigitos(p.cpf),
    };
    return REMESSA_COLUNAS.map((c) => celula(v[c])).join(';');
  });
  return [REMESSA_COLUNAS.join(';'), ...linhas].join('\r\n') + '\r\n';
}

// base64 de um texto em UTF-8 (para anexar o arquivo no e-mail)
export function base64Utf8(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
