/**
 * PO รายวัน และ Kit List จาก Delta
 *
 * ── สามไฟล์ สามหน้าตา ────────────────────────────────────────────
 *   PO รายวัน       ไฟล์เดียว บอกว่าวันนี้มี PO อะไรบ้าง P/N ไหน จำนวนเท่าไหร่
 *                   และมีหมายเหตุของขาด/ETA ปนอยู่ในคอลัมน์ข้อความอิสระ
 *   Kit List 22-H   บอกว่าแต่ละ PO Delta จ่ายวัตถุดิบอะไรมาจริงบ้าง
 *   Kit List กลุ่มจ่ายรวม  Tube · Chemical · Copper foil · Solder จ่ายเป็นรอบสัปดาห์
 *
 * ── ทำไมต้องแยก Kit List ออกจาก BOM ──────────────────────────────
 * BOM บอกว่า "ตามสูตรต้องใช้เท่าไหร่" · Kit List บอกว่า "Delta จ่ายมาจริงเท่าไหร่"
 * สองอย่างนี้ไม่เท่ากันและไม่ควรทำให้เท่ากัน ตอนคีย์รับเข้าจึงยึด Kit List ก่อนเสมอ
 * แล้วใช้ BOM เป็นตัวสำรองเมื่อยังไม่มี Kit List ของ PO นั้น
 *
 * ⚠️ ตัวเลขทั้งหมดในไฟล์พวกนี้ซ้ำบรรทัดได้ ต้องรวมยอดก่อนใช้เสมอ
 * PO เดียวกัน + รหัสเดียวกัน โผล่ได้หลายบรรทัดเพราะเป็นคนละขั้นตอนการผลิต
 * ถ้าไม่รวม จะเห็นแค่บรรทัดสุดท้ายแล้วยอดขาดไปเงียบ ๆ
 * (ของจริงเจอ 3 คู่ในไฟล์ 22-H เช่น TUBE PTFE 5.4 + 5.4 = 10.8)
 *
 * ไฟล์นี้ไม่รู้จัก SheetJS โดยตั้งใจ — รับ array of array ที่แปลงมาแล้ว
 * จะได้เทสด้วย node ล้วนได้ ทั้งที่ของจริงมาจาก .xls ที่เปิดใน node ไม่ได้
 */

import { localDate } from '../core/localtime.js';
import { receivedOfDoc } from '../core/balance.js';
import { counts, round5 } from '../core/ledger.js';
import { poOwnerOf, poVisibleTo, resolveEntity } from './entities.js';

const pad = n => String(n).padStart(2, '0');
const r6 = n => Math.round(n * 1e6) / 1e6;

const THAI_MONTH = { 'ม.ค': 1, 'ก.พ': 2, 'มี.': 3, 'เม.': 4, 'พ.ค': 5, 'มิ.': 6,
                     'ก.ค': 7, 'ส.ค': 8, 'ก.ย': 9, 'ต.ค': 10, 'พ.ย': 11, 'ธ.ค': 12,
                     'มกร': 1, 'กุม': 2, 'มีน': 3, 'เมษ': 4, 'พฤษ': 5, 'มิถ': 6,
                     'กรก': 7, 'สิง': 8, 'กัน': 9, 'ตุล': 10, 'พฤศ': 11, 'ธัน': 12 };

/** "ที่ 27 กรกฎาคม พ.ศ. 2569" → "2026-07-27" (พ.ศ. ลบ 543) */
export function parseThaiDate(s) {
  const m = String(s).match(/ที่\s*(\d{1,2})\s*([ก-๙.]+)\s*พ\.?ศ\.?\s*(\d{4})/);
  if (!m) return '';
  const mo = THAI_MONTH[m[2].slice(0, 3)];
  return mo ? (+m[3] - 543) + '-' + pad(mo) + '-' + pad(+m[1]) : '';
}

/** วันที่แบบ serial ของ Excel — ฐานคือ 30 ธ.ค. 1899 ไม่ใช่ 1 ม.ค. 1900 */
export function excelDate(v) {
  // ⚠️ ถ้าใครเปิดไฟล์ด้วย cellDates:true เซลล์วันที่จะมาเป็น Date ไม่ใช่เลข serial
  // ตัวอ่านไฟล์กลุ่มจ่ายรวมเจอของแบบนี้มาแล้ว และตัวนี้เคยคืนค่าว่างเงียบ ๆ
  // ซึ่งแปลว่าวันที่ของทั้งไฟล์หายไปโดยไม่มีอะไรฟ้อง (เจอตอนลองกับไฟล์ 22-H จริง 23 ก.ย. 2026)
  // ⚠️ ค่าที่ xlsx คืนมาไม่ได้ตรงเที่ยงคืน · เซลล์ที่แสดง 29/7 ได้ Date เป็น
  // 28/7 เวลา 23:59:56 (เศษจากการแปลง serial) — อ่านตรง ๆ ได้วันที่ 28 คือทั้งไฟล์เลื่อนหนึ่งวัน
  // จึงปัดเป็นนาทีที่ใกล้ที่สุดก่อนค่อยอ่านวัน แบบเดียวกับ matDate ใน matfollow.js
  if (v instanceof Date && !isNaN(v)) {
    const t = new Date(Math.round(v.getTime() / 60000) * 60000);
    return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
  }
  if (typeof v !== 'number' || v <= 40000 || v >= 60000) return '';
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
  return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
}

/**
 * ทำให้ข้อความเทียบกันได้ ไม่ว่าจะเว้นวรรคหรือพิมพ์เล็กใหญ่ยังไง
 *
 * ตัดเครื่องหมาย ' ทิ้งด้วย เพราะหัวตารางของจริงสะกดไม่เหมือนกันในไฟล์เดียวกัน
 * — "ORDER Q'TY" มี แต่ "REQ QTY" ไม่มี ถ้าไม่ตัด ตัวจับหัวคอลัมน์จะพลาดใบใดใบหนึ่งเสมอ
 * และผลของการพลาดคือคอลัมน์นั้นกลายเป็น null เงียบ ๆ ไม่ใช่ฟ้องว่าอ่านไม่ได้
 */
const norm = v => String(v == null ? '' : v).replace(/[\s']+/g, '').toUpperCase();
const numOf = v => typeof v === 'number' ? v
                 : (v == null || v === '' ? null : (isNaN(+v) ? null : +v));
const codeOf = v => typeof v === 'number' ? String(Math.round(v))
                  : String(v == null ? '' : v).trim();

/**
 * PO รายวัน
 *
 * อ่านตามตำแหน่งคอลัมน์ เพราะไฟล์นี้ไม่มีหัวตารางให้จับ
 * แถวข้อมูลดูจาก "คอลัมน์ A เป็นตัวเลขลำดับ และคอลัมน์ D มีเลข PO"
 * วันที่มาจากแถวหัวเรื่องภาษาไทยที่โผล่คั่นเป็นช่วง ๆ
 */
export function parsePoFile(aoa) {
  const pos = [];
  let curDate = '', cur = null;
  for (const row of aoa) {
    if (!row) continue;
    const a = row[0];
    if (typeof a === 'string' && a.includes('subcontract')) {
      const d = parseThaiDate(a);
      if (d) curDate = d;
      cur = null;
      continue;
    }
    if (typeof a === 'number' && row[3]) {
      const po = String(row[3]).trim();
      pos.push({
        id: 'P' + curDate + '-' + po,
        date: curDate,
        // เก็บไว้เป็นข้อมูลดิบให้คนอ่าน — ⚠️ ห้ามเอาไปตัดสินนิติบุคคล (เจ้าของ 19 ก.ย. 2026)
        // Delta กรอกมาไม่ตรงเป็นบางใบ · นิติบุคคลอ่านจากเลขที่ PO เท่านั้น (entities.js poOwnerOf)
        sub: String(row[1] || '').trim(),
        pn: row[2] != null ? String(Math.round(Number(row[2]) || 0)) : '',
        po,
        qty: Number(row[5]) || 0,
        core: String(row[9] || '').trim(),
        remark: String(row[16] || '').trim(),
        l_note: ''
      });
      cur = pos[pos.length - 1];
    }
    // ⚠️ คอลัมน์ L (หมายเหตุของขาด / ETA) ไม่แกะเป็นเรื่อง short แล้ว — เจ้าของสั่ง 7 พ.ย. 2026
    // ซ้ำกับการ์ด "ยังรับไม่ครบตาม BOM" · พนักงานตั้งเรื่องซ้ำแล้วยอดผิด · เรื่องเก่าที่แกะไว้แล้วยังอยู่ตามเดิม
    // เก็บเป็นข้อความดิบใน l_note แทน (เจ้าของอนุญาต 27 พ.ย. 2026) — ใช้หา PC / MC RETURN ของคืนของแบบ 3
    // หมายเหตุอยู่ทั้งแถว PO และแถวถัดลงมาที่ไม่มีเลขลำดับ (หลายรหัสต่อ PO) → ต่อกันทีละบรรทัด
    const note = row[11];
    if (cur && typeof note === 'string' && note.trim()) cur.l_note = cur.l_note ? cur.l_note + '\n' + note.trim() : note.trim();
  }
  return { pos, dates: [...new Set(pos.map(p => p.date))].filter(Boolean) };
}

/**
 * แบบของไฟล์ Kit List สามแบบ — ตัดสินจากชื่อไฟล์ แล้วเช็กข้างในซ้ำ (เจ้าของเคาะ 24 ก.ย. 2026)
 *
 *   Chem     `Chem…`/`Chemical…` + เดือน-วัน    Delta ตั้งมา เช่น "Chemical- Sep-9"   → แท็บรับเข้ารวมรายรอบ
 *   Packing  `Packing` + เดือน-วัน              Delta ตั้งมา เช่น "Packing_Sep-23"    → แท็บรับเข้ารวมรายรอบ
 *   Mat      `Mat` + เดือน-วัน + นิติบุคคล       พนักงานเปลี่ยนชื่อเอง เช่น "Mat Sep-23 H" → หน้ารับเข้า
 *
 * ⚠️ ชื่อไม่ตรงรูปแบบ = ปฏิเสธ ให้เปลี่ยนชื่อ (เจ้าของเลือกเอง ไม่ใช่เดาจากข้างในแทน)
 * ⚠️ ห้ามเชื่อชื่ออย่างเดียว — ชื่อเป็นของที่คนพิมพ์ ตั้งผิดแล้วตัวอ่านผิดแบบจะ "อ่านได้"
 *    ด้วยเลขผิดทั้งใบโดยไม่ฟ้อง (ชีตซ่อนของ 23-H เคยให้จำนวนสั่งมาเป็นรหัสวัตถุดิบ) จึงต้องเทียบกับข้างในเสมอ
 * ⚠️ Mat ต้องมีตัวคั่นก่อนเดือน — ใบแจ้งยอดขาด/เกินของ Delta ชื่อ "mat'l short…" ขึ้นต้นด้วย mat เหมือนกัน
 */
export const KIT_KINDS = {
  mat:     { label: 'Mat (รับเข้าปกติ)',   where: 'หน้ารับเข้า',          example: 'Mat Sep-23 H' },
  chem:    { label: 'Chem (กลุ่มจ่ายรวม)', where: 'แท็บรับเข้ารวมรายรอบ', example: 'Chemical Sep-9' },
  packing: { label: 'Packing',            where: 'แท็บรับเข้ารวมรายรอบ', example: 'Packing Sep-23' }
};
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST',
                'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const NAME_RX = {
  chem:    /^chem(?:ical)?[\s_-]*([a-z]{3,9})[\s_-]*(\d{1,2})(?!\d)/i,
  packing: /^packing[\s_-]*([a-z]{3,9})[\s_-]*(\d{1,2})(?!\d)/i,
  mat:     /^mat[\s_-]+([a-z]{3,9})[\s_-]*(\d{1,2})[\s_-]+([a-z])(?![a-z])/i
};

/**
 * อ่านชื่อไฟล์ → { kind, date, entity } · ไม่ตรงรูปแบบ = kind ว่าง
 * ชื่อไม่มีปี — ใช้ปีของ today แต่ถ้าได้วันที่เลย today ไปเกินสองเดือน ถือว่าเป็นปีก่อน
 * (ไฟล์ Dec ที่เปิดเดือน Jan) · วันที่ไม่มีจริง เช่น Feb-30 = ไม่ตรงรูปแบบ
 */
export function kitNameInfo(fileName, { today = '' } = {}) {
  const base = String(fileName || '').replace(/\.[a-z0-9]+$/i, '').trim();
  for (const kind of ['chem', 'packing', 'mat']) {
    const m = NAME_RX[kind].exec(base);
    if (!m) continue;
    // เดือนต้องเป็นต้นคำของชื่อเดือนจริง (Sep · Sept · September) — "Sepxx" ไม่ผ่าน
    const w = m[1].toUpperCase(), mon = MONTHS.findIndex(x => x.startsWith(w)), day = +m[2];
    if (mon < 0) continue;
    const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
    let y = t ? +t[1] : new Date().getFullYear();
    const at = yy => new Date(Date.UTC(yy, mon, day));
    if (at(y).getUTCDate() !== day) continue;
    if (t && at(y) - Date.UTC(+t[1], +t[2] - 1, +t[3]) > 62 * 864e5) y--;
    const date = y + '-' + pad(mon + 1) + '-' + pad(day);
    return { kind, date, entity: kind === 'mat' ? m[3].toUpperCase() : '' };
  }
  return { kind: '', date: '', entity: '' };
}

/**
 * ข้างในไฟล์หน้าตาเป็นแบบไหน — ดูเฉพาะชีตที่ไม่ซ่อน (ชีตซ่อนของ 23-H หน้าตาเหมือน Chem)
 * ชื่อเอกสารที่หัวไฟล์ก่อน แล้วค่อยหัวตาราง:
 *   "Work Order Material Kit List" = Chem · "MATERIAL ISSUE PO SUBCONTRACT" = Mat
 *   หัวตารางมี PO No. + Material แต่ไม่มี 541 Qty = Packing (ไฟล์ Packing ไม่มีชื่อเอกสาร)
 */
export function kitContentKind(sheets = []) {
  for (const sh of (sheets || []).filter(s => s && !s.hidden)) {
    const aoa = sh.aoa || [];
    for (let i = 0; i < Math.min(aoa.length, 40); i++) {
      const row = aoa[i] || [], n = row.map(norm);
      if (n.some(x => x.includes('WORKORDERMATERIALKITLIST'))) return 'chem';
      if (n.some(x => x.startsWith('MATERIALISSUEPOSUBCONTRACT'))) return 'mat';
      if (n.includes('PONO.') && n.includes('MATERIAL')) {
        return n.some(x => x.startsWith('541QTY')) ? 'chem' : 'packing';
      }
      if (typeof row[3] === 'string' && n[3].startsWith('CODE')) return 'mat';
    }
  }
  return '';
}

/**
 * ด่านเดียวของทุกหน้าที่รับไฟล์ Kit List — want = แบบที่หน้านั้นรับ
 * คืน { ok, kind, date, entity, error } · error เขียนทางออกไว้ให้เสมอ (G3)
 */
export function kitFileCheck(fileName, sheets, { today = '', want = [] } = {}) {
  const name = kitNameInfo(fileName, { today });
  const lab = k => KIT_KINDS[k].label;
  const fail = error => ({ ok: false, kind: name.kind, date: name.date, entity: name.entity, error });
  if (!name.kind) {
    return fail('ชื่อไฟล์ไม่ตรงรูปแบบ — เปลี่ยนชื่อไฟล์แล้วเลือกใหม่ · '
      + Object.values(KIT_KINDS).map(k => k.label + ' เช่น "' + k.example + '"').join(' · '));
  }
  const inside = kitContentKind(sheets);
  if (!inside) return fail('ข้างในไฟล์ไม่ใช่ Kit List ของ Delta แบบที่รู้จัก — ตรวจว่าเลือกไฟล์ถูกไหม');
  if (inside !== name.kind) {
    return fail('ชื่อไฟล์บอกว่าเป็น ' + lab(name.kind) + ' แต่ข้างในเป็นแบบ ' + lab(inside)
      + ' — ตรวจชื่อไฟล์ก่อน ถ้าตั้งชื่อผิดให้เปลี่ยนแล้วเลือกใหม่');
  }
  if (want.length && !want.includes(name.kind)) {
    return fail('ไฟล์ ' + lab(name.kind) + ' ต้องนำเข้าที่' + KIT_KINDS[name.kind].where);
  }
  return { ok: true, kind: name.kind, date: name.date, entity: name.entity, error: '' };
}

/**
 * บรรทัดที่นิติบุคคล (จากเลข PO) ไม่ตรงกับตัวย่อท้ายชื่อไฟล์ Mat — เตือน ไม่ปฏิเสธ (ไฟล์เดียวมี H/U ปนได้)
 * ⚠️ นับเฉพาะบรรทัดที่นิติบุคคลมาจากเลข PO จริง (guess · unregistered) — PO ที่เดาไม่ออกตกไปใช้ตัวบนหัวจอ
 *    ถ้านับด้วย ข้อความ "ลงนิติบุคคลตามเลข PO" จะไม่จริงสำหรับบรรทัดพวกนั้น (ผู้ตรวจ #109 ข้อ ค)
 */
const FROM_PO = new Set(['guess', 'unregistered']);
export const kitEntityMismatch = (lines = [], letter = '') =>
  !letter ? [] : (lines || []).filter(l => l && l.entity && FROM_PO.has(l.entityFrom)
    && !String(l.entity).toUpperCase().endsWith('-' + String(letter).toUpperCase()));

/**
 * เลือกชีต Kit List ของจริงในไฟล์ — ชีตแรกที่ไม่ซ่อนและมีหัวตาราง CODE ที่คอลัมน์ที่สี่
 * (กฎเดียวกับที่ parseKitList ใช้จับหัวตาราง) · ไม่เจอ = ชีตแรกที่ไม่ซ่อน
 *
 * ⚠️ ห้ามกลับไปอ่านชีตแรกเฉย ๆ — ไฟล์ 23-H (เจ้าของเจอ 24 ก.ย. 2026) มีชีตซ่อนของ Delta
 * วางอยู่หน้าชีตข้อมูลจริง หัวตารางมีทั้ง PO No. กับ Material
 *   - ที่หน้ารับเข้า ตัวดักไฟล์กลุ่มจ่ายรวมจับชีตซ่อนนั้น แล้วไล่ไฟล์ทั้งไฟล์ไปผิดแท็บ
 *   - ที่หน้า PO / Kit List อ่านชีตซ่อนเป็น Kit List ได้หน้าตาปกติ เพราะคอลัมน์ที่สี่ของชีตนั้น
 *     เป็นตัวเลข (จำนวนสั่ง) — ได้รหัสวัตถุดิบมั่วทั้งใบโดยไม่มีอะไรฟ้อง
 * sheets = [{ name, hidden, aoa }] แบบเดียวกับที่ parseKitChem รับ
 */
export function pickKitSheet(sheets = []) {
  const shown = (sheets || []).filter(s => s && !s.hidden);
  const isKit = s => (s.aoa || []).slice(0, 40)
    .some(r => r && typeof r[3] === 'string' && r[3].trim().toUpperCase().startsWith('CODE'));
  return shown.find(isKit) || shown[0] || null;
}

/**
 * Kit List รายวัน (22-H) — Delta จ่ายอะไรมาบ้างต่อ PO
 * ใช้เติมช่อง "Issue" ตอนคีย์รับเข้า เหลือให้พนักงานคีย์แค่ยอดนับจริง
 */
export function parseKitList(aoa) {
  let docDate = '', group = '';
  for (const row of aoa.slice(0, 3)) {
    if (!row) continue;
    for (const v of row) {
      if (!docDate) { const d = excelDate(v); if (d) docDate = d; }
      if (typeof v === 'string' && /^SUB-/.test(v.trim())) group = v.trim();
    }
  }

  const agg = new Map();
  let headers = 0, subtotals = 0, rawLines = 0, skipped = 0;
  for (const row of aoa) {
    if (!row) continue;
    const c3 = row[3];
    // หัวตารางพิมพ์ซ้ำทุกหน้า และมีแถวรวมย่อยของแต่ละรหัส — ทั้งคู่ไม่ใช่ข้อมูล
    if (typeof c3 === 'string' && c3.trim().toUpperCase().startsWith('CODE')) { headers++; continue; }
    if (typeof c3 === 'string' && /total/i.test(c3)) { subtotals++; continue; }
    // รหัสส่วนใหญ่เป็นตัวเลข แต่มีรหัสที่มีตัวอักษรปน (เลขล้วนตามด้วย R และเลข) ซึ่ง Excel เก็บเป็นข้อความ
    // เดิมรับแต่ตัวเลข บรรทัดพวกนั้นหายเงียบจากไฟล์ 23-H (24 ก.ย. 2026)
    // ⚠️ ข้อความต้องขึ้นต้นด้วยเลขอย่างน้อยหกหลัก — ไฟล์ PO มีเลข PO อยู่คอลัมน์นี้ (ขึ้นต้นด้วยตัวอักษร)
    //    ถ้ารับข้อความทุกแบบ ไฟล์ PO จะถูกอ่านเป็น Kit List
    const textCode = typeof c3 === 'string' && /^\d{6,}[A-Z0-9]*$/i.test(c3.trim());
    if ((typeof c3 !== 'number' && !textCode) || !row[1]) {
      // มี PO มี "อะไรสักอย่าง" ที่ช่องรหัส แต่อ่านเป็นรหัสไม่ได้ = บรรทัดที่หายไป ต้องนับให้เห็น (ผู้ตรวจ #107)
      if (row[1] && c3 !== null && c3 !== undefined && String(c3).trim() !== '') skipped++;
      continue;
    }
    rawLines++;
    const code = textCode ? c3.trim().toUpperCase() : String(Math.round(c3));
    const po = String(row[1]).trim();
    const id = 'K' + docDate + '-' + po + '-' + code;
    const issue = typeof row[6] === 'number' ? row[6] : null;
    const hit = agg.get(id);
    if (hit) { hit.issue = r6((hit.issue || 0) + (issue || 0)); hit.n++; }
    else agg.set(id, { id, date: docDate, group, po, src: '',
      pn: typeof row[2] === 'number' ? String(Math.round(row[2])) : String(row[2] || '').trim(),
      code, desc: String(row[4] || '').trim(),
      unit: String(row[5] || '').trim().toUpperCase(),
      issue, orderQty: null, req: null, remark: '', n: 1 });
  }
  const rows = [...agg.values()];
  return { rows, docDate, group, headers, subtotals, rawLines, skipped,
           merged: rows.filter(r => r.n > 1),
           pos: [...new Set(rows.map(r => r.po))],
           codes: [...new Set(rows.map(r => r.code))] };
}

/**
 * Kit List กลุ่มจ่ายรวม — Tube · Chemical · Copper foil · Solder
 *
 * ต่างจาก 22-H สามอย่าง
 *   1. ไฟล์เดียวมีหลายชีต (แยกตามกลุ่มโรงงาน H / U) และมีชีตซ่อนที่ไม่ใช่ข้อมูล
 *   2. ชีตเดียวมีได้หลายรหัส คั่นด้วยแถวรวมยอด — ห้ามเชื่อชื่อชีต ต้องอ่านรายบรรทัด
 *   3. มีคอลัมน์ Order Q'TY และ Model (P/N) มาให้ → เทียบกับ BOM ได้เลย
 *   4. บางบรรทัดเขียน Return ในคอลัมน์ Material Document No. — ของไม่ได้มาใหม่
 *      แต่ตัดจากยอด over ที่ค้างอยู่ที่เรา · แถวพวกนี้ได้ป้ายที่มาเป็น 'chemover'
 *      ⚠️ ป้ายที่มาต้องต่างกัน ไม่ใช่แค่ธง fromOver เพราะ fromOver ไม่ใช่คอลัมน์ที่ซิงค์
 *      เครื่องอื่นที่รับข้อมูลมาทางชีตจึงแยกสองอย่างนี้ออกจากกันไม่ได้ถ้าดูแต่ธง
 *
 * ⚠️ ไฟล์จริงเว้นช่องวันที่ไว้ว่างทั้งสองที่ (Documet Issue Date และ Date)
 * จึงรับ fallbackDate มาใช้แทน ไม่ใช่เดาวันที่เอง — วันที่ผิดแปลว่ารายการไปโผล่ผิดวัน
 *
 * รับ { sheets: [{ name, hidden, aoa }] } ไม่ใช่ workbook ของ SheetJS
 * เพื่อให้เทสได้โดยไม่ต้องมีไฟล์จริง
 */
export function parseKitChem(book, { fallbackDate = '', packing = false } = {}) {
  const agg = new Map(), sheets = [], skipped = [], gaps = [], blocks = [];
  let rawLines = 0, docDate = '', location = '';

  for (const sh of book.sheets || []) {
    if (sh.hidden) { skipped.push({ name: sh.name, why: 'ชีตซ่อน' }); continue; }
    const aoa = sh.aoa || [];

    // หาแถวหัวตารางเอง ห้ามล็อกตำแหน่งไว้ตายตัว
    // (บทเรียนจากไฟล์ Rawmat ที่หัวตารางวางไม่เหมือนกัน 7 แบบ)
    let h = -1, col = null;
    for (let i = 0; i < Math.min(aoa.length, 40); i++) {
      const n = (aoa[i] || []).map(norm);
      const iPo = n.indexOf('PONO.'), iMat = n.indexOf('MATERIAL');
      if (iPo < 0 || iMat < 0) continue;
      h = i;
      col = { item: n.indexOf('ITEM'), po: iPo, group: iPo + 1, pn: n.indexOf('MODEL'),
              order: n.findIndex(x => x.startsWith('ORDERQ')), code: iMat,
              desc: n.indexOf('DESCRIPTION'),
              req: n.findIndex(x => x.startsWith('REQQTY')),
              s41: n.findIndex(x => x.startsWith('541QTY')),
              // หัวคอลัมน์เขียนว่า Material Document No. แต่ของจริงใส่คำว่า Return มา
              // = รอบนี้ Delta ไม่ได้ส่งของ ตัดจากยอด over ที่ค้างอยู่ที่เราแทน
              doc: n.findIndex(x => x.startsWith('MATERIALDOCUMENT')),
              rem: n.indexOf('REMARK') };
      break;
    }
    if (h < 0) { skipped.push({ name: sh.name, why: 'ไม่พบหัวตาราง — ไม่ใช่ชีต Kit List' }); continue; }

    // ต้นฉบับสะกด "Documet Issue Date" ตกตัว n จึงจับแค่ ISSUEDATE
    let sheetDate = '';
    for (let i = 0; i < h && !sheetDate; i++) {
      const row = aoa[i] || [];
      for (let c = 0; c < row.length && !sheetDate; c++) {
        if (typeof row[c] !== 'string' || !/ISSUEDATE/.test(norm(row[c]))) continue;
        for (let k = c + 1; k < row.length; k++) {
          const v = row[k];
          const d = excelDate(v);
          if (d) { sheetDate = d; break; }
          if (v instanceof Date) {
            sheetDate = v.getFullYear() + '-' + pad(v.getMonth() + 1) + '-' + pad(v.getDate());
            break;
          }
          if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v.trim())) {
            sheetDate = v.trim().slice(0, 10); break;
          }
        }
      }
    }
    if (sheetDate && !docDate) docDate = sheetDate;

    // "Location  : 0014" — รหัสที่เก็บฝั่ง Delta (location sub) ไม่ใช่เลขที่เอกสาร
    // เจ้าของยืนยัน 22 ก.ย. 2026 ว่าทุกไฟล์เป็นเลขเดียวกันหมด ห้ามเอาไปเติมเป็นเลขที่เอกสาร
    // ของจริงอยู่ในเซลล์เดียวกับคำว่า Location แต่ไล่เซลล์ถัดไปให้ด้วย
    // เพราะหัวเอกสารเป็นช่อง merge ที่ขยับได้ แบบเดียวกับตัวอ่านวันที่ข้างบน (ผู้ตรวจ #97)
    for (let i = 0; i < h && !location; i++) {
      const row = aoa[i] || [];
      for (let c = 0; c < row.length && !location; c++) {
        if (typeof row[c] !== 'string' || !/LOCATION/.test(norm(row[c]))) continue;
        const same = (row[c].split(':')[1] || '').trim();
        if (same) { location = same; break; }
        for (let k = c + 1; k < row.length; k++) {
          const t = String(row[k] == null ? '' : row[k]).replace(/^[\s:]+/, '').trim();
          if (t) { location = t; break; }
        }
      }
    }

    let blk = null, nSheet = 0, prevItem = null, blockStart = false;
    const closeBlock = docTotal => {
      if (!blk || !blk.n) { blk = null; return; }
      blocks.push({ sheet: sh.name, code: blk.code, lines: blk.n, calc: r6(blk.sum),
        docTotal: docTotal === null ? null : r6(docTotal),
        // กี่บรรทัดในบล็อกนี้เป็นแถวที่ตัดจากยอด over — ปลายทางต้องรู้ว่ายอดรวมนี้ปนมาไหม
        overLines: blk.over,
        // ยอมให้ต่างได้ไม่เกินครึ่งของหลักทศนิยมสุดท้ายที่เอกสารใช้ (3 ตำแหน่ง)
        match: docTotal === null ? null : Math.abs(docTotal - blk.sum) < 5e-4 });
      blk = null;
    };

    for (let r = h + 1; r < aoa.length; r++) {
      const row = aoa[r] || [];
      const po = String(row[col.po] == null ? '' : row[col.po]).trim();
      const code = codeOf(row[col.code]);
      if (!po || !code) {
        const t = numOf(row[col.s41]);
        if (t !== null) { closeBlock(t); blockStart = true; }   // แถวรวมยอดปิดบล็อก
        continue;
      }
      rawLines++; nSheet++;
      const over = col.doc >= 0 && /RETURN/i.test(String(row[col.doc] == null ? '' : row[col.doc]));
      const day = sheetDate || docDate || fallbackDate;
      if (!blk) blk = { code, n: 0, sum: 0, over: 0 };
      if (over) blk.over++;

      // เลข Item ต้องเดินทีละ 1 ถ้ากระโดดแปลว่าบรรทัดหายตอน export
      // ⚠️ สองชีตในไฟล์เดียวกันนับคนละแบบ — ชีต H รีเซ็ตเป็น 1 เมื่อขึ้นรหัสใหม่
      // แต่ชีต U นับต่อเนื่องข้ามรหัส จึงต้องรองรับทั้งสองแบบ
      const it = numOf(row[col.item]);
      if (it !== null) {
        const restart = blockStart && it === 1;
        if (!restart && prevItem !== null && it > prevItem + 1) {
          const miss = [];
          for (let v = prevItem + 1; v < it; v++) miss.push(v);
          gaps.push({ sheet: sh.name, code, after: prevItem, missing: miss });
        }
        prevItem = it;
      }
      blockStart = false;

      const req = numOf(row[col.req]), s41 = col.s41 >= 0 ? numOf(row[col.s41]) : null;
      blk.n++; blk.sum += s41 || 0;
      if (blk.code !== code) blk.code = '(ปนกัน)';

      // ⚠️ PO เดียวกัน + รหัสเดียวกัน โผล่ได้หลายบรรทัด ต้องรวมยอดก่อนเทียบ BOM
      // ของจริงเจอ 3 คู่ เช่น TM5267H332 0.539 + 0.231 = 0.770
      const key = po + '|' + code + (over ? '|R' : ''), hit = agg.get(key);
      if (hit) {
        hit.req   = (req === null && hit.req   === null) ? null : r6((hit.req   || 0) + (req || 0));
        hit.issue = (s41 === null && hit.issue === null) ? null : r6((hit.issue || 0) + (s41 || 0));
        hit.n++;
      } else agg.set(key, {
        id: 'C' + day + '-' + po + '-' + code + (over ? '-R' : ''),
        src: over ? 'chemover' : 'chem', date: day, fromOver: over,
        group: String(row[col.group] == null ? '' : row[col.group]).trim().toUpperCase(),
        po, code, pn: codeOf(row[col.pn]), orderQty: numOf(row[col.order]),
        desc: String(row[col.desc] == null ? '' : row[col.desc]).trim(), unit: '',
        req, issue: s41,
        // ไฟล์ Packing ไม่มีคอลัมน์ 541 (ยอดที่ Delta จ่าย) มีแต่ Req Qty — ปลายทางต้องรู้ (chemPlan)
        // ⚠️ ตัดสินจากแบบของไฟล์ทั้งไฟล์ (คนเรียกผ่าน kitFileCheck มาแล้ว) ไม่ใช่จาก "ชีตนี้ไม่มี 541"
        //    ไฟล์ Chem ที่ชีตไหนหลุดคอลัมน์ 541 มา ต้องบันทึกไม่ได้และขึ้นเตือนเหมือนเดิม
        //    ไม่ใช่ได้ยอด Req ไปเงียบ ๆ (ผู้ตรวจ #109 ข้อ ก)
        packing: !!packing,
        remark: col.rem >= 0 ? String(row[col.rem] == null ? '' : row[col.rem]).trim() : '',
        n: 1
      });
    }
    closeBlock(null);
    sheets.push({ name: sh.name, rows: nSheet, date: sheetDate, hasDocCol: col.doc >= 0, packing: !!packing });
  }

  const rows = [...agg.values()];
  // ชีตที่ไม่มีคอลัมน์ Material Document No. = แยกแถวที่ตัดจากยอด over ไม่ได้เลย
  // ปล่อยเงียบแล้วทุกแถวจะกลายเป็นของที่มาจริง ซึ่งเป็นโหมดพังที่อันตรายที่สุดของไฟล์นี้ (ผู้ตรวจ #97)
  // ⚠️ ชีต Packing ไม่นับ — ไฟล์แบบนั้นไม่มีคอลัมน์นี้ทุกไฟล์ เตือนทุกครั้งจะกลายเป็นป้ายที่คนกดผ่านโดยไม่อ่าน
  const noDocCol = sheets.filter(x => !x.hasDocCol && !x.packing).map(x => x.name);
  return { rows, docDate, location, sheets, skipped, gaps, blocks, rawLines, noDocCol,
           packing: sheets.filter(x => x.packing).map(x => x.name),
           merged: rows.filter(r => r.n > 1),
           codes: [...new Set(rows.map(r => r.code))],
           pos: [...new Set(rows.map(r => r.po))] };
}

/**
 * รายการที่ Delta จ่ายมาของ PO นี้
 *
 * ⚠️ ไม่รวมกลุ่มจ่ายรวมรายสัปดาห์ (src='chem') โดยตั้งใจ
 * เพราะของกลุ่มนั้นไม่ได้มาพร้อม PO ถ้ารวมเข้ามา หน้าคีย์รับเข้าปกติ
 * จะกางเคมีขึ้นมาให้คีย์ทั้งที่ของยังไม่มา แล้วพนักงานจะคีย์ยอดที่ยังไม่ได้รับจริง
 * — กฎนี้ยกมาจาก v1 ทั้งดุ้น ห้ามแก้โดยไม่คุยกับหน้างานก่อน
 */
export const kitsOfPo = (kits, po) =>
  kits.filter(k => k.po === String(po || '').trim() && !isChemKit(k));

/**
 * Kit List ของ PO นี้ รวมรหัสเดียวกันจากหลายไฟล์เป็นบรรทัดเดียว — ยอด Delta บวกกัน
 * ⚠️ ของทยอยมาหลายรอบ = หลายไฟล์ต่อ PO (ข้อมูลจริง ต.ค.–พ.ย. 2026: 135 จาก 487 PO)
 * ไม่รวม = รหัสเดียวกันขึ้นซ้ำหลายบรรทัดทั้งหน้ารับเข้าและหน้าจ่ายออก
 */
export function kitLinesOfPo(kits, po) {
  const by = new Map();
  for (const k of kitsOfPo(kits, po)) {
    const hit = by.get(String(k.code));
    if (!hit) by.set(String(k.code), { ...k });
    else if (k.issue != null) hit.issue = r6((hit.issue || 0) + k.issue);
  }
  return [...by.values()];
}

/**
 * ยอดที่ตั้งให้ในช่องรับจริงตอนกาง Kit List ที่เก็บไว้ — รหัสที่เคยรับกับ PO นี้แล้วปล่อยว่าง (เจ้าของสั่ง 22 พ.ย. 2026)
 * ตั้งแต่เก็บ Kit List ทุกไฟล์ที่รับเข้า เปิด PO เดิมมาคีย์ของรอบใหม่ ถ้าตั้งยอดเต็มใบให้ทุกบรรทัด กดบันทึกโดยไม่ดู = รับซ้ำ
 * `recv` = Map จาก receivedOfDoc (คีย์คือรหัส)
 */
export const kitPrefill = (k, recv) => (recv && recv.has(String(k.code))) ? null : k.issue;

/**
 * บรรทัด Kit List ของไฟล์ที่ต้องเก็บลงเครื่องหลังกดบันทึกรับเข้า (เจ้าของสั่ง 22 พ.ย. 2026)
 * เฉพาะ PO ที่บันทึกในรอบนี้ · id ซ้ำ (วันที่เอกสาร + PO + รหัส) ไม่เก็บซ้ำ — เปิดไฟล์เดิมกี่รอบก็ได้ชุดเดียว
 */
export function kitsToKeep(fileRows = [], existing = [], savedPos = []) {
  const have = new Set(existing.map(k => String(k.id)));
  const pos = new Set(savedPos.map(p => String(p || '').trim()));
  return fileRows.filter(r => pos.has(String(r.po || '').trim()) && !have.has(String(r.id)));
}

/**
 * ยอดที่ Delta ส่งมาของ PO นี้ รายรหัส — คอลัมน์ "Delta ส่งมา" หน้าจ่ายออก (เจ้าของสั่ง 22 พ.ย. 2026)
 * 1. Kit List ที่เก็บไว้ (รวมทุกไฟล์ · id ซ้ำไม่ถูกเก็บซ้ำ) — ยอดตามเอกสาร Delta ถูกเสมอแม้คีย์รับหลายรอบ
 * 2. รหัสที่ไม่มีแถว Kit List เลย ใช้ issued_qty ของรายการรับเข้าบวกทุกรอบ
 *    = PO ที่รับด้วยไฟล์ก่อนเริ่มเก็บ Kit List (ต.ค.–พ.ย. 2026) · ทุกรอบจดยอดเต็มใบซ้ำ ถ้ารับหลายรอบเลขจะเบิ้ล (แยกไม่ได้)
 * ห้ามเอา issued_qty มาก่อน Kit List — ผู้ตรวจ #181: คีย์รับสองรอบ (7 แล้ว 3) จด 10 ทั้งสองรอบ → ขึ้น 20
 * ไม่บวกสองทางเข้าด้วยกัน
 */
export function deltaSentOfPo({ kits = [], entries = [], entity = '', po = '' } = {}) {
  if (!entity) throw new Error('deltaSentOfPo: ต้องระบุนิติบุคคล (A3)');
  const P = String(po || '').trim();
  const key = c => String(c == null ? '' : c).trim().toUpperCase();
  const out = new Map();
  if (!P) return out;
  const kitLines = kitLinesOfPo(kits, P);
  const inKit = new Set(kitLines.map(k => key(k.code)));
  for (const k of kitLines) if (k.issue != null) out.set(key(k.code), k.issue);
  for (const e of entries) {
    if (e.kind !== 'receive' || e.voided || e.entity !== entity || String(e.doc_ref || '').trim() !== P) continue;
    if (e.issued_qty == null || e.issued_qty === '' || !Number.isFinite(Number(e.issued_qty))) continue;
    if (inKit.has(key(e.material_code))) continue;
    out.set(key(e.material_code), r6((out.get(key(e.material_code)) || 0) + Number(e.issued_qty)));
  }
  return out;
}

/**
 * บรรทัดรับเข้าจากไฟล์ Kit List (22-H) ทั้งใบ — หลาย PO ในตารางเดียว
 *
 * ⚠️ Delta เข้าตรวจแล้วสั่งให้เลิกคีย์มือ เปลี่ยนเป็นดึงจากไฟล์ (เจ้าของแจ้ง 23 ก.ย. 2026)
 * ทางคีย์เองยังอยู่ แต่ต้องกดเปิดก่อน — ไฟล์ยังมาไม่ถึงแต่ของมาแล้วต้องลงสมุดได้
 * ไม่งั้นพนักงานจะไปจดใส่กระดาษ ซึ่งแย่กว่ายอดที่ต้องมาตามแก้
 *
 * ยอด "รับจริง" ตั้งไว้ให้เท่ากับที่ Delta จ่ายมา **แก้ทับได้ถ้านับไม่ตรง** (เจ้าของเคาะ 23 ก.ย. 2026)
 * ส่วนต่างระหว่างที่นับกับที่ Delta แจ้ง คือของที่ระบบของขาด/ของเกินทั้งหมดยืนอยู่บนนั้น
 * ถ้าวันไหนเปลี่ยนเป็นใช้เลขในไฟล์ห้ามแก้ ระบบนั้นจะจับอะไรไม่ได้อีกเลย
 *
 * ⚠️ ไม่เดาว่าของมาถึงหรือยัง — เจ้าของบอกว่า "แล้วแต่รอบ ไม่แน่นอน" บางรอบมาพร้อมกันทั้งใบ
 * บางรอบทยอยมาทีละ PO · ที่นี่กางให้ครบทั้งไฟล์ แล้วให้หน้าจอกับคนตัดสินว่าบรรทัดไหนรับจริง
 *
 * ⚠️ lines เรียงตามลำดับในไฟล์ (Delta เรียงตามรหัสวัตถุดิบ) ห้ามจัดกลุ่มตาม PO
 * พนักงานตรวจโดยวางไฟล์กระดาษไว้ข้างจอแล้วไล่ทีละบรรทัด — เดิมจัดกลุ่มตาม PO ทำให้ไล่เทียบไม่ได้
 * (พนักงานแจ้ง 25 ก.ย. 2026) · groups ยังจัดตาม PO ไว้ให้ชิปรายใบกับยอด "รับแล้ว" รายใบ
 */
// ปัดเศษทศนิยมลอยของเลขจากไฟล์ แต่ค่าว่างต้องยังว่าง ไม่ใช่กลายเป็นศูนย์
// (ผู้ตรวจ #104 — 0.1+0.2 เคยขึ้นในช่องรับจริงเป็น 0.30000000000000004 · ยอดที่เก็บไม่เพี้ยน
//  เพราะ makeEntry ปัดอีกชั้น แต่คนที่เห็นเลขแบบนั้นบนจอจะไม่เชื่อตัวเลขทั้งตาราง)
const n6 = v => { const n = numOf(v); return n === null ? null : r6(n); };

export function kitReceivePlan(rows = [], { poList = [] } = {}) {
  const have = new Set((poList || []).map(p => String(p.po || '').trim()));
  const byPo = new Map(), lines = [];
  for (const r of rows || []) {
    if (!r || !r.po || !r.code) continue;
    const po = String(r.po).trim();
    const g = byPo.get(po) || { po, pn: '', lines: [], inList: have.has(po) };
    if (!g.pn && r.pn) g.pn = String(r.pn);
    const line = {
      po, pn: r.pn ? String(r.pn) : '', code: codeOf(r.code),
      desc: String(r.desc == null ? '' : r.desc).trim(),
      unit: String(r.unit == null ? '' : r.unit).trim(),
      issued: n6(r.issue),
      qty: n6(r.issue),              // ตั้งไว้ให้ก่อน แก้ทับเป็นยอดนับจริงได้
      // ยอดไฟล์ดิบ ไม่ผ่าน n6 — เพดานต้องปัดห้าตำแหน่งครั้งเดียวจากตัวนี้ (kitApplyDoc · cap5)
      // ปัดสองชั้น 0.0000049 → 0.000005 → 0.00001 = ได้ยอดทั้งที่ไฟล์บอกศูนย์ (codex ใบ 2 รอบ 3 ข้อ 1)
      fileQty: numOf(r.issue)
    };
    g.lines.push(line);
    lines.push(line);                // ลำดับตามไฟล์ — ตัวเดียวกับใน g.lines ไม่ใช่สำเนา
    byPo.set(po, g);
  }
  const groups = [...byPo.values()];
  return {
    groups, lines,
    pos: groups.map(g => g.po),
    // PO ที่ไม่มีในรายการ PO ที่นำเข้าไว้ — บอกไว้ ไม่ใช่ห้ามรับเข้า (A4)
    noPo: groups.filter(g => !g.inList).map(g => g.po),
    date: (rows || []).map(r => r && r.date).find(Boolean) || ''
  };
}

/**
 * แต่ละ PO ในไฟล์เป็นของนิติบุคคลไหน และเคยคีย์รับไปแล้วเท่าไหร่ — Map<po, { entity, from, recv }>
 *
 * ⚠️ **ต้องรู้นิติบุคคลของ PO ก่อน แล้วค่อยถามสมุดด้วยตัวนั้น** (INVARIANTS A3)
 * `receivedOfDoc()` กรองสมุดด้วยนิติบุคคลที่ส่งเข้าไป ถ้าถามด้วยตัวที่เลือกอยู่บนหัวจอตัวเดียว
 * ทั้งไฟล์ PO ของอีกโรงงานจะไปถามสมุดผิดเล่ม → คอลัมน์ "รับแล้ว" ขึ้น 0 ทั้งที่เคยคีย์ไปแล้ว
 * แล้วพนักงานคีย์ซ้ำ **ยอดคงคลังบานขึ้นเงียบ ๆ** โดยไม่มีอะไรบนจอเตือน (ผู้ตรวจรอบ 1 ของใบ 8)
 * ในทางกลับกันยอดของโรงงานที่เลือกอยู่ก็จะไปโผล่บนบรรทัดที่ป้ายเขียนว่าอีกโรงงาน
 *
 * นิติบุคคลที่ตัดสินไม่ได้ (ไม่มีทั้งเลข PO ที่อ่านออกและตัวที่เลือกบนจอ) คืน recv ว่าง
 * ไม่ใช่เดาเอาจากใครสักคน — เดาผิดคือเลขผิดโรงงานบนจอ
 */
export function kitReceiveByPo(groups = [], entries = [], { current = '', known = null } = {}) {
  const out = new Map();
  for (const g of groups || []) {
    const r = resolveEntity(g.po, { current, known });
    out.set(g.po, { entity: r.code, from: r.from,
      recv: r.code ? receivedOfDoc(entries, r.code, g.po) : new Map() });
  }
  return out;
}

/**
 * สถานะรายใบของบรรทัดที่กางจากไฟล์ — ใบไหนมาแล้ว (มียอดครบ) ใบไหนยังไม่มา (ว่างทั้งใบ)
 *
 * ⚠️ มีเพราะเจ้าของบอกว่าของ "แล้วแต่รอบ ไม่แน่นอน" (23 ก.ย. 2026)
 * ไฟล์จริงใบหนึ่ง 238 บรรทัด 33 PO ถ้ารอบนั้นมาแค่สิบใบ พนักงานต้องไล่ล้างยอด
 * ร้อยกว่าบรรทัดทีละช่อง ซึ่งคือการคีย์มือที่ Delta สั่งให้เลิก ในอีกรูปหนึ่ง
 *
 * เรียงตามเลข PO — ตารางเรียงตามรหัสตามไฟล์ของ Delta แล้ว (25 ก.ย. 2026) ชิปที่เรียงตามลำดับที่เจอก่อน
 * จะกระจัดกระจาย หาใบที่ต้องการยาก · headerPo = เลข PO บนหัวจอ (ทางคีย์เอง)
 *
 * ⚠️ นับและสลับเฉพาะบรรทัดที่ไฟล์บอกยอดมามากกว่าศูนย์ (fromFile) — รีวิว #105
 * บรรทัดที่ไม่มียอดจากไฟล์ (ซื้อทดแทนจากปุ่ม "ไปรับของ" · ช่อง issue ว่าง · Delta จ่ายศูนย์)
 * ถ้านับด้วย ชิปจะขึ้น "บางส่วน" ตั้งแต่ยังไม่มีใครแตะ และปุ่ม "ยังไม่มา" จะล้างยอด
 * ที่พนักงานคีย์เองทิ้ง โดยกดชิปเอากลับไม่ได้ เพราะไฟล์ไม่มีเลขให้เติมคืน
 */
// ยอดที่ปุ่มเติมให้ — บรรทัดที่ผ่าน kitApplyDoc แล้วใช้ "ที่เหลือรับได้จากเอกสารนี้" (docLeft) ไม่ใช่ยอดเต็มไฟล์
// บรรทัดที่ล็อก (รับจากเอกสารนี้ครบแล้ว) ไม่นับ ไม่สลับ ไม่เติม (เจ้าของสั่ง 8 ธ.ค. 2026)
const fillOf = l => (l.docLeft !== undefined && l.docLeft !== null) ? l.docLeft : l.issued;
// ปุ่มรายบรรทัดกดได้ไหม — บรรทัด legacy (เคยรับก่อนมีป้าย) กดได้ทีละบรรทัดเท่านั้น
const canFill = l => !!l && !l.locked && Number(fillOf(l)) > 0;
// ชิป PO · "มาครบทุก PO" — ข้ามบรรทัด legacy ด้วย กดครั้งเดียวต้องไม่รับซ้ำทั้งชุด (เจ้าของสั่ง 9 ธ.ค. 2026)
const fromFile = l => canFill(l) && !l.legacy;
// บรรทัด legacy ที่พนักงานกดรับทีละบรรทัดไว้แล้ว — ชิปต้องนับ และ "ยังไม่มา" ต้องล้างด้วย
// ไม่งั้นชิปขึ้น 0 ทั้งที่ยังมีบรรทัดติดยอด และล้างทั้งใบแล้วยอดนั้นค้างอยู่ (ผู้ตรวจ #247 ข้อ 1 · เจ้าของสั่งแก้ 12 ธ.ค. 2026)
// ล้างอยู่ฝั่งปลอดภัย (ยอดลด) · ฝั่งเติมยังข้าม legacy เหมือนเดิม
const legacyFilled = l => canFill(l) && !!l.legacy && Number(l.qty) > 0;

export function kitPoSummary(lines = [], { headerPo = '' } = {}) {
  const byPo = new Map();
  for (const l of lines || []) {
    if (!fromFile(l) && !legacyFilled(l)) continue;
    const po = String(l.po || headerPo || '').trim();
    if (!po) continue;
    const g = byPo.get(po) || { po, lines: 0, filled: 0, fileLines: 0, fileFilled: 0 };
    g.lines++;
    if (Number(l.qty) > 0) g.filled++;
    if (fromFile(l)) { g.fileLines++; if (Number(l.qty) > 0) g.fileFilled++; }
    byPo.set(po, g);
  }
  // state = สีบนชิป นับรวม legacy ที่กดไว้ · fill = กดชิปแล้วจะเติมไหม ตัดสินจากบรรทัดที่มาจากไฟล์อย่างเดียว
  // ไม่งั้น legacy ที่กดไว้บรรทัดเดียวทำให้ชิปกลับทิศ กดเพื่อเติมกลายเป็นล้างทิ้ง (ผู้ตรวจ #247 รอบ 3 ข้อ 1 · เจ้าของสั่งแก้ 12 ธ.ค. 2026)
  return [...byPo.values()].sort((a, b) => a.po.localeCompare(b.po)).map(({ fileLines, fileFilled, ...g }) => ({
    ...g, state: g.filled === 0 ? 'none' : g.filled === g.lines ? 'all' : 'some',
    fill: fileLines > 0 && fileFilled === 0
  }));
}

/**
 * สลับทั้งใบ — มาแล้ว = เติมยอดรับจริงตามที่ไฟล์บอก · ยังไม่มา = ล้างยอดทิ้ง (ไม่ถูกบันทึก)
 * คืนจำนวนบรรทัดที่เปลี่ยน · แก้บรรทัดเดิมในที่ เพราะหน้าจอผูกกับอ็อบเจกต์ตัวนั้นอยู่
 *
 * ⚠️ ล้าง = ค่าว่าง ไม่ใช่ศูนย์ — บรรทัดที่ว่างไม่ถูกบันทึก แต่บรรทัดที่เป็นศูนย์
 *    จะถูกอ่านว่า "มาแล้วแต่ได้ศูนย์" ซึ่งเป็นคนละเรื่องกันเลย
 * ⚠️ เติมทับยอดที่พนักงานแก้ไว้ในใบนั้น — สลับทั้งใบคือ "กลับไปตามไฟล์" โดยตั้งใจ
 *    หน้าจอต้องบอกไว้ให้เห็นก่อนกด
 */
export function setPoArrived(lines = [], po, arrived, { headerPo = '' } = {}) {
  const want = String(po || '').trim();
  let n = 0;
  for (const l of lines || []) {
    // เช็คว่าเติม/ล้างได้ก่อนแตะ l.po — ช่องว่าง (null) ในรายการต้องข้ามได้เหมือนเดิม (codex ตรวจการแก้ #247)
    if (!(fromFile(l) || (!arrived && legacyFilled(l)))) continue;
    if (String(l.po || headerPo || '').trim() !== want) continue;
    const next = arrived ? fillOf(l) : null;
    if (l.qty !== next) { l.qty = next; n++; }
  }
  return n;
}

/**
 * กดชิปของใบนี้แล้วจะเป็น "มาแล้ว" ไหม — บรรทัดจากไฟล์ว่างทั้งใบ → เติม · มียอดอยู่ (ครบหรือบางส่วน) → ล้าง
 * บางส่วนเลือกล้าง เพราะพลาดแล้วไม่มีอะไรถูกบันทึกเกิน แค่ต้องกดเติมกลับ
 * บรรทัด legacy ที่กดไว้ไม่มีผลกับทิศ (ดู fill ใน kitPoSummary) · g ที่ไม่มี fill ใช้ state แทน
 */
export const nextArrived = g => !!g && (g.fill !== undefined ? !!g.fill : g.state === 'none');

/**
 * สลับรายบรรทัด — มาแล้ว = ยอดตามไฟล์ · ยังไม่มา = ว่าง (ไม่ถูกบันทึก · คาไว้ให้กดรับทีหลัง)
 * เจ้าของสั่ง 7 ธ.ค. 2026: เลิกให้คีย์ยอดรับเข้าเอง ช่องรับจริงจึงเป็นปุ่มสลับแทนช่องพิมพ์
 * บรรทัดที่ไฟล์ไม่บอกยอด สลับไม่ได้ (คืน false) — ไม่มีเลขให้เติม
 */
export function toggleLineArrived(l) {
  if (!canFill(l)) return false;
  l.qty = Number(l.qty) > 0 ? null : fillOf(l);
  return true;
}

/*
 * ── ป้ายเอกสาร: กันนำไฟล์ Kit List เดิมเข้าซ้ำ (เจ้าของสั่ง 8 ธ.ค. 2026 "รับเข้าทุกอย่างต้องเป็นไปตามไฟล์") ──
 *
 * ใบรับเข้าจากไฟล์ทุกใบพกป้ายในช่อง note เดิม: `ไฟล์ <ชื่อไฟล์> · เอกสาร <Mat|Chem|Packing> <วันที่เอกสาร>`
 * ไม่เพิ่มคอลัมน์ (ไม่แตะโครงสร้างข้อมูล · ไม่ต้อง redeploy Apps Script) · ชื่อไฟล์ขึ้นในช่อง Remark ของ Bin Card ให้ตามรอยได้
 *
 * "บรรทัดเดียวกันของเอกสารเดียวกัน" = นิติบุคคล + PO + รหัส + **ท่อนป้ายตรงทุกตัวอักษร**
 *   - วันที่ในป้าย = วันที่ในตัวเอกสาร ถ้าไม่มี = วันที่จากชื่อไฟล์ — ⚠️ ห้ามใช้วันที่บนหัวจอ
 *     คนเปลี่ยนได้ แล้วนำไฟล์เดิมเข้าซ้ำโดยเปลี่ยนวันที่ก็หลบด่านได้
 *   - นิยามเดียวกับ id ของตาราง kits (K<วันที่เอกสาร>-<PO>-<รหัส>) — "เอกสารเดียวกัน" มีความหมายเดียวทั้งโปรแกรม
 *   - ไม่ใช้ชื่อไฟล์เป็นตัวตน: ดาวน์โหลดซ้ำได้ "(1)" ต่อท้าย · เปลี่ยนชื่อได้
 *   - เทียบเป็นท่อน (แยกด้วย ' · ') ไม่ใช่หาคำในข้อความ — setExpiry ต่อท้ายหมายเหตุด้วย ' · ' ได้โดยไม่ทำให้หาไม่เจอ
 *     และวันที่ที่ยาวกว่า / ฉบับอื่น ไม่ถูกนับเป็นเอกสารเดียวกัน
 * Delta ไม่เคยส่งไฟล์ Mat สองใบวันเดียวกันของนิติบุคคลเดียวกัน (เจ้าของยืนยัน 9 ธ.ค. 2026) —
 *    ถ้าวันหนึ่งต้องแยก ให้ส่ง seq มาที่ kitDocTag ตัวเดียว (ป้ายได้ " ฉบับ N" ต่อท้าย · TAG_RX รู้จักอยู่แล้ว)
 *    ห้ามสร้างป้ายเองที่อื่น
 */
const TAG_KIND = { mat: 'Mat', chem: 'Chem', packing: 'Packing' };
const NOTE_SEP = ' · ';
const TAG_RX = /^เอกสาร (Mat|Chem|Packing) \d{4}-\d{2}-\d{2}( ฉบับ \d+)?$/;
const segsOf = note => String(note == null ? '' : note).split(NOTE_SEP).map(s => s.trim());
const keyOf = v => String(v == null ? '' : v).trim().toUpperCase();

/** ป้ายเอกสาร — kind = mat | chem | packing · day = YYYY-MM-DD จากเอกสาร/ชื่อไฟล์ (ห้ามวันที่บนหัวจอ) */
export function kitDocTag(kind, day, { seq = 0 } = {}) {
  const k = TAG_KIND[String(kind || '').toLowerCase()];
  if (!k) throw new Error('ไม่รู้จักแบบไฟล์ "' + kind + '" — ป้ายเอกสารมีแค่ Mat · Chem · Packing');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) throw new Error('ป้ายเอกสารต้องมีวันที่ของเอกสาร (YYYY-MM-DD)');
  return 'เอกสาร ' + k + ' ' + day + (Number(seq) > 1 ? ' ฉบับ ' + Number(seq) : '');
}

/** หมายเหตุของใบรับเข้าจากไฟล์ = ชื่อไฟล์เต็ม + ป้าย · ตัด ' · ' ในชื่อไฟล์ ไม่ให้ไปเป็นท่อนปลอม */
export function fileNote(fileName, tag) {
  if (!TAG_RX.test(String(tag || ''))) throw new Error('หมายเหตุรับเข้าจากไฟล์ต้องมีป้ายเอกสาร (kitDocTag)');
  const name = String(fileName == null ? '' : fileName).replace(/\s*·\s*/g, ' - ').trim();
  return (name ? 'ไฟล์ ' + name + NOTE_SEP : '') + tag;
}

/** note นี้มีท่อนป้าย tag ตรงทุกตัวอักษรไหม */
export const hasDocTag = (note, tag) => !!tag && segsOf(note).includes(String(tag));
/** note นี้มีป้ายเอกสารแบบไหนก็ได้ไหม — ไม่มี = ใบที่รับก่อนมีป้าย / จาก "มาแล้ว" / คู่ทดแทน */
export const isDocTagged = note => segsOf(note).some(s => TAG_RX.test(s));

/**
 * หมายเหตุแบบย่อสำหรับช่อง Remark ของ Bin Card — ตัดท่อนป้ายเอกสาร คำว่า "ไฟล์" และนามสกุลไฟล์ออก (เหลือ "<ชื่อ>")
 * ช่อง Remark กว้างได้ไม่เกิน FIT_MAX และไม่ตัดบรรทัด ข้อความเต็มล้นช่อง (ผู้ตรวจ codex ใบ 2 ข้อ 8 · รอบ 2 ข้อ 3)
 * ชื่อยาวกว่าที่เหลือในช่อง bincard.js ตัดท้ายต่อ "…" ให้อีกชั้น
 * ⚠️ ย่อเฉพาะตอนแสดงบนการ์ด — ช่อง note ในสมุดต้องเก็บป้ายครบ ไม่งั้นกันรับซ้ำไม่ได้
 * หมายเหตุที่ไม่มีป้าย คืนตัวเดิมทุกตัวอักษร
 */
export function cardNote(note) {
  if (!isDocTagged(note)) return note == null ? '' : String(note);
  return segsOf(note).filter(s => s && !TAG_RX.test(s))
    .map(s => s.replace(/^ไฟล์ (.+?)(\.(xlsx|xlsm|xls|csv))?$/i, '$1')).join(NOTE_SEP);
}

// ยอดไฟล์ที่ใช้เป็นเพดาน — ปัดห้าตำแหน่งแบบเดียวกับยอดที่ makeEntry เก็บ (A2) ก่อนหักยอดสะสม
// ไม่ปัด = ไฟล์ 0.000565 รับครั้งแรกได้ 0.00056 แล้วเหลือเศษ 0.00001 ให้รับเพิ่มได้อีก (ผู้ตรวจ codex ใบ 2 ข้อ 7)
const cap5 = v => round5(Number(v) || 0);

/*
 * เดินสมุดครั้งเดียว: ยอดที่รับจากเอกสารนี้แล้ว + มีใบรับเข้าที่ไม่มีป้ายเลยไหม
 * ⚠️ done นับ**ทุกนิติบุคคล** (เจ้าของสั่ง 9 ธ.ค. 2026) — PO ใบเดียวเป็นของนิติบุคคลเดียว (ดูจากเลข PO)
 *    เอกสารเดียวกันลงสองนิติบุคคลจึงเป็นการรับซ้ำเสมอ · ใช้กันรับซ้ำเท่านั้น
 *    ห้ามเอา done ไปคิดยอดคงคลังหรือยอด PO (A3 — ยอดของนิติบุคคลอื่นต้องไม่ปน)
 *    untagged (legacy) ยังดูเฉพาะนิติบุคคลของบรรทัด · where = นิติบุคคลที่รับจากเอกสารนี้ไปแล้ว ให้ข้อความบอก
 *    own = ยอดจากเอกสารนี้เฉพาะนิติบุคคลของบรรทัด — ตัดสิน legacy ด้วยตัวนี้ ไม่ใช่ done (codex ใบ 2 รอบ 2 ข้อ 2)
 */
function scanDocLine(entries, { entity, po, code, tag }) {
  if (!entity) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  if (!tag) throw new Error('ต้องระบุป้ายเอกสาร');
  const P = String(po == null ? '' : po).trim(), C = keyOf(code);
  let done = 0, own = 0, untagged = false;
  const where = new Set();
  for (const e of entries || []) {
    if (!e || e.kind !== 'receive' || !counts(e)) continue;
    if (String(e.doc_ref == null ? '' : e.doc_ref).trim() !== P || keyOf(e.material_code) !== C) continue;
    if (hasDocTag(e.note, tag)) {
      done = round5(done + (Number(e.qty) || 0)); where.add(String(e.entity || ''));
      if (e.entity === entity) own = round5(own + (Number(e.qty) || 0));
    }
    else if (e.entity === entity && !isDocTagged(e.note)) untagged = true;
  }
  return { done, own, untagged, where: [...where].filter(Boolean).sort() };
}

/** ยอดที่รับจากเอกสารนี้ไปแล้ว (PO + รหัส + ป้าย · ทุกนิติบุคคล) — ตัวกันรับซ้ำเท่านั้น · ใบที่ยกเลิกไม่นับ */
export const docLineReceived = (entries, q = {}) => scanDocLine(entries, q).done;

/**
 * สถานะบรรทัดของไฟล์เทียบกับสมุด — { done, left, legacy }
 *   left   = ยอดไฟล์ − ที่รับจากเอกสารนี้แล้ว (ไม่ติดลบ) · ≤ 0 = ล็อก
 *   legacy = ยังไม่เคยรับจากเอกสารนี้ แต่มีใบรับเข้า PO + รหัสนี้ที่ไม่มีป้ายเลย
 *            (รับก่อนมีป้าย · มาจาก "มาแล้ว" · คู่ทดแทน) — แยกไม่ได้ว่าใช่ของก้อนนี้ไหม
 * เคยรับจากเอกสาร**อื่น** ไม่ใช่ legacy — ของทยอยมาหลายไฟล์ต่อ PO เป็นเรื่องปกติ
 * ⚠️ legacy ดูยอดของนิติบุคคลตัวเองเท่านั้น — นิติบุคคลอื่นรับเอกสารนี้ไปแล้วไม่ได้แปลว่าใบไม่มีป้ายของเราเป็นของก้อนอื่น
 *    (เดิมใช้ done ข้ามนิติบุคคล แล้วบรรทัด legacy ถูกเติมยอดให้เลือกอัตโนมัติ · codex ใบ 2 รอบ 2 ข้อ 2)
 */
export function kitLineState(entries, { entity, po, code, tag, fileQty } = {}) {
  const { done, own, untagged, where } = scanDocLine(entries, { entity, po, code, tag });
  const left = round5(Math.max(0, cap5(fileQty) - done));
  // ล็อกชนะ legacy — รับครบแล้ว (แม้ในนิติบุคคลอื่น) ไม่มีอะไรให้กด ห้ามบอกให้กดทีละบรรทัด (codex ใบ 2 รอบ 3)
  return { done, left, legacy: left > 0 && own === 0 && untagged,
           others: where.filter(x => x !== entity) };
}

/**
 * ตั้งสถานะบรรทัดที่กางจากไฟล์ตามสมุด — แก้บรรทัดในที่ (หน้าจอผูกกับอ็อบเจกต์ตัวนั้นอยู่)
 *   tag        ป้ายของทั้งไฟล์ (Mat) · ไม่ส่ง = ใช้ l.tag ของแต่ละบรรทัด (Chem รายแถว)
 *   entity     ตัวสำรองเมื่อบรรทัดไม่มีนิติบุคคล (saveIn / saveWeekly ก็ตกมาที่ตัวนี้)
 * บรรทัด legacy ตั้งเป็น "ยังไม่มา" เสมอ ให้คนกดทีละบรรทัด (แบบอย่าง kitPrefill 22 พ.ย.) — ทั้งสองหน้า
 *   ชิป PO / "มาครบทุก PO" ไม่แตะบรรทัดพวกนี้ (fromFile) · เดิมหน้ารับเข้ารวมเติมไว้แล้วถามยืนยันทีเดียวทั้งชุด
 * ยอดไฟล์เก็บไว้ที่ l.fileQty ครั้งแรก (Mat = issued) — เรียกซ้ำได้ ไม่เพี้ยน
 * คืน { locked, partial, legacy, zero, others } = จำนวนบรรทัดแต่ละแบบ + นิติบุคคลอื่นที่รับเอกสารนี้ไปแล้ว ให้หน้าจอบอก
 *   zero = ไฟล์บอกยอดที่ปัดห้าตำแหน่งแล้วเป็นศูนย์ (l.zeroQty) — ไม่มีอะไรให้รับ ไม่ใช่ค้างรับ (kitLineOpen)
 */
/** บรรทัดนี้ยังมีของให้รับจากไฟล์ไหม — ล็อก (รับครบแล้ว) กับยอดไฟล์ปัดเป็นศูนย์ ไม่นับเป็นค้างรับ / ไฟล์บอกไม่ครบ */
export const kitLineOpen = l => !!l && !l.locked && !l.zeroQty;

export function kitApplyDoc(lines = [], entries = [], { tag = '', entity = '' } = {}) {
  const out = { locked: 0, partial: 0, legacy: 0, zero: 0, others: [] };
  const others = new Set();
  for (const l of lines || []) {
    if (!l) continue;
    if (tag) l.tag = tag;
    if (l.fileQty === undefined) l.fileQty = n6(l.issued);
    const ent = l.entity || entity, fq = cap5(l.fileQty);
    l.locked = false; l.legacy = false; l.zeroQty = false; l.docDone = 0; l.docLeft = null; l.docOthers = [];
    // ไฟล์บอกยอดที่ปัดห้าตำแหน่งแล้วเป็นศูนย์ (เช่น 0.000004) = ไม่มีอะไรให้รับ ล้างยอดที่กางมา
    // ไม่งั้นบรรทัดนี้นับเป็น "พร้อมบันทึก" แล้วด่านตอนบันทึกปฏิเสธทั้งชุด (codex ใบ 2 รอบ 2 ข้อ 1)
    // docLeft = 0 ด้วย ชิป PO / ปุ่มรายบรรทัดจะได้ไม่นับและไม่เติมเศษนั้นกลับ (fillOf)
    if (l.tag && !(fq > 0) && Number(l.fileQty) > 0) { l.qty = null; l.docLeft = 0; l.zeroQty = true; out.zero++; continue; }
    if (!l.tag || !(fq > 0)) continue;          // ไฟล์ไม่บอกยอด — ไม่มีอะไรให้เติม (fromFile ไม่นับอยู่แล้ว)
    l.docLeft = fq;
    if (!ent) continue;                          // ยังไม่รู้นิติบุคคล — ด่านจริงอยู่ที่ kitSaveCheck ตอนกดบันทึก
    const st = kitLineState(entries, { entity: ent, po: l.po, code: l.code, tag: l.tag, fileQty: fq });
    l.docDone = st.done; l.docLeft = st.left; l.docOthers = st.others;
    l.locked = st.left <= 0; l.legacy = st.legacy;
    l.qty = l.locked || st.legacy ? null : st.left;
    if (l.locked) out.locked++;
    else if (st.done > 0) out.partial++;
    if (st.legacy) out.legacy++;
    for (const x of st.others) others.add(x);
  }
  out.others = [...others].sort();
  return out;
}

/**
 * ด่านตอนกดบันทึกรับเข้าจากไฟล์ — คิดใหม่จากสมุดล่าสุด (อีกเครื่องอาจบันทึกไฟล์เดียวกันแล้วเพิ่งซิงค์มา)
 *   - บรรทัดที่ไม่มีป้ายเอกสาร หรือไม่มียอดจากไฟล์ = ไม่ผ่าน (ปิดทางคีย์เองที่ซ่อนอยู่ ในชั้นนี้)
 *   - ยอดรวมของ PO + รหัส + ป้าย เกินที่เอกสารนี้ยังเหลือให้รับ = ไม่ผ่าน — นับที่รับไปแล้ว**ทุกนิติบุคคล**
 *     (เปลี่ยนนิติบุคคลของบรรทัดแล้วต้องไม่ได้ยอดกลับมา · เจ้าของสั่ง 9 ธ.ค. 2026)
 *   - ยอดในไฟล์และยอดแต่ละบรรทัดปัดห้าตำแหน่งก่อนเทียบ แบบเดียวกับที่ makeEntry เก็บ (A2)
 *     บรรทัดที่ยอดปัดแล้วเป็นศูนย์ = ไม่มีอะไรจะบันทึก ข้ามไป ไม่ทำให้ทั้งชุดตก (readyLines / inReady ก็ไม่นับ)
 *     ไฟล์บอกยอดที่ปัดเป็นศูนย์แต่คนคีย์ยอดใส่ = เกินที่เอกสารเหลือ (ไม่ใช่ "ไม่ได้กางจากไฟล์")
 * คืน { ok, error } · error บอกทางออก (G3) · ไม่มีกล่องให้กดผ่าน
 */
export function kitSaveCheck(lines = [], entries = [], { entity = '' } = {}) {
  const noTag = [], over = [], groups = new Map();
  for (const l of lines || []) {
    if (!l || !(cap5(l.qty) > 0)) continue;
    if (!l.tag || !(Number(l.fileQty) > 0)) { noTag.push(l); continue; }
    const ent = l.entity || entity;
    if (!ent) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
    const k = [String(l.po || '').trim(), keyOf(l.code), l.tag].join('|');
    const g = groups.get(k) || { ent, l, qty: 0 };
    g.qty = round5(g.qty + cap5(l.qty));
    groups.set(k, g);
  }
  for (const { ent, l, qty } of groups.values()) {
    const { done, where } = scanDocLine(entries, { entity: ent, po: l.po, code: l.code, tag: l.tag });
    const left = round5(Math.max(0, cap5(l.fileQty) - done));
    if (qty > left) over.push({ po: l.po, code: l.code, done, left, file: cap5(l.fileQty), where });
  }
  if (noTag.length) {
    return { ok: false, error: 'มี ' + noTag.length + ' บรรทัดที่ไม่ได้กางจากไฟล์ Kit List — รับเข้าได้เฉพาะยอดตามไฟล์'
      + ' · กด ✕ เอาบรรทัดนั้นออก หรือกด "ล้าง" แล้วเลือกไฟล์ที่มากับของ' };
  }
  if (over.length) {
    const show = over.slice(0, 3).map(x => 'PO ' + x.po + ' รหัส ' + x.code + ' (ไฟล์บอก ' + x.file
      + ' · รับจากไฟล์นี้ไปแล้ว ' + x.done + (x.where.length ? ' ใน ' + x.where.join(', ') : '') + ')').join(' · ');
    return { ok: false, error: over.length + ' บรรทัดรับจากไฟล์นี้ไปแล้ว ไม่บันทึกซ้ำ — ' + show
      + (over.length > 3 ? ' และอีก ' + (over.length - 3) + ' บรรทัด' : '')
      + ' · อาจมีเครื่องอื่นเพิ่งบันทึกไฟล์เดียวกัน: กด "ล้าง" แล้วเลือกไฟล์นี้ใหม่ จะเหลือเฉพาะบรรทัดที่ยังไม่ได้รับ' };
  }
  return { ok: true, error: '' };
}

/**
 * แถวนี้มาจากไฟล์กลุ่มจ่ายรวมไหม — ของที่มาจริง ('chem') หรือของที่ตัดจากยอด over ('chemover')
 *
 * ⚠️ มีตัวกลางตัวเดียวเพราะเดิมโค้ดเทียบ src === 'chem' ตรง ๆ อยู่สี่จุด
 * พอเพิ่มป้ายที่มาใหม่ ถ้าไล่แก้ไม่ครบ แถวที่ตัดจากยอด over จะไปโผล่ในหน้าคีย์รับเข้าปกติ
 * และในตัวนับหน้าแรก โดยไม่มีอะไรฟ้อง
 */
export const isChemKit = k => !!k && (k.src === 'chem' || k.src === 'chemover');

/**
 * รหัสที่เคยคีย์รับเข้ากับ PO นี้แล้ว แต่ไม่อยู่ในรายการที่กางมา (Kit List หรือสูตร) — issue #52 · #78
 *
 * หน้ารับเข้ากับหน้าจ่ายออกต้องกางรายการชุดเดียวกัน · เดิมหน้ารับเข้าเติมรหัสพวกนี้ให้ (#52)
 * แต่หน้าจ่ายออกไม่เติม ของที่รับมานอก Kit List จึงหายจากหน้าจ่ายออก เบิกไม่ได้ (#78 — เจ้าของเจอ 15 ก.ย. 2026)
 * ⚠️ ทั้งสองหน้าต้องเรียกตัวนี้ ห้ามเขียนเงื่อนไขซ้ำเอง ไม่งั้นสองหน้าจะหลุดจากกันอีก
 *
 * recv   = ผลของ receivedOfDoc() ซึ่งกรองนิติบุคคลมาแล้ว (INVARIANTS A3)
 * listed = รหัสที่กางอยู่แล้ว · เทียบเป็นข้อความ เพราะรหัสจาก Kit List อาจเป็นตัวเลข
 * คืน [{ code, recv }] ตามลำดับที่เจอในสมุด
 */
export function receivedOutsideList(recv, listed) {
  const have = new Set([...(listed || [])].map(c => String(c)));
  const out = [];
  for (const [code, r] of (recv || new Map())) {
    if (!have.has(String(code))) out.push({ code: String(code), recv: r });
  }
  return out;
}

/**
 * เลข PO บนหัวฟอร์มเปลี่ยนจากใบที่รายการบนจอเป็นของจริงไหม — ใช้ตัดสินว่าจะล้างบรรทัดเดิมทิ้ง (#78)
 *
 * เจ้าของเลือก 15 ก.ย. 2026: ล้างเฉพาะตอนเปลี่ยนใบ · แก้ P/N หรือจำนวนสั่งในใบเดิม บรรทัดที่พนักงานคีย์เองต้องอยู่
 * (รอบแรกล้างทุกครั้งที่แตะช่องหัว — คีย์บรรทัดเองแล้วค่อยเติม P/N บรรทัดหายหมด)
 * เจ้าของเลือก 16 ก.ย. 2026: เปลี่ยนใบ = **จากเลขหนึ่งไปอีกเลขหนึ่งเท่านั้น**
 *   ช่องว่างแล้วค่อยใส่เลข (คีย์บรรทัดก่อน หรือกด "ไปเบิก" มาจากหน้าการ์ด) หรือลบเลขทิ้ง → บรรทัดอยู่ครบ
 * เทียบเป็นข้อความตัดช่องว่าง เพราะช่อง PO มาจากทั้งการพิมพ์และไฟล์ที่อาจเป็นตัวเลข
 */
export function switchedPo(shownPo, po) {
  const was = String(shownPo ?? '').trim(), now = String(po ?? '').trim();
  return !!was && !!now && was !== now;
}

/**
 * เลข PO ที่ต้องจำไว้หลังกางรอบนี้ — ช่องว่างไม่ลบความจำ
 * ไม่งั้น "ลบเลข A ทิ้ง แล้วพิมพ์ B" จะนับเป็นว่าง → B ไม่ใช่เปลี่ยนใบ บรรทัดของ A ค้างอยู่ใต้หัว B
 */
export const nextShownPo = (shownPo, po) =>
  String(po ?? '').trim() || String(shownPo ?? '').trim();

/**
 * เลข PO ทุกใบที่เคยมีประวัติในโปรแกรม — [{ po, pn, date, from, status }] ใบล่าสุดขึ้นก่อน (เจ้าของ 16 ก.ย. 2026)
 *
 * รวมสี่ที่มา: ไฟล์ PO รายวัน · Kit List · ใบที่เคยคีย์รับ-จ่าย (สมุด) · รายการของขาด
 * ป้ายแยกสองช่อง (เจ้าของสั่ง 17 พ.ย. 2026):
 *   from   = เอกสารที่ใบนี้มาจาก — 'ไฟล์ PO' · 'Kit List'
 *   status = ใบนี้เกิดอะไรไปแล้ว — 'เคยจ่าย' (มีจ่ายออกอ้างใบนี้) · 'ของขาด'
 * ⚠️ เคยรับเข้าอย่างเดียวไม่มีป้าย (เจ้าของเลือก) แต่ใบยังอยู่ในรายการและได้วันที่ล่าสุดเหมือนเดิม
 *    เดิมป้าย 'เคยคีย์' ขึ้นทุกชนิดรายการ — ห้ามเปลี่ยนชื่อเป็น 'เคยจ่าย' เฉย ๆ ใบที่แค่รับเข้าจะได้ป้ายผิดความหมาย
 * ⚠️ INVARIANTS A3 — สมุดกับรายการของขาดเป็นของราย**นิติบุคคล** จึงกรองด้วย entity เสมอ
 *    ถ้ายังไม่ได้เลือกนิติบุคคล จะไม่เอาสองที่มานั้นมาเลย (ไฟล์ PO กับ Kit List เป็นเอกสารกลาง ใช้ร่วมกัน)
 * วันที่เก็บวันล่าสุดที่เจอของใบนั้น ใช้เรียงลำดับให้ใบที่เพิ่งใช้อยู่บนสุด
 */
export function poHistory({ pos = [], kits = [], entries = [], shorts = [],
                            entity = '', known = null } = {}) {
  const seen = new Map();
  const add = (po, pn, date, from, status) => {
    const key = String(po ?? '').trim();
    if (!key) return;
    const hit = seen.get(key) || { po: key, pn: '', date: '', from: [], status: [] };
    if (!hit.pn && pn != null && String(pn).trim()) hit.pn = String(pn).trim();
    const d = String(date || '').slice(0, 10);
    if (d > hit.date) hit.date = d;
    if (from && !hit.from.includes(from)) hit.from.push(from);
    if (status && !hit.status.includes(status)) hit.status.push(status);
    seen.set(key, hit);
  };
  // เอกสารของ Delta ไม่มีช่องนิติบุคคลรายแถว — ดูจากรูปแบบเลขที่ PO อย่างเดียว
  // ⚠️ ไม่ดูคอลัมน์ผู้รับเหมาในไฟล์ (ช่อง sub) เจ้าของยืนยัน 19 ก.ย. 2026 ว่ากรอกมาไม่ตรงเป็นบางใบ
  // ใบที่ตัดสินไม่ได้ หรือเป็นของรหัสที่ยังไม่มีในทะเบียน ขึ้นทุกนิติบุคคล (เจ้าของ 17 ก.ย. 2026)
  const ownerOf = po => poOwnerOf(po, { known });
  for (const p of pos || []) {
    if (!poVisibleTo(ownerOf(p && p.po), entity)) continue;
    add(p && p.po, p && p.pn, p && p.date, 'ไฟล์ PO');
  }
  for (const k of kits || []) {
    if (!poVisibleTo(ownerOf(k && k.po), entity)) continue;
    add(k && k.po, k && k.pn, k && k.date, 'Kit List');
  }
  if (entity) {
    for (const e of entries || []) {
      if (!e || e.entity !== entity || e.voided) continue;
      // doc_ref ของรายการจากการนับของคือเลขใบนับ ไม่ใช่เลข PO (core/count.js:107) — ห้ามเอามาเป็นประวัติ PO
      // ตัดเฉพาะ count ออก ไม่ใช่เอาเฉพาะ doc_kind === 'po' เพราะแบบหลังจะทิ้งรายการที่ doc_kind ว่างไปด้วย
      if (e.doc_kind === 'count') continue;
      // ⚠️ at ของสมุดเป็น UTC — slice เอาเองจะได้ "เมื่อวาน" ทุกใบที่คีย์ก่อนเจ็ดโมง (localtime.js:11)
      add(e.doc_ref, e.part_no, localDate(e.at), '', e.kind === 'issue' ? 'เคยจ่าย' : '');
    }
    for (const s of shorts || []) {
      if (!s || s.voided || (s.entity && s.entity !== entity)) continue;
      add(s.po, s.part_no, s.date, '', 'ของขาด');
    }
  }
  return [...seen.values()]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.po).localeCompare(String(a.po)));
}

/**
 * ค้นเลข PO จากที่พิมพ์บางส่วน — พนักงานพิมพ์ **ท้ายเลข** (เช่น 4 ตัวท้าย) เป็นหลัก จึงให้คะแนนท้ายเลขสูงรองจากตรงเป๊ะ
 * ไม่ใช้ <datalist> เหมือน v1 เพราะมันโชว์ได้บรรทัดเดียว แยกใบที่ P/N ต่างกันไม่ออก (issue #26)
 */
export function searchPos(list, q, { limit = 40 } = {}) {
  const term = String(q ?? '').trim().toUpperCase();
  const scored = [];
  for (const r of list || []) {
    if (!r) continue;
    const po = String(r.po || '').toUpperCase();
    const pn = String(r.pn || '').toUpperCase();
    let score = -1;
    if (!term) score = 0;
    else if (po === term) score = 100;
    else if (po.endsWith(term)) score = 80;
    else if (po.startsWith(term)) score = 70;
    else if (po.includes(term)) score = 50;
    else if (pn.includes(term)) score = 30;
    if (score < 0) continue;
    scored.push({ ...r, _score: score });
  }
  scored.sort((a, b) => b._score - a._score
    || String(b.date || '').localeCompare(String(a.date || ''))
    || String(a.po).localeCompare(String(b.po)));
  return scored.slice(0, limit);
}

/**
 * PO ใบนี้คือ P/N อะไร จำนวนเท่าไหร่ วันที่ไหน — จากไฟล์ PO รายวันที่นำเข้าไว้
 *
 * 1 PO ต่อ 1 P/N เสมอ แต่ PO ใบเดียวโผล่ได้หลายวันในไฟล์ (ของทยอยมา)
 * จึงเอาแถวของวันล่าสุดเป็นตัวตอบ เพราะเป็นข้อมูลที่ Delta ยืนยันครั้งหลังสุด
 * ไม่พบ = คืน null ให้ผู้เรียกปล่อยช่องเดิมไว้ ห้ามเดาค่าให้
 */
export function poHeader(poList, po) {
  const key = String(po == null ? '' : po).trim();
  if (!key) return null;
  const list = (poList || [])
    .filter(p => p && String(p.po == null ? '' : p.po).trim() === key)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const hit = list.pop();
  // since = วันแรกที่ใบนี้โผล่ในไฟล์ PO — ใช้เลือกรุ่น BOM (bom.js versionAt) · ใช้ date (วันล่าสุด) ไม่ได้
  //   เพราะใบที่ทยอยส่งข้ามวันแก้สูตรจะพลิกไปใช้สูตรใหม่กลางทาง
  const since = [...list, hit].map(p => p && String(p.date || '')).find(Boolean) || '';
  return hit ? { pn: String(hit.pn || ''), order: Number(hit.qty) || null,
                 date: String(hit.date || ''), since } : null;
}

/**
 * PO ใบนี้ Delta แจ้ง "PC RETURN" / "MC RETURN" ของรหัสนี้ไหม — จากหมายเหตุคอลัมน์ L ของไฟล์ PO รายวัน
 * (เจ้าของสั่ง 27 พ.ย. 2026 · MC RETURN = PC RETURN) ใช้กับปุ่ม "คืนของ" แบบ 3 เท่านั้น ไม่สร้างเรื่อง short
 * บรรทัดต้องมีรหัสเป็นคำเต็มตัว (ไม่ใช่ส่วนของเลขอื่น) และคำว่า PC/MC RETURN
 *   "4037010105 PC RETURN"              → { kind: 'PC', cap: null }
 *   "4037010105 Short 5.4 KG PC RETURN" → cap 5.4 = ทดแทนได้ไม่เกินนี้ (เจ้าของสั่ง)
 * ไม่เจอ = null
 */
export function pcReturnOfNote(note, code) {
  const c = String(code == null ? '' : code).trim().toUpperCase();
  if (!c) return null;
  for (const raw of String(note || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.toUpperCase().split(/[^0-9A-Z-]+/).includes(c)) continue;
    const m = /\b([PM]C)\s*RETURN\b/i.exec(line);
    if (!m) continue;
    const sh = /\bshort\s*([\d,]*\.?\d+)/i.exec(line);
    const cap = sh ? Number(sh[1].replace(/,/g, '')) : null;
    return { kind: m[1].toUpperCase(), cap: cap > 0 ? cap : null, text: line };
  }
  return null;
}

/**
 * ดัชนีของ pcReturnOfNote — คืน (po, code) => { kind, cap, text } | null
 * กติกาเดียวกับ poHeaderIndex: PO ซ้ำหลายวัน = ใช้หมายเหตุของแถววันล่าสุด (Delta ยืนยันครั้งหลังสุด)
 * วันล่าสุดไม่มีหมายเหตุแล้ว = ไม่ใช่ PC return แล้ว · แถวที่นำเข้าก่อนมีช่องนี้ = ไม่มีหมายเหตุ
 */
export function pcReturnIndex(poList) {
  const byPo = new Map();
  const list = (poList || []).filter(Boolean).map((p, i) => ({ p, i }))
    .sort((a, b) => String(a.p.date || '').localeCompare(String(b.p.date || '')) || a.i - b.i);
  for (const { p } of list) {
    const key = String(p.po == null ? '' : p.po).trim();
    if (key) byPo.set(key, p);
  }
  return (po, code) => {
    const hit = byPo.get(String(po == null ? '' : po).trim());
    return hit ? pcReturnOfNote(hit.l_note, code) : null;
  };
}

/**
 * นำเข้าไฟล์ PO ซ้ำ — แถวที่มีอยู่แล้วแต่หมายเหตุคอลัมน์ L เปลี่ยน คืนแถวเดิมที่แก้แค่ l_note
 * ไม่แตะช่องอื่นของแถวเดิม (P/N · จำนวน · วันที่) · ไฟล์ที่นำเข้าก่อนมีช่องนี้จะได้หมายเหตุตอนนำเข้าซ้ำ
 */
export function poNoteUpdates(parsed, existing) {
  const byId = new Map((existing || []).filter(Boolean).map(p => [p.id, p]));
  const out = [];
  for (const x of parsed || []) {
    const y = x && byId.get(x.id);
    if (y && String(y.l_note || '') !== String(x.l_note || '')) out.push({ ...y, l_note: String(x.l_note || '') });
  }
  return out;
}

/**
 * poHeader แบบทำดัชนีครั้งเดียว — คืนฟังก์ชัน (po) => หัวใบ ผลเท่ากับ poHeader(poList, po) ทุกกรณี
 * ใช้ตอนต้องถามหลายพันครั้งต่อรอบ (ของเกิน · ของขาด · Short / Over บนการ์ด)
 * ⚠️ poHeader กรองแล้วเรียงทั้งรายการทุกครั้งที่ถาม — หน้า over ถามทุกคู่ PO+รหัส จนค้างหลายวินาที
 *    (วัด 4 พ.ย. 2026 ข้อมูลสมมติ 1,500 PO: 1.7 วินาทีต่อรอบ → 0.02 วินาที)
 * กติกาเดียวกัน: เลขใบซ้ำ = เอาใบวันที่ล่าสุด · วันเท่ากัน = ใบที่อยู่หลังสุดในรายการ (เรียงแบบ stable แล้ว pop)
 */
export function poHeaderIndex(poList) {
  const byPo = new Map(), sinceOf = new Map();
  const list = (poList || []).filter(Boolean)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => String(a.p.date || '').localeCompare(String(b.p.date || '')) || a.i - b.i);
  for (const { p } of list) {
    const key = String(p.po == null ? '' : p.po).trim();
    if (!key) continue;
    byPo.set(key, p);
    if (!sinceOf.get(key) && String(p.date || '')) sinceOf.set(key, String(p.date));
  }
  return po => {
    const key = String(po == null ? '' : po).trim();
    const hit = key ? byPo.get(key) : null;
    return hit ? { pn: String(hit.pn || ''), order: Number(hit.qty) || null,
                   date: String(hit.date || ''), since: sinceOf.get(key) || '' } : null;
  };
}

/** แผนการนำเข้า — บอกก่อนกดว่าอะไรใหม่ อะไรซ้ำ อะไรยังไม่รู้จัก */
export function importPlan(rows, { existing = [], materials = [], poList = [] } = {}) {
  const have = new Set(existing.map(x => String(x.id)));
  const known = new Set(materials.map(m => String(m.material_code)));
  const knownPo = new Set(poList.map(p => String(p.po)));
  const fresh = rows.filter(r => !have.has(String(r.id)));
  const pos = [...new Set(rows.map(r => r.po))].filter(Boolean);
  return {
    total: rows.length,
    fresh,
    dup: rows.length - fresh.length,
    pos,
    noPo: pos.filter(p => !knownPo.has(p)),
    codeNew: [...new Set(rows.map(r => r.code).filter(c => c && !known.has(String(c))))],
    totalIssue: r6(rows.reduce((a, r) => a + (r.issue || 0), 0))
  };
}
