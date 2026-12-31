// Escolhas de edição do Reels no Mac: estilo, legenda e gancho viram as opções certas. Uso: node scripts/teste-estilos.mjs
import assert from "node:assert"; import { completarOpcoes, conferirPecas, resolverOpcoes, tiposPermitidos } from "../especialistas/verificador/pecas-edicao.mjs";
const r = (x) => resolverOpcoes(x), img = [{ nome: "img1" }];
let o = r({ modelo: "anuncio", estilo: "limpa" }); assert.deepEqual(o.elementos, ["final"]); assert.equal(o.pessoa, "cheia"); assert.ok(!tiposPermitidos(o, img).has("ilustracao"));
o = r({ modelo: "anuncio", estilo: "dividida" }); assert.equal(o.pessoa, "dividida"); assert.ok(["ilustracoes", "imagens", "final"].every((x) => o.elementos.includes(x)));
o = r({ modelo: "conteudo", estilo: "verde", elementos: ["ilustracoes", "frases"] }); assert.equal(o.pessoa, "recortada"); assert.deepEqual(o.elementos.sort(), ["frases", "imagens"]);
o = r({ modelo: "prova" }); assert.equal(o.estilo, "animacoes"); assert.equal(o.pessoa, "quadro");
o = r({ legenda: "fita" }); assert.equal(o.legenda, "grande"); assert.equal(o.estilo_legenda, "fita"); assert.ok(o.dito.includes("legenda"));
assert.equal(r({ legenda: "pequena" }).estilo_legenda, "padrao");
// o ajuste herda o desenho da legenda do vídeo anterior; o que a equipe marcou agora vale mais
assert.equal(completarOpcoes(r({}), { legenda: "grande", estilo_legenda: "pulso" }).estilo_legenda, "pulso");
o = completarOpcoes(r({ legenda: "pequena" }), { legenda: "grande", estilo_legenda: "pulso" }); assert.equal(o.legenda, "pequena"); assert.equal(o.estilo_legenda, "padrao");
// Destaque: traz a legenda e o gancho dele, mas a escolha da equipe vale mais
o = r({ modelo: "anuncio", estilo: "destaque" }); assert.equal(o.legenda, "pequena"); assert.equal(o.gancho, "fala"); assert.deepEqual(o.elementos, ["imagens", "final"]); assert.ok(tiposPermitidos(o, img).has("destaque") && !tiposPermitidos(o, img).has("lettering"));
o = r({ estilo: "destaque", legenda: "caixa", gancho: "sem", elementos: ["ilustracoes"] }); assert.equal(o.estilo_legenda, "caixa"); assert.equal(o.gancho, "sem"); assert.deepEqual(o.elementos, ["ilustracoes"]);
o = completarOpcoes(r({ estilo: "destaque" }), { legenda: "grande", gancho: "balao", ritmo: "rapido" }, true); assert.equal(o.gancho, "fala"); assert.equal(o.legenda, "pequena"); assert.equal(o.ritmo, "rapido"); // o Claude não desfaz o estilo
o = completarOpcoes(r({ estilo: "destaque" }), { estilo: "destaque", gancho: "sem", letra: "alta" }); assert.equal(o.gancho, "sem"); assert.equal(o.letra, "alta"); // o ajuste herda do vídeo anterior
const fala = "a gente juntou os dois virou um espectro de luz e a gente pensou".split(" ").map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }));
const D = (frase, palavra, em) => ({ tipo: "destaque", frase, palavra, em }), ver = (l, x = {}) => conferirPecas(l, 6, r({ estilo: "destaque", ...x }), [], fala).pecas;
let [d] = ver([D("virou um *espectro* de luz", "Luz.", 2.1)]); assert.equal(d.em, 2); assert.equal(d.palavra, "luz"); assert.equal(d.partes_ditas.length, 5); assert.ok(d.partes_ditas[4].forte); assert.ok(d.sai - d.partes_ditas[4].em >= 1); assert.ok(d.cala <= fala[10].start);
assert.equal(ver([D("frase que ninguém disse", "frase", 2)]).length, 0); assert.equal(ver([D("um espectro de luz", "gato", 2.4)]).length, 0);
assert.equal(ver([D("a gente juntou os dois", "juntou", 0), D("um espectro de luz", "luz", 2.4)], { forca: "poucas" }).length, 1); // no máximo o que a equipe pediu
assert.equal(ver([D("a gente juntou os dois", "gente", 0), D("a gente pensou", "gente", 4)]).length, 1); // a mesma palavra só uma vez
// Cenas reais: só pedaço que existe, com fala ligada a ele e sem repetir
o = r({ estilo: "reais" }); const cs = [{ nome: "cena1", video: true, seg: 6, ver: "", original: "a" }, { nome: "cena2", video: true, seg: 2.5, ver: "", original: "b" }]; assert.equal(o.legenda, "pequena"); assert.ok(!o.elementos.includes("ilustracoes")); assert.ok(tiposPermitidos(o, cs).has("cena") && !tiposPermitidos(o, cs).has("imagem") && !tiposPermitidos(o, img).has("cena"));
const C = (cena, em, sai, inicio, x = {}) => ({ tipo: "cena", cena, em, sai, inicio, fala: "a gente juntou os dois", ...x }), cen = (l) => conferirPecas(l, 30, o, cs, fala).pecas;
let c = cen([C("cena1", 3, 6, 5)]); assert.equal(c[0].inicio, 2.9); assert.equal(c[0].sai, 6); // começa antes para caber
c = cen([C("cena2", 3, 8, 0)]); assert.ok(Math.abs(c[0].sai - 5.4) < 0.01); // cena curta encurta a peça
assert.equal(cen([C("cena1", 3, 5, 1), C("cena1", 9, 11, 1.5)]).length, 1); assert.equal(cen([C("cena1", 3, 5, 0), C("cena1", 9, 11, 3)]).length, 2);
assert.equal(cen([C("cena9", 3, 5, 0), C("cena1", 3, 5, 0, { fala: "" })]).length, 0);
c = cen([C("cena1", 3, 5, 0), C("cena2", 5, 7, 0)]); assert.equal(c[0].sai, 5); // uma emenda na outra
// O jeito do cliente: cor da palavra forte, o que manter e o que não usar
o = r({ cor: "#F2B23A", manter: "tom calmo", evitar: "<b>zoom</b>" }); assert.equal(o.cor, "#f2b23a"); assert.equal(o.manter, "tom calmo"); assert.ok(!o.evitar.includes("<")); assert.equal(r({ cor: "red" }).cor, "");
const { estiloComCor, estiloDaMarca } = await import("../especialistas/verificador/editar.mjs"), kit = [{ hex: "#101014", proporcao: 60 }, { hex: "#ffffff", proporcao: 30 }, { hex: "#6a45c9", proporcao: 10 }];
assert.deepEqual(estiloComCor(kit, ""), estiloDaMarca(kit)); assert.equal(estiloComCor(kit, "#ffffff").base, "#ffffff"); assert.equal(estiloComCor(kit, "#ffffff").sobre_base, "#141014"); assert.equal(estiloComCor(kit, "#ffffff").destaque, estiloDaMarca(kit).destaque); assert.equal(estiloComCor([], "#f2b23a").base, "#f2b23a");
// Limpa: a frase falada em letra elegante, poucas vezes, e mais nada
o = r({ modelo: "conteudo", estilo: "limpa" }); assert.equal(o.legenda, "pequena"); assert.equal(o.gancho, "titulo"); assert.deepEqual([...tiposPermitidos(o, img)].sort(), ["destaque", "gancho"]);
assert.equal(conferirPecas([D("a gente juntou os dois", "juntou", 0), D("um espectro de luz", "luz", 2.4)], 6, o, [], fala).pecas.length, 1);
// Camadas: palavra que foi dita, na hora em que foi dita, sem repetir e com espaço entre uma e outra
o = r({ estilo: "camadas" }); const K = (l, i = []) => conferirPecas(l, 20, o, i, fala).pecas, cm = (x) => ({ tipo: "camada", em: 3, sai: 5, ...x });
assert.ok(tiposPermitidos(o, img).has("camada") && !tiposPermitidos(o, img).has("ilustracao") && !tiposPermitidos(o, img).has("imagem"));
[c] = K([cm({ palavra: "Luz!" })]); assert.equal(c.palavra, "Luz"); assert.ok(Math.abs(c.em - 3.55) < 0.01 && c.sai - c.em >= 1.79);
assert.equal(K([cm({ palavra: "gato" })]).length, 0); assert.equal(K([cm({ palavra: "espectro", em: 2.8 }), cm({ palavra: "luz", em: 3.6 })]).length, 1); assert.equal(K([cm({ o_que: "um sol nascendo" }), cm({ o_que: "uma balança grande", em: 8, sai: 11 })]).length, 2);
assert.equal(K([cm({ imagem: "img1" })], img).length, 0); assert.equal(K([cm({ imagem: "img1", fala: "virou um espectro" })], img)[0].imagem, "img1"); // foto só com fala ligada a ela
// Explicação animada: partes na ordem, com tempo entre elas; número só com número; duas quase seguidas viram uma
o = r({ estilo: "explicacao" }); const M = (partes, em, sai) => ({ tipo: "mapa", partes, em, sai }), q = (em, x = {}) => ({ o_que: "um prisma de vidro", em, ...x }), mp = (l) => conferirPecas(l, 30, o, [], fala).pecas;
[c] = mp([M([q(6), q(3), q(6.4), { numero: "dez", em: 9 }, { numero: "30", unidade: "dias", em: 12 }], 2.8, 14)]); assert.deepEqual(c.partes.map((x) => x.em), [2.8, 6, 12]); assert.equal(c.partes[2].numero, "30");
assert.equal(mp([M([q(3)], 3, 8)]).length, 0); c = mp([M([q(3), q(6)], 3, 8), M([q(9), q(12)], 9, 15)]); assert.equal(c.length, 1); assert.equal(c[0].partes.length, 4); assert.equal(c[0].sai, 15);
// A câmera calma cobre o trecho inteiro e nunca muda de tomada no meio do movimento
const { cameraCalma } = await import("../especialistas/verificador/editar.mjs"), bl = cameraCalma([{ cena: "tela_cheia", de: 0, ate: 6, zoom: 1 }, { cena: "prova", de: 6, ate: 8 }, { cena: "tela_cheia", de: 8, zoom: 1 }], [4, 7, 12], 15);
assert.deepEqual(bl.map((b) => b.de), [0, 4, 6, 8, 12]); assert.equal(bl.at(-1).ate, undefined); assert.ok(bl.filter((b) => b.zooms).every((b) => b.zooms[0].duracao <= 6.001 && b.zooms[0].em === b.de));
console.log("estilos: ok");
