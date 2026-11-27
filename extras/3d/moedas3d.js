// Seção "Eu não tinha dinheiro…": a balança da capa e as moedas em 3D real (modelos gerados no
// Higgsfield a partir da capa, renderizados ao vivo com Three.js — não é vídeo).
//  - moedas caem sobre a pilha da balança conforme a rolagem; a tábua pende para o lado do dinheiro;
//  - a balança gira em 3D seguindo o mouse (no celular, a rolagem);
//  - moedas soltas flutuam fora da coluna do texto e fogem do cursor/dedo.
// Fonte: src/moedas3d.js → site/assets/js/moedas3d.js com `npm run build:3d` (na raiz do projeto).
import {
  WebGLRenderer, Scene, PerspectiveCamera, CylinderGeometry, MeshPhysicalMaterial, Mesh, Group,
  DirectionalLight, PMREMGenerator, SRGBColorSpace, ACESFilmicToneMapping, MathUtils, Vector3,
  Raycaster, Vector2, Plane, Color, Box3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// medidas no espaço do modelo da balança (largura ≈ 1,9)
const PILHA_X = -0.64;      // centro da pilha de moedas
const PILHA_TOPO = 0.225;   // topo da pilha original
const PIVO_Y = -0.32;       // centro da bola: a tábua inclina em torno dele
const MOEDA_D = 0.4;        // diâmetro de uma moeda sobre a balança
const ACHATA = 0.4;         // a moeda gerada é mais grossa que as da pilha: achata a espessura
const MAX_NOVAS = 9;        // moedas que caem sobre a pilha ao longo da rolagem
const INCLINA_MAX = MathUtils.degToRad(11);

const carregar = (loader, url) => new Promise((ok, erro) => loader.load(url, (g) => ok(g.scene), undefined, erro));

// deixa a moeda com o eixo fino em Y e diâmetro 1
function normalizarMoeda(obj) {
  const caixa = new Box3().setFromObject(obj); const t = caixa.getSize(new Vector3());
  const embrulho = new Group(); obj.position.sub(caixa.getCenter(new Vector3())); embrulho.add(obj);
  if (t.z < t.x && t.z < t.y) obj.parent.rotation.x = Math.PI / 2; else if (t.x < t.y && t.x < t.z) obj.parent.rotation.z = Math.PI / 2;
  const fora = new Group(); fora.add(embrulho); fora.scale.setScalar(1 / Math.max(t.x, t.y, t.z));
  return fora;
}

export async function iniciarMoedas(secao, canvas) {
  const toque = matchMedia('(pointer: coarse)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, toque ? 1.5 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const cena = new Scene();
  cena.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.4, 12);
  const luz = new DirectionalLight(new Color('#ffd9a0'), 2.6); luz.position.set(-4, 6, 6); cena.add(luz);
  const contra = new DirectionalLight(new Color('#ffb070'), 1.1); contra.position.set(5, 2, -4); cena.add(contra);

  const loader = new GLTFLoader();
  const base = new URL('../3d/', import.meta.url);
  let modeloMoeda = null, modeloBalanca = null;
  try {
    [modeloBalanca, modeloMoeda] = await Promise.all([carregar(loader, new URL('balanca.glb', base).href), carregar(loader, new URL('moeda.glb', base).href)]);
  } catch (e) { /* sem modelos: usa a moeda feita em código e nenhuma balança */ }

  const ouro = new MeshPhysicalMaterial({ color: new Color('#d4a24c'), metalness: 1, roughness: 0.3, clearcoat: 0.4 });
  const geoReserva = new CylinderGeometry(0.5, 0.5, 0.12, 64);
  const moedaBase = modeloMoeda ? normalizarMoeda(modeloMoeda) : null;
  const novaMoeda = () => (moedaBase ? moedaBase.clone(true) : new Mesh(geoReserva, ouro));

  // ----- palco: a balança (com as moedas que caem sobre ela) -----
  const palco = new Group(); cena.add(palco);          // posição/escala na tela, giro com o mouse
  const gangorra = new Group(); palco.add(gangorra);   // inclina em torno do centro da bola
  gangorra.position.y = PIVO_Y;
  if (modeloBalanca) {
    const caixa = new Box3().setFromObject(modeloBalanca);
    modeloBalanca.position.sub(caixa.getCenter(new Vector3()));
    modeloBalanca.position.y -= PIVO_Y;
    gangorra.add(modeloBalanca);
  }
  const pilha = new Group(); gangorra.add(pilha); pilha.position.y = -PIVO_Y;

  let meiaLargura = 5, meiaAltura = 3, estreito = false;
  const medir = () => {
    const w = secao.clientWidth, h = secao.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    meiaAltura = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    meiaLargura = meiaAltura * camera.aspect;
    estreito = w < 768;
    const larguraAlvo = estreito ? meiaLargura * 1.7 : meiaLargura * 0.82;
    palco.scale.setScalar(larguraAlvo / 1.9);
    palco.position.set(estreito ? 0 : meiaLargura * 0.56, estreito ? -meiaAltura * 0.42 : -meiaAltura * 0.18, 0);
  };
  medir();
  addEventListener('resize', medir);

  // ----- moedas soltas, fora da coluna do texto -----
  const flutuantes = [];
  for (let i = 0, n = toque ? 6 : 11; i < n; i++) {
    const m = novaMoeda();
    const z = MathUtils.randFloat(-6, 0.5);
    m.position.set(
      estreito ? MathUtils.randFloatSpread(meiaLargura * 1.8) : MathUtils.randFloat(meiaLargura * 0.02, meiaLargura * 1.05),
      estreito ? MathUtils.randFloat(-meiaAltura * 0.98, -meiaAltura * 0.05) : MathUtils.randFloatSpread(meiaAltura * 1.9), z);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const k = MathUtils.randFloat(0.45, 0.8); m.scale.set(m.scale.x * k, m.scale.y * k * 0.6, m.scale.z * k);
    m.userData = { base: m.position.clone(), giro: new Vector3(MathUtils.randFloatSpread(0.6), MathUtils.randFloatSpread(0.9), MathUtils.randFloatSpread(0.4)), fase: Math.random() * 10, empurra: new Vector3() };
    cena.add(m); flutuantes.push(m);
  }

  // ----- moedas que caem na pilha -----
  const espessura = (() => { if (!moedaBase) return 0.12 * MOEDA_D; const t = new Box3().setFromObject(moedaBase).getSize(new Vector3()); return t.y * MOEDA_D * ACHATA; })();
  const caindo = []; // { mesh, alvoY, estado, vy, giro, torto }
  const ativas = () => caindo.filter((e) => e.estado !== 'saindo').length;
  const soltar = () => {
    const i = ativas();
    const m = novaMoeda(); m.scale.set(m.scale.x * MOEDA_D, m.scale.y * MOEDA_D * ACHATA, m.scale.z * MOEDA_D);
    m.position.set(PILHA_X + MathUtils.randFloatSpread(0.02), 3.2, MathUtils.randFloatSpread(0.02));
    m.rotation.set(MathUtils.randFloatSpread(3), Math.random() * 6, MathUtils.randFloatSpread(3));
    pilha.add(m);
    caindo.push({ mesh: m, alvoY: PILHA_TOPO + espessura * (i + 0.5) * 0.98, estado: 'caindo', vy: 0, giro: new Vector3(MathUtils.randFloat(5, 10), MathUtils.randFloat(-3, 3), MathUtils.randFloat(3, 7)), torto: MathUtils.randFloatSpread(0.05) });
  };
  const retirar = () => { const v = caindo.filter((e) => e.estado !== 'saindo'); const topo = v[v.length - 1]; if (topo) { topo.estado = 'saindo'; topo.vy = 3; } };

  // ----- interação -----
  const ponteiro = new Vector2(); const ray = new Raycaster(); const plano = new Plane(new Vector3(0, 0, 1), 0);
  const ponto = new Vector3(); let temPonteiro = false;
  secao.addEventListener('pointermove', (e) => {
    const r = secao.getBoundingClientRect();
    ponteiro.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    temPonteiro = true;
  }, { passive: true });
  secao.addEventListener('pointerleave', () => { temPonteiro = false; });

  // ----- a rolagem define quantas moedas caem -----
  let progresso = 0, alvoQtd = 0;
  const atualizar = () => {
    const r = secao.getBoundingClientRect();
    progresso = MathUtils.clamp((innerHeight - r.top) / (innerHeight + r.height * 0.7), 0, 1);
    alvoQtd = Math.round(MathUtils.clamp((progresso - 0.15) / 0.75, 0, 1) * MAX_NOVAS);
  };
  addEventListener('scroll', atualizar, { passive: true });
  atualizar();

  // ----- laço (só roda com a seção visível) -----
  let visivel = false, ultimo = performance.now(), proximo = 0, inclinacao = 0, giroY = 0;
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; if (visivel) { ultimo = performance.now(); requestAnimationFrame(quadro); } }, { rootMargin: '10% 0px' }).observe(secao);

  function quadro(agora) {
    if (!visivel) return;
    const dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora; const t = agora / 1000;

    const n = ativas();
    if (n < alvoQtd && t > proximo) { soltar(); proximo = t + 0.22; }
    if (n > alvoQtd && t > proximo) { retirar(); proximo = t + 0.1; }

    for (let k = caindo.length - 1; k >= 0; k--) {
      const e = caindo[k]; const m = e.mesh;
      if (e.estado === 'caindo') {
        e.vy -= 9 * dt; m.position.y += e.vy * dt;
        m.rotation.x += e.giro.x * dt; m.rotation.y += e.giro.y * dt; m.rotation.z += e.giro.z * dt;
        if (m.position.y <= e.alvoY) {
          m.position.y = e.alvoY;
          if (Math.abs(e.vy) > 1.2) { e.vy = -e.vy * 0.2; e.giro.multiplyScalar(0.25); } else { e.estado = 'pousada'; e.vy = 0; }
        }
      } else if (e.estado === 'pousada') {
        m.position.y += (e.alvoY - m.position.y) * 0.3;
        m.rotation.x += (e.torto - m.rotation.x) * 0.25;
        m.rotation.z += (e.torto * 0.6 - m.rotation.z) * 0.25;
      } else {
        e.vy += 2 * dt; m.position.y += e.vy * dt; m.rotation.x += 3 * dt;
        if (m.position.y > 3.5) { pilha.remove(m); caindo.splice(k, 1); }
      }
    }

    // a tábua pende para o lado do dinheiro conforme as moedas pousam
    const pousadas = caindo.filter((e) => e.estado === 'pousada').length;
    const alvoInclina = (pousadas / MAX_NOVAS) * INCLINA_MAX;
    inclinacao += (alvoInclina - inclinacao) * 0.05;
    gangorra.rotation.z = inclinacao + Math.sin(t * 1.1) * 0.006;

    // giro em 3D: mouse no computador, rolagem no celular
    const alvoGiro = temPonteiro && !toque ? ponteiro.x * 0.55 : (progresso - 0.5) * 0.9;
    giroY += (alvoGiro - giroY) * 0.05;
    palco.rotation.y = giroY;
    palco.rotation.x = temPonteiro && !toque ? -ponteiro.y * 0.12 : 0.06;

    // moedas soltas
    if (temPonteiro) { ray.setFromCamera(ponteiro, camera); ray.ray.intersectPlane(plano, ponto); }
    for (const m of flutuantes) {
      const u = m.userData;
      m.rotation.x += u.giro.x * dt; m.rotation.y += u.giro.y * dt; m.rotation.z += u.giro.z * dt;
      const ay = u.base.y + Math.sin(t * 0.6 + u.fase) * 0.25;
      if (temPonteiro) {
        const dx = m.position.x - ponto.x, dy = m.position.y - ponto.y, dist = Math.hypot(dx, dy);
        if (dist < 2.2) { const f = (2.2 - dist) / 2.2; u.empurra.x += (dx / (dist || 1)) * f * 0.35; u.empurra.y += (dy / (dist || 1)) * f * 0.35; u.giro.y += f * 0.4; }
      }
      u.empurra.multiplyScalar(0.92);
      u.giro.y += (Math.sign(u.giro.y || 1) * 0.5 - u.giro.y) * 0.01;
      m.position.x += (u.base.x + u.empurra.x - m.position.x) * 0.06;
      m.position.y += (ay + u.empurra.y - m.position.y) * 0.06;
    }

    luz.position.x += ((temPonteiro ? ponteiro.x * 6 : -4) - luz.position.x) * 0.04;
    luz.position.y += ((temPonteiro ? 4 + ponteiro.y * 3 : 6) - luz.position.y) * 0.04;

    renderer.render(cena, camera);
    requestAnimationFrame(quadro);
  }
}
