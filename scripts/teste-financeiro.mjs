// Contas do Financeiro: vencimentos, equipe por projeto, divisão dos gastos e atrasos. Rode:  node scripts/teste-financeiro.mjs
import { build } from "esbuild"; import assert from "assert"; import path from "path"; import { fileURLToPath } from "url";
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const r = await build({ entryPoints: [path.join(raiz, "src/lib/financeiro.ts")], bundle: true, format: "esm", write: false });
const F = await import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"));
const v = (cada, inicio, dia, ym, fim) => F.vence({ cada, inicio, dia, fim }, ym);
assert.equal(v(1, "2027-01-31", 31, "2027-02"), "2027-02-28"); assert.equal(v(1, "2026-11-20", 5, "2026-11"), null); assert.equal(v(1, "2026-11-20", 5, "2026-12"), "2026-12-05");
assert.equal(v(0, "2027-01-09", 9, "2027-01"), "2027-01-09"); assert.equal(v(0, "2027-01-09", 9, "2027-02"), null); assert.equal(v(3, "2026-11-20", 5, "2027-03"), "2027-03-05"); assert.equal(v(3, "2026-11-20", 5, "2027-02"), null);
assert.equal(v(12, "2026-03-10", 10, "2027-03"), "2027-03-10"); assert.equal(v(1, "2026-01-10", 10, "2027-03", "2027-03-09"), null); assert.equal(v(1, "2026-01-10", 10, "2027-03", "2027-03-10"), "2027-03-10");
for (const [t, n] of [["1.200,50", 1200.5], ["1200,5", 1200.5], ["1200.50", 1200.5], ["1.200", 1200], ["R$ 129,90", 129.9], ["33", 33]]) assert.equal(F.lerValor(t), n, t); assert.ok(Number.isNaN(F.lerValor("")));
assert.equal(F.din(1200), "R$ 1.200"); assert.equal(F.din(-129.9), "−R$ 129,90");
const D = { baixas: [], contratos: [{ id: "k1", clienteId: "a", servico: "x", valor: 1000, cada: 1, inicio: "2026-12-05", dia: 5 }, { id: "k2", clienteId: "b", servico: "x", valor: 500, cada: 1, inicio: "2027-01-10", dia: 10 }],
  despesas: [{ id: "d1", nome: "IA", categoria: "Ferramentas", valor: 100, cada: 1, inicio: "2026-12-03", dia: 3 }, { id: "d2", nome: "Foto", categoria: "Outros", valor: 100.01, cada: 0, inicio: "2027-01-08", clientes: ["a", "b"] }],
  equipe: [{ id: "p1", nome: "Fixo", dia: 5, inicio: "2027-01-01", regras: [{ clienteId: "a", tipo: "fixo", valor: 150 }, { clienteId: "", tipo: "fixo", valor: 150, qtd: 2 }] }, { id: "p2", nome: "Pct", dia: 15, inicio: "2027-01-01", regras: [{ clienteId: "b", tipo: "pct", valor: 20 }] }] };
const hoje = "2027-01-10"; let m = F.resumo(D, "2027-01", hoje);
assert.equal(m.entra, 1500); assert.equal(m.sai, 100 + 100.01 + 450 + 100); assert.deepEqual(m.receitas.map((x) => x.s), ["atrasado", "hoje"]);
let c = F.porCliente(m); const l = (id) => c.linhas.find((x) => x.clienteId === id);
assert.equal(l("a").direto, 200.01); assert.equal(l("b").direto, 150); assert.equal(c.gerais, 400); assert.equal(F.cent(l("a").geral + l("b").geral), 400); assert.equal(F.cent(c.linhas.reduce((s, x) => s + x.sobra, 0)), m.lucro);
assert.equal(F.atrasadosAntes(D, "2027-01", hoje).receitas.length, 1); assert.equal(F.atrasadosAntes(D, "2027-01", hoje).gastos.length, 1);
// pago congela o valor, mesmo que o contrato mude depois; ajuste só do mês é dividido na mesma proporção
D.baixas = [{ id: "receita_k1_2027-01", valor: 900, pagoEm: "2027-01-06" }, { id: "equipe_p1_2027-01", valor: 600, ajustado: true }]; D.contratos[0].valor = 2000; m = F.resumo(D, "2027-01", hoje);
assert.equal(m.entra, 1400); assert.equal(m.recebido, 900); const g = m.gastos.find((x) => x.ref === "p1"); assert.deepEqual([g.valor, g.partes.a, g.partes[""]], [600, 200, 400]); assert.equal(F.resumo(D, "2027-02", hoje).entra, 2500);
const msg = F.mensagemCobranca({ ...F.receitasDoMes(D, "2026-12", hoje)[0] }, "Pedro", ""); assert.ok(msg.includes("venceu em 5 de dezembro") && !msg.includes("Pix")); assert.ok(F.linkWhatsApp({ whatsapp: "(19) 90000-0000" }, "oi").startsWith("https://wa.me/5519900000000?text=oi"));
// por projeto: todo mês, enquanto o cliente está ativo. O mês da saída e o da volta contam; os antigos não mudam
D.baixas = []; const p1 = (ym) => F.resumo(D, ym, hoje).gastos.find((x) => x.ref === "p1").valor; D.clientes = [{ id: "a", foraDe: [{ de: "2027-02-10", ate: "2027-05-03" }, { de: "2027-08-01", ate: null }] }];
assert.deepEqual(["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-08", "2027-09"].map(p1), [450, 450, 300, 300, 450, 450, 300]); D.clientes = [{ id: "a", foraDe: [{ de: null, ate: null }] }]; assert.equal(p1("2027-01"), 300);
console.log("ok: contas do financeiro");
