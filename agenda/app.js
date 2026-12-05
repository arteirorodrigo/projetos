import { PROJETOS, STATUS, PRIORIDADES, REPETIR, DIAS, parse, iso, fmt, esc, doDia, atrasada, semana, mes, grupos, filtrar } from "./logic.js";

// ?demo usa dados de exemplo em memória (para conferir telas sem login)
const db = await import(new URLSearchParams(location.search).has("demo") ? "./db-demo.js" : "./db.js");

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
  tarefas: [], anotacoes: [], notasOk: true,
  diaSel: null, refSemana: hoje(), refMes: new Date(hoje().getFullYear(), hoje().getMonth(), 1),
  filtroTarefas: { projeto: "", busca: "" }, filtroNotas: { projeto: "", busca: "" },
  projRapida: localStorage.getItem("agenda.ultimoProjeto") ?? "MFL", // "" = sem projeto
  projNota: null, projNovaNota: null, editando: null,
  projNovaTarefa: localStorage.getItem("agenda.ultimoProjeto") ?? "MFL",
  tipoRapido: "anotacao", // abre sempre em Anotação
};
const ativas = () => estado.tarefas.filter((t) => !t.concluida_em);
const concluidas = () => estado.tarefas.filter((t) => t.concluida_em).sort((a, b) => b.concluida_em.localeCompare(a.concluida_em));
const repete = (t) => t.repetir === "Semanal" || t.repetir === "Mensal";
const REP_TITULO = { Semanal: "Repete toda semana", Mensal: "Repete todo mês" };
const achar = (id) => estado.tarefas.find((t) => t.id === id);
const tipoAtual = () => (estado.notasOk ? estado.tipoRapido : "tarefa");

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
const pj = (p) => (p ? `<span class="pj" style="--pc:${cor(p)}">${esc(p)}</span>` : "");

function pontos(atual, attr, comNenhum = false) {
  const nenhum = comNenhum ? `<button type="button" class="nenhum${!atual ? " on" : ""}" ${attr}="" title="Sem projeto" style="--pc:#555"></button>` : "";
  return nenhum + Object.keys(PROJETOS).map((p) =>
    `<button type="button" class="${p === atual ? "on" : ""}" ${attr}="${p}" title="${p}" style="--pc:${cor(p)}"></button>`).join("");
}

function item(t, extra = "") {
  const alta = t.prioridade === "Alta";
  return `<div class="item${alta ? " alta" : ""}" data-editar="${t.id}">
    <button class="chk" data-concluir="${t.id}" title="Concluir" aria-label="Concluir"></button>
    <span class="t"><div>${esc(t.tarefa)}</div><small>${pj(t.projeto)}${t.status && t.status !== "A fazer" ? `<span class="pill">${esc(t.status)}</span>` : ""}${repete(t) ? `<span class="rep">↻ ${t.repetir.toLowerCase()}</span>` : ""}</small></span>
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
    const evs = ts.slice(0, 3).map((t) => `<div class="ev" style="--pc:${cor(t.projeto)}">${esc(t.tarefa)}</div>`).join("");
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
  $("legenda").innerHTML = Object.keys(PROJETOS).map(pj).join("");

  // campo único: tarefa ou anotação (sem a tabela de anotações, só tarefa)
  const tipo = tipoAtual();
  $("tipoRapido").hidden = !estado.notasOk;
  $("tipoRapido").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tipo === tipo));
  $("rapida").classList.toggle("modo-nota", tipo === "anotacao");
  $("rapidaTexto").placeholder = tipo === "anotacao" ? "Nova anotação" : "Nova tarefa";
  $("rapidaProj").innerHTML = tipo === "anotacao" ? pontos(estado.projNota, "data-pj-rapida", true) : pontos(estado.projRapida, "data-pj-rapida", true);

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
  return `<div class="cel-meta">${pj(t.projeto)}${t.prazo ? `<span class="${atrasada(t, h) ? "atrasado" : ""}">${DIAS[parse(t.prazo).getDay()]} ${fmt(t.prazo)}</span>` : ""}${repete(t) ? `<span class="rep" title="${REP_TITULO[t.repetir]}">↻</span>` : ""}${t.prioridade === "Alta" ? '<span class="flag">Alta</span>' : ""}</div>`;
}

function renderTarefas() {
  $("seed").hidden = estado.tarefas.length > 0;
  $("novaTarefaProj").innerHTML = pontos(estado.projNovaTarefa, "data-pj-novatarefa", true);
  $("filtrosTarefas").innerHTML = chips(estado.filtroTarefas, ativas(), "data-filtro-t");
  const h = hoje();
  const lista = filtrar(ativas(), estado.filtroTarefas);
  $("tbody").innerHTML = lista.map((t) => `
    <tr data-linha="${t.id}">
      <td><button class="chk" data-concluir="${t.id}" title="Concluir" aria-label="Concluir"></button></td>
      <td class="t"><input type="text" data-id="${t.id}" data-f="tarefa" value="${esc(t.tarefa)}" placeholder="Nova tarefa">${metaCel(t)}</td>
      <td><span class="sel-pj" style="--pc:${t.projeto ? cor(t.projeto) : "transparent"};--pc-b:${t.projeto ? "transparent" : "#555"}"><select data-id="${t.id}" data-f="projeto">${opcoes(Object.keys(PROJETOS), t.projeto, "—")}</select></span></td>
      <td><select class="status" data-id="${t.id}" data-f="status">${opcoes(STATUS, t.status)}</select></td>
      <td><span class="prazo${atrasada(t, h) ? " atrasado" : ""}"><input type="date" data-id="${t.id}" data-f="prazo" value="${esc(t.prazo)}">${repete(t) ? `<span class="rep" title="${REP_TITULO[t.repetir]}">↻</span>` : ""}</span></td>
      <td><select class="${t.prioridade === "Alta" ? "alta" : ""}" data-id="${t.id}" data-f="prioridade">${opcoes(PRIORIDADES, t.prioridade)}</select></td>
      <td><button class="mais-btn" data-editar="${t.id}" title="Mais opções" aria-label="Mais opções">⋯</button></td>
    </tr>`).join("") || `<tr class="linha-vazia"><td colspan="7">${estado.filtroTarefas.busca || estado.filtroTarefas.projeto ? "Nenhuma tarefa encontrada." : "Nenhuma tarefa."}</td></tr>`;
}

function renderConcluidas() {
  $("dbody").innerHTML = concluidas().map((t) => `
    <tr>
      <td class="t">${esc(t.tarefa)}<div class="cel-meta">${pj(t.projeto)}<span>concluída ${fmt(t.concluida_em)}</span></div></td>
      <td>${pj(t.projeto)}</td>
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

// Ao recarregar (voltar para o app, erro ao salvar), não redesenha a parte onde você está digitando
function renderTudo({ preservarFoco = false } = {}) {
  const foco = preservarFoco ? document.activeElement : null;
  renderInicio();
  if (!foco?.closest?.("#tbody")) renderTarefas();
  renderConcluidas();
  if (!foco?.closest?.("#notas")) renderNotas();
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
  seg("edStatus", STATUS.map((s) => [s, s]), t.status);
  $("edPrazo").value = t.prazo || "";
  seg("edRepetir", REPETIR.map((s) => [s, s]), t.repetir);
  seg("edPrioridade", PRIORIDADES.map((s) => [s, s]), t.prioridade, { vermelho: "Alta" });
  $("edObs").value = t.obs || "";
  $("editor").showModal();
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
    await mudarTarefa(el.dataset.id, { [f]: v });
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

  if (d.filtroT !== undefined) { estado.filtroTarefas.projeto = d.filtroT; return renderTarefas(); }
  if (d.filtroN !== undefined) { estado.filtroNotas.projeto = d.filtroN; return renderNotas(); }

  if (el.closest(".seg")) {
    el.parentElement.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === el));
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
      return mudarTarefa(id, {
        tarefa: $("edTarefa").value.trim(), projeto: valorSeg("edProjeto") || null, status: valorSeg("edStatus"),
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
    await criarTarefa({ tarefa: txt, prazo: $("novaTarefaPrazo").value || null, projeto: estado.projNovaTarefa || null, status: "A fazer", prioridade: "Média", repetir: "Não" });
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
      await criarTarefa({ tarefa: txt, prazo: iso(estado.diaSel ?? hoje()), projeto: estado.projRapida || null, status: "A fazer", prioridade: "Média", repetir: "Não" });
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
  } else { estado.tarefas = []; estado.anotacoes = []; }
});
