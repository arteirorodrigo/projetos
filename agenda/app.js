import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, LOGIN_DOMAIN } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const OPTS = {
  projeto:    { RioHosting: ["#fed7aa", "#7c2d12"], MFL: ["#bfdbfe", "#1e3a8a"], Pessoal: ["#f5d0fe", "#701a75"] },
  status:     { "A fazer": ["#e5e7eb", "#374151"], "Agendada": ["#ddd6fe", "#4c1d95"], "Fazendo": ["#bfdbfe", "#1e3a8a"], "Feito": ["#bbf7d0", "#14532d"] },
  repetir:    { "Não": ["#f3f4f6", "#4b5563"], "Semanal": ["#99f6e4", "#134e4a"] },
  prioridade: { "Alta": ["#fecaca", "#7f1d1d"], "Média": ["#fef08a", "#713f12"], "Baixa": ["#e5e7eb", "#374151"] },
};
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Tarefas da planilha original, para o botão "Importar"
const SEED = [
  { projeto: "MFL", tarefa: "REPORTAR - SisMental, OnlySounds, Brinquelandia", status: "A fazer", prazo: "2026-11-02", repetir: "Semanal", prioridade: "Média" },
  { projeto: "RioHosting", tarefa: "Reuniao PriceLabs - 15hrs", status: "Agendada", prazo: "2026-11-25", repetir: "Não", prioridade: "Alta" },
  { projeto: "MFL", tarefa: "Reuniao Suri - 13hrs", status: "Agendada", prazo: "2026-11-26", repetir: "Não", prioridade: "Alta", concluida_em: "2026-11-24" },
  { projeto: "MFL", tarefa: "Criar - Reuniao Suri", status: "Fazendo", prazo: "2026-11-25", repetir: "Não", prioridade: "Alta" },
];

let rows = [];
const $ = id => document.getElementById(id);
const ativas = () => rows.filter(r => !r.concluida_em);
const concluidas = () => rows.filter(r => r.concluida_em).sort((a, b) => b.concluida_em.localeCompare(a.concluida_em));

const parse = s => { if (!s) return null; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = s => s ? parse(s).toLocaleDateString("pt-BR") : "";
const dia = s => s ? DIAS[parse(s).getDay()] : "";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- banco ---------- */

function setSync(text) { $("sync").textContent = text; }

async function run(promise) {
  setSync("Salvando…");
  const { data, error } = await promise;
  if (error) {
    setSync("");
    alert("Não consegui salvar: " + error.message);
    await load();
    throw error;
  }
  setSync("Salvo");
  return data;
}

async function load() {
  setSync("Carregando…");
  const { data, error } = await sb.from("tarefas").select("*").order("created_at");
  if (error) { setSync(""); alert("Erro ao carregar: " + error.message); return; }
  rows = data;
  setSync("");
  renderAll();
}

async function patch(id, changes) {
  const r = rows.find(x => x.id === id);
  Object.assign(r, changes);
  renderAll();
  await run(sb.from("tarefas").update(changes).eq("id", id));
}

/* ---------- telas ---------- */

function chip(group, val) {
  if (!val) return "";
  const [bg, fg] = OPTS[group][val] || ["#eee", "#333"];
  return `<span class="chip" style="background:${bg};color:${fg}">${esc(val)}</span>`;
}
function select(group, field, id, val) {
  const [bg, fg] = OPTS[group][val] || ["transparent", "inherit"];
  const opts = ['<option value=""></option>', ...Object.keys(OPTS[group]).map(o => `<option${o === val ? " selected" : ""}>${esc(o)}</option>`)].join("");
  return `<select data-id="${id}" data-f="${field}" style="background:${bg};color:${fg}">${opts}</select>`;
}

function doDia(d) {
  return ativas().filter(t => {
    if (!t.prazo || t.status === "Feito" || !t.tarefa) return false;
    const p = parse(t.prazo);
    if (iso(p) === iso(d)) return true;
    return t.repetir === "Semanal" && d >= p && d.getDay() === p.getDay();
  });
}

function renderAgenda() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  $("todayLine").textContent = today.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const item = (t, extra = "") => {
    const bar = (OPTS.projeto[t.projeto] || ["#ccc"])[0];
    return `<div class="item" style="--bar:${bar}"><span class="title">${esc(t.tarefa)}</span><span class="meta">${extra}${chip("projeto", t.projeto)}${chip("status", t.status)}${chip("prioridade", t.prioridade)}</span></div>`;
  };
  let html = "";
  const atrasadas = ativas().filter(t => t.tarefa && t.status !== "Feito" && t.prazo && t.repetir !== "Semanal" && parse(t.prazo) < today);
  if (atrasadas.length) html += `<div class="group late"><h3>Atrasadas (${atrasadas.length})</h3>${atrasadas.map(t => item(t, `<span class="chip" style="background:#fee2e2;color:#991b1b">${fmt(t.prazo)}</span>`)).join("")}</div>`;
  for (let k = 0; k < 8; k++) {
    const d = new Date(today); d.setDate(today.getDate() + k);
    const ts = doDia(d);
    if (k > 1 && !ts.length) continue;
    const nome = k === 0 ? "Hoje" : k === 1 ? "Amanhã" : d.toLocaleDateString("pt-BR", { weekday: "long" });
    html += `<div class="group ${k === 0 ? "now" : ""}"><h3>${nome} · ${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}</h3>${ts.length ? ts.map(t => item(t)).join("") : '<p class="empty">Nada marcado.</p>'}</div>`;
  }
  const semPrazo = ativas().filter(t => t.tarefa && t.status !== "Feito" && !t.prazo);
  if (semPrazo.length) html += `<div class="group"><h3>Sem prazo</h3>${semPrazo.map(t => item(t)).join("")}</div>`;
  $("agendaList").innerHTML = html;
}

function renderTarefas() {
  $("seed").hidden = rows.length > 0;
  $("tbody").innerHTML = ativas().map(t => `
    <tr>
      <td><input type="checkbox" data-done="${t.id}" title="Concluir"></td>
      <td>${select("projeto", "projeto", t.id, t.projeto)}</td>
      <td class="wrap"><input type="text" data-id="${t.id}" data-f="tarefa" value="${esc(t.tarefa)}" placeholder="Nova tarefa"></td>
      <td>${select("status", "status", t.id, t.status)}</td>
      <td><input type="date" data-id="${t.id}" data-f="prazo" value="${esc(t.prazo)}"></td>
      <td>${select("repetir", "repetir", t.id, t.repetir)}</td>
      <td class="muted">${dia(t.prazo)}</td>
      <td>${select("prioridade", "prioridade", t.id, t.prioridade)}</td>
      <td class="wrap"><input type="text" data-id="${t.id}" data-f="obs" value="${esc(t.obs)}"></td>
      <td><button class="del" data-del="${t.id}" title="Excluir">×</button></td>
    </tr>`).join("") || `<tr><td colspan="10" class="muted">Nenhuma tarefa.</td></tr>`;
}

function renderConcluidas() {
  $("dbody").innerHTML = concluidas().map(t => `
    <tr>
      <td>${chip("projeto", t.projeto)}</td>
      <td class="wrap">${esc(t.tarefa)}</td>
      <td>${chip("status", t.status)}</td>
      <td>${fmt(t.prazo)}</td>
      <td>${chip("repetir", t.repetir)}</td>
      <td>${dia(t.prazo)}</td>
      <td>${chip("prioridade", t.prioridade)}</td>
      <td class="wrap">${esc(t.obs)}</td>
      <td>${fmt(t.concluida_em)}</td>
      <td><button class="btn small" data-undo="${t.id}">Desfazer</button></td>
    </tr>`).join("") || `<tr><td colspan="10" class="muted">Nenhuma tarefa concluída.</td></tr>`;
}

let calRef = new Date(); calRef.setDate(1);
function renderCalendario() {
  $("month").textContent = calRef.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const start = new Date(calRef); start.setDate(1 - calRef.getDay());
  const todayIso = iso(new Date());
  let html = DIAS.map(d => `<div class="dow">${d}</div>`).join("");
  for (let k = 0; k < 42; k++) {
    const d = new Date(start); d.setDate(start.getDate() + k);
    const cls = ["day", d.getMonth() !== calRef.getMonth() ? "out" : "", iso(d) === todayIso ? "today" : ""].join(" ");
    const evs = doDia(d).filter(t => ["Agendada", "A fazer"].includes(t.status)).map(t => {
      const [bg, fg] = OPTS.projeto[t.projeto] || ["#eee", "#333"];
      return `<div class="ev" style="background:${bg};color:${fg}" title="${esc(t.projeto)} · ${esc(t.status)}">${esc(t.tarefa)}</div>`;
    }).join("");
    html += `<div class="${cls}"><span class="num">${d.getDate()}</span>${evs}</div>`;
  }
  $("grid").innerHTML = html;
}

function renderAll() { renderAgenda(); renderTarefas(); renderConcluidas(); renderCalendario(); }

/* ---------- eventos ---------- */

document.addEventListener("change", async e => {
  const el = e.target;
  if (el.dataset.done) {
    await patch(el.dataset.done, { concluida_em: iso(new Date()) });
  } else if (el.dataset.f && el.dataset.id) {
    const f = el.dataset.f;
    const v = ["prazo", "projeto"].includes(f) ? (el.value || null) : el.value;
    await patch(el.dataset.id, { [f]: v });
  }
});

document.addEventListener("click", async e => {
  const el = e.target;
  if (el.dataset.tab) {
    document.querySelectorAll("nav button, main section").forEach(n => n.classList.remove("active"));
    el.classList.add("active"); $(el.dataset.tab).classList.add("active");
  } else if (el.dataset.del) {
    if (!confirm("Excluir esta tarefa?")) return;
    rows = rows.filter(r => r.id !== el.dataset.del); renderAll();
    await run(sb.from("tarefas").delete().eq("id", el.dataset.del));
  } else if (el.dataset.undo) {
    await patch(el.dataset.undo, { concluida_em: null });
  } else if (el.id === "add") {
    const nova = await run(sb.from("tarefas").insert({}).select().single());
    rows.push(nova); renderAll();
    const inputs = document.querySelectorAll('input[data-f="tarefa"]'); inputs[inputs.length - 1]?.focus();
  } else if (el.id === "seed") {
    el.disabled = true; // evita importar duas vezes com clique duplo
    try { await run(sb.from("tarefas").insert(SEED)); await load(); } finally { el.disabled = false; }
  } else if (el.id === "prev") { calRef.setMonth(calRef.getMonth() - 1); renderCalendario(); }
  else if (el.id === "next") { calRef.setMonth(calRef.getMonth() + 1); renderCalendario(); }
  else if (el.id === "todayBtn") { calRef = new Date(); calRef.setDate(1); renderCalendario(); }
  else if (el.id === "logout") { await sb.auth.signOut(); }
});

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("loginError").textContent = "";
  const user = $("email").value.trim().toLowerCase();
  const email = user.includes("@") ? user : `${user}@${LOGIN_DOMAIN}`;
  const { error } = await sb.auth.signInWithPassword({ email, password: $("password").value });
  if (error) $("loginError").textContent = "Usuário ou senha incorretos.";
});

// Ao voltar para a aba/app, busca o que mudou em outros aparelhos
document.addEventListener("visibilitychange", () => {
  // Não recarrega se você estiver no meio de uma edição (perderia o texto ainda não salvo)
  const editando = document.activeElement?.matches?.("input[data-f], select[data-f]");
  if (document.visibilityState === "visible" && !$("app").hidden && !editando) load();
});

function showApp(logged) {
  $("login").hidden = logged;
  $("app").hidden = !logged;
  if (logged) load(); else rows = [];
}

sb.auth.onAuthStateChange((event, session) => {
  if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT") showApp(!!session);
});
