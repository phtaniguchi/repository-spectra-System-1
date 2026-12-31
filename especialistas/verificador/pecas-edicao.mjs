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
  // O estilo sugere a legenda e o gancho que combinam com ele; o que a equipe marcou vale mais.
  for (const [k, v] of Object.entries(estiloDe(r).sugere ?? {})) if (!r.dito.includes(k)) r[k] = v;
  separarLegenda(r); aplicarEstiloDoVideo(r);
  r.detalhe = txt(b.detalhe, 600); r.livre = txt(b.livre, 2000);
  // O jeito guardado no cliente: a cor da palavra forte, o que manter e o que não usar.
  r.cor = /^#[0-9a-f]{6}$/i.test(b.cor) ? b.cor.toLowerCase() : ""; r.manter = txt(b.manter, 600); r.evitar = txt(b.evitar, 600);
  return r;
}
export const modeloDe = (op) => LISTA.modelos.find((m) => m.id === op.modelo);

export const estiloDe = (op) => LISTA.estilos.find((e) => e.id === op.estilo);
function aplicarEstiloDoVideo(r) {
  const e = estiloDe(r); Object.assign(r, e.muda);
  if (e.base && !r.dito.includes("elementos")) r.elementos = r.elementos.filter((x) => e.base.includes(x));
  if (e.so) r.elementos = r.elementos.filter((x) => e.so.includes(x));
  else r.elementos = [...new Set([...r.elementos, ...(e.imagens || !r.dito.includes("elementos") ? e.soma ?? [] : [])])].filter((x) => !(e.tira ?? []).includes(x));
}
/** Na tela a legenda é uma escolha só; aqui o desenho dela (impacto, fita...) é um jeito da legenda grande. */
const DESENHOS = ["impacto", "caixa", "gigante", "pulso", "fita", "papelaria"];
function separarLegenda(r) { if (DESENHOS.includes(r.legenda)) { r.estilo_legenda = r.legenda; r.legenda = "grande"; } else r.estilo_legenda ??= "padrao"; }

/** O que o Claude escolheu no lugar da equipe (roteiro, referência): só entra no que ela não marcou, e só opção que existe. */
export function completarOpcoes(op, escolha, soProntas = false) {
  const r = { ...op }, sugere = escolha?.estilo ? {} : estiloDe(op).sugere ?? {}; // sem "estilo" é o Claude completando: o que o estilo sugere fica
  for (const i of ITENS) {
    if (op.dito.includes(i.id) || i.id in sugere || ["entrega", "aberturas", "musica", "ruido", "pessoa"].includes(i.id)) continue;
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
  if (!imagens.some((i) => !i.video)) t.delete("imagem");
  if (imagens.some((i) => i.video)) t.add("cena");
  if (op.modelo === "pergunta") t.add("pergunta");
  if (["destaque", "limpa"].includes(op.estilo) || op.gancho === "fala") t.add("destaque");
  if (op.estilo === "camadas") t.add("camada");
  if (op.estilo === "explicacao") { t.add("mapa"); t.delete("imagem"); }
  if (op.modelo === "pergunta" || op.gancho === "fala") return t;
  if (op.gancho === "grande") t.add("lettering"); else if (op.gancho !== "sem") t.add("gancho");
  return t;
}

const FORMATO = {
  ilustracao: `{"tipo":"ilustracao","o_que":"o que aparece e o que acontece, em 1 ou 2 frases concretas","onde":"pessoa ou cheia","em":8.4,"sai":12.4} (desenho animado do que é falado, feito para este vídeo; "pessoa": aparece junto com ela; "cheia": tela toda, a voz continua, no máximo uma a cada 15 segundos; de 2,5 a 6 segundos)`,
  destaque: `{"tipo":"destaque","frase":"de 2 a 7 palavras seguidas, exatamente como estão na fala","palavra":"a que pesa: 1 palavra, ou 2 curtas","em":3.1} (a frase falada toma o lugar da legenda, com a palavra enorme; "em" é o tempo da primeira palavra da frase; termine onde a pessoa respira ou fecha a ideia)`,
  camada: `{"tipo":"camada","palavra":"UMA palavra dita na fala, de 3 a 9 letras","em":3.1,"sai":5.6} ou {"tipo":"camada","o_que":"o objeto que aparece atrás dela, em 1 frase concreta","em":3.1,"sai":6.5}IMAGEM_ATRAS (fica atrás da pessoa, na cena de verdade, com ela na frente; "em" é quando a palavra é dita; de 1,8 a 5 segundos)`,
  mapa: `{"tipo":"mapa","partes":[{"o_que":"o que se vê nesta parte, em 1 frase concreta","em":4.2},{"numero":"30","unidade":"dias","em":7.5}IMAGEM_MAPA],"em":4,"sai":19} (tela cheia, só na voz: um espaço único em que a câmera anda de uma parte para a outra; de 2 a 7 partes, com 2 s ou mais entre elas, cada uma na palavra que fala dela; "numero" só se foi dito; a primeira parte entra junto com a peça)`,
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
  cena: `{"tipo":"cena","cena":"cena1","mostra":"o que se vê neste pedaço","fala":"a frase exata da fala que combina com ele","inicio":3.5,"encaixe":"cheia ou inteira","foco":0.5,"em":5,"sai":8} (vídeo de apoio em tela cheia, sem o som dele: a voz e a legenda continuam; "inicio" é o segundo da cena em que o pedaço começa; "encaixe": "cheia" preenche a tela e corta as sobras, para cena em pé ou assunto que cabe no meio; "inteira" mostra o quadro todo na largura, sobre ele mesmo desfocado, para tela de computador, texto ou coisa larga; "foco" só vale na cheia: onde está o assunto na largura do quadro, de 0, esquerda, a 1, direita)`,
  final: `{"tipo":"final","titulo":"a chamada, até 4 palavras","sub":"uma linha curta, até 5 palavras, ou vazio","botao":"até 3 palavras"} (cartão no fim, depois da fala; só repete a chamada dita ou a do roteiro)`,
};
/** O formato de cada peça, com a parte das imagens só quando o post tem imagem. */
const formato = (k, imagens) => { const tem = imagens.some((i) => !i.video); return FORMATO[k].replace("IMAGEM_ATRAS", tem ? ' ou {"tipo":"camada","imagem":"img1","fala":"a frase exata da fala que fala dela","em":3.1,"sai":6.5}' : "").replace("IMAGEM_MAPA", tem ? ',{"imagem":"img1","fala":"a frase exata da fala que fala dela","em":11}' : ""); };
const FORCA = { poucas: "Uma peça destaque a cada 8 a 10 segundos.", medias: "Uma peça destaque a cada 4 a 6 segundos.", muitas: "Uma peça destaque a cada 3 a 4 segundos." }, CADA = { poucas: 7, medias: 4, muitas: 2.6 }, forcaDe = (op) => (op.estilo === "limpa" ? "poucas" : op.forca ?? "medias");
const RITMO = { calmo: "Ritmo calmo: algo novo na tela a cada 7 a 10 segundos.", equilibrado: "Ritmo equilibrado: algo novo na tela a cada 5 a 7 segundos.", rapido: "Ritmo rápido: algo novo na tela a cada 3 a 5 segundos." };

/** A parte do pedido que diz como este vídeo deve ficar. */
export function pedidoDeEstilo(op, imagens = [], extra = "") {
  const m = modeloDe(op), t = tiposPermitidos(op, imagens);
  return [`COMO A EQUIPE QUER ESTE VÍDEO: ${m.nome}. ${m.orientacao ?? ""}\n${estiloDe(op).orientacao ?? ""}`, RITMO[op.ritmo],
    t.has("destaque") ? `${op.gancho === "fala" ? "O gancho é a peça destaque: a primeira começa na primeira frase do vídeo. " : ""}${["destaque", "limpa"].includes(op.estilo) ? `${FORCA[forcaDe(op)]} Escolha a palavra que alguém lembraria no dia seguinte: número, resultado, problema, nome, virada. Nunca artigo, preposição ou verbo fraco. Lida sozinha, sem o resto do vídeo, a frase tem que dizer o mesmo que a pessoa disse: nunca corte uma negação ao meio (de \"seria impossível você não ganhar\", destaque \"seria impossível\", jamais \"você não ganhar\"). Distribua até o fim, sem repetir a mesma palavra.` : "Só essa: nenhuma outra peça destaque no vídeo."}` : "",
    op.gancho === "fala" ? "" : op.gancho === "sem" ? "Sem gancho escrito: nada na tela nos primeiros 3 segundos." : op.modelo === "pergunta" ? "" : t.has("gancho") ? "O gancho dos primeiros 3 segundos usa a peça gancho." : "O gancho dos primeiros 3 segundos usa a peça lettering, no topo.",
    `REGRAS DO PEDRO, acima de qualquer outra:
${["destaque", "limpa"].includes(op.estilo) ? "- A peça destaque não é caixa de texto: ela é a própria legenda, crescida. Conta como o texto daquele instante.\n" : ""}${(["destaque", "limpa"].includes(op.estilo) || t.has("cena")) && !t.has("ilustracao") && !t.has("imagem") ? "" : `- Mostre, não escreva. Se a fala fala de uma coisa que dá para ver, ela vira ilustração${t.has("imagem") ? " ou imagem do post" : ""}, não texto. Ex.: "virou um espectro de luz" é um espectro de luz na tela, nunca a frase escrita.\n`}- A legenda aparece do começo ao fim, sozinha. Além dela, no máximo um texto por vez, sempre do mesmo tipo no vídeo inteiro. Nada de caixa de texto nova a cada frase.
- Imagem só entra se a fala fala do que ela mostra, e nunca leva texto em cima.
${t.has("ilustracao") ? `- A maior parte das peças é ilustração. Escolha coisas concretas e fáceis de reconhecer, com começo, meio e fim no movimento. Distribua até o fim do vídeo: nenhum trecho de mais de ${op.ritmo === "calmo" ? 10 : 6} segundos só com a pessoa falando.` : ""}`,
    `Peças que valem neste vídeo (nenhuma outra, mesmo que a habilidade cite):\n${Object.keys(FORMATO).filter((k) => t.has(k)).map((k) => `- ${k === "ilustracao" && op.estilo === "animacoes" ? formato(k, imagens).replace(", no máximo uma a cada 15 segundos", "") : formato(k, imagens)}`).join("\n")}`,
    t.has("cena") ? `Cenas de apoio, para abrir com Read antes de decidir. Cada folha tem quadros da cena, da esquerda para a direita e de cima para baixo, com o segundo escrito em cada um:\n${imagens.filter((i) => i.video).map((i) => `- ${i.nome}: ${i.ver} (${i.original}, ${i.seg.toFixed(1)} s, ${i.w > i.h ? "deitada" : "em pé"})`).join("\n")}\nEscolha o pedaço mais nítido e com movimento, não o começo tremido. Nunca repita o mesmo pedaço. Cena que não combina com nenhuma fala fica de fora: diga na nota. Dado pessoal, placa, tela ou rosto de cliente que não devia aparecer: não use e diga na nota.` : "",
    (t.has("imagem") || t.has("camada") || t.has("mapa")) && imagens.some((i) => !i.video) ? `Imagens do post, para abrir com Read antes de decidir:\n${imagens.filter((i) => !i.video).map((i) => `- ${i.nome}: ${i.ver} (${i.original})`).join("\n")}\nUse só imagem que combina com a fala. Texto ou dado pessoal de outra pessoa visível na imagem: não use e diga na nota.` : "",
    extra].filter(Boolean).join("\n");
}

const junta = (x) => String(x ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9%$]/g, "");
const emPalavras = (x) => txt(x, 120).split(" ").filter((w) => junta(w));
/** Acha a frase na fala, perto do tempo pedido, e devolve cada palavra com o tempo em que é dita. "cala" é até quando a legenda pequena fica fora; "sai" dá tempo de ler a palavra grande. */
export function acharDestaque(frase, palavra, em, fala, dur) {
  const f = emPalavras(frase), g = emPalavras(palavra).map(junta), n = f.length;
  if (n < 1 || n > 9 || !g.length || g.length > 2) return null;
  let melhor = null;
  for (let i = 0; i + n <= fala.length; i++) {
    const iguais = f.filter((w, k) => junta(w) === junta(fala[i + k].text)).length, longe = Math.abs(fala[i].start - em);
    if (iguais < Math.ceil(n * 0.7) || longe > 3) continue; // a transcrição pode ter errado uma palavra que o Claude corrigiu
    const nota = iguais / n - longe * 0.1; if (!melhor || nota > melhor.nota) melhor = { i, nota };
  }
  if (!melhor) return null;
  const ps = f.map((w, k) => ({ t: w.replace(/[.,;:]+$/, ""), em: fala[melhor.i + k].start })), k0 = ps.findIndex((_, k) => g.every((x, j) => junta(ps[k + j]?.t) === x));
  if (k0 < 0 || g.join("").length < 2 || g.join("").length > 14) return null;
  const fim = melhor.i + n, forte = ps[k0].em, cala = Math.min(fala[fim] ? fala[fim].start - 0.03 : dur, (fala[fim - 1].end ?? fala[fim - 1].start + 0.4) + 0.7), ate = Math.min(dur, Math.max(cala, forte + 1.1));
  if (ate - forte < (fim >= fala.length ? 0.2 : 0.6)) return null; // no fim, o último quadro ainda fica parado um instante
  return { texto: ps.map((x) => x.t).join(" "), palavra: ps.slice(k0, k0 + g.length).map((x) => x.t).join(" "), partes_ditas: ps.map((x, k) => ({ ...x, em: +x.em.toFixed(3), ...(k >= k0 && k < k0 + g.length ? { forte: true } : {}) })), em: ps[0].em, cala: +cala.toFixed(3), sai: +ate.toFixed(3) };
}

const TEXTOS = ["lettering", "rotulo", "carimbo", "cartao"];
const MIN = { camada: 1.4, mapa: 4, ilustracao: 2, imagem: 1.8, cena: 1.2, notas: 2.5, medidor: 2.2, comando: 2.2, busca: 3, esquema: 3.5, lettering: 1, gancho: 1.5, pergunta: 2.5, cartao: 1.4 };

/** Confere cada peça: tipo permitido, textos e tempos. Uma peça por vez: a que entra depois encurta ou tira a anterior. Devolve { pecas, final, avisos }. */
export function conferirPecas(lista, dur, op, imagens = [], fala = []) {
  const vale = tiposPermitidos(op, imagens), t = (x) => { const n = num(x); return n === null ? null : Math.min(Math.max(n, 0), dur); }, avisos = [];
  let pecas = [], final = null;
  for (const a of Array.isArray(lista) ? lista.slice(0, 60) : []) {
    if (!a || !vale.has(a.tipo)) continue;
    if (a.tipo === "final") { const titulo = txt(a.titulo, 28); if (titulo) final = { titulo, sub: txt(a.sub, 34), botao: txt(a.botao, 20) || "Saiba mais" }; continue; }
    const em = t(a.em); let sai = t(a.sai); if (em === null) continue;
    const p = { tipo: a.tipo, em };
    if (a.tipo === "lettering") { p.principal = txt(a.principal, 60); if (!p.principal) continue; p.posicao = a.posicao === "base" ? "base" : "topo"; p.estilo = "bloco"; }
    if (a.tipo === "destaque") {
      const d = acharDestaque(a.frase ?? a.texto, a.palavra, em, fala, dur); if (!d) { avisos.push(`tirei o destaque "${txt(a.frase ?? a.texto, 60)}": não achei na fala ou não dava tempo de ler`); continue; }
      Object.assign(p, d); sai = d.sai;
    }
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
    if (a.tipo === "camada") {
      const palavra = txt(a.palavra, 20).replace(/[.,;:!?"]/g, ""), img = imagens.find((i) => !i.video && i.nome === a.imagem);
      if (palavra) {
        // A palavra é dita mesmo, e entra na hora em que é dita.
        const alvo = junta(palavra), w = fala.filter((x) => junta(x.text) === alvo && Math.abs(x.start - em) <= 3).sort((x, y) => Math.abs(x.start - em) - Math.abs(y.start - em))[0];
        if (palavra.includes(" ") || alvo.length < 2 || alvo.length > 11 || !w) { avisos.push(`tirei a camada "${palavra}": não achei na fala ou não cabe atrás da pessoa`); continue; }
        p.palavra = palavra; p.em = +Math.max(0, w.start - 0.05).toFixed(3);
      } else if (img) { if (txt(a.fala, 200).length < 6) { avisos.push(`tirei ${a.imagem}: sem fala ligada a ela`); continue; } p.imagem = img.nome; }
      else { p.o_que = txt(a.o_que, 400); if (p.o_que.length < 8) continue; }
      sai = Math.min(Math.max(sai ?? 0, p.em + (p.palavra ? 1.8 : 2.4)), p.em + 5, dur);
    }
    if (a.tipo === "mapa") {
      p.partes = (Array.isArray(a.partes) ? a.partes : []).slice(0, 7).map((x) => {
        const quando = t(x?.em), img = imagens.find((i) => !i.video && i.nome === x?.imagem), o_que = txt(x?.o_que, 400), numero = txt(x?.numero, 9);
        return quando === null ? null : numero && /\d/.test(numero) ? { numero, unidade: txt(x.unidade, 16), em: quando } : img && txt(x.fala, 200).length >= 6 ? { imagem: img.nome, em: quando } : o_que.length >= 8 ? { o_que, em: quando } : null;
      }).filter(Boolean).sort((x, y) => x.em - y.em).filter((x, i, l) => { const ok = !i || x.em - l[i - 1].em >= 1.5; if (!ok) l[i] = l[i - 1]; return ok; });
      if (p.partes.length < 2) continue;
      p.em = Math.min(em, p.partes[0].em); if (p.partes[0].em - p.em > 1) p.em = p.partes[0].em; p.partes[0].em = p.em;
      sai = Math.max(sai ?? 0, Math.min(dur, p.partes.at(-1).em + 2));
    }
    if (a.tipo === "ilustracao") { p.o_que = txt(a.o_que, 400); if (p.o_que.length < 8) continue; p.onde = a.onde === "cheia" ? "cheia" : "pessoa"; sai = Math.min(sai ?? em + 3.5, em + 7); }
    if (a.tipo === "imagem") {
      p.imagem = imagens.find((i) => i.nome === a.imagem)?.nome; if (!p.imagem) continue; if (txt(a.fala, 200).length < 6) { avisos.push(`tirei ${a.imagem}: sem fala ligada a ela`); continue; } p.mostra = txt(a.mostra, 120);
      const d = Array.isArray(a.detalhe) && a.detalhe.length === 4 ? a.detalhe.map(num) : null;
      if (d && d.every((x) => x !== null && x >= 0 && x <= 1) && d[2] >= 0.08 && d[3] >= 0.08 && d[0] + d[2] <= 1.001 && d[1] + d[3] <= 1.001) p.detalhe = d;
    }
    if (a.tipo === "cena") {
      const c = imagens.find((i) => i.video && i.nome === a.cena); if (!c) continue; if (txt(a.fala, 200).length < 6) { avisos.push(`tirei ${a.cena}: sem fala ligada a ela`); continue; }
      p.cena = c.nome; p.mostra = txt(a.mostra, 120); p.encaixe = a.encaixe === "inteira" ? "inteira" : "cheia"; p.foco = Math.min(1, Math.max(0, num(a.foco) ?? 0.5)); p.inicio = Math.max(0, num(a.inicio) ?? 0);
      sai = Math.min(sai ?? em + 3, em + 8);
      // Pedaço que passa do fim da cena começa mais cedo; cena mais curta que o trecho encurta a peça.
      if (p.inicio + (sai - em) > c.seg - 0.1) p.inicio = Math.max(0, +(c.seg - 0.1 - (sai - em)).toFixed(3));
      sai = Math.min(sai, em + c.seg - 0.1 - p.inicio);
      if (pecas.some((x) => x.cena === p.cena && p.inicio < x.inicio + (x.sai - x.em) - 0.3 && p.inicio + (sai - em) > x.inicio + 0.3)) { avisos.push(`tirei ${a.cena} em ${em.toFixed(1)} s: o mesmo pedaço já apareceu`); continue; }
      if (sai - em < MIN.cena) continue;
    }
    p.sai = sai ?? Math.min(dur, p.em + Math.max(2.2, MIN[p.tipo] ?? 1.5));
    if (p.sai - p.em < 0.6) continue;
    pecas.push(p);
  }
  // Duas explicações quase seguidas são uma só: a pessoa não volta para um pisca no meio.
  const mapas = pecas.filter((p) => p.tipo === "mapa").sort((x, y) => x.em - y.em);
  for (let i = mapas.length - 1; i > 0; i--) if (mapas[i].em - mapas[i - 1].sai < 2 && mapas[i].em >= mapas[i - 1].partes.at(-1).em + 1.5 && mapas[i].partes.length + mapas[i - 1].partes.length <= 7) { mapas[i - 1].partes.push(...mapas[i].partes); mapas[i - 1].sai = mapas[i].sai; pecas = pecas.filter((p) => p !== mapas[i]); }
  // Um jeito só de escrever no vídeo inteiro: fica o tipo de texto mais usado.
  const conta = (t) => pecas.filter((p) => p.tipo === t).length, dono = [...TEXTOS].sort((a, b) => conta(b) - conta(a))[0];
  // O cartão da pergunta e o gancho desenhado já são o texto do vídeo: depois deles, só legenda e imagem.
  const abertura = pecas.some((p) => p.tipo === "gancho" || p.tipo === "pergunta"), teto = op.modelo === "frases" ? 4 : 1; let escritos = 0;
  // O que a equipe marcou na tela (cartão, nome, carimbo) entra mesmo com o gancho desenhado, até duas vezes.
  const marcados = new Set(["cartao", "nome", "carimbo"].filter((e) => op.elementos.includes(e)).flatMap((e) => DE_ELEMENTO[e])), vezes = {};
  pecas = pecas.filter((p) => !TEXTOS.includes(p.tipo) || (marcados.has(p.tipo) ? (vezes[p.tipo] = (vezes[p.tipo] ?? 0) + 1) <= 2 : !abertura && (p.tipo === dono || marcados.has(dono)) && ++escritos <= teto));
  // Palavra forte em toda frase deixa de ser forte: no máximo tantas quantas a equipe pediu, com legenda pequena entre elas, e a mesma palavra só uma vez.
  const maximo = ["destaque", "limpa"].includes(op.estilo) ? Math.max(1, Math.round(dur / CADA[forcaDe(op)])) : 1, ditas = new Set(); let fortes = 0, calou = -9;
  pecas = pecas.sort((x, y) => x.em - y.em).filter((p) => { if (p.tipo !== "destaque") return true; const k = junta(p.palavra); if (fortes >= maximo || ditas.has(k) || p.em - calou < 1.2) return false; ditas.add(k); fortes++; calou = p.cala; return true; });
  // Atrás da pessoa é surpresa: de tempos em tempos, e a mesma palavra só uma vez.
  const atras = new Set(); let ultima = -9;
  pecas = pecas.filter((p) => { if (p.tipo !== "camada") return true; const k = junta(p.palavra); if (p.em - ultima < 4 || (k && atras.has(k))) return false; atras.add(k); ultima = p.em; return true; });
  // Peça que precisa de tempo antes da primeira palavra (o cartão entra e só depois escreve).
  const antes = (p) => (["notas", "medidor", "comando", "busca"].includes(p.tipo) ? 1.3 : 0);
  const fundo = (p) => p.tipo === "imagem" && op.pessoa === "recortada"; // imagem de fundo convive com as outras peças
  for (const grupo of [pecas.filter(fundo), pecas.filter((p) => !fundo(p))]) {
    grupo.sort((x, y) => x.em - y.em);
    for (let i = 1; i < grupo.length; i++) {
      const a = grupo[i - 1], b = grupo[i], livre = b.em - antes(b) - (["imagem", "cena"].includes(a.tipo) && ["imagem", "cena"].includes(b.tipo) ? 0 : 0.15);
      if (a.sai <= livre) continue;
      const ultima = Math.max(...[...(a.itens ?? []), ...(a.partes ?? []), ...(a.acoes ?? []), ...(a.chamada ? [a.chamada] : []), ...(a.partes_ditas ?? [])].map((x) => x.em + (a.partes_ditas ? 0.35 : 0.8)), a.em + (MIN[a.tipo] ?? 0.9));
      if (livre >= ultima) a.sai = +livre.toFixed(3);
      else { avisos.push(`tirei ${b.tipo} em ${b.em.toFixed(1)} s, que entrava em cima de ${a.tipo}`); b.fora = true; grupo.splice(i--, 1); }
    }
  }
  pecas = pecas.filter((p) => !p.fora).sort((x, y) => x.em - y.em).map((p, i) => ({ id: `p${i + 1}`, ...p }));
  return { pecas, final, avisos };
}

/** Todo texto nosso que aparece na tela, para a conferência e para o revisor. */
export const textosNaTela = (pecas, final) => [...pecas.flatMap((a) => [a.principal, a.texto, a.rotulo, a.titulo, a.termo, a.tipo === "camada" ? a.palavra : "", a.chamada?.texto, ...(a.itens ?? []).map((i) => i.texto), ...(a.partes ?? []).flatMap((i) => [i.rotulo, i.numero, i.unidade]), ...(a.acoes ?? []).map((i) => i.leitura)]), final?.titulo, final?.sub, final?.botao].filter(Boolean);
