// Offline QR Code SVG Generator (ISO/IEC 18004 Byte Mode, Versions 1-6, ECC-L)

const EXP = new Array<number>(512);
const LOG = new Array<number>(256);

(function initGf() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    EXP[i + 255] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(deg: number): number[] {
  let g = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array<number>(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= gfMul(g[j], EXP[i]);
    }
    g = next;
  }
  return g;
}

function rsEncode(data: number[], ecLen: number): number[] {
  const gen = rsGenerator(ecLen);
  const res = data.slice();
  for (let k = 0; k < ecLen; k++) res.push(0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface QrVersionSpec {
  ver: number;
  size: number;
  dataCw: number;
  ecCw: number;
  align: number[];
}

const VERSIONS: QrVersionSpec[] = [
  { ver: 1, size: 21, dataCw: 19, ecCw: 7, align: [] },
  { ver: 2, size: 25, dataCw: 34, ecCw: 10, align: [6, 18] },
  { ver: 3, size: 29, dataCw: 55, ecCw: 15, align: [6, 22] },
  { ver: 4, size: 33, dataCw: 80, ecCw: 20, align: [6, 26] },
  { ver: 5, size: 37, dataCw: 108, ecCw: 26, align: [6, 30] },
  { ver: 6, size: 41, dataCw: 136, ecCw: 36, align: [6, 34] },
];

function toUtf8Bytes(str: string): number[] {
  const s = String(str || '');
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) {
      out.push(0xc0 | (c >> 6));
      out.push(0x80 | (c & 0x3f));
    } else {
      out.push(0xe0 | (c >> 12));
      out.push(0x80 | ((c >> 6) & 0x3f));
      out.push(0x80 | (c & 0x3f));
    }
  }
  return out;
}

function buildCodewords(bytes: number[], spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(4, 4);
  pushBits(bytes.length, 8);
  for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
  const capBits = spec.dataCw * 8;
  const termLen = Math.min(4, capBits - bits.length);
  for (let t = 0; t < termLen; t++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  let padIdx = 0;
  while (bits.length < capBits) {
    pushBits(padIdx % 2 === 0 ? 0xec : 0x11, 8);
    padIdx++;
  }
  const cw: number[] = [];
  for (let b = 0; b < bits.length; b += 8) {
    let v = 0;
    for (let k = 0; k < 8; k++) v = (v << 1) | bits[b + k];
    cw.push(v);
  }
  const ec = rsEncode(cw, spec.ecCw);
  return cw.concat(ec);
}

interface QrMatrixState {
  m: number[][];
  f: boolean[][];
  size: number;
}

function makeMatrix(size: number): QrMatrixState {
  const m = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const f = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  return { m, f, size };
}

function setFinder(st: QrMatrixState, r0: number, c0: number) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = r0 + r;
      const cc = c0 + c;
      if (rr < 0 || rr >= st.size || cc < 0 || cc >= st.size) continue;
      const on =
        r >= 0 &&
        r <= 6 &&
        c >= 0 &&
        c <= 6 &&
        (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      st.m[rr][cc] = on ? 1 : 0;
      st.f[rr][cc] = true;
    }
  }
}

function setAlign(st: QrMatrixState, r0: number, c0: number) {
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const on = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      st.m[r0 + r][c0 + c] = on ? 1 : 0;
      st.f[r0 + r][c0 + c] = true;
    }
  }
}

function reserveFormatAndTiming(st: QrMatrixState, spec: QrVersionSpec) {
  const n = st.size;
  setFinder(st, 0, 0);
  setFinder(st, 0, n - 7);
  setFinder(st, n - 7, 0);
  for (let i = 8; i < n - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    st.m[6][i] = bit;
    st.f[6][i] = true;
    st.m[i][6] = bit;
    st.f[i][6] = true;
  }
  if (spec.align.length >= 2) {
    const pos = spec.align;
    for (let a = 0; a < pos.length; a++) {
      for (let b = 0; b < pos.length; b++) {
        if (a === 0 && b === 0) continue;
        if (a === 0 && b === pos.length - 1) continue;
        if (a === pos.length - 1 && b === 0) continue;
        setAlign(st, pos[a], pos[b]);
      }
    }
  }
  st.m[n - 8][8] = 1;
  st.f[n - 8][8] = true;
  for (let k = 0; k < 9; k++) {
    if (k !== 6) {
      st.f[8][k] = true;
      st.f[k][8] = true;
    }
  }
  for (let q = 0; q < 8; q++) {
    st.f[8][n - 1 - q] = true;
    if (q < 7) st.f[n - 1 - q][8] = true;
  }
}

function placeBits(st: QrMatrixState, allCw: number[]) {
  const n = st.size;
  let bitIdx = 0;
  const totalBits = allCw.length * 8;
  let up = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = up ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!st.f[r][c]) {
          let bit = 0;
          if (bitIdx < totalBits) {
            const byteVal = allCw[bitIdx >> 3];
            bit = (byteVal >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          st.m[r][c] = bit;
        }
      }
    }
    up = !up;
  }
}

function applyFormat(st: QrMatrixState, maskId: number) {
  const FORMAT_L = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];
  const fmt = FORMAT_L[maskId];
  const n = st.size;
  for (let i = 0; i < 15; i++) {
    const b = (fmt >> i) & 1;
    if (i < 6) st.m[i][8] = b;
    else if (i < 8) st.m[i + 1][8] = b;
    else st.m[n - 15 + i][8] = b;

    if (i < 8) st.m[8][n - 1 - i] = b;
    else if (i < 9) st.m[8][15 - i] = b;
    else st.m[8][14 - i] = b;
  }
}

export function encodeQrMatrix(text: string): number[][] {
  let bytes = toUtf8Bytes(text);
  let spec: QrVersionSpec = VERSIONS[VERSIONS.length - 1];
  for (let i = 0; i < VERSIONS.length; i++) {
    if (bytes.length + 2 <= VERSIONS[i].dataCw) {
      spec = VERSIONS[i];
      break;
    }
  }
  if (bytes.length + 2 > spec.dataCw) bytes = bytes.slice(0, spec.dataCw - 2);

  const allCw = buildCodewords(bytes, spec);
  const st = makeMatrix(spec.size);
  reserveFormatAndTiming(st, spec);
  placeBits(st, allCw);

  for (let r = 0; r < st.size; r++) {
    for (let c = 0; c < st.size; c++) {
      if (!st.f[r][c] && (r + c) % 2 === 0) st.m[r][c] ^= 1;
    }
  }
  applyFormat(st, 0);
  return st.m;
}

export function renderQrSvg(text: string, pxSize = 148): string {
  const m = encodeQrMatrix(text);
  const n = m.length;
  const qz = 2;
  const total = n + qz * 2;
  const d: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (m[r][c]) d.push(`M${c + qz},${r + qz}h1v1h-1z`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pxSize}" height="${pxSize}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${d.join('')}" fill="#090a0d"/></svg>`;
}
