// As escolhas de edição de cada vídeo: lê o que a equipe marcou na tela, diz ao Claude quais peças valem e confere cada peça que ele devolve.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const LISTA = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "opcoes-edicao.json"), "utf8"));
const ITENS = LISTA.grupos.flatMap((g) => g.itens);
const num = (x) => { const n = Number(x); return x !== null && x !== undefined && x !== "" && Number.isFinite(n) ? n : null; };
export const txt = (x, max) => String(x ?? "").replace(/[<>{}\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Escolhas completas: o que veio da tela, com o padrão do modelo e o padrão geral no resto. `dito` guarda o que a equipe escolheu mesmo. */
export function resolverOpcoes(bruto) {
  const b = bruto && typeof bruto === "object" ? bruto : {}, modelo = LISTA.modelos.find((m) => m.id === b.modelo) ?? LISTA.modelos[0], r = { modelo: modelo.id, dito: [] };
  for (const i of ITENS) {
    const ids = i.opcoes.map((o) => o.id), v = b[i.id];
    const serve = i.varios ? Array.isArray(v) : ids.includes(v);
    if (serve) r.dito.push(i.id);
    r[i.id] = serve ? (i.varios ? v.filter((x) => ids.includes(x)) : v) : modelo.muda[i.id] ?? i.padrao;
  }
  // O estilo é a primeira escolha da equipe: manda em como a pessoa aparece e no que cabe na tela.
  r.estilo = (LISTA.estilos.find((e) => e.id === b.estilo) ?? LISTA.estilos.find((e) => e.id === "animacoes")).id;
  separarLegenda(r); aplicarEstiloDoVideo(r);
  r.detalhe = txt(b.detalhe, 600); r.livre = txt(b.livre, 2000);
  return r;
}
export const modeloDe = (op) => LISTA.modelos.find((m) => m.id === op.modelo);

export const estiloDe = (op) => LISTA.estilos.find((e) => e.id === op.estilo);
function aplicarEstiloDoVideo(r) {
  const e = estiloDe(r); Object.assign(r, e.muda);
  if (e.so) r.elementos = r.elementos.filter((x) => e.so.includes(x));
  else r.elementos = [...new Set([...r.elementos, ...(e.imagens || !r.dito.includes("elementos") ? e.soma ?? [] : [])])].filter((x) => !(e.tira ?? []).includes(x));
}
/** Na tela a legenda é uma escolha só; aqui o desenho dela (impacto, fita...) é um jeito da legenda grande. */
const DESENHOS = ["impacto", "caixa", "gigante", "pulso", "fita", "papelaria"];
function separarLegenda(r) { if (DESENHOS.includes(r.legenda)) { r.estilo_legenda = r.legenda; r.legenda = "grande"; } else r.estilo_legenda ??= "padrao"; }

/** O que o Claude escolheu no lugar da equipe (roteiro, referência): só entra no que ela não marcou, e só opção que existe. */
export function completarOpcoes(op, escolha, soProntas = false) {
  const r = { ...op };
  for (const i of ITENS) {
    if (op.dito.includes(i.id) || ["entrega", "aberturas", "musica", "ruido", "pessoa"].includes(i.id)) continue;
    const ids = i.opcoes.filter((o) => !soProntas || o.pronta).map((o) => o.id), v = i.id === "legenda" && DESENHOS.includes(escolha?.estilo_legenda) ? escolha.estilo_legenda : escolha?.[i.id];
    if (i.id === "legenda" && v) r.estilo_legenda = "padrao";
    if (i.varios) { const l = Array.isArray(v) ? v.filter((x) => ids.includes(x)) : []; if (l.length) r[i.id] = l; } else if (ids.includes(v)) r[i.id] = v;
  }
  separarLegenda(r); aplicarEstiloDoVideo(r);
  return r;
}

const DE_ELEMENTO = { ilustracoes: ["ilustracao"], frases: ["lettering"], nome: ["rotulo"], carimbo: ["carimbo"], numero: ["contador"], cartao: ["cartao"], notas: ["notas"], medidor: ["medidor"], comando: ["comando"], animada: ["esquema"], imagens: ["imagem"], busca: ["busca"], final: ["final"] };
export function tiposPermitidos(op, imagens = []) {
  // No ajuste a equipe pode pedir qualquer peça, mesmo uma que não estava marcada.
  const t = new Set((op.ajuste ? Object.keys(DE_ELEMENTO) : op.elementos).flatMap((e) => DE_ELEMENTO[e] ?? []));
  if (!imagens.length) t.delete("imagem");
  if (op.modelo === "pergunta") t.add("pergunta");
  else if (op.gancho === "grande") t.add("lettering"); else if (op.gancho !== "sem") t.add("gancho");
  return t;
}

const FORMATO = {
  ilustracao: `{"tipo":"ilustracao","o_que":"o que aparece e o que acontece, em 1 ou 2 frases concretas","onde":"pessoa ou cheia","em":8.4,"sai":12.4} (desenho animado do que é falado, feito para este vídeo; "pessoa": aparece junto com ela; "cheia": tela toda, a voz continua, no máximo uma a cada 15 segundos; de 2,5 a 6 segundos)`,
  gancho: `{"tipo":"gancho","texto":"a frase que prende, até 9 palavras, *uma* em destaque","em":0.1,"sai":3.2} (uma só, no começo)`,
  pergunta: `{"tipo":"pergunta","texto":"a pergunta, até 14 palavras","em":0,"sai":4}`,
  lettering: `{"tipo":"lettering","principal":"até 5 palavras, *uma* em destaque","em":1.2,"sai":3.4,"posicao":"topo ou base"} (frase que pesa)`,
  rotulo: `{"tipo":"rotulo","texto":"até 30 letras","em":4.1,"sai":6} (nome, termo ou etapa)`,
  carimbo: `{"tipo":"carimbo","texto":"até 16 letras","em":8,"sai":9.6} (fecha uma ideia)`,
  contador: `{"tipo":"contador","valor_final":30,"prefixo":"","sufixo":" dias","rotulo":"até 30 letras","em":10,"sai":12.5} (só número dito)`,
  cartao: `{"tipo":"cartao","titulo":"até 5 palavras","texto":"uma linha curta, opcional","em":6,"sai":8.5} (informação de apoio, acima da cabeça)`,
  notas: `{"tipo":"notas","titulo":"até 3 palavras","itens":[{"texto":"até 4 palavras","em":7.1,"feito":8.4}],"em":7.1,"sai":12} (de 2 a 4 itens que a pessoa enumera, com 1 s ou mais entre eles; "feito" só se ela diz que concluiu)`,
  medidor: `{"tipo":"medidor","rotulo":"o que está na escala, 1 ou 2 palavras","inicio":0.8,"bom":"baixo ou alto","acoes":[{"valor":0.15,"leitura":"BAIXO","em":9.2}],"em":9.2,"sai":12} (a fala põe algo numa escala: risco, custo, nível; valor de 0 a 1 é só a posição da agulha; nunca escreva número que não foi dito)`,
  comando: `{"tipo":"comando","texto":"o pedido que a pessoa diz que faz à IA, até 9 palavras","em":5.2,"envio":7.4,"sai":9.5} (só quando ela fala do pedido)`,
  busca: `{"tipo":"busca","termo":"o que se busca, até 6 palavras","em":14.2,"envio":16,"chamada":{"texto":"Comenta PALAVRA","em":17.8},"sai":20} (só se a fala chama para comentar ou pesquisar)`,
  esquema: `{"tipo":"esquema","forma":"etapas, grupos ou causa","titulo":"até 4 palavras","partes":[{"rotulo":"1 a 3 palavras","em":8.2}],"em":7.6,"sai":15} (tela cheia, a pessoa sai e a voz continua; de 2 a 5 partes, com 1 s ou mais entre elas; na forma "causa" a última é o efeito)`,
  imagem: `{"tipo":"imagem","imagem":"img1","mostra":"o que se vê nela","fala":"a frase exata da fala que fala disso","detalhe":[0.2,0.3,0.4,0.2],"em":5,"sai":9} (imagem do post, sem nenhum texto em cima; sem frase que fale dela, não use; "detalhe" é opcional: [x, y, largura, altura] de 0 a 1 do pedaço que a fala cita)`,
  final: `{"tipo":"final","titulo":"a chamada, até 4 palavras","sub":"uma linha curta, até 5 palavras, ou vazio","botao":"até 3 palavras"} (cartão no fim, depois da fala; só repete a chamada dita ou a do roteiro)`,
};
const RITMO = { calmo: "Ritmo calmo: algo novo na tela a cada 7 a 10 segundos.", equilibrado: "Ritmo equilibrado: algo novo na tela a cada 5 a 7 segundos.", rapido: "Ritmo rápido: algo novo na tela a cada 3 a 5 segundos." };

/** A parte do pedido que diz como este vídeo deve ficar. */
export function pedidoDeEstilo(op, imagens = [], extra = "") {
  const m = modeloDe(op), t = tiposPermitidos(op, imagens);
  return [`COMO A EQUIPE QUER ESTE VÍDEO: ${m.nome}. ${m.orientacao ?? ""}\n${estiloDe(op).orientacao ?? ""}`, RITMO[op.ritmo],
    op.gancho === "sem" ? "Sem gancho escrito: nada na tela nos primeiros 3 segundos." : op.modelo === "pergunta" ? "" : t.has("gancho") ? "O gancho dos primeiros 3 segundos usa a peça gancho." : "O gancho dos primeiros 3 segundos usa a peça lettering, no topo.",
    `REGRAS DO PEDRO, acima de qualquer outra:
- Mostre, não escreva. Se a fala fala de uma coisa que dá para ver, ela vira ilustração${t.has("imagem") ? " ou imagem do post" : ""}, não texto. Ex.: "virou um espectro de luz" é um espectro de luz na tela, nunca a frase escrita.
- A legenda aparece do começo ao fim, sozinha. Além dela, no máximo um texto por vez, sempre do mesmo tipo no vídeo inteiro. Nada de caixa de texto nova a cada frase.
- Imagem só entra se a fala fala do que ela mostra, e nunca leva texto em cima.
${t.has("ilustracao") ? `- A maior parte das peças é ilustração. Escolha coisas concretas e fáceis de reconhecer, com começo, meio e fim no movimento. Distribua até o fim do vídeo: nenhum trecho de mais de ${op.ritmo === "calmo" ? 10 : 6} segundos só com a pessoa falando.` : ""}`,
    `Peças que valem neste vídeo (nenhuma outra, mesmo que a habilidade cite):\n${Object.keys(FORMATO).filter((k) => t.has(k)).map((k) => `- ${FORMATO[k]}`).join("\n")}`,
    imagens.length && t.has("imagem") ? `Imagens do post, para abrir com Read antes de decidir:\n${imagens.map((i) => `- ${i.nome}: ${i.ver} (${i.original})`).join("\n")}\nUse só imagem que combina com a fala. Texto ou dado pessoal de outra pessoa visível na imagem: não use e diga na nota.` : "",
    extra].filter(Boolean).join("\n");
}

const TEXTOS = ["lettering", "rotulo", "carimbo", "cartao"];
const MIN = { ilustracao: 2, imagem: 1.8, notas: 2.5, medidor: 2.2, comando: 2.2, busca: 3, esquema: 3.5, lettering: 1, gancho: 1.5, pergunta: 2.5, cartao: 1.4 };

/** Confere cada peça: tipo permitido, textos e tempos. Uma peça por vez: a que entra depois encurta ou tira a anterior. Devolve { pecas, final, avisos }. */
export function conferirPecas(lista, dur, op, imagens = []) {
  const vale = tiposPermitidos(op, imagens), t = (x) => { const n = num(x); return n === null ? null : Math.min(Math.max(n, 0), dur); }, avisos = [];
  let pecas = [], final = null;
  for (const a of Array.isArray(lista) ? lista.slice(0, 60) : []) {
    if (!a || !vale.has(a.tipo)) continue;
    if (a.tipo === "final") { const titulo = txt(a.titulo, 28); if (titulo) final = { titulo, sub: txt(a.sub, 34), botao: txt(a.botao, 20) || "Saiba mais" }; continue; }
    const em = t(a.em); let sai = t(a.sai); if (em === null) continue;
    const p = { tipo: a.tipo, em };
    if (a.tipo === "lettering") { p.principal = txt(a.principal, 60); if (!p.principal) continue; p.posicao = a.posicao === "base" ? "base" : "topo"; p.estilo = "bloco"; }
    if (a.tipo === "gancho" || a.tipo === "pergunta") { p.texto = txt(a.texto, a.tipo === "gancho" ? 80 : 110); if (!p.texto || pecas.some((x) => x.tipo === a.tipo)) continue; if (a.tipo === "pergunta") p.em = 0; }
    if (a.tipo === "rotulo" || a.tipo === "carimbo") { p.texto = txt(a.texto, a.tipo === "carimbo" ? 20 : 34); if (!p.texto) continue; if (a.tipo === "carimbo") p.tremer = false; }
    if (a.tipo === "cartao") { p.titulo = txt(a.titulo, 44); p.texto = txt(a.texto, 60); if (!p.titulo) continue; }
    if (a.tipo === "contador") {
      const v = num(a.valor_final); if (v === null) continue;
      Object.assign(p, { valor_inicial: num(a.valor_inicial) ?? 0, valor_final: v, prefixo: txt(a.prefixo, 6), sufixo: String(a.sufixo ?? "").replace(/[<>{}]/g, "").slice(0, 18), rotulo: txt(a.rotulo, 34), casas: Math.min(2, Math.max(0, num(a.casas) ?? 0)) });
    }
    if (a.tipo === "notas") {
      p.titulo = txt(a.titulo, 24); p.itens = (Array.isArray(a.itens) ? a.itens : []).slice(0, 4).map((x) => ({ texto: txt(x?.texto, 34), em: t(x?.em), ...(t(x?.feito) !== null && t(x.feito) > (t(x.em) ?? 0) ? { feito: t(x.feito) } : {}) })).filter((x) => x.texto && x.em !== null).sort((x, y) => x.em - y.em);
      if (p.itens.length < 2) continue; p.em = p.itens[0].em; sai = Math.max(sai ?? 0, Math.min(dur, p.itens.at(-1).em + 1.3));
    }
    if (a.tipo === "medidor") {
      p.rotulo = txt(a.rotulo, 18); p.inicio = Math.min(1, Math.max(0, num(a.inicio) ?? 0.5)); p.bom = a.bom === "alto" ? "alto" : "baixo";
      p.acoes = (Array.isArray(a.acoes) ? a.acoes : []).slice(0, 3).map((x) => ({ valor: Math.min(1, Math.max(0, num(x?.valor) ?? 0.5)), leitura: txt(x?.leitura, 16), em: t(x?.em) })).filter((x) => x.em !== null).sort((x, y) => x.em - y.em);
      if (!p.rotulo || !p.acoes.length) continue; p.em = p.acoes[0].em; sai = Math.max(sai ?? 0, Math.min(dur, p.acoes.at(-1).em + 1.6));
    }
    if (a.tipo === "comando") { p.texto = txt(a.texto, 70); if (!p.texto) continue; p.envio = t(a.envio) !== null && t(a.envio) > em + 0.8 ? t(a.envio) : null; }
    if (a.tipo === "busca") {
      p.termo = txt(a.termo, 48); if (!p.termo) continue; p.envio = t(a.envio) !== null && t(a.envio) > em + 0.8 ? t(a.envio) : null;
      const c = a.chamada && txt(a.chamada.texto, 26); if (c && t(a.chamada.em) !== null) { p.chamada = { texto: c, em: t(a.chamada.em) }; sai = Math.max(sai ?? 0, Math.min(dur, p.chamada.em + 1.6)); }
    }
    if (a.tipo === "esquema") {
      p.forma = ["etapas", "grupos", "causa"].includes(a.forma) ? a.forma : "etapas"; p.titulo = txt(a.titulo, 30);
      p.partes = (Array.isArray(a.partes) ? a.partes : []).slice(0, 5).map((x) => ({ rotulo: txt(x?.rotulo, 26), em: t(x?.em) })).filter((x) => x.rotulo && x.em !== null).sort((x, y) => x.em - y.em);
      if (p.partes.length < 2) continue; p.em = Math.min(em, Math.max(0, p.partes[0].em - 0.6)); sai = Math.max(sai ?? 0, Math.min(dur, p.partes.at(-1).em + 1.8));
    }
    if (a.tipo === "ilustracao") { p.o_que = txt(a.o_que, 400); if (p.o_que.length < 8) continue; p.onde = a.onde === "cheia" ? "cheia" : "pessoa"; sai = Math.min(sai ?? em + 3.5, em + 7); }
    if (a.tipo === "imagem") {
      p.imagem = imagens.find((i) => i.nome === a.imagem)?.nome; if (!p.imagem) continue; if (txt(a.fala, 200).length < 6) { avisos.push(`tirei ${a.imagem}: sem fala ligada a ela`); continue; } p.mostra = txt(a.mostra, 120);
      const d = Array.isArray(a.detalhe) && a.detalhe.length === 4 ? a.detalhe.map(num) : null;
      if (d && d.every((x) => x !== null && x >= 0 && x <= 1) && d[2] >= 0.08 && d[3] >= 0.08 && d[0] + d[2] <= 1.001 && d[1] + d[3] <= 1.001) p.detalhe = d;
    }
    p.sai = sai ?? Math.min(dur, p.em + Math.max(2.2, MIN[p.tipo] ?? 1.5));
    if (p.sai - p.em < 0.6) continue;
    pecas.push(p);
  }
  // Um jeito só de escrever no vídeo inteiro: fica o tipo de texto mais usado.
  const conta = (t) => pecas.filter((p) => p.tipo === t).length, dono = [...TEXTOS].sort((a, b) => conta(b) - conta(a))[0];
  // O cartão da pergunta e o gancho desenhado já são o texto do vídeo: depois deles, só legenda e imagem.
  const abertura = pecas.some((p) => p.tipo === "gancho" || p.tipo === "pergunta"), teto = op.modelo === "frases" ? 4 : 1; let escritos = 0;
  // O que a equipe marcou na tela (cartão, nome, carimbo) entra mesmo com o gancho desenhado, até duas vezes.
  const marcados = new Set(["cartao", "nome", "carimbo"].filter((e) => op.elementos.includes(e)).flatMap((e) => DE_ELEMENTO[e])), vezes = {};
  pecas = pecas.filter((p) => !TEXTOS.includes(p.tipo) || (marcados.has(p.tipo) ? (vezes[p.tipo] = (vezes[p.tipo] ?? 0) + 1) <= 2 : !abertura && (p.tipo === dono || marcados.has(dono)) && ++escritos <= teto));
  // Peça que precisa de tempo antes da primeira palavra (o cartão entra e só depois escreve).
  const antes = (p) => (["notas", "medidor", "comando", "busca"].includes(p.tipo) ? 1.3 : 0);
  const fundo = (p) => p.tipo === "imagem" && op.pessoa === "recortada"; // imagem de fundo convive com as outras peças
  for (const grupo of [pecas.filter(fundo), pecas.filter((p) => !fundo(p))]) {
    grupo.sort((x, y) => x.em - y.em);
    for (let i = 1; i < grupo.length; i++) {
      const a = grupo[i - 1], b = grupo[i], livre = b.em - antes(b) - (a.tipo === "imagem" && b.tipo === "imagem" ? 0 : 0.15);
      if (a.sai <= livre) continue;
      const ultima = Math.max(...[...(a.itens ?? []), ...(a.partes ?? []), ...(a.acoes ?? []), ...(a.chamada ? [a.chamada] : [])].map((x) => x.em + 0.8), a.em + (MIN[a.tipo] ?? 0.9));
      if (livre >= ultima) a.sai = +livre.toFixed(3);
      else { avisos.push(`tirei ${b.tipo} em ${b.em.toFixed(1)} s, que entrava em cima de ${a.tipo}`); b.fora = true; grupo.splice(i--, 1); }
    }
  }
  pecas = pecas.filter((p) => !p.fora).sort((x, y) => x.em - y.em).map((p, i) => ({ id: `p${i + 1}`, ...p }));
  return { pecas, final, avisos };
}

/** Todo texto nosso que aparece na tela, para a conferência e para o revisor. */
export const textosNaTela = (pecas, final) => [...pecas.flatMap((a) => [a.principal, a.texto, a.rotulo, a.titulo, a.termo, a.chamada?.texto, ...(a.itens ?? []).map((i) => i.texto), ...(a.partes ?? []).map((i) => i.rotulo), ...(a.acoes ?? []).map((i) => i.leitura)]), final?.titulo, final?.sub, final?.botao].filter(Boolean);
