import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowUpRight, ChevronDown, Clapperboard, Download, ExternalLink, File, Files as Files2, FileSignature, FileText, Folder, FolderCheck, FolderInput, FolderOpen, FolderPlus, HardDrive, Image, Images, Inbox, Music, Palette, PencilLine, Rocket, Search, Sparkles, Trash2, Upload, Video, type LucideIcon } from "lucide-react";
import { deleteDoc, getDoc, patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { useEnvio } from "@/lib/envio";
import { useGravacoes } from "@/lib/gravacao";
import { blobUrl, sb } from "@/lib/supabase";
import { useClientes } from "@/lib/hooks";
import { ehImagem, ehVideo, passaDoLimite } from "@/lib/anexos";
import { apagarVideo, espacoVideos, GRATIS_GB, MAX_VIDEO_GB, useEnviosCliente, videoUrl } from "@/lib/videos";
import { fmtDateTime, fmtDay, fmtSize, plural } from "@/lib/format";
import { bancoDeFotos, comPastaDoPost, FORA_DO_BANCO, pastasDosPosts, pedirFotos } from "@/lib/material";
import type { Arquivo, Doc, MidiaItem, Post } from "@/lib/types";
import { EnviosVideo } from "@/components/EnviosVideo";
import { EnviarMaterial } from "@/components/MaterialBruto";
import { Avatar, Bar, Confirm, Empty, Field, Modal, Seg, errMsg, useToast } from "@/components/ui";

const PADRAO = ["A usar", "Novos arquivos", "Usados", "Marca", "Contratos", "Onboarding"];
interface Captacao { clienteId: string; nome: string; brutos: MidiaItem[]; editados: MidiaItem[]; status?: "Organizando" | "Com o editor" | "Em revisão"; em: string }

/** A cor de cada pasta vem de `data-pasta` e a de cada tipo de arquivo, de `data-arq`, no app.css. */
const PASTA_ICONE: Record<string, LucideIcon> = { "A usar": Sparkles, "Novos arquivos": Inbox, Usados: FolderCheck, Marca: Palette, Contratos: FileSignature, Onboarding: Rocket };
const TIPO_ICONE = { imagem: Image, video: Video, audio: Music, documento: FileText, outro: File };
const tipoDe = (m: { nome?: string; tipo?: string }): keyof typeof TIPO_ICONE => {
  const x = { id: "", nome: m.nome ?? "", tipo: m.tipo ?? "" };
  return ehImagem(x) ? "imagem" : ehVideo(x) ? "video" : /^audio\//.test(x.tipo) || /\.(mp3|m4a|wav)$/i.test(x.nome) ? "audio" : /pdf|text|document|sheet|presentation|msword|excel|powerpoint/.test(x.tipo) || /\.(pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(x.nome) ? "documento" : "outro";
};
const extensao = (nome: string) => /\.([a-z0-9]{1,5})$/i.exec(nome)?.[1].toUpperCase() ?? "ARQUIVO";

/** Um arquivo: prévia no topo, nome e pasta no meio, portal e ações no pé. */
function Cartao({ a, usos, cid, pastas, marcado, onMarcar, onMover, onRenomear, onExcluir }: { a: Doc<Arquivo>; /** Em quantas artes a foto está. */ usos: number; cid: string; pastas: string[]; marcado: boolean; onMarcar: (on: boolean) => void; onMover: (pasta: string) => void; onRenomear: () => void; onExcluir: () => void }) {
  const tipo = tipoDe(a), Ic = TIPO_ICONE[tipo], abrir = a.assetId ? blobUrl(a.assetId) : a.url;
  const previa = !!a.assetId && /^image\/(png|jpe?g|webp|gif|svg|avif)/.test(a.tipo ?? "");
  const baixar = a.assetId ? blobUrl(a.assetId) : a.videoId ? `${videoUrl(a.videoId)}?baixar` : "";
  return (
    <article className="aq-card" data-arq={tipo} data-sel={marcado}>
      <a className="aq-previa" data-inteira={previa && a.pasta === "Marca"} href={abrir} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true">{previa ? <img src={abrir} alt="" loading="lazy" /> : <><Ic size={34} /><b>{extensao(a.nome)}</b></>}</a>
      <label className="aq-check"><input type="checkbox" aria-label={`Selecionar ${a.nome}`} checked={marcado} onChange={(e) => onMarcar(e.target.checked)} /></label>
      {a.postId && <Link className="aq-post" to={`/clientes/${cid}/conteudo?post=${a.postId}`} title="Abrir o post que usa este material">Material de post<ArrowUpRight size={13} aria-hidden="true" /></Link>}
      <div className="aq-corpo">
        <a href={abrir} title={a.nome} target="_blank" rel="noreferrer">{a.nome}</a>
        <small>{[fmtSize(a.tamanho), fmtDateTime(a.em)].filter(Boolean).join(" · ")}</small>
        {(!!usos || a.olhar?.desc) && <small title={a.olhar?.desc}>{usos ? `Usada em ${plural(usos, "post", "posts")}. ` : ""}{a.olhar?.desc}</small>}
        <label className="aq-mover"><FolderInput size={15} aria-hidden="true" /><select aria-label={`Mover ${a.nome} para outra pasta`} value={a.pasta} onChange={(e) => onMover(e.target.value)}>{pastas.map((p) => <option key={p}>{p}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>
      </div>
      <footer>
        <label className="chave" title="Liberar no portal do cliente"><input type="checkbox" role="switch" aria-label={`Liberar ${a.nome} no portal do cliente`} checked={!!a.portal} onChange={(e) => patchDoc<Arquivo>("arquivos", a.id, { portal: e.target.checked })} /><i aria-hidden="true" />{a.portal ? "No portal" : "Fora do portal"}</label>
        <span><button className="cerebro-lixo" aria-label={`Renomear ${a.nome}`} title="Renomear" onClick={onRenomear}><PencilLine size={16} /></button>
          {baixar && <a className="cerebro-lixo" href={baixar} download={a.assetId ? a.nome : undefined} aria-label={`Baixar ${a.nome}`} title="Baixar"><Download size={16} /></a>}
          <button className="cerebro-lixo" aria-label={`Excluir ${a.nome}`} title="Excluir" onClick={onExcluir}><Trash2 size={16} /></button></span>
      </footer>
    </article>
  );
}

export default function Files() {
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const { ativos: clientes } = useClientes();
  const cid = sp.get("cliente") ?? "";
  const cliente = clientes.find((c) => c.id === cid);
  const { items: guardados } = useDocs<Arquivo>("arquivos", [["clienteId", cid]], !!cid);
  const { items: posts } = useDocs<Post>("posts", [["clienteId", cid]], !!cid);
  const dosPosts = useMemo(() => pastasDosPosts(guardados, posts), [guardados, posts]);
  const arquivos = useMemo(() => comPastaDoPost(guardados, dosPosts), [guardados, dosPosts]);
  const dePost = new Map(dosPosts.map((x) => [x.nome, x.postId]));
  const { pastas: noMac } = useGravacoes(), envios = useEnviosCliente(cid), envio = useEnvio();
  const { items: caps } = useDocs<Captacao>("captacoes", [["clienteId", cid]], !!cid);
  const { items: cfg } = useDocs<{ pastas?: string[]; clienteId?: string }>("config");
  const extras = cfg.find((c) => c.id === `pastas-${cid}`)?.pastas ?? [];
  const pastasDePost = dosPosts.map((x) => x.nome).filter((x) => !extras.includes(x));
  const pastas = [...PADRAO, ...extras, ...pastasDePost];
  const [postsFechado, setPostsFechado] = useState(() => { try { return localStorage.getItem("arquivos-posts-recolhido") === "1"; } catch { return false; } });
  const recolher = (v: boolean) => { setPostsFechado(v); try { localStorage.setItem("arquivos-posts-recolhido", v ? "1" : "0"); } catch { /* sem armazenamento: vale só agora */ } };
  const [aba, setAba] = useState<"captacoes" | "final">("final");
  const [escolhida, setPasta] = useState(sp.get("pasta") ?? "");
  // O post pode mudar de nome com a tela aberta: a pasta dele é lembrada pelo post.
  const [doPost, setDoPost] = useState(sp.get("post") ?? "");
  const aberta = dosPosts.find((x) => x.postId === doPost), pasta = aberta?.nome ?? escolhida;
  const abrirPasta = (x: string) => { setDoPost(dePost.get(x) ?? ""); setPasta(x); };
  // Com muitas pastas, o roteiro abriria fora da tela.
  const painel = useRef<HTMLElement>(null);
  useEffect(() => { painel.current?.scrollIntoView({ block: "nearest" }); }, [aberta?.postId]);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [novaPasta, setNovaPasta] = useState<null | "final" | "captacao">(null);
  const [nome, setNome] = useState("");
  const [ren, setRen] = useState<Doc<Arquivo> | null>(null);
  const [del, setDel] = useState<string[] | null>(null);
  const [delPasta, setDelPasta] = useState<string | null>(null);
  const [delCap, setDelCap] = useState<Doc<Captacao> | null>(null);
  const list = useMemo(() => arquivos.filter((a) => !pasta || a.pasta === pasta).filter((a) => !q || `${a.nome} ${a.olhar?.desc ?? ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.em ?? "").localeCompare(a.em ?? "")), [arquivos, pasta, q]);

  const nVideos = arquivos.filter((a) => a.videoId).length;
  const [espaco, setEspaco] = useState<{ bytes: number; videos: number } | null>(null);
  useEffect(() => { espacoVideos().then(setEspaco).catch(() => setEspaco(null)); }, [nVideos]);

  const enviar = async (files: FileList | null, destino = "Novos arquivos") => {
    if (!files || !cid) return;
    if (!pastas.includes(destino)) destino = "Novos arquivos";
    try {
      const noBanco = !FORA_DO_BANCO.includes(destino), r = await envio.enviar(Array.from(files), { clienteId: cid, pasta: destino, original: !noBanco });
      r.avisos.forEach((m) => toast(m));
      if (r.fotos + r.outros) toast(`${plural(r.fotos + r.outros, "arquivo enviado", "arquivos enviados")}.`);
      if (!noBanco || !r.fotos) return;
      // Fotos novas no banco: os posts que esperavam começam a procurar. O envio já deu certo, mesmo que isto falhe.
      const n = await pedirFotos(cid).catch(() => 0);
      if (n) toast(`Procurando fotos para ${plural(n, "post que esperava", "posts que esperavam")}.`);
    } catch (e) { toast(errMsg(e)); }
  };
  /** Pasta de post não é gravada: o arquivo só fica ligado ao post. Tirar de lá à mão prende o arquivo na pasta escolhida. */
  const mover = (a: Doc<Arquivo>, destino: string) => patchDoc<Arquivo>("arquivos", a.id, dePost.has(destino) ? { postId: dePost.get(destino), pastaFixa: false } : { pasta: destino, ...(a.postId ? { pastaFixa: true } : {}) }).catch((e) => toast(errMsg(e)));
  const excluir = async (ids: string[]) => {
    try {
      for (const id of ids) { const a = arquivos.find((x) => x.id === id); if (a?.assetId) await sb.storage.from("midias").remove([a.assetId]); if (a?.videoId) await apagarVideo(a.videoId); await deleteDoc("arquivos", id); }
      toast(`${ids.length} arquivo(s) excluído(s).`); setSel([]); setDel(null);
    } catch (e) { toast(errMsg(e)); }
  };
  const criarPasta = async () => {
    if (!nome.trim()) return;
    if (novaPasta === "final" && pastas.some((p) => p.toLowerCase() === nome.trim().toLowerCase())) { toast("Já existe uma pasta com esse nome."); return; }
    try {
      if (novaPasta === "final") {
        const atual = await getDoc<{ pastas?: string[] }>("config", `pastas-${cid}`);
        await saveDoc("config", { clienteId: cid, pastas: [...(atual?.pastas ?? []), nome.trim()] }, `pastas-${cid}`);
      } else await saveDoc<Captacao>("captacoes", { clienteId: cid, nome: nome.trim(), brutos: [], editados: [], status: "Organizando", em: new Date().toISOString() });
      setNome(""); setNovaPasta(null); toast("Pasta criada.");
    } catch (e) { toast(errMsg(e)); }
  };
  /** Só pastas criadas pela equipe saem; as padrão ficam. Os arquivos da pasta vão para "Novos arquivos" (nada é apagado). */
  const excluirPasta = async (nomePasta: string) => {
    if (PADRAO.includes(nomePasta) || !extras.includes(nomePasta)) { setDelPasta(null); return; }
    try {
      const dentro = arquivos.filter((a) => a.pasta === nomePasta);
      for (const a of dentro) await patchDoc<Arquivo>("arquivos", a.id, { pasta: "Novos arquivos" });
      const atual = await getDoc<{ pastas?: string[] }>("config", `pastas-${cid}`);
      await saveDoc("config", { clienteId: cid, pastas: (atual?.pastas ?? []).filter((x) => x !== nomePasta) }, `pastas-${cid}`);
      if (pasta === nomePasta) abrirPasta("");
      toast(dentro.length ? `Pasta excluída. ${dentro.length} arquivo(s) foram para "Novos arquivos".` : "Pasta excluída.");
    } catch (e) { toast(errMsg(e)); } finally { setDelPasta(null); }
  };
  const excluirCaptacao = async (c: Doc<Captacao>) => {
    try {
      if (c.brutos.length || c.editados.length) { toast("Essa pasta de captação tem material; ela não pode ser excluída."); return; }
      await deleteDoc("captacoes", c.id); toast("Pasta de captação excluída.");
    } catch (e) { toast(errMsg(e)); } finally { setDelCap(null); }
  };
  const capUpload = async (c: Doc<Captacao>, files: FileList | null, campo: "brutos" | "editados") => {
    if (!files) return;
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) { const motivo = passaDoLimite(f); if (motivo) { toast(motivo); continue; } const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo }); }
      await patchDoc<Captacao>("captacoes", c.id, { [campo]: [...c[campo], ...novos] } as Partial<Captacao>);
      if (novos.length) toast("Material adicionado.");
    } catch (e) { toast(errMsg(e)); }
  };
  const status = async (c: Doc<Captacao>, s: Captacao["status"]) => {
    await patchDoc<Captacao>("captacoes", c.id, { status: s });
    if (s === "Com o editor" && c.brutos.length) toast("Captação entregue ao editor.");
  };

  const cartaoPasta = (p: string) => { const n = arquivos.filter((a) => a.pasta === p).length, dp = dosPosts.find((x) => x.nome === p), Ic = PASTA_ICONE[p] ?? (dp?.post.formato === "Reels" ? Clapperboard : dp ? Images : Folder), mac = dp ? noMac[dp.postId]?.videos : 0, sobe = !!dp && envios.some((v) => v.postId === dp.postId); return (
                <div key={p} data-pasta={dp ? undefined : p} data-zero={!n && !dp?.falta} data-falta={!!dp?.falta && !sobe && !mac}>
                  <button aria-pressed={pasta === p} onClick={() => abrirPasta(p)}><Ic size={20} aria-hidden="true" /><b>{p}</b><small>{sobe ? "Enviando vídeo…" : dp?.falta ? mac ? `${plural(mac, "vídeo", "vídeos")} no Mac` : "Falta o vídeo" : !n ? "Vazia" : plural(n, "arquivo", "arquivos")}</small></button>
                  {extras.includes(p) && <button className="cerebro-lixo" aria-label={`Excluir a pasta ${p}`} title="Excluir pasta" onClick={() => setDelPasta(p)}><Trash2 size={15} /></button>}
                </div>); };
  const faltam = dosPosts.filter((x) => x.falta).length, soltos = envios.filter((v) => !v.postId), fotosBanco = bancoDeFotos(guardados).length;
  const usos = (a: Arquivo) => (a.assetId ? posts.filter((p) => p.material?.fotos.some((f) => f.id === a.assetId)).length : 0);
  const passou = !!espaco && espaco.bytes > GRATIS_GB * 1e9;

  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">CENTRAL DE ARQUIVOS</p><h1 className="h1">Arquivos.</h1><p className="muted" style={{ margin: 0 }}>Encontre e organize fotos, vídeos e documentos de cada cliente. Os agentes leem daqui.</p></div></section>

      <div className="ct">
        <section className="card aq-clientes">
          <h3 id="aq-cli">Escolha o cliente</h3>
          <div role="radiogroup" aria-labelledby="aq-cli">
            {clientes.map((c) => <button key={c.id} role="radio" aria-checked={c.id === cid} onClick={() => { setSp({ cliente: c.id }); setSel([]); abrirPasta(""); }}>
              <Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={34} />{c.nome}</button>)}
          </div>
        </section>

        {!cid ? <div className="mu-vazio"><Empty title="Escolha um cliente para começar">Cada cliente mantém seus próprios arquivos e pastas.</Empty></div> : <>
          <section className="card ct-topo">
            <div className="mu-hero aq-hero"><span className="et-ic">{aba === "final" ? <FolderOpen size={28} aria-hidden="true" /> : <Clapperboard size={28} aria-hidden="true" />}</span>
              {aba === "final" ? <div><p className="eb">MATÉRIA-PRIMA PARA BOAS HISTÓRIAS</p><h2>Arquivos de {cliente?.nome}</h2><p>{aberta ? <>A pasta de um post está aberta. O envio dela fica logo abaixo, junto do roteiro.</> : <>O que você enviar agora vai para <b>{pasta || "Novos arquivos"}</b>. {FORA_DO_BANCO.includes(pasta) ? "" : "Mande de uma vez as fotos da gravação: cada post pega as que combinam com ele. "}Imagens e documentos até 25 MB, vídeos até {MAX_VIDEO_GB} GB.</>}</p></div>
                : <div><p className="eb">CAPTAÇÕES DA MARCA</p><h2>Captações de {cliente?.nome}</h2><p>Organize o material bruto e envie os editados para revisão.</p></div>}
              <div className="aq-acoes">
                {aba === "final" ? <>
                  {cliente?.drive && <a className="btn" href={cliente.drive} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />Pasta no Drive</a>}
                  {!aberta && <label className="btn primary aq-enviar"><Upload size={16} aria-hidden="true" />{envio.rotulo || "Enviar arquivos"}<input type="file" className="sr" aria-label="Enviar arquivos" multiple disabled={!!envio.indo} onChange={(e) => enviar(e.target.files, pasta || "Novos arquivos")} /></label>}</>
                  : <button className="btn primary" onClick={() => setNovaPasta("captacao")}><FolderPlus size={16} aria-hidden="true" />Nova pasta</button>}
              </div></div>
            <div className="aq-abas"><Seg label="Seção" value={aba} onChange={setAba} options={[{ k: "final", n: <><FolderOpen size={16} aria-hidden="true" />Material finalizado <i>{arquivos.length}</i></> }, { k: "captacoes", n: <><Clapperboard size={16} aria-hidden="true" />Captações <i>{caps.length}</i></> }]} /></div>
            {aba === "final" && <div className="aq-pastas" role="group" aria-label="Pastas">
              <div data-pasta="Todos"><button aria-pressed={!pasta} onClick={() => abrirPasta("")}><Files2 size={20} aria-hidden="true" /><b>Todos</b><small>{plural(arquivos.length, "arquivo", "arquivos")}</small></button></div>
              {[...PADRAO, ...extras].map(cartaoPasta)}
              <button className="aq-nova" onClick={() => setNovaPasta("final")}><FolderPlus size={18} aria-hidden="true" />Nova pasta</button>
            </div>}
            {aba === "final" && <section className="aq-posts" aria-label="Pastas dos posts">
              <button type="button" className="aq-posts-topo" aria-expanded={!postsFechado} aria-controls="pastas-posts" onClick={() => recolher(!postsFechado)}><Images size={19} aria-hidden="true" />
                <span><b>Pastas dos posts <i>{pastasDePost.length}</i></b><small>{postsFechado && pastasDePost.includes(pasta) ? `Aberta agora: ${pasta}` : faltam ? `${plural(faltam, "Reels espera", "Reels esperam")} o vídeo. Abra a pasta para ver o roteiro e enviar.` : "O material bruto de cada post. A pasta nasce sozinha quando o roteiro do Reels é aprovado."}</small></span>
                <em>{postsFechado ? "Abrir" : "Recolher"}</em><ChevronDown size={18} aria-hidden="true" /></button>
              {!postsFechado && <div id="pastas-posts">{pastasDePost.length ? <div className="aq-pastas" role="group" aria-label="Pastas de cada post">{pastasDePost.map(cartaoPasta)}</div>
                : <p className="small muted" style={{ margin: 0 }}>Nenhuma por enquanto. Quando o roteiro de um Reels for aprovado, a pasta dele aparece aqui, esperando o vídeo.</p>}</div>}
            </section>}
          </section>

          {aba === "final" ? <>
            {aberta && <section ref={painel} className="card aq-pasta-post" aria-label="Post desta pasta">
              <header><div><h3>{aberta.post.titulo || "Sem título"}</h3><p>{aberta.post.formato}{aberta.post.data ? ` · vai ao ar em ${fmtDay(aberta.post.data)}` : " · sem data"}</p></div>
                {aberta.falta && <span className="pill warn">Falta o vídeo</span>}
                <Link className="btn sm" to={`/clientes/${cid}/conteudo?post=${aberta.postId}`}>Abrir o post<ArrowUpRight size={14} aria-hidden="true" /></Link>
                <EnviarMaterial clienteId={cid} postId={aberta.postId} rotulo={aberta.post.formato === "Reels" ? "Enviar vídeos deste post" : "Enviar para este post"} primario /></header>
              <div className="grid g2">
                <div className="grava-texto"><b><FileText size={14} aria-hidden="true" />Roteiro</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{aberta.post.etapas.roteiro.texto || "Sem roteiro escrito."}</div></div>
                <div className="grava-texto"><b><Clapperboard size={14} aria-hidden="true" />{aberta.post.formato === "Reels" ? "Como gravar" : "Direção"}</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{aberta.post.etapas.direcao.texto || "Sem direção escrita."}</div></div>
              </div>
              <EnviosVideo envios={envios.filter((v) => v.postId === aberta.postId)} />
            </section>}
            {!aberta && !!soltos.length && <section className="card" aria-label="Vídeos subindo"><EnviosVideo envios={soltos} /><span className="small muted">Pode continuar usando a plataforma, mas não feche esta página até terminar.</span></section>}
            {!!arquivos.length && !(aberta && !list.length && !q) && <section className="card ct-barra mu-barra">
              <div className="ct-linha"><h3>{pasta || "Todos os arquivos"}</h3>
                <label className="aq-todos"><input type="checkbox" checked={!!list.length && list.every((a) => sel.includes(a.id))} onChange={(e) => setSel(e.target.checked ? list.map((a) => a.id) : [])} />Selecionar itens exibidos</label>
                <label className="ct-busca"><Search size={16} aria-hidden="true" /><input className="in" aria-label="Buscar arquivos" placeholder="Buscar arquivo…" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
            </section>}
            {sel.length > 0 && <div className="bulkbar tk-lote"><span className="grow">{plural(sel.length, "item selecionado", "itens selecionados")}</span><button className="btn ghost" onClick={() => setDel(sel)}><Trash2 size={16} aria-hidden="true" />Excluir selecionados</button><button className="btn ghost" onClick={() => setSel([])}>Limpar seleção</button></div>}
            {list.length ? <div className="aq-grade">{list.map((a) => <Cartao key={a.id} a={a} usos={usos(a)} cid={cid} pastas={pastas} marcado={sel.includes(a.id)} onMarcar={(on) => setSel(on ? [...sel, a.id] : sel.filter((x) => x !== a.id))} onMover={(x) => mover(a, x)} onRenomear={() => { setRen(a); setNome(a.nome); }} onExcluir={() => setDel([a.id])} />)}</div>
              : aberta && !q ? null : <div className="mu-vazio">{q ? <Empty title="Nenhum arquivo com esse nome" action={<button className="btn" onClick={() => setQ("")}>Limpar busca</button>}>Tente outra palavra ou outra pasta.</Empty>
                : <Empty title="Nenhum arquivo aqui ainda.">{pasta ? "Envie arquivos com esta pasta aberta ou mova para cá os que já existem." : "Envie fotos, vídeos e documentos da marca para começar."}</Empty>}</div>}
            <section className="aq-pe">
              {espaco && <div className="aq-espaco" data-passou={passou}><HardDrive size={18} aria-hidden="true" /><div><span>Vídeos brutos de todos os clientes: <b>{espaco.videos ? fmtSize(espaco.bytes) : "0 MB"}</b> de {GRATIS_GB} GB grátis.</span><Bar pct={espaco.bytes / (GRATIS_GB * 1e9) * 100} color={passou ? "var(--danger)" : undefined} />
                {passou && <span>O que passa disso é cobrado pela Cloudflare. Apague os vídeos já editados para voltar ao grátis.</span>}</div></div>}
              <p>{fotosBanco ? `Banco de fotos deste cliente: ${plural(fotosBanco, "foto", "fotos")}. As pastas Marca, Contratos, Onboarding e Usados não entram nas artes. ` : ""}Arquivos usados em conteúdos visíveis também ficam disponíveis naquele post.</p>
            </section>
          </> : caps.length ? caps.map((c) => { const cheia = !!(c.brutos.length || c.editados.length); return (
            <section key={c.id} className="card aq-cap">
              <header><i><Clapperboard size={22} aria-hidden="true" /></i><div><h3>{c.nome}</h3><p>{fmtDateTime(c.em)}</p></div>
                <span className="tk-status" data-cap={c.status ?? "Organizando"}><select aria-label="Situação da captação" value={c.status ?? "Organizando"} onChange={(e) => status(c, e.target.value as Captacao["status"])}><option>Organizando</option><option>Com o editor</option><option>Em revisão</option></select><ChevronDown size={15} aria-hidden="true" /></span>
                <button className="cerebro-lixo" aria-label={`Excluir a pasta de captação ${c.nome}`} disabled={cheia} title={cheia ? "Só dá para excluir pasta de captação vazia" : "Excluir pasta"} onClick={() => setDelCap(c)}><Trash2 size={17} /></button></header>
              <div className="aq-lados">
                {(["brutos", "editados"] as const).map((campo) => (
                  <div key={campo} data-lado={campo}>
                    <header><b>{campo === "brutos" ? "Brutos" : "Editados"} <i>{c[campo].length}</i></b><label className="btn sm aq-enviar"><Upload size={14} aria-hidden="true" />Enviar<input type="file" className="sr" aria-label={`Enviar ${campo} para ${c.nome}`} multiple onChange={(e) => capUpload(c, e.target.files, campo)} /></label></header>
                    {c[campo].map((m) => { const Ic = TIPO_ICONE[tipoDe(m)]; return <a key={m.id} className="mu-link" href={blobUrl(m.id)} target="_blank" rel="noreferrer"><Ic size={15} aria-hidden="true" /><span>{m.nome}</span><ArrowUpRight size={15} aria-hidden="true" /></a>; })}
                    {!c[campo].length && <p>{campo === "brutos" ? "Nenhum material bruto ainda." : "Nenhum editado ainda."}</p>}
                  </div>))}
              </div>
            </section>); })
            : <div className="mu-vazio"><Empty title="Nenhuma captação organizada ainda">Crie uma pasta para separar os brutos e editados.</Empty></div>}
        </>}
      </div>

      {novaPasta && <Modal eyebrow="CENTRAL DE ARQUIVOS" title={novaPasta === "captacao" ? "Nova pasta de captação." : "Nova pasta."} onClose={() => setNovaPasta(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setNovaPasta(null)}>Cancelar</button><button className="btn dark" onClick={criarPasta}>Salvar</button></>}>
        <Field label="Nome da pasta"><input className="in" value={nome} onChange={(e) => setNome(e.target.value)} /></Field></Modal>}
      {ren && <Modal title="Renomear arquivo" onClose={() => setRen(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setRen(null)}>Cancelar</button><button className="btn dark" onClick={async () => { await patchDoc<Arquivo>("arquivos", ren.id, { nome }); setRen(null); toast("Arquivo renomeado."); }}>Salvar</button></>}>
        <Field label="Nome"><input className="in" value={nome} onChange={(e) => setNome(e.target.value)} /></Field></Modal>}
      {delPasta && <Confirm danger text={`Excluir a pasta "${delPasta}"?${((n) => n === 1 ? ' O arquivo dela vai para "Novos arquivos" (não é apagado).' : n ? ` Os ${n} arquivos dela vão para "Novos arquivos" (não são apagados).` : "")(arquivos.filter((a) => a.pasta === delPasta).length)}`} yes="Excluir pasta" onNo={() => setDelPasta(null)} onYes={() => excluirPasta(delPasta)} />}
      {delCap && <Confirm danger text={`Excluir a pasta de captação "${delCap.nome}"?`} yes="Excluir pasta" onNo={() => setDelCap(null)} onYes={() => excluirCaptacao(delCap)} />}
      {del && <Confirm danger text={`Excluir ${del.length} arquivo(s)? Não dá para desfazer.`} yes="Excluir" onNo={() => setDel(null)} onYes={() => excluir(del)} />}
    </main>
  );
}
