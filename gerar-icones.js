const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function criarChunk(tipo, dados) {
  const tipoBuf = Buffer.from(tipo, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(dados.length, 0);

  const crcEntrada = Buffer.concat([tipoBuf, dados]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcEntrada), 0);

  return Buffer.concat([lenBuf, tipoBuf, dados, crcBuf]);
}

function dentroSimbolo(x, y, tamanho) {
  const nx = (x + 0.5) / tamanho;
  const ny = (y + 0.5) / tamanho;

  // Moldura arredondada interna clara
  const margem = 0.16;
  const naEsquerda = nx >= margem && nx <= 1 - margem;
  const emCimaOuBaixo = ny >= margem && ny <= 1 - margem;
  if (!naEsquerda || !emCimaOuBaixo) return false;

  // Desenho geométrico simples de um livro aberto / cruz estilizada
  const lombadaX = Math.abs(nx - 0.5) <= 0.025 && ny >= 0.24 && ny <= 0.76;
  const paginaEsq = nx >= 0.24 && nx <= 0.48 && ny >= 0.28 && ny <= 0.72;
  const paginaDir = nx >= 0.52 && nx <= 0.76 && ny >= 0.28 && ny <= 0.72;
  const detalheLinhaEsq =
    nx >= 0.29 && nx <= 0.44 && Math.abs(ny - 0.44) <= 0.018;
  const detalheLinhaDir =
    nx >= 0.56 && nx <= 0.71 && Math.abs(ny - 0.44) <= 0.018;

  if (detalheLinhaEsq || detalheLinhaDir) return false;
  return lombadaX || paginaEsq || paginaDir;
}

function gerarPng(tamanho, caminhoSaida) {
  // Fundo: #1e3a8a (30, 58, 138) | Símbolo: #f8fafc (248, 250, 252)
  const fundo = [30, 58, 138, 255];
  const simbolo = [248, 250, 252, 255];

  const larguraLinha = tamanho * 4 + 1; // 1 byte de filtro por linha + RGBA
  const raw = Buffer.alloc(larguraLinha * tamanho);

  for (let y = 0; y < tamanho; y++) {
    const offsetLinha = y * larguraLinha;
    raw[offsetLinha] = 0; // filtro None

    for (let x = 0; x < tamanho; x++) {
      const cor = dentroSimbolo(x, y, tamanho) ? simbolo : fundo;
      const px = offsetLinha + 1 + x * 4;
      raw[px] = cor[0];
      raw[px + 1] = cor[1];
      raw[px + 2] = cor[2];
      raw[px + 3] = cor[3];
    }
  }

  const assinatura = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const idat = zlib.deflateSync(raw, { level: 9 });
  const iend = Buffer.alloc(0);

  const png = Buffer.concat([
    assinatura,
    criarChunk("IHDR", ihdr),
    criarChunk("IDAT", idat),
    criarChunk("IEND", iend),
  ]);

  fs.mkdirSync(path.dirname(caminhoSaida), { recursive: true });
  fs.writeFileSync(caminhoSaida, png);
}

const pastaSrc = path.join(__dirname, "src");
gerarPng(192, path.join(pastaSrc, "icon-192.png"));
gerarPng(512, path.join(pastaSrc, "icon-512.png"));

console.log(
  "Ícones gerados com sucesso em src/icon-192.png e src/icon-512.png",
);
