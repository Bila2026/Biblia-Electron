const { app, BrowserWindow, ipcMain, clipboard } = require("electron");
const fs = require("fs/promises");
const path = require("path");

const ESTADO_PATH = () =>
  path.join(app.getPath("userData"), "estado-biblia.json");

function criarJanela() {
  const win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 360,
    minHeight: 540,
    title: "Bíblia — Gerenciador & Leitor",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, "src", "index.html"));
}

async function lerJsonLimpo(caminho) {
  const stat = await fs.stat(caminho);
  let conteudo = await fs.readFile(caminho, "utf-8");
  if (conteudo.charCodeAt(0) === 0xfeff) {
    conteudo = conteudo.slice(1);
  }
  return {
    nome: path.basename(caminho),
    caminho,
    tamanhoMB: (stat.size / 1024 / 1024).toFixed(2),
    conteudo,
  };
}

function obterCaminhosBiblia() {
  const caminhos = [];
  if (app.isPackaged) {
    caminhos.push(path.join(process.resourcesPath, "biblia.json"));
  }
  caminhos.push(
    path.join(__dirname, "biblia.json"),
    path.join(app.getPath("userData"), "biblia.json"),
  );
  return caminhos;
}

ipcMain.handle("biblia:carregar-padrao", async () => {
  for (const caminho of obterCaminhosBiblia()) {
    try {
      await fs.access(caminho);
      const arquivo = await lerJsonLimpo(caminho);
      return { encontrado: true, ...arquivo };
    } catch {
      // tenta o próximo caminho candidato
    }
  }

  return { encontrado: false };
});

ipcMain.handle("biblia:ler-estado", async () => {
  try {
    const raw = await fs.readFile(ESTADO_PATH(), "utf-8");
    const parsed = JSON.parse(raw);
    return {
      favoritos: Array.isArray(parsed.favoritos) ? parsed.favoritos : [],
      ultimaReferencia:
        typeof parsed.ultimaReferencia === "string"
          ? parsed.ultimaReferencia
          : null,
      tamanhoFonte: Number.isFinite(Number(parsed.tamanhoFonte))
        ? Number(parsed.tamanhoFonte)
        : 17,
      projecaoFonte: Number.isFinite(Number(parsed.projecaoFonte))
        ? Number(parsed.projecaoFonte)
        : 34,
      tema: parsed.tema === "dark" ? "dark" : "light",
    };
  } catch {
    return {
      favoritos: [],
      ultimaReferencia: null,
      tamanhoFonte: 17,
      projecaoFonte: 34,
      tema: "light",
    };
  }
});

ipcMain.handle("biblia:salvar-estado", async (_event, estado) => {
  try {
    await fs.mkdir(path.dirname(ESTADO_PATH()), { recursive: true });
    await fs.writeFile(ESTADO_PATH(), JSON.stringify(estado, null, 2), "utf-8");
    return { ok: true };
  } catch (err) {
    return { ok: false, erro: err.message };
  }
});

ipcMain.handle("biblia:copiar-texto", async (_event, texto) => {
  try {
    clipboard.writeText(String(texto ?? ""));
    return { ok: true };
  } catch (err) {
    return { ok: false, erro: err.message };
  }
});

ipcMain.handle("biblia:tela-cheia", async (event, ativo) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) {
    win.setFullScreen(Boolean(ativo));
    return { fullScreen: win.isFullScreen() };
  }
  return { fullScreen: false };
});

app.whenReady().then(() => {
  criarJanela();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) criarJanela();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
