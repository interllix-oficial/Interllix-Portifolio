import { useContext, useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import ModalIx from '../../components/ModalIx.jsx';
import { AppContext } from '../../contexto.js';
import {
  conciliarAuto, conciliarLinha, conectarBanco, criarLancamentoDaLinha, desfazerLinha, excluirLinha,
  ignorarLinha, importarExtrato, listarExtrato, listarLancamentos,
} from '../../api.js';
import { dataBr, moeda } from '../../cliente/util.js';
import { lerExtrato } from '../../utils/extrato.js';
import { CATEGORIAS } from './categorias.js';

const botao = { width: 'auto', padding: '12px 20px' };
const ROTULO = { PENDENTE: 'Pendente', CONCILIADO: 'Conciliado', IGNORADO: 'Ignorado' };
const CLASSE = { PENDENTE: 'baixo', CONCILIADO: 'ok', IGNORADO: 'conc' };
const EXEMPLO = 'Data;Descrição;Valor\n03/11/2026;PIX RECEBIDO MARIA;150,00\n02/11/2026;PAGAMENTO FORNECEDOR;-320,50';

export default function ConciliacaoBancaria() {
  const { usuario } = useContext(AppContext);
  const [linhas, setLinhas] = useState(null);
  const [lancs, setLancs] = useState([]);
  const [escolha, setEscolha] = useState({}); // { [linhaId]: lancamentoId }
  const [categoria, setCategoria] = useState('Outros');
  const [importar, setImportar] = useState(false);
  const [texto, setTexto] = useState('');
  const [avisos, setAvisos] = useState([]);
  const [erro, setErro] = useState('');
  const [msg, setMsg] = useState('');
  const [aguarde, setAguarde] = useState(false);

  const carregar = () => Promise.all([listarExtrato(usuario.id), listarLancamentos(usuario.id)])
    .then(([e, l]) => { setLinhas(e); setLancs(l); }).catch((err) => setErro(err.message));
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function agir(fn, ok) {
    setErro(''); setMsg(''); setAguarde(true);
    try { const r = await fn(); setMsg(typeof ok === 'function' ? ok(r) : ok); await carregar(); return true; }
    catch (e) { setErro(e.message); return false; } finally { setAguarde(false); }
  }

  async function enviarImportacao() {
    const { linhas: lidas, erros } = lerExtrato(texto);
    setAvisos(erros);
    if (erros.length > 0) return;
    if (lidas.length === 0) return setAvisos(['Cole ao menos uma linha de extrato.']);
    const ok = await agir(() => importarExtrato(usuario.id, lidas), (r) => `${r.importadas} linha(s) importada(s)${r.duplicadas ? `, ${r.duplicadas} já existiam` : ''}.`);
    if (ok) { setImportar(false); setTexto(''); }
  }

  const pendentes = (linhas || []).filter((l) => l.status === 'PENDENTE');
  const conciliadas = (linhas || []).filter((l) => l.status === 'CONCILIADO').length;
  const candidatos = (l) => lancs.filter((x) => !x.conciliado && (l.valor > 0) === (x.tipo === 'ENTRADA'))
    .sort((a, b) => Math.abs(Number(a.valor) - Math.abs(l.valor)) - Math.abs(Number(b.valor) - Math.abs(l.valor)));

  return (
    <>
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="stat-card"><div className="stat-icon purple"><Icon name="landmark" size={24} /></div><p className="stat-label">Linhas do extrato</p><p className="stat-value">{linhas ? linhas.length : '—'}</p></div>
        <div className="stat-card"><div className="stat-icon pink"><Icon name="alert-triangle" size={24} /></div><p className="stat-label">Pendentes</p><p className="stat-value">{pendentes.length}</p></div>
        <div className="stat-card"><div className="stat-icon blue"><Icon name="check" size={24} /></div><p className="stat-label">Conciliadas</p><p className="stat-value">{conciliadas}</p></div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button className="btn btn-primary" style={botao} disabled={aguarde} onClick={() => agir(() => conectarBanco(usuario.id), (r) => `Banco conectado (simulado): ${r.importadas} linha(s) trazida(s).`)}>
          <Icon name="landmark" size={18} /> Conectar banco (Open Finance)
        </button>
        <button className="btn btn-secondary" style={botao} onClick={() => { setImportar(true); setAvisos([]); }}><Icon name="file-text" size={18} /> Importar extrato</button>
        <button className="btn btn-secondary" style={botao} disabled={aguarde || pendentes.length === 0} onClick={() => agir(() => conciliarAuto(usuario.id), (r) => `${r.conciliadas} linha(s) conciliada(s) automaticamente.`)}>
          <Icon name="sparkles" size={18} /> Conciliar automaticamente
        </button>
      </div>
      <p className="fo-nota" style={{ marginTop: 0, marginBottom: '16px' }}>
        A conexão Open Finance ainda é uma <strong>demonstração</strong>: gera um extrato de exemplo a partir dos seus lançamentos. Para dados reais do banco, importe o extrato (CSV) ou ligue um agregador como Pluggy ou Belvo.
        A conciliação automática casa linhas com lançamentos de mesmo valor e sentido, com até 3 dias de diferença.
      </p>

      {msg && <div className="auth-msg auth-msg-ok" role="status">{msg}</div>}
      {erro && <div className="auth-msg auth-msg-erro" role="alert">{erro}</div>}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Extrato bancário</h2>
          <label className="es-cat-sel">Ao criar lançamento, categoria:
            <select className="form-input" style={{ paddingLeft: '12px', width: 'auto' }} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {linhas !== null && linhas.length === 0 && <p className="cl-vazio">Nenhuma linha ainda. Conecte o banco ou importe um extrato para começar.</p>}
        {linhas && linhas.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Situação</th><th>Conciliar com</th></tr></thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id}>
                    <td>{dataBr(l.data)}</td>
                    <td>{l.descricao}{l.origem === 'SIMULADO' && <small className="af-sub"> · demonstração</small>}</td>
                    <td className={l.valor > 0 ? 'cx-pos' : 'cx-neg'}>{l.valor > 0 ? '+' : '−'} {moeda(Math.abs(l.valor))}</td>
                    <td><span className={`es-chip ${CLASSE[l.status]}`}>{ROTULO[l.status]}</span></td>
                    <td>
                      {l.status === 'PENDENTE' ? (
                        <div className="es-acoes">
                          <select className="form-input es-sel" aria-label={`Lançamento para conciliar com ${l.descricao}`} value={escolha[l.id] || ''} onChange={(e) => setEscolha({ ...escolha, [l.id]: e.target.value })}>
                            <option value="">Escolher lançamento...</option>
                            {candidatos(l).map((c) => <option key={c.id} value={c.id}>{dataBr(c.data)} · {c.descricao} · {moeda(c.valor)}</option>)}
                          </select>
                          <button className="btn-manage" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} disabled={!escolha[l.id] || aguarde} onClick={() => agir(() => conciliarLinha(l.id, usuario.id, Number(escolha[l.id])), 'Linha conciliada.')}>Conciliar</button>
                          <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} disabled={aguarde} onClick={() => agir(() => criarLancamentoDaLinha(l.id, usuario.id, categoria), 'Lançamento criado e conciliado.')}>Criar lançamento</button>
                          <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} disabled={aguarde} onClick={() => agir(() => ignorarLinha(l.id, usuario.id), 'Linha ignorada.')}>Ignorar</button>
                        </div>
                      ) : (
                        <div className="es-acoes">
                          <button className="btn-manage" style={{ background: 'var(--color-secondary)' }} disabled={aguarde} onClick={() => agir(() => desfazerLinha(l.id, usuario.id), 'Linha voltou a pendente.')}>Desfazer</button>
                          <button className="cl-link" aria-label="Excluir linha do extrato" onClick={() => window.confirm('Excluir esta linha do extrato?') && agir(() => excluirLinha(l.id, usuario.id), 'Linha excluída.')}>×</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {importar && (
        <ModalIx titulo="Importar extrato" subtitulo="Uma linha por lançamento: data ; descrição ; valor" icone="landmark" onFechar={() => setImportar(false)}
          rodape={<>
            <button className="fg-foot-btn" style={{ background: 'linear-gradient(135deg, #7c3aed, #ec4899)' }} disabled={aguarde} onClick={enviarImportacao}>{aguarde ? 'Importando...' : 'Importar'}</button>
            <button className="fg-foot-btn" style={{ background: 'var(--color-secondary)' }} onClick={() => setImportar(false)}>Cancelar</button>
          </>}>
          <div className="form-group">
            <label className="form-label" htmlFor="ex-txt">Cole o extrato (CSV do seu banco, separado por ; ou tab)</label>
            <textarea id="ex-txt" className="form-input es-area" rows={8} placeholder={EXEMPLO} value={texto} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <p className="fo-nota" style={{ marginTop: 0 }}>Datas em dd/mm/aaaa ou aaaa-mm-dd. Valores com sinal: negativo é saída (ex.: -29,90). A primeira linha pode ser o cabeçalho.</p>
          {avisos.length > 0 && <div className="auth-msg auth-msg-erro" role="alert">{avisos.slice(0, 5).map((a) => <div key={a}>{a}</div>)}{avisos.length > 5 && <div>...e mais {avisos.length - 5}.</div>}</div>}
        </ModalIx>
      )}
    </>
  );
}
