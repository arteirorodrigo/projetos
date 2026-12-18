# Builds SMITE 2

Programa pessoal para consultar as builds recentes de cada deus do SMITE 2.

## Como abrir
Dê dois cliques em `index.html`. Na primeira vez, ele baixa os itens e os deuses da wiki do SMITE 2 (precisa de internet). Depois disso, atualiza sozinho a cada 3 dias. Também dá para atualizar pelo botão **Atualizar dados**, por exemplo quando sair um patch.

## Uso
- **Achar o deus:** comece a digitar em qualquer lugar da tela e aperte Enter para abrir o primeiro resultado. Também dá para filtrar por função, dano, ataque e panteão, marcar deuses como favoritos e ver os últimos que você abriu.
- **Builds mais usadas:** no topo da página do deus ficam as 3 que mais se repetiram entre as builds recentes (no Master+, as últimas 50 de Master e as 50 de Demigod juntas): mesmo starter e mesmos itens, em qualquer ordem (starter evoluído conta como o básico; relíquia e curio não contam). Os filtros valem para elas também.
- **Ver builds recentes:** a página do deus mostra as últimas builds de ranked Conquest, com filtro de rota, rank e resultado. Ligue o botão **Aspect** para ver só as que usaram o aspecto do deus. Os itens aparecem como estavam no fim da partida, não na ordem de compra.
- **Backup:** os favoritos ficam salvos só neste navegador. Use **Backup** de vez em quando para guardar um arquivo, e **Restaurar** para recuperar. Builds e partidas registradas na versão antiga não aparecem mais, mas continuam guardadas e entram no arquivo.
- **Jogadores:** a aba **Jogadores** mostra os perfis da lista em `jogadores/lista.txt`: rank e SR, vitórias, KDA, rotas, deuses, com quem joga junto e as últimas partidas com a build. A seção **Análise** de cada jogador mostra vitórias por número de mortes, SR por mês, deuses que deram e tiraram SR (a partir de 5 partidas) e vitórias por situação: sozinho ou com amigos, horário, depois de 2 derrotas seguidas e troca de rota. É calculada na hora, então acompanha cada atualização. Os dados vêm do tracker.gg e ficam em `jogadores/dados.js`; não atualizam sozinhos. Para atualizar, dê dois cliques em `Atualizar jogadores.bat` (ou digite `/atualizarsmite` no Claude): ele abre o Chrome, coleta, grava e sobe no git. Precisa do Python com patchright. Para mudar a lista, edite `jogadores/lista.txt`.
- **Imagens:** ficam na pasta `imagens`. Quando sair um deus ou item novo, dê dois cliques em `Baixar imagens.bat` para trazer as que faltam (precisa do Node.js). Enquanto isso, o programa mostra a imagem direto da wiki.

Os dados de itens e deuses vêm da [wiki do SMITE 2](https://wiki.smite2.com), sob a licença CC BY-NC-SA 3.0, e são só para uso pessoal. As builds recentes e as taxas de vitória vêm da API do [SMITEBrain](https://smitebrain.com) (Statistics by smitebrain, CC BY 4.0), que está em beta e pode mudar.
