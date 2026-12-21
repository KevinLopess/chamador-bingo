"""
Gera os áudios do chamador em static/audio/ para o site funcionar sem
servidor (por exemplo, no GitHub Pages), com a voz neural pt-BR.

Rode de novo sempre que mudar static/frases.json:

    python gerar_audios.py

Só as frases novas são baixadas: o que já existe em static/audio/ ou em
cache_audio/ é reaproveitado. Arquivos que não são mais usados são apagados.
"""
import asyncio
import hashlib
import json
import shutil
import sys

import edge_tts

from server import CACHE, STATIC, VOZES_PADRAO

AUDIO = STATIC / "audio"
TAXA = "+0%"  # a velocidade é ajustada no navegador (playbackRate)
LETRAS = ["B", "I", "N", "G", "O"]
SIMULTANEOS = 4
TENTATIVAS = 3


def frase(n, modo, estilo, apelidos, txt):
    """Mesma regra da função frase() de static/app.js: mude as duas juntas."""
    partes = []
    apelido = txt["apelidos"].get(str(n))
    if apelidos and apelido and not (n in txt["so_no_fim"] and n != modo):
        partes.append(apelido)
    if modo == 75 and estilo != "simples":
        partes.append(f'{txt["letras"][LETRAS[(n - 1) // 15]]}...')
    partes.append(f"{n}.")
    if estilo == "repetir" and n >= 10:
        partes.append(", ".join(str(n)) + ".")
    return " ".join(partes)


def todas_as_frases(txt):
    frases = set(txt["frases"].values())
    for modo in (75, 90):
        for estilo in ("letra", "repetir", "simples"):
            for apelidos in (True, False):
                for n in range(1, modo + 1):
                    frases.add(frase(n, modo, estilo, apelidos, txt))
    return sorted(frases)


async def vozes_disponiveis():
    """Vozes pt-BR oferecidas hoje pelo serviço (ou a lista padrão do server.py)."""
    try:
        todas = await asyncio.wait_for(edge_tts.list_voices(), timeout=15)
        lista = [
            {
                "id": v["ShortName"],
                "nome": v["ShortName"].replace("pt-BR-", "").replace("MultilingualNeural", "").replace("Neural", ""),
                "genero": "Feminina" if v.get("Gender") == "Female" else "Masculina",
            }
            for v in todas
            if v.get("Locale") == "pt-BR"
        ]
        if lista:
            return lista
    except Exception as e:
        print(f"Não consegui listar as vozes online ({e}); usando a lista padrão.")
    return VOZES_PADRAO


def nome_arquivo(voz, texto):
    # Mesma chave do cache do server.py, para aproveitar o que já foi baixado
    return hashlib.sha1(f"{voz}|{TAXA}|{texto}".encode("utf-8")).hexdigest() + ".mp3"


async def gerar(voz, texto, destino, sem, progresso):
    async with sem:
        if not destino.exists():
            cache = CACHE / destino.name
            if cache.exists() and cache.stat().st_size > 0:
                shutil.copyfile(cache, destino)
            else:
                tmp = destino.with_suffix(".part")
                for tentativa in range(1, TENTATIVAS + 1):
                    try:
                        await asyncio.wait_for(edge_tts.Communicate(texto, voz, rate=TAXA).save(str(tmp)), timeout=30)
                        if tmp.stat().st_size == 0:
                            raise RuntimeError("áudio vazio")
                        tmp.replace(destino)
                        break
                    except Exception as e:
                        tmp.unlink(missing_ok=True)
                        if tentativa == TENTATIVAS:
                            print(f"\n  falhou ({voz}): {texto!r}: {e or type(e).__name__}")
                            progresso["feitos"] += 1
                            return False
                        await asyncio.sleep(2 * tentativa)
        progresso["feitos"] += 1
        feitos, total = progresso["feitos"], progresso["total"]
        if sys.stdout.isatty():
            print(f"\r  {feitos}/{total}", end="", flush=True)
        elif feitos % 100 == 0 or feitos == total:
            print(f"  {feitos}/{total}", flush=True)
        return True


async def main():
    txt = json.loads((STATIC / "frases.json").read_text(encoding="utf-8"))
    frases = todas_as_frases(txt)
    vozes = await vozes_disponiveis()
    print(f"{len(frases)} frases × {len(vozes)} vozes ({', '.join(v['nome'] for v in vozes)})")

    sem = asyncio.Semaphore(SIMULTANEOS)
    progresso = {"feitos": 0, "total": len(frases) * len(vozes)}
    manifesto = {"vozes": [], "arquivos": {}}
    falhas = 0

    for v in vozes:
        pasta = AUDIO / v["id"]
        pasta.mkdir(parents=True, exist_ok=True)
        nomes = {t: nome_arquivo(v["id"], t) for t in frases}
        resultados = await asyncio.gather(*(gerar(v["id"], t, pasta / nomes[t], sem, progresso) for t in frases))
        arquivos = {t: nomes[t] for t, ok in zip(frases, resultados) if ok}
        falhas += len(frases) - len(arquivos)
        if not arquivos:
            print(f"\n  voz {v['id']} indisponível, ficou de fora")
            shutil.rmtree(pasta, ignore_errors=True)
            continue
        manifesto["vozes"].append(v)
        manifesto["arquivos"][v["id"]] = arquivos
        # apaga áudios que não correspondem mais a nenhuma frase
        usados = set(arquivos.values())
        for f in pasta.iterdir():
            if f.name not in usados:
                f.unlink()

    # apaga pastas de vozes que saíram
    for pasta in AUDIO.iterdir():
        if pasta.is_dir() and pasta.name not in manifesto["arquivos"]:
            shutil.rmtree(pasta)

    (AUDIO / "manifest.json").write_text(
        json.dumps(manifesto, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    total_mb = sum(f.stat().st_size for f in AUDIO.rglob("*.mp3")) / 1e6
    print(f"\nPronto: static/audio/ com {total_mb:.1f} MB.")
    if falhas:
        print(f"{falhas} áudio(s) falharam (sem internet?). Rode de novo para completar.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
