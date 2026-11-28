// O Balanço — a abertura em tela preta.
// As respostas ficam só neste navegador (localStorage). Nada é enviado sem o visitante pedir.
(() => {
  const raiz = document.getElementById('balanco');
  if (!raiz || !document.documentElement.classList.contains('balanco-ativo')) return;

  const palco = raiz.querySelector('[data-palco]');
  const balanca = raiz.querySelector('[data-balanca]');
  const tabua = raiz.querySelector('[data-tabua]');
  const familia = raiz.querySelector('[data-familia]');
  const coracao = raiz.querySelector('[data-coracao]');
  const pular = raiz.querySelector('[data-pular]');
  const cfg = window.ADL_CONFIG || {};

  const AREAS = [
    { id: 'tempo', nome: 'Tempo', pergunta: 'Se você anotasse o seu dia em blocos de 30 minutos, teria orgulho do que veria?', cap: 'Capítulo 1, Minha história', pag: 32, frase: '“O tempo nunca para, não retrocede, apenas segue e, por isso, precisa ser aproveitado com consciência.”' },
    { id: 'familia', nome: 'Família', pergunta: 'Quando você está em casa, você está presente de verdade, sem o celular na mão?', cap: 'Capítulo 2, Família', pag: 52, frase: '“Quer ser bem-sucedido nos negócios? Comece sendo bem-sucedido na sua família.”' },
    { id: 'saude', nome: 'Saúde', pergunta: 'O compromisso com os outros você cumpre. E o compromisso com você, ou fica para “depois eu faço”?', escala: ['Fica para depois', 'Às vezes cumpro', 'Quase sempre', 'Sempre cumpro'], cap: 'Capítulo 3, Saúde física', pag: 57, frase: '“Com saúde você pode gerar riqueza, mas com riqueza não se compra saúde.”' },
    { id: 'emocional', nome: 'Emoções', pergunta: 'As pessoas mais próximas de você te abastecem, ou te drenam?', escala: ['Me drenam', 'Mais drenam', 'Mais abastecem', 'Me abastecem'], cap: 'Capítulo 4, Força emocional', pag: 73, frase: '“Sem equilíbrio emocional, qualquer vitória se torna pesada.”' },
    { id: 'intelectual', nome: 'Mente', pergunta: 'Quanto do que você aprendeu este ano virou ação?', escala: ['Quase nada', 'Um pouco', 'Boa parte', 'Quase tudo'], cap: 'Capítulo 5, Intelectual', pag: 86, frase: '“Conhecimento que não gera ação se torna apenas peso acumulado dentro de você.”' },
    { id: 'espiritual', nome: 'Espírito', pergunta: 'Se hoje fosse o seu último dia, você sabe quais frutos da sua vida permaneceriam?', escala: ['Não sei', 'Tenho dúvidas', 'Acho que sei', 'Sei'], cap: 'Capítulo 6, Espiritual', pag: 100, frase: '“Ninguém leva nada daqui. O que permanece é apenas o que foi semeado e cultivado ao longo da vida.”' },
  ];
  const ESCALA = ['Nunca', 'Às vezes', 'Quase sempre', 'Sempre'];

  const mostrarBalanca = (sim) => { balanca.hidden = !sim; raiz.classList.toggle('sem-balanca', !sim); };
  const estado = { respostas: {}, frase: '' };
  let cinema = null;
  const apagarCinema = () => {
    if (!cinema) return;
    const v = cinema; cinema = null;
    v.classList.remove('is-on');
    setTimeout(() => v.remove(), 1300);
  };
  let tempoPular;

  const h = (tag, attrs = {}, ...filhos) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'class') el.className = v;
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const f of filhos.flat()) if (f != null) el.append(f.nodeType ? f : document.createTextNode(f));
    return el;
  };
  const entra = (els) => els.map((el, i) => { el.setAttribute('data-entra', ''); el.style.setProperty('--i', i); return el; });

  // troca de cena: com GSAP, a cena atual sai e a próxima entra palavra por palavra; sem GSAP, fade em CSS
  const comGsap = !!(window.gsap && window.SplitText) && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const animarEntrada = (els) => {
    els.forEach((el, k) => {
      const atraso = Number(el.dataset.atraso || 0) + k * 0.14;
      if (el.classList.contains('b-frase')) {
        const s = SplitText.create(el, { type: 'lines,words', mask: 'lines', linesClass: 'linha' });
        gsap.from(s.words, { yPercent: 150, duration: 1, stagger: 0.04, ease: 'expo.out', delay: atraso });
      } else {
        gsap.from(el, { autoAlpha: 0, y: 18, duration: 0.8, ease: 'expo.out', delay: atraso + 0.15 });
      }
    });
  };
  const mostrar = (els, foco) => {
    const velhos = [...palco.children];
    const montar = () => {
      palco.replaceChildren(...(comGsap ? els : entra(els)));
      if (comGsap) animarEntrada(els);
      const alvo = foco || palco.querySelector('button, input');
      if (alvo) setTimeout(() => alvo.focus({ preventScroll: true }), 80);
    };
    if (comGsap && velhos.length) gsap.to(velhos, { autoAlpha: 0, y: -16, duration: 0.3, stagger: 0.03, ease: 'power2.in', onComplete: montar });
    else montar();
  };

  const seguir = (rotulo, fn) => h('button', { type: 'button', class: 'b-seguir', on: { click: fn } }, rotulo);

  // ---- balança ----
  const inclinar = () => {
    const vals = Object.values(estado.respostas);
    const soma = vals.reduce((a, b) => a + b, 0);
    const r = soma / 18;
    // as moedas chegam e a tábua pende para o faturamento (-8°); cada resposta devolve peso à vida (+8°)
    const graus = balanca.classList.contains('tem-moedas') ? -8 + r * 16 : 0;
    tabua.style.setProperty('--inclina', graus.toFixed(2) + 'deg');
    const vida = balanca.classList.contains('tem-moedas') ? 0.16 + r * 0.84 : 0.16;
    balanca.style.setProperty('--vida', vida.toFixed(2));
    balanca.style.setProperty('--viva', (0.2 + r * 0.8).toFixed(2));
    coracao.classList.toggle('is-on', r >= 0.75);
  };

  // ao passar o mouse numa resposta, a balança mostra para onde ela iria
  const previa = (id, v) => {
    const r = { ...estado.respostas, [id]: v };
    const soma = Object.values(r).reduce((a, b) => a + b, 0);
    tabua.style.setProperty('--inclina', (-8 + (soma / 18) * 16).toFixed(2) + 'deg');
  };

  // a balança acompanha levemente o mouse
  raiz.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    balanca.style.setProperty('--mx', ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
    balanca.style.setProperty('--my', ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
  });

  // ---- cenas ----
  const cenas = {
    silencio() {
      mostrarBalanca(false);
      palco.replaceChildren();
      let mostrou = false;
      const perguntar = () => {
        if (mostrou) return;
        mostrou = true;
        if (cinema) cinema.classList.add('is-fundo');
        mostrar([
          h('p', { class: 'b-frase b-frase--media' }, 'Antes de qualquer coisa, uma pergunta.'),
          seguir('Pode perguntar', () => { apagarCinema(); cenas.numero(); }),
        ]);
      };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setTimeout(perguntar, 1200); return; }
      // vinheta: as moedas caem no escuro até revelar a balança; perto do fim a pergunta aparece
      cinema = document.createElement('video');
      cinema.className = 'b-cinema';
      cinema.muted = true; cinema.defaultMuted = true; cinema.playsInline = true; cinema.autoplay = true; cinema.preload = 'auto';
      ['muted', 'playsinline', 'webkit-playsinline', 'autoplay'].forEach((a) => cinema.setAttribute(a, ''));
      cinema.setAttribute('aria-hidden', 'true');
      cinema.src = matchMedia('(max-width: 48em)').matches ? 'assets/video/abertura-moedas-vertical.mp4' : 'assets/video/abertura-moedas.mp4';
      raiz.prepend(cinema);
      cinema.addEventListener('playing', () => cinema && cinema.classList.add('is-on'), { once: true });
      const tentativa = cinema.play();
      if (tentativa && tentativa.catch) tentativa.catch(perguntar);
      // se o aparelho não tocar o vídeo em 2,5 s (economia de bateria, por exemplo), segue com a pergunta
      setTimeout(() => { if (cinema && cinema.paused) perguntar(); }, 2500);
      cinema.addEventListener('timeupdate', () => { if (cinema && cinema.currentTime > 5.4) perguntar(); });
      cinema.addEventListener('ended', perguntar);
      cinema.addEventListener('error', perguntar);
      raiz.addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) perguntar(); }, { once: true });
      setTimeout(perguntar, 9000);
    },
    numero() {
      const p2 = h('p', { class: 'b-frase' }, 'E quanto sobrou?');
      mostrar([
        h('p', { class: 'b-frase' }, 'Quanto entrou este mês?'),
        p2,
        h('div', { class: 'b-opcoes' },
          h('button', { type: 'button', class: 'b-opcao', on: { click: cenas.citacao } }, 'Eu sei'),
          h('button', { type: 'button', class: 'b-opcao', on: { click: cenas.citacao } }, 'Não sei de cabeça')),
      ]);
      p2.style.setProperty('--i', 3);
      p2.dataset.atraso = '1';
    },
    citacao() {
      mostrar([
        h('p', { class: 'b-cita' }, '“Muitos empresários olham para o faturamento, mas não enxergam o lucro.”'),
        h('p', { class: 'b-fonte' }, 'Diogo Faria, Além do Lucro, página 8'),
        seguir('Continuar', cenas.lucro),
      ]);
    },
    lucro() {
      const resp = {
        caixa: 'Faz sentido. E o que sobra de você no fim do dia?',
        crescer: 'Por muitos anos, Diogo pensou igual. E viu muitos empresários quebrarem justamente por isso.',
        nunca: 'Quase ninguém para. A resposta que ele mais ouvia era: “não quero pensar nisso agora.”',
      };
      const op = (chave, texto) => h('button', { type: 'button', class: 'b-opcao', on: { click: () => cenas.resposta(resp[chave]) } }, texto);
      mostrar([
        h('p', { class: 'b-frase' }, 'O que é lucro para você?'),
        h('div', { class: 'b-opcoes' }, op('caixa', 'O que sobra no caixa'), op('crescer', 'Crescer, faturar mais'), op('nunca', 'Nunca parei para pensar')),
      ]);
    },
    resposta(texto) {
      mostrar([h('p', { class: 'b-frase b-frase--media' }, texto), seguir('Continuar', cenas.contador)]);
    },
    contador() {
      mostrarBalanca(true);
      inclinar();
      mostrar([h('p', { class: 'b-frase b-frase--media' }, 'Agora, o balanço que nenhum contador faz.'), seguir('Fazer o balanço', () => {
        balanca.classList.add('tem-moedas');
        inclinar();
        cenas.area(0);
      })]);
    },
    area(i) {
      const a = AREAS[i];
      const rotulos = a.escala || ESCALA;
      const escolher = (v) => {
        estado.respostas[a.id] = v;
        inclinar();
        setTimeout(() => (i + 1 < AREAS.length ? cenas.area(i + 1) : cenas.pausa()), 650);
      };
      mostrar([
        h('p', { class: 'b-area' }, `${a.nome} · ${i + 1} de ${AREAS.length}`),
        h('p', { class: 'b-frase b-frase--media' }, a.pergunta),
        h('div', { class: 'b-escala', role: 'group', 'aria-label': 'Sua resposta' },
          rotulos.map((r, v) => h('button', { type: 'button', class: 'b-opcao', on: {
            click: (e) => { e.currentTarget.setAttribute('aria-pressed', 'true'); escolher(v); },
            pointerenter: () => previa(a.id, v), focus: () => previa(a.id, v),
            pointerleave: inclinar, blur: inclinar,
          } }, r))),
      ]);
    },
    pausa() {
      const campo = h('input', { class: 'b-campo', type: 'text', maxlength: 140, placeholder: 'Escreva aqui, só você vai ver', 'aria-label': 'A frase que diriam sobre você' });
      mostrar([
        h('p', { class: 'b-frase b-frase--media' }, 'Se alguém da sua casa tivesse que te descrever numa frase curta, o que diria?'),
        campo,
        h('div', { class: 'b-linha' },
          seguir('Ver meu balanço', () => { estado.frase = campo.value.trim(); cenas.resultado(); }),
          h('button', { type: 'button', class: 'b-opcao', on: { click: cenas.resultado } }, 'Prefiro não escrever')),
        h('p', { class: 'b-fonte' }, 'Exercício “O espelho da felicidade”, capítulo 2, página 54. A frase não sai do seu aparelho.'),
      ], campo);
    },
    resultado() {
      const r = estado.respostas;
      const soma = Object.values(r).reduce((a, b) => a + b, 0);
      const fragil = AREAS.reduce((m, a) => ((r[a.id] ?? 3) < (r[m.id] ?? 3) ? a : m), AREAS[0]);
      const titulo = soma <= 8 ? 'Seu faturamento pode estar alto. Seu lucro, ainda não.'
        : soma <= 13 ? 'Quase em equilíbrio. E é nesse “quase” que muita coisa se perde.'
        : 'Você já sabe o que importa. O livro é sobre não perder isso quando a pressão aumentar.';
      try { localStorage.setItem('adl_balanco', JSON.stringify({ soma, fragil: fragil.id, em: new Date().toISOString().slice(0, 10) })); } catch (e) {}
      balanca.classList.add('is-pequena');

      const email = h('input', { type: 'email', name: 'email', autocomplete: 'email', placeholder: 'seu@email.com', 'aria-label': 'Seu e-mail' });
      const aceite = h('input', { type: 'checkbox', name: 'aceite' });
      const msg = h('p', { class: 'b-fonte', role: 'status' });
      const form = h('form', { class: 'b-email', on: { submit: async (e) => {
        e.preventDefault();
        if (!email.value || !aceite.checked) { msg.textContent = 'Preencha o e-mail e marque a autorização.'; return; }
        msg.textContent = 'Enviando…';
        try {
          const res = await fetch((cfg.api || '/api') + '/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.value, soma, fragil: fragil.id }) });
          msg.textContent = res.ok ? 'Pronto. O primeiro capítulo vai chegar no seu e-mail.' : 'Não foi possível enviar agora. Tente de novo mais tarde.';
        } catch (err) { msg.textContent = 'Não foi possível enviar agora. Tente de novo mais tarde.'; }
      } } },
        h('div', { class: 'b-linha' }, email, h('button', { type: 'submit', class: 'b-opcao' }, 'Receber o primeiro capítulo')),
        h('label', {}, aceite, 'Autorizo receber e-mails sobre o livro. Posso cancelar quando quiser.'),
        msg);

      const els = [
        h('p', { class: 'b-frase b-frase--media' }, titulo),
        h('p', { class: 'b-texto' }, `Sua conta mais frágil hoje: ${fragil.nome}. ${fragil.frase}`),
        h('p', { class: 'b-fonte' }, `${fragil.cap}, página ${fragil.pag}`),
      ];
      if (estado.frase) els.push(h('p', { class: 'b-texto' }, `Você escreveu: “${estado.frase.replace(/[.!?…\s]+$/, '')}”. Guarde essa frase.`));
      els.push(form, seguir('Continuar', cenas.decisao));
      mostrar(els, els[els.length - 1]);
    },
    decisao() {
      mostrarBalanca(false);
      // a balança da capa, gerada em vídeo: as moedas pesam, o coração acende, a tábua volta ao meio
      const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const video = h('video', { class: 'b-video', muted: true, playsinline: true, loop: true, preload: 'auto', poster: 'assets/video/balanca-poster.jpg', 'aria-hidden': 'true' },
        h('source', { src: 'assets/video/balanca.mp4', type: 'video/mp4' }));
      video.muted = true;
      const botao = seguir('Ver o livro', sair);
      mostrar([
        video,
        h('p', { class: 'b-frase' }, 'Todo resultado começa com uma decisão.'),
        botao,
      ], botao);
      if (!reduz) video.play().catch(() => {});
    },
  };

  function sair() {
    clearTimeout(tempoPular);
    try { localStorage.setItem('adl_balanco_visto', '1'); } catch (e) {}
    const fim = () => {
      document.documentElement.classList.remove('balanco-ativo');
      raiz.remove();
      window.dispatchEvent(new CustomEvent('adl:balanco-fim'));
      const h1 = document.getElementById('hero-titulo');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return fim();
    raiz.classList.add('is-saindo');
    raiz.addEventListener('animationend', fim, { once: true });
  }

  pular.addEventListener('click', () => { apagarCinema(); sair(); });
  raiz.addEventListener('keydown', (e) => { if (e.key === 'Escape') sair(); });
  tempoPular = setTimeout(() => pular.classList.add('is-on'), 2000);
  cenas.silencio();
})();
