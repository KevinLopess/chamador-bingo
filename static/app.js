"use strict";

/* ===== Configuração ===== */
const LETRAS = ["B", "I", "N", "G", "O"];
// Os textos falados (letras, apelidos, frases) ficam em frases.json.
// Se mudar esse arquivo, rode "python gerar_audios.py" para atualizar os áudios do site estático.
let TXT = null;
const CORES_90 = ["#2f6fdf", "#e0413a", "#7d8a97", "#2e9e5b", "#ef8f1f", "#8b4fd6", "#d6417f", "#1f9fb0", "#b08a1f"];

/* ===== Estado ===== */
const CHAVE = "chamador-bingo-v1";
const padrao = () => ({
  modo: 75,
  baralho: [],
  idx: 0,
  cfg: { voz: "pt-BR-FranciscaNeural", taxa: 0, volume: 1, estilo: "letra", apelidos: true, intervalo: 6, modoProximo: 75 },
});
let E = carregar();
let auto = false;
let geracaoAuto = 0;
// De onde vem a voz:
//   "servidor"  → server.py local gera o áudio na hora (api/tts)
//   "estatico"  → áudios pré-gerados em audio/ (site estático, ex.: GitHub Pages)
//   "navegador" → voz do próprio navegador (reserva)
let fonte = "navegador";
let manifesto = null; // audio/manifest.json: { vozes: [...], arquivos: { voz: { texto: "arquivo.mp3" } } }

function carregar() {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE));
    if (s && Array.isArray(s.baralho)) return { ...padrao(), ...s, cfg: { ...padrao().cfg, ...s.cfg } };
  } catch (_) {}
  const e = padrao();
  e.baralho = embaralhar(75);
  return e;
}
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch (_) {}
}
function embaralhar(n) {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) {
    const r = new Uint32Array(1);
    crypto.getRandomValues(r);
    const j = r[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const sorteadas = () => E.baralho.slice(0, E.idx);
const atual = () => (E.idx > 0 ? E.baralho[E.idx - 1] : null);
const letraDe = (n) => LETRAS[Math.floor((n - 1) / 15)];
const corDe = (n) => (E.modo === 75 ? `var(--${letraDe(n)})` : CORES_90[Math.min(8, Math.floor((n - 1) / 10))]);

/* ===== Frase falada ===== */
function frase(n) {
  const c = E.cfg;
  const partes = [];
  // A mesma regra está em gerar_audios.py (função frase): mude as duas juntas.
  const apelido = TXT.apelidos[n];
  if (c.apelidos && apelido && !(TXT.so_no_fim.includes(n) && n !== E.modo)) partes.push(apelido);
  if (E.modo === 75 && c.estilo !== "simples") partes.push(`${TXT.letras[letraDe(n)]}...`);
  partes.push(`${n}.`);
  if (c.estilo === "repetir" && n >= 10) partes.push(String(n).split("").join(", ") + ".");
  return partes.join(" ");
}

/* ===== Voz ===== */
const taxaStr = () => (E.cfg.taxa >= 0 ? "+" : "") + E.cfg.taxa + "%";
// URL do áudio da frase, ou null se só a voz do navegador puder falar
function urlAudio(texto) {
  const voz = E.cfg.voz;
  if (fonte === "servidor")
    return `api/tts?voz=${encodeURIComponent(voz)}&taxa=${encodeURIComponent(taxaStr())}&texto=${encodeURIComponent(texto)}`;
  if (fonte === "estatico") {
    const arq = manifesto.arquivos[voz]?.[texto];
    return arq ? `audio/${encodeURIComponent(voz)}/${arq}` : null;
  }
  return null;
}

let audioAtual = null;
let encerrarFala = null;

function pararFala() {
  if (audioAtual) { audioAtual.pause(); audioAtual.src = ""; audioAtual = null; }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (encerrarFala) { const f = encerrarFala; encerrarFala = null; f(); }
}

async function falar(texto) {
  pararFala();
  const url = urlAudio(texto);
  if (url) {
    try {
      await new Promise((ok, falha) => {
        const a = new Audio(url);
        a.volume = E.cfg.volume;
        if (fonte === "estatico") {
          // Os áudios estáticos têm velocidade normal: acelera/desacelera aqui, sem mudar o tom
          a.preservesPitch = true;
          a.defaultPlaybackRate = a.playbackRate = 1 + E.cfg.taxa / 100;
        }
        audioAtual = a;
        encerrarFala = ok;
        a.onended = () => { encerrarFala = null; ok(); };
        a.onerror = () => falha(new Error("erro de áudio"));
        a.play().catch(falha);
      });
      status("online");
      return;
    } catch (e) {
      audioAtual = null;
      encerrarFala = null;
      status("reserva");
    }
  }
  await falarNavegador(texto);
}

function vozNavegador() {
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith("pt-br"));
  const pref = ["natural", "online", "francisca", "antonio", "google", "luciana", "maria"];
  for (const p of pref) {
    const v = vs.find((x) => x.name.toLowerCase().includes(p));
    if (v) return v;
  }
  return vs[0] || null;
}

function falarNavegador(texto) {
  if (!("speechSynthesis" in window)) { status("erro"); return Promise.resolve(); }
  return new Promise((ok) => {
    const u = new SpeechSynthesisUtterance(texto.replace(/\.\.\./g, ","));
    u.lang = "pt-BR";
    const v = vozNavegador();
    if (v) u.voice = v;
    u.rate = 1 + E.cfg.taxa / 100;
    u.volume = E.cfg.volume;
    encerrarFala = ok;
    u.onend = u.onerror = () => { encerrarFala = null; ok(); };
    speechSynthesis.speak(u);
  });
}

// Baixa antes o áudio das próximas bolas para a chamada sair sem atraso
function preCarregar() {
  for (let k = E.idx; k < Math.min(E.idx + 2, E.baralho.length); k++) {
    const url = urlAudio(frase(E.baralho[k]));
    if (url) fetch(url).catch(() => {});
  }
}

/* ===== Ações ===== */
async function sortear() {
  if (E.idx >= E.baralho.length) {
    pararAuto();
    await falar(TXT.frases.fim);
    return;
  }
  E.idx++;
  salvar();
  desenhar(true);
  preCarregar();
  await falar(frase(atual()));
}

async function repetir() {
  const n = atual();
  if (n) await falar(frase(n));
}

function desfazer() {
  if (E.idx === 0) return;
  pararAuto();
  pararFala();
  E.idx--;
  salvar();
  desenhar(false);
}

function novoJogo(confirmar = true) {
  if (confirmar && E.idx > 0 && !confirm("Começar um novo jogo? As bolas sorteadas serão apagadas.")) return;
  pararAuto();
  pararFala();
  E.modo = Number(E.cfg.modoProximo) || 75;
  E.baralho = embaralhar(E.modo);
  E.idx = 0;
  salvar();
  montarQuadro();
  desenhar(false);
  preCarregar();
  falar(TXT.frases.inicio);
}

function bingo() {
  pararAuto();
  const b = document.createElement("div");
  b.className = "banner";
  b.innerHTML = "<span>BINGO!</span>";
  b.title = "Clique para fechar";
  b.onclick = () => b.remove();
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 6000);
  falar(TXT.frases.bingo);
}

/* ===== Automático ===== */
function alternarAuto() { auto ? pararAuto() : iniciarAuto(); }
function iniciarAuto() {
  auto = true;
  const g = ++geracaoAuto;
  $("#btnAuto").classList.add("ativo");
  $("#btnAuto").innerHTML = "❚❚ Pausar <kbd>A</kbd>";
  (async () => {
    while (auto && g === geracaoAuto) {
      if (E.idx >= E.baralho.length) { await sortear(); break; }
      await sortear();
      const fim = Date.now() + E.cfg.intervalo * 1000;
      while (auto && g === geracaoAuto && Date.now() < fim) await new Promise((r) => setTimeout(r, 100));
    }
  })();
}
function pararAuto() {
  auto = false;
  geracaoAuto++;
  $("#btnAuto").classList.remove("ativo");
  $("#btnAuto").innerHTML = "▶ Automático <kbd>A</kbd>";
}

/* ===== Interface ===== */
const $ = (s) => document.querySelector(s);

function montarQuadro() {
  const q = $("#quadro");
  q.innerHTML = "";
  q.classList.toggle("m90", E.modo === 90);
  if (E.modo === 75) {
    LETRAS.forEach((L, i) => {
      const f = document.createElement("div");
      f.className = "fileira";
      f.style.gridTemplateColumns = "repeat(16, 1fr)";
      f.innerHTML = `<div class="cel cab" style="--cor:var(--${L})">${L}</div>` +
        Array.from({ length: 15 }, (_, k) => {
          const n = i * 15 + k + 1;
          return `<div class="cel" id="c${n}" style="--cor:var(--${L})">${n}</div>`;
        }).join("");
      q.appendChild(f);
    });
  } else {
    for (let r = 0; r < 9; r++) {
      const f = document.createElement("div");
      f.className = "fileira";
      f.style.gridTemplateColumns = "repeat(10, 1fr)";
      let h = "";
      for (let k = 0; k < 10; k++) {
        const n = r * 10 + k + 1;
        h += `<div class="cel" id="c${n}" style="--cor:${CORES_90[Math.min(8, Math.floor((n - 1) / 10))]}">${n}</div>`;
      }
      f.innerHTML = h;
      q.appendChild(f);
    }
  }
}

function desenhar(animar) {
  const n = atual();
  const bola = $("#bola");
  if (n) {
    bola.classList.remove("vazia");
    bola.style.setProperty("--cor", corDe(n));
    $("#bolaLetra").textContent = E.modo === 75 ? letraDe(n) : "";
    $("#bolaNum").textContent = n;
  } else {
    bola.classList.add("vazia");
    bola.style.removeProperty("--cor");
    $("#bolaLetra").textContent = "";
    $("#bolaNum").textContent = "?";
  }
  if (animar) { bola.classList.remove("rolar"); void bola.offsetWidth; bola.classList.add("rolar"); }

  const s = new Set(sorteadas());
  document.querySelectorAll(".cel[id]").forEach((c) => {
    const v = Number(c.id.slice(1));
    c.classList.toggle("saiu", s.has(v));
    c.classList.toggle("atual", v === n);
  });

  $("#qtd").textContent = E.idx;
  $("#total").textContent = E.baralho.length;
  const ant = sorteadas().slice(0, -1).slice(-5).reverse();
  $("#ultimas").innerHTML = ant
    .map((v) => `<div class="mini" style="--cor:${corDe(v)}">${E.modo === 75 ? letraDe(v) : ""}${v}</div>`)
    .join("");

  $("#btnSortear").disabled = E.idx >= E.baralho.length;
  $("#btnDesfazer").disabled = E.idx === 0;
  $("#btnRepetir").disabled = E.idx === 0;
}

function status(tipo) {
  const el = $("#status");
  el.className = "status " + tipo;
  el.querySelector("b").textContent =
    tipo === "online" ? "voz neural" : tipo === "reserva" ? "voz do navegador (sem internet?)" : tipo === "erro" ? "sem voz disponível" : "verificando voz…";
}

async function carregarVozes() {
  const sel = $("#voz");
  let lista = [
    { id: "pt-BR-FranciscaNeural", nome: "Francisca", genero: "Feminina" },
    { id: "pt-BR-AntonioNeural", nome: "Antonio", genero: "Masculina" },
  ];
  fonte = "navegador";
  // 1) servidor local (server.py)
  try {
    const r = await fetch("api/vozes");
    if (r.ok) {
      const j = await r.json();
      fonte = "servidor";
      lista = j.vozes;
      status(j.online ? "online" : "reserva");
    }
  } catch (_) {}
  // 2) site estático com áudios pré-gerados (gerar_audios.py)
  if (fonte === "navegador") {
    try {
      const r = await fetch("audio/manifest.json");
      if (r.ok) {
        manifesto = await r.json();
        fonte = "estatico";
        lista = manifesto.vozes;
        status("online");
      }
    } catch (_) {}
  }
  if (fonte === "navegador") status("reserva");
  sel.innerHTML = lista.map((v) => `<option value="${v.id}">${v.nome} (${v.genero})</option>`).join("");
  if (!lista.some((v) => v.id === E.cfg.voz)) E.cfg.voz = lista[0].id;
  sel.value = E.cfg.voz;
}

function ligarConfig() {
  const c = E.cfg;
  const txtTaxa = () => ($("#taxaTxt").textContent = c.taxa === 0 ? "normal" : (c.taxa > 0 ? "+" : "") + c.taxa + "%");
  $("#taxa").value = c.taxa; txtTaxa();
  $("#volume").value = c.volume;
  $("#estilo").value = c.estilo;
  $("#apelidos").checked = c.apelidos;
  $("#modo").value = String(c.modoProximo);
  $("#intervalo").value = c.intervalo;
  $("#intervaloTxt").textContent = c.intervalo + " s";

  $("#voz").onchange = (e) => { c.voz = e.target.value; salvar(); preCarregar(); };
  $("#taxa").oninput = (e) => { c.taxa = Number(e.target.value); txtTaxa(); salvar(); };
  $("#volume").oninput = (e) => { c.volume = Number(e.target.value); if (audioAtual) audioAtual.volume = c.volume; salvar(); };
  $("#estilo").onchange = (e) => { c.estilo = e.target.value; salvar(); preCarregar(); };
  $("#apelidos").onchange = (e) => { c.apelidos = e.target.checked; salvar(); };
  $("#modo").onchange = (e) => {
    c.modoProximo = Number(e.target.value); salvar();
    if (E.idx === 0 && c.modoProximo !== E.modo) {
      E.modo = c.modoProximo; E.baralho = embaralhar(E.modo); salvar(); montarQuadro(); desenhar(false);
    }
  };
  $("#intervalo").oninput = (e) => { c.intervalo = Number(e.target.value); $("#intervaloTxt").textContent = c.intervalo + " s"; salvar(); };
  $("#btnTestar").onclick = () => falar(TXT.frases.teste);
}

function telaCheia() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

async function iniciar() {
  TXT = await (await fetch("frases.json")).json();
  montarQuadro();
  desenhar(false);
  ligarConfig();
  carregarVozes().then(preCarregar);
  if ("speechSynthesis" in window) speechSynthesis.getVoices();

  $("#btnSortear").onclick = () => sortear();
  $("#btnAuto").onclick = alternarAuto;
  $("#btnRepetir").onclick = () => repetir();
  $("#btnDesfazer").onclick = desfazer;
  $("#btnNovo").onclick = () => novoJogo();
  $("#btnBingo").onclick = bingo;
  $("#btnConfig").onclick = () => $("#config").showModal();
  $("#btnTela").onclick = telaCheia;

  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (e.target.tagName === "BUTTON") e.target.blur();
    if (e.code === "Space") { e.preventDefault(); if (!$("#btnSortear").disabled) sortear(); }
    else if (k === "a") alternarAuto();
    else if (k === "r") repetir();
    else if (k === "f") telaCheia();
  });

  perguntarRetomar();
}

// Ao abrir a página com um jogo salvo pela metade, pergunta se continua ou começa outro
function perguntarRetomar() {
  if (E.idx === 0 || E.idx >= E.baralho.length) {
    if (E.idx > 0) novoJogoSilencioso(); // jogo salvo já tinha terminado
    return;
  }
  const dlg = $("#retomar");
  const tipo = E.modo === 75 ? "75 bolas" : "90 bolas";
  $("#retomarTxt").textContent =
    `Há um jogo salvo de ${tipo} com ${E.idx} de ${E.baralho.length} bolas sorteadas. Quer continuar esse jogo ou começar um novo?`;
  dlg.onclose = () => { if (dlg.returnValue === "novo") novoJogo(false); };
  dlg.returnValue = "";
  dlg.showModal();
}

// Começa um jogo novo sem falar nada (a página ainda não teve interação para liberar o áudio)
function novoJogoSilencioso() {
  E.modo = Number(E.cfg.modoProximo) || 75;
  E.baralho = embaralhar(E.modo);
  E.idx = 0;
  salvar();
  montarQuadro();
  desenhar(false);
}

iniciar();
