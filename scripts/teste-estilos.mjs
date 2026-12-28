// Escolhas de edição do Reels no Mac: estilo, legenda e gancho viram as opções certas. Uso: node scripts/teste-estilos.mjs
import assert from "node:assert"; import { completarOpcoes, resolverOpcoes, tiposPermitidos } from "../especialistas/verificador/pecas-edicao.mjs";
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
console.log("estilos: ok");
