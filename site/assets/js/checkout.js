// Checkout: escolhe formato, calcula frete pelo CEP (via API), cria a cobrança no Asaas
// (via API) e leva o comprador à fatura do Asaas, onde ele paga com Pix, cartão ou boleto.
(() => {
  const dlg = document.getElementById('checkout');
  const form = dlg && dlg.querySelector('[data-checkout]');
  if (!form) return;
  const cfg = window.ADL_CONFIG || {};
  const api = cfg.api || '/api';
  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const so = (s) => (s || '').replace(/\D/g, '');

  const entrega = form.querySelector('[data-entrega]');
  const fretesBox = form.querySelector('[data-fretes]');
  const fretesLista = form.querySelector('[data-fretes-lista]');
  const total = form.querySelector('[data-total]');
  const msg = form.querySelector('[data-msg]');
  const pagar = form.querySelector('[data-pagar]');
  let frete = null; // { id, nome, preco, prazo }

  const formato = () => form.formato.value;
  const atualizar = () => {
    const imp = formato() === 'impresso';
    entrega.hidden = !imp;
    entrega.querySelectorAll('input').forEach((i) => { i.disabled = !imp; });
    const base = cfg.precos[formato()];
    total.textContent = brl(base + (imp && frete ? frete.preco : 0)) + (imp && !frete ? ' + frete' : '');
  };
  const aviso = (t, erro) => { msg.textContent = t || ''; msg.classList.toggle('is-erro', !!erro); };

  // abrir
  document.querySelectorAll('[data-comprar]').forEach((b) => b.addEventListener('click', () => {
    form.formato.value = b.dataset.comprar;
    aviso('');
    atualizar();
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    form.nome.focus();
  }));
  dlg.querySelector('[data-fechar]').addEventListener('click', () => dlg.close());
  form.addEventListener('change', (e) => { if (e.target.name === 'formato') atualizar(); });

  // CEP → endereço (ViaCEP) e frete (API própria)
  form.cep.addEventListener('blur', async () => {
    const cep = so(form.cep.value);
    if (cep.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const d = await r.json();
      if (!d.erro) {
        form.rua.value ||= d.logradouro || '';
        form.bairro.value ||= d.bairro || '';
        form.cidade.value = d.localidade || form.cidade.value;
        form.uf.value = d.uf || form.uf.value;
        form.numero.focus();
      }
    } catch (e) { /* o visitante preenche à mão */ }
    cotar(cep);
  });

  async function cotar(cep) {
    frete = null; atualizar();
    fretesBox.hidden = false;
    fretesLista.textContent = 'Calculando o frete…';
    try {
      const r = await fetch(`${api}/frete`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cep }) });
      if (!r.ok) throw new Error();
      const { opcoes } = await r.json();
      if (!opcoes || !opcoes.length) { fretesLista.textContent = 'Não encontramos entrega para esse CEP. Confira o número.'; return; }
      fretesLista.replaceChildren(...opcoes.map((o, i) => {
        const lab = document.createElement('label');
        const inp = Object.assign(document.createElement('input'), { type: 'radio', name: 'frete', value: o.id, checked: i === 0 });
        inp.addEventListener('change', () => { frete = o; atualizar(); });
        const preco = document.createElement('span');
        preco.textContent = brl(o.preco);
        lab.append(inp, ` ${o.nome}, até ${o.prazo} dias úteis `, preco);
        return lab;
      }));
      frete = opcoes[0]; atualizar();
    } catch (e) {
      fretesLista.textContent = 'O cálculo de frete ainda não está disponível nesta versão da página.';
    }
  }

  // enviar
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const imp = formato() === 'impresso';
    const faltando = [...form.querySelectorAll('input[required]:not(:disabled)')].find((i) => !i.value.trim());
    if (faltando) { aviso('Preencha todos os campos obrigatórios.', true); faltando.focus(); return; }
    if (so(form.cpf.value).length !== 11) { aviso('Confira o CPF: são 11 números.', true); form.cpf.focus(); return; }
    if (imp && !frete) { aviso('Escolha uma opção de entrega.', true); return; }

    const pedido = {
      formato: formato(),
      cliente: { nome: form.nome.value.trim(), email: form.email.value.trim(), celular: so(form.celular.value), cpf: so(form.cpf.value) },
      endereco: imp ? { cep: so(form.cep.value), rua: form.rua.value.trim(), numero: form.numero.value.trim(), complemento: form.complemento.value.trim(), bairro: form.bairro.value.trim(), cidade: form.cidade.value.trim(), uf: form.uf.value.trim().toUpperCase() } : null,
      frete: imp ? { id: frete.id } : null,
    };
    pagar.disabled = true;
    aviso('Criando o seu pedido…');
    try {
      const r = await fetch(`${api}/checkout`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(pedido) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.pagamentoUrl) throw new Error(d.erro || 'falha');
      aviso('Levando você ao pagamento…');
      location.href = d.pagamentoUrl;
    } catch (err) {
      aviso(err.message && err.message !== 'falha' ? err.message : 'O pagamento ainda não está ativo nesta versão da página. Nenhum valor foi cobrado.', true);
      pagar.disabled = false;
    }
  });
})();
