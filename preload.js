const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("bibliaAPI", {
  carregarPadrao: () => ipcRenderer.invoke("biblia:carregar-padrao"),
  lerEstado: () => ipcRenderer.invoke("biblia:ler-estado"),
  salvarEstado: (estado) => ipcRenderer.invoke("biblia:salvar-estado", estado),
  copiarTexto: (texto) => ipcRenderer.invoke("biblia:copiar-texto", texto),
  definirTelaCheia: (ativo) =>
    ipcRenderer.invoke("biblia:tela-cheia", Boolean(ativo)),
});
