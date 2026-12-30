export function normalizarTexto(texto, semAcento = true) {
  const lower = String(texto ?? "").toLowerCase();
  return semAcento
    ? lower.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    : lower;
}

export function parsearBibliaJson(rawJsonText) {
  const dados = JSON.parse(rawJsonText);

  if (!Array.isArray(dados) || dados.length === 0) {
    throw new Error("A raiz do JSON deve ser um array não vazio de livros.");
  }

  const livros = [];
  const indicePorChave = new Map();
  let totalCapitulos = 0;
  let totalVersiculos = 0;

  dados.forEach((item, idxLivro) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Livro inválido na posição ${idxLivro}.`);
    }

    const abrev = String(item.abrev ?? "").trim();
    const nome = String(item.livro ?? "").trim();
    if (!abrev || !nome) {
      throw new Error(
        `Livro na posição ${idxLivro} precisa de 'abrev' e 'livro'.`,
      );
    }

    const capitulosMap = new Map();

    const adicionarCapitulo = (capKey, verObj) => {
      const numCap = Number(capKey);
      if (!Number.isInteger(numCap) || numCap <= 0) {
        throw new Error(`Capítulo inválido '${capKey}' em ${nome}.`);
      }
      if (!verObj || typeof verObj !== "object" || Array.isArray(verObj)) {
        throw new Error(
          `Versículos inválidos no capítulo ${numCap} de ${nome}.`,
        );
      }

      const versiculosMap = new Map();
      for (const [verKey, texto] of Object.entries(verObj)) {
        const numVer = Number(verKey);
        if (!Number.isInteger(numVer) || numVer <= 0) {
          throw new Error(
            `Versículo inválido '${verKey}' em ${nome} ${numCap}.`,
          );
        }
        versiculosMap.set(numVer, String(texto ?? ""));
      }

      if (versiculosMap.size === 0) {
        throw new Error(`Capítulo ${numCap} de ${nome} não possui versículos.`);
      }

      capitulosMap.set(numCap, versiculosMap);
      totalCapitulos += 1;
      totalVersiculos += versiculosMap.size;
    };

    if (Array.isArray(item.capitulos)) {
      for (const capItem of item.capitulos) {
        if (!capItem || typeof capItem !== "object" || Array.isArray(capItem)) {
          throw new Error(`Item de capítulo inválido em ${nome}.`);
        }
        for (const [capKey, verObj] of Object.entries(capItem)) {
          adicionarCapitulo(capKey, verObj);
        }
      }
    } else if (item.capitulos && typeof item.capitulos === "object") {
      for (const [capKey, verObj] of Object.entries(item.capitulos)) {
        adicionarCapitulo(capKey, verObj);
      }
    } else {
      throw new Error(`Campo 'capitulos' ausente ou inválido em ${nome}.`);
    }

    const capitulosOrdenados = Array.from(capitulosMap.keys()).sort(
      (a, b) => a - b,
    );

    const livroEstruturado = {
      index: idxLivro,
      abrev,
      nome,
      capitulos: capitulosMap,
      capitulosOrdenados,
    };

    livros.push(livroEstruturado);
    indicePorChave.set(normalizarTexto(abrev, true), livroEstruturado);
    indicePorChave.set(normalizarTexto(nome, true), livroEstruturado);
  });

  return {
    livros,
    indicePorChave,
    resumo: {
      livros: livros.length,
      capitulos: totalCapitulos,
      versiculos: totalVersiculos,
    },
  };
}
