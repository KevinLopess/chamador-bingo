# Chamador de Bingo

Chamador de bingo no navegador, com voz neural em português do Brasil. Ele sorteia as bolas, fala cada número ("Gê... cinquenta e seis") e mostra o quadro com tudo o que já saiu. Funciona bem numa TV ou num projetor.

**▶ Use online, sem instalar nada: https://kevinlopess.github.io/chamador-bingo/**

![Tela do Chamador de Bingo](docs/screenshot.png)

## Recursos

- Bingo de **75 bolas** (B-I-N-G-O) ou **90 bolas**
- Sorteio com gerador aleatório criptográfico do navegador (`crypto.getRandomValues`)
- **Voz neural** em pt-BR (Francisca ou Antonio). Se ela falhar, o app usa a voz do próprio navegador
- Três jeitos de chamar: com a letra ("Bê... sete"), com a letra repetindo os dígitos ("Gê... cinquenta e dois. Cinco, dois") ou só o número
- **Apelidos tradicionais** opcionais (22: dois patinhos na lagoa, 33: idade de Cristo...)
- **Modo automático** com intervalo ajustável de 2 a 30 segundos
- Repetir a última bola, desfazer, botão **BINGO!** e tela cheia
- Ajuste de velocidade da fala e de volume
- O jogo fica salvo no navegador. Ao reabrir a página com uma partida em andamento, o app pergunta se você quer continuar ou começar um novo jogo

### Atalhos de teclado

| Tecla | Ação |
|---|---|
| `Espaço` | Sortear |
| `A` | Liga/desliga o automático |
| `R` | Repetir a última bola |
| `F` | Tela cheia |

## Usar online

Abra **https://kevinlopess.github.io/chamador-bingo/** e clique em **Sortear**.

- Cada pessoa e cada aparelho tem o **seu próprio jogo**, salvo só no navegador. Várias pessoas podem usar o site ao mesmo tempo, e uma não interfere na outra.
- Por isso, o sorteio **não é compartilhado**: jogadores em outros aparelhos não veem as bolas de quem está chamando. Use a tela de quem chama, por exemplo numa TV, como o quadro do jogo.

## Rodar no seu computador

Precisa do **Python 3.10 ou mais novo** ([download](https://www.python.org/downloads/); no Windows, marque *"Add Python to PATH"* na instalação).

- **Windows:** dê dois cliques em `iniciar.bat`
- **macOS/Linux:** rode `./iniciar.sh`

Na primeira vez, o script cria um ambiente virtual (`.venv`) e instala as dependências (`edge-tts` e `aiohttp`). Depois disso, o navegador abre em **http://localhost:8765**.

Para rodar sem os scripts:

```bash
pip install -r requirements.txt
python server.py
```

Para usar outra porta: `PORT=8800 python server.py` (no Windows: `set PORT=8800` e depois `python server.py`).

Rodando localmente, o servidor gera a voz na hora, então você pode mudar qualquer frase sem gerar áudios antes. Cada frase é baixada uma vez e fica guardada em `cache_audio/`.

## Personalizar as frases

Os apelidos, o jeito de falar as letras e as frases fixas ("Vamos começar! Boa sorte a todos.") ficam em [`static/frases.json`](static/frases.json).

Depois de editar esse arquivo, gere de novo os áudios do site online:

```bash
python gerar_audios.py
```

O script baixa só as frases novas, apaga os áudios que não são mais usados e atualiza `static/audio/manifest.json`. Se uma frase ficar sem áudio, o site usa a voz do navegador só para ela.

> A regra que monta a frase de cada bola está em dois lugares: na função `frase()` de `static/app.js` e na de `gerar_audios.py`. Se mudar uma, mude a outra também.

## Publicar a sua própria cópia

1. Faça um **fork** deste repositório.
2. No seu fork, vá em **Settings → Pages → Build and deployment → Source** e escolha **GitHub Actions**.
3. Vá em **Actions → Publicar no GitHub Pages → Run workflow**.

O site fica em `https://<seu-usuario>.github.io/chamador-bingo/`. Depois disso, cada push na branch `main` publica o site de novo automaticamente.

## Como funciona

O GitHub Pages só hospeda arquivos estáticos, então ele não roda o servidor Python. Por isso, a página descobre sozinha de onde vem a voz:

1. **Servidor local** (`server.py`): se a rota `api/vozes` responde, a voz é gerada na hora com o [edge-tts](https://github.com/rany2/edge-tts).
2. **Áudios prontos** (`static/audio/`): no site estático, a página toca os MP3 gerados por `gerar_audios.py`. O `manifest.json` liga cada frase ao seu arquivo, e a velocidade da fala é ajustada no navegador, sem mudar o tom.
3. **Voz do navegador** (`speechSynthesis`): é a reserva, usada quando nenhuma das opções acima está disponível.

### Estrutura

```
├── static/                  # o site (é esta pasta que vai para o GitHub Pages)
│   ├── index.html
│   ├── app.js               # lógica do jogo e da voz
│   ├── style.css
│   ├── frases.json          # textos falados (edite aqui)
│   └── audio/               # MP3 pré-gerados + manifest.json
├── server.py                # servidor local com voz gerada na hora
├── gerar_audios.py          # gera static/audio/ para o site estático
├── iniciar.bat / iniciar.sh # atalhos para rodar localmente
├── requirements.txt
└── .github/workflows/pages.yml  # publicação no GitHub Pages
```

## Observações

- As vozes neurais vêm do serviço online de leitura em voz alta do Microsoft Edge, acessado pelo `edge-tts`. Esse serviço não é uma API oficial e pode mudar ou deixar de oferecer alguma voz.
- Para **gerar** os áudios ou rodar o servidor local, você precisa de internet. O site online só precisa dela para carregar a página e os áudios.
