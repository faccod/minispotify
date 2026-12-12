# -*- coding: utf-8 -*-
"""Mantem a biblioteca do Mini Spotify em dia com as playlists do Spotify.

Como funciona (rodar 1x por dia):
  1. le as playlists do usuario (GET /me/playlists) — inclui as PRIVADAS
  2. compara o `snapshot_id` de cada uma com o ultimo estado salvo
     -> playlist que nao mudou NAO gera nenhuma chamada extra
  3. a que mudou: busca as faixas (GET /playlists/{id}/items) e faz o DIFF
  4. baixa SO as faixas novas (yt-dlp) em biblioteca/<playlist>/
  5. atualiza dados/biblioteca-meta.json + dados/spotify/*.json
  6. regenera dados/playlist.json (o manifesto que o app le)
  7. sobe as faixas novas no Release v1 (so o que falta)

Estado (tudo no repo, versionado):
  dados/spotify-playlists.json   indice + snapshot_id de cada playlist
  dados/spotify/<id>.json         metadata completa de cada playlist
  dados/biblioteca-meta.json      metadata de cada faixa (fonte do manifesto)
  dados/download-spotify.json     log de download (o que ja foi tentado)

    python scripts/sincronizar.py                # detecta + baixa + publica
    python scripts/sincronizar.py --detectar     # so o relatorio do que mudou
    python scripts/sincronizar.py --sem-baixar   # so atualiza o manifesto
    python scripts/sincronizar.py --limite 3     # testa com 3 faixas
    python scripts/sincronizar.py --forcar       # ignora o snapshot (revarre tudo)

⚠️ Regra de ouro: o `snapshot_id` so e atualizado DEPOIS que as faixas novas
foram baixadas com sucesso. Se o download falhar (YouTube bloqueou, rede),
a playlist fica pendente e a proxima rodada tenta de novo — nada se perde.
"""
import json
import urllib.request
import re
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import spotify_api as sa  # noqa: E402
import manifesto_meta as mm  # noqa: E402
import baixar_spotify as bs  # noqa: E402
import duracao_real as dr  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
SPOTIFY_DIR = RAIZ / "dados" / "spotify"
INDICE = RAIZ / "dados" / "spotify-playlists.json"
BIBLIOTECA = RAIZ / "biblioteca"
LOG = RAIZ / "dados" / "download-spotify.json"
ARQUIVO = RAIZ / "dados" / "arquivo.json"   # playlists arquivadas (fora da sync)
MINHAS = RAIZ / "dados" / "minhas-playlists.json"   # o que ele QUER (por link)
LOTE = RAIZ / "dados" / "lote-semana.json"   # os estudos da semana (velocidade + tema)


def playlists_sincronizaveis(token, incluir_todas=False):
    """So as playlists que ele escolheu (link que mandou).

    `dados/minhas-playlists.json` = lista do que a sync acompanha. Vazio ou
    ausente = todas da conta (comportamento antigo). Isso deixa ele
    TIRAR playlists do Spotify sem que a sync de 05:00 traga de volta.
    """
    pls = playlists_do_usuario(token, incluir_todas)
    try:
        doc = json.loads(MINHAS.read_text(encoding="utf-8"))
    except Exception:
        return pls
    itens = doc.get("playlists") or []
    if not itens:
        return pls
    ids = []
    for it in itens:
        pid = it.get("id") if isinstance(it, dict) else it
        if pid and pid not in ids:
            ids.append(pid)
    if not ids:
        return pls
    # as da conta primeiro; as de FORA da conta (link que ele mandou de uma
    # playlist que ele so segue) busca por id direto
    por_id = {p.get("id"): p for p in playlists_do_usuario(token, True)}
    for pid in ids:
        if pid in por_id:
            continue
        status, pl = sa.api_get("/playlists/%s" % pid, None, token=token)
        if status == 200:
            por_id[pid] = pl
            print("   [ok] playlist de fora da sua conta: %s" % (pl.get("name") or pid))
        else:
            print("   [aviso] playlist %s nao abriu (HTTP %s)" % (pid, status))
    return [por_id[pid] for pid in ids if pid in por_id]



def playlists_arquivadas():
    """Playlists que ele tirou do Spotify: continuam no app, param de sincronizar.

    "Arquivar" = o audio JA esta baixado (MP3 no Release), entao a playlist some
    do Spotify (limpa a conta, libera cota) e continua tocando no Mini Spotify
    sem gastar nada.
    """
    try:
        doc = json.loads(ARQUIVO.read_text(encoding="utf-8"))
    except Exception:
        return {}
    return doc.get("playlists") or {}



def log_carregar():
    if LOG.exists():
        try:
            return json.loads(LOG.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def lote_carregar():
    """O LOTE DA SEMANA: os estudos que ele mandou pra consumir na semana.

    `dados/lote-semana.json` = {semana, itens:[{id, trilha, tema, velocidade}]}.
    A velocidade (1.25 = 1,25x) e o tema vao para o manifesto -> o app mostra
    a "LISTA DA SEMANA" no topo da view Estudo e toca na velocidade pedida.
    """
    try:
        doc = json.loads(LOTE.read_text(encoding="utf-8"))
    except Exception:
        return {"semana": "", "itens": {}}
    itens = {}
    for it in doc.get("itens") or []:
        if isinstance(it, dict) and it.get("id"):
            itens[it["id"]] = it
    return {"semana": doc.get("semana") or "", "itens": itens}


def log_salvar(log):
    LOG.write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")


def indice_carregar():
    if INDICE.exists():
        try:
            return json.loads(INDICE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"playlists": []}


def playlists_do_usuario(token, incluir_todas=False):
    pls = sa.paginar("/me/playlists", {"limit": 50}, token=token)
    if incluir_todas:
        return pls
    status, me = sa.api_get("/me", token=token)
    meu_id = me.get("id") if status == 200 else None
    minhas = [p for p in pls if (p.get("owner") or {}).get("id") == meu_id]
    if not minhas and pls:
        # fallback: se o filtro nao achou nada, leva as 10 primeiras (evita
        # sincronizar ZERO playlists por causa de um campo que mudou)
        print("   [aviso] filtro por owner nao achou nada — usando as 10 primeiras")
        minhas = pls[:10]
    return minhas


UA_EMBED = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
             "(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36")


def itens_embed(pid):
    """Faixas pelo embed PUBLICO — funciona para playlist de outra pessoa.

    A API em Development Mode nao devolve `items` de playlist que ele nao e
    dono, e os endpoints antigos sao 403. O embed ainda traz a trackList.
    """
    try:
        url = "https://open.spotify.com/embed/playlist/%s" % pid
        req = urllib.request.Request(url, headers={"User-Agent": UA_EMBED})
        html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    except Exception:
        return []
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', html, re.S)
    if not m:
        return []
    try:
        dd = json.loads(m.group(1))
        ent = dd["props"]["pageProps"]["state"]["data"]["entity"]
    except Exception:
        return []
    # devolve o CRU do embed (title/subtitle/duration/coverArt): quem normaliza
    # e o itens_playlist(), que sabe ler os 2 formatos (API e embed)
    brutos = []
    for t in (ent.get("trackList") or []):
        vid = (t.get("uri") or "").split(":")[-1]
        if not vid:
            continue
        item = dict(t)
        item["id"] = vid
        brutos.append(item)
    return brutos


def itens_playlist(pid, token):
    """Lista as faixas de uma playlist.

    Fevereiro/2026: o endpoint antigo `GET /playlists/{id}/items` foi REMOVIDO
    (devolve 403 em Development Mode). A lista agora vem dentro do proprio
    objeto da playlist: `items.items[].item` (o `tracks` virou `items`).
    """
    status, doc = sa.api_get("/playlists/%s" % pid, None, token=token)
    if status != 200:
        raise RuntimeError("playlist %s -> %s: %s" % (pid, status, str(doc)[:160]))
    bloco = doc.get("items") or {}
    bruto = bloco.get("items") or []
    if not bruto:
        # playlist de OUTRA pessoa: a API nao devolve `items` e os endpoints
        # antigos sao 403 -> tenta o embed publico
        bruto = itens_embed(pid)
        if bruto:
            print("     [embed] %d faixas pela pagina publica (a API nao devolveu)" % len(bruto))
        else:
            raise RuntimeError("playlist %s sem faixas: a API nao devolveu items e o embed publico "
                               "nao trouxe nada (privada?)" % pid)
    total = bloco.get("total") or len(bruto)
    if total > len(bruto):
        print("     [aviso] a API devolveu %d de %d faixas (limite da resposta)" % (len(bruto), total))

    faixas = []
    for x in bruto:
        t = x.get("item") or x.get("track") or x
        if not t.get("id"):
            continue
        if t.get("type") == "episode":
            # podcast: em Development Mode o objeto vem sem `show`/publisher,
            # mas tem id, name e duration_ms — e o titulo basta pra achar no YouTube
            faixas.append({
                "id": t["id"],
                "titulo": t.get("name", ""),
                "artista": "Podcast",
                "duracao_ms": t.get("duration_ms") or 0,
                "capa": "",
                "album": "Podcast",
                "tipo": "episode",
            })
            continue
        alb = t.get("album") or {}
        capas = alb.get("images") or []
        # o embed PUBLICO usa "title"/"subtitle"/"duration"; a API usa
        # "name"/"artists"/"duration_ms" — normaliza os dois formatos
        if not capas:
            fontes = (t.get("coverArt") or {}).get("sources") or []
            capas = [{"url": fontes[0].get("url", "")}] if fontes else []
        artistas = t.get("artists") or []
        if not artistas and t.get("subtitle"):
            artistas = [{"name": t.get("subtitle", "")}]
        faixas.append({
            "id": t["id"],
            "titulo": t.get("name") or t.get("title", ""),
            "artista": ", ".join((a.get("name") or "") for a in artistas),
            "duracao_ms": t.get("duration_ms") or t.get("duration") or 0,
            "capa": (capas[0] or {}).get("url", "") if capas else "",
            "album": alb.get("name", ""),
            "tipo": "track",
        })
    return faixas


def documento_playlist(pl, faixas):
    capas = (pl.get("images") or [])
    return {
        "id": pl.get("id"),
        "nome": pl.get("name") or pl.get("id"),
        "capa": (capas[0] or {}).get("url", ""),
        "cores": {},
        "total": len(faixas),
        "duracao_total_ms": sum(f.get("duracao_ms") or 0 for f in faixas),
        "snapshot_id": pl.get("snapshot_id"),
        "owner": (pl.get("owner") or {}).get("id"),
        "publica": bool(pl.get("public")),
        "atualizado_em": time.strftime("%Y-%m-%d %H:%M"),
        "faixas": faixas,
    }


def baixar_faixas(faixas, pasta, log, limite=None):
    """Baixa as faixas novas. Devolve (ok, falhas)."""
    import yt_dlp
    ytdlp = bs.achar_ytdlp()
    pasta.mkdir(parents=True, exist_ok=True)
    ok, falhas = 0, []
    desistidas = []
    feitos = 0
    for f in faixas:
        if limite is not None and feitos >= limite:
            break
        nome = "%s - %s - %s.mp3" % (f["id"], bs.sanejar(f["artista"], 45), bs.sanejar(f["titulo"], 60))
        destino = pasta / nome
        existente = bs.achar_arquivo(pasta, nome, f["id"])
        if existente is not None:
            ok += 1
            feitos += 1
            continue
        consulta = ("%s - %s" % (f["artista"].split(",")[0], f["titulo"])) if f.get("artista") else f["titulo"]
        print("   [%s] %s" % (f["id"], f["titulo"][:48]))
        # YouTube bloqueia IP de datacenter (o CI cai nisso): tenta outro client
        tentativas = [(None, None),
                       ("tv", "youtube:player_client=tv"),
                       ("web_safari", "youtube:player_client=web_safari")]
        erro = None
        for rotulo, extra in tentativas:
            try:
                with yt_dlp.YoutubeDL({"quiet": True, "extract_flat": True,
                                       "no_warnings": True}) as ydl:
                    info = ydl.extract_info("ytsearch6:%s" % consulta, download=False)
                cands = [e for e in (info.get("entries") or []) if e]
                escolhido = bs.escolher(cands, f)
                if not escolhido:
                    raise RuntimeError("nenhum candidato")
                saida = bs.baixar(ytdlp, escolhido["id"], destino.with_suffix(""),
                                  extra=extra)
                if not saida:
                    raise RuntimeError("download falhou")
                log[f["id"]] = {"ok": True, "arquivo": nome, "video": escolhido["id"],
                                "titulo_video": escolhido.get("title", ""),
                                "client": rotulo or "padrao"}
                ok += 1
                feitos += 1
                print("       ok: %s%s" % (escolhido.get("title", "")[:46],
                                          " [%s]" % rotulo if rotulo else ""))
                break
            except Exception as e:
                erro = e
        else:
            # uma faixa que falha 1x nao pode travar a playlist pra sempre:
            # depois de 3 tentativas ela entra em "desistidas" e o snapshot avanca
            registro = log.get(f["id"], {}) or {}
            tentativas = int(registro.get("tentativas", 0)) + 1
            log[f["id"]] = {"erro": str(erro)[:160], "tentativas": tentativas}
            if tentativas >= 3:
                desistidas.append(f)
                print("       [3x] desistindo: %s" % f["titulo"][:40])
            else:
                falhas.append(f)
                print("       [falhou] %s" % str(erro)[:100])
        log_salvar(log)
    return ok, falhas, desistidas


def mesclar_trilhas(meta):
    """Junta as trilhas de ESTUDO no catalogo.

    Sem isso, o manifesto gerado no CI (que sai do catalogo, nao da pasta)
    apagaria as trilhas da view "Trilhas de estudo".

    ⚠️ 12/12/2026 — o dono: *"todos estudos antigos retirar, so deixar os que
    mandei hoje"*. Entao o app mostra **SO o LOTE ATUAL** (dados/lote-semana.json):
    o que nao esta no lote sai do catalogo (o audio continua no Release e na
    reserva — nada e apagado). A curadoria completa continua em
    dados/trilhas/*.json, entao da para trazer qualquer episode de volta
    colocando o id no lote.

    Se o lote NAO existir (ou vier vazio), o app nao fica sem nada: nesse caso
    entra tudo (comportamento antigo).
    """
    dir_trilhas = RAIZ / "dados" / "trilhas"
    n = 0
    if not dir_trilhas.exists():
        return 0
    lote = lote_carregar()
    itens_lote = lote["itens"] or {}

    # tira do catalogo os estudos que NAO estao no lote (so a trilha e da
    # semana que fica no app). O terco (origem "minha") nunca e tocado aqui.
    if itens_lote:
        for fid in list((meta.get("faixas") or {}).keys()):
            f = meta["faixas"].get(fid) or {}
            if f.get("origem") == "trilha" and fid not in itens_lote:
                meta["faixas"].pop(fid, None)

    for arq in sorted(dir_trilhas.glob("*.json")):
        try:
            pl = json.loads(arq.read_text(encoding="utf-8"))
        except Exception:
            continue
        pasta = pl.get("nome") or arq.stem
        for f in pl.get("faixas", []):
            # so o que esta no lote entra no app
            extra = itens_lote.get(f["id"])
            if itens_lote and not extra:
                continue
            nome_arq = f.get("arquivo") or ("%s - %s - %s.mp3" % (
                f["id"], bs.sanejar(f.get("artista", ""), 45), bs.sanejar(f.get("titulo", ""), 60)))
            local = RAIZ / "trilhas" / pasta / nome_arq
            # o que o app BAIXA e o do Pages (audio/) — o original de
            # 192 kbps fica so no disco. O "bytes" do catalogo tem que ser o do
            # arquivo servido, senao o app anuncia um tamanho que nao e o real.
            servido = RAIZ / "audio" / ("%s.mp3" % f["id"])
            dur_ms = f.get("duracao_ms") or 0
            if servido.exists():
                tamanho = servido.stat().st_size
                # o bitrate REAL do arquivo servido (o app mostra "mp3 48k").
                # Nao fixar 96: o acervo de estudo foi compactado pra 48 kbps
                # mono em 12/12/2026 (limite de 1 GB do GitHub Pages).
                bitrate = int(round(tamanho * 8.0 / dur_ms)) if dur_ms else 96
            else:
                tamanho = local.stat().st_size if local.exists() else 0
                bitrate = 192
            entrada = {
                "id": f["id"],
                "spotify_id": None,
                "assunto": f.get("assunto", "") or pl.get("assunto", ""),
                "pasta": pasta,
                "origem": "trilha",
                "ext": "mp3",
                "titulo": f.get("titulo", ""),
                "artista": f.get("artista", ""),
                "duracao": round((f.get("duracao_ms") or 0) / 1000, 1),
                "codec": "mp3", "canais": 2, "bitrate": bitrate,
                "bytes": tamanho,
                "arquivo_origem": "%s/%s" % (pasta, nome_arq),
                "playlist": "trilha:%s" % pasta,
                "playlist_nome": pasta,
                "capa": f.get("capa", ""),
                "playlist_capa": pl.get("capa", ""),
            }
            # LOTE DA SEMANA: velocidade pedida + tema + a marca da semana
            if extra:
                entrada["semana"] = lote["semana"]
                if extra.get("velocidade"):
                    entrada["velocidade"] = float(extra["velocidade"])
                if extra.get("tema"):
                    entrada["tema"] = extra["tema"]
            mm.upsert(meta, entrada)
            n += 1
    return n


def main():
    args = sys.argv[1:]
    so_detectar = "--detectar" in args
    sem_baixar = "--sem-baixar" in args
    sem_upload = "--sem-upload" in args
    forcar = "--forcar" in args
    incluir_todas = "--todas" in args
    limite = None
    for i, a in enumerate(args):
        if a == "--limite" and i + 1 < len(args):
            limite = int(args[i + 1])

    print("== sincronizacao Mini Spotify == %s" % time.strftime("%Y-%m-%d %H:%M"))
    token = sa.access_token()
    status, me = sa.api_get("/me", token=token)
    if status != 200:
        raise SystemExit("token invalido (/me -> %s): %s" % (status, str(me)[:200]))
    print("[OK] conta: %s (%s)" % (me.get("display_name") or me.get("id"), me.get("product")))

    pls = playlists_sincronizaveis(token, incluir_todas)
    print("[OK] %d playlists na conta" % len(pls))

    indice = indice_carregar()
    estado = {p["id"]: p for p in indice.get("playlists", [])}
    meta = mm.carregar()
    log = log_carregar()
    SPOTIFY_DIR.mkdir(parents=True, exist_ok=True)

    mudou = []
    novas_total = 0
    baixadas_total = 0
    pendentes = []

    # playlists ARQUIVADAS: ficam no app, mas nao entram mais na sync
    arq = playlists_arquivadas()
    arq_nomes = set(arq.keys())
    arq_ids = set(v.get('id') for v in arq.values()
                    if isinstance(v, dict) and v.get('id'))
    if arq:
        print("  arquivadas (fora da sync): %s" % ", ".join(sorted(arq_nomes)))

    for pl in pls:
        nome_pl = pl.get("name") or ""
        if nome_pl in arq_nomes or pl.get('id') in arq_ids:
            print("  = %-38s ARQUIVADA (nao sincroniza)" % nome_pl[:38])
            continue
        pid = pl["id"]
        ant = estado.get(pid) or {}
        snap = pl.get("snapshot_id")
        mesmo = (not forcar and ant.get("snapshot_id") and ant.get("snapshot_id") == snap)
        if mesmo and not so_detectar:
            print("  = %-38s sem mudanca" % (pl.get("name", "")[:38]))
            continue

        faixas = itens_playlist(pid, token)
        doc = documento_playlist(pl, faixas)
        antigas = ant.get("ids") or []
        ids_antigos = set(antigas)
        novas = [f for f in faixas if f["id"] not in ids_antigos]
        removidas = ids_antigos - set(f["id"] for f in faixas)

        print("  ~ %-38s %3d faixas | +%d novas | -%d removidas" % (
            pl.get("name", "")[:38], len(faixas), len(novas), len(removidas)))
        if not novas and not removidas and not forcar:
            doc["ids"] = [f["id"] for f in faixas]
            estado[pid] = doc
            (SPOTIFY_DIR / ("%s.json" % pid)).write_text(
                json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
            continue

        mudou.append(pl.get("name"))
        novas_total += len(novas)

        pasta = BIBLIOTECA / bs.sanejar(pl.get("name") or pid, 60)
        if novas and not (so_detectar or sem_baixar):
            ok, falhas, desistidas = baixar_faixas(novas, pasta, log, limite=limite)
            baixadas_total += ok
            if desistidas:
                print("     desistidas (3 tentativas): %d" % len(desistidas))
            if falhas:
                pendentes.append((pl.get("name"), [f["id"] for f in falhas]))
                print("     pendentes: %d (a proxima rodada tenta de novo)" % len(falhas))
        elif novas:
            print("     (detectado: %d novas — nao baixado)" % len(novas))

        # meta: entra o que tem arquivo, sai o que saiu da playlist
        for f in faixas:
            nome = "%s - %s - %s.mp3" % (f["id"], bs.sanejar(f["artista"], 45), bs.sanejar(f["titulo"], 60))
            arq = bs.achar_arquivo(pasta, nome, f["id"])
            nome_real = arq.name if arq is not None else nome
            # a duracao do Spotify e a do EPISODIO (as vezes um corte). O que
            # toca no app e o arquivo completo -> a duracao tem que ser a do
            # arquivo, senao o tempo na tela mente (o terco era 19:06 no
            # manifesto e tocava 21:21).
            dur = round((f.get("duracao_ms") or 0) / 1000, 1)
            real = dr.duracao_real(f["id"])
            if real:
                dur = real
            entrada = {
                "id": f["id"],
                "spotify_id": f["id"],
                "pasta": pasta.name,
                "origem": "minha",
                "ext": "mp3",
                "titulo": f["titulo"],
                "artista": f["artista"],
                "duracao": dur,
                "codec": "mp3", "canais": 2, "bitrate": 192,  # kbps (o app mostra "192k")
                "bytes": arq.stat().st_size if arq is not None else 0,
                "arquivo_origem": "%s/%s" % (pasta.name, nome_real),
                "playlist": "minha:%s" % pasta.name,
                "playlist_nome": pl.get("name"),
                "capa": f.get("capa", ""),
                "playlist_capa": doc.get("capa", ""),
                "album": f.get("album", ""),
            }
            mm.upsert(meta, entrada)
        for rid in removidas:
            # nunca remove faixa de playlist arquivada
            if (meta.get('faixas', {}).get(rid) or {}).get('playlist_nome') in arq_nomes:
                continue
            mm.remover(meta, [rid])

        # so grava o snapshot se nao sobrou pendencia desta playlist
        # (e NUNCA no modo --detectar: se marcar como "ja visto" sem baixar,
        #  a proxima rodada nem tenta mais -> as faixas nunca seriam baixadas)
        if so_detectar:
            print("     (somente leitura: snapshot nao advancing)")
        elif not any(p[0] == pl.get("name") for p in pendentes):
            doc["ids"] = [f["id"] for f in faixas]
            estado[pid] = doc
            (SPOTIFY_DIR / ("%s.json" % pid)).write_text(
                json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")

    # indice
    indice["playlists"] = [
        {"id": p["id"], "nome": p.get("nome"), "capa": p.get("capa"),
         "total": p.get("total"), "cores": p.get("cores", {}),
         "duracao_total_ms": p.get("duracao_total_ms"), "snapshot_id": p.get("snapshot_id")}
        for p in sorted(estado.values(), key=lambda x: (x.get("nome") or "").lower())
    ]
    INDICE.write_text(json.dumps(indice, ensure_ascii=False, indent=1), encoding="utf-8")

    mm.salvar(meta)
    n_trilhas = mesclar_trilhas(meta)
    mm.salvar(meta)
    if n_trilhas:
        print("[OK] %d faixas de trilha de estudo no catalogo" % n_trilhas)
    # o que da pra tocar = o que ta no Release + o que baixou agora nesta maquina
    disp = mm.disponiveis_release() | mm.disponiveis_locais() | mm.disponiveis_audio()
    doc = mm.gerar_manifesto(meta, disponiveis=disp)
    print("")
    print("manifesto: %d faixas | %d playlists | %.1f h (catalogo: %d)" % (
        doc["total"], len(doc["playlists"]), doc["duracao_total_seg"] / 3600,
        len(meta.get("faixas") or {})))

    if so_detectar or sem_baixar:
        print("modo leitura — nada foi baixado nem publicado")
        return

    if baixadas_total and not sem_upload:
        print("")
        print("== subindo %d faixas novas no Release ==" % baixadas_total)
        r = subprocess.run([sys.executable, str(RAIZ / "scripts" / "subir_audio.py")],
                           capture_output=True, text=True)
        print(r.stdout[-2000:] if r.stdout else "")
        if r.returncode != 0:
            print("[ERRO] upload falhou: %s" % (r.stderr or "")[-300:])
        # depois do upload o Release e a verdade: refaz o manifesto
        disp = mm.disponiveis_release() | mm.disponiveis_locais() | mm.disponiveis_audio()
        doc = mm.gerar_manifesto(meta, disponiveis=disp)
        print("manifesto final: %d faixas" % doc["total"])

    print("")
    print("RESUMO: %d playlists mudaram | %d faixas novas | %d baixadas | %d pendentes" % (
        len(mudou), novas_total, baixadas_total, sum(len(p[1]) for p in pendentes)))
    for nome, ids in pendentes:
        print("   pendente: %s (%d faixas)" % (nome, len(ids)))


if __name__ == "__main__":
    main()
