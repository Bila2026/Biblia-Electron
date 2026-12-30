const CHAVE_STORAGE_WEB = "biblia_estado_v1";

const ESTADO_PADRAO = {
  favoritos: [],
  ultimaReferencia: null,
  tamanhoFonte: 17,
  projecaoFonte: 34,
  tema: "light",
};

function normalizarEstado(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  return {
    favoritos: Array.isArray(obj.favoritos) ? obj.favoritos : [],
    ultimaReferencia:
      typeof obj.ultimaReferencia === "string" ? obj.ultimaReferencia : null,
    tamanhoFonte: Number.isFinite(Number(obj.tamanhoFonte))
      ? Number(obj.tamanhoFonte)
      : 17,
    projecaoFonte: Number.isFinite(Number(obj.projecaoFonte))
      ? Number(obj.projecaoFonte)
      : 34,
    tema: obj.tema === "dark" ? "dark" : "light",
  };
}

export function isElectron() {
  return Boolean(window.bibliaAPI);
}

export async function carregarBibliaPadrao() {
  if (isElectron() && typeof window.bibliaAPI.carregarPadrao === "function") {
    return window.bibliaAPI.carregarPadrao();
  }

  const caminhos = ["../biblia.json", "./biblia.json"];
  for (const url of caminhos) {
    try {
      const resp = await fetch(url, { cache: "no-store" });
      if (!resp.ok) continue;
      const buffer = await resp.arrayBuffer();
      let conteudo = new TextDecoder("utf-8").decode(buffer);
      if (conteudo.charCodeAt(0) === 0xfeff) {
        conteudo = conteudo.slice(1);
      }
      return {
        encontrado: true,
        nome: "biblia.json",
        tamanhoMB: (buffer.byteLength / 1024 / 1024).toFixed(2),
        conteudo,
      };
    } catch {
      // tenta próximo caminho relativo
    }
  }

  return { encontrado: false };
}

export async function lerEstadoApp() {
  if (isElectron() && typeof window.bibliaAPI.lerEstado === "function") {
    const salvo = await window.bibliaAPI.lerEstado();
    return normalizarEstado(salvo);
  }

  try {
    const raw = localStorage.getItem(CHAVE_STORAGE_WEB);
    if (!raw) return { ...ESTADO_PADRAO };
    return normalizarEstado(JSON.parse(raw));
  } catch {
    return { ...ESTADO_PADRAO };
  }
}

export async function salvarEstadoApp(estado) {
  const payload = normalizarEstado(estado);

  if (isElectron() && typeof window.bibliaAPI.salvarEstado === "function") {
    return window.bibliaAPI.salvarEstado(payload);
  }

  try {
    localStorage.setItem(CHAVE_STORAGE_WEB, JSON.stringify(payload));
    return { ok: true };
  } catch (err) {
    return { ok: false, erro: err.message };
  }
}

export async function copiarTextoApp(texto) {
  const valor = String(texto ?? "");
  if (isElectron() && typeof window.bibliaAPI.copiarTexto === "function") {
    return window.bibliaAPI.copiarTexto(valor);
  }

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(valor);
      return { ok: true };
    } catch {
      // fallback abaixo
    }
  }

  try {
    const area = document.createElement("textarea");
    area.value = valor;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    document.body.removeChild(area);
    return { ok: true };
  } catch (err) {
    return { ok: false, erro: err.message };
  }
}

export async function definirTelaCheiaApp(ativo) {
  const ligar = Boolean(ativo);

  if (isElectron() && typeof window.bibliaAPI.definirTelaCheia === "function") {
    return window.bibliaAPI.definirTelaCheia(ligar);
  }

  try {
    if (
      ligar &&
      !document.fullscreenElement &&
      document.documentElement.requestFullscreen
    ) {
      await document.documentElement.requestFullscreen();
    } else if (
      !ligar &&
      document.fullscreenElement &&
      document.exitFullscreen
    ) {
      await document.exitFullscreen();
    }
    return { fullScreen: Boolean(document.fullscreenElement) };
  } catch {
    return { fullScreen: false };
  }
}

export function registrarServiceWorkerSeWeb() {
  if (isElectron()) return;
  if (!("serviceWorker" in navigator)) return;
  if (location.protocol !== "http:" && location.protocol !== "https:") return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // falha de registro do SW não bloqueia o app
    });
  });
}
