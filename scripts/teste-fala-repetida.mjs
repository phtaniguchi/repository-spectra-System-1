// Fala repetida ou recomeçada na edição de Reels. Uso: node scripts/teste-fala-repetida.mjs
import assert from "node:assert"; import { acharRepeticoes, lerFala, tirarDoCorte, tirarRepeticoes } from "../especialistas/verificador/repeticoes-edicao.mjs";
const fala = (s, de = 0) => lerFala({ words: s.split(" ").map((text, i) => ({ text, start: de + i, end: de + i + 0.8 })) });
const achou = (s) => acharRepeticoes(fala(s)).map((x) => x.texto);
for (const s of ["palavra por palavra", "cada erro, cada pausa", "não é preço, não é prazo", "eu gravei e a IA editou"]) assert.deepEqual(achou(s), [], s);
assert.deepEqual(achou("não fui eu foi um IA foi uma IA que roda"), ["foi um IA"]);
assert.deepEqual(achou("eu fui no eu fui no mercado"), ["eu fui no"]);
const T = [{ id: "m01", source: "v1", start: 0, end: 12 }], F = { v1: fala("não fui eu foi um IA foi uma IA que roda") };
const r = tirarRepeticoes(T, F); assert.deepEqual(r.tiradas, ["foi um IA"]); assert.deepEqual(r.trechos.map((t) => [t.id, t.start, t.end]), [["m01", 0, 2.9], ["m02", 5.9, 12]]);
assert.equal(tirarRepeticoes(T, F, ["foi um IA, foi uma IA"]).tiradas.length, 0); // ênfase de propósito fica
const c = tirarDoCorte(T, F.v1, [{ source: "v1", src_start: 0, out_start: 0, out_end: 12 }]); assert.equal(c.trechos.length, 2); assert.ok(Math.abs(c.trechos[1].start - 5.9) < 0.01);
// entre duas gravações: a repetição na emenda também sai
const d = tirarRepeticoes([{ id: "m01", source: "v1", start: 0, end: 6 }, { id: "m02", source: "v2", start: 0, end: 7 }], { v1: fala("não fui eu foi um IA"), v2: fala("foi uma IA que roda aqui sempre") });
assert.deepEqual(d.trechos.map((t) => [t.source, t.start]), [["v1", 0], ["v2", 0]]);
console.log("fala repetida: ok");
