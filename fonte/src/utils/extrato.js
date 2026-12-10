// Lê o texto de um extrato colado/importado: uma linha por lançamento, "data ; descrição ; valor".
// Aceita data dd/mm/aaaa, dd/mm/aa ou aaaa-mm-dd e valor em formato brasileiro (1.234,56) ou com ponto (1234.56).
// Separador: ponto e vírgula (;) ou tab (a vírgula é decimal no Brasil, então não serve de separador).

function lerData(txt) {
  const t = txt.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  let a, mes, d;
  if (m) { [, a, mes, d] = m; } else {
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t);
    if (!m) return null;
    d = m[1]; mes = m[2]; a = m[3].length === 2 ? `20${m[3]}` : m[3];
  }
  const iso = `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const dt = new Date(`${iso}T12:00:00`);
  const ok = !Number.isNaN(dt.getTime()) && dt.getFullYear() === Number(a) && dt.getMonth() + 1 === Number(mes) && dt.getDate() === Number(d);
  return ok ? iso : null;
}

export function lerValor(txt) {
  let t = String(txt).replace(/R\$/gi, '').replace(/\s/g, '');
  if (!t) return null;
  let sinal = 1;
  if (t.endsWith('-')) { sinal = -1; t = t.slice(0, -1); }
  if (t.startsWith('(') && t.endsWith(')')) { sinal = -1; t = t.slice(1, -1); }
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^[-+]?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t) * sinal;
  return Number.isFinite(n) && n !== 0 ? Math.round(n * 100) / 100 : null;
}

// -> { linhas: [{ data, descricao, valor }], erros: ['linha 3: ...'] }
export function lerExtrato(texto) {
  const linhas = [];
  const erros = [];
  String(texto || '').split(/\r?\n/).forEach((bruta, i) => {
    if (!bruta.trim()) return;
    const sep = bruta.includes('\t') ? '\t' : ';';
    const partes = bruta.split(sep).map((p) => p.trim());
    if (partes.length < 3) { erros.push(`Linha ${i + 1}: use "data ; descrição ; valor".`); return; }
    const data = lerData(partes[0]);
    if (!data) {
      if (i === 0) return; // cabeçalho (Data;Descrição;Valor)
      erros.push(`Linha ${i + 1}: data inválida "${partes[0]}".`); return;
    }
    const valor = lerValor(partes[partes.length - 1]);
    if (valor === null) { erros.push(`Linha ${i + 1}: valor inválido "${partes[partes.length - 1]}".`); return; }
    const descricao = partes.slice(1, -1).join(' ').trim();
    if (!descricao) { erros.push(`Linha ${i + 1}: falta a descrição.`); return; }
    linhas.push({ data, descricao, valor });
  });
  return { linhas, erros };
}
