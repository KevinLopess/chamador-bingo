"""
Chamador de Bingo - servidor local
Serve a página em http://localhost:8765 e gera a voz em pt-BR usando as
vozes neurais online da Microsoft (via edge-tts). Os áudios ficam em cache
na pasta cache_audio/, então cada frase só é baixada uma vez.
"""
import asyncio
import hashlib
import os
import re
import sys
import webbrowser
from pathlib import Path

from aiohttp import web
import edge_tts

BASE = Path(__file__).resolve().parent
STATIC = BASE / "static"
CACHE = BASE / "cache_audio"
CACHE.mkdir(exist_ok=True)

HOST = "127.0.0.1"
PORT = int(os.environ.get("PORT", "8765"))

VOZES_PADRAO = [
    {"id": "pt-BR-FranciscaNeural", "nome": "Francisca", "genero": "Feminina"},
    {"id": "pt-BR-AntonioNeural", "nome": "Antonio", "genero": "Masculina"},
    {"id": "pt-BR-ThalitaMultilingualNeural", "nome": "Thalita", "genero": "Feminina"},
]
VOZ_RE = re.compile(r"^pt-BR-[A-Za-z]+Neural$")
TAXA_RE = re.compile(r"^[+-]\d{1,2}%$")

_locks: dict[str, asyncio.Lock] = {}
_vozes_cache: list | None = None


async def index(_request):
    return web.FileResponse(STATIC / "index.html")


async def vozes(_request):
    """Lista as vozes pt-BR disponíveis online (com lista padrão de reserva)."""
    global _vozes_cache
    if _vozes_cache is None:
        try:
            todas = await asyncio.wait_for(edge_tts.list_voices(), timeout=8)
            lista = [
                {
                    "id": v["ShortName"],
                    "nome": v["ShortName"].replace("pt-BR-", "").replace("MultilingualNeural", "").replace("Neural", ""),
                    "genero": "Feminina" if v.get("Gender") == "Female" else "Masculina",
                }
                for v in todas
                if v.get("Locale") == "pt-BR"
            ]
            _vozes_cache = lista or VOZES_PADRAO
            online = True
        except Exception:
            return web.json_response({"online": False, "vozes": VOZES_PADRAO})
    else:
        online = True
    return web.json_response({"online": online, "vozes": _vozes_cache})


async def tts(request):
    texto = request.query.get("texto", "").strip()[:300]
    voz = request.query.get("voz", "pt-BR-FranciscaNeural")
    taxa = request.query.get("taxa", "+0%")
    if not texto:
        return web.json_response({"erro": "texto vazio"}, status=400)
    if not VOZ_RE.match(voz):
        voz = "pt-BR-FranciscaNeural"
    if not TAXA_RE.match(taxa):
        taxa = "+0%"

    chave = hashlib.sha1(f"{voz}|{taxa}|{texto}".encode("utf-8")).hexdigest()
    arquivo = CACHE / f"{chave}.mp3"

    if not arquivo.exists():
        lock = _locks.setdefault(chave, asyncio.Lock())
        async with lock:
            if not arquivo.exists():
                tmp = arquivo.with_suffix(".part")
                try:
                    com = edge_tts.Communicate(texto, voz, rate=taxa)
                    await asyncio.wait_for(com.save(str(tmp)), timeout=20)
                    if tmp.stat().st_size == 0:
                        raise RuntimeError("áudio vazio")
                    tmp.replace(arquivo)
                except Exception as e:  # sem internet, voz indisponível etc.
                    tmp.unlink(missing_ok=True)
                    return web.json_response({"erro": str(e) or type(e).__name__}, status=502)
        _locks.pop(chave, None)

    return web.FileResponse(
        arquivo,
        headers={"Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=31536000"},
    )


def criar_app():
    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/api/vozes", vozes)
    app.router.add_get("/api/tts", tts)
    # A pasta static/ é servida na raiz, igual ao site estático (GitHub Pages)
    app.router.add_static("/", STATIC)
    return app


async def main():
    runner = web.AppRunner(criar_app())
    await runner.setup()
    site = web.TCPSite(runner, HOST, PORT)
    await site.start()
    url = f"http://localhost:{PORT}"
    print(f"\n  Chamador de Bingo rodando em {url}")
    print("  Feche esta janela (ou Ctrl+C) para encerrar.\n")
    if "--sem-navegador" not in sys.argv:
        webbrowser.open(url)
    await asyncio.Event().wait()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
    except OSError as e:
        print(f"\nNão foi possível abrir a porta {PORT}: {e}")
        print("Tente outra porta, ex.:  PORT=8800 python server.py")
