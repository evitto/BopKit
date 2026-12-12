// Minimal zip writer (store, no compression). files: [{name, data: Uint8Array}]
const T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return (~c) >>> 0; };
export function zip(files) {
  const enc = new TextEncoder(), parts = [], cen = [];
  let off = 0;
  for (const f of files) {
    const n = enc.encode(f.name), c = crc(f.data), L = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, c, true);
    h.setUint32(18, L, true); h.setUint32(22, L, true); h.setUint16(26, n.length, true);
    parts.push(h, n, f.data);
    const e = new DataView(new ArrayBuffer(46));
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint32(16, c, true);
    e.setUint32(20, L, true); e.setUint32(24, L, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
    cen.push(e, n);
    off += 30 + n.length + L;
  }
  const size = cen.reduce((a, p) => a + p.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, end], { type: 'application/zip' });
}
