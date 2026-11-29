/**
 * BOM — สูตรว่าสินค้าหนึ่งตัวใช้วัตถุดิบอะไรอย่างละเท่าไหร่
 *
 * ── การนำเข้าแทนที่ทั้งรุ่น ไม่ใช่ผสมกัน (เดิมแทนที่ทั้ง P/N · ตั้งแต่ 29 พ.ย. 2026 เก็บเป็นรุ่นตามวันที่มีผล — writeVersion) ──
 * Delta ทยอยแก้ BOM ทีละ REV และกำลังใส่ pack mat เพิ่มเข้ามาเรื่อย ๆ
 * (วัดจากไฟล์จริง 145 P/N — ปี 2022 มี pack mat 20% ปี 2026 มี 86%)
 * ถ้านำเข้าแบบผสม บรรทัดของ REV เก่าจะค้างอยู่ปนกับของใหม่ แล้วยอดจะเบิ้ล
 * โดยไม่มีอะไรเตือน เพราะทั้งสองบรรทัดดู "ถูก" ทั้งคู่เมื่อดูทีละบรรทัด
 */
import { categorize, normCode } from './materials.js';
import { isInHouse } from './sap-bom.js';
import { futureDateErr } from '../core/localtime.js';

export const bomId = (pn, code) => `${pn}|${code}`;

/** แปลงผลจากตัวอ่านเอกสารเป็นแถวที่เก็บลงฐานข้อมูลได้ */
export function makeBomRows(doc) {
  if (!doc.ok) return [];
  const now = new Date().toISOString();
  return doc.lines.map(l => ({
    id: bomId(doc.pn, l.code),
    pn: doc.pn,
    code: l.code,
    desc: l.desc,
    usage: l.usage,
    unit: l.unit,
    lines: l.n,                       // มาจากกี่บรรทัดในเอกสาร (คนละขั้นตอนการผลิต)
    altPct: l.altPct,
    uomConfirmed: l.uomConfirmed,
    uomWhy: l.uomWhy || '',
    rawQpa: l.rawQpa,
    rawUom: l.rawUom,
    rev: doc.rev,
    valid_from: doc.valid,
    source: 'SAP ' + (doc.fileName || ''),
    imported_at: now
  }));
}

/** Map<pn, Map<code, row>> — รูปที่หน้าคีย์กับตัวคำนวณของเกินสูตรใช้ */
export function byPn(rows) {
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.pn)) m.set(r.pn, new Map());
    m.get(r.pn).set(r.code, r);
  }
  return m;
}

/** สรุปราย P/N ที่เก็บไว้ในเครื่อง */
export function pnSummary(rows) {
  // นับเฉพาะรุ่นล่าสุดของแต่ละ P/N (BOM หลายรุ่น) — นับทุกรุ่นแล้วบรรทัดกับแพ็กกิ้งจะเบิ้ล · nVer = มีกี่รุ่น
  const out = [];
  for (const [pn, list] of bomVersions(rows)) {
    const v = list[list.length - 1], r0 = v.rows[0];
    const s = { pn, rev: r0.rev, valid_from: v.from, lines: 0, pack: 0, unconfirmed: 0,
                imported_at: r0.imported_at, nVer: list.length };
    for (const r of v.rows) {
      s.lines++;
      if (categorize(r.desc) === 'PACKING') s.pack++;
      if (r.uomConfirmed === false) s.unconfirmed++;
      if (r.imported_at > s.imported_at) s.imported_at = r.imported_at;
    }
    out.push(s);
  }
  return out.sort((a, b) => a.pn.localeCompare(b.pn));
}

/**
 * P/N ที่ยังไม่มีวัสดุแพ็กกิ้งในสูตรเลย = ควรขอ BOM ฉบับใหม่จาก Delta
 *
 * จากไฟล์จริงชุดเดือน ก.ค. 2026 มี 63 P/N จาก 145 ที่ยังไม่มี ส่วนใหญ่เป็น REV ปี 2022
 * ตราบใดที่ยังใช้ของเก่า ความต้องการ pack mat ของ P/N พวกนี้จะมองไม่เห็นทั้งก้อน
 */
export const pnsMissingPackMat = rows =>
  pnSummary(rows).filter(s => s.pack === 0);

/** รหัสใน BOM ที่ยังไม่มีในทะเบียน — ต้องเพิ่มก่อนถึงจะคีย์รับเข้าได้สะดวก */
export function unknownCodes(rows, materials) {
  const have = new Set(materials.map(m => String(m.material_code)));
  const out = new Map();
  for (const r of rows) {
    if (have.has(String(r.code))) continue;
    const e = out.get(r.code) || { code: r.code, desc: r.desc, unit: r.unit, pns: [] };
    if (e.pns.length < 6) e.pns.push(r.pn);
    out.set(r.code, e);
  }
  return [...out.values()].sort((a, b) => a.code.localeCompare(b.code));
}

const normDesc = s => String(s || '').trim().toUpperCase().replace(/\s+/g, ' ');

/**
 * สร้างหรือแก้บรรทัด BOM ด้วยมือ
 *
 * ── ทำไมต้องแก้มือได้ ────────────────────────────────────────────
 * ไฟล์ SAP ไม่ได้มาทุกครั้งที่สูตรเปลี่ยน บางทีแก้กันปากเปล่าหน้างานก่อน
 * แล้วเอกสารตามมาทีหลังเป็นสัปดาห์ ถ้าแก้เองไม่ได้ พนักงานจะคีย์รับเข้าโดยไม่มียอดตามสูตร
 * ให้ดูเทียบทั้งช่วงนั้น ซึ่งแปลว่าของเกินสูตรจะมองไม่เห็นไปด้วย
 *
 * ⚠️ ติดธง source ว่า 'มือ' ไว้เสมอ
 * เพราะการนำเข้าไฟล์ SAP รอบหน้าจะ "แทนที่ทั้ง P/N" ซึ่งจะลบบรรทัดที่แก้มือทิ้งไปด้วย
 * ถ้าไม่รู้ว่าบรรทัดไหนแก้มือ จะเตือนก่อนทับไม่ได้เลย
 */
export function makeManualRow(input, existing = []) {
  const pn = String(input.pn || '').trim();
  const code = normCode(input.code);
  if (!pn) throw new Error('ต้องระบุ P/N');
  if (!code) throw new Error('ต้องระบุรหัสวัตถุดิบ');
  const usage = Number(input.usage);
  if (!isFinite(usage) || usage <= 0) throw new Error('ยอดต่อชิ้นต้องเป็นตัวเลขมากกว่าศูนย์');
  const now = new Date().toISOString();
  /* แก้บรรทัดในรุ่นที่เปิดดูอยู่ (input.from = วันที่มีผลของรุ่นนั้น · BOM หลายรุ่น)
   * ⚠️ ห้ามเลื่อน valid_from ของแถวเดิม — แถวแบบเดิมรวมเป็นรุ่นเดียวด้วย valid_from ล่าสุดในก้อน
   *    ตั้งเป็นวันนี้แล้ววันที่ของทั้งรุ่นจะเลื่อนตาม แล้วไปสลับลำดับกับรุ่นใหม่ (ผู้ตรวจ #216 รอบ 3 ข้อ 4) */
  /* ⚠️ ห้ามเขียน String(input.from || '') || now.slice(0,10) — '' เป็นวันที่มีผลจริงของรุ่นได้
   *    (ใบเบิกที่อ่านวันที่ไม่เจอตั้ง valid_from: '' ที่ income-bom.js) · '' เป็น falsy จึงตกไปใช้วันนี้
   *    แล้วบรรทัดที่เพิ่มจะกลายเป็นรุ่นใหม่ที่มีบรรทัดเดียว PO ใหม่หายสูตรเกือบทั้งใบ (ผู้ตรวจ #219 รอบ 2 ข้อ 1)
   *    "ไม่ได้ส่ง from มา" (= null/undefined → วันนี้) ต้องแยกจาก "from เป็น ''" (= รุ่นที่ไม่มีวันที่) */
  const from = input.from == null ? now.slice(0, 10) : String(input.from);
  const prev = (input.id && existing.find(r => r.id === input.id))
    || (versionsOfPn(existing, pn).find(v => v.from === from) || { rows: [] }).rows.find(r => normCode(r.code) === code)
    || existing.find(r => r.id === bomVerId(pn, from, code));
  /* ⚠️ แถวใหม่ที่เพิ่มเข้ารุ่นซึ่ง "เป็นก้อนแบบเดิม" ต้องเป็นแถวแบบเดิม (bomId) ห้ามตอก bomVerId
   *    วันที่ของก้อนแบบเดิมคือ valid_from ล่าสุดในก้อน (bomVersions) ซึ่ง "ไม่นิ่ง" — ลบแถวที่ถือวันที่นั้นทิ้ง
   *    ก้อนจะถอยไปวันเก่ากว่า ถ้าแถวที่เพิ่งเพิ่มเป็นแถวรุ่นใหม่ที่ตอกวันที่ไว้ตายตัว มันจะแยกตัวเป็น
   *    รุ่นใหม่สุดที่มีบรรทัดเดียว แล้ว PO ใหม่หายสูตรเกือบทั้งใบ (ผู้ตรวจ #219 รอบ 3 ข้อ 1)
   *    อยู่ในก้อนแล้วแถวนี้ถือวันที่ from ไว้เอง วันที่ของก้อนจึงไม่ถอยต่ำกว่า from แม้ลบแถวอื่นทิ้ง
   *    (ตั้งแต่ผู้ตรวจ #219 รอบ 4 ข้อ 1 วันที่ของก้อนนิ่งแล้ว เพราะ legacyFroms นับแถวที่ลบด้วย
   *     แต่แถวที่เพิ่มยังต้องเข้าก้อน ไม่ใช่แยกเป็นรุ่นใหม่บรรทัดเดียว) */
  const intoLegacy = !prev && sameDateRows(existing, pn, from).some(r => !isVersionedRow(r));
  return {
    ...(prev || {}),
    id: prev ? prev.id : (intoLegacy ? bomId(pn, code) : bomVerId(pn, from, code)),
    pn, code,
    desc: String(input.desc || '').trim(),
    usage,
    unit: String(input.unit || '').trim().toUpperCase(),
    lines: prev ? prev.lines : 1,
    altPct: prev ? prev.altPct : null,
    // แก้มือแปลว่าคนยืนยันหน่วยเองแล้ว ไม่ใช่ค่าที่ระบบเดามาจากตาราง UOM
    uomConfirmed: true,
    uomWhy: '',
    rawQpa: usage, rawUom: String(input.unit || '').trim().toUpperCase(),
    rev: String(input.rev || (prev ? prev.rev : '') || 'มือ'),
    valid_from: prev ? String(prev.valid_from || '') : from,
    source: 'มือ · ' + String(input.by || 'หน้างาน'),
    imported_at: now,
    deleted: false,
    note: String(input.note || '').trim()
  };
}

/**
 * บรรทัดสูตรของ P/N หนึ่งที่ยังใช้อยู่ — ตัวที่หน้ารับเข้ากับหน้าจ่ายออกใช้กางรายการ (#78)
 *
 * ⚠️ ตัดบรรทัดที่ลบแล้ว (deleted) เสมอ — การลบบรรทัดสูตรคือติดธง แถวยังอยู่ใน bom
 *    เดิมหน้ารับเข้าไม่ตัด หน้าจ่ายออกตัด สองหน้าจึงกางไม่เท่ากัน · ทั้งสองหน้าต้องเรียกตัวนี้ ห้ามกรองเอง
 * เทียบ P/N เป็นข้อความ เพราะ P/N ที่มาจากไฟล์อาจเป็นตัวเลข
 * ⚠️ ห้ามตั้งชื่อ bomRowsOfPn — app.js มี computed ชื่อนั้นของหน้าแก้สูตรอยู่แล้ว มันบังตัว import
 *    แล้วหน้ารับเข้า/จ่ายออกพังด้วย "is not a function" (เจอตอนเปิดเบราว์เซอร์ตรวจ #79 · เทสอ่านซอร์สจับไม่ได้)
 */
export const activeBomRowsOf = (rows, pn, date = '') => {
  const v = versionAt(bomVersions((rows || []).filter(r => r && String(r.pn) === String(pn))).get(String(pn)), date);
  return v ? v.rows : [];
};

/* ══════════ BOM หลายรุ่น (เจ้าของเลือก 28 พ.ย. 2026) ══════════
 * แก้สูตรแล้ว PO ที่ออกก่อนวันที่สูตรใหม่มีผลต้องไม่โดนไปด้วย — เดิมเพิ่มรหัสใหม่แล้ว PO เก่าขึ้น short ทั้งที่ Delta ไม่เคยส่งรหัสนั้นให้ใบพวกนั้น
 * PO ใช้รุ่นที่มีผลอยู่ ณ วันที่ของ PO (head.since = วันแรกที่ PO โผล่ในไฟล์ PO · po-kit.js poHeader)
 *
 * รุ่น = บรรทัดที่ยังไม่ลบของ P/N เดียวกันที่วันที่มีผล (valid_from) เท่ากัน
 * แถวรุ่นใหม่ id = P/N@วันที่|รหัส (bomVerId) — วันที่อยู่ใน id จึงเก็บหลายรุ่นได้โดยไม่เพิ่มคอลัมน์ในชีต (ซิงค์ด้วย id อยู่แล้ว)
 * แถวแบบเดิม (id = P/N|รหัส) = รุ่นเดิมก้อนเดียวต่อ P/N · วันที่มีผล = valid_from ล่าสุดในก้อน รวมแถวที่ลบแล้ว (legacyFroms)
 *   ⚠️ ห้ามแยกแถวแบบเดิมตาม valid_from ของแต่ละแถว — แก้ทีละบรรทัด (makeManualRow) ได้วันที่ไม่ตรงกับแถวอื่นของ P/N เดียวกัน
 *      แยกแล้วรุ่นล่าสุดจะเหลือแค่บรรทัดที่แก้ แล้ว PO ใหม่หายสูตรไปเกือบทั้งใบ
 *   รุ่นเดิมกับรุ่นใหม่วันเดียวกัน = รุ่นเดียว · รหัสซ้ำกันใช้แถวรุ่นใหม่ (ไม่งั้นยอดเบิ้ล)
 * วันที่ของ PO เก่ากว่ารุ่นแรก = ใช้รุ่นแรก — ไม่รู้ว่าก่อนนั้นสูตรเป็นยังไง ใช้ของที่เก่าสุดที่มีดีกว่าไม่มีสูตรเลย
 * ไม่รู้วันที่ของ PO = ใช้รุ่นล่าสุด (เท่ากับพฤติกรรมเดิมก่อนมีหลายรุ่น)
 */
export const bomVerId = (pn, from, code) => `${pn}@${from}|${code}`;
export const isVersionedRow = r => !!r && String(r.id || '').startsWith(String(r.pn) + '@');

/**
 * วันที่มีผลของ "ก้อนแบบเดิม" (แถว id = P/N|รหัส) ของแต่ละ P/N — Map<pn, วันที่ใหม่สุดในก้อน>
 *
 * ⚠️ คิดจากแถวแบบเดิม **ทุกแถว รวมแถวที่ติดธงลบแล้ว** — ห้ามคิดจากเฉพาะแถวที่ยังไม่ลบ
 *    ไม่งั้นกดลบบรรทัดที่ถือวันที่ใหม่สุด วันที่ของก้อนจะ "ถอยหลัง" แล้วรุ่นที่ลงวันที่ย้อนหลัง
 *    (คีย์ hard copy / นำเข้าไฟล์ย้อนวันที่ — วิธีกู้ที่เราแนะนำเอง) จะเลื่อนขึ้นมาเป็นรุ่นใหม่สุด
 *    ผลคือ PO ใหม่ได้สูตรของรุ่นย้อนหลัง รหัสของสูตรเดิมหลุดทั้งที่ไม่ได้ลบ และบรรทัดที่เพิ่งลบยังอยู่
 *    (ผู้ตรวจ #219 รอบ 4 ข้อ 1) · แถวที่ลบยังอยู่ในฐานตาม B1 อยู่แล้ว วันที่จึงนิ่ง
 * bomVersions กับ sameDateRows ต้องใช้กฎนี้ให้ตรงกัน — เรียกตัวนี้ทั้งคู่ ห้ามคิดเอง
 */
export function legacyFroms(rows) {
  const out = new Map();
  for (const r of rows || []) {
    if (!r || isVersionedRow(r)) continue;
    const pn = String(r.pn), d = String(r.valid_from || '');
    if (d > (out.get(pn) || '')) out.set(pn, d);
  }
  return out;
}

/** Map<pn, [{ from, rows }]> เรียงวันที่เก่าไปใหม่ · ตัดแถวที่ลบแล้ว · ลำดับบรรทัดในรุ่นตามลำดับเดิม */
export function bomVersions(rows) {
  const legacy = new Map(), ver = new Map();
  // วันที่ของก้อนแบบเดิมคิดจากแถวแบบเดิมทุกแถวรวมที่ลบแล้ว (legacyFroms) · แถวที่ "ประกอบเป็นรุ่น" ยังเป็นแถวที่ยังไม่ลบเหมือนเดิม
  const legacyAt = legacyFroms(rows);
  for (const r of rows || []) {
    if (!r || r.deleted) continue;
    const pn = String(r.pn);
    if (isVersionedRow(r)) {
      if (!ver.has(pn)) ver.set(pn, new Map());
      const m = ver.get(pn), k = String(r.valid_from || '');
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    } else {
      if (!legacy.has(pn)) legacy.set(pn, []);
      legacy.get(pn).push(r);
    }
  }
  const out = new Map();
  for (const pn of new Set([...legacy.keys(), ...ver.keys()])) {
    const m = new Map(ver.get(pn) || []);
    const old = legacy.get(pn);
    if (old) {
      const from = legacyAt.get(pn) || '';
      const same = m.get(from);
      const have = new Set((same || []).map(r => normCode(r.code)));
      m.set(from, [...old.filter(r => !have.has(normCode(r.code))), ...(same || [])]);
    }
    out.set(pn, [...m.entries()].map(([from, rs]) => ({ from, rows: rs }))
      .sort((a, b) => a.from.localeCompare(b.from)));
  }
  return out;
}

/** รุ่นที่มีผล ณ วันที่ date — รุ่นล่าสุดที่ from <= date · เก่ากว่ารุ่นแรก = รุ่นแรก · ไม่มีวันที่ = รุ่นล่าสุด */
export function versionAt(list, date = '') {
  if (!list || !list.length) return null;
  const d = String(date || '');
  if (!d) return list[list.length - 1];
  let hit = null;
  for (const v of list) if (v.from <= d) hit = v;
  return hit || list[0];
}

/**
 * ดัชนีสูตรทำครั้งเดียว — { rowsOf(pn, date), usageOf(pn, code, date) }
 *   rowsOf  = activeBomRowsOf(rows, pn, date) (ลำดับเดิม) · usageOf = ต่อชิ้นของแถวแรกที่รหัสตรง (normCode) · ไม่มี = null
 *   date = วันที่ของ PO (head.since) · ไม่ส่ง = รุ่นล่าสุด
 * ⚠️ activeBomRowsOf กรองทั้งตารางทุกครั้งที่ถาม — หน้า over ถามทุกคู่ PO+รหัส จนค้างหลายวินาที (วัด 4 พ.ย. 2026)
 * ⚠️ rowsOf คืนอาร์เรย์ที่ใช้ร่วมกัน — ห้ามผู้เรียกแก้ในที่
 */
/**
 * ── รหัสที่ไม่ได้อยู่ทุกรุ่น ตัดสินจากของที่ PO รับมาจริง (เจ้าของสั่ง 29 พ.ย. 2026) ──
 * รหัสที่เพิ่มเข้ามาหรือถูกถอดออกระหว่างรุ่น ไม่ใช้วันที่ตัดสิน เพราะของจริงข้ามเส้นวันที่ได้
 * (PO เก่าที่ผลิตด้วยสูตรใหม่ · PO ใหม่ที่ Delta ยังส่งตามสูตรเดิม) แล้วจะขึ้น short / Over ที่พนักงานไม่รู้ว่าต้องทำอะไร
 *   has(code) = PO ใบนั้นเคยรับรหัสนี้ · รับแล้ว = อยู่ในสูตรของใบนั้น · ยังไม่ได้รับ = ไม่อยู่
 *   ยอดต่อชิ้น = ของรุ่นตามวันที่ ถ้ารุ่นนั้นไม่มี ใช้รุ่นที่ใกล้ที่สุดที่มี (ย้อนหลังก่อน แล้วค่อยไปข้างหน้า)
 * ⚠️ ราคาที่จ่าย: PO ที่ยังไม่ได้รับรหัสใหม่เลยจะไม่ขึ้น short ของรหัสนั้น (เจ้าของยอมรับ — ไม่อยากให้ขึ้นเรื่องที่ต้องมาเคลียร์)
 * รหัสที่อยู่ทุกรุ่นใช้รุ่นตามวันที่เหมือนเดิม · มีรุ่นเดียว = has ไม่มีผล · ไม่ส่ง has = ตามวันที่อย่างเดียว
 */
function diffOf(list) {
  let shared = null;
  const all = [];
  for (const v of list) {
    const s = new Set(v.rows.map(r => normCode(r.code)));
    for (const c of s) if (!all.includes(c)) all.push(c);
    shared = shared ? new Set([...shared].filter(c => s.has(c))) : s;
  }
  return { shared: shared || new Set(), extra: all.filter(c => !shared.has(c)) };
}
function borrowRow(list, v, code) {
  const i = list.indexOf(v);
  const has = x => x.rows.find(r => normCode(r.code) === code);
  for (let j = i - 1; j >= 0; j--) { const r = has(list[j]); if (r) return r; }
  for (let j = i + 1; j < list.length; j++) { const r = has(list[j]); if (r) return r; }
  return null;
}

export function bomIndex(rows) {
  const vers = bomVersions(rows), use = new WeakMap(), diff = new WeakMap();
  const none = [];
  const at = (pn, date) => versionAt(vers.get(String(pn)), date);
  const diffFor = list => { if (!diff.has(list)) diff.set(list, diffOf(list)); return diff.get(list); };
  const rowsOf = (pn, date, has) => {
    const list = vers.get(String(pn)), v = versionAt(list, date);
    if (!v) return none;
    if (typeof has !== 'function' || list.length < 2) return v.rows;
    const { shared, extra } = diffFor(list);
    const out = v.rows.filter(r => { const c = normCode(r.code); return shared.has(c) || has(c); });
    const inV = new Set(v.rows.map(r => normCode(r.code)));
    for (const c of extra) {
      if (inV.has(c) || !has(c)) continue;
      const r = borrowRow(list, v, c);
      if (r) out.push(r);
    }
    return out;
  };
  return {
    rowsOf,
    usageOf: (pn, code, date, has) => {
      const k = normCode(code);
      if (typeof has === 'function') {
        const hit = rowsOf(pn, date, has).find(r => normCode(r.code) === k);
        return hit ? Number(hit.usage) || 0 : null;
      }
      const v = at(pn, date);
      if (!v) return null;
      if (!use.has(v)) {
        const m = new Map();
        for (const r of v.rows) { const c = normCode(r.code); if (!m.has(c)) m.set(c, Number(r.usage) || 0); }
        use.set(v, m);
      }
      const m = use.get(v);
      return m.has(k) ? m.get(k) : null;
    }
  };
}

/* ══════════ เขียนสูตรเป็นรุ่น (BOM หลายรุ่น ใบ 2/2 · เจ้าของเลือก 28 พ.ย. 2026) ══════════
 * เดิมบันทึก/นำเข้าสูตร = แทนที่ทั้ง P/N แล้วสูตรเก่าหายไป PO ที่ออกก่อนแก้สูตรเลยโดนสูตรใหม่ไปด้วย
 * ตอนนี้: บันทึกเป็นรุ่นที่มีผลตั้งแต่วันที่ from · รุ่นวันเดียวกัน = แทนที่ทั้งรุ่น · รุ่นวันอื่นเก็บไว้ตามเดิม
 * ⚠️ ห้ามลบแถวทิ้งจากเครื่อง (db.del) — ติดธง deleted เท่านั้น ไม่งั้นเครื่องอื่นซิงค์แถวนั้นกลับมาให้
 */

/** รุ่นของ P/N หนึ่ง พร้อมช่วงที่มีผล — [{ from, to, rows, rev }] เก่าไปใหม่ · to = วันที่รุ่นถัดไปเริ่ม ('' = ยังใช้อยู่) */
export function versionsOfPn(rows, pn) {
  const list = bomVersions((rows || []).filter(r => r && String(r.pn) === String(pn))).get(String(pn)) || [];
  return list.map((v, i) => ({ from: v.from, to: i + 1 < list.length ? list[i + 1].from : '', rows: v.rows,
                               rev: (v.rows.find(r => r.rev) || {}).rev || '' }));
}

/**
 * หลักฐานบนการ์ดสูตร (record-ui-evidence · 29 พ.ย. 2026) — รุ่นนี้ต่างจากรุ่นก่อนตรงไหน
 * คืน { rows: Map<รหัส, { added, from }>, removed: [แถวของรุ่นก่อนที่รุ่นนี้ไม่มี] }
 *   added = รหัสที่เพิ่มในรุ่นนี้ · from = ยอดต่อชิ้นของรุ่นก่อน (เฉพาะรหัสที่ยอดเปลี่ยน) · ไม่มีรุ่นก่อน = ว่าง
 */
export function versionDiff(prev, cur) {
  const rows = new Map(), removed = [];
  if (!prev || !cur) return { rows, removed };
  const old = new Map(prev.rows.map(r => [normCode(r.code), r]));
  const now = new Set(cur.rows.map(r => normCode(r.code)));
  for (const r of cur.rows) {
    const k = normCode(r.code), o = old.get(k);
    if (!o) rows.set(k, { added: true, from: null });
    else if (Math.abs((Number(o.usage) || 0) - (Number(r.usage) || 0)) > 1e-9) rows.set(k, { added: false, from: Number(o.usage) || 0 });
  }
  for (const r of prev.rows) if (!now.has(normCode(r.code))) removed.push(r);
  return { rows, removed };
}

/**
 * PO ไหนใช้รุ่นไหน — หลักฐานของช่วงวันที่บนการ์ดสูตร
 * pos = [{ po, since }] ของ P/N นั้น (since = วันแรกที่ PO เข้ามาในไฟล์ PO) · คืน Map<from, [{ po, since }]> เรียงวันที่
 * กติกาเดียวกับ versionAt ที่ทุกหน้าใช้เลือกสูตร — ไม่คิดแยกเอง
 */
export function posOfVersions(versions, pos) {
  const out = new Map((versions || []).map(v => [v.from, []]));
  for (const p of pos || []) { const v = versionAt(versions, p.since); if (v) out.get(v.from).push(p); }
  for (const l of out.values()) l.sort((a, b) => String(a.since).localeCompare(String(b.since)) || String(a.po).localeCompare(String(b.po)));
  return out;
}

/** รุ่นนี้บันทึกเมื่อไหร่ มาจากไหน — แถวที่บันทึกล่าสุดในรุ่น { at: วันที่, source } */
export function versionSaved(v) {
  const r = (v ? v.rows : []).reduce((a, x) => (!a || String(x.imported_at || '') > String(a.imported_at || '') ? x : a), null);
  return r ? { at: String(r.imported_at || '').slice(0, 10), source: String(r.source || '') } : { at: '', source: '' };
}

/** บรรทัดของรุ่นล่าสุดทุก P/N — ตัวเลขสรุปหน้า BOM ใช้ตัวนี้ (นับทุกรุ่นแล้วบรรทัดเบิ้ล) */
export function latestBomRows(rows) {
  const out = [];
  for (const list of bomVersions(rows).values()) out.push(...list[list.length - 1].rows);
  return out;
}

/**
 * หนึ่งแถวต่อ (P/N, รหัส) เอาของรุ่นใหม่สุดที่มีรหัสนั้น — ใช้กับหน้าตั้งทะเบียนและกล่อง "รหัสที่ยังไม่มีในทะเบียน"
 *
 * ทำไมไม่ใช้ latestBomRows: รหัสที่มีแต่ในรุ่นเก่าจะหายจากหน้าตั้งทะเบียน ทั้งที่ PO ยุคนั้นยังต้องรับของรหัสนั้น
 * และยังต้องมีทะเบียน (borrowRow ยังหยิบแถวรุ่นเก่ามาใช้อยู่)
 * ทำไมไม่ใช้แถวดิบทั้งหมด: รหัสเดียวกันที่อยู่หลายรุ่นจะถูกนับซ้ำ (nPn / pns เบิ้ล) และชื่อ/หน่วยจะได้ของ
 * รุ่นเก่าสุด — หน่วยคนละมาตราส่วน (G vs KG) ทำให้ตั้งทะเบียนผิด (ผู้ตรวจ #219 รอบ 1 ข้อ 2)
 */
export function latestRowPerCode(rows) {
  const out = [];
  for (const list of bomVersions(rows).values()) {
    const seen = new Set();
    // ไล่จากรุ่นใหม่สุดย้อนขึ้นไป — รหัสที่เจอแล้วไม่เอาของรุ่นเก่ากว่าอีก
    for (let i = list.length - 1; i >= 0; i--) {
      for (const r of list[i].rows) {
        const c = normCode(r.code);
        if (seen.has(c)) continue;
        seen.add(c);
        out.push(r);
      }
    }
  }
  return out;
}

/** แถวที่ยังใช้อยู่ของรุ่นวันที่ from (รวมแถวแบบเดิมถ้าก้อนแบบเดิมมีวันที่ตรงกัน) — ตัวที่จะโดนแทนเมื่อบันทึกรุ่นวันเดียวกัน */
export function sameDateRows(existing, pn, from) {
  const p = String(pn), f = String(from || '');
  const mine = (existing || []).filter(r => r && String(r.pn) === p);
  // กฎเดียวกับ bomVersions เป๊ะ ๆ — วันที่ของก้อนคิดจากแถวแบบเดิมทุกแถวรวมที่ลบแล้ว (legacyFroms)
  // ไม่งั้นหลังลบบรรทัด นำเข้าไฟล์วันเดียวกับก้อนจะหาก้อนไม่เจอ แล้วลงเป็นรุ่นใหม่แทนที่จะแทนก้อน = สองแถว active ของรหัสเดียวกัน (ยอดเบิ้ล)
  const legacyFrom = legacyFroms(mine).get(p) || '';
  return mine.filter(r => !r.deleted && (isVersionedRow(r) ? String(r.valid_from || '') === f : legacyFrom === f));
}

/**
 * บันทึกสูตรของ P/N หนึ่งเป็นรุ่นที่มีผลตั้งแต่ from — ไม่แตะรุ่นอื่น
 * lines = แถวจาก makeBomRows / makeIncomeRows / manualBomPlan (id กับ valid_from จะตั้งใหม่ให้)
 * คืน { rows, removed, replacing } — removed = แถวของรุ่นวันเดียวกันที่ไม่มีในของใหม่ (ติดธง deleted แล้ว)
 */
export function writeVersion(existing, pn, from, lines, { now = new Date().toISOString() } = {}) {
  const p = String(pn), f = String(from || '');
  const rows = (lines || []).map(l => ({ ...l, id: bomVerId(p, f, l.code), pn: l.pn, valid_from: f, deleted: false }));
  const ids = new Set(rows.map(r => r.id));
  const same = sameDateRows(existing, p, f);
  const removed = same.filter(r => !ids.has(r.id)).map(r => ({ ...r, deleted: true, imported_at: now }));
  return { rows, removed, replacing: same.length };
}

/**
 * นำเข้าหลาย P/N ทีเดียว (ไฟล์ SAP · ใบเบิก) — แยกตาม P/N + วันที่มีผลของแต่ละแถว แล้วบันทึกเป็นรุ่น
 * วันที่มีผลว่าง = วันนี้ (today ตามเวลาไทย ผู้เรียกส่งมา)
 */
export function writeVersions(existing, lines, { today = '', now = new Date().toISOString() } = {}) {
  const groups = new Map();
  for (const l of lines || []) {
    const f = String(l.valid_from || '') || today || now.slice(0, 10);
    const k = String(l.pn) + '|@|' + f;
    if (!groups.has(k)) groups.set(k, { pn: l.pn, from: f, lines: new Map() });
    groups.get(k).lines.set(normCode(l.code), l);   // รหัสซ้ำในชุดเดียวกัน — ตัวหลังชนะ ไม่ให้ id ชนกัน
  }
  const out = { rows: [], removed: [] };
  for (const g of groups.values()) {
    const w = writeVersion(existing, g.pn, g.from, [...g.lines.values()], { now });
    out.rows.push(...w.rows); out.removed.push(...w.removed);
  }
  return out;
}

/**
 * ใบเบิกใบนี้ต่างจากรุ่นที่ใช้อยู่ ณ วันที่ในใบไหม (เจ้าของสั่ง 29 พ.ย. 2026)
 * ใบเบิกนำเข้าทุกสัปดาห์ · วันที่ในใบคือวันออกใบ ไม่ใช่วันที่สูตรเปลี่ยน · ต่อชิ้น = ยอดรวม ÷ จำนวนสั่ง จึงเพี้ยนนิดหน่อยทุกใบ
 * ไม่เทียบ = ทุกสัปดาห์ได้รุ่นใหม่ทุก P/N ทั้งที่สูตรไม่เปลี่ยน แล้วปุ่มรุ่นงอกจนดูไม่ออกว่ารุ่นไหนเปลี่ยนจริง
 * same = รหัสครบเท่ากัน และยอดต่างไม่เกิน tol (เกณฑ์เดียวกับ conflictsWithinPn ใน income-bom.js) · ยังไม่มีรุ่นเลย = ไม่ same
 * คืน { same, added, changed, removed, basis } — จำนวนรหัส · basis = วันที่ของรุ่นที่ใช้เทียบ
 */
export function compareToVersion(existing, pn, date, lines, tol = 0.02) {
  const v = versionAt(versionsOfPn(existing, pn), date);
  if (!v) return { same: false, added: (lines || []).length, changed: 0, removed: 0, basis: null };
  const old = new Map(v.rows.map(r => [normCode(r.code), Number(r.usage) || 0]));
  const now = new Map((lines || []).map(l => [normCode(l.code), Number(l.usage) || 0]));
  let added = 0, changed = 0, removed = 0;
  for (const [c, u] of now) {
    if (!old.has(c)) { added++; continue; }
    const o = old.get(c), lo = Math.min(o, u), hi = Math.max(o, u);
    if (lo > 0 ? (hi - lo) / lo > tol : hi !== lo) changed++;
  }
  for (const c of old.keys()) if (!now.has(c)) removed++;
  return { same: !added && !changed && !removed, added, changed, removed, basis: v.from };
}

/** แต่ละ P/N จะลงเป็นรุ่นไหน — บอกก่อนกดนำเข้า { from, to, isNew, replacing } */
export function versionTarget(existing, pn, from) {
  const vs = versionsOfPn(existing, pn), f = String(from || '');
  const next = vs.find(v => v.from > f);
  return { from: f, to: next ? next.from : '', isNew: !vs.length, replacing: sameDateRows(existing, pn, f).length };
}

/**
 * ยอดตามสูตรของรหัสหนึ่ง = ต่อชิ้น × จำนวนสั่ง — null ถ้าไม่มีในสูตร หรือยังไม่ได้ใส่จำนวนสั่ง
 *
 * ⚠️ Kit List ไม่ใช่ตัวกำหนดยอดตามสูตร (เจ้าของ 16 ก.ย. 2026)
 *    ถ้ารหัสมีในสูตรของ P/N นั้น ยอดตามสูตรต้องขึ้นทุกแถวทั้งหน้ารับเข้าและหน้าจ่ายออก
 *    ไม่ว่าแถวจะมาจาก Kit List · จากสูตร · จากที่เคยรับเข้ากับ PO นี้ หรือพนักงานคีย์รหัสเอง
 *    เดิมเติมให้เฉพาะแถวที่มาจาก Kit List กับจากสูตร แถวอื่นช่องตามสูตรว่างทั้งที่มีในสูตร
 * rows = บรรทัดสูตรที่ยังใช้อยู่ของ P/N นั้น (ผ่าน activeBomRowsOf มาแล้ว)
 * ปัดห้าตำแหน่งเหมือนยอดอื่นในระบบ — INVARIANTS A2
 */
export function reqmtOf(rows, code, order) {
  const n = Number(order) || 0;
  if (!n) return null;
  const hit = (rows || []).find(r => String(r.code) === String(code));
  return hit ? Math.round((Number(hit.usage) || 0) * n * 1e5) / 1e5 : null;
}

const r10 = n => Math.round(n * 1e10) / 1e10;

/**
 * ตั้ง BOM ทั้งใบด้วยมือ — Delta ให้มาเป็น hard copy ไม่มีไฟล์ (เจ้าของสั่ง 10 ต.ค. 2026)
 *
 * mode 'unit'  = คีย์ยอดต่อชิ้นตามใบ
 * mode 'total' = คีย์ยอดรวมทั้งใบ (เช่นใบเบิก) แล้วหารด้วย order (จำนวนสั่ง) เป็นยอดต่อชิ้น
 * ⚠️ บันทึกเป็นรุ่นที่มีผลตั้งแต่ valid_from (BOM หลายรุ่น) — รุ่นวันเดียวกันที่มีอยู่ถูกแทนทั้งรุ่น บรรทัดเดิมที่ไม่มีในใบใหม่ติดธง deleted
 *    ไม่ลบทิ้ง เพราะลบจริงแล้วเครื่องอื่นจะซิงค์มันกลับมา (กฎเดียวกับ deleteBomRow)
 * รหัสเดียวกันหลายบรรทัด = คนละขั้นตอนการผลิต รวมยอด (กฎเดียวกับใบเบิก/Kit List)
 * kind (เจ้าของสั่ง 29 พ.ย. 2026 — แยก "แก้ไขที่ผิด" กับ "เปลี่ยน Rev ใหม่" ให้พนักงานไม่ต้องจำเรื่องวันที่)
 *   'fix' = แก้ไขรุ่นนี้ — แทนรุ่นวันที่ valid_from (ต้องมีรุ่นนั้นอยู่) · วันที่ว่าง = รุ่นที่ไม่มีวันที่ ไม่ใช่วันนี้
 *   'rev' (ค่าเริ่มต้น) = Rev ใหม่ — วันที่ตรงกับรุ่นที่มีอยู่ = ผิด (กันกดผิดปุ่มแล้วไปแทนรุ่นเดิม)
 * คืน { ok, rows, removed, errors: [{ i, why }], warns: [{ i, code, why }], isNew, diff, from, to, basis, kind }
 *   from/to = ช่วงวันที่ PO ที่รุ่นนี้มีผล (to '' = ยังใช้อยู่) · basis = วันที่ของรุ่นที่ใช้เทียบ diff (null = P/N ใหม่)
 *   i = ลำดับแถวที่คีย์ (เริ่ม 0) · -1 = หัวใบ · แถวว่างทั้งแถวข้ามไปเฉย ๆ
 */
export function manualBomPlan(input = {}, existing = [], { materials = [], now = new Date().toISOString(), today = '' } = {}) {
  const pn = String(input.pn || '').trim();
  const mode = input.mode === 'total' ? 'total' : 'unit';
  const order = Number(input.order);
  const errors = [], warns = [];
  if (!pn) errors.push({ i: -1, why: 'ต้องระบุ P/N' });
  if (mode === 'total' && !(order > 0)) errors.push({ i: -1, why: 'คีย์เป็นยอดรวม ต้องใส่จำนวนสั่ง (ชิ้น) ด้วย' });
  const kind = input.kind === 'fix' ? 'fix' : 'rev';
  const vf = String(input.valid_from || '').trim();
  if (vf && !/^\d{4}-\d{2}-\d{2}$/.test(vf)) errors.push({ i: -1, why: 'วันที่มีผลไม่ถูกต้อง — เลือกวันที่ใหม่' });
  // แก้ไขรุ่นนี้ = วันที่ของรุ่นเดิม (ไฟล์ SAP ลงวันที่ล่วงหน้าได้) ไม่ใช่วันที่ที่พนักงานเลือก จึงไม่เช็กวันอนาคต
  else if (kind === 'rev' && vf && today && futureDateErr(vf, today)) errors.push({ i: -1, why: futureDateErr(vf, today) });   // เจ้าของสั่ง 27 พ.ย. 2026
  const matOf = new Map((materials || []).map(m => [normCode(m.material_code), m]));
  const merged = new Map();
  // ยอดต่อชิ้นของแต่ละแถวที่คีย์ — ให้จอโชว์ค่าเดียวกับที่จะบันทึก ไม่คิดซ้ำในเทมเพลต (ผู้ตรวจ #127 ข้อ ง)
  const lineUsage = [];
  (input.lines || []).forEach((l, i) => {
    lineUsage[i] = null;
    const code = normCode(l && l.code);
    const raw = l ? l.qty : null;
    if (!code && (raw === '' || raw == null)) return;
    if (!code) { errors.push({ i, why: 'ไม่มีรหัส — ใส่รหัส หรือกด ✕ ลบแถวนี้' }); return; }
    if (isInHouse(code)) { errors.push({ i, kind: 'inhouse', why: `${code} ขึ้นต้น 28 = ของทำเอง ไม่ใช่วัตถุดิบที่เบิกจากคลัง — ลบแถวนี้` }); return; }
    const q = Number(raw);
    const m = matOf.get(code);
    // ไม่มีในทะเบียน ส่วนใหญ่คือพิมพ์ค้างครึ่งเดียว — เดิมบอกให้ใส่หน่วย เหมือนชวนบันทึกรหัสผิด (ผู้ตรวจ #129)
    const half = m ? '' : ' · รหัสนี้ไม่มีในทะเบียน — พิมพ์ให้ครบหรือเลือกจากตัวเลือก';
    if (raw === '' || raw == null || !isFinite(q) || q <= 0) { errors.push({ i, why: `${code} ยอดต้องเป็นตัวเลขมากกว่าศูนย์${half}` }); return; }
    // ชื่อกับหน่วยมาจากทะเบียนเสมอ (เจ้าของสั่ง 10 ต.ค. 2026 — พนักงานคีย์แค่รหัสกับจำนวน)
    // คีย์หน่วยเองได้เฉพาะรหัสที่ไม่มีในทะเบียน หรือทะเบียนยังไม่มีหน่วย
    const unit = String(((m && m.unit) || l.unit || '')).trim().toUpperCase();
    if (!unit) { errors.push({ i, why: m ? `${code} ไม่มีหน่วย — ใส่หน่วยในช่องหน่วยของแถวนี้`
      : `${code} ไม่มีในทะเบียนและไม่มีหน่วย — พิมพ์รหัสให้ครบหรือเลือกจากตัวเลือก · ถ้าเป็นรหัสใหม่จริง ใส่หน่วยในช่องหน่วยของแถวนี้` }); return; }
    // เตือนเฉพาะแถวที่ผ่านแล้ว แถวที่ตกไปแล้วอยู่ในกล่องแดงที่เดียว (ผู้ตรวจ #127 ข้อ ช)
    if (!m) warns.push({ i, code, why: 'ไม่มีในทะเบียน' });
    const usage = mode === 'total' ? (order > 0 ? r10(q / order) : 0) : r10(q);
    // ยอดรวมแต่ยังไม่ใส่จำนวนสั่ง = ยังคิดต่อชิ้นไม่ได้ → null (จอโชว์ —) ไม่ใช่ 0 (ผู้ตรวจ #127 รอบ 2 ข้อ 1)
    lineUsage[i] = mode === 'total' && !(order > 0) ? null : usage;
    const hit = merged.get(code);
    if (hit) {
      if (hit.unit !== unit) { errors.push({ i, why: `${code} คีย์ซ้ำแต่หน่วยไม่ตรงกัน (${hit.unit} กับ ${unit})` }); return; }
      hit.usage = r10(hit.usage + usage); hit.lines++;
      if (l.note) hit.note = [hit.note, String(l.note).trim()].filter(Boolean).join(' · ');
    } else {
      merged.set(code, { code, unit, usage, lines: 1,
                         desc: String((m && m.description) || l.desc || '').trim(), note: String(l.note || '').trim() });
    }
  });
  if (!merged.size && !errors.length) errors.push({ i: -1, why: 'ยังไม่มีบรรทัดสูตร' });

  /* บันทึกเป็นรุ่นที่มีผลตั้งแต่ from (BOM หลายรุ่น) — ไม่แทนที่ทั้ง P/N อีกแล้ว
   * cur = รุ่นที่ PO ณ วันที่ from ใช้อยู่ตอนนี้ (ตัวเทียบให้เห็นว่าเปลี่ยนอะไร) · same = รุ่นวันเดียวกันที่จะถูกแทน */
  // แก้ไขรุ่นนี้: วันที่ว่าง = รุ่นที่ไม่มีวันที่ (ใบเบิกที่อ่านวันที่ไม่เจอ) ห้ามตกไปใช้วันนี้ ไม่งั้นกลายเป็นรุ่นใหม่
  const from = kind === 'fix' ? vf : (vf || today || now.slice(0, 10));
  const vers = versionsOfPn(existing, pn);
  const basis = versionAt(vers, from);
  const cur = basis ? basis.rows : [];
  const curOf = new Map(cur.map(r => [normCode(r.code), r]));
  const by = String(input.by || '').trim() || 'หน้างาน';
  const rows = [...merged.values()].map(l => ({
    id: bomVerId(pn, from, l.code), pn, code: l.code, desc: l.desc, usage: l.usage, unit: l.unit,
    lines: l.lines, altPct: null,
    // คนคีย์จากเอกสารเอง = ยืนยันหน่วยแล้ว ไม่ใช่ค่าที่ระบบเดามา
    uomConfirmed: true, uomWhy: '', rawQpa: l.usage, rawUom: l.unit,
    // วันที่ว่าง = วันนี้ตามเวลาไทย (ผู้เรียกส่ง today มา) · now.slice เป็นวันที่ UTC ตี 0–7 จะได้เมื่อวาน (ผู้ตรวจ #127 ข้อ จ)
    rev: String(input.rev || '').trim(), valid_from: from,
    // ขึ้นต้น 'มือ' — manualRowsOf จะเตือนก่อนนำเข้าไฟล์ทับ
    source: 'มือ · hard copy · ' + by, imported_at: now, deleted: false,
    note: [String(input.note || '').trim(), l.note].filter(Boolean).join(' · ')
  }));
  // ⚠️ ตัดออกเทียบด้วย id ไม่ใช่รหัสที่ normalize — แถวเดิมที่ id ต่างจากแถวใหม่ (เช่นรหัสตัวพิมพ์เล็กในฐาน)
  //    ต้องถูกติดธงลบ ไม่งั้นเหลือสองแถว active ของรหัสเดียวกัน = ยอดเบิ้ล (ผู้ตรวจ #127 รอบ 2 ข้อ 6)
  const newIds = new Set(rows.map(r => r.id));
  const removed = sameDateRows(existing, pn, from).filter(r => !newIds.has(r.id))
    .map(r => ({ ...r, deleted: true, imported_at: now }));
  // ตัดออก = รหัสที่รุ่นเทียบมี แต่รุ่นนี้ไม่มี (PO ตั้งแต่ from จะไม่มีรหัสนี้ในสูตร)
  const diff = { added: [], changed: [], same: 0,
                 removed: cur.filter(r => !merged.has(normCode(r.code))).map(r => r.code) };
  for (const r of rows) {
    const old = curOf.get(r.code);
    if (!old) diff.added.push(r.code);
    else if (Math.abs((Number(old.usage) || 0) - r.usage) > 1e-9 || String(old.unit || '').toUpperCase() !== r.unit) {
      diff.changed.push({ code: r.code, from: Number(old.usage) || 0, to: r.usage, fromUnit: old.unit || '', unit: r.unit });
    } else diff.same++;
  }
  const t = versionTarget(existing, pn, from);
  if (pn && kind === 'rev' && t.replacing) errors.push({ i: -1, kind: 'samedate',
    why: `วันที่ ${from} มีรุ่นอยู่แล้ว — ถ้าจะแก้รุ่นนั้น กด "แก้ไขรุ่นนี้" บนการ์ดสูตร` });
  if (pn && kind === 'fix' && !t.replacing) errors.push({ i: -1, why: `ไม่พบรุ่นวันที่ ${from || '(ไม่มีวันที่)'} ของ ${pn} — ปิดแล้วเปิดการ์ดสูตรใหม่` });
  return { ok: !errors.length, rows, removed, errors, warns, isNew: t.isNew, replacing: t.replacing, diff, lineUsage,
           from, to: t.to, basis: basis && !t.isNew ? basis.from : null, kind };
}

/** บรรทัดที่แก้มือไว้ของ P/N พวกนี้ — ใช้เตือนก่อนนำเข้าไฟล์ทับ */
export const manualRowsOf = (rows, targets) => {
  // targets = [{ pn, from }] — นำเข้าแทนเฉพาะรุ่นวันเดียวกัน (BOM หลายรุ่น) รุ่นวันอื่นไม่โดน · ส่ง P/N เปล่า = ทั้ง P/N แบบเดิม
  const out = [];
  for (const t of targets || []) {
    const hit = typeof t === 'object' && t ? sameDateRows(rows, t.pn, t.from)
      : (rows || []).filter(r => r && !r.deleted && String(r.pn) === String(t));
    out.push(...hit.filter(r => String(r.source || '').startsWith('มือ')));
  }
  return out;
};

/**
 * ตั้งทะเบียนวัตถุดิบจาก BOM ที่นำเข้ามาแล้ว
 *
 * ── ทำไมถึงคุ้ม ──────────────────────────────────────────────────
 * BOM ที่ Delta ให้มามีครบสามอย่างที่ทะเบียนต้องใช้ คือ รหัส ชื่อ และหน่วย
 * (วัดจากไฟล์จริง: 293 รหัสที่ขาดทะเบียน มีชื่อและหน่วยครบทั้ง 293)
 * และได้เฉพาะของที่ใช้ผลิตจริง ไม่ใช่ลากทั้ง 12,259 รหัสที่ส่วนใหญ่ตายไปแล้วมาทั้งก้อน
 *
 * ── สิ่งที่ BOM บอกไม่ได้ และห้ามเดาแทนคน ────────────────────────
 * หมวด    เดาจากชื่อให้ก่อน แต่ต้องให้แก้ได้ก่อนกดสร้าง
 * วันหมดอายุ  ไม่มีใน SAP เลย จึงติดธงรอตรวจไว้ทุกตัว
 *          (ยกเว้นหมวด CHEMICAL ที่ makeMaterial บังคับให้ต้องกรอกอยู่แล้ว)
 *
 * ⚠️ ของที่ทำเองในบ้าน (รหัสขึ้นต้น 28) ต้องไม่หลุดมาถึงตรงนี้
 * ตัวอ่าน SAP ตัดทิ้งตั้งแต่ต้นทางแล้ว แต่ถ้าวันหนึ่งมันหลุดมา
 * เราจะได้ "วัตถุดิบ" ชื่อ BOBBIN+WIRE ASSY ซึ่งคือของที่เราพันเอง ไม่ใช่ของที่ซื้อ
 * — เป็นของตระกูลเดียวกับที่ทำให้เกิด issue #26 จึงกันซ้ำอีกชั้นตรงนี้
 */
export function registryPlan(rows, materials) {
  const have = new Set(materials.map(m => normCode(m.material_code)));

  // ชื่อที่ทะเบียนมีอยู่แล้ว ใช้เตือนว่ากำลังจะสร้างของชื่อซ้ำกับรหัสเดิม
  const descOwners = new Map();
  for (const m of materials) {
    const d = normDesc(m.description);
    if (!d) continue;
    if (!descOwners.has(d)) descOwners.set(d, []);
    descOwners.get(d).push(normCode(m.material_code));
  }

  const byCode = new Map();
  const inHouse = [];
  for (const r of rows) {
    const code = normCode(r.code);
    if (!code || have.has(code)) continue;
    if (/^28/.test(code)) { if (!inHouse.includes(code)) inHouse.push(code); continue; }
    const e = byCode.get(code) || { code, pns: [], nPn: 0, descs: new Map(), units: new Map() };
    e.nPn++;
    if (e.pns.length < 6) e.pns.push(r.pn);
    const d = String(r.desc || '').trim();
    const u = String(r.unit || '').trim().toUpperCase();
    if (d) e.descs.set(d, (e.descs.get(d) || 0) + 1);
    if (u) e.units.set(u, (e.units.get(u) || 0) + 1);
    byCode.set(code, e);
  }

  // ชื่อกับหน่วยอาจไม่ตรงกันข้าม P/N เพราะ SAP ตัดชื่อคนละที่ — เอาตัวที่พบบ่อยสุด แล้วบอกว่ามีตัวอื่นด้วย
  // เท่ากันให้เอาชื่อที่ยาวกว่า เพราะ SAP ตัดท้ายทิ้ง ตัวยาวกว่าจึงบอกอะไรได้มากกว่าเสมอ
  const pickDesc = m =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length
                                 || a[0].localeCompare(b[0]))[0];
  const pickUnit = m => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const list = [...byCode.values()].map(e => {
    const d = pickDesc(e.descs), u = pickUnit(e.units);
    const desc = d ? d[0] : '';
    return {
      code: e.code,
      desc,
      unit: u ? u[0] : '',
      category: categorize(desc),
      pns: e.pns,
      nPn: e.nPn,
      descVaries: e.descs.size > 1,
      otherDescs: [...e.descs.keys()].filter(x => x !== desc),
      // หน่วยไม่ตรงกันคือเรื่องใหญ่กว่าชื่อไม่ตรง เพราะตัวเลขในสูตรจะคนละมาตราส่วน
      unitVaries: e.units.size > 1,
      units: [...e.units.keys()],
      noUnit: e.units.size === 0,
      dupDesc: descOwners.get(normDesc(desc)) || []
    };
  }).sort((a, b) => a.code.localeCompare(b.code));

  return {
    rows: list,
    total: list.length,
    unitVaries: list.filter(r => r.unitVaries).length,
    noUnit: list.filter(r => r.noUnit).length,
    dupDesc: list.filter(r => r.dupDesc.length).length,
    inHouseSkipped: inHouse
  };
}

/**
 * แผนการนำเข้า — บอกให้เห็นก่อนกดว่าจะเกิดอะไรขึ้น
 * ตั้งใจให้ตัวเลข "ที่จะหายไป" เด่นพอ ๆ กับ "ที่จะเข้ามา"
 * ของที่หายเงียบ ๆ คือสิ่งที่ทำให้ยอดผิดโดยไม่มีใครรู้
 */
export function importPlan(docs, existingRows, { today = '' } = {}) {
  const okDocs = docs.filter(d => d.ok);
  // ลงเป็นรุ่นตามวันที่มีผลของไฟล์ (BOM หลายรุ่น) · replacing = บรรทัดของรุ่นวันเดียวกันที่จะถูกแทน (รุ่นวันอื่นไม่โดน)
  const perPn = okDocs.map(d => ({
    pn: d.pn, rev: d.rev, valid_from: d.valid || today,
    incoming: d.lines.length,
    ...(({ replacing, isNew, to }) => ({ replacing, isNew, to }))(versionTarget(existingRows, d.pn, d.valid || today)),
    blocked: d.dropped.badUom.length,
    inhouse: d.dropped.inhouse.length,
    unconfirmed: d.unconfirmed.length
  }));
  // ไฟล์เดียวกันลากเข้าซ้ำสองครั้ง ต้องเห็นก่อนว่าเป็นตัวเดิม
  const dupInBatch = okDocs.map(d => d.pn)
    .filter((pn, i, a) => a.indexOf(pn) !== i);
  return { perPn, dupInBatch: [...new Set(dupInBatch)], failed: docs.filter(d => !d.ok) };
}
