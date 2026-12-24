// O Designer recebe só as fotos confirmadas do post. Não toca a internet nem o banco.
import assert from "node:assert/strict";
import { fotosDaArte } from "../especialistas/verificador/verificar.mjs";
const cliente = { fotos: [{ id: "a.png" }, { id: "b.png" }] };
const arte = (entrada) => fotosDaArte({ tipo: "criar_arte", cliente, entrada }).map((f) => f.id);
assert.deepEqual(arte({}), ["a.png", "b.png"]); // arte avulsa: todas
assert.deepEqual(arte({ post_id: "p" }), []); // post sem material: nenhuma
assert.deepEqual(arte({ post_id: "p", material: { fotos: [{ id: "c.png" }, { id: "../x" }] } }), ["c.png"]);
assert.deepEqual(arte({ post_id: "p", ajuste_pedido: "mais claro" }), ["a.png", "b.png"]); // ajuste de post antigo
assert.deepEqual(arte({ post_id: "p", ajuste_pedido: "x", material: { fotos: [{ id: "c.png" }] } }), ["c.png"]);
assert.equal(arte({ post_id: "p", material: { fotos: Array.from({ length: 20 }, (_, i) => ({ id: `${i}.png` })) } }).length, 12);
console.log("Material da arte (verificador): tudo certo");
