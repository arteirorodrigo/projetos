// Lógica pura da agenda: datas, agrupamentos e filtros. Sem DOM, sem Supabase.

export const PROJETOS = { RioHosting: "#4C8DFF", MFL: "#2FBF71", Pessoal: "#8A8A8A" };
export const STATUS = ["A fazer", "Agendada", "Fazendo", "Feito"];
export const PRIORIDADES = ["Alta", "Média", "Baixa"];
export const REPETIR = ["Não", "Semanal", "Mensal"];
// Clientes ficam dentro do MFL: no calendário a tarefa aparece na cor do MFL
export const PROJETO_CLIENTES = "MFL";
export const rotulo = (projeto, cliente) => (projeto && cliente && projeto === PROJETO_CLIENTES ? `${projeto} · ${cliente}` : projeto || "");
export const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DIAS_LONGOS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export const parse = (s) => {
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fmt = (s) => (s ? s.slice(8, 10) + "/" + s.slice(5, 7) : "");
export const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const nomeDia = (d) => `${DIAS_LONGOS[d.getDay()]} · ${fmt(iso(d))}`;

const meiaNoite = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const somaDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const ativa = (t) => !t.concluida_em && t.tarefa && t.status !== "Feito";

export function doDia(tarefas, d) {
  const alvo = iso(d);
  return tarefas.filter((t) => {
    if (!ativa(t) || !t.prazo) return false;
    const p = parse(t.prazo);
    if (iso(p) === alvo) return true;
    if (meiaNoite(d) < p) return false;
    if (t.repetir === "Semanal") return d.getDay() === p.getDay();
    if (t.repetir === "Mensal") {
      // mesmo dia do mês; se o mês não tem esse dia (ex.: 31), cai no último dia
      const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return d.getDate() === Math.min(p.getDate(), ultimo);
    }
    return false;
  });
}

const repete = (t) => t.repetir === "Semanal" || t.repetir === "Mensal";

export const atrasada = (t, hoje) =>
  !!(ativa(t) && t.prazo && !repete(t) && parse(t.prazo) < meiaNoite(hoje));

export const semana = (ref) => {
  const ini = somaDias(ref, -ref.getDay());
  return Array.from({ length: 7 }, (_, k) => somaDias(ini, k));
};

export const mes = (ref) => {
  const um = new Date(ref.getFullYear(), ref.getMonth(), 1);
  const ini = somaDias(um, -um.getDay());
  return Array.from({ length: 42 }, (_, k) => somaDias(ini, k));
};

export function grupos(tarefas, hoje, diaSel) {
  hoje = meiaNoite(hoje);
  if (diaSel) return [{ chave: iso(diaSel), titulo: nomeDia(diaSel), tarefas: doDia(tarefas, diaSel), tipo: "day" }];
  const out = [];
  const late = tarefas.filter((t) => atrasada(t, hoje));
  if (late.length) out.push({ chave: "late", titulo: "Atrasadas", tarefas: late, tipo: "late" });
  out.push({ chave: "today", titulo: "Hoje", tarefas: doDia(tarefas, hoje), tipo: "today" });
  for (let k = 1; k < 7 - hoje.getDay(); k++) {
    const d = somaDias(hoje, k);
    const ts = doDia(tarefas, d);
    if (ts.length) out.push({ chave: iso(d), titulo: nomeDia(d), tarefas: ts, tipo: "day" });
  }
  // Próximos dias: até 14 dias à frente, depois da semana atual; semanais já vistos não repetem
  const vistos = new Set(out.flatMap((g) => g.tarefas.map((t) => t.id)));
  const prox = [], quando = {};
  for (let k = 7 - hoje.getDay(); k <= 14; k++) {
    const d = somaDias(hoje, k);
    for (const t of doDia(tarefas, d)) if (!vistos.has(t.id)) { vistos.add(t.id); prox.push(t); quando[t.id] = iso(d); }
  }
  if (prox.length) out.push({ chave: "next", titulo: "Próximos dias", tarefas: prox, tipo: "next", quando });
  const none = tarefas.filter((t) => ativa(t) && !t.prazo);
  if (none.length) out.push({ chave: "none", titulo: "Sem prazo", tarefas: none, tipo: "none" });
  return out;
}

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function filtrar(lista, { projeto, busca } = {}) {
  const q = norm(busca).trim();
  return lista.filter((x) =>
    (!projeto || x.projeto === projeto) &&
    (!q || norm(`${x.tarefa ?? ""} ${x.texto ?? ""} ${x.obs ?? ""} ${x.cliente ?? ""}`).includes(q)));
}
