export interface BoletaParsed {
  orderId: string;
  isBoleta: boolean;
  antes: string[];
  headers: string[];
  rows: string[][];
  rodape: string[];
  textoLivre: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const isTicker = (s: string) => /^[A-Z]{3,6}\d{1,3}[A-Z]?$/.test(String(s || '').trim());
const isData = (s: string) => /^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})$/.test(String(s || '').trim());

export function parseCorpoEmail(raw?: string): BoletaParsed {
  if (!raw) {
    return { orderId: '', isBoleta: false, antes: [], headers: [], rows: [], rodape: [], textoLivre: 'Sem conteúdo disponível.' };
  }
  const linhasRaw = String(raw)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\[logo\]$/i.test(l));

  let orderId = '';
  const semOid: string[] = [];
  for (const l of linhasRaw) {
    const rl = norm(l);
    if (rl.startsWith('libra investimentos') || rl.startsWith('av. iguacu') || rl.startsWith('[facebook]') || rl.startsWith('©')) {
      break;
    }
    const m = l.match(/^Order\s*ID\s*:\s*([A-Za-z0-9_-]+)/i);
    if (m && !orderId) orderId = m[1];
    else semOid.push(l);
  }

  let idxHdr = -1;
  let colsHdr: string[] = [];
  for (let i = 0; i < semOid.length - 3; i++) {
    const ni = norm(semOid[i]);
    const n1 = norm(semOid[i + 1]);
    if ((ni === 'ativo' || ni === 'ativo 1') && (n1 === 'lado' || n1 === 'lado 1' || n1 === 'qtd' || n1 === 'ativo 2')) {
      for (let j = i + 3; j < Math.min(semOid.length, i + 26); j++) {
        if (isTicker(semOid[j])) {
          idxHdr = i;
          colsHdr = semOid.slice(i, j);
          break;
        }
      }
      if (idxHdr !== -1) break;
    }
  }

  if (idxHdr === -1 || colsHdr.length === 0) {
    return { orderId, isBoleta: false, antes: [], headers: [], rows: [], rodape: [], textoLivre: semOid.join('\n') };
  }

  const nCols = colsHdr.length;
  const antes = semOid.slice(0, idxHdr);
  const posHdr = semOid.slice(idxHdr + nCols);
  let idxFim = posHdr.findIndex((l) => {
    const nl = norm(l);
    return nl.startsWith('caso esteja') || nl.startsWith('atenciosamente') || nl.startsWith('favor') || nl.startsWith('ola');
  });
  if (idxFim === -1) idxFim = posHdr.length;

  const dadosVals = posHdr.slice(0, idxFim);
  const rodape = posHdr.slice(idxFim);
  const ordens: string[][] = [];
  const multiAtivo = colsHdr[1] && norm(colsHdr[1]) === 'ativo 2';

  if (dadosVals.length >= nCols && (dadosVals.length % nCols === 0 || multiAtivo)) {
    for (let k = 0; k < dadosVals.length; k += nCols) {
      const fatia = dadosVals.slice(k, k + nCols);
      while (fatia.length < nCols) fatia.push('—');
      ordens.push(fatia);
    }
  } else {
    let cur: string[] = [];
    for (const v of dadosVals) {
      if (isTicker(v) && cur.length > 0) {
        while (cur.length < nCols) cur.push('—');
        ordens.push(cur.slice(0, nCols));
        cur = [v];
      } else {
        cur.push(v);
      }
    }
    if (cur.length > 0) {
      if (cur.length < nCols && isData(cur[cur.length - 1])) {
        const dtVal = cur.pop()!;
        while (cur.length < nCols - 1) cur.push('—');
        cur.push(dtVal);
      }
      while (cur.length < nCols) cur.push('—');
      ordens.push(cur.slice(0, nCols));
    }
    for (const o of ordens) {
      const lastDataIdx = o.findIndex((x) => isData(x));
      if (lastDataIdx > 0 && lastDataIdx < nCols - 1 && o[nCols - 1] === '—') {
        o[nCols - 1] = o[lastDataIdx];
        o[lastDataIdx] = '—';
      }
    }
  }

  return { orderId, isBoleta: true, antes, headers: colsHdr, rows: ordens, rodape, textoLivre: '' };
}
