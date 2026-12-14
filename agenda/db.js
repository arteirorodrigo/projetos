// Acesso ao Supabase. db-demo.js tem as mesmas funções, com dados de exemplo.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, LOGIN_DOMAIN } from "./config.js?v=20261214b";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function ok(promise) {
  const { data, error } = await promise;
  if (error) {
    const e = new Error(error.message);
    e.code = error.code;
    throw e;
  }
  return data;
}

export async function entrar(usuario, senha) {
  const u = usuario.trim().toLowerCase();
  const email = u.includes("@") ? u : `${u}@${LOGIN_DOMAIN}`;
  await ok(sb.auth.signInWithPassword({ email, password: senha }));
}

export async function sair() { await sb.auth.signOut(); }

export function aoMudarSessao(cb) {
  sb.auth.onAuthStateChange((evento, sessao) => {
    if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(evento)) cb(!!sessao);
  });
}

export const listar = (tabela) =>
  ok(sb.from(tabela).select("*").order("created_at", { ascending: tabela !== "anotacoes" }));

export async function inserir(tabela, obj) {
  const q = sb.from(tabela).insert(obj).select();
  return Array.isArray(obj) ? ok(q) : ok(q.single());
}

export const atualizar = (tabela, id, mudancas) => ok(sb.from(tabela).update(mudancas).eq("id", id));
export const apagar = (tabela, id) => ok(sb.from(tabela).delete().eq("id", id));
