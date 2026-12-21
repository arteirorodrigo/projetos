"use strict";
// Builds SMITE 2 — programa pessoal. Dados de itens e deuses: wiki.smite2.com (CC BY-NC-SA 3.0).
// Builds recentes: api.smitebrain.com (CC BY 4.0).
// Favoritos ficam salvos só neste navegador (localStorage). Builds e partidas antigas continuam guardadas e entram no Backup, mas não aparecem mais.

const WIKI = "https://wiki.smite2.com";
const API = WIKI + "/api.php";
const SMITEBRAIN = "https://api.smitebrain.com/v1";
const DIAS_PARA_ATUALIZAR = 3;

const ATRIBUTOS = {
  Str: "Força", Int: "Inteligência", AS: "Vel. de ataque", Crit: "Chance de crítico",
  LS: "Roubo de vida", Pen: "Penetração", "Pen%": "Penetração %", HP: "Vida", MP: "Mana",
  HPR: "Regen. de vida", MPR: "Regen. de mana", PProt: "Prot. física", MProt: "Prot. mágica",
  CDR: "Recarga", BAP: "Dano do ataque básico", Echo: "Eco", Damp: "Amortecimento",
  Plat: "Blindagem", Ten: "Tenacidade", MS: "Vel. de movimento", Path: "Pathfinding",
};
const TIPOS = {
  Offensive: "Ofensivo", Defensive: "Defensivo", Hybrid: "Híbrido", Starter: "Inicial",
  Relic: "Relíquia", Consumable: "Consumível", "God Specific": "Exclusivo", Curio: "Curio",
  Componente: "Componente",
};
const FUNCOES = ["Solo", "Jungle", "Mid", "Carry", "Support"];

// ---------- armazenamento ----------
const guardar = (k, v) => localStorage.setItem("sb." + k, JSON.stringify(v));
const ler = (k, padrao) => { try { const v = localStorage.getItem("sb." + k); return v ? JSON.parse(v) : padrao; } catch { return padrao; } };

const est = {
  dados: ler("dados", null),          // { itens: {nome: item}, deuses: [deus], quando }
  builds: ler("builds", []),          // { id, deus, nome, itens: [nome], notas, criado }
  partidas: ler("partidas", []),      // { id, deus, data, res: "V"|"D", k, d, a, modo, buildId, notas }
  favs: ler("favs", []),
  recentes: ler("recentes", []),
  filtros: ler("filtros", { funcao: "", dano: "", ataque: "", panteao: "" }),
  filtrosSB: ler("filtrosSB", { rota: "main", rank: "master", resultado: "", aspecto: false }),
};
if (est.filtrosSB.rank === "obsidian") est.filtrosSB.rank = "master"; // Obsidian+ saiu dos filtros
const salvarTudo = () => { guardar("builds", est.builds); guardar("partidas", est.partidas); guardar("favs", est.favs); guardar("recentes", est.recentes); };

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Imagens: usa a pasta imagens/ (baixar-imagens.js) e só recorre à wiki se o arquivo ainda não estiver lá.
const nomeLocal = arquivo => arquivo.trim().replace(/ /g, "_").replace(/[<>:"/\\|?*]/g, "-");
const imgWiki = (arquivo, w) => `${WIKI}/w/Special:Redirect/file/${encodeURIComponent(arquivo.trim().replace(/ /g, "_"))}?width=${w}`;
const tagImg = (arquivo, w, atributos = "") => arquivo
  ? `<img ${atributos} src="imagens/${encodeURIComponent(nomeLocal(arquivo))}" data-wiki="${imgWiki(arquivo, w)}" referrerpolicy="no-referrer" alt="" onerror="semImagem(this)">`
  : `<img alt="" style="visibility:hidden">`;
function semImagem(el) {
  const wiki = el.dataset.wiki;
  if (wiki) { delete el.dataset.wiki; el.src = wiki; } else el.style.visibility = "hidden";
}
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘`´]/g, "'");
const status = t => { $("#status").innerHTML = t; };

// ---------- wiki ----------
async function api(params) {
  const url = API + "?" + new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params });
  const r = await fetch(url);
  if (!r.ok) throw new Error("wiki respondeu " + r.status);
  return r.json();
}
async function paginasCom(modelo) {
  const r = await api({ action: "query", list: "embeddedin", eititle: modelo, einamespace: "0", eilimit: "500" });
  return r.query.embeddedin.map(p => p.title);
}
async function conteudos(titulos, aoAvancar) {
  const out = [];
  for (let i = 0; i < titulos.length; i += 50) {
    const r = await api({ action: "query", prop: "revisions|categories", rvprop: "content", rvslots: "main", cllimit: "max", titles: titulos.slice(i, i + 50).join("|") });
    for (const p of r.query.pages) if (p.revisions) out.push({ titulo: p.title, texto: p.revisions[0].slots.main.content, cats: (p.categories || []).map(c => c.title) });
    aoAvancar?.(Math.min(i + 50, titulos.length), titulos.length);
  }
  return out;
}
function bloco(texto, modelo) {
  const i = texto.indexOf("{{" + modelo);
  if (i < 0) return null;
  const f = texto.indexOf("\n}}", i);
  return texto.slice(i + modelo.length + 2, f < 0 ? undefined : f);
}
function campos(b) {
  const out = {};
  for (const parte of ("\n" + b).split(/\n\|(?=\s*[\w ]+?\s*=)/).slice(1)) {
    const k = parte.indexOf("=");
    out[parte.slice(0, k).trim()] = parte.slice(k + 1).trim();
  }
  return out;
}
function textoLimpo(w) {
  if (!w) return "";
  let s = w.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/\[\[File:[^\]]*\]\]/gi, "")
    .replace(/\[\[(?:[^\]]*\|)?([^\]|]*)\]\]/g, "$1")
    .replace(/\{\{[^{}]*\}\}/g, "");
  s = esc(s).replace(/'''(.+?)'''/g, "<b>$1</b>").replace(/''(.+?)''/g, "<i>$1</i>").replace(/^\s*\*+\s*/gm, "• ");
  return s.replace(/\n{3,}/g, "\n\n").trim();
}

function lerItem(p) {
  const b = bloco(p.texto, "Item infobox");
  if (!b) return null;
  if (p.cats.some(c => /Removed items|Unreleased items/.test(c))) return null;
  const c = campos(b);
  const nome = c.name || p.titulo;
  let tier = parseInt(c.tier);
  if (!tier) { const m = p.cats.join(" ").match(/Tier (\d) items/); tier = m ? +m[1] : 0; }
  let tipo = c.type || (tier && tier < 3 ? "Componente" : "");
  const stats = [];
  for (let n = 1; n <= 6; n++) {
    const m = (c["stat" + n] || "").match(/\{\{(\w+)\|([\d.]+)(%?)\}\}/);
    if (m) stats.push({ cod: m[1] === "Pen" && m[3] ? "Pen%" : m[1], v: +m[2], pct: !!m[3] });
  }
  return {
    nome, tier, tipo, imagem: c.image, custo: +c.cost || 0, custoTotal: +c.totalcost || +c.cost || 0, stats,
    passiva: textoLimpo(c.passive), ativa: textoLimpo(c.active),
  };
}
function lerDeus(p) {
  const b = bloco(p.texto, "God infoboxS2");
  if (!b) return null;
  const c = campos(b);
  return {
    nome: c.name || p.titulo, titulo: textoLimpo(c.title), imagem: c.image, panteao: c.pantheon || "",
    funcoes: [c.role1, c.role2].filter(Boolean), ataque: c["attack type"] || "", dano: c["attack damage"] || "",
  };
}

async function baixarDados() {
  status("Baixando itens da wiki…");
  const ti = await paginasCom("Template:Item infobox");
  const pi = await conteudos(ti, (a, t) => status(`Baixando itens da wiki… ${a}/${t}`));
  status("Baixando deuses da wiki…");
  const tg = await paginasCom("Template:God infoboxS2");
  const pg = await conteudos(tg, (a, t) => status(`Baixando deuses da wiki… ${a}/${t}`));
  const itens = {};
  for (const p of pi) { const it = lerItem(p); if (it) itens[it.nome] = it; }
  const deuses = pg.map(lerDeus).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome));
  if (!deuses.length || !Object.keys(itens).length) throw new Error("a wiki não devolveu dados");
  est.dados = { itens, deuses, quando: new Date().toISOString() };
  guardar("dados", est.dados);
}
function mostrarStatusDados() {
  const d = est.dados;
  if (!d) return;
  const q = new Date(d.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  status(`${Object.keys(d.itens).length} itens e ${d.deuses.length} deuses da <a href="${WIKI}" target="_blank" rel="noopener">wiki do SMITE 2</a> (CC BY-NC-SA), atualizados em ${q}.`);
}
async function atualizar(silencioso) {
  try { await baixarDados(); mostrarStatusDados(); rotear(); }
  catch (e) {
    if (est.dados) { mostrarStatusDados(); if (!silencioso) alert("Não consegui atualizar: " + e.message); }
    else $("#app").innerHTML = `<div class="carregando">Não consegui baixar os dados da wiki (${esc(e.message)}).<br>Confira a internet e clique em <b>Atualizar dados</b>.</div>`;
  }
}

// ---------- contas ----------
const deusPorNome = nome => est.dados.deuses.find(d => d.nome === nome);
const chave = s => norm(s).replace(/[^a-z0-9]/g, "");
// ---------- telas ----------
function rotear() {
  if (!est.dados) return;
  const naJogadores = location.hash.startsWith("#/jogador");
  document.querySelectorAll(".nav a").forEach(a => a.classList.toggle("ativo", (a.getAttribute("href") === "#/jogadores") === naJogadores));
  if (/^#\/jogadores\/?$/.test(location.hash)) return telaJogadores();
  const mj = location.hash.match(/^#\/jogador\/(.+)$/);
  if (mj) return telaJogador(decodeURIComponent(mj[1]));
  const m = location.hash.match(/^#\/deus\/(.+)$/);
  const deus = m && deusPorNome(decodeURIComponent(m[1]));
  if (deus) telaDeus(deus); else telaInicio();
}

const classeDano = d => d.dano === "Physical" ? "fis" : d.dano === "Magical" ? "mag" : "";

function cartaoDeus(d) {
  return `<a class="deus" href="#/deus/${encodeURIComponent(d.nome)}" title="${esc(d.nome)} — ${esc(d.titulo)}">
    ${est.favs.includes(d.nome) ? '<span class="fav">★</span>' : ""}
    ${tagImg(d.imagem, 256, 'loading="lazy"')}
    <div class="nome ${classeDano(d)}">${esc(d.nome)}</div></a>`;
}

function filtrarDeuses() {
  const f = est.filtros, q = norm($("#busca").value.trim());
  let lista = est.dados.deuses.filter(d =>
    (!f.funcao || d.funcoes.includes(f.funcao)) && (!f.dano || d.dano === f.dano) && (!f.ataque || d.ataque === f.ataque) &&
    (!f.panteao || d.panteao === f.panteao));
  if (q) {
    lista = lista.filter(d => norm(d.nome).includes(q) || norm(d.titulo).includes(q) || norm(d.panteao).includes(q));
    lista.sort((a, b) => (norm(b.nome).startsWith(q) - norm(a.nome).startsWith(q)) || a.nome.localeCompare(b.nome));
  }
  return lista;
}

function telaInicio() {
  document.title = "Builds SMITE 2";
  const f = est.filtros;
  const chip = (grupo, valor, rotulo) => `<button class="chip ${f[grupo] === valor ? "ativo" : ""}" data-filtro="${grupo}" data-valor="${esc(valor)}">${rotulo}</button>`;
  const panteoes = [...new Set(est.dados.deuses.map(d => d.panteao).filter(Boolean))].sort();
  const algumFiltro = f.funcao || f.dano || f.ataque || f.panteao || $("#busca").value.trim();
  const lista = filtrarDeuses();
  let html = `<div class="filtros">
    <div class="grupo"><span>Função</span><div class="seg">${FUNCOES.map(x => chip("funcao", x, x)).join("")}</div></div>
    <div class="grupo"><span>Dano</span><div class="seg">${chip("dano", "Physical", "Físico")}${chip("dano", "Magical", "Mágico")}</div></div>
    <div class="grupo"><span>Ataque</span><div class="seg">${chip("ataque", "Melee", "Corpo a corpo")}${chip("ataque", "Ranged", "À distância")}</div></div>
    <div class="grupo"><span>Panteão</span><select id="sel-panteao"><option value="">Todos</option>${panteoes.map(p => `<option ${f.panteao === p ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></div>
    ${algumFiltro ? '<button class="limpar" id="limpar">Limpar filtros</button>' : ""}
  </div>`;
  if (!algumFiltro) {
    const favs = est.favs.map(deusPorNome).filter(Boolean);
    const rec = est.recentes.map(deusPorNome).filter(Boolean);
    if (favs.length) html += `<h2 class="secao">Favoritos</h2><div class="grade">${favs.map(cartaoDeus).join("")}</div>`;
    if (rec.length) html += `<h2 class="secao">Vistos por último</h2><div class="grade">${rec.map(cartaoDeus).join("")}</div>`;
    html += `<h2 class="secao">Todos os deuses <small>${lista.length}</small></h2><p class="legenda"><span>Dano físico</span><span class="mag">Dano mágico</span></p>`;
  } else html += `<h2 class="secao">${lista.length} deus${lista.length === 1 ? "" : "es"} <small>Enter abre o primeiro</small></h2>`;
  html += lista.length ? `<div class="grade" id="grade-principal">${lista.map(cartaoDeus).join("")}</div>` : `<div class="vazio">Nenhum deus com esse filtro.</div>`;
  $("#app").innerHTML = html;
  $("#grade-principal .deus")?.classList.toggle("foco", !!algumFiltro);

  $("#app").querySelectorAll("[data-filtro]").forEach(b => b.onclick = () => {
    const g = b.dataset.filtro;
    f[g] = f[g] === b.dataset.valor ? "" : b.dataset.valor;
    guardar("filtros", f); telaInicio();
  });
  $("#sel-panteao").onchange = e => { f.panteao = e.target.value; guardar("filtros", f); telaInicio(); };
  if ($("#limpar")) $("#limpar").onclick = () => { est.filtros = { funcao: "", dano: "", ataque: "", panteao: "" }; guardar("filtros", est.filtros); $("#busca").value = ""; telaInicio(); };
}

function telaDeus(d) {
  document.title = d.nome + " · Builds SMITE 2";
  est.recentes = [d.nome, ...est.recentes.filter(n => n !== d.nome)].slice(0, 12);
  guardar("recentes", est.recentes);
  const fav = est.favs.includes(d.nome);
  const etiquetas = [
    ...d.funcoes.map(f => `<span>${esc(f)}</span>`),
    d.dano && `<span class="${classeDano(d)}">${d.dano === "Physical" ? "Dano físico" : "Dano mágico"}</span>`,
    d.ataque && `<span>${d.ataque === "Melee" ? "Corpo a corpo" : "À distância"}</span>`,
    d.panteao && `<span>${esc(d.panteao)}</span>`,
    `<a href="${WIKI}/w/${encodeURIComponent(d.nome.replace(/ /g, "_"))}" target="_blank" rel="noopener">Abrir na wiki</a>`,
  ].filter(Boolean).join("");
  $("#app").innerHTML = `
    <div class="cabeca">
      ${tagImg(d.imagem, 256, `class="retrato ${classeDano(d)}"`)}
      <div><h1>${esc(d.nome)}</h1><div class="sub">${esc(d.titulo)}</div><div class="etiquetas">${etiquetas}</div></div>
      <div class="acoes"><button id="btn-fav" aria-pressed="${fav}">${fav ? "★ Favorito" : "☆ Favoritar"}</button><a class="botao" href="#/">Todos os deuses</a></div>
    </div>
    <div id="recentes"></div>`;
  $("#btn-fav").onclick = () => { est.favs = fav ? est.favs.filter(n => n !== d.nome) : [...est.favs, d.nome]; guardar("favs", est.favs); telaDeus(d); };
  painelRecentes(d);
}

// ---------- builds recentes (SMITEBrain) ----------
// API pública, sem chave: https://api.smitebrain.com/docs — "Statistics by smitebrain (CC BY 4.0)".
const ROTAS = { main: "Principal", solo: "Solo", jungle: "Jungle", mid: "Mid", carry: "Carry", support: "Support" };
const RANKS = { master: "Master+", demigod: "Demigod+" }; // de Master para cima
const RESULTADOS = { "": "Todas", win: "Vitórias", loss: "Derrotas" };
const cacheSB = new Map();
let pedidoSB = 0;

async function apiSB(caminho, params) {
  const url = `${SMITEBRAIN}/${caminho}?${new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ""))}`;
  const c = cacheSB.get(url);
  if (c && Date.now() - c.quando < 5 * 60e3) return c.json;
  const r = await fetch(url);
  if (r.status === 429) throw new Error("muitas consultas seguidas; espere um minuto");
  if (!r.ok) throw new Error("o SMITEBrain respondeu " + r.status);
  const json = await r.json();
  cacheSB.set(url, { quando: Date.now(), json });
  return json;
}
// Usa o nome da wiki quando o item existe lá, para ter ícone e atributos.
function nomeNaWiki(nome) {
  if (est.dados.itens[nome]) return nome;
  const k = chave(nome);
  return Object.keys(est.dados.itens).find(n => chave(n) === k) || nome;
}
function htmlItem(nome, extra = "", slot = "") {
  const it = est.dados.itens[nome];
  const dica = it ? `${nome} — ${TIPOS[it.tipo] || it.tipo} · ${it.custoTotal} ouro\n` + it.stats.map(s => `+${s.v}${s.pct ? "%" : ""} ${ATRIBUTOS[s.cod] || s.cod}`).join("\n") : nome;
  return `<div class="item ${slot}" title="${esc(dica)}">${tagImg(it?.imagem, 128, 'loading="lazy"')}<small>${esc(nome)}</small>${extra}</div>`;
}
const diaCurto = d => d.slice(8, 10) + "/" + d.slice(5, 7); // playedOn é só a data, em UTC
const taxa = x => x == null ? "–" : Math.round(x * 100) + "%";

// Junta as builds com o mesmo starter e os mesmos itens principais, em qualquer ordem. Relíquia e curio não contam.
// O starter evoluído (ex.: Bluestone Brooch) conta como o mesmo do básico (Bluestone Pendant): "basico" liga um ao outro.
// Builds sem starter ou com menos de 5 itens principais ficaram pela metade e não entram.
function maisUsadas(builds, basico = {}) {
  const grupos = new Map();
  for (const b of builds) {
    const starter = b.equipment.find(e => e.item && e.slot === "starter")?.item;
    const itens = [...new Set(b.equipment.filter(e => e.item && e.slot === "core").map(e => e.item))];
    if (!starter || itens.length < 5) continue;
    const k = (basico[starter] || starter) + "|" + [...itens].sort().join();
    const g = grupos.get(k) || { starter, itens, vezes: 0, vitorias: 0 }; // a API manda da mais nova para a mais antiga: fica a da mais nova
    g.vezes++; if (b.result === "win") g.vitorias++;
    grupos.set(k, g);
  }
  return [...grupos.values()].filter(g => g.vezes > 1).sort((a, b) => b.vezes - a.vezes).slice(0, 3); // empate: a mais recente primeiro
}
function htmlMaisUsadas(builds, nomes, mostrarVitorias, basico) {
  const top = maisUsadas(builds, basico);
  if (!top.length) return `<div class="vazio">${builds.length ? (builds.length === 1 ? "Só tem 1 build com esses filtros, então nada se repetiu." : `Nenhuma build se repetiu nas últimas ${builds.length} com esses filtros.`) : "Nenhuma build com esses filtros."}</div>`;
  const inventario = g => `<div class="inventario">${htmlItem(nomeNaWiki(nomes[g.starter] || g.starter), "", "starter")}${g.itens.map(n => htmlItem(nomeNaWiki(nomes[n] || n))).join("")}</div>`;
  return `<div class="top-builds">${top.map((g, i) => `<article class="top ${i ? "" : "primeira"}"><header><span class="pos">${i + 1}º</span>
      <span class="vezes">usada <b>${g.vezes} vezes</b>${mostrarVitorias ? `, ${g.vitorias} vitória${g.vitorias === 1 ? "" : "s"}` : ""}</span></header>${inventario(g)}</article>`).join("")}</div>
    <p class="dica">Entre as últimas ${builds.length} builds com esses filtros. Conta como a mesma build quando o starter e os itens são iguais, em qualquer ordem. Starter evoluído conta como o básico; relíquia e curio ficam de fora.</p>`;
}

// A API guarda só as 50 builds mais novas por rank. Para Master+, junta as 50 de Master com as 50 de Demigod
// (todas são Master ou acima), tira as que aparecem nas duas listas e ordena da mais nova para a mais antiga.
async function buildsRecentes(nomeUrl, f) {
  const ranks = f.rank === "master" ? ["master", "demigod"] : [f.rank];
  const respostas = await Promise.all(ranks.map(rank => apiSB(`recent-builds/${nomeUrl}`, { rank, role: f.rota, result: f.resultado, limit: 50 })));
  const vistas = new Set(), builds = [];
  for (const r of respostas) for (const b of r.data.builds) {
    const k = JSON.stringify([b.playedOn, b.role, b.result, b.aspect, b.equipment, b.opponents]);
    if (!vistas.has(k)) { vistas.add(k); builds.push(b); }
  }
  builds.sort((a, b) => b.playedOn.localeCompare(a.playedOn)); // sort estável: no mesmo dia, mantém a ordem da API
  return { data: { builds }, meta: { names: Object.assign({}, ...respostas.map(r => r.meta.names || {})) } };
}

async function painelRecentes(d) {
  const pedido = ++pedidoSB;
  const f = est.filtrosSB;
  const alvo = $("#recentes");
  const chips = (grupo, ops) => `<div class="seg">${Object.entries(ops).map(([v, r]) => `<button class="chip ${f[grupo] === v ? "ativo" : ""}" data-sb="${grupo}" data-valor="${v}" aria-pressed="${f[grupo] === v}">${r}</button>`).join("")}</div>`;
  alvo.innerHTML = `<div class="filtros"><div class="grupo"><span>Rota</span>${chips("rota", ROTAS)}</div><div class="grupo"><span>Rank</span>${chips("rank", RANKS)}</div><div class="grupo"><span>Resultado</span>${chips("resultado", RESULTADOS)}</div>
      <button class="chave" id="sb-aspecto" role="switch" aria-checked="${!!f.aspecto}"><i></i><span>Aspect</span></button></div>
    <section class="bloco" id="sb-top"><h2>Builds mais usadas</h2><div id="sb-top-corpo"><div class="vazio">Buscando builds…</div></div></section>
    <section class="bloco"><h2>Builds recentes</h2>
    <div id="sb-corpo" aria-live="polite"><div class="vazio">Buscando builds…</div></div>
    <p class="dica fonte">Partidas ranqueadas de Conquest. Os itens aparecem como estavam no fim da partida, não na ordem de compra. Statistics by <a href="https://smitebrain.com" target="_blank" rel="noopener">smitebrain</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).</p></section>`;
  alvo.querySelectorAll("[data-sb]").forEach(b => b.onclick = () => { f[b.dataset.sb] = b.dataset.valor; guardar("filtrosSB", f); painelRecentes(d); });
  $("#sb-aspecto").onclick = () => { f.aspecto = !f.aspecto; guardar("filtrosSB", f); painelRecentes(d); };

  const nomeUrl = encodeURIComponent(d.nome);
  const [rb, rs, rd] = await Promise.allSettled([
    buildsRecentes(nomeUrl, f),
    apiSB(`stats/gods/${nomeUrl}`, { rank: f.rank, role: f.rota, limit: 8 }),
    apiSB(`gods/${nomeUrl}`, {}),
  ]);
  const corpo = $("#sb-corpo");
  if (pedido !== pedidoSB || !corpo || !alvo.isConnected) return; // já trocou de deus ou de filtro
  // Cada deus tem no máximo um aspecto. Se não tiver, o botão fica desativado e as builds aparecem normalmente.
  const aspecto = rd.status === "fulfilled" ? rd.value.data.aspects?.[0] : null;
  const semAspecto = rd.status === "fulfilled" && !aspecto;
  const soAspecto = f.aspecto && !semAspecto;
  const botao = $("#sb-aspecto");
  botao.disabled = semAspecto;
  botao.setAttribute("aria-checked", soAspecto);
  if (aspecto) botao.title = aspecto.name + "\n" + (aspecto.description || "");
  $("span", botao).textContent = semAspecto ? "Sem aspect" : aspecto ? aspecto.name : "Aspect";
  if (rb.status === "rejected") {
    $("#sb-top").hidden = true;
    corpo.innerHTML = `<div class="vazio">Não consegui buscar as builds (${esc(rb.reason.message)}). <button id="sb-denovo">Tentar de novo</button></div>`;
    $("#sb-denovo").onclick = () => painelRecentes(d);
    return;
  }
  let html = "";
  const avisoPoucas = n => n < 50 ? `<span class="aviso">Poucas partidas, leia com cuidado</span>` : "";
  if (soAspecto) {
    const linhas = rs.status === "fulfilled" ? rs.value.data.aspects || [] : [];
    const com = linhas.find(a => a.aspect), sem = linhas.find(a => !a.aspect);
    if (com?.games) html += `<div class="resumo-sb"><b>${taxa(com.winRate)}</b><span>de vitória com o aspect em ${com.games} partidas no patch atual${sem?.games ? `; sem ele, ${taxa(sem.winRate)} em ${sem.games}` : ""}</span>${avisoPoucas(com.games)}</div>`;
  } else if (rs.status === "fulfilled" && rs.value.data.games) {
    const s = rs.value.data, n = rs.value.meta.names, esc2 = rs.value.meta.scope;
    html += `<div class="resumo-sb"><b>${taxa(s.winRate)}</b><span>de vitória em ${s.games} partidas de ${esc(ROTAS[esc2.role] || "")} no patch ${esc((esc2.window.patch || "").toUpperCase())}</span>${avisoPoucas(s.games)}</div>
      <details class="mais-usados"><summary>Itens mais usados nesse patch</summary><div class="inventario">${s.core.map(i => htmlItem(nomeNaWiki(n[i.item] || i.item), `<small class="uso" title="${i.games} partidas">${taxa(i.useRate)} usam<br>${taxa(i.winRate)} vencem</small>`)).join("")}</div></details>`;
  }
  const nomes = rb.value.meta.names || {};
  const todas = rb.value.data.builds;
  const escolhidas = soAspecto ? todas.filter(b => b.aspect) : todas;
  if (soAspecto && escolhidas.length) html += `<p class="dica" style="margin:0 0 12px">${escolhidas.length} das últimas ${todas.length} builds usaram o aspect${escolhidas.length > 10 ? "; mostrando as 10 mais recentes" : ""}.</p>`;
  const basico = {}; // starter evoluído -> básico, segundo as estatísticas do deus
  if (rs.status === "fulfilled") for (const x of rs.value.data.starters || []) if (x.upgradesTo) basico[x.upgradesTo] = x.item;
  $("#sb-top-corpo").innerHTML = htmlMaisUsadas(escolhidas, nomes, !f.resultado, basico);
  const lista = escolhidas.slice(0, 10).map(b => ({ ...b, itens: b.equipment.filter(e => e.item && e.slot !== "aspect").map(e => ({ nome: nomeNaWiki(nomes[e.item] || e.item), slot: e.slot })) }));
  const ORDEM = { starter: 0, core: 1, relic: 2, curio: 3 }; // inventário: starter, itens, depois relíquia e curio
  const inventario = itens => {
    const lista = [...itens].sort((a, b) => (ORDEM[a.slot] ?? 4) - (ORDEM[b.slot] ?? 4));
    let html = "", separou = false;
    for (const it of lista) {
      const extra = it.slot === "relic" || it.slot === "curio";
      if (extra && !separou) { html += '<span class="sep" aria-hidden="true"></span>'; separou = true; }
      html += htmlItem(it.nome, "", it.slot === "starter" ? "starter" : extra ? "extra" : "");
    }
    return `<div class="inventario">${html}</div>`;
  };
  html += lista.length ? `<div class="partidas">${lista.map(b => {
    const ganhou = b.result === "win";
    return `<article class="partida ${ganhou ? "ganhou" : ""}">
      <div class="info"><b class="${ganhou ? "V" : "D"}">${ganhou ? "Vitória" : "Derrota"}</b><span>${diaCurto(b.playedOn)}, ${esc(ROTAS[b.role] || b.role)}</span><span>Patch ${esc(b.patch.toUpperCase())}</span>${b.aspect ? `<span class="asp">${esc(nomes[b.aspect] || "Com aspect")}</span>` : ""}</div>
      ${inventario(b.itens)}
      <div class="contra">Contra ${esc(b.opponents.map(o => nomes[o] || o).join(", "))}</div></article>`;
  }).join("")}</div>` : `<div class="vazio">${soAspecto && todas.length ? `Nenhuma das últimas ${todas.length} builds usou o aspect. Tente outra rota ou outro rank, ou desligue o Aspect.` : "Nenhuma build recente com esses filtros. Tente outra rota ou um rank mais baixo."}</div>`;
  corpo.innerHTML = html;
}

// ---------- jogadores (SmiteSource) ----------
// Os dados ficam em jogadores/dados.js, buscados no SmiteSource por jogadores/atualizar.py quando o Arteiro pede "atualiza os jogadores".
// Tudo aqui é calculado a partir das partidas ranqueadas de Conquest do período buscado.
let carregandoJogadores = null;
function carregarJogadores() {
  if (window.JOGADORES) return Promise.resolve(window.JOGADORES);
  return carregandoJogadores ||= new Promise((ok, falhou) => {
    const sc = document.createElement("script");
    sc.src = "jogadores/dados.js";
    sc.onload = () => window.JOGADORES ? ok(window.JOGADORES) : falhou(new Error("arquivo sem dados"));
    sc.onerror = () => { carregandoJogadores = null; falhou(new Error("não achei jogadores/dados.js")); };
    document.head.append(sc);
  });
}
const kda = (k, d, a) => ((k + a) / Math.max(1, d)).toFixed(2);
const pctTxt = (v, n) => n ? Math.round(100 * v / n) + "%" : "–";
const dataCurta = iso => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const media = (lista, f) => { const v = lista.map(f).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

function resumoJogador(j, todos) {
  const nossos = new Map(todos.map(x => [x.id, x.nome]));
  const ps = j.partidas.map(p => ({ p, eu: p.jogadores.find(x => x.id === j.id) })).filter(x => x.eu)
    .map(x => ({ ...x, ganhou: x.eu.time === x.p.vencedor })).sort((a, b) => b.p.quando.localeCompare(a.p.quando));
  const soma = lista => {
    const n = lista.length, v = lista.filter(x => x.ganhou).length;
    const k = lista.reduce((t, x) => t + (x.eu.k || 0), 0), d = lista.reduce((t, x) => t + (x.eu.d || 0), 0), a = lista.reduce((t, x) => t + (x.eu.a || 0), 0);
    return { n, v, kda: kda(k, d, a), k: n ? k / n : 0, d: n ? d / n : 0, a: n ? a / n : 0 };
  };
  const agrupar = chave => {
    const g = new Map();
    for (const x of ps) { const c = chave(x); if (!c) continue; if (!g.has(c)) g.set(c, []); g.get(c).push(x); }
    return [...g].map(([nome, l]) => ({ nome, ...soma(l) })).sort((a, b) => b.n - a.n);
  };
  const comSr = ps.filter(x => x.eu.sr != null);
  const atual = comSr[0]?.eu, antigo = comSr.at(-1)?.eu;
  const juntos = new Map();
  for (const x of ps) for (const o of x.p.jogadores) if (o.id !== j.id && nossos.has(o.id) && o.time === x.eu.time) {
    const t = juntos.get(o.id) || { nome: nossos.get(o.id), n: 0, v: 0 }; t.n++; if (x.ganhou) t.v++; juntos.set(o.id, t);
  }
  return {
    ps, geral: soma(ps), rotas: agrupar(x => x.eu.funcao), deuses: agrupar(x => x.eu.deus),
    rank: atual?.rank || null, sr: atual?.sr ?? null, srInicio: antigo?.srAntes ?? antigo?.sr ?? null,
    danoMin: media(ps, x => x.eu.danoMin), ouroMin: media(ps, x => x.eu.ouroMin),
    juntos: [...juntos.values()].sort((a, b) => b.n - a.n), juntosIds: new Set(nossos.keys()),
    ultima: ps[0]?.p.quando || null,
  };
}

async function telaJogadores() {
  document.title = "Jogadores · Builds SMITE 2";
  $("#app").innerHTML = `<div class="carregando">Abrindo os jogadores…</div>`;
  let dados;
  try { dados = await carregarJogadores(); } catch (e) { $("#app").innerHTML = `<div class="vazio">Ainda não tem jogadores salvos (${esc(e.message)}).</div>`; return; }
  if (!/^#\/jogadores/.test(location.hash)) return;
  const cards = dados.jogadores.map(j => ({ j, r: resumoJogador(j, dados.jogadores) })).sort((a, b) => (b.r.sr ?? -1) - (a.r.sr ?? -1));
  $("#app").innerHTML = `<h2 class="secao">Jogadores <small>Ranked Conquest desde ${dataCurta(dados.desde + "T12:00:00")}, buscado em ${new Date(dados.buscadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></h2>
    <div class="jogadores">${cards.map(({ j, r }) => `<a class="jogador-card" href="#/jogador/${encodeURIComponent(j.id)}">
      <div class="jc-nome">${esc(j.nome)}</div>
      <div class="jc-rank">${r.rank ? `${esc(r.rank)} <b>${r.sr}</b> SR` : "Sem rank registrado"}</div>
      <dl><div><dt>Partidas</dt><dd>${r.geral.n}</dd></div><div><dt>Vitórias</dt><dd>${pctTxt(r.geral.v, r.geral.n)}</dd></div><div><dt>KDA</dt><dd>${r.geral.kda}</dd></div></dl>
      ${j.smitesource?.geral ? `<div class="jc-rota">Nota SmiteSource ${conceito(j.smitesource.geral.conceito)} ${j.smitesource.geral.nota}, ${topoTxt(j.smitesource.geral.topo)}</div>` : ""}
      <div class="jc-rota">Mais joga de ${esc(r.rotas[0]?.nome || "–")}${r.deuses[0] ? `, com ${esc(r.deuses[0].nome)}` : ""}</div>
      <div class="jc-ultima">Última partida em ${r.ultima ? dataCurta(r.ultima) : "–"}</div></a>`).join("")}</div>
    <p class="dica">Dados do <a href="https://smitesource.com" target="_blank" rel="noopener">SmiteSource</a>. Não atualizam sozinhos: peça "atualiza os jogadores".</p>`;
}

// Análise: o que separa vitória de derrota para o jogador. Tudo vem das partidas do período buscado.
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const sinal = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v);
function analiseJogador(r) {
  const ps = r.ps, POUCAS = 10;
  const grupo = (nome, lista) => ({ nome, n: lista.length, v: lista.filter(x => x.ganhou).length, sr: lista.reduce((t, x) => t + (x.eu.srMudou || 0), 0) });
  const pc = g => g.n ? Math.round(100 * g.v / g.n) : null;
  const celV = g => `<td class="${g.n && g.v / g.n >= .5 ? "V" : "D"}">${pctTxt(g.v, g.n)}</td>`;
  const celSR = g => `<td class="${g.sr >= 0 ? "V" : "D"}">${sinal(g.sr)}</td>`;
  const nota = g => g.n < POUCAS ? ' <span class="suave">(poucas)</span>' : "";
  const tabela = (cab, linhas) => `<table class="tabela"><tr>${cab.map(c => `<th>${c}</th>`).join("")}</tr>${linhas.join("")}</table>`;

  // mortes
  const faixas = [[0, 4, "0 a 4"], [5, 7, "5 a 7"], [8, 10, "8 a 10"], [11, 99, "11 ou mais"]]
    .map(([a, b, nome]) => grupo(nome, ps.filter(x => x.eu.d >= a && x.eu.d <= b)));
  const mortesV = media(ps.filter(x => x.ganhou), x => x.eu.d), mortesD = media(ps.filter(x => !x.ganhou), x => x.eu.d);

  // mês (do mais antigo ao mais novo)
  const porMes = new Map();
  for (const x of [...ps].reverse()) { const d = new Date(x.p.quando), k = d.getFullYear() * 12 + d.getMonth(); if (!porMes.has(k)) porMes.set(k, []); porMes.get(k).push(x); }
  const meses = [...porMes].map(([k, l]) => grupo(MESES[k % 12], l));

  // deuses com pelo menos 5 partidas, por SR
  const deuses = new Map();
  for (const x of ps) { if (!deuses.has(x.eu.deus)) deuses.set(x.eu.deus, []); deuses.get(x.eu.deus).push(x); }
  const dg = [...deuses].filter(([, l]) => l.length >= 5).map(([nome, l]) => ({ ...grupo(nome, l), rota: l[0].eu.funcao })).sort((a, b) => b.sr - a.sr);
  const sobem = dg.filter(g => g.sr > 0).slice(0, 5), caem = dg.filter(g => g.sr < 0).reverse().slice(0, 5);

  // contexto
  const comAmigo = ps.filter(x => r.juntosIds && x.p.jogadores.some(o => o.id !== x.eu.id && o.time === x.eu.time && r.juntosIds.has(o.id)));
  const semAmigo = ps.filter(x => !comAmigo.includes(x));
  const hora = x => new Date(x.p.quando).getHours();
  const turnos = [[0, 6, "Madrugada (0h às 6h)"], [6, 12, "Manhã (6h às 12h)"], [12, 18, "Tarde (12h às 18h)"], [18, 24, "Noite (18h às 24h)"]]
    .map(([a, b, nome]) => grupo(nome, ps.filter(x => hora(x) >= a && hora(x) < b))).filter(g => g.n);
  const cronol = [...ps].reverse(), aposDuas = [];
  for (let i = 2; i < cronol.length; i++)
    if (!cronol[i - 1].ganhou && !cronol[i - 2].ganhou && new Date(cronol[i].p.quando) - new Date(cronol[i - 1].p.quando) < 36e5) aposDuas.push(cronol[i]);
  const foraDaRota = ps.filter(x => x.eu.funcaoSorteada && x.eu.funcao !== x.eu.funcaoSorteada);
  const contexto = [
    grupo("Sozinho (ninguém da lista no time)", semAmigo), grupo("Com alguém da lista", comAmigo),
    ...turnos,
    grupo("Logo depois de 2 derrotas seguidas", aposDuas),
    grupo("Na rota que o jogo deu", ps.filter(x => !foraDaRota.includes(x))), grupo("Trocou de rota", foraDaRota),
  ].filter(g => g.n);

  // pontos principais, só com o que os números sustentam
  const pontos = [];
  const pouco = faixas[0], muito = grupo("", ps.filter(x => x.eu.d >= 8));
  if (pouco.n && muito.n) pontos.push(`Vence <b>${pc(pouco)}%</b> quando morre até 4 vezes e <b>${pc(muito)}%</b> quando morre 8 ou mais, o que aconteceu em ${muito.n} de ${ps.length} partidas.`);
  const rotas = r.rotas.filter(g => g.n >= POUCAS).map(g => ({ ...g, p: g.v / g.n })).sort((a, b) => b.p - a.p);
  if (rotas.length >= 2) pontos.push(`Melhor rota: <b>${esc(rotas[0].nome)}</b> (${pctTxt(rotas[0].v, rotas[0].n)} em ${rotas[0].n}). Pior: <b>${esc(rotas.at(-1).nome)}</b> (${pctTxt(rotas.at(-1).v, rotas.at(-1).n)} em ${rotas.at(-1).n}).`);
  if (sobem[0] || caem[0]) pontos.push([sobem[0] && `Deus que mais deu SR: <b>${esc(sobem[0].nome)}</b> (${sinal(sobem[0].sr)} em ${sobem[0].n})`, caem[0] && `o que mais tirou: <b>${esc(caem[0].nome)}</b> (${sinal(caem[0].sr)} em ${caem[0].n})`].filter(Boolean).join("; ") + ".");
  const piorMes = [...meses].sort((a, b) => a.sr - b.sr)[0];
  if (piorMes && piorMes.sr < 0) pontos.push(`Mês que mais tirou SR: <b>${piorMes.nome}</b> (${sinal(piorMes.sr)} em ${piorMes.n} partidas, ${pctTxt(piorMes.v, piorMes.n)} de vitórias).`);
  if (comAmigo.length >= 5) pontos.push(`Com alguém da lista no time vence ${pctTxt(comAmigo.filter(x => x.ganhou).length, comAmigo.length)} (${comAmigo.length} partidas); sozinho, ${pctTxt(semAmigo.filter(x => x.ganhou).length, semAmigo.length)}.`);

  return `<section class="bloco analise"><h2>Análise</h2>
    ${pontos.length ? `<ul class="pontos">${pontos.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}
    <div class="duas">
      <section><h3>Vitórias por número de mortes</h3>
        ${tabela(["Mortes", "Partidas", "Vitórias"], faixas.filter(g => g.n).map(g => `<tr><td>${g.nome}${nota(g)}</td><td>${g.n}</td>${celV(g)}</tr>`))}
        ${mortesV != null && mortesD != null ? `<p class="dica">Média de ${mortesV.toFixed(1)} mortes nas vitórias e ${mortesD.toFixed(1)} nas derrotas.</p>` : ""}</section>
      <section><h3>SR por mês</h3>
        ${tabela(["Mês", "Partidas", "Vitórias", "SR"], meses.map(g => `<tr><td>${g.nome}${nota(g)}</td><td>${g.n}</td>${celV(g)}${celSR(g)}</tr>`))}</section>
      <section><h3>Deuses que deram SR</h3>
        ${sobem.length ? tabela(["Deus", "Partidas", "Vitórias", "SR"], sobem.map(g => `<tr><td>${esc(g.nome)}${nota(g)}</td><td>${g.n}</td>${celV(g)}${celSR(g)}</tr>`)) : `<div class="vazio">Nenhum deus com 5 partidas ou mais terminou no positivo.</div>`}</section>
      <section><h3>Deuses que tiraram SR</h3>
        ${caem.length ? tabela(["Deus", "Partidas", "Vitórias", "SR"], caem.map(g => `<tr><td>${esc(g.nome)}${nota(g)}</td><td>${g.n}</td>${celV(g)}${celSR(g)}</tr>`)) : `<div class="vazio">Nenhum deus com 5 partidas ou mais terminou no negativo.</div>`}</section>
    </div>
    <section><h3>Quando e com quem</h3>
      ${tabela(["Situação", "Partidas", "Vitórias", "SR"], contexto.map(g => `<tr><td>${g.nome}${nota(g)}</td><td>${g.n}</td>${celV(g)}${celSR(g)}</tr>`))}</section>
    <p class="dica">Deuses entram a partir de 5 partidas. "(poucas)" marca grupos com menos de ${POUCAS} partidas: leia como indício, não como certeza. Horários no fuso deste computador.</p>
  </section>`;
}

// Nota do SmiteSource: vem pronta do site (jogadores/dados.js, campo smitesource). Notas de 0 a 1000 e conceitos de S a D.
// "topo" é a fração de jogadores à frente (0,12 = top 12%). A base é a do SmiteSource, não o período desta página.
const AREAS = { impact: "Impacto", combat: "Combate", economy: "Economia", objectives: "Objetivos", utility: "Utilidade" };
const METRICAS = { kda: ["KDA", 2], winRate: ["Vitórias (%)", 1], kills: ["Abates por partida", 1], deaths: ["Mortes por partida", 1], assists: ["Assistências por partida", 1],
  damage: ["Dano por partida", 0], gold: ["Ouro por partida", 0], xp: ["XP por partida", 0], mitigated: ["Dano mitigado por partida", 0], taken: ["Dano recebido por partida", 0],
  healing: ["Cura em aliados por partida", 0], structures: ["Dano em estruturas por partida", 0], wards: ["Wards por partida", 1], games: ["Partidas", 0], wins: ["Vitórias", 0], totalKills: ["Abates no split", 0], totalAssists: ["Assistências no split", 0] };
const conceito = c => c ? `<span class="conceito ${/^[SA]/.test(c) ? "bom" : /^[CD]/.test(c) ? "ruim" : ""}">${esc(c)}</span>` : "–";
const topoTxt = t => t == null ? "–" : `top ${Math.max(1, Math.round(100 * t))}%`;
const milhar = n => n == null ? "–" : Number(n).toLocaleString("pt-BR");
function notaSmiteSource(j) {
  const ss = j.smitesource;
  if (!ss) return "";
  const g = ss.geral, l = ss.lobby, rk = ss.ranking;
  const ordemAreas = Object.keys(AREAS);
  const celAreas = areas => ordemAreas.map(k => `<td>${conceito(areas?.find(a => a.chave === k)?.conceito)}</td>`).join("");
  const rotas = [...(ss.rotas || [])].sort((a, b) => b.partidas - a.partidas);
  const deuses = [...(ss.deuses || [])].sort((a, b) => b.partidas - a.partidas || b.nota - a.nota).slice(0, 12);
  const pos = (n, total) => n == null ? "–" : `#${milhar(n)} <span class="suave">${topoTxt(n / total)}</span>`;
  const classePos = (n, total) => n / total <= .25 ? "V" : n / total >= .75 ? "D" : "";
  const fortes = rk ? [...rk.stats].filter(x => METRICAS[x.metrica] && !["games", "wins", "totalKills", "totalAssists"].includes(x.metrica)).sort((a, b) => a.geral - b.geral) : [];
  const pontos = [];
  if (rotas.length >= 2) {
    const boas = [...rotas].filter(r => r.partidas >= 10).sort((a, b) => b.nota - a.nota);
    if (boas.length >= 2) pontos.push(`Melhor nota por rota: <b>${esc(boas[0].rota)}</b> (${boas[0].conceito}, ${boas[0].nota}). Pior: <b>${esc(boas.at(-1).rota)}</b> (${boas.at(-1).conceito}, ${boas.at(-1).nota}).`);
  }
  if (g?.areas?.length) {
    const ar = [...g.areas].sort((a, b) => b.pct - a.pct);
    pontos.push(`Ponto mais forte: <b>${AREAS[ar[0].chave] || ar[0].chave}</b> (${ar[0].conceito}). Mais fraco: <b>${AREAS[ar.at(-1).chave] || ar.at(-1).chave}</b> (${ar.at(-1).conceito}).`);
  }
  if (fortes.length >= 2) pontos.push(`No ranking do split, a melhor posição é em <b>${METRICAS[fortes[0].metrica][0]}</b> (${topoTxt(fortes[0].geral / rk.jogadores)}) e a pior em <b>${METRICAS[fortes.at(-1).metrica][0]}</b> (${topoTxt(fortes.at(-1).geral / rk.jogadores)}).`);
  return `<section class="bloco analise smitesource"><h2>Nota do SmiteSource</h2>
    <div class="numeros">
      ${g ? `<div><b>${conceito(g.conceito)} ${g.nota}</b><span>nota geral, ${topoTxt(g.topo)} dos jogadores</span></div>` : ""}
      ${l ? `<div><b>${conceito(l.conceito)} ${l.nota}</b><span>nota no lobby, ${topoTxt(l.topo)}<br>contra quem jogou nas mesmas partidas</span></div>` : ""}
      ${l?.srMedio ? `<div><b>${milhar(l.srMedio)}</b><span>SR médio das partidas</span></div>` : ""}
      ${ss.partidas ? `<div><b>${ss.partidas}</b><span>partidas na nota (${pctTxt(Math.round(ss.vitorias * ss.partidas), ss.partidas)} de vitórias)</span></div>` : ""}
    </div>
    ${pontos.length ? `<ul class="pontos">${pontos.map(t => `<li>${t}</li>`).join("")}</ul>` : ""}
    ${g?.areas?.length ? `<div class="areas">${ordemAreas.map(k => { const a = g.areas.find(x => x.chave === k); return a ? `<div><span>${AREAS[k]}</span>${conceito(a.conceito)}</div>` : ""; }).join("")}</div>` : ""}
    ${rotas.length ? `<h3>Por rota</h3><div class="rolar"><table class="tabela notas">
      <tr><th>Rota</th><th>Partidas</th><th>Vitórias</th><th>Nota</th><th>Posição</th>${ordemAreas.map(k => `<th>${AREAS[k]}</th>`).join("")}<th>No lobby</th></tr>
      ${rotas.map(r => `<tr><td>${esc(r.rota)}${r.partidas < 10 ? ' <span class="suave">(poucas)</span>' : ""}</td><td>${r.partidas}</td><td class="${r.vitorias >= .5 ? "V" : "D"}">${Math.round(100 * r.vitorias)}%</td>
        <td>${conceito(r.conceito)} ${r.nota}</td><td class="suave">${topoTxt(r.topo)}</td>${celAreas(r.areas)}<td>${r.lobby ? `${conceito(r.lobby.conceito)} <span class="suave">${r.lobby.nota}</span>` : "–"}</td></tr>`).join("")}
    </table></div>` : ""}
    <div class="duas">
      ${deuses.length ? `<section><h3>Nota por deus</h3><table class="tabela">
        <tr><th>Deus</th><th>Partidas</th><th>Vitórias</th><th>Nota</th><th>Posição</th></tr>
        ${deuses.map(d => `<tr><td>${esc(d.deus)}${d.aspecto ? ` <span class="suave">(aspecto)</span>` : ""}</td><td>${d.partidas}</td><td class="${d.vitorias >= .5 ? "V" : "D"}">${Math.round(100 * d.vitorias)}%</td><td>${conceito(d.conceito)} ${d.nota}</td><td class="suave">${topoTxt(d.topo)}</td></tr>`).join("")}
      </table></section>` : ""}
      ${rk ? `<section><h3>Ranking das estatísticas</h3><table class="tabela">
        <tr><th>Estatística</th><th>Valor</th><th>Entre ${milhar(rk.jogadores)}</th><th>No ${esc(rk.tier || "tier")}</th></tr>
        ${rk.stats.filter(x => METRICAS[x.metrica]).map(x => { const [nome, casas] = METRICAS[x.metrica]; return `<tr><td>${nome}</td><td>${Number(x.valor).toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas })}</td>
          <td class="${classePos(x.geral, rk.jogadores)}">${pos(x.geral, rk.jogadores)}</td><td class="${classePos(x.noTier, rk.noTier)}">${pos(x.noTier, rk.noTier)}</td></tr>`; }).join("")}
      </table></section>` : ""}
    </div>
    <p class="dica">Calculado pelo <a href="${esc(j.link)}" target="_blank" rel="noopener">SmiteSource</a>, com a base deles: a nota usa as últimas ${ss.partidas || 100} partidas ranqueadas; o ranking usa o split inteiro${rk ? ` (${rk.partidas} partidas, até ${dataCurta(rk.ate + "T12:00:00")}), contra ${milhar(rk.jogadores)} jogadores ativos e ${milhar(rk.noTier)} do ${esc(rk.tier || "mesmo tier")}` : ""}. Por isso os números podem diferir dos de cima. A nota no lobby compara com os outros 9 jogadores de cada partida. O KDA do SmiteSource conta metade das assistências.</p>
  </section>`;
}

async function telaJogador(id) {
  $("#app").innerHTML = `<div class="carregando">Abrindo o jogador…</div>`;
  let dados;
  try { dados = await carregarJogadores(); } catch (e) { $("#app").innerHTML = `<div class="vazio">${esc(e.message)}</div>`; return; }
  const j = dados.jogadores.find(x => x.id === id);
  if (!j) { $("#app").innerHTML = `<div class="vazio">Jogador não encontrado. <a href="#/jogadores">Ver todos</a></div>`; return; }
  document.title = j.nome + " · Builds SMITE 2";
  const r = resumoJogador(j, dados.jogadores);
  const variacao = r.sr != null && r.srInicio != null ? r.sr - r.srInicio : null;
  const linhaTabela = x => `<tr><td>${esc(x.nome)}</td><td>${x.n}</td><td class="${x.v / x.n >= .5 ? "V" : "D"}">${pctTxt(x.v, x.n)}</td><td>${x.kda}</td><td class="suave">${x.k.toFixed(1)} / ${x.d.toFixed(1)} / ${x.a.toFixed(1)}</td></tr>`;
  const cabTabela = primeira => `<tr><th>${primeira}</th><th>Partidas</th><th>Vitórias</th><th>KDA</th><th>Média K / D / A</th></tr>`;
  const ehAspect = it => it.tipo === "talent" || /^Aspect of /.test(it.nome);
  const inventario = itens => {
    const ordem = { starter: 0, relic: 2, curio: 3 };
    const lista = itens.filter(it => !ehAspect(it)).sort((a, b) => (ordem[a.tipo] ?? 1) - (ordem[b.tipo] ?? 1) || a.pos - b.pos);
    let html = "", separou = false;
    for (const it of lista) {
      const extra = it.tipo === "relic" || it.tipo === "curio";
      if (extra && !separou) { html += '<span class="sep" aria-hidden="true"></span>'; separou = true; }
      html += htmlItem(nomeNaWiki(it.nome), "", it.tipo === "starter" ? "starter" : extra ? "extra" : "");
    }
    return `<div class="inventario">${html}</div>`;
  };
  const ultimas = r.ps.slice(0, 20);
  $("#app").innerHTML = `
    <div class="cabeca">
      ${j.avatar ? `<img class="retrato" src="${esc(j.avatar)}" alt="" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">` : "<div></div>"}
      <div><h1>${esc(j.nome)}</h1><div class="sub">${r.rank ? `${esc(r.rank)}, ${r.sr} SR` : "Sem rank registrado"}</div>
        <div class="etiquetas"><span>${variacao == null ? "" : `${variacao >= 0 ? "Subiu" : "Caiu"} ${Math.abs(variacao)} SR desde ${dataCurta(dados.desde + "T12:00:00")}`}</span>
          <a href="${esc(j.link)}" target="_blank" rel="noopener">Abrir no SmiteSource</a></div></div>
      <div class="acoes"><a class="botao" href="#/jogadores">Todos os jogadores</a></div>
    </div>
    <div class="numeros">
      <div><b>${r.geral.n}</b><span>partidas</span></div>
      <div><b class="${r.geral.v / r.geral.n >= .5 ? "V" : "D"}">${pctTxt(r.geral.v, r.geral.n)}</b><span>vitórias (${r.geral.v} de ${r.geral.n})</span></div>
      <div><b>${r.geral.kda}</b><span>KDA (${r.geral.k.toFixed(1)} / ${r.geral.d.toFixed(1)} / ${r.geral.a.toFixed(1)})</span></div>
      <div><b>${r.danoMin != null ? Math.round(r.danoMin) : "–"}</b><span>dano por minuto</span></div>
      <div><b>${r.ouroMin != null ? Math.round(r.ouroMin) : "–"}</b><span>ouro por minuto</span></div>
    </div>
    ${analiseJogador(r)}
    ${notaSmiteSource(j)}
    <div class="duas">
      <section class="bloco"><h2>Por rota</h2><table class="tabela">${cabTabela("Rota")}${r.rotas.map(linhaTabela).join("")}</table></section>
      <section class="bloco"><h2>Joga junto com</h2>${r.juntos.length ? `<table class="tabela"><tr><th>Jogador</th><th>Partidas</th><th>Vitórias</th></tr>${r.juntos.map(x => `<tr><td>${esc(x.nome)}</td><td>${x.n}</td><td class="${x.v / x.n >= .5 ? "V" : "D"}">${pctTxt(x.v, x.n)}</td></tr>`).join("")}</table>` : `<div class="vazio">Não jogou no mesmo time que ninguém da lista.</div>`}</section>
    </div>
    <section class="bloco"><h2>Deuses mais jogados</h2><table class="tabela">${cabTabela("Deus")}${r.deuses.slice(0, 12).map(linhaTabela).join("")}</table>
      ${r.deuses.length > 12 ? `<p class="dica">Mostrando 12 de ${r.deuses.length} deuses.</p>` : ""}</section>
    <section class="bloco"><h2>Últimas partidas</h2><div class="partidas">${ultimas.map(({ p, eu, ganhou }) => `<article class="partida ${ganhou ? "ganhou" : ""}">
      <div class="info"><b class="${ganhou ? "V" : "D"}">${ganhou ? "Vitória" : "Derrota"}</b><span>${dataCurta(p.quando)}, ${Math.round(p.duracao / 60)} min</span>
        <span>${esc(eu.deus)}, ${esc(eu.funcao || "–")}</span><span>${eu.k}/${eu.d}/${eu.a}</span>${(a => a ? `<span class="asp">${esc(a.nome)}</span>` : "")(eu.itens.find(ehAspect))}${eu.srMudou != null ? `<span class="${eu.srMudou >= 0 ? "V" : "D"}">${eu.srMudou >= 0 ? "+" : ""}${eu.srMudou} SR</span>` : ""}</div>
      ${inventario(eu.itens)}
      <div class="contra">Contra ${esc(p.jogadores.filter(o => o.time !== eu.time).map(o => o.deus).join(", "))}</div></article>`).join("")}</div>
      ${r.ps.length > 20 ? `<p class="dica">Mostrando as 20 mais recentes de ${r.ps.length}.</p>` : ""}</section>`;
}

// ---------- backup ----------
function exportar() {
  const blob = new Blob([JSON.stringify({ versao: 1, builds: est.builds, partidas: est.partidas, favs: est.favs }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `builds-smite2-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
async function importar(arquivo) {
  try {
    const j = JSON.parse(await arquivo.text());
    if (!Array.isArray(j.builds)) throw new Error("arquivo não é um backup deste programa");
    if (!confirm(`Restaurar ${j.builds.length} builds e ${(j.partidas || []).length} partidas? O que está salvo agora será substituído.`)) return;
    est.builds = j.builds; est.partidas = j.partidas || []; est.favs = j.favs || [];
    salvarTudo(); rotear();
  } catch (e) { alert("Não consegui restaurar: " + e.message); }
}

// ---------- início ----------
$("#btn-atualizar").onclick = () => atualizar(false);
$("#btn-exportar").onclick = exportar;
$("#inp-importar").onchange = e => { if (e.target.files[0]) importar(e.target.files[0]); e.target.value = ""; };
$("#busca").oninput = () => { if (location.hash && location.hash !== "#/") location.hash = "#/"; else telaInicio(); };
$("#busca").onkeydown = e => {
  if (e.key === "Enter") { const p = filtrarDeuses()[0]; if (p) { $("#busca").value = ""; location.hash = "#/deus/" + encodeURIComponent(p.nome); $("#busca").blur(); } }
  if (e.key === "Escape") { $("#busca").value = ""; $("#busca").blur(); telaInicio(); }
};
// digitar em qualquer lugar vai para a busca
document.addEventListener("keydown", e => {
  if (e.target.matches("input, textarea, select") || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key.length === 1 && /\S/.test(e.key)) { $("#busca").focus(); }
  if (e.key === "Escape" && location.hash.startsWith("#/deus/")) location.hash = "#/";
});
window.addEventListener("hashchange", () => { window.scrollTo(0, 0); rotear(); });

(async () => {
  if (!est.dados) { $("#app").innerHTML = `<div class="carregando">Primeira vez: baixando itens e deuses da wiki do SMITE 2…</div>`; await atualizar(false); return; }
  mostrarStatusDados(); rotear();
  if (Date.now() - new Date(est.dados.quando) > DIAS_PARA_ATUALIZAR * 864e5) atualizar(true);
})();
