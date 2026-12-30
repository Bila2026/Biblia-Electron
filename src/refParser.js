import { normalizarTexto } from "./parser.js";

function normalizarNumeraisRomanos(texto) {
  return texto
    .replace(/\biii\b/gi, "3")
    .replace(/\bii\b/gi, "2")
    .replace(/\bi\b/gi, "1");
}

function similaridade(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + custo,
      );
    }
  }

  return 1 - dp[m][n] / Math.max(m, n);
}

export function ranquearLivros(consultaLivro, livros) {
  const limpo = normalizarNumeraisRomanos(
    normalizarTexto(consultaLivro, true),
  ).trim();
  if (!limpo) return [];

  return livros
    .map((livro) => {
      const abrevNorm = normalizarNumeraisRomanos(
        normalizarTexto(livro.abrev, true),
      );
      const nomeNorm = normalizarNumeraisRomanos(
        normalizarTexto(livro.nome, true),
      );

      let score = 0;
      let exato = false;

      if (abrevNorm === limpo || nomeNorm === limpo) {
        score = 100;
        exato = true;
      } else if (nomeNorm.startsWith(limpo) || abrevNorm.startsWith(limpo)) {
        score = 72 + (limpo.length / Math.max(nomeNorm.length, 1)) * 18;
      } else if (nomeNorm.includes(limpo)) {
        score = 54;
      } else {
        const sim = Math.max(
          similaridade(limpo, nomeNorm),
          similaridade(limpo, abrevNorm),
        );
        if (sim >= 0.55) {
          score = sim * 48;
        }
      }

      return { livro, score, exato };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.livro.index - b.livro.index);
}

function resolverTrechoNoLivro(
  livro,
  temCapExplicitado,
  capNum,
  verInicio,
  verFim,
) {
  const capAlvo = temCapExplicitado ? capNum : livro.capitulosOrdenados[0];
  const versiculosMap = livro.capitulos.get(capAlvo);

  if (!versiculosMap) {
    return {
      ok: false,
      erro: `Capítulo ${capAlvo} não existe em ${livro.nome}.`,
    };
  }

  if (verInicio !== null) {
    if (verInicio <= 0 || verFim < verInicio) {
      return { ok: false, erro: "Intervalo de versículos inválido." };
    }
    const existem = [];
    for (let v = verInicio; v <= verFim; v++) {
      if (versiculosMap.has(v)) existem.push(v);
    }
    if (!existem.length) {
      return {
        ok: false,
        erro: `Versículo(s) ${verInicio}${verFim !== verInicio ? "-" + verFim : ""} não encontrado(s) em ${livro.nome} ${capAlvo}.`,
      };
    }
    return {
      ok: true,
      livro,
      capitulo: capAlvo,
      versiculosDestaque: new Set(existem),
      primeiroDestaque: existem[0],
    };
  }

  return {
    ok: true,
    livro,
    capitulo: capAlvo,
    versiculosDestaque: new Set(),
    primeiroDestaque: null,
  };
}

export function interpretarReferencia(entradaBruta, biblia) {
  const texto = String(entradaBruta ?? "").trim();
  if (!texto) {
    return {
      ok: false,
      erro: "Digite uma referência (ex: gn 1, jo 1:3, jo 1:1-4).",
    };
  }

  const match = texto.match(
    /^(.+?)\s+(\d+)(?:\s*:\s*(\d+)(?:\s*-\s*(\d+))?)?$/i,
  );
  let livroParte = texto;
  let temCapExplicitado = false;
  let capNum = 1;
  let verInicio = null;
  let verFim = null;

  if (match) {
    livroParte = match[1].trim();
    temCapExplicitado = true;
    capNum = Number(match[2]);
    if (match[3]) {
      verInicio = Number(match[3]);
      verFim = match[4] ? Number(match[4]) : verInicio;
    }
  }

  const candidatos = ranquearLivros(livroParte, biblia.livros);
  if (!candidatos.length) {
    return { ok: false, erro: `Livro '${livroParte}' não encontrado.` };
  }

  const top = candidatos[0];
  const segundo = candidatos[1];

  const ambiguo = !top.exato && segundo && top.score - segundo.score < 12;

  if (ambiguo) {
    const sugestoes = candidatos.slice(0, 6).map((c) => c.livro);
    return {
      ok: false,
      ambiguo: true,
      sugestoes,
      contextoTrecho: { temCapExplicitado, capNum, verInicio, verFim },
      erro: `Vários livros correspondem a '${livroParte}'. Escolha um abaixo:`,
    };
  }

  const resolvido = resolverTrechoNoLivro(
    top.livro,
    temCapExplicitado,
    capNum,
    verInicio,
    verFim,
  );

  if (!resolvido.ok) return resolvido;

  return {
    ...resolvido,
    sugestoes: candidatos.slice(0, 5).map((c) => c.livro),
  };
}

export function resolverSugestaoEscolhida(livro, contextoTrecho) {
  return resolverTrechoNoLivro(
    livro,
    contextoTrecho.temCapExplicitado,
    contextoTrecho.capNum,
    contextoTrecho.verInicio,
    contextoTrecho.verFim,
  );
}
