// Movimento da página com GSAP + ScrollTrigger + SplitText (e Lenis no computador).
//  - topo: o título sobe letra a letra, o livro surge; ao rolar, as linhas se afastam e o livro cresce;
//  - livro 3D: gira com a rolagem (capa → lombada → contracapa → capa) e com o arraste/setas;
//  - história: um palco fixo; a legenda sai, a próxima cena entra com cortina, o novo título sobe;
//  - Diogo: o nome em bronze entra letra a letra e corre atrás do recorte;
//  - balança: o vídeo avança e volta com a rolagem; "É consequência" aparece no fim;
//  - todo título de seção entra por linhas mascaradas.
// Sem GSAP ou com movimento reduzido, a página continua inteira, legível e parada.
const iniciarMovimento = () => {
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gsap = window.gsap;
  const soltarTitulo = () => document.documentElement.classList.remove('pre-split');
  if (!gsap || !window.ScrollTrigger || !window.SplitText) { soltarTitulo(); return; }
  gsap.registerPlugin(ScrollTrigger, window.SplitText);
  const toque = matchMedia('(pointer: coarse)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const rad = (g) => (g * Math.PI) / 180;

  // ---------------- livro 3D (funciona também com movimento reduzido: o arraste é do visitante) ----------------
  const giro = document.querySelector('[data-giro]');
  const livro = giro && giro.querySelector('[data-livro3d]');
  const corpo = giro && giro.querySelector('[data-corpo]');
  const g = { scroll: -28, extra: 0, extraAlvo: 0, atual: -28, arrastando: false, x0: 0, base: 0 };
  const luz = (ang) => {
    const f = (a) => 0.55 + 0.5 * Math.max(0, Math.cos(rad(a + 18)));
    corpo.style.setProperty('--luz-frente', f(ang).toFixed(3));
    corpo.style.setProperty('--luz-verso', f(ang + 180).toFixed(3));
    corpo.style.setProperty('--luz-lombada', f(ang - 90).toFixed(3));
    corpo.style.setProperty('--luz-lado', (f(ang + 90) * 0.9).toFixed(3));
  };
  const pintar = (ang) => { corpo.style.setProperty('--ry', ang.toFixed(2) + 'deg'); luz(ang); };
  if (livro) {
    pintar(-28);
    livro.addEventListener('pointerdown', (e) => { g.arrastando = true; g.x0 = e.clientX; g.base = g.extraAlvo; livro.setPointerCapture(e.pointerId); });
    livro.addEventListener('pointermove', (e) => { if (g.arrastando) g.extraAlvo = g.base + (e.clientX - g.x0) * 0.6; });
    const soltar = () => { g.arrastando = false; };
    livro.addEventListener('pointerup', soltar);
    livro.addEventListener('pointercancel', soltar);
    livro.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      g.extraAlvo += e.key === 'ArrowRight' ? 30 : -30;
    });
    gsap.ticker.add((t, dt) => {
      if (!g.arrastando && !reduz) g.extraAlvo *= Math.pow(0.9975, dt);
      g.extra += (g.extraAlvo - g.extra) * 0.14;
      g.atual += (g.scroll + g.extra - g.atual) * 0.12;
      pintar(g.atual);
      if (!reduz) {
        corpo.style.setProperty('--flutua', (Math.sin(t / 1.4) * 6).toFixed(2) + 'px');
        corpo.style.setProperty('--rx', (8 + Math.sin(t / 2.1) * 2).toFixed(2) + 'deg');
      }
    });
  }

  if (reduz) {
    soltarTitulo();
    document.querySelectorAll('.zoom').forEach((z) => z.classList.add('is-fim'));
    document.querySelectorAll('[data-scrub-video]').forEach((v) => {
      v.addEventListener('loadedmetadata', () => { v.currentTime = Math.max(0, v.duration - 0.05); }, { once: true });
    });
    return;
  }
  document.documentElement.classList.add('tem-gsap');

  // ---------------- rolagem suave (só com mouse; no celular fica a rolagem nativa) ----------------
  let lenis = null;
  if (window.Lenis && !toque) {
    lenis = new Lenis({ lerp: 0.1, anchors: { offset: 0 } });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    if (document.documentElement.classList.contains('balanco-ativo')) lenis.stop();
    addEventListener('adl:balanco-fim', () => { lenis.start(); ScrollTrigger.refresh(); });
  }
  window.ADL_LENIS = lenis;

  const split = (el, tipo = 'lines') => SplitText.create(el, { type: tipo === 'chars' ? 'lines,chars' : 'lines', mask: 'lines', linesClass: 'linha', charsClass: 'letra', autoSplit: false });

  // ---------------- topo ----------------
  const hero = document.querySelector('.hero');
  if (hero) {
    const l1 = split(hero.querySelector('.hero__l1'), 'chars');
    const l2 = split(hero.querySelector('.hero__l2'), 'chars');
    gsap.set([l1.chars, l2.chars], { yPercent: 145 });
    soltarTitulo();
    const entrada = () => gsap.timeline({ defaults: { ease: 'expo.out' } })
      .from('.hero__objeto', { autoAlpha: 0, scale: 1.08, y: 40, duration: 1.8 }, 0)
      .to(l1.chars, { yPercent: 0, duration: 1.1, stagger: 0.03 }, 0.25)
      .to(l2.chars, { yPercent: 0, duration: 1.1, stagger: 0.025 }, 0.45)
      .from('.hero__apoio, .hero__fatos', { autoAlpha: 0, y: 20, duration: 1, stagger: 0.08 }, 0.9)
      .from('.barra > *', { autoAlpha: 0, y: -12, duration: 0.8, stagger: 0.06 }, 0.6);
    if (document.documentElement.classList.contains('balanco-ativo')) addEventListener('adl:balanco-fim', entrada, { once: true });
    else entrada();

    gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } })
      .to('.hero__l1', { xPercent: -30, autoAlpha: 0, ease: 'none' }, 0)
      .to('.hero__l2', { xPercent: 30, autoAlpha: 0, ease: 'none' }, 0)
      .to('.hero__objeto', { scale: 1.15, autoAlpha: 0.2, ease: 'none' }, 0);
  }

  // ---------------- livro 3D: entra grande, abre espaço para o texto, depois gira ----------------
  if (giro) {
    const trechos = [...giro.querySelectorAll('[data-trecho]')];
    const grandes = trechos.map((t) => split(t.querySelector('.giro__grande'), 'chars'));
    const apoios = trechos.map((t) => t.querySelector('.giro__apoio'));
    trechos.forEach((t, k) => { if (k) { gsap.set(grandes[k].chars, { yPercent: 145 }); gsap.set(apoios[k], { autoAlpha: 0, y: 20 }); } });
    let atual = 0;
    const trocar = (i) => {
      if (i === atual) return;
      const de = atual; atual = i;
      gsap.to(grandes[de].chars, { yPercent: -145, duration: 0.45, ease: 'power3.in', overwrite: true });
      gsap.to(apoios[de], { autoAlpha: 0, y: -16, duration: 0.3, overwrite: true, onComplete: () => trechos[de].classList.remove('is-on') });
      trechos[i].classList.add('is-on');
      gsap.fromTo(grandes[i].chars, { yPercent: 145 }, { yPercent: 0, stagger: 0.025, duration: 0.9, ease: 'expo.out', delay: 0.25, overwrite: true });
      gsap.fromTo(apoios[i], { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'expo.out', delay: 0.45, overwrite: true });
    };
    const mm = gsap.matchMedia();
    mm.add({ largo: '(min-width: 48.01em)', estreito: '(max-width: 48em)' }, (ctx) => {
      const { largo } = ctx.conditions;
      const tl = gsap.timeline({ scrollTrigger: { trigger: giro, start: 'top top', end: 'bottom bottom', scrub: true,
        snap: { snapTo: [0, 0.3, 0.58, 0.86, 1], duration: { min: 0.35, max: 0.9 }, delay: 0.08, ease: 'power2.inOut', inertia: false, directional: true },
        onUpdate: (st) => {
          const r = clamp((st.progress - 0.16) / 0.84);
          g.scroll = -28 + r * 360;
          trocar(Math.min(trechos.length - 1, Math.floor(r * trechos.length * 0.999)));
        } } });
      // o livro começa grande no centro e desliza para o lado
      tl.fromTo(livro, largo ? { x: '24vw', scale: 1.12 } : { y: '14svh', scale: 1.35 }, { x: 0, y: 0, scale: 1, ease: 'power2.inOut', duration: 0.16 }, 0)
        .fromTo('.giro__texto', largo ? { autoAlpha: 0, x: 80 } : { autoAlpha: 0, y: 40 }, { autoAlpha: 1, x: 0, y: 0, ease: 'power2.out', duration: 0.08 }, 0.1)
        .fromTo(grandes[0].chars, { yPercent: 145 }, { yPercent: 0, stagger: 0.004, duration: 0.06, ease: 'expo.out' }, 0.11)
        .fromTo(apoios[0], { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.05 }, 0.14)
        .to({}, { duration: 0.84 }, 0.16);
      return () => tl.kill();
    });
  }

  // ---------------- história: palco com troca coreografada ----------------
  const blocoCenas = document.querySelector('[data-cenas]');
  if (blocoCenas) {
    const cenas = [...blocoCenas.querySelectorAll('[data-cena]')];
    const videos = cenas.map((c) => c.querySelector('video'));
    const quandos = cenas.map((c) => c.querySelector('.cena__quando'));
    const titulos = quandos.map((q) => split(q, 'chars'));
    const textos = cenas.map((c) => c.querySelectorAll('.cena__texto, .ia'));
    cenas.slice(1).forEach((c, k) => {
      gsap.set(c.querySelectorAll('.cena__legenda > *'), { visibility: 'visible' });
      gsap.set(titulos[k + 1].chars, { yPercent: 145 });
      gsap.set(quandos[k + 1], { autoAlpha: 0 });
      gsap.set(textos[k + 1], { autoAlpha: 0, y: 24 });
    });
    const tocando = new Set();
    const tocar = (lista) => {
      videos.forEach((v, k) => {
        const deve = lista.includes(k);
        if (deve && !tocando.has(k)) { if (v.preload === 'none') v.preload = 'auto'; v.play().catch(() => {}); tocando.add(k); }
        if (!deve && tocando.has(k)) { v.pause(); tocando.delete(k); }
      });
    };
    const tl = gsap.timeline({
      defaults: { ease: 'power3.inOut' },
      scrollTrigger: {
        trigger: blocoCenas, start: 'top top', end: 'bottom bottom', scrub: true,
        // ímã: ao parar de rolar, a página desliza até a cena inteira mais próxima
        snap: { snapTo: 'labelsDirectional', duration: { min: 0.35, max: 0.9 }, delay: 0.08, ease: 'power2.inOut', inertia: false },
        onUpdate: () => {
          // posição na linha do tempo: a cena atual e a próxima tocam juntas durante a passagem
          const p = tl.time() - 0.3;
          const i = Math.max(0, Math.min(cenas.length - 1, Math.floor(p + 0.25)));
          tocar(i + 1 < cenas.length ? [i, i + 1] : [i]);
        },
        onToggle: (st) => { if (!st.isActive) tocar([]); },
      },
    });
    // a primeira cena entra no começo da mesma linha do tempo (uma só fonte de estado)
    gsap.set(titulos[0].chars, { yPercent: 145 });
    gsap.set(quandos[0], { autoAlpha: 0 });
    gsap.set(textos[0], { autoAlpha: 0, y: 24 });
    tl.set(quandos[0], { autoAlpha: 1 }, 0)
      .to(titulos[0].chars, { yPercent: 0, duration: 0.14, ease: 'expo.out' }, 0)
      .to(textos[0], { autoAlpha: 1, y: 0, stagger: 0.04, duration: 0.15, ease: 'power2.out' }, 0.06)
      .addLabel('inicio', 0)
      .addLabel('cena0', 0.24);
    const D = 0.3; // as trocas começam depois da entrada
    for (let i = 1; i < cenas.length; i++) {
      const t = D + i - 1;
      tl.to([titulos[i - 1].chars], { yPercent: -145, duration: 0.22 }, t + 0.15)
        .set(quandos[i - 1], { autoAlpha: 0 }, t + 0.42)
        .set(quandos[i], { autoAlpha: 1 }, t + 0.49)
        .to(textos[i - 1], { autoAlpha: 0, y: -20, duration: 0.2 }, t + 0.15)
        .to(cenas[i], { clipPath: 'inset(0% 0 0 0)', duration: 0.42 }, t + 0.28)
        .to(videos[i - 1], { scale: 0.9, autoAlpha: 0.35, duration: 0.5 }, t + 0.3)
        .from(videos[i], { scale: 1.18, duration: 0.6, ease: 'power2.out' }, t + 0.3)
        .to(titulos[i].chars, { yPercent: 0, stagger: 0.012, duration: 0.28, ease: 'expo.out' }, t + 0.5)
        .to(textos[i], { autoAlpha: 1, y: 0, stagger: 0.05, duration: 0.25, ease: 'power2.out' }, t + 0.58)
        .addLabel('cena' + i, t + 0.9);
    }
    tl.to({}, { duration: 0.3 }).addLabel('fim'); // segura a última cena antes de soltar
  }

  // ---------------- Diogo na frente do nome ----------------
  const autor = document.querySelector('.autor');
  if (autor) {
    const letras = SplitText.create(autor.querySelectorAll('.autor__nome span'), { type: 'chars', mask: 'chars', charsClass: 'letra' });
    gsap.from(letras.chars, { yPercent: 105, duration: 1.2, stagger: 0.035, ease: 'expo.out', scrollTrigger: { trigger: autor, start: 'top 75%' } });
    gsap.from('.autor__figura', { autoAlpha: 0, y: 80, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: autor, start: 'top 60%' } });
    // as duas linhas do nome correm em sentidos opostos; ele fica
    gsap.timeline({ scrollTrigger: { trigger: autor, start: 'top bottom', end: 'bottom top', scrub: true } })
      .fromTo('.autor__l1', { xPercent: 6 }, { xPercent: -14, ease: 'none' }, 0)
      .fromTo('.autor__l2', { xPercent: -6 }, { xPercent: 10, ease: 'none' }, 0)
      .fromTo('.autor__figura', { y: '3svh' }, { y: '-2svh', ease: 'none' }, 0);
    // números que contam até o valor real
    autor.querySelectorAll('[data-conta]').forEach((el) => {
      const fim = Number(el.dataset.conta); const depois = el.dataset.depois || '';
      const o = { v: 0 };
      gsap.to(o, { v: fim, duration: 1.8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' }, onUpdate: () => { el.textContent = Math.round(o.v) + depois; } });
    });
    gsap.from('.autor__numeros li', { autoAlpha: 0, y: 30, stagger: 0.1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.autor__numeros', start: 'top 85%' } });
  }

  // ---------------- dedicatória: as palavras acendem com a rolagem ----------------
  const ded = document.querySelector('[data-palavras]');
  if (ded) {
    const p = SplitText.create(ded, { type: 'words', wordsClass: 'palavra' });
    gsap.to(p.words, { opacity: 1, stagger: 0.12, ease: 'none', scrollTrigger: { trigger: ded, start: 'top 80%', end: 'bottom 45%', scrub: true } });
  }

  // ---------------- trajetória: trilho horizontal ----------------
  const hist = document.querySelector('.historia');
  const trilho = hist && hist.querySelector('[data-trilho]');
  if (trilho) {
    const distancia = () => Math.max(0, trilho.scrollWidth - innerWidth);
    const corre = gsap.to(trilho, {
      x: () => -distancia(), ease: 'none',
      scrollTrigger: { trigger: hist, start: 'top top', end: () => '+=' + distancia(), pin: true, scrub: true, invalidateOnRefresh: true, anticipatePin: 1 },
    });
    gsap.to('[data-barra]', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: hist, start: 'top top', end: () => '+=' + distancia(), scrub: true, invalidateOnRefresh: true } });
    gsap.utils.toArray('.fase').forEach((f) => {
      const img = f.querySelector('img');
      gsap.fromTo(img, { xPercent: 6 }, { xPercent: -6, ease: 'none', scrollTrigger: { trigger: f, containerAnimation: corre, start: 'left right', end: 'right left', scrub: true } });
      gsap.from(f.querySelectorAll('.fase__quando, .fase__fez, .fase__licao'), { autoAlpha: 0, y: 30, stagger: 0.08, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: f, containerAnimation: corre, start: 'left 85%' } });
    });
  }

  // ---------------- balança em tela cheia: o vídeo segue a rolagem ----------------
  document.querySelectorAll('.zoom').forEach((zoom) => {
    const v = zoom.querySelector('[data-scrub-video]');
    const a = split(zoom.querySelector('.zoom__a'), 'chars');
    const b = split(zoom.querySelector('.zoom__b'), 'chars');
    gsap.set(zoom.querySelector('.zoom__b'), { autoAlpha: 1, y: 0 });
    gsap.set(b.chars, { yPercent: 145 });
    gsap.from(a.chars, { yPercent: 145, stagger: 0.025, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: zoom, start: 'top 40%' } });
    const alvo = { t: 0 };
    let dur = 0;
    const pronto = () => { dur = v.duration || 0; };
    v.pause();
    if (v.readyState >= 1) pronto(); else v.addEventListener('loadedmetadata', pronto, { once: true });
    // só baixa o vídeo inteiro quando a seção se aproxima (poupa dados no celular)
    ScrollTrigger.create({ trigger: zoom, start: 'top 250%', once: true, onEnter: () => {
      v.preload = 'auto'; v.load();
      v.addEventListener('loadedmetadata', pronto, { once: true });
      v.play().then(() => v.pause()).catch(() => {});
    } });
    let mostrouFim = false;
    ScrollTrigger.create({
      trigger: zoom, start: 'top top', end: 'bottom bottom', scrub: true,
      onUpdate: (st) => {
        const t = clamp((st.progress - 0.04) / 0.84);
        gsap.to(alvo, { t: t * dur, duration: 0.35, ease: 'power2.out', overwrite: true, onUpdate: () => { if (dur && !v.seeking) v.currentTime = alvo.t; } });
        const fim = t > 0.82;
        if (fim !== mostrouFim) {
          mostrouFim = fim;
          zoom.classList.toggle('is-fim', fim);
          gsap.to(b.chars, { yPercent: fim ? 0 : 145, stagger: 0.02, duration: 0.8, ease: 'expo.out', overwrite: true });
        }
      },
    });
  });

  // ---------------- citação: as linhas sobem, as moedas abrem como cortina ----------------
  const grande = document.querySelector('[data-grande]');
  if (grande) {
    const s = split(grande, 'lines');
    gsap.from(s.lines, { yPercent: 110, stagger: 0.12, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: grande, start: 'top 80%' } });
    gsap.fromTo('.comeco__moedas', { clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0%)', duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: '.comeco__abre', start: 'top 60%' } });
  }

  // ---------------- títulos de seção: linhas mascaradas ----------------
  document.querySelectorAll('h2[data-titulo]').forEach((h) => {
    const s = split(h, 'lines');
    gsap.from(s.lines, { yPercent: 110, duration: 1.2, stagger: 0.1, ease: 'expo.out', scrollTrigger: { trigger: h, start: 'top 85%' } });
  });

  // ---------------- sumário: capítulos entram um a um; preço cresce ----------------
  gsap.utils.toArray('.sumario__lista tr').forEach((tr) => {
    gsap.from(tr.children, { autoAlpha: 0, x: -30, duration: 0.9, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: tr, start: 'top 88%' } });
  });
  // oferta: o X vermelho corta o preço antigo e o novo preço sobe
  const antigo = document.querySelector('.oferta__antigo');
  if (antigo) {
    gsap.timeline({ scrollTrigger: { trigger: antigo, start: 'top 80%' } })
      .from('.oferta__valor', { yPercent: 40, autoAlpha: 0, duration: 1, ease: 'expo.out' }, 0.5)
      .fromTo(antigo, { '--corte': 0 }, { '--corte': 1, duration: 0.6, ease: 'power2.out' }, 0.1);
    gsap.from('.selo-frete', { scale: 0, rotation: -200, duration: 1.2, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.oferta__titulo', start: 'top 80%' } });
  }

  // ---------------- vídeo do fechamento dentro da frase ----------------
  const fechoVideo = document.querySelector('.fecho__video');
  if (fechoVideo) {
    gsap.from('.fecho__l1', { xPercent: -12, autoAlpha: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.fecho', start: 'top 70%' } });
    gsap.from('.fecho__l2', { xPercent: 12, autoAlpha: 0, duration: 1.2, ease: 'expo.out', delay: 0.1, scrollTrigger: { trigger: '.fecho', start: 'top 70%' } });
    gsap.fromTo(fechoVideo, { scale: 0.8 }, { scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.fecho', start: 'top bottom', end: 'bottom top', scrub: true } });
  }

  addEventListener('load', () => ScrollTrigger.refresh());
};

// o SplitText corta as linhas com as fontes já carregadas (com um limite de espera)
(() => {
  let feito = false;
  const vai = () => { if (feito) return; feito = true; iniciarMovimento(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(vai);
  setTimeout(vai, 1800);
})();
