# Atualiza a aba Jogadores sem precisar do Claude: dê dois cliques em "Atualizar jogadores.bat".
# Abre o Chrome (patchright) no smitesource.com, espera o Cloudflare liberar,
# roda coletar.js para cada perfil de lista.txt, grava dados.js e sobe só esse arquivo no git.
import json, os, re, shutil, subprocess, sys, time
from patchright.sync_api import sync_playwright

DESDE = "2026-09-13T00:00:00"   # início da coleta (temporada 3)
SPLIT = "s0-4"                  # split no SmiteSource ("Season 0 Split 4"); muda quando começar outro
# Troca de nome de item, se algum dia o SmiteSource usar um nome diferente da wiki: {"nome no SmiteSource": "nome na wiki"}.
NOMES = {}
AQUI = os.path.dirname(os.path.abspath(__file__))
GUARDA = os.path.join(os.environ["LOCALAPPDATA"], "smite-jogadores")  # perfil do navegador e backup, fora do git
os.makedirs(GUARDA, exist_ok=True)

ids = re.findall(r"steam/(\d+)", open(os.path.join(AQUI, "lista.txt"), encoding="utf-8").read())
fn = open(os.path.join(AQUI, "coletar.js"), encoding="utf-8").read()
print(f"Coletando {len(ids)} jogadores. Não feche a janela do Chrome.", flush=True)

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(os.path.join(GUARDA, "perfil"), channel="chrome", headless=False, no_viewport=True)
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.goto("https://smitesource.com/about")
    for _ in range(90):
        try:
            if page.evaluate("fetch('/rpc/items/getAll?data=%7B%7D', {headers: {'x-smitesource-client': '1'}}).then(r => r.ok)"):
                break
        except Exception:
            pass
        time.sleep(2)
    else:
        sys.exit("O Cloudflare não liberou em 3 minutos. Tente de novo (se aparecer uma caixa de verificação, clique nela).")
    novo = page.evaluate("async ([ids, lim, s, n]) => { " + fn + "\n return await coletarJogadores(ids, lim, s, n); }", [ids, DESDE, SPLIT, NOMES])
    ctx.close()

destino = os.path.join(AQUI, "dados.js")
antes = {}
if os.path.exists(destino):
    shutil.copy(destino, os.path.join(GUARDA, "dados-anterior.js"))
    txt = open(destino, encoding="utf-8").read()
    try:
        antes = {j["id"]: len(j["partidas"]) for j in json.loads(txt[txt.index("{"):].rstrip().rstrip(";"))["jogadores"]}
    except Exception:
        pass

with open(destino, "w", encoding="utf-8") as f:
    f.write(f'// Gerado a partir do SmiteSource em {novo["buscadoEm"]}. Para atualizar, dê dois cliques em "Atualizar jogadores.bat".\n')
    f.write("window.JOGADORES = " + json.dumps(novo, ensure_ascii=False, separators=(",", ":")) + ";\n")

print("\nPartidas (antes -> agora):")
for j in novo["jogadores"]:
    print(f'  {j["nome"]}: {antes.get(j["id"], "-")} -> {len(j["partidas"])}')

if "--sem-git" not in sys.argv:
    git = lambda *a: subprocess.run(["git", *a], cwd=AQUI, capture_output=True, text=True)
    git("add", "dados.js")
    if git("diff", "--cached", "--quiet").returncode == 0:
        print("\nNada novo para subir no git.")
    else:
        dia = time.strftime("%d/%m")
        c = git("commit", "-m", f"Smite: jogadores atualizados (SmiteSource, {dia})")
        r = git("push")
        print("\nSubiu no git." if r.returncode == 0 else "\nNão consegui subir no git:\n" + (c.stderr + r.stderr))
print("\nPronto. Recarregue a página (F5).")
