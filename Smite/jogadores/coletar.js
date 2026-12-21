// Roteiro de coleta dos jogadores no SmiteSource. Quem roda é jogadores/atualizar.py ("Atualizar jogadores.bat" ou /atualizarsmite).
// Não roda sozinho: é executado dentro de uma página aberta do smitesource.com (patchright), que já passou pelo Cloudflare.
// Usa a API interna do site (/rpc/...), que só responde com o cabeçalho x-smitesource-client.
// Para cada ID Steam de jogadores/lista.txt: acha o perfil, depois busca todas as partidas ranqueadas de Conquest
// do split desde LIMITE, página por página (25 cada), com pausa entre os pedidos. Devolve o objeto que vira jogadores/dados.js,
// no mesmo formato de antes (quando vinha do tracker.gg), para a página não precisar mudar.
async function coletarJogadores(ids, LIMITE, SPLIT, NOMES = {}) {
  const H = { "x-smitesource-client": "1" };
  const espera = ms => new Promise(o => setTimeout(o, ms));
  const pedir = async (proc, input, post) => {
    for (let tent = 0; ; tent++) {
      const r = post
        ? await fetch("/rpc/" + proc, { method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ json: input }) })
        : await fetch("/rpc/" + proc + "?data=" + encodeURIComponent(JSON.stringify({ json: input })), { headers: H });
      if ((r.status === 429 || r.status >= 500) && tent < 5) { await espera(20000); continue; } // pediu calma ou falhou: espera e tenta de novo
      if (!r.ok) throw new Error(proc + " respondeu " + r.status);
      return (await r.json()).json;
    }
  };
  const TIPO = { Starter: "starter", Relic: "relic", Curio: "curio", Talent: "talent", Items: "item" };
  const idDe = p => p.preferredRoute?.platformId ?? p.hirezPlayerUuid;
  const nomeItem = (mapa, m) => { const n = mapa[m]?.name ?? null; return n && (NOMES[n] || n); };
  const porMin = (v, s) => v != null && s ? v / (s / 60) : null;
  const ROTA = { Mid: "Middle" }; // o tracker.gg chamava de Middle; mantém igual para a página
  const compacta = (m, mapa, deuses, dono, nomeDono) => {
    const time = t => (t === 1 ? "order" : "chaos");
    let todos = [...(m.team1Players || []), ...(m.team2Players || [])];
    if (!todos.some(s => s.hirezPlayerUuid === m.hirezPlayerUuid)) todos.push({ ...m, displayName: nomeDono, preferredRoute: { platform: "steam", platformId: dono } }); // sem detalhes do time: fica pelo menos o dono do perfil
    // partySessionId vem preenchido até para quem joga sozinho: só conta como grupo quando dois do mesmo time têm o mesmo.
    const contagem = {};
    for (const s of todos) if (s.partySessionId) contagem[s.teamId + s.partySessionId] = (contagem[s.teamId + s.partySessionId] || 0) + 1;
    return {
      id: m.hirezMatchId, quando: m.startTimestamp, duracao: m.durationSeconds, vencedor: time(m.winningTeam), regiao: null,
      jogadores: todos.map(s => {
        const pid = idDe(s), nosso = ids.includes(pid);
        const loadout = s.loadout || [];
        const itens = loadout.filter(l => l.slotCategory !== "Talent" || s.aspectName).map((l, i) => {
          const nome = l.slotCategory === "Talent" ? s.aspectName : nomeItem(mapa, l.itemMasterId);
          return nosso ? { pos: i + 1, nome, tipo: TIPO[l.slotCategory] || l.slotCategory.toLowerCase() } : nome;
        }).filter(x => (nosso ? x.nome : x));
        const base = {
          nome: s.displayName ?? s.personDisplayName ?? null, id: pid, plataforma: s.preferredRoute?.platform ?? null, time: time(s.teamId),
          grupo: s.partySessionId && contagem[s.teamId + s.partySessionId] > 1 ? s.partySessionId : null, caiu: s.quitStatus && s.quitStatus !== "none" ? true : false,
          deus: deuses[s.godMasterId]?.name ?? s.godName, funcao: ROTA[s.playedRole] ?? s.playedRole ?? null, funcaoSorteada: ROTA[s.assignedRole] ?? s.assignedRole ?? null, itens,
          k: s.kills, d: s.deaths, a: s.assists, ouro: s.totalGoldEarned, dano: s.totalDamage, mitigado: s.totalDamageMitigated,
          sr: s.finishingSr ?? null, srAntes: s.startingSr ?? null, srMudou: s.finishingSr != null && s.startingSr != null ? s.finishingSr - s.startingSr : null, rank: null,
        };
        if (!nosso) return base;
        const seg = (s.hirezPlayerUuid === m.hirezPlayerUuid ? m.playerDurationSeconds : s.playerDurationSeconds) ?? m.durationSeconds;
        return { ...base, aspecto: s.aspectName ?? null, xp: s.totalXpEarned, recebido: s.totalDamageTaken, danoTorre: s.totalStructureDamage, danoMinion: s.totalMinionDamage, danoJungle: s.totalNpcDamage,
          curaAliados: s.totalAllyHealing, autoCura: s.totalSelfHealing, wards: s.totalWardsPlaced, torres: s.towerKills, fenix: s.phoenixKills, titan: s.titanKills,
          ouroMin: porMin(s.totalGoldEarned, seg), danoMin: porMin(s.totalDamage, seg), tempo: seg };
      }),
      times: {
        order: { bans: m.team1Bans || [], furia: m.team1GoldFuryKills ?? null, gigante: m.team1FireGiantKills ?? null },
        chaos: { bans: m.team2Bans || [], furia: m.team2GoldFuryKills ?? null, gigante: m.team2FireGiantKills ?? null },
      },
      patch: m.patchLabel ?? null, rendicao: m.surrender && m.surrender !== "Normal" ? m.surrender : null,
    };
  };
  // Nota do SmiteSource (SmiteSource Score): geral, no lobby, por rota e por deus, e a posição de cada estatística no ranking do split.
  // Vem pronta do site; a base é a deles (as últimas 100 partidas na nota, o split inteiro no ranking), não o período de "desde".
  const notasSmiteSource = async U => {
    await espera(1200);
    const sc = await pedir("matches/getSmiteSourceScore", { playerUuid: U, split: SPLIT, variant: "v6", breakdown: "season-god-aspect" }).catch(() => null);
    await espera(1200);
    const lb = await pedir("matches/getPlayerScores", { playerUuid: U, split: SPLIT }).catch(() => null);
    await espera(1200);
    const rk = await pedir("leaderboards/getPlayerStatRanks", { playerUuid: U, period: "split" }).catch(() => null);
    if (!sc?.overall && !rk?.stats) return null;
    const areas = cs => (cs || []).map(c => ({ chave: c.key, conceito: c.grade, pct: c.pct }));
    const lobbyRota = Object.fromEntries((lb?.available ? lb.perRole : []).map(r => [r.role, r]));
    return {
      partidas: sc?.overall?.games ?? null, vitorias: sc?.overall?.winRate ?? null,
      geral: sc?.overall ? { nota: sc.overall.score, conceito: sc.overall.grade, topo: sc.overall.percentile, areas: areas(sc.overall.components) } : null,
      lobby: lb?.available ? { nota: lb.lobby?.score, conceito: lb.lobby?.grade, topo: lb.lobby?.topPct, srMedio: lb.avgLobbySr ?? null, partidas: lb.games } : null,
      rotas: (sc?.perRole || []).map(r => ({
        rota: ROTA[r.role] ?? r.role, partidas: r.games, vitorias: r.winRate, nota: r.score, conceito: r.grade, topo: r.percentile, areas: areas(r.components),
        lobby: lobbyRota[r.role] ? { nota: lobbyRota[r.role].lobbyScore, conceito: lobbyRota[r.role].grade, topo: lobbyRota[r.role].topPct, partidas: lobbyRota[r.role].games } : null,
      })),
      deuses: (sc?.perGod || []).map(g => ({ deus: g.godName, aspecto: g.isAspect ? g.aspectName : null, partidas: g.games, vitorias: g.winRate, nota: g.score, conceito: g.grade, topo: g.percentile })),
      ranking: rk?.stats ? { ate: rk.throughDay, partidas: rk.games, tier: rk.tier, jogadores: rk.overallCount, noTier: rk.tierCount,
        stats: rk.stats.map(x => ({ metrica: x.metric, valor: x.value, geral: x.overall, noTier: x.withinRank })) } : null,
    };
  };
  const saida = { buscadoEm: new Date().toISOString(), fonte: "SmiteSource (Ranked Conquest)", desde: LIMITE.slice(0, 10), split: SPLIT, jogadores: [] };
  for (const id of ids) {
    const achados = await pedir("matches/lookupPlayerLocal", { query: id }, true);
    const perfil = achados.find(p => p.platforms?.some(x => x.portalUserId === id)) || achados[0];
    if (!perfil) throw new Error("não achei o perfil " + id + " no SmiteSource");
    await espera(1200);
    const steam = await pedir("matches/lookupPlayerSteamProfiles", { steamIds: [id] }, true).catch(() => []);
    const partidas = new Map();
    for (let pag = 1; ; pag++) {
      await espera(1200);
      const d = await pedir("matches/getPlayerMatches", { playerUuid: perfil.playerUuid, mode: "ranked_conquest", split: SPLIT, page: pag, pageSize: 25, includeTeamDetails: true, includeBreakdowns: true }); // sem includeBreakdowns, ouro, dano etc. vêm 0
      const ms = d.matches || [], mapa = d.assetMaps?.itemMetaByMasterId || {}, deuses = d.assetMaps?.godMetaByMasterId || {};
      for (const m of ms) if (m.startTimestamp >= LIMITE) partidas.set(m.hirezMatchId, compacta(m, mapa, deuses, id, perfil.displayName));
      if (!d.hasMore || !ms.length || ms.at(-1).startTimestamp < LIMITE || pag > 200) break;
    }
    const lista = [...partidas.values()].sort((a, b) => b.quando.localeCompare(a.quando));
    // O rank (nome do tier) só vem no perfil, valendo para o SR mais recente: vai na partida mais nova.
    const eu = lista[0]?.jogadores.find(x => x.id === id);
    if (eu && perfil.rankTier && eu.sr === perfil.sr) eu.rank = perfil.rankTier;
    // Histórico de SR por dia: o SR do fim da última partida de cada dia (mais novo primeiro).
    const dias = new Map();
    for (const p of lista) { const e = p.jogadores.find(x => x.id === id); const dia = p.quando.slice(0, 10); if (e?.sr != null && !dias.has(dia)) dias.set(dia, e.sr); }
    saida.jogadores.push({
      id, plataforma: "steam", nome: perfil.displayName, avatar: steam[0]?.avatarUrl ?? perfil.avatarUrl ?? null, nivel: null,
      rank: perfil.rankTier ?? null, sr: perfil.sr ?? null,
      link: `https://smitesource.com/player/${perfil.playerUuid}`,
      historicoSR: [...dias].map(([dia, sr]) => ({ dia, rank: null, sr })),
      partidas: lista,
      smitesource: await notasSmiteSource(perfil.playerUuid),
    });
    await espera(2000);
  }
  return saida;
}
