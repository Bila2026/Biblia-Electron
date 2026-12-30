import { parsearBibliaJson, normalizarTexto } from "./parser.js";
import {
  interpretarReferencia,
  ranquearLivros,
  resolverSugestaoEscolhida,
} from "./refParser.js";
import {
  carregarBibliaPadrao,
  lerEstadoApp,
  salvarEstadoApp,
  copiarTextoApp,
  definirTelaCheiaApp,
  registrarServiceWorkerSeWeb,
} from "./ambiente.js";

const LIMITE_BUSCA = 250;
const QTD_LIVROS_AT = 39;

const estado = {
  biblia: null,
  livroAtual: null,
  capituloAtual: null,
  versiculosDestaque: new Set(),
  favoritos: [],
  tamanhoFonte: 17,
  projecaoFonte: 34,
  tema: "light",
  projecaoAtiva: false,
  contextoSugestao: null,
};

const el = {
  statusArquivo: document.getElementById("statusArquivo"),
  btnToggleLivros: document.getElementById("btnToggleLivros"),
  sidebarLivros: document.getElementById("sidebarLivros"),
  formRef: document.getElementById("formRef"),
  inputRef: document.getElementById("inputRef"),
  btnIrRef: document.getElementById("btnIrRef"),
  btnTema: document.getElementById("btnTema"),
  btnFonteMenos: document.getElementById("btnFonteMenos"),
  btnFonteMais: document.getElementById("btnFonteMais"),
  filtroLivro: document.getElementById("filtroLivro"),
  listaLivros: document.getElementById("listaLivros"),
  listaCapitulos: document.getElementById("listaCapitulos"),
  readerPane: document.getElementById("readerPane"),
  tituloLeitura: document.getElementById("tituloLeitura"),
  areaSugestoes: document.getElementById("areaSugestoes"),
  areaErro: document.getElementById("areaErro"),
  areaLeitura: document.getElementById("areaLeitura"),
  btnTopo: document.getElementById("btnTopo"),
  btnProjetar: document.getElementById("btnProjetar"),
  btnCopiarTrecho: document.getElementById("btnCopiarTrecho"),
  btnCapAnterior: document.getElementById("btnCapAnterior"),
  btnCapProximo: document.getElementById("btnCapProximo"),
  inputPalavra: document.getElementById("inputPalavra"),
  btnBuscarPalavra: document.getElementById("btnBuscarPalavra"),
  chkSemAcento: document.getElementById("chkSemAcento"),
  resultadosBusca: document.getElementById("resultadosBusca"),
  listaFavoritos: document.getElementById("listaFavoritos"),
  qtdFav: document.getElementById("qtdFav"),
  painelBusca: document.getElementById("painelBusca"),
  painelFavoritos: document.getElementById("painelFavoritos"),
  overlayProjecao: document.getElementById("overlayProjecao"),
  projRef: document.getElementById("projRef"),
  projConteudo: document.getElementById("projConteudo"),
  btnProjFonteMenos: document.getElementById("btnProjFonteMenos"),
  btnProjFonteMais: document.getElementById("btnProjFonteMais"),
  btnProjAnterior: document.getElementById("btnProjAnterior"),
  btnProjProximo: document.getElementById("btnProjProximo"),
  btnSairProjecao: document.getElementById("btnSairProjecao"),
};

function escapeHtml(txt) {
  return String(txt)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mostrarErro(msg) {
  el.areaErro.innerHTML = `<div class="alerta-erro">${escapeHtml(msg)}</div>`;
}

function limparAvisos() {
  el.areaErro.innerHTML = "";
  el.areaSugestoes.style.display = "none";
  el.areaSugestoes.innerHTML = "";
  estado.contextoSugestao = null;
}

function renderSugestoes(sugestoes, contextoTrecho) {
  if (!sugestoes?.length) return;
  estado.contextoSugestao = contextoTrecho;
  el.areaSugestoes.style.display = "flex";
  el.areaSugestoes.innerHTML = sugestoes
    .map(
      (
        l,
      ) => `<button type="button" class="sugestao-chip" data-sug-idx="${l.index}">
        ${escapeHtml(l.nome)} (${escapeHtml(l.abrev)})
      </button>`,
    )
    .join("");
}

async function persistirEstado() {
  try {
    await salvarEstadoApp({
      favoritos: estado.favoritos,
      tamanhoFonte: estado.tamanhoFonte,
      projecaoFonte: estado.projecaoFonte,
      tema: estado.tema,
      ultimaReferencia:
        estado.livroAtual && estado.capituloAtual
          ? `${estado.livroAtual.abrev} ${estado.capituloAtual}`
          : null,
    });
  } catch {
    // falha de persistência não deve interromper a leitura
  }
}

function aplicarFonte(px, salvar = true) {
  estado.tamanhoFonte = Math.max(14, Math.min(28, px));
  document.documentElement.style.setProperty(
    "--font-size",
    `${estado.tamanhoFonte}px`,
  );
  if (salvar) persistirEstado();
}

function aplicarTema(tema, salvar = true) {
  estado.tema = tema === "dark" ? "dark" : "light";
  if (estado.tema === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    el.btnTema.textContent = "Tema claro";
  } else {
    document.documentElement.removeAttribute("data-theme");
    el.btnTema.textContent = "Tema escuro";
  }
  if (salvar) persistirEstado();
}

function aplicarFonteProjecao(px, salvar = true) {
  estado.projecaoFonte = Math.max(22, Math.min(72, px));
  document.documentElement.style.setProperty(
    "--proj-font-size",
    `${estado.projecaoFonte}px`,
  );
  if (salvar) persistirEstado();
}

function obterScrollTopAtual() {
  const desktopScroll =
    window.innerWidth >= 1100 ? (el.readerPane?.scrollTop ?? 0) : 0;
  return Math.max(
    desktopScroll,
    window.scrollY || document.documentElement.scrollTop || 0,
  );
}

function atualizarVisibilidadeTopo() {
  if (!el.btnTopo) return;
  el.btnTopo.classList.toggle("visivel", obterScrollTopAtual() > 220);
}

function rolarParaTopo() {
  if (window.innerWidth >= 1100 && el.readerPane) {
    el.readerPane.scrollTo({ top: 0, behavior: "smooth" });
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function formatarIntervaloVersos(nums) {
  if (!nums.length) return "";
  const ordenados = [...nums].sort((a, b) => a - b);
  const faixas = [];
  let ini = ordenados[0];
  let fim = ordenados[0];

  for (let i = 1; i < ordenados.length; i++) {
    if (ordenados[i] === fim + 1) {
      fim = ordenados[i];
    } else {
      faixas.push(ini === fim ? `${ini}` : `${ini}-${fim}`);
      ini = fim = ordenados[i];
    }
  }
  faixas.push(ini === fim ? `${ini}` : `${ini}-${fim}`);
  return faixas.join(", ");
}

function obterVersiculosParaProjecao() {
  if (!estado.livroAtual || estado.capituloAtual === null) return null;
  const versMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
  if (!versMap) return null;

  const versOrdenados = Array.from(versMap.keys()).sort((a, b) => a - b);
  const temDestaque = estado.versiculosDestaque.size > 0;
  const alvos = temDestaque
    ? versOrdenados.filter((v) => estado.versiculosDestaque.has(v))
    : [versOrdenados[0]];

  const refTitulo = `${estado.livroAtual.nome} ${estado.capituloAtual}:${formatarIntervaloVersos(alvos)}`;
  return { refTitulo, alvos, versMap, versOrdenados };
}

function renderProjecao() {
  const dados = obterVersiculosParaProjecao();
  if (!dados) return;

  el.projRef.textContent = dados.refTitulo;
  el.projConteudo.innerHTML = dados.alvos
    .map(
      (v) =>
        `<div class="projecao-verso"><span class="projecao-num">${v}</span>${escapeHtml(dados.versMap.get(v))}</div>`,
    )
    .join("");
}

async function abrirProjecao() {
  if (!estado.livroAtual || estado.capituloAtual === null) return;
  if (estado.versiculosDestaque.size === 0) {
    const versMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
    const primeiroVer = Array.from(versMap.keys()).sort((a, b) => a - b)[0];
    if (primeiroVer !== undefined) {
      estado.versiculosDestaque = new Set([primeiroVer]);
      renderLeitura();
    }
  }

  estado.projecaoAtiva = true;
  el.overlayProjecao.classList.add("ativa");
  renderProjecao();
  await definirTelaCheiaApp(true);
}

async function fecharProjecao() {
  estado.projecaoAtiva = false;
  el.overlayProjecao.classList.remove("ativa");
  await definirTelaCheiaApp(false);
}

function navegarProjecao(direcao) {
  if (!estado.livroAtual || estado.capituloAtual === null) return;
  const versMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
  const versOrdenados = Array.from(versMap.keys()).sort((a, b) => a - b);
  const atuais = Array.from(estado.versiculosDestaque).sort((a, b) => a - b);
  const base = atuais.length ? atuais[atuais.length - 1] : versOrdenados[0];
  const idx = versOrdenados.indexOf(base);

  if (direcao > 0) {
    if (idx >= 0 && idx < versOrdenados.length - 1) {
      estado.versiculosDestaque = new Set([versOrdenados[idx + 1]]);
      renderLeitura();
      renderProjecao();
    } else {
      navegarCapitulo(1);
      const novoMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
      const primeiro = Array.from(novoMap.keys()).sort((a, b) => a - b)[0];
      estado.versiculosDestaque = new Set([primeiro]);
      renderLeitura();
      renderProjecao();
    }
  } else if (direcao < 0) {
    if (idx > 0) {
      estado.versiculosDestaque = new Set([versOrdenados[idx - 1]]);
      renderLeitura();
      renderProjecao();
    } else {
      navegarCapitulo(-1);
      const antMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
      const ordenadosAnt = Array.from(antMap.keys()).sort((a, b) => a - b);
      const ultimo = ordenadosAnt[ordenadosAnt.length - 1];
      estado.versiculosDestaque = new Set([ultimo]);
      renderLeitura();
      renderProjecao();
    }
  }
}

function montarTextoParaCopiar() {
  if (!estado.livroAtual || estado.capituloAtual === null) return "";
  const versMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
  if (!versMap) return "";

  const versOrdenados = Array.from(versMap.keys()).sort((a, b) => a - b);
  const temDestaque = estado.versiculosDestaque.size > 0;
  const alvos = temDestaque
    ? versOrdenados.filter((v) => estado.versiculosDestaque.has(v))
    : versOrdenados;

  const refCabecalho = temDestaque
    ? `${estado.livroAtual.nome} ${estado.capituloAtual}:${formatarIntervaloVersos(alvos)}`
    : `${estado.livroAtual.nome} ${estado.capituloAtual}`;

  const corpo = alvos.map((v) => `${v}. ${versMap.get(v)}`).join("\n");
  return `${refCabecalho}\n\n${corpo}`;
}

async function copiarTrechoAtual() {
  const texto = montarTextoParaCopiar();
  if (!texto) return;

  await copiarTextoApp(texto);

  const labelOriginal = el.btnCopiarTrecho.textContent;
  el.btnCopiarTrecho.textContent = "Copiado!";
  setTimeout(() => {
    el.btnCopiarTrecho.textContent = labelOriginal;
  }, 1500);
}

function renderBotaoLivro(l) {
  const ativo = estado.livroAtual?.index === l.index ? "ativo" : "";
  return `<button type="button" class="livro-item ${ativo}" data-livro-idx="${l.index}">
    <span>${escapeHtml(l.nome)}</span>
    <span class="livro-abrev">${escapeHtml(l.abrev)}</span>
  </button>`;
}

function renderLivros(filtro = "") {
  if (!estado.biblia) return;
  const termo = filtro.trim();

  if (termo) {
    const ranqueados = ranquearLivros(termo, estado.biblia.livros).map(
      (r) => r.livro,
    );
    el.listaLivros.innerHTML = ranqueados.map(renderBotaoLivro).join("");
    return;
  }

  const corte =
    estado.biblia.livros.length > QTD_LIVROS_AT
      ? QTD_LIVROS_AT
      : estado.biblia.livros.length;
  const atLivros = estado.biblia.livros.slice(0, corte);
  const ntLivros = estado.biblia.livros.slice(corte);

  let html = "";
  if (atLivros.length) {
    html += `<div class="testamento-titulo">Antigo Testamento</div>`;
    html += atLivros.map(renderBotaoLivro).join("");
  }
  if (ntLivros.length) {
    html += `<div class="testamento-titulo">Novo Testamento</div>`;
    html += ntLivros.map(renderBotaoLivro).join("");
  }

  el.listaLivros.innerHTML = html;
}

function renderCapitulos() {
  if (!estado.livroAtual) {
    el.listaCapitulos.innerHTML = "";
    return;
  }

  el.listaCapitulos.innerHTML = estado.livroAtual.capitulosOrdenados
    .map((cap) => {
      const ativo = estado.capituloAtual === cap ? "ativo" : "";
      return `<button type="button" class="cap-btn ${ativo}" data-cap="${cap}">${cap}</button>`;
    })
    .join("");
}

function isFavorito(abrev, cap, ver) {
  return estado.favoritos.some(
    (f) => f.abrev === abrev && f.cap === cap && f.ver === ver,
  );
}

function toggleFavorito(livro, cap, ver, texto) {
  const idx = estado.favoritos.findIndex(
    (f) => f.abrev === livro.abrev && f.cap === cap && f.ver === ver,
  );
  if (idx >= 0) {
    estado.favoritos.splice(idx, 1);
  } else {
    estado.favoritos.unshift({
      abrev: livro.abrev,
      livroNome: livro.nome,
      cap,
      ver,
      texto,
    });
  }
  renderFavoritos();
  renderLeitura();
  persistirEstado();
}

function renderFavoritos() {
  el.qtdFav.textContent = String(estado.favoritos.length);
  if (!estado.favoritos.length) {
    el.listaFavoritos.innerHTML = `<p style="color:#6b7280; font-size:0.88rem;">Nenhum versículo favoritado ainda. Clique na estrela sobre um versículo.</p>`;
    return;
  }

  el.listaFavoritos.innerHTML = estado.favoritos
    .map(
      (
        f,
      ) => `<button type="button" class="resultado-hit" data-jump-abrev="${escapeHtml(f.abrev)}" data-jump-cap="${f.cap}" data-jump-ver="${f.ver}">
        <span class="hit-ref">${escapeHtml(f.livroNome)} ${f.cap}:${f.ver}</span>
        <span>${escapeHtml(f.texto)}</span>
      </button>`,
    )
    .join("");
}

function atualizarBotoesAdjacentes() {
  if (!estado.livroAtual || estado.capituloAtual === null) {
    el.btnProjetar.disabled = true;
    el.btnCopiarTrecho.disabled = true;
    el.btnCapAnterior.disabled = true;
    el.btnCapProximo.disabled = true;
    return;
  }
  el.btnProjetar.disabled = false;
  el.btnCopiarTrecho.disabled = false;
  const caps = estado.livroAtual.capitulosOrdenados;
  const pos = caps.indexOf(estado.capituloAtual);
  const temCapAnterior = pos > 0 || estado.livroAtual.index > 0;
  const temCapProximo =
    pos < caps.length - 1 ||
    estado.livroAtual.index < estado.biblia.livros.length - 1;
  el.btnCapAnterior.disabled = !temCapAnterior;
  el.btnCapProximo.disabled = !temCapProximo;
}

function abrirCapitulo(
  livro,
  capNum,
  destaques = new Set(),
  primeiroAlvo = null,
) {
  const versiculosMap = livro.capitulos.get(capNum);
  if (!versiculosMap) return;

  estado.livroAtual = livro;
  estado.capituloAtual = capNum;
  estado.versiculosDestaque = destaques;

  limparAvisos();
  renderLivros(el.filtroLivro.value);
  renderCapitulos();
  renderLeitura(primeiroAlvo);
  atualizarBotoesAdjacentes();
  if (estado.projecaoAtiva) renderProjecao();
  persistirEstado();
}

function renderLeitura(primeiroAlvo = null) {
  if (!estado.livroAtual || estado.capituloAtual === null) return;
  const versiculosMap = estado.livroAtual.capitulos.get(estado.capituloAtual);
  const versOrdenados = Array.from(versiculosMap.keys()).sort((a, b) => a - b);

  el.tituloLeitura.textContent = `${estado.livroAtual.nome} ${estado.capituloAtual}`;

  el.areaLeitura.innerHTML = versOrdenados
    .map((ver) => {
      const texto = versiculosMap.get(ver);
      const destaque = estado.versiculosDestaque.has(ver) ? "destaque" : "";
      const favAtivo = isFavorito(
        estado.livroAtual.abrev,
        estado.capituloAtual,
        ver,
      )
        ? "ativo"
        : "";
      return `<div class="verso ${destaque}" data-ver="${ver}">
        <span class="verso-num">${ver}</span>
        <span>${escapeHtml(texto)}</span>
        <button type="button" class="verso-fav ${favAtivo}" data-fav-ver="${ver}" title="Favoritar versículo">★</button>
      </div>`;
    })
    .join("");

  if (primeiroAlvo !== null) {
    const alvoEl = el.areaLeitura.querySelector(
      `.verso[data-ver="${primeiroAlvo}"]`,
    );
    alvoEl?.scrollIntoView({ behavior: "smooth", block: "center" });
  } else {
    if (el.readerPane) el.readerPane.scrollTop = 0;
    window.scrollTo({ top: 0 });
  }
  atualizarVisibilidadeTopo();
}

function navegarCapitulo(direcao) {
  if (!estado.biblia || !estado.livroAtual || estado.capituloAtual === null)
    return;
  const caps = estado.livroAtual.capitulosOrdenados;
  const pos = caps.indexOf(estado.capituloAtual);

  if (direcao < 0) {
    if (pos > 0) {
      abrirCapitulo(estado.livroAtual, caps[pos - 1]);
    } else if (estado.livroAtual.index > 0) {
      const livroAnt = estado.biblia.livros[estado.livroAtual.index - 1];
      abrirCapitulo(
        livroAnt,
        livroAnt.capitulosOrdenados[livroAnt.capitulosOrdenados.length - 1],
      );
    }
  } else if (direcao > 0) {
    if (pos < caps.length - 1) {
      abrirCapitulo(estado.livroAtual, caps[pos + 1]);
    } else if (estado.livroAtual.index < estado.biblia.livros.length - 1) {
      const livroProx = estado.biblia.livros[estado.livroAtual.index + 1];
      abrirCapitulo(livroProx, livroProx.capitulosOrdenados[0]);
    }
  }
}

function destacarHtml(texto, termoBruto, semAcento) {
  if (!semAcento) {
    const re = new RegExp(
      termoBruto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "gi",
    );
    return escapeHtml(texto).replace(
      re,
      (m) => `<mark>${escapeHtml(m)}</mark>`,
    );
  }
  const termoNorm = normalizarTexto(termoBruto, true);
  const normChars = [];
  const mapIdx = [];
  for (let i = 0; i < texto.length; i++) {
    const n = normalizarTexto(texto[i], true);
    for (let k = 0; k < n.length; k++) {
      normChars.push(n[k]);
      mapIdx.push(i);
    }
  }
  const normStr = normChars.join("");
  const ranges = [];
  let pos = 0;
  while (pos <= normStr.length - termoNorm.length) {
    const idx = normStr.indexOf(termoNorm, pos);
    if (idx === -1) break;
    ranges.push([mapIdx[idx], mapIdx[idx + termoNorm.length - 1] + 1]);
    pos = idx + termoNorm.length;
  }
  if (!ranges.length) return escapeHtml(texto);

  let out = "";
  let cursor = 0;
  for (const [s, e] of ranges) {
    if (s < cursor) continue;
    out +=
      escapeHtml(texto.slice(cursor, s)) +
      `<mark>${escapeHtml(texto.slice(s, e))}</mark>`;
    cursor = e;
  }
  return out + escapeHtml(texto.slice(cursor));
}

function executarBusca() {
  if (!estado.biblia) return;
  const termoBruto = el.inputPalavra.value.trim();
  if (!termoBruto) {
    el.resultadosBusca.innerHTML = `<p style="color:#6b7280; font-size:0.85rem;">Digite uma palavra ou expressão.</p>`;
    return;
  }

  const semAcento = el.chkSemAcento.checked;
  const termoNorm = normalizarTexto(termoBruto, semAcento);
  let total = 0;
  const html = [];

  for (const livro of estado.biblia.livros) {
    for (const cap of livro.capitulosOrdenados) {
      const versMap = livro.capitulos.get(cap);
      for (const [ver, texto] of versMap.entries()) {
        if (normalizarTexto(texto, semAcento).includes(termoNorm)) {
          total += 1;
          if (html.length < LIMITE_BUSCA) {
            html.push(`<button type="button" class="resultado-hit" data-jump-abrev="${escapeHtml(livro.abrev)}" data-jump-cap="${cap}" data-jump-ver="${ver}">
              <span class="hit-ref">${escapeHtml(livro.nome)} (${escapeHtml(livro.abrev)}) ${cap}:${ver}</span>
              <span>${destacarHtml(texto, termoBruto, semAcento)}</span>
            </button>`);
          }
        }
      }
    }
  }

  if (!total) {
    el.resultadosBusca.innerHTML = `<p style="color:#6b7280; font-size:0.85rem;">Nenhuma ocorrência encontrada.</p>`;
    return;
  }

  const cab = `<p style="font-size:0.82rem; color:#6b7280; margin:0 0 8px;">${
    total > LIMITE_BUSCA
      ? `Mostrando ${LIMITE_BUSCA} de ${total}`
      : `${total} ocorrência(s)`
  }. Clique para abrir.</p>`;
  el.resultadosBusca.innerHTML = cab + html.join("");
}

function ativarBiblia(conteudo, rotulo, refInicial = null) {
  try {
    const parsed = parsearBibliaJson(conteudo);
    estado.biblia = parsed;
    limparAvisos();

    el.statusArquivo.textContent = `${rotulo} — ${parsed.resumo.livros} livros, ${parsed.resumo.versiculos} versículos`;
    el.inputRef.disabled = false;
    el.btnIrRef.disabled = false;
    el.filtroLivro.disabled = false;
    el.inputPalavra.disabled = false;
    el.btnBuscarPalavra.disabled = false;

    renderLivros();
    const inicial = refInicial
      ? interpretarReferencia(refInicial, parsed)
      : null;
    if (inicial?.ok) {
      abrirCapitulo(
        inicial.livro,
        inicial.capitulo,
        inicial.versiculosDestaque,
        inicial.primeiroDestaque,
      );
    } else {
      const primeiroLivro = parsed.livros[0];
      abrirCapitulo(primeiroLivro, primeiroLivro.capitulosOrdenados[0]);
    }
  } catch (err) {
    el.statusArquivo.textContent = "Erro ao carregar JSON";
    el.tituloLeitura.textContent = "Falha ao ler biblia.json";
    mostrarErro(`Erro ao carregar JSON: ${err.message}`);
  }
}

el.btnToggleLivros.addEventListener("click", () => {
  el.sidebarLivros.classList.toggle("recolhida");
});

el.formRef.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!estado.biblia) return;
  limparAvisos();
  const res = interpretarReferencia(el.inputRef.value, estado.biblia);
  if (!res.ok) {
    mostrarErro(res.erro);
    if (res.ambiguo && res.sugestoes?.length) {
      renderSugestoes(res.sugestoes, res.contextoTrecho);
    }
    return;
  }
  abrirCapitulo(
    res.livro,
    res.capitulo,
    res.versiculosDestaque,
    res.primeiroDestaque,
  );
});

el.areaSugestoes.addEventListener("click", (e) => {
  const chip = e.target.closest(".sugestao-chip");
  if (!chip || !estado.biblia || !estado.contextoSugestao) return;
  const livro = estado.biblia.livros[Number(chip.dataset.sugIdx)];
  if (!livro) return;

  const resolvido = resolverSugestaoEscolhida(livro, estado.contextoSugestao);
  if (!resolvido.ok) {
    mostrarErro(resolvido.erro);
    return;
  }
  abrirCapitulo(
    resolvido.livro,
    resolvido.capitulo,
    resolvido.versiculosDestaque,
    resolvido.primeiroDestaque,
  );
});

el.filtroLivro.addEventListener("input", () =>
  renderLivros(el.filtroLivro.value),
);

el.listaLivros.addEventListener("click", (e) => {
  const btn = e.target.closest(".livro-item");
  if (!btn || !estado.biblia) return;
  const livro = estado.biblia.livros[Number(btn.dataset.livroIdx)];
  if (livro) abrirCapitulo(livro, livro.capitulosOrdenados[0]);
});

el.listaCapitulos.addEventListener("click", (e) => {
  const btn = e.target.closest(".cap-btn");
  if (!btn || !estado.livroAtual) return;
  abrirCapitulo(estado.livroAtual, Number(btn.dataset.cap));
});

el.areaLeitura.addEventListener("click", (e) => {
  const favBtn = e.target.closest(".verso-fav");
  if (favBtn && estado.livroAtual && estado.capituloAtual !== null) {
    e.stopPropagation();
    const ver = Number(favBtn.dataset.favVer);
    const texto =
      estado.livroAtual.capitulos.get(estado.capituloAtual)?.get(ver) ?? "";
    toggleFavorito(estado.livroAtual, estado.capituloAtual, ver, texto);
    return;
  }
  const versoEl = e.target.closest(".verso");
  if (versoEl && estado.livroAtual && estado.capituloAtual !== null) {
    const ver = Number(versoEl.dataset.ver);
    estado.versiculosDestaque = new Set([ver]);
    el.inputRef.value = `${estado.livroAtual.abrev} ${estado.capituloAtual}:${ver}`;
    renderLeitura();
  }
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("ativa"));
    btn.classList.add("ativa");
    const tab = btn.dataset.tab;
    el.painelBusca.style.display = tab === "busca" ? "block" : "none";
    el.painelFavoritos.style.display = tab === "favoritos" ? "block" : "none";
  });
});

function lidarCliqueResultado(e) {
  const hit = e.target.closest(".resultado-hit");
  if (!hit || !estado.biblia) return;
  const ref = `${hit.dataset.jumpAbrev} ${hit.dataset.jumpCap}:${hit.dataset.jumpVer}`;
  const res = interpretarReferencia(ref, estado.biblia);
  if (res.ok) {
    abrirCapitulo(
      res.livro,
      res.capitulo,
      res.versiculosDestaque,
      res.primeiroDestaque,
    );
  }
}

el.resultadosBusca.addEventListener("click", lidarCliqueResultado);
el.listaFavoritos.addEventListener("click", lidarCliqueResultado);

el.btnProjetar.addEventListener("click", abrirProjecao);
el.btnSairProjecao.addEventListener("click", fecharProjecao);
el.btnProjAnterior.addEventListener("click", () => navegarProjecao(-1));
el.btnProjProximo.addEventListener("click", () => navegarProjecao(1));
el.btnProjFonteMenos.addEventListener("click", () =>
  aplicarFonteProjecao(estado.projecaoFonte - 4),
);
el.btnProjFonteMais.addEventListener("click", () =>
  aplicarFonteProjecao(estado.projecaoFonte + 4),
);

document.addEventListener("keydown", (e) => {
  if (!estado.projecaoAtiva) return;
  if (e.key === "Escape") {
    fecharProjecao();
  } else if (e.key === "ArrowRight") {
    navegarProjecao(1);
  } else if (e.key === "ArrowLeft") {
    navegarProjecao(-1);
  }
});

el.btnCopiarTrecho.addEventListener("click", copiarTrechoAtual);
el.btnBuscarPalavra.addEventListener("click", executarBusca);
el.inputPalavra.addEventListener("keydown", (e) => {
  if (e.key === "Enter") executarBusca();
});

el.btnCapAnterior.addEventListener("click", () => navegarCapitulo(-1));
el.btnCapProximo.addEventListener("click", () => navegarCapitulo(1));
el.btnTema.addEventListener("click", () => {
  aplicarTema(estado.tema === "dark" ? "light" : "dark");
});
el.btnFonteMenos.addEventListener("click", () =>
  aplicarFonte(estado.tamanhoFonte - 2),
);
el.btnFonteMais.addEventListener("click", () =>
  aplicarFonte(estado.tamanhoFonte + 2),
);
el.readerPane?.addEventListener("scroll", atualizarVisibilidadeTopo);
window.addEventListener("scroll", atualizarVisibilidadeTopo);
el.btnTopo.addEventListener("click", rolarParaTopo);

registrarServiceWorkerSeWeb();

(async function init() {
  const salvo = await lerEstadoApp();
  if (salvo) {
    estado.favoritos = salvo.favoritos;
    aplicarFonte(salvo.tamanhoFonte, false);
    aplicarFonteProjecao(salvo.projecaoFonte, false);
    aplicarTema(salvo.tema, false);
  }
  renderFavoritos();

  const padrao = await carregarBibliaPadrao();
  if (padrao?.encontrado) {
    ativarBiblia(
      padrao.conteudo,
      `${padrao.nome} (${padrao.tamanhoMB} MB)`,
      salvo?.ultimaReferencia,
    );
  } else {
    el.statusArquivo.textContent = "biblia.json não encontrado";
    el.tituloLeitura.textContent = "Arquivo biblia.json não localizado";
    mostrarErro(
      "Coloque o arquivo 'biblia.json' na raiz do projeto para carregar a Bíblia.",
    );
  }
})();
