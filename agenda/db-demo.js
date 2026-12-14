// Modo demonstração (index.html?demo): dados de exemplo em memória, sem login.
// Mesmas funções de db.js. Com ?demo&semanotas (ou &semclientes) finge que a tabela de anotações (ou de clientes) não existe.
import { iso } from "./logic.js?v=20261214b";

const busca = new URLSearchParams(globalThis.location?.search ?? "");
const semAnotacoes = busca.has("semanotas");
const semClientes = busca.has("semclientes");
const hoje = new Date();
const dia = (n) => iso(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n));
const agora = () => new Date().toISOString();
let seq = 0;
const novoId = () => `demo-${++seq}`;

const PADRAO = {
  tarefas: () => ({ projeto: null, tarefa: "", status: "A fazer", prazo: null, repetir: "Não", prioridade: "Média", obs: "", concluida_em: null, cliente: null }),
  anotacoes: () => ({ texto: "", projeto: null, updated_at: agora() }),
  clientes: () => ({ nome: "" }),
};

const dados = {
  tarefas: [
    { projeto: "RioHosting", tarefa: "Reunião PriceLabs", status: "Agendada", prazo: dia(-10), prioridade: "Alta" },
    { projeto: "MFL", cliente: "Suri", tarefa: "Criar — Reunião Suri", status: "Fazendo", prazo: dia(-10), prioridade: "Alta" },
    { projeto: "RioHosting", tarefa: "Check-in hóspede apto 302", prazo: dia(0), prioridade: "Alta", obs: "Chave na portaria." },
    { projeto: "MFL", tarefa: "REPORTAR — SisMental, OnlySounds, Brinquelândia", prazo: dia(1 - hoje.getDay() - 7), repetir: "Semanal" },
    { projeto: "RioHosting", tarefa: "Fotos novas do anúncio", status: "Fazendo", prazo: dia(-2) },
    { projeto: "Pessoal", tarefa: "Revisar manual da marca", prazo: dia(4), prioridade: "Baixa" },
    { projeto: "MFL", cliente: "Suri", tarefa: "Reunião Suri — 13h", status: "Agendada", prazo: dia(5), prioridade: "Alta" },
    { projeto: "Pessoal", tarefa: "Pagar condomínio", prazo: dia(10) },
    { projeto: "MFL", tarefa: "Ideias de pauta para dezembro", prazo: null },
    { projeto: "RioHosting", tarefa: "Responder avaliações", prazo: dia(-3), concluida_em: dia(-1) },
  ].map((t, k) => ({ ...PADRAO.tarefas(), ...t, id: novoId(), created_at: new Date(2026, 0, 1, 0, k).toISOString() })),
  anotacoes: [
    { projeto: "MFL", texto: "Suri pediu proposta com 3 opções de pacote.\nMandar até sexta." },
    { projeto: null, texto: "Telefone do eletricista: (21) 99999-0000" },
  ].map((n, k) => ({ ...PADRAO.anotacoes(), ...n, id: novoId(), created_at: new Date(Date.now() - (k + 1) * 3600e3).toISOString() })),
  clientes: ["Suri", "SisMental", "OnlySounds", "Brinquelândia"]
    .map((nome, k) => ({ ...PADRAO.clientes(), nome, id: novoId(), created_at: new Date(2026, 0, 1, 0, k).toISOString() })),
};

function checar(tabela) {
  if ((tabela === "anotacoes" && semAnotacoes) || (tabela === "clientes" && semClientes)) {
    const e = new Error(`Could not find the table 'public.${tabela}'`);
    e.code = "PGRST205";
    throw e;
  }
}

export async function entrar() {}
export async function sair() { alert("Modo demonstração: não há login."); }
export function aoMudarSessao(cb) { setTimeout(() => cb(true), 0); }

export async function listar(tabela) {
  checar(tabela);
  const l = dados[tabela].map((x) => ({ ...x }));
  return tabela === "anotacoes" ? l.sort((a, b) => b.created_at.localeCompare(a.created_at)) : l;
}

export async function inserir(tabela, obj) {
  checar(tabela);
  const lista = (Array.isArray(obj) ? obj : [obj]).map((o) => ({ ...PADRAO[tabela](), ...o, id: novoId(), created_at: agora() }));
  dados[tabela].push(...lista);
  return Array.isArray(obj) ? lista.map((x) => ({ ...x })) : { ...lista[0] };
}

export async function atualizar(tabela, id, mudancas) {
  checar(tabela);
  Object.assign(dados[tabela].find((x) => x.id === id), mudancas);
}

export async function apagar(tabela, id) {
  checar(tabela);
  dados[tabela] = dados[tabela].filter((x) => x.id !== id);
}
