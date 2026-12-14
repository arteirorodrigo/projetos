import { PROJETOS, PROJETO_CLIENTES, STATUS, PRIORIDADES, REPETIR, DIAS, parse, iso, fmt, esc, rotulo, doDia, atrasada, semana, mes, grupos, filtrar } from "./logic.js?v=20261214b";

// ?demo usa dados de exemplo em memória (para conferir telas sem login)
const db = await import(new URLSearchParams(location.search).has("demo") ? "./db-demo.js?v=20261214b" : "./db.js?v=20261214b");

// Tarefas da planilha original, para o botão "Importar"
const SEED = [
  { projeto: "MFL", tarefa: "REPORTAR - SisMental, OnlySounds, Brinquelandia", status: "A fazer", prazo: "2026-11-02", repetir: "Semanal", prioridade: "Média" },
  { projeto: "RioHosting", tarefa: "Reuniao PriceLabs - 15hrs", status: "Agendada", prazo: "2026-11-25", repetir: "Não", prioridade: "Alta" },
  { projeto: "MFL", tarefa: "Reuniao Suri - 13hrs", status: "Agendada", prazo: "2026-11-26", repetir: "Não", prioridade: "Alta", concluida_em: "2026-11-24" },
  { projeto: "MFL", tarefa: "Criar - Reuniao Suri", status: "Fazendo", prazo: "2026-11-25", repetir: "Não", prioridade: "Alta" },
];

const $ = (id) => document.getElementById(id);
const hoje = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const celular = () => matchMedia("(max-width: 760px)").matches;

const estado = {
  tarefas: [], anotacoes: [], notasOk: true, clientes: [], clientesOk: true,
  diaSel: null, refSemana: hoje(), refMes: new Date(hoje().getFullYear(), hoje().getMonth(), 1),
  filtroTarefas: { projeto: "", busca: "" }, filtroNotas: { projeto: "", busca: "" },
  projRapida: localStorage.getItem("agenda.ultimoProjeto") ?? "MFL", // "" = sem projeto
  projNota: null, projNovaNota: null, editando: null,
  projNovaTarefa: localStorage.getItem("agenda.ultimoProjeto") ?? "MFL",
  tipoRapido: "anotacao", // abre sempre em Anotação
  cliRapida: "", cliNovaTarefa: "", // cliente do MFL escolhido nos campos de nova tarefa ("" = sem cliente)
};
const ativas = () => estado.tarefas.filter((t) => !t.concluida_em);
const concluidas = () => estado.tarefas.filter((t) => t.concluida_em).sort((a, b) => b.concluida_em.localeCompare(a.concluida_em));
const repete = (t) => t.repetir === "Semanal" || t.repetir === "Mensal";
const REP_TITULO = { Semanal: "Repete toda semana", Mensal: "Repete todo mês" };
const achar = (id) => estado.tarefas.find((t) => t.id === id);
const tipoAtual = () => (estado.notasOk ? estado.tipoRapido : "tarefa");

/* clientes: ficam dentro do MFL (no calendário a tarefa aparece como MFL) */
const nomesClientes = () => estado.clientes.map((c) => c.nome);
const usaClientes = () => estado.clientesOk && estado.clientes.length > 0;
const normNome = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const existeCliente = (nome, menosId) => estado.clientes.some((c) => c.id !== menosId && normNome(c.nome) === normNome(nome));
const ordenarClientes = () => estado.clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
// Só manda o campo cliente quando a tabela de clientes existe (sem o passo do README, a coluna também não existe)
const comCliente = (projeto, cliente) => (estado.clientesOk ? { cliente: projeto === PROJETO_CLIENTES ? cliente || null : null } : {});
// Lista para escolher: os cadastrados e, se a tarefa tiver um cliente que não está mais na lista, ele também
const clientesPara = (t) => {
  const l = estado.clientesOk ? nomesClientes() : [];
  return t?.cliente && !l.includes(t.cliente) ? [...l, t.cliente] : l;
};

/* ---------------- dados ---------------- */

const setSync = (txt) => { $("sync").textContent = txt; };

async function salvar(promise) {
  setSync("Salvando…");
  try {
    const r = await promise;
    setSync("Salvo");
    return r;
  } catch (e) {
    setSync("");
    alert("Não consegui salvar: " + e.message);
    await carregar();
    throw e;
  }
}

async function carregar() {
  setSync("Carregando…");
  try {
    estado.tarefas = await db.listar("tarefas");
  } catch (e) {
    setSync("");
    alert("Erro ao carregar: " + e.message);
    return;
  }
  try {
    estado.clientes = await db.listar("clientes");
    estado.clientesOk = true;
    ordenarClientes();
  } catch (e) {
    estado.clientes = [];
    estado.clientesOk = false;
    if (!["PGRST205", "42P01"].includes(e.code)) console.warn("Clientes:", e.message);
  }
  try {
    estado.anotacoes = await db.listar("anotacoes");
    estado.notasOk = true;
  } catch (e) {
    estado.anotacoes = [];
    estado.notasOk = false;
    if (!["PGRST205", "42P01"].includes(e.code)) console.warn("Anotações:", e.message);
  }
  setSync("");
  renderTudo({ preservarFoco: true });
}

async function mudarTarefa(id, mudancas) {
  Object.assign(achar(id), mudancas);
  renderTudo();
  await salvar(db.atualizar("tarefas", id, mudancas));
}

async function criarTarefa(obj) {
  const nova = await salvar(db.inserir("tarefas", obj));
  estado.tarefas.push(nova);
  renderTudo();
  return nova;
}

/* ---------------- peças ---------------- */

const cor = (p) => PROJETOS[p] || "#555";
const pj = (p, cliente) => (p ? `<span class="pj" style="--pc:${cor(p)}">${esc(rotulo(p, cliente))}</span>` : "");

// Seletor de cliente ao lado das bolinhas: só aparece com a bolinha MFL escolhida
function renderCliSel(id, projeto, atual) {
  const el = $(id);
  el.hidden = !(usaClientes() && projeto === PROJETO_CLIENTES);
  const html = '<option value="">Sem cliente</option>' + nomesClientes().map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("");
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } // não fecha a lista aberta à toa
  el.value = nomesClientes().includes(atual) ? atual : "";
}

function pontos(atual, attr, comNenhum = false) {
  const nenhum = comNenhum ? `<button type="button" class="nenhum${!atual ? " on" : ""}" ${attr}="" title="Sem projeto" style="--pc:#555"></button>` : "";
  return nenhum + Object.keys(PROJETOS).map((p) =>
    `<button type="button" class="${p === atual ? "on" : ""}" ${attr}="${p}" title="${p}" style="--pc:${cor(p)}"></button>`).join("");
}

function item(t, extra = "") {
  const alta = t.prioridade === "Alta";
  return `<div class="item${alta ? " alta" : ""}" data-editar="${t.id}">
    <button class="chk" data-concluir="${t.id}" title="Concluir" aria-label="Concluir"></button>
    <span class="t"><div>${esc(t.tarefa)}</div><small>${pj(t.projeto, t.cliente)}${t.status && t.status !== "A fazer" ? `<span class="pill">${esc(t.status)}</span>` : ""}${repete(t) ? `<span class="rep">↻ ${t.repetir.toLowerCase()}</span>` : ""}</small></span>
    ${extra}${alta ? '<span class="flag">Alta</span>' : ""}
  </div>`;
}

/* ---------------- início ---------------- */

function renderInicio() {
  const h = hoje(), hIso = iso(h);
  const dias = semana(estado.refSemana);
  const selIso = estado.diaSel ? iso(estado.diaSel) : null;
  const nesta = dias.some((d) => iso(d) === hIso);
  const nAtras = ativas().filter((t) => atrasada(t, h)).length;

  $("semanaTitulo").innerHTML = nesta ? "Esta semana<span>.</span>" : `Semana de ${fmt(iso(dias[0]))}<span>.</span>`;
  $("semanaSub").textContent = `${fmt(iso(dias[0]))} – ${fmt(iso(dias[6]))}` + (nAtras ? ` · ${nAtras} atrasada${nAtras > 1 ? "s" : ""}` : "");
  $("abrirMes").textContent = estado.refMes.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") + " ▾";

  $("faixa").innerHTML = dias.map((d, k) => {
    const ts = doDia(estado.tarefas, d), di = iso(d);
    const cls = ["dia", di === hIso && "hoje", di === selIso && "sel", di < hIso && "passado"].filter(Boolean).join(" ");
    const evs = ts.slice(0, 3).map((t) => `<div class="ev" style="--pc:${cor(t.projeto)}"${t.projeto ? ` title="${esc(rotulo(t.projeto, t.cliente))}"` : ""}>${esc(t.tarefa)}</div>`).join("");
    return `<button class="${cls}" data-dia="${di}"><h5>${DIAS[k]}<b>${d.getDate()}</b></h5>${evs}${ts.length > 3 ? `<div class="ev mais-ev">+${ts.length - 3}</div>` : ""}${ts.length ? '<i class="cont so-cel"></i>' : ""}</button>`;
  }).join("");

  // mês pequeno
  const ref = estado.refMes, semanaIsos = new Set(dias.map(iso));
  $("miniMes").textContent = ref.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  $("miniGrade").innerHTML = ["D", "S", "T", "Q", "Q", "S", "S"].map((x) => `<span class="dow">${x}</span>`).join("") +
    mes(ref).map((d) => {
      const di = iso(d), ts = doDia(estado.tarefas, d);
      const cls = [d.getMonth() !== ref.getMonth() && "fora", di === hIso && "hoje", di === selIso && "sel", semanaIsos.has(di) && "na-semana"].filter(Boolean).join(" ");
      return `<button class="${cls}" data-dia="${di}"><span class="n">${d.getDate()}</span><span class="dots">${ts.slice(0, 3).map((t) => `<i style="--pc:${cor(t.projeto)}"></i>`).join("")}</span></button>`;
    }).join("");
  $("legenda").innerHTML = Object.keys(PROJETOS).map((p) => pj(p)).join("");

  // campo único: tarefa ou anotação (sem a tabela de anotações, só tarefa)
  const tipo = tipoAtual();
  $("tipoRapido").hidden = !estado.notasOk;
  $("tipoRapido").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tipo === tipo));
  $("rapida").classList.toggle("modo-nota", tipo === "anotacao");
  $("rapidaTexto").placeholder = tipo === "anotacao" ? "Nova anotação" : "Nova tarefa";
  $("rapidaProj").innerHTML = tipo === "anotacao" ? pontos(estado.projNota, "data-pj-rapida", true) : pontos(estado.projRapida, "data-pj-rapida", true);
  renderCliSel("rapidaCli", tipo === "tarefa" ? estado.projRapida : null, estado.cliRapida);

  // lista
  $("lista").innerHTML = grupos(estado.tarefas, h, estado.diaSel).map((g) => {
    const voltar = estado.diaSel ? '<button class="voltar" data-acao="limpar-dia">Ver a semana</button>' : "";
    const extra = (t) => g.tipo === "late" ? `<span class="atrasado">${fmt(t.prazo)}</span>`
      : g.tipo === "next" ? `<span class="pill">${DIAS[parse(g.quando[t.id]).getDay()]} ${fmt(g.quando[t.id])}</span>` : "";
    const vazio = g.tipo === "today" ? "Nada para hoje." : "Nada marcado neste dia.";
    return `<div class="grupo ${g.tipo}"><h4>${esc(g.titulo)}<b>${g.tarefas.length || ""}</b>${voltar}</h4>${g.tarefas.length ? g.tarefas.map((t) => item(t, extra(t))).join("") : `<p class="vazio">${vazio}</p>`}</div>`;
  }).join("");
}

/* ---------------- tarefas e concluídas ---------------- */

function chips(filtro, lista, attr) {
  const n = (p) => lista.filter((x) => !p || x.projeto === p).length;
  return [["", "Todas"], ...Object.keys(PROJETOS).map((p) => [p, p])].map(([v, txt]) =>
    `<button class="${filtro.projeto === v ? "on" : ""}" ${attr}="${v}">${txt}${v === "" ? ` ${n("")}` : ""}</button>`).join("");
}

function opcoes(lista, atual, vazio) {
  return (vazio !== undefined ? `<option value="">${vazio}</option>` : "") +
    lista.map((o) => `<option${o === atual ? " selected" : ""}>${esc(o)}</option>`).join("");
}

function metaCel(t) {
  const h = hoje();
  return `<div class="cel-meta">${pj(t.projeto, t.cliente)}${t.prazo ? `<span class="${atrasada(t, h) ? "atrasado" : ""}">${DIAS[parse(t.prazo).getDay()]} ${fmt(t.prazo)}</span>` : ""}${repete(t) ? `<span class="rep" title="${REP_TITULO[t.repetir]}">↻</span>` : ""}${t.prioridade === "Alta" ? '<span class="flag">Alta</span>' : ""}</div>`;
}

// Projeto na tabela: MFL aparece também com cada cliente (MFL · Suri)
function opcoesProjeto(t) {
  const op = (p, c) => {
    const sel = p === (t.projeto ?? "") && (c ?? null) === (p === PROJETO_CLIENTES ? t.cliente || null : null);
    return `<option value="${esc(p)}"${c ? ` data-cli="${esc(c)}"` : ""}${sel ? " selected" : ""}>${esc(c ? rotulo(p, c) : p || "—")}</option>`;
  };
  return op("", null) + Object.keys(PROJETOS).map((p) => op(p, null) + (p === PROJETO_CLIENTES ? clientesPara(t).map((c) => op(p, c)).join("") : "")).join("");
}

function renderTarefas() {
  $("seed").hidden = estado.tarefas.length > 0;
  $("novaTarefaProj").innerHTML = pontos(estado.projNovaTarefa, "data-pj-novatarefa", true);
  renderCliSel("novaTarefaCli", estado.projNovaTarefa, estado.cliNovaTarefa);
  $("filtrosTarefas").innerHTML = chips(estado.filtroTarefas, ativas(), "data-filtro-t");
  const h = hoje();
  const lista = filtrar(ativas(), estado.filtroTarefas);
  $("tbody").innerHTML = lista.map((t) => `
    <tr data-linha="${t.id}">
      <td><button class="chk" data-concluir="${t.id}" title="Concluir" aria-label="Concluir"></button></td>
      <td class="t"><input type="text" data-id="${t.id}" data-f="tarefa" value="${esc(t.tarefa)}" placeholder="Nova tarefa">${metaCel(t)}</td>
      <td><span class="sel-pj" style="--pc:${t.projeto ? cor(t.projeto) : "transparent"};--pc-b:${t.projeto ? "transparent" : "#555"}"><select data-id="${t.id}" data-f="projeto">${opcoesProjeto(t)}</select></span></td>
      <td><select class="status" data-id="${t.id}" data-f="status">${opcoes(STATUS, t.status)}</select></td>
      <td><span class="prazo${atrasada(t, h) ? " atrasado" : ""}"><input type="date" data-id="${t.id}" data-f="prazo" value="${esc(t.prazo)}">${repete(t) ? `<span class="rep" title="${REP_TITULO[t.repetir]}">↻</span>` : ""}</span></td>
      <td><select class="${t.prioridade === "Alta" ? "alta" : ""}" data-id="${t.id}" data-f="prioridade">${opcoes(PRIORIDADES, t.prioridade)}</select></td>
      <td><button class="mais-btn" data-editar="${t.id}" title="Mais opções" aria-label="Mais opções">⋯</button></td>
    </tr>`).join("") || `<tr class="linha-vazia"><td colspan="7">${estado.filtroTarefas.busca || estado.filtroTarefas.projeto ? "Nenhuma tarefa encontrada." : "Nenhuma tarefa."}</td></tr>`;
}

function renderConcluidas() {
  $("dbody").innerHTML = concluidas().map((t) => `
    <tr>
      <td class="t">${esc(t.tarefa)}<div class="cel-meta">${pj(t.projeto, t.cliente)}<span>concluída ${fmt(t.concluida_em)}</span></div></td>
      <td>${pj(t.projeto, t.cliente)}</td>
      <td>${t.prazo ? fmt(t.prazo) : '<span class="muted">—</span>'}</td>
      <td>${t.prioridade === "Alta" ? '<span class="flag">Alta</span>' : `<span class="muted">${esc(t.prioridade)}</span>`}</td>
      <td>${fmt(t.concluida_em)}</td>
      <td><button class="btn small" data-undo="${t.id}">Desfazer</button></td>
    </tr>`).join("") || `<tr class="linha-vazia"><td colspan="6">Nenhuma tarefa concluída.</td></tr>`;
}

/* ---------------- anotações ---------------- */

const dataHora = (s) => {
  const d = new Date(s);
  return `${fmt(iso(d))} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

function renderNotas() {
  $("avisoNotas").hidden = estado.notasOk;
  $("novaNota").hidden = !estado.notasOk;
  $("novaNotaProj").innerHTML = pontos(estado.projNovaNota, "data-pj-novanota", true);
  $("filtrosNotas").innerHTML = estado.notasOk ? chips(estado.filtroNotas, estado.anotacoes, "data-filtro-n") : "";
  $("buscaNotas").hidden = !estado.notasOk;
  if (!estado.notasOk) { $("notas").innerHTML = ""; return; }
  const lista = filtrar(estado.anotacoes, estado.filtroNotas);
  $("notas").innerHTML = lista.map((n) => `
    <div class="nota">
      <div class="nota-topo"><span>${dataHora(n.created_at)}</span>${pj(n.projeto)}</div>
      <textarea data-nota="${n.id}" rows="3" aria-label="Texto da anotação">${esc(n.texto)}</textarea>
      <div class="nota-pe">
        <span class="pontos">${pontos(n.projeto, `data-nota-id="${n.id}" data-nota-pj`, true)}</span>
        <button class="btn small" data-virar="${n.id}">→ Virar tarefa</button>
        <button class="btn ghost small perigo" data-del-nota="${n.id}">Excluir</button>
      </div>
    </div>`).join("") || `<p class="vazio">${estado.anotacoes.length ? "Nenhuma anotação encontrada." : "Nenhuma anotação ainda. Use o campo \"Anotação rápida\" no Início."}</p>`;
}

/* ---------------- clientes ---------------- */

function renderClientes() {
  $("avisoClientes").hidden = estado.clientesOk;
  $("novoCliente").hidden = !estado.clientesOk;
  if (!estado.clientesOk) { $("listaClientes").innerHTML = ""; return; }
  const abertas = (nome) => ativas().filter((t) => t.projeto === PROJETO_CLIENTES && t.cliente === nome).length;
  $("listaClientes").innerHTML = estado.clientes.map((c) => {
    const n = abertas(c.nome);
    return `
    <div class="cliente">
      <span class="pj" style="--pc:${cor(PROJETO_CLIENTES)}" title="Aparece como ${PROJETO_CLIENTES}"></span>
      <input type="text" data-cli-nome="${c.id}" value="${esc(c.nome)}" aria-label="Nome do cliente" autocomplete="off">
      <button class="pilula" data-cli-ver="${esc(c.nome)}" title="Ver as tarefas na aba Tarefas">${n ? `${n} tarefa${n > 1 ? "s" : ""}` : "Nenhuma tarefa"}</button>
      <button class="btn ghost small perigo" data-del-cli="${c.id}">Excluir</button>
    </div>`;
  }).join("") || '<p class="vazio">Nenhum cliente ainda. Escreva o nome no campo acima.</p>';
}

// Ao recarregar (voltar para o app, erro ao salvar), não redesenha a parte onde você está digitando
function renderTudo({ preservarFoco = false } = {}) {
  const foco = preservarFoco ? document.activeElement : null;
  renderInicio();
  if (!foco?.closest?.("#tbody")) renderTarefas();
  renderConcluidas();
  if (!foco?.closest?.("#notas")) renderNotas();
  if (!foco?.closest?.("#listaClientes")) renderClientes();
}

/* ---------------- editor ---------------- */

function seg(id, lista, atual, opts = {}) {
  $(id).innerHTML = lista.map(([v, txt]) =>
    `<button type="button" data-v="${esc(v)}" class="${v === (atual ?? "") ? "on" : ""}${opts.vermelho === v ? " vermelho" : ""}${opts.pj && v ? " pj" : ""}" ${opts.pj && v ? `style="--pc:${cor(v)}"` : ""}>${esc(txt)}</button>`).join("");
}
const valorSeg = (id) => $(id).querySelector("button.on")?.dataset.v ?? "";

function abrirEditor(id) {
  const t = achar(id);
  if (!t) return;
  estado.editando = id;
  $("edTarefa").value = t.tarefa;
  seg("edProjeto", [["", "—"], ...Object.keys(PROJETOS).map((p) => [p, p])], t.projeto, { pj: true });
  seg("edCliente", [["", "Sem cliente"], ...clientesPara(t).map((c) => [c, c])], t.projeto === PROJETO_CLIENTES ? t.cliente : "");
  mostrarCampoCliente(t.projeto);
  seg("edStatus", STATUS.map((s) => [s, s]), t.status);
  $("edPrazo").value = t.prazo || "";
  seg("edRepetir", REPETIR.map((s) => [s, s]), t.repetir);
  seg("edPrioridade", PRIORIDADES.map((s) => [s, s]), t.prioridade, { vermelho: "Alta" });
  $("edObs").value = t.obs || "";
  $("editor").showModal();
}

function mostrarCampoCliente(projeto) {
  $("edClienteCampo").hidden = !(estado.clientesOk && projeto === PROJETO_CLIENTES && $("edCliente").children.length > 1);
}

/* ---------------- abas ---------------- */

function trocarAba(nome) {
  abrirMenu(false);
  document.querySelectorAll("#abas button, #menu [data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === nome));
  document.querySelectorAll("main section").forEach((s) => s.classList.toggle("active", s.id === nome));
  scrollTo(0, 0);
}

/* ---------------- eventos ---------------- */

document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.dataset.f && el.dataset.id) {
    const f = el.dataset.f;
    const v = ["prazo", "projeto"].includes(f) ? el.value || null : el.value;
    const extra = f === "projeto" ? comCliente(v, el.selectedOptions[0]?.dataset.cli) : {};
    await mudarTarefa(el.dataset.id, { [f]: v, ...extra });
  } else if (el.id === "rapidaCli") {
    estado.cliRapida = el.value;
    $("rapidaTexto").focus();
  } else if (el.id === "novaTarefaCli") {
    estado.cliNovaTarefa = el.value;
    $("novaTarefaTexto").focus();
  } else if (el.dataset.cliNome) {
    await renomearCliente(el);
  } else if (el.dataset.nota) {
    const n = estado.anotacoes.find((x) => x.id === el.dataset.nota);
    if (!n || n.texto === el.value) return;
    const m = { texto: el.value, updated_at: new Date().toISOString() };
    Object.assign(n, m);
    await salvar(db.atualizar("anotacoes", n.id, m));
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "buscaTarefas") { estado.filtroTarefas.busca = e.target.value; renderTarefas(); }
  if (e.target.id === "buscaNotas") { estado.filtroNotas.busca = e.target.value; renderNotas(); }
});

/* tema claro / escuro (escuro é o padrão da marca) */
function aplicarTema(tema) {
  const claro = tema === "claro";
  if (claro) document.documentElement.dataset.tema = "claro";
  else delete document.documentElement.dataset.tema;
  document.querySelectorAll("img[data-logo]").forEach((img) => { img.src = `img/${img.dataset.logo}-${claro ? "preto" : "branco"}.svg`; });
  document.querySelector('meta[name="theme-color"]').content = claro ? "#F5F5F4" : "#0A0A0A";
  $("temaBtn").textContent = claro ? "Tema escuro" : "Tema claro";
}
aplicarTema(localStorage.getItem("agenda.tema"));

/* menu ☰ */
const abrirMenu = (sim) => { $("menu").hidden = !sim; $("menuBtn").setAttribute("aria-expanded", sim); };
document.addEventListener("click", (e) => {
  if (e.target.closest("#menuBtn")) return abrirMenu($("menu").hidden);
  if (!e.target.closest("#menu")) abrirMenu(false);
});

document.addEventListener("click", async (e) => {
  const el = e.target.closest("button, [data-editar], tr[data-linha]");
  if (!el) return;
  const d = el.dataset;

  if (d.tab) return trocarAba(d.tab);

  if (d.concluir) { e.stopPropagation(); return mudarTarefa(d.concluir, { concluida_em: iso(hoje()) }); }
  if (d.undo) return mudarTarefa(d.undo, { concluida_em: null });

  if (d.dia) {
    const dia = parse(d.dia);
    estado.diaSel = estado.diaSel && iso(estado.diaSel) === d.dia ? null : dia;
    estado.refSemana = dia;
    if (estado.diaSel) estado.refMes = new Date(dia.getFullYear(), dia.getMonth(), 1);
    if (celular()) $("mini").classList.remove("aberto");
    return renderInicio();
  }

  if (d.tipo) {
    estado.tipoRapido = d.tipo;
    renderInicio();
    return $("rapidaTexto").focus();
  }
  if (d.pjNovatarefa !== undefined) {
    estado.projNovaTarefa = d.pjNovatarefa;
    renderTarefas();
    return $("novaTarefaTexto").focus();
  }
  if (d.pjNovanota !== undefined) {
    estado.projNovaNota = d.pjNovanota || null;
    renderNotas();
    return $("novaNotaTexto").focus();
  }
  if (d.pjRapida !== undefined) {
    if (tipoAtual() === "anotacao") estado.projNota = d.pjRapida || null;
    else { estado.projRapida = d.pjRapida; localStorage.setItem("agenda.ultimoProjeto", d.pjRapida); }
    renderInicio();
    return $("rapidaTexto").focus();
  }
  if (d.notaId !== undefined && d.notaPj !== undefined) {
    const n = estado.anotacoes.find((x) => x.id === d.notaId);
    const m = { projeto: d.notaPj || null, updated_at: new Date().toISOString() };
    Object.assign(n, m);
    renderNotas();
    return salvar(db.atualizar("anotacoes", n.id, m));
  }
  if (d.virar) {
    const n = estado.anotacoes.find((x) => x.id === d.virar);
    const txt = n.texto.trim();
    if (!txt) return alert("A anotação está vazia.");
    const primeira = txt.split("\n")[0].slice(0, 120);
    await criarTarefa({ tarefa: primeira, obs: txt === primeira ? "" : txt, prazo: iso(hoje()), projeto: n.projeto || null, status: "A fazer", prioridade: "Média", repetir: "Não" });
    setSync("Tarefa criada para hoje");
    return;
  }
  if (d.delNota) {
    if (!confirm("Excluir esta anotação?")) return;
    estado.anotacoes = estado.anotacoes.filter((x) => x.id !== d.delNota);
    renderNotas();
    return salvar(db.apagar("anotacoes", d.delNota));
  }

  if (d.cliVer) {
    estado.filtroTarefas = { projeto: PROJETO_CLIENTES, busca: d.cliVer };
    $("buscaTarefas").value = d.cliVer;
    trocarAba("tarefas");
    return renderTarefas();
  }
  if (d.delCli) return excluirCliente(d.delCli);

  if (d.filtroT !== undefined) { estado.filtroTarefas.projeto = d.filtroT; return renderTarefas(); }
  if (d.filtroN !== undefined) { estado.filtroNotas.projeto = d.filtroN; return renderNotas(); }

  if (el.closest(".seg")) {
    el.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === el));
    if (el.closest("#edProjeto")) mostrarCampoCliente(el.dataset.v);
    return;
  }

  if (d.editar && !e.target.closest("input, select")) return abrirEditor(d.editar);
  if (d.linha && celular() && !e.target.closest(".chk")) return abrirEditor(d.linha);

  switch (d.acao) {
    case "sem-ant": case "sem-prox": {
      const r = estado.refSemana;
      estado.refSemana = new Date(r.getFullYear(), r.getMonth(), r.getDate() + (d.acao === "sem-ant" ? -7 : 7));
      estado.diaSel = null;
      return renderInicio();
    }
    case "mes-ant": case "mes-prox": {
      const r = estado.refMes;
      estado.refMes = new Date(r.getFullYear(), r.getMonth() + (d.acao === "mes-ant" ? -1 : 1), 1);
      return renderInicio();
    }
    case "limpar-dia": estado.diaSel = null; return renderInicio();
    case "abrir-mes": return $("mini").classList.toggle("aberto");
    case "fab": trocarAba("inicio"); return $("rapidaTexto").focus();
    case "ed-fechar": return $("editor").close();
    case "ed-salvar": {
      const id = estado.editando;
      $("editor").close();
      const projeto = valorSeg("edProjeto") || null;
      return mudarTarefa(id, {
        tarefa: $("edTarefa").value.trim(), projeto, ...comCliente(projeto, valorSeg("edCliente")), status: valorSeg("edStatus"),
        prazo: $("edPrazo").value || null, repetir: valorSeg("edRepetir"), prioridade: valorSeg("edPrioridade"), obs: $("edObs").value,
      });
    }
    case "ed-concluir": $("editor").close(); return mudarTarefa(estado.editando, { concluida_em: iso(hoje()) });
    case "ed-excluir": {
      if (!confirm("Excluir esta tarefa?")) return;
      const id = estado.editando;
      $("editor").close();
      estado.tarefas = estado.tarefas.filter((t) => t.id !== id);
      renderTudo();
      return salvar(db.apagar("tarefas", id));
    }
  }

  if (el.id === "seed") {
    el.disabled = true; // evita importar duas vezes com clique duplo
    try { await salvar(db.inserir("tarefas", SEED)); await carregar(); } finally { el.disabled = false; }
  } else if (el.id === "temaBtn") {
    const novo = document.documentElement.dataset.tema === "claro" ? "escuro" : "claro";
    localStorage.setItem("agenda.tema", novo);
    aplicarTema(novo);
    abrirMenu(false);
  } else if (el.id === "logout") {
    abrirMenu(false);
    await db.sair();
  }
});

async function salvarNota(texto, projeto) {
  const nova = await salvar(db.inserir("anotacoes", { texto, projeto }));
  estado.anotacoes.unshift(nova);
  renderNotas();
  setSync("Anotação salva");
}

// Clientes: criar, renomear (as tarefas acompanham o nome novo) e excluir (as tarefas ficam no MFL, sem cliente)
let salvandoCliente = false;
$("novoCliente").addEventListener("submit", async (e) => {
  e.preventDefault();
  const campo = $("novoClienteNome");
  const nome = campo.value.trim().replace(/\s+/g, " ");
  if (!nome || salvandoCliente) return;
  if (existeCliente(nome)) return alert(`Já existe um cliente chamado "${nome}".`);
  salvandoCliente = true;
  try {
    const novo = await salvar(db.inserir("clientes", { nome }));
    estado.clientes.push(novo);
    ordenarClientes();
    campo.value = "";
    renderTudo();
    setSync("Cliente salvo");
  } catch { /* salvar() já avisou */ } finally {
    salvandoCliente = false;
  }
});

async function renomearCliente(el) {
  const c = estado.clientes.find((x) => x.id === el.dataset.cliNome);
  if (!c) return;
  const antigo = c.nome, novo = el.value.trim().replace(/\s+/g, " ");
  if (!novo || novo === antigo) { el.value = antigo; return; }
  if (existeCliente(novo, c.id)) { alert(`Já existe um cliente chamado "${novo}".`); el.value = antigo; return; }
  const afetadas = estado.tarefas.filter((t) => t.cliente === antigo);
  c.nome = novo;
  afetadas.forEach((t) => { t.cliente = novo; });
  if (estado.cliRapida === antigo) estado.cliRapida = novo;
  if (estado.cliNovaTarefa === antigo) estado.cliNovaTarefa = novo;
  ordenarClientes();
  renderTudo();
  await salvar(Promise.all([db.atualizar("clientes", c.id, { nome: novo }), ...afetadas.map((t) => db.atualizar("tarefas", t.id, { cliente: novo }))]));
}

async function excluirCliente(id) {
  const c = estado.clientes.find((x) => x.id === id);
  if (!c) return;
  const afetadas = estado.tarefas.filter((t) => t.cliente === c.nome);
  const aviso = afetadas.length === 1 ? "\n\nA tarefa desse cliente continua no MFL, sem cliente."
    : afetadas.length ? `\n\nAs ${afetadas.length} tarefas desse cliente continuam no MFL, sem cliente.` : "";
  if (!confirm(`Excluir o cliente "${c.nome}"?${aviso}`)) return;
  estado.clientes = estado.clientes.filter((x) => x.id !== id);
  afetadas.forEach((t) => { t.cliente = null; });
  if (estado.cliRapida === c.nome) estado.cliRapida = "";
  if (estado.cliNovaTarefa === c.nome) estado.cliNovaTarefa = "";
  renderTudo();
  await salvar(Promise.all([db.apagar("clientes", id), ...afetadas.map((t) => db.atualizar("tarefas", t.id, { cliente: null }))]));
}

// Campo da aba Tarefas (a data começa em hoje e fica como você deixar)
$("novaTarefaPrazo").value = iso(hoje());
let salvandoTarefa = false;
$("novaTarefa").addEventListener("submit", async (e) => {
  e.preventDefault();
  const campo = $("novaTarefaTexto");
  const txt = campo.value.trim();
  if (!txt || salvandoTarefa) return;
  salvandoTarefa = true;
  try {
    await criarTarefa({ tarefa: txt, prazo: $("novaTarefaPrazo").value || null, projeto: estado.projNovaTarefa || null, ...comCliente(estado.projNovaTarefa, estado.cliNovaTarefa), status: "A fazer", prioridade: "Média", repetir: "Não" });
    campo.value = "";
  } catch { /* salvar() já avisou */ } finally {
    salvandoTarefa = false;
  }
});

// Campo da aba Anotações
let salvandoNota = false;
$("novaNota").addEventListener("submit", async (e) => {
  e.preventDefault();
  const campo = $("novaNotaTexto");
  const txt = campo.value.trim();
  if (!txt || salvandoNota) return;
  salvandoNota = true;
  try {
    await salvarNota(txt, estado.projNovaNota);
    campo.value = "";
  } catch { /* salvar() já avisou */ } finally {
    salvandoNota = false;
  }
});

// Campo único do Início: Enter salva como tarefa ou anotação, conforme a chave
let salvandoRapida = false;
$("rapida").addEventListener("submit", async (e) => {
  e.preventDefault();
  const campo = $("rapidaTexto");
  const tipo = tipoAtual();
  const txt = tipo === "anotacao" ? campo.value.trim() : campo.value.replace(/\s*\n\s*/g, " ").trim();
  if (!txt || salvandoRapida) return;
  salvandoRapida = true; // evita salvar duas vezes com Enter repetido
  try {
    if (tipo === "anotacao") {
      await salvarNota(txt, estado.projNota);
    } else {
      await criarTarefa({ tarefa: txt, prazo: iso(estado.diaSel ?? hoje()), projeto: estado.projRapida || null, ...comCliente(estado.projRapida, estado.cliRapida), status: "A fazer", prioridade: "Média", repetir: "Não" });
    }
    campo.value = ""; // só limpa depois de salvar: se der erro, o texto fica
  } catch { /* salvar() já avisou */ } finally {
    salvandoRapida = false;
  }
});

document.addEventListener("keydown", (e) => {
  if (e.target.id === "rapidaTexto" && e.key === "Enter" && !(e.shiftKey && tipoAtual() === "anotacao")) {
    e.preventDefault(); // Enter salva; Shift+Enter pula linha só em Anotação
    return $("rapida").requestSubmit();
  }
  if (e.target.id === "novaTarefaTexto" && e.key === "Enter") {
    e.preventDefault();
    return $("novaTarefa").requestSubmit();
  }
  if (e.target.id === "novaNotaTexto" && e.key === "Enter" && !e.shiftKey) {
    e.preventDefault(); // Enter salva; Shift+Enter pula linha
    return $("novaNota").requestSubmit();
  }
  if (e.target.dataset?.cliNome && e.key === "Enter") { e.preventDefault(); return e.target.blur(); } // Enter grava o nome novo
  if (e.key === "Escape" && !$("menu").hidden) return abrirMenu(false);
  if (e.target.id === "rapidaTexto" && e.key === "Escape") return e.target.blur();
  const digitando = e.target.closest?.("input, textarea, select, [contenteditable]");
  if (!digitando && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "n" && !$("app").hidden && !$("editor").open) {
    e.preventDefault();
    trocarAba("inicio");
    $("rapidaTexto").focus();
  }
});

// Enter num campo do editor não fecha a janela sem salvar
$("editorForm").addEventListener("submit", (e) => e.preventDefault());

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginError").textContent = "";
  try { await db.entrar($("usuario").value, $("senha").value); }
  catch { $("loginError").textContent = "Usuário ou senha incorretos."; }
});

// Ao voltar para a aba/app, busca o que mudou em outros aparelhos
document.addEventListener("visibilitychange", () => {
  // Não recarrega no meio de uma edição (perderia o texto ainda não salvo)
  const editando = document.activeElement?.matches?.("input, textarea, select") || $("editor").open;
  if (document.visibilityState === "visible" && !$("app").hidden && !editando) carregar();
});

db.aoMudarSessao((logado) => {
  $("login").hidden = logado;
  $("app").hidden = !logado;
  if (logado) {
    const aba = location.hash.slice(1);
    if ($(aba)?.matches("main section")) trocarAba(aba);
    carregar();
  } else { estado.tarefas = []; estado.anotacoes = []; estado.clientes = []; }
});
