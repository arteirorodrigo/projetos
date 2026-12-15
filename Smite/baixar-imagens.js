"use strict";
// Traz para a pasta imagens/ as imagens de deuses e itens da wiki do SMITE 2. Só baixa as que faltam.
// Uso: node baixar-imagens.js          (ou dois cliques em "Baixar imagens.bat")
//      node baixar-imagens.js --tudo   (baixa todas de novo, por exemplo se a arte mudou)
const fs = require("fs"), path = require("path"), vm = require("vm");
const PASTA = path.join(__dirname, "imagens");
const tudo = process.argv.includes("--tudo");

// Usa a leitura da wiki do próprio app.js (sem a parte que liga a tela), para os dois pedirem os mesmos arquivos.
function carregarApp() {
  const partes = fs.readFileSync(path.join(__dirname, "app.js"), "utf8").split("// ---------- início ----------");
  if (partes.length !== 2) throw new Error("não achei o marcador de início no app.js");
  const elemento = { innerHTML: "" };
  const ctx = vm.createContext({
    fetch, URLSearchParams, console,
    document: { querySelector: () => elemento },
    localStorage: { getItem: () => null, setItem: () => {} },
  });
  return vm.runInContext(`${partes[0]}\n;({ baixarDados, est, nomeLocal, imgWiki });`, ctx);
}

async function baixar(url, destino) {
  for (let tentativa = 1; ; tentativa++) {
    try {
      const r = await fetch(url, { headers: { Accept: "image/png,image/*" }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error("a wiki respondeu " + r.status);
      if (!(r.headers.get("content-type") || "").startsWith("image/")) throw new Error("a resposta não é uma imagem");
      const dados = Buffer.from(await r.arrayBuffer());
      if (!dados.length) throw new Error("arquivo vazio");
      fs.writeFileSync(destino + ".tmp", dados);
      fs.renameSync(destino + ".tmp", destino);
      return;
    } catch (e) {
      if (tentativa === 3) throw e;
      await new Promise(ok => setTimeout(ok, tentativa * 2000));
    }
  }
}

(async () => {
  const app = carregarApp();
  console.log("Lendo a lista de deuses e itens da wiki...");
  await app.baixarDados();
  const lista = new Map(); // nome local -> endereço
  const somar = (arquivo, largura) => { if (arquivo) lista.set(app.nomeLocal(arquivo), app.imgWiki(arquivo, largura)); };
  for (const it of Object.values(app.est.dados.itens)) somar(it.imagem, 128);
  for (const d of app.est.dados.deuses) somar(d.imagem, 256);

  fs.mkdirSync(PASTA, { recursive: true });
  const fila = [...lista].filter(([nome]) => tudo || !fs.existsSync(path.join(PASTA, nome)));
  console.log(`${lista.size} imagens no total, ${fila.length} para baixar.`);
  const falhas = []; let feitas = 0; const total = fila.length;
  const trabalhar = async () => {
    for (let x; (x = fila.shift());) {
      try { await baixar(x[1], path.join(PASTA, x[0])); } catch (e) { falhas.push(`${x[0]}: ${e.message}`); }
      if (++feitas % 25 === 0 || feitas === total) console.log(`${feitas}/${total}`);
    }
  };
  await Promise.all([1, 2, 3, 4].map(trabalhar));
  if (falhas.length) { console.log(`Não consegui baixar ${falhas.length}:\n` + falhas.join("\n")); process.exitCode = 1; }
  else console.log("Pronto, todas as imagens estão na pasta imagens.");
})().catch(e => { console.error("Erro: " + e.message); process.exitCode = 1; });
