// Roteiro de coleta dos jogadores no tracker.gg. Quem roda é jogadores/atualizar.py ("Atualizar jogadores.bat" ou /atualizarsmite).
// Não roda sozinho: é executado dentro de uma página aberta do tracker.gg (Playwright), que já tem a sessão do site.
// Abra um endereço da própria API (ex.: https://api.tracker.gg/api/v2/smite2/standard/profile/steam/<id>) e espere o Cloudflare liberar:
// a página normal do tracker.gg tem anúncio que redireciona e derruba a aba no meio da coleta. Inicie sem esperar o fim e confira em chamadas curtas.
// Busca, para cada perfil de jogadores/lista.txt, o perfil, o histórico de SR e todas as partidas ranqueadas de Conquest
// desde LIMITE, página por página (25 partidas cada), com pausa entre os pedidos. Devolve o objeto que vira jogadores/dados.js.
async function coletarJogadores(ids, LIMITE, TEMPORADA = 3) {
  const B = "https://api.tracker.gg/api/v2/smite2/standard/";
  const espera = ms => new Promise(o => setTimeout(o, ms));
  const pegar = async u => {
    for (;;) {
      const r = await fetch(B + u, { credentials: "include" });
      if (r.status === 429) { await espera(20000); continue; } // pediu calma: espera e tenta de novo
      if (!r.ok) throw new Error(u + " respondeu " + r.status);
      return (await r.json()).data;
    }
  };
  const v = (s, k) => s.stats?.[k]?.value ?? null;
  const compacta = m => ({
    id: m.attributes.id, quando: m.metadata.timestamp, duracao: m.metadata.duration, vencedor: m.metadata.winningTeamId, regiao: m.metadata.regionName,
    jogadores: m.segments.filter(s => s.type === "overview").map(s => {
      const md = s.metadata, pid = s.attributes.platformUserIdentifier, nosso = ids.includes(pid);
      const base = {
        nome: md.platformUserHandle, id: pid, plataforma: s.attributes.platformSlug, time: md.teamId, grupo: md.partyId, caiu: md.isDisconnected,
        deus: md.godName, funcao: md.playedRole?.name ?? null, funcaoSorteada: md.assignedRole?.name ?? null,
        itens: (md.items || []).map(i => nosso ? { pos: i.position, nome: i.name, tipo: i.equipmentType } : i.name),
        k: v(s, "kills"), d: v(s, "deaths"), a: v(s, "assists"), ouro: v(s, "goldEarned"), dano: v(s, "damage"), mitigado: v(s, "damageMitigated"),
        sr: v(s, "skillRating"), srAntes: v(s, "prematchSkillRating"), srMudou: v(s, "skillRatingDelta"), rank: s.stats?.skillRating?.metadata?.name ?? null,
      };
      if (!nosso) return base;
      return { ...base, xp: v(s, "xpEarned"), recebido: v(s, "damageTaken"), danoTorre: v(s, "structureDamage"), danoMinion: v(s, "minionDamage"), danoJungle: v(s, "npcDamage"),
        curaAliados: v(s, "allyHealing"), autoCura: v(s, "selfHealing"), wards: v(s, "wardsPlaced"), torres: v(s, "towerKills"), fenix: v(s, "phoenixKills"), titan: v(s, "titanKills"),
        ouroMin: v(s, "goldPerMinute"), danoMin: v(s, "damagePerMinute"), tempo: v(s, "timePlayed") };
    }),
    times: Object.fromEntries(m.segments.filter(s => s.type === "team").map(s => [s.attributes.teamId, Object.fromEntries(Object.entries(s.stats).map(([k, x]) => [k, x.value]))])),
  });
  const saida = { buscadoEm: new Date().toISOString(), fonte: `tracker.gg (Ranked Conquest, temporada ${TEMPORADA})`, desde: LIMITE.slice(0, 10), jogadores: [] };
  for (const id of ids) {
    const p = await pegar(`profile/steam/${id}`);
    await espera(1500);
    const sr = await pegar(`profile/steam/${id}/stats/gamemode/skillRating?gamemode=conquest-ranked&season=${TEMPORADA}`).catch(() => null);
    const partidas = new Map();
    for (let next = 0; ;) {
      await espera(1500);
      const d = await pegar(`matches/steam/${id}?gamemode=conquest-ranked&season=${TEMPORADA}${next ? "&next=" + next : ""}`);
      const ms = d.matches || [];
      for (const m of ms) if (m.metadata.timestamp >= LIMITE) partidas.set(m.attributes.id, compacta(m));
      next = d.metadata?.next;
      if (next == null || !ms.length || ms.at(-1).metadata.timestamp < LIMITE) break;
    }
    saida.jogadores.push({
      id, plataforma: "steam", nome: p.platformInfo.platformUserHandle, avatar: p.platformInfo.avatarUrl, nivel: p.metadata.playerLevel,
      link: `https://tracker.gg/smite2/profile/steam/${id}/overview?gamemode=conquest-ranked&season=${TEMPORADA}`,
      historicoSR: (sr?.history?.data || []).map(([dia, h]) => ({ dia: dia.slice(0, 10), rank: h.value?.[0], sr: h.value?.[1] })),
      partidas: [...partidas.values()],
    });
    await espera(2500);
  }
  return saida;
}
