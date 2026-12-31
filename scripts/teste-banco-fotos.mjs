// Escolha das fotos do banco, no Mac: grupos, leitura das respostas, retomada e o pedido inteiro. Não toca a internet nem o banco.
// Uso: node scripts/teste-banco-fotos.mjs            (só a lógica)
//      REAL=<pasta com .jpg> node scripts/teste-banco-fotos.mjs   (também com o Claude de verdade, numa cópia do agente; gasta um pouco da cota)
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { escolherFotos, gruposParaVer, lerEscolhas, lerVistas, promptDeEscolher } from "../especialistas/verificador/banco-fotos.mjs";
import { acharClaude, extrairJson, rodarClaude, SO_LEITURA } from "../especialistas/verificador/verificar.mjs";

const F = (n, x = {}) => ({ id: `f${n}`, arquivo: `f${n}.jpg`, usos: 0, ...x }), V = (d, q = "boa") => ({ olhar: { desc: d, qualidade: q } });
assert.deepEqual(gruposParaVer(Array.from({ length: 50 }, (_, i) => F(i))).map((g) => g.length), [24, 24, 2]);
assert.equal(gruposParaVer(Array.from({ length: 300 }, (_, i) => F(i))).flat().length, 192); assert.equal(gruposParaVer([F(1, V("já vista"))]).length, 0);
assert.deepEqual(lerVistas({ fotos: [{ n: 1, desc: " a  b " }, { n: 1, desc: "de novo" }, { n: 9, desc: "x" }, { n: "2", desc: "c", qualidade: "boa" }, null] }, [{ n: 1, id: "f1" }, { n: 2, id: "f2" }]), [{ id: "f1", desc: "a b", qualidade: "regular" }, { id: "f2", desc: "c", qualidade: "boa" }]);
const vistas = [F(1, V("mesa")), F(2, V("tremida", "ruim")), F(3, V("rua"))], posts = [{ id: "p1", titulo: "A", formato: "Carrossel" }, { id: "p2", titulo: "B", formato: "Estático" }, { id: "p3", titulo: "C", formato: "Estático" }];
let e = lerEscolhas({ posts: [{ post: 1, fotos: [3, 3, 2, 99, 1], motivo: "m" }, { post: 2, fotos: [1, 3] }] }, posts, vistas);
assert.deepEqual(e, { escolhas: [{ post: "p1", fotos: ["f3", "f1"], motivo: "m" }, { post: "p2", fotos: ["f1"], motivo: "" }], esquecidos: ["C"] });
assert.deepEqual(lerEscolhas({ posts: [{ post: 3, fotos: [2], falta: "x" }] }, [posts[2]].concat([]), vistas).esquecidos, ["C"]); // o número é o da lista
assert.ok(!promptDeEscolher({ hoje: "h", cliente: { nome: "X", whatsapp: "segredo" } }, posts, vistas).includes("segredo"));

// pedido inteiro, com tudo de mentira: o que já foi visto não é visto de novo
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"), { writeFileSync } = await import("node:fs");
const rodar = async (fotos, claude, ps = posts) => {
  const feito = [], pasta = join(mkdtempSync(join(tmpdir(), "fotos-")), "x");
  const s = await escolherFotos({ id: "d", hoje: "h", cliente: {} }, pasta, "x", { log() {}, json: extrairJson, url: (a) => a, claude,
    baixar: async (u, destino) => { if (u === "f9.jpg") throw new Error("404"); writeFileSync(`${destino}.png`, png); return `${destino}.png`; },
    rpc: async (n, c) => { feito.push([n, c]); return n === "especialista_fotos" ? { fotos: structuredClone(fotos), posts: ps } : {}; } });
  assert.ok(!existsSync(pasta), "a pasta temporária ficou no Mac"); return [s, feito];
};
const chamadas = [], bom = async (p) => { chamadas.push(p); return { ok: true, texto: JSON.stringify(p.includes("Etapa 1") ? { fotos: [{ n: 1, desc: "nova", qualidade: "boa" }] } : { posts: [{ post: 1, fotos: [1], motivo: "m" }, { post: 2, fotos: [], falta: "Falta X" }, { post: 3, fotos: [2] }] }) }; };
let [s, f] = await rodar([F(5), F(9), F(1, V("mesa"))], bom);
assert.equal(s, "ok"); assert.deepEqual(f.map((x) => x[0]), ["especialista_fotos", "especialista_fotos_vistas", "especialista_entregar_fotos"]); assert.equal(chamadas.length, 2);
assert.deepEqual(f[2][1].p_escolhas, [{ post: "p1", fotos: ["f5"], motivo: "m" }, { post: "p2", falta: "Falta X" }, { post: "p3", fotos: ["f1"], motivo: "" }]);
[s, f] = await rodar([F(1, V("mesa"))], async () => ({ ok: false, cota: true, erro: "limite" })); assert.equal(s, "cota"); assert.equal(f.at(-1)[1].p_motivo, "cota");
[s, f] = await rodar([F(9)], bom); assert.equal(s, "erro"); assert.match(f.at(-1)[1].p_erro, /abrir nenhuma foto/);
[s, f] = await rodar([F(1, V("m"))], async () => ({ ok: true, texto: "não sei" })); assert.equal(s, "erro");
[s, f] = await rodar([F(1, V("m"))], async () => assert.fail("não devia chamar"), []); assert.equal(s, "ok");
console.log("Escolha das fotos (Mac): tudo certo");

if (process.env.REAL) {
  const casa = mkdtempSync(join(tmpdir(), "designer-")), origem = process.env.REAL; cpSync(new URL("../especialistas/agentes/designer", import.meta.url).pathname.replace(/%20/g, " "), casa, { recursive: true });
  const nomes = readdirSync(origem).filter((x) => /\.jpe?g$/i.test(x)).sort(), P = (id, titulo, formato, roteiro, direcao) => ({ id, titulo, formato, canal: "Feed", tema: titulo, roteiro, direcao });
  const ps = [P("carrossel", "Do peixe ao prato em 4 passos", "Carrossel", "Slide 1: Do peixe ao prato em 4 passos\nSlide 2: A cozinha prepara na hora\nSlide 3: A porção sai crocante, com limão\nSlide 4: Vai quente para a sua mesa", "Fotos reais da cozinha e do salão."),
    P("fachada", "Já sabe onde a gente fica?", "Estático", "Estamos te esperando. Vem almoçar no domingo.", "Foto da fachada com o letreiro."), P("nada", "Consulta sem dor existe", "Estático", "Tire suas dúvidas sobre a limpeza dos dentes.", "Foto de dentista atendendo um paciente no consultório.")];
  const t = Date.now(), bin = await acharClaude();
  const r = await escolherFotos({ id: "real", hoje: "2026-12-31", cliente: { nome: "Restaurante de teste", segmento: "restaurante de peixe", memoria: [] } }, join(casa, ".referencias/real"), ".referencias/real", { log: console.log, json: extrairJson, url: (a) => a,
    claude: async (p, turnos) => { const x = await rodarClaude(bin, casa, p, { ...SO_LEITURA, turnos }); console.log(`Claude: ${Math.round((Date.now() - t) / 1000)}s`, x.ok ? "ok" : x.erro); return x; },
    baixar: async (u, destino) => { copyFileSync(join(origem, u), `${destino}.jpg`); return `${destino}.jpg`; },
    rpc: async (n, c) => { if (n === "especialista_fotos") return { posts: ps, fotos: nomes.map((x) => ({ id: x, arquivo: x, usos: 0 })) }; console.log(n, JSON.stringify(c.p_vistas ?? c.p_escolhas ?? c, null, 1)); return {}; } });
  console.log("resultado:", r);
}
