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
console.log("estilos: ok");
