// Saint Seiya Battle — cenário + lutador parado respirando
const canvas = document.getElementById('jogo');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const CHAO_Y = H * 0.93;          // linha onde ficam os pés
const ALTURA_LUTADOR = H * 0.5;   // base de escala de todas as animações
// A arte da pose parada foi desenhada mais "de perto" que as folhas de movimento;
// este fator deixa cabeça e corpo dela do mesmo tamanho dos socos, chutes e caminhada.
const PARADO_RELATIVO = 0.84;

// ---------- Configuração da respiração ----------
// Valores em pixels da imagem original do lutador (1124 x 891).
const RESPIRACAO = {
  quadros: 6,          // quadros da animação (estilo arcade: poucos quadros, passo marcado)
  msPorQuadro: 130,    // duração de cada quadro
  subida: 14,          // quanto o tronco/cabeça sobem ao inspirar
  expansao: 0.014,     // quanto o peito alarga ao inspirar (1.4%)
  troncoTopo: 380,     // daqui para cima, o corpo sobe por inteiro
  quadril: 560,        // daqui para baixo (pernas), nada se mexe
  peitoInicio: 210,    // faixa do peito que alarga
  peitoFim: 480,
  centroX: 480,        // centro horizontal do tronco
};

function carregar(src) {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => erro(new Error('Não carregou ' + src));
    img.src = src;
  });
}

const suave = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Gera os quadros da respiração deformando a imagem linha a linha:
// as pernas ficam paradas, o tronco e a cabeça sobem e o peito alarga um pouco.
function gerarQuadrosRespiracao(img, escala) {
  const R = RESPIRACAO;
  const largura = Math.ceil(img.width * escala * 1.05);
  const altura = Math.ceil((img.height + R.subida + 4) * escala);
  const sobra = R.subida + 4; // espaço em cima para o corpo subir
  const quadros = [];
  const offsetX = (largura - img.width * escala) / 2;

  for (let q = 0; q < R.quadros; q++) {
    const s = (1 - Math.cos(Math.PI * q / (R.quadros - 1))) / 2; // 0 = expirado, 1 = inspirado
    const c = document.createElement('canvas');
    c.width = largura; c.height = altura;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';

    // de cima para baixo: cada linha cobre a "sobra" da linha anterior, sem deixar frestas
    for (let y = 0; y < img.height; y++) {
      const peso = 1 - suave(R.troncoTopo, R.quadril, y);           // 1 no tronco, 0 nas pernas
      const peito = Math.sin(Math.PI * suave(R.peitoInicio, R.peitoFim, y)); // bump no peito
      const dy = R.subida * s * peso;
      const sx = 1 + R.expansao * s * peito;
      const xDest = R.centroX - R.centroX * sx;
      g.drawImage(
        img,
        0, y, img.width, 1,
        offsetX + xDest * escala, (y + sobra - dy) * escala,
        img.width * sx * escala, 2 * escala
      );
    }
    quadros.push(c);
  }
  // ida e volta: 0 1 2 3 4 5 4 3 2 1
  const ordem = [];
  for (let i = 0; i < R.quadros; i++) ordem.push(i);
  for (let i = R.quadros - 2; i > 0; i--) ordem.push(i);
  return { quadros, ordem, largura, altura, sobraPx: sobra * escala, offsetX };
}

// cenário largo: ocupa a altura da tela e é mais largo que ela; a câmera mostra só um pedaço
const CAMERA = {
  zonaEsq: 0.3, zonaDir: 0.7, // o lutador anda livre entre 30% e 70% da tela; fora disso a câmera acompanha
};
function desenharCenario(fundo, camX) {
  const e = H / fundo.height;
  ctx.drawImage(fundo, -Math.round(camX), 0, fundo.width * e, H);
}

// fogo animado das tochas do cenário (o fogo parado foi apagado da imagem do cenário)
const FOGO = {
  arquivo: 'assets/tocha-fogo.png',
  larguraCelula: 260, quadros: 12, msPorQuadro: 85,
  escala: 0.403,               // pixels do cenário por pixel da folha (cuba de 149 px vira 60 px)
  tochas: [                    // centro da cuba e borda de cima, em pixels da imagem do cenário
    { x: 635, y: 329, fase: 0 },
    { x: 1350, y: 329, fase: 5 },
  ],
};
function desenharFogo(img, camX, t) {
  const e = H / 667; // pixels do cenário -> tela
  const w = FOGO.larguraCelula * FOGO.escala * e, h = img.height * FOGO.escala * e;
  for (const tocha of FOGO.tochas) {
    const q = (Math.floor(t / FOGO.msPorQuadro) + tocha.fase) % FOGO.quadros;
    ctx.drawImage(img, q * FOGO.larguraCelula, 0, FOGO.larguraCelula, img.height,
      Math.round(tocha.x * e - camX - w / 2), Math.round(tocha.y * e - h), w, h);
  }
}

// silhueta escura de uma camada (mesmo recorte, cor da escuridão), para escurecer só o que ela cobre
function silhueta(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = 'rgb(0, 0, 8)';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function desenharSombra(x, larguraBase, encolher = 1) {
  ctx.save();
  ctx.fillStyle = `rgba(0, 0, 20, ${0.45 * encolher})`;
  ctx.beginPath();
  ctx.ellipse(x, CHAO_Y - 4, larguraBase * 0.42 * encolher, 12 * encolher, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------- Caminhada ----------
const ANDAR = {
  arquivo: 'assets/lutador1-andar.png',
  quadros: 8,
  larguraCelula: 277,      // tamanho de cada quadro na tira (gerado pelo recorte)
  alturaCelula: 497,
  cabecaX: 179,            // centro da cabeça dentro da célula
  escalaRelativa: 1.91,    // tamanho na tela (todas as escalas foram igualadas pela cabeça e pela altura em pé)
  msPorQuadro: 95,
  velFrente: 210,          // px por segundo andando para frente
  velTras: 160,            // px por segundo andando para trás (mais lento, como nos jogos de luta)
};
// ---------- Andar para trás (seta para trás) ----------
const ANDAR_TRAS = {
  arquivo: 'assets/lutador1-andar-tras.png',
  quadros: 8,
  larguraCelula: 221,
  alturaCelula: 475,
  cabecaX: 144,
  escalaRelativa: 2.0,
  msPorQuadro: 105,        // um pouco mais lento que andar para frente
};

// ---------- Corrida (seta para frente duas vezes e segurar) ----------
const CORRER = {
  arquivo: 'assets/lutador1-correr.png',
  quadros: 8,
  larguraCelula: 378,
  alturaCelula: 383,
  cabecaX: 247,
  escalaRelativa: 2.25,
  msPorQuadro: 70,
  vel: 480,                // px por segundo
  janelaToqueDuplo: 260,   // ms entre os dois toques para valer como corrida
};

// ---------- Salto para frente (seta para cima segurando a seta para frente) ----------
const SALTAR = {
  arquivo: 'assets/lutador1-saltar.png',
  quadros: 8,              // 0 = agacha, 1..6 = no ar, 7 = aterrissa
  larguraCelula: 381,
  alturaCelula: 377,
  cabecaX: 242,
  escalaRelativa: 2.57,
  msAgachar: 70,           // tempo agachado antes de sair do chão
  msAterrissar: 140,       // tempo agachado depois de cair
  tempoNoAr: 0.75,         // segundos no ar
  altura: 230,             // altura máxima do pulo em px
  vel: 380,                // px por segundo para frente durante o pulo
  velCorrendo: 470,        // pulo saindo da corrida vai mais longe
  direcao: 1,
  quadroAgachar: 0, arDe: 1, arAte: 6, quadroAterrissar: 7, quadroRecuperar: null, msRecuperar: 0,
};

// ---------- Salto para trás / pirueta (seta para cima segurando a seta para trás) ----------
// Os quadros são alinhados pelo centro do corpo (na pirueta a cabeça fica de ponta-cabeça).
const SALTAR_TRAS = {
  arquivo: 'assets/lutador1-saltar-tras.png',
  quadros: 11,             // 0 = agacha, 1..8 = pirueta no ar, 9 = aterrissa, 10 = levanta
  larguraCelula: 343,
  alturaCelula: 385,
  centro: true,
  centroX: 166,            // centro do corpo dentro da célula
  centroY: 169,
  base: [125, 163, 212, 198, 137, 118, 122, 145, 181, 103, 148], // do centro até o ponto mais baixo de cada quadro
  escalaRelativa: 2.75,
  msAgachar: 70,
  msAterrissar: 120,
  msRecuperar: 110,
  tempoNoAr: 0.8,
  altura: 220,
  vel: 300,                // px por segundo para trás
  direcao: -1,
  quadroAgachar: 0, arDe: 1, arAte: 8, quadroAterrissar: 9, quadroRecuperar: 10,
};

// ---------- Pulo parado (seta para cima sozinha) ----------
const SALTAR_CIMA = {
  arquivo: 'assets/lutador1-pular.png',
  quadros: 12,             // 0 = em pé, 1-3 = agacha e impulsiona, 4..9 = no ar, 10 = aterrissa, 11 = levanta
  larguraCelula: 201,
  alturaCelula: 395,
  cabecaX: 125,
  escalaRelativa: 3.13,
  antes: [[1, 45], [2, 55], [3, 50]], // [quadro, ms] no chão antes de sair
  tempoNoAr: 0.8,
  altura: 240,
  vel: 0,
  direcao: 0,
  arDe: 4, arAte: 9, quadroAterrissar: 10, msAterrissar: 110, quadroRecuperar: 11, msRecuperar: 90,
};

// ---------- Golpes: S = socos, C = chutes (apertar de novo durante o golpe emenda o próximo) ----------
const SOCO = { arquivo: 'assets/lutador1-soco.png', larguraCelula: 306, alturaCelula: 333, cabecaX: 149, escalaRelativa: 2.66 };
const CHUTE = { arquivo: 'assets/lutador1-chute.png', larguraCelula: 336, alturaCelula: 291, cabecaX: 121, escalaRelativa: 3.25 };
// q = quadro da tira, ms = duração; a partir do passo "janela", um novo aperto troca para o próximo golpe
const GOLPES = {
  soco1: { tira: 'soco', proximo: 'soco2', janela: 3,   // jab
    passos: [[1, 45], [2, 45], [3, 90], [3, 40], [2, 45], [1, 45]] },
  soco2: { tira: 'soco', proximo: 'soco1', janela: 3,   // direto
    passos: [[4, 50], [5, 90], [5, 50], [6, 60], [7, 60]] },
  chute1: { tira: 'chute', proximo: 'chute2', janela: 6, // chute alto
    passos: [[1, 50], [2, 45], [3, 45], [4, 50], [5, 90], [5, 40], [6, 60], [7, 60], [8, 60]] },
  chute2: { tira: 'chute', proximo: 'chute1', janela: 6, // chute giratório
    passos: [[10, 50], [11, 45], [12, 45], [13, 50], [14, 90], [14, 40], [15, 60], [16, 60], [17, 60]] },
};
// golpes no ar: um quadro cada, aparece por "duracao" ms durante qualquer pulo (um golpe por pulo)
// escala ajustada pelo corpo (essas artes têm o cabelo maior que as folhas de movimento)
const GOLPE_AR = {
  duracao: 450,
  chute: { arquivo: 'assets/lutador1-chute-ar.png', largura: 1046, altura: 1076, cabecaX: 382, escalaRelativa: 0.80 },
  soco: { arquivo: 'assets/lutador1-soco-ar.png', largura: 1116, altura: 1151, cabecaX: 386, escalaRelativa: 0.70 },
};
// ---------- Especial (E): o lutador concentra energia e dispara um projétil ----------
const ESPECIAL = {
  arquivo: 'assets/lutador1-especial.png',
  larguraCelula: 288, alturaCelula: 281, cabecaX: 141,
  escalaRelativa: 2.8,     // arte com cabeça maior: escala escolhida para a altura bater com a pose parada
  // 0 base, 1 recolhe o punho, 2-4 energia carregando no punho, 5 solta, 6 soco, 7 explosão (dispara)
  passos: [[0, 60], [1, 70], [2, 110], [3, 110], [4, 150], [5, 70], [6, 60], [7, 240]], // [quadro, ms]
  quadroDisparo: 7,        // o projétil sai quando este quadro começa
  punhoX: 111,             // posição do punho em relação à cabeça (pixels da célula)
  punhoAltura: 164,        // altura do punho acima do chão (pixels da célula)
  escurecer: 0.78,         // quanto a tela escurece enquanto a energia carrega (0 a 1)
  msEscurecer: 150,        // tempo para escurecer
  msClarear: 200,          // tempo para voltar ao normal depois do disparo
};
const PROJETIL = {
  arquivo: 'assets/lutador1-especial-projetil.png',
  larguraCelula: 288, alturaCelula: 227, centroX: 179, centroY: 112,
  quadrosSumir: [2, 3, 4, 5, 6, 7], // quadros em que ele se desfaz
  vel: 620,                // px por segundo
  msVoo: 80,               // troca entre os quadros 0 e 1 enquanto voa
  msSumir: 60,
  margemBorda: 120,        // começa a se desfazer perto da borda da tela
};

// ---------- Maximus (M): junta energia nas mãos acima da cabeça e solta uma bola gigante ----------
const MAXIMUS = {
  arquivo: 'assets/lutador1-maximus.png',
  larguraCelula: 364, alturaCelula: 241, cabecaX: 199,
  escalaRelativa: 4.1,
  // 0-11 carregando a energia nas mãos, 12-16 soltando (a energia cresce na frente dele)
  passos: [[0, 70], [1, 70], [2, 70], [3, 90], [4, 90], [5, 90], [6, 90], [7, 90], [8, 90], [9, 100], [10, 110], [11, 260],
           [12, 130], [13, 80], [14, 80], [15, 80], [16, 90]],
  quadroSolta: 12,         // a tela volta ao normal quando ele começa a soltar
  frenteX: 159,            // frente da energia em relação à cabeça, no último quadro (pixels da célula)
  meioAltura: 112,         // meio da energia acima do pé (pixels da célula)
  escurecer: 0.78, msEscurecer: 250, msClarear: 250,
};
const BOLA_MAXIMUS = {
  arquivo: 'assets/lutador1-maximus-bola.png',
  larguraCelula: 361, alturaCelula: 245, frenteX: 357, meioY: 122,
  quadros: 13, msPorQuadro: 75, // voa e vai se desfazendo
  vel: 650,
};
ESPECIAL.quadroSolta = ESPECIAL.quadroDisparo;

let botaoGolpe = null; // 'soco' | 'chute' | 'especial' | 'maximus' apertado neste quadro

const CABECA_X_PARADO = 505; // centro da cabeça na imagem do lutador parado

// ---------- Teclado ----------
const teclas = {};
let ultimoToqueFrente = -Infinity;
let correndo = false;
addEventListener('keydown', (e) => {
  if (e.key.startsWith('Arrow')) e.preventDefault();
  if (e.key === 'ArrowRight' && !e.repeat) {
    const agora = performance.now();
    correndo = agora - ultimoToqueFrente < CORRER.janelaToqueDuplo;
    ultimoToqueFrente = agora;
  }
  if (!e.repeat && e.code === 'KeyS') botaoGolpe = 'soco';
  if (!e.repeat && e.code === 'KeyC') botaoGolpe = 'chute';
  if (!e.repeat && e.code === 'KeyE') botaoGolpe = 'especial';
  if (!e.repeat && e.code === 'KeyM') botaoGolpe = 'maximus';
  teclas[e.key] = true;
});
addEventListener('keyup', (e) => {
  teclas[e.key] = false;
  if (e.key === 'ArrowRight') correndo = false;
});
addEventListener('blur', () => { for (const k in teclas) teclas[k] = false; correndo = false; });

// desenha um quadro de uma tira de sprites com a cabeça em x e os pés no chão
function desenharTira(img, cfg, escalaBase, q, x, alturaDoChao = 0) {
  const e = escalaBase * cfg.escalaRelativa;
  const w = cfg.larguraCelula * e, h = cfg.alturaCelula * e;
  ctx.drawImage(
    img,
    q * cfg.larguraCelula, 0, cfg.larguraCelula, cfg.alturaCelula,
    Math.round(x - cfg.cabecaX * e), Math.round(CHAO_Y - h + 4 * e - alturaDoChao), w, h
  );
  return w;
}

async function iniciar() {
  const [fundo, frenteImg, fogoImg, lutadorImg, andarImg, andarTrasImg, correrImg, saltarImg, saltarTrasImg, pularImg, socoImg, chuteImg, socoArImg, chuteArImg, especialImg, projetilImg, maximusImg, bolaMaximusImg] = await Promise.all([
    carregar('assets/cenario-santuario-largo-semfogo.webp'),
    carregar('assets/cenario-santuario-frente.png'),
    carregar(FOGO.arquivo), // pedras do primeiro plano: ficam na frente do lutador
    carregar('assets/lutador1-parado.png'),
    carregar(ANDAR.arquivo),
    carregar(ANDAR_TRAS.arquivo),
    carregar(CORRER.arquivo),
    carregar(SALTAR.arquivo),
    carregar(SALTAR_TRAS.arquivo),
    carregar(SALTAR_CIMA.arquivo),
    carregar(SOCO.arquivo),
    carregar(CHUTE.arquivo),
    carregar(GOLPE_AR.soco.arquivo),
    carregar(GOLPE_AR.chute.arquivo),
    carregar(ESPECIAL.arquivo),
    carregar(PROJETIL.arquivo),
    carregar(MAXIMUS.arquivo),
    carregar(BOLA_MAXIMUS.arquivo),
  ]);

  const escala = ALTURA_LUTADOR / lutadorImg.height;
  const escalaParado = escala * PARADO_RELATIVO;
  const respirar = gerarQuadrosRespiracao(lutadorImg, escalaParado);

  // largura do mundo = largura do cenário na escala da tela; começa mostrando o meio
  const larguraMundo = fundo.width * H / fundo.height;
  let camX = (larguraMundo - W) / 2;
  const frenteEscura = silhueta(frenteImg);

  const lutador = {
    x: camX + W * 0.32, // posição da cabeça no mundo
    estado: 'parado',  // 'parado' | 'frente' | 'tras' | 'correr' | 'saltar' | 'golpe'
    golpe: null,
    salto: null,
    passo: 0,
    tempo: 0,
  };
  const margem = 90;
  let projetil = null; // só um por vez, como nos jogos de luta
  let escuridao = 0;    // 0 = tela normal; sobe enquanto o especial carrega
  window.lutador = lutador; // para depuração no console
  window.camera = () => camX;

  function mudarEstado(novo) {
    if (lutador.estado === novo) return;
    lutador.estado = novo;
    lutador.passo = 0;
    lutador.tempo = 0;
  }

  let ultimo = performance.now();
  let relogio = 0;
  function loop(agora) {
    const dt = Math.min(50, agora - ultimo);
    relogio += dt;
    ultimo = agora;

    const botao = botaoGolpe;
    botaoGolpe = null;

    if (lutador.estado === 'saltar') {
      atualizarSalto(dt, botao);
    } else if (lutador.estado === 'golpe') {
      atualizarGolpe(dt, botao);
    } else if (lutador.estado === 'especial') {
      atualizarEspecial(dt);
    } else if (botao === 'especial' || botao === 'maximus') {
      if (!projetil) { iniciarEspecial(botao); correndo = false; }
    } else if (botao) {
      iniciarGolpe(botao === 'soco' ? 'soco1' : 'chute1');
    } else {
      // entrada: direita anda para frente, esquerda anda para trás (continua olhando para a direita)
      const dir = (teclas.ArrowRight ? 1 : 0) - (teclas.ArrowLeft ? 1 : 0);
      if (teclas.ArrowUp && dir > 0) {
        // salto para frente; saindo da corrida, vai mais longe
        const velSalto = lutador.estado === 'correr' ? SALTAR.velCorrendo : SALTAR.vel;
        mudarEstado('saltar');
        lutador.salto = { cfg: SALTAR, img: saltarImg, fase: 'agachar', t: 0, p: 0, vel: velSalto, alturaDoChao: 0 };
      } else if (teclas.ArrowUp && dir < 0) {
        // salto para trás (pirueta)
        mudarEstado('saltar');
        lutador.salto = { cfg: SALTAR_TRAS, img: saltarTrasImg, fase: 'agachar', t: 0, p: 0, vel: SALTAR_TRAS.vel, alturaDoChao: 0 };
      } else if (teclas.ArrowUp && dir === 0) {
        // pulo parado, no lugar
        mudarEstado('saltar');
        lutador.salto = { cfg: SALTAR_CIMA, img: pularImg, fase: 'agachar', t: 0, p: 0, vel: 0, alturaDoChao: 0 };
      } else if (dir > 0 && correndo) mudarEstado('correr');
      else mudarEstado(dir > 0 ? 'frente' : dir < 0 ? 'tras' : 'parado');
    }

    if (!['saltar', 'golpe', 'especial'].includes(lutador.estado)) {
      const vel = { parado: 0, frente: ANDAR.velFrente, tras: -ANDAR.velTras, correr: CORRER.vel }[lutador.estado];
      lutador.x += vel * dt / 1000;
    }
    lutador.x = Math.max(margem, Math.min(larguraMundo - margem, lutador.x));

    // câmera: só anda quando o lutador sai da zona central, e para nas bordas do cenário
    const naTela = lutador.x - camX;
    if (naTela < W * CAMERA.zonaEsq) camX = lutador.x - W * CAMERA.zonaEsq;
    else if (naTela > W * CAMERA.zonaDir) camX = lutador.x - W * CAMERA.zonaDir;
    camX = Math.max(0, Math.min(larguraMundo - W, camX));

    // avança os quadros (o salto controla os próprios quadros)
    if (!['saltar', 'golpe', 'especial'].includes(lutador.estado)) avancarQuadros(dt);
    atualizarProjetil(dt);

    // tela escurece enquanto a energia carrega no punho e clareia quando ele dispara
    const esp = lutador.estado === 'especial' ? lutador.especial.cfg : null;
    if (esp && lutador.passo < esp.quadroSolta) escuridao = Math.min(esp.escurecer, escuridao + esp.escurecer * dt / esp.msEscurecer);
    else escuridao = Math.max(0, escuridao - ESPECIAL.escurecer * dt / (esp || ESPECIAL).msClarear);

    desenhar();
    requestAnimationFrame(loop);
  }

  function atualizarSalto(dt, botao) {
    const s = lutador.salto, C = s.cfg;
    s.t += dt;
    if (botao === 'especial' || botao === 'maximus') botao = null; // especiais só no chão
    // golpe no ar: S ou C enquanto está no ar (só um por pulo)
    if (botao && s.fase === 'agachar') s.filaAr = botao; // apertou antes de sair do chão: guarda
    if (!botao && s.fase === 'ar' && s.filaAr) { botao = s.filaAr; s.filaAr = null; }
    if (botao && s.fase === 'ar' && !s.golpeUsado) {
      s.golpeAr = { tipo: botao, t: 0 };
      s.golpeUsado = true;
    }
    if (s.golpeAr) {
      s.golpeAr.t += dt;
      if (s.golpeAr.t >= GOLPE_AR.duracao || s.fase !== 'ar') s.golpeAr = null;
    }
    if (s.fase === 'agachar' && C.antes) {
      // vários quadros no chão antes de sair (agacha, impulsiona)
      let acc = 0, i = 0;
      while (i < C.antes.length && s.t >= acc + C.antes[i][1]) { acc += C.antes[i][1]; i++; }
      if (i >= C.antes.length) { s.fase = 'ar'; s.t = 0; lutador.passo = C.arDe; }
      else lutador.passo = C.antes[i][0];
    } else if (s.fase === 'agachar') {
      lutador.passo = C.quadroAgachar;
      if (s.t >= C.msAgachar) { s.fase = 'ar'; s.t = 0; }
    } else if (s.fase === 'ar') {
      const p = Math.min(1, s.t / (C.tempoNoAr * 1000)); // 0..1 do pulo
      s.p = p;
      s.alturaDoChao = 4 * C.altura * p * (1 - p);       // arco (parábola)
      lutador.x += C.direcao * s.vel * dt / 1000;
      const n = C.arAte - C.arDe + 1;
      lutador.passo = C.arDe + Math.min(n - 1, Math.floor(p * n));
      if (p >= 1) { s.fase = 'aterrissar'; s.t = 0; s.alturaDoChao = 0; }
    } else if (s.fase === 'aterrissar') {
      lutador.passo = C.quadroAterrissar;
      if (s.t >= C.msAterrissar) {
        if (C.quadroRecuperar != null) { s.fase = 'recuperar'; s.t = 0; } else terminarSalto();
      }
    } else {
      lutador.passo = C.quadroRecuperar;
      if (s.t >= C.msRecuperar) terminarSalto();
    }
  }

  function iniciarEspecial(tipo) {
    lutador.golpe = null;
    lutador.estado = 'especial';
    lutador.especial = { tipo, cfg: tipo === 'maximus' ? MAXIMUS : ESPECIAL, i: 0, t: 0, disparou: false };
    lutador.passo = 0;
  }

  function atualizarEspecial(dt) {
    const s = lutador.especial, P = s.cfg.passos;
    s.t += dt;
    while (s.i < P.length && s.t >= P[s.i][1]) { s.t -= P[s.i][1]; s.i++; }
    if (s.i >= P.length) {
      if (s.tipo === 'maximus') {
        // a energia se solta das mãos e segue voando
        const e = escala * MAXIMUS.escalaRelativa;
        projetil = { tipo: 'maximus', x: lutador.x + MAXIMUS.frenteX * e, y: CHAO_Y - MAXIMUS.meioAltura * e, t: 0, quadro: 0 };
      }
      lutador.especial = null; lutador.estado = 'parado'; lutador.passo = 0; lutador.tempo = 0;
      return;
    }
    lutador.passo = P[s.i][0];
    if (s.tipo === 'especial' && !s.disparou && lutador.passo === ESPECIAL.quadroDisparo) {
      s.disparou = true;
      const e = escala * ESPECIAL.escalaRelativa;
      projetil = {
        x: lutador.x + ESPECIAL.punhoX * e + PROJETIL.centroX * e * 0.35,
        y: CHAO_Y - ESPECIAL.punhoAltura * e,
        t: 0, quadro: 0, sumindo: false,
      };
    }
  }

  function atualizarProjetil(dt) {
    if (!projetil) return;
    const p = projetil;
    p.t += dt;
    if (p.tipo === 'maximus') {
      p.x += BOLA_MAXIMUS.vel * dt / 1000;
      p.quadro = Math.floor(p.t / BOLA_MAXIMUS.msPorQuadro);
      if (p.quadro >= BOLA_MAXIMUS.quadros) projetil = null;
      return;
    }
    p.x += PROJETIL.vel * (p.sumindo ? 0.5 : 1) * dt / 1000;
    if (!p.sumindo) {
      p.quadro = Math.floor(p.t / PROJETIL.msVoo) % 2;
      if (p.x > camX + W - PROJETIL.margemBorda) { p.sumindo = true; p.t = 0; }
    } else {
      const n = Math.floor(p.t / PROJETIL.msSumir);
      if (n >= PROJETIL.quadrosSumir.length) projetil = null;
      else p.quadro = PROJETIL.quadrosSumir[n];
    }
  }

  function desenharProjetil() {
    if (!projetil) return;
    if (projetil.tipo === 'maximus') {
      const B = BOLA_MAXIMUS, e = escala * MAXIMUS.escalaRelativa;
      ctx.drawImage(bolaMaximusImg, projetil.quadro * B.larguraCelula, 0, B.larguraCelula, B.alturaCelula,
        Math.round(projetil.x - B.frenteX * e), Math.round(projetil.y - B.meioY * e), B.larguraCelula * e, B.alturaCelula * e);
      return;
    }
    const e = escala * ESPECIAL.escalaRelativa, P = PROJETIL;
    ctx.drawImage(projetilImg, projetil.quadro * P.larguraCelula, 0, P.larguraCelula, P.alturaCelula,
      Math.round(projetil.x - P.centroX * e), Math.round(projetil.y - P.centroY * e), P.larguraCelula * e, P.alturaCelula * e);
  }

  function iniciarGolpe(nome) {
    lutador.estado = 'golpe';
    lutador.golpe = { nome, i: 0, t: 0, fila: null };
    lutador.passo = GOLPES[nome].passos[0][0];
    correndo = false;
  }

  function atualizarGolpe(dt, botao) {
    const g = lutador.golpe, G = GOLPES[g.nome];
    if (botao) g.fila = botao; // guarda o aperto para emendar
    g.t += dt;
    while (g.t >= G.passos[g.i][1]) {
      g.t -= G.passos[g.i][1];
      g.i++;
      if (g.i >= G.passos.length) break;
    }
    // emenda: depois da janela, se houve aperto, vai para o próximo golpe
    if (g.fila && g.i >= G.janela) {
      if (g.fila === 'especial' || g.fila === 'maximus') {
        // cancela o golpe no especial (se não houver projétil na tela)
        const tipo = g.fila;
        g.fila = null;
        if (!projetil) { iniciarEspecial(tipo); return; }
      }
    }
    if (g.fila && g.i >= G.janela) {
      const mesmaTira = g.fila === G.tira;
      const prox = mesmaTira ? G.proximo : (g.fila === 'soco' ? 'soco1' : 'chute1');
      iniciarGolpe(prox);
      return;
    }
    if (g.i >= G.passos.length) {
      lutador.golpe = null;
      lutador.estado = 'parado';
      lutador.passo = 0;
      lutador.tempo = 0;
      return;
    }
    lutador.passo = G.passos[g.i][0];
  }

  function terminarSalto() {
    lutador.salto = null;
    lutador.estado = 'parado'; // no próximo quadro a entrada decide o que fazer
    lutador.passo = 0;
    lutador.tempo = 0;
    correndo = false;
  }

  // desenha um quadro alinhado pelo centro do corpo, sem deixar os pés atravessarem o chão
  function desenharCentro(s) {
    const C = s.cfg, q = lutador.passo, e = escala * C.escalaRelativa;
    const chao = (i) => CHAO_Y - C.base[i] * e; // y do centro com o quadro i apoiado no chão
    let cy = chao(q);
    if (s.fase === 'ar') {
      const apoio = chao(C.quadroAgachar) + (chao(C.quadroAterrissar) - chao(C.quadroAgachar)) * s.p;
      cy = Math.min(apoio - s.alturaDoChao, chao(q));
    }
    ctx.drawImage(
      s.img,
      q * C.larguraCelula, 0, C.larguraCelula, C.alturaCelula,
      Math.round(lutador.x - C.centroX * e), Math.round(cy - C.centroY * e), C.larguraCelula * e, C.alturaCelula * e
    );
  }
  function avancarQuadros(dt) {
    const ms = { parado: RESPIRACAO.msPorQuadro, frente: ANDAR.msPorQuadro, tras: ANDAR_TRAS.msPorQuadro, correr: CORRER.msPorQuadro }[lutador.estado];
    const total = { parado: respirar.ordem.length, frente: ANDAR.quadros, tras: ANDAR_TRAS.quadros, correr: CORRER.quadros }[lutador.estado];
    lutador.tempo += dt;
    while (lutador.tempo >= ms) {
      lutador.tempo -= ms;
      lutador.passo = (lutador.passo + 1) % total;
    }
  }

  function desenhar() {
    desenharCenario(fundo, camX);
    desenharFogo(fogoImg, camX, relogio);
    if (escuridao > 0) {
      // escurece só o cenário; o lutador é desenhado por cima, com as cores normais
      ctx.fillStyle = `rgba(0, 0, 8, ${escuridao})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.save();
    ctx.translate(-Math.round(camX), 0); // daqui em diante desenha em coordenadas do mundo
    if (lutador.estado === 'saltar') {
      const s = lutador.salto, C = s.cfg, alt = s.alturaDoChao;
      desenharSombra(lutador.x - 10, C.larguraCelula * escala * C.escalaRelativa * 0.7, 1 - 0.5 * alt / C.altura);
      if (s.golpeAr) {
        // golpe no ar: cabeça em x, ponto mais baixo na altura atual do pulo
        const G = GOLPE_AR[s.golpeAr.tipo], e = escala * G.escalaRelativa;
        ctx.drawImage(s.golpeAr.tipo === 'soco' ? socoArImg : chuteArImg,
          Math.round(lutador.x - G.cabecaX * e), Math.round(CHAO_Y - alt - G.altura * e), G.largura * e, G.altura * e);
      } else if (C.centro) desenharCentro(s);
      else desenharTira(s.img, C, escala, lutador.passo, lutador.x, alt);
    } else if (lutador.estado === 'especial') {
      desenharSombra(lutador.x + 10, 230 * escala * 2.05 * 0.9);
      const maximus = lutador.especial.tipo === 'maximus';
      desenharTira(maximus ? maximusImg : especialImg, lutador.especial.cfg, escala, lutador.passo, lutador.x);
    } else if (lutador.estado === 'golpe') {
      const ehSoco = GOLPES[lutador.golpe.nome].tira === 'soco';
      const cfg = ehSoco ? SOCO : CHUTE;
      desenharSombra(lutador.x + 10, 230 * escala * 2.05 * 0.9);
      desenharTira(ehSoco ? socoImg : chuteImg, cfg, escala, lutador.passo, lutador.x);
    } else if (lutador.estado === 'parado') {
      desenharSombra(lutador.x + 20, lutadorImg.width * escalaParado);
      const quadro = respirar.quadros[respirar.ordem[lutador.passo]];
      const xCabeca = respirar.offsetX + CABECA_X_PARADO * escalaParado;
      ctx.drawImage(quadro, Math.round(lutador.x - xCabeca), Math.round(CHAO_Y - respirar.altura));
    } else if (lutador.estado === 'correr') {
      desenharSombra(lutador.x - 20, CORRER.larguraCelula * escala * CORRER.escalaRelativa * 0.7);
      desenharTira(correrImg, CORRER, escala, lutador.passo, lutador.x);
    } else if (lutador.estado === 'tras') {
      desenharSombra(lutador.x, ANDAR_TRAS.larguraCelula * escala * ANDAR_TRAS.escalaRelativa * 0.9);
      desenharTira(andarTrasImg, ANDAR_TRAS, escala, lutador.passo, lutador.x);
    } else {
      desenharSombra(lutador.x, ANDAR.larguraCelula * escala * ANDAR.escalaRelativa * 0.9);
      desenharTira(andarImg, ANDAR, escala, lutador.passo, lutador.x);
    }
    desenharProjetil();
    ctx.restore();

    // pedras do primeiro plano por cima do lutador (escurecem junto com o cenário no especial)
    desenharCenario(frenteImg, camX);
    if (escuridao > 0) {
      ctx.globalAlpha = escuridao;
      desenharCenario(frenteEscura, camX);
      ctx.globalAlpha = 1;
    }
  }
  requestAnimationFrame(loop);
}

iniciar().catch((e) => {
  ctx.fillStyle = '#fff';
  ctx.font = '20px sans-serif';
  ctx.fillText(e.message, 20, 40);
  console.error(e);
});