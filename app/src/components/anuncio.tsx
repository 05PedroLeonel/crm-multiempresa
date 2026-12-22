// Prévia de um anúncio, desenhada por nós (nada de copiar a tela do Meta).
// A arte é um desenho de exemplo: quando houver imagem ou vídeo de verdade, ela entra no lugar.
import type { ArteCriativo, CorEquipe, Criativo, ProjetoMkt } from '../types'
import { NOME_FORMATO } from '../lib/marketing'

export const TONS: Record<CorEquipe, { forte: string; medio: string; claro: string }> = {
  teal: { forte: '#0f6e56', medio: '#1d9e75', claro: '#e1f5ee' },
  azul: { forte: '#185fa5', medio: '#378add', claro: '#e6f1fb' },
  roxo: { forte: '#3c3489', medio: '#7f77dd', claro: '#eeedfe' },
  rosa: { forte: '#993556', medio: '#d4537e', claro: '#fbeaf0' },
  verde: { forte: '#3b6d11', medio: '#639922', claro: '#eaf3de' },
  ambar: { forte: '#854f0b', medio: '#ef9f27', claro: '#faeeda' },
  coral: { forte: '#993c1d', medio: '#d85a30', claro: '#faece7' },
  cinza: { forte: '#444441', medio: '#888780', claro: '#f1efe8' },
}

export const NOME_ARTE: Record<ArteCriativo, string> = { chat: 'Conversa', agenda: 'Agenda', grafico: 'Gráfico', planilha: 'Planilha', loja: 'Loja', marca: 'Marca' }

type Tons = (typeof TONS)[CorEquipe]
const linha = (x: number, y: number, w: number, cor: string, k: string) => <rect key={k} x={x} y={y} width={w} height="5" rx="2.5" fill={cor} />

function Desenho({ arte, t }: { arte: ArteCriativo; t: Tons }) {
  if (arte === 'chat') return (
    <>
      <rect x="86" y="16" width="148" height="200" rx="16" fill="#fff" />
      <path d="M86 32a16 16 0 0 1 16-16h116a16 16 0 0 1 16 16v14H86z" fill={t.forte} />
      <circle cx="104" cy="31" r="7" fill={t.claro} />
      {linha(117, 28.5, 52, t.claro, 'a')}
      <rect x="98" y="58" width="88" height="24" rx="12" fill={t.claro} />{linha(109, 67.5, 62, t.medio, 'b')}
      <rect x="122" y="90" width="100" height="36" rx="12" fill={t.medio} />{linha(134, 100, 76, '#fff', 'c')}{linha(134, 111, 50, '#fff', 'd')}
      <rect x="98" y="134" width="62" height="24" rx="12" fill={t.claro} />{linha(109, 143.5, 38, t.medio, 'e')}
      <rect x="146" y="166" width="76" height="24" rx="12" fill={t.medio} />{linha(157, 175.5, 52, '#fff', 'f')}
      <circle cx="277" cy="56" r="25" fill="#fff" />
      <path d="M277 40v16l-13 8" fill="none" stroke={t.forte} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="44" cy="146" r="14" fill={t.medio} opacity="0.35" />
    </>
  )
  if (arte === 'agenda') return (
    <>
      <rect x="82" y="30" width="156" height="144" rx="12" fill="#fff" />
      <path d="M82 42a12 12 0 0 1 12-12h132a12 12 0 0 1 12 12v18H82z" fill={t.forte} />
      <rect x="108" y="22" width="7" height="18" rx="3.5" fill={t.medio} /><rect x="205" y="22" width="7" height="18" rx="3.5" fill={t.medio} />
      {[0, 1, 2, 3].flatMap((l) => [0, 1, 2, 3, 4].map((c) => {
        const marcado = l === 2 && c === 3
        return <rect key={`${l}${c}`} x={94 + c * 28} y={70 + l * 25} width="22" height="19" rx="5" fill={marcado ? t.medio : t.claro} />
      }))}
      <path d="M183 129l4.500 4.500 8-9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="270" cy="52" r="16" fill={t.medio} opacity="0.35" /><circle cx="46" cy="150" r="22" fill={t.medio} opacity="0.22" />
    </>
  )
  if (arte === 'grafico') return (
    <>
      <rect x="44" y="26" width="232" height="150" rx="12" fill="#fff" />
      {[70, 100, 130].map((y) => <line key={y} x1="60" x2="260" y1={y} y2={y} stroke={t.claro} strokeWidth="2" />)}
      {[38, 62, 46, 70, 54, 80, 60].map((h, i) => <rect key={i} x={66 + i * 28} y={156 - h} width="14" height={h} rx="3" fill={t.claro} />)}
      <polyline points="73,108 101,84 129,104 157,74 185,96 213,66 241,86" fill="none" stroke={t.medio} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="241" cy="86" r="6" fill={t.forte} />
      <line x1="60" x2="260" y1="157" y2="157" stroke={t.forte} strokeWidth="2" />
    </>
  )
  if (arte === 'planilha') return (
    <>
      {[0, 1, 2, 3, 4, 5].flatMap((l) => [0, 1, 2, 3].map((c) => <rect key={`${l}${c}`} x={30 + c * 29} y={36 + l * 22} width="27" height="20" rx="2" fill={l === 0 ? '#c9c5ba' : '#fff'} />))}
      <path d="M156 100h22m-8-8l8 8-8 8" fill="none" stroke={t.forte} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(192 ${40 + i * 44})`}>
          <rect width="98" height="38" rx="9" fill="#fff" /><circle cx="19" cy="19" r="9" fill={i === 1 ? t.forte : t.medio} />
          <rect x="35" y="11" width="50" height="5" rx="2.5" fill={t.forte} /><rect x="35" y="21" width="34" height="5" rx="2.5" fill={t.claro} />
        </g>
      ))}
    </>
  )
  if (arte === 'loja') return (
    <>
      <path d="M70 82h124v92H70z" fill="#fff" />
      {[0, 1, 2, 3].map((i) => <path key={i} d={`M${64 + i * 34} 46h34v32a17 15 0 0 1-34 0z`} fill={i % 2 ? '#fff' : t.medio} />)}
      <rect x="64" y="40" width="136" height="10" rx="4" fill={t.forte} />
      <rect x="84" y="112" width="42" height="40" rx="4" fill={t.claro} /><rect x="140" y="112" width="36" height="62" rx="4" fill={t.forte} />
      <path d="M216 60h58a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12h-38l-14 13v-13h-6a12 12 0 0 1-12-12V72a12 12 0 0 1 12-12z" fill={t.forte} />
      <text x="245" y="94" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff">R$</text>
    </>
  )
  return (
    <>
      <circle cx="66" cy="64" r="34" fill={t.medio} opacity="0.25" /><circle cx="262" cy="150" r="52" fill={t.medio} opacity="0.2" />
      <path d="M104 58v84h46" fill="none" stroke={t.forte} strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M176 142V58l46 84V58" fill="none" stroke={t.medio} strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
}

export function ArteAnuncio({ arte, formato, cor }: { arte: ArteCriativo; formato?: Criativo['formato']; cor: CorEquipe }) {
  const t = TONS[cor]
  return (
    <svg className={`arte-anuncio ${formato ?? ''}`} viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Desenho de exemplo: ${NOME_ARTE[arte].toLowerCase()}`}>
      <rect width="320" height="200" fill={t.claro} />
      <Desenho arte={arte} t={t} />
      {formato === 'video' && <g><circle cx="160" cy="100" r="25" fill="rgba(20,18,40,0.72)" /><path d="M153 88l20 12-20 12z" fill="#fff" /></g>}
      {formato === 'carrossel' && <g>{[0, 1, 2].map((i) => <circle key={i} cx={148 + i * 12} cy="190" r="3.500" fill={i === 0 ? t.forte : '#fff'} />)}</g>}
    </svg>
  )
}

export function PreviaAnuncio({ criativo: c, projeto }: { criativo: Pick<Criativo, 'titulo' | 'texto' | 'botao' | 'arte' | 'formato'>; projeto?: ProjetoMkt }) {
  return (
    <figure className={`previa-anuncio ${c.formato}`}>
      <div className="previa-topo">
        <strong>{projeto?.nome ?? 'Projeto'}</strong>
        <span className="mini">{NOME_FORMATO[c.formato]} · prévia de exemplo</span>
      </div>
      <ArteAnuncio arte={c.arte} formato={c.formato} cor={projeto?.cor ?? 'cinza'} />
      <figcaption>
        <strong>{c.titulo || 'Título do anúncio'}</strong>
        <p>{c.texto || 'O texto aparece aqui.'}</p>
        <span className="previa-botao">{c.botao}</span>
      </figcaption>
    </figure>
  )
}
