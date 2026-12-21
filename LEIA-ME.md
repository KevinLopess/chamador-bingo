# Chamador de Bingo

Chamador de bingo com voz neural em português do Brasil. A voz vem das vozes online da Microsoft (Francisca, Antonio, Thalita), por isso precisa de internet. Se a internet cair, o chamador continua funcionando com a voz do navegador.

## Como rodar

Precisa do **Python 3.9+** (https://www.python.org/downloads/; no Windows, marque "Add Python to PATH" ao instalar).

- **Windows:** dê dois cliques em `iniciar.bat`
- **Linux/macOS:** rode `./iniciar.sh`

Na primeira vez ele instala as dependências (`edge-tts` e `aiohttp`). Depois abre o navegador em **http://localhost:8765**.

Manualmente:
```
pip install -r requirements.txt
python server.py
```
Para usar outra porta: `PORT=8800 python server.py` (no Windows: `set PORT=8800` antes).

## Recursos

- Bingo de 75 bolas (B-I-N-G-O) ou 90 bolas
- Sorteio aleatório criptográfico; o jogo fica salvo se você recarregar a página
- Modo automático com intervalo ajustável
- Repetir, desfazer, botão BINGO!, tela cheia (bom para TV ou projetor)
- Escolha da voz, da velocidade e do jeito de chamar ("Bê… sete", repetir os dígitos ou só o número)
- Apelidos tradicionais opcionais (22: dois patinhos na lagoa, 33: idade de Cristo…). Dá para editar em `static/frases.json` (depois rode `python gerar_audios.py` para atualizar os áudios do site).
- Rodando localmente, o áudio de cada frase fica em `cache_audio/`. Depois da primeira vez, ele toca na hora.

Atalhos: **espaço** sorteia · **A** liga/desliga o automático · **R** repete · **F** tela cheia

## Versão online (GitHub Pages)

O GitHub Pages só serve arquivos estáticos, então lá não existe o `server.py`. Por isso os áudios de todas as frases ficam prontos em `static/audio/`, junto com um `manifest.json`. A página detecta sozinha se está rodando com o servidor local ou como site estático. No site estático, a velocidade da fala é ajustada no próprio navegador.

- Gerar ou atualizar os áudios (rode sempre que mudar `static/frases.json`): `python gerar_audios.py`. Só o que é novo é baixado, e os arquivos que não são mais usados são apagados.
- Publicar: o workflow `.github/workflows/pages.yml` publica a pasta `static/` a cada push na branch `main`. No repositório, vá em **Settings → Pages → Source** e escolha **GitHub Actions**.
- Se faltar o áudio de alguma frase, o site usa a voz do navegador só para ela.
