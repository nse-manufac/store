/**
 * งานตามวัตถุดิบ — ของขาดรอส่ง · ของเกินรอคืน · ซื้อทดแทนของเสีย
 *
 * ── ทำไมสามเรื่องนี้อยู่ตารางเดียวกัน ──────────────────────────────
 * ทั้งสามเป็น "เรื่องที่เปิดค้างไว้แล้วต้องไล่ให้จบ" เหมือนกันหมด
 * มีวัตถุดิบ · มีจำนวน · มีคนต้องตาม · และมีวันที่ปิดเรื่อง
 * ต่างกันแค่ช่องประกอบไม่กี่ช่อง จึงใช้ kind แยกแทนการทำสามตาราง
 * แบบเดียวกับที่ ledger.js ใช้ kind แยกแปดชนิดในสมุดเล่มเดียว
 *
 * ⚠️ ชื่อตารางในเครื่องกับชื่อชีตยังเป็น shorts / Shorts ตามเดิม
 *    เปลี่ยนไม่ได้ (INVARIANTS E1) และการเปลี่ยนจะทำให้เครื่องที่ยังไม่อัปเดต
 *    มองคนละชีตกับเครื่องที่อัปเดตแล้ว ชื่อที่ไม่ตรงความหมายจึงเป็นราคาที่ยอมจ่าย
 *
 * ── ของที่ไฟล์นี้ไม่ทำ ────────────────────────────────────────────
 * ไม่เขียนลงฐานข้อมูลเอง ไม่แตะหน้าจอ คืนอ็อบเจกต์ให้ผู้เรียกไปบันทึก
 * แบบเดียวกับ core/count.js — เพื่อให้เทสด้วย node ล้วนได้โดยไม่ต้องมีเบราว์เซอร์
 */
import { round5, makeEntry, voidEntry, signedQty } from '../core/ledger.js';
import { balanceOf, fracTwinsOf } from '../core/balance.js';
import { resolveEntity, entityOfPo } from './entities.js';
import { localDate } from '../core/localtime.js';
import { priceOf } from './materials.js';

/** ชนิดของงานตาม · need = ช่องที่ขาดไม่ได้สำหรับชนิดนั้น */
export const FOLLOW_KINDS = {
  short: { label: 'ขาด · รอส่ง',  need: ['po', 'type'] },
  over:  { label: 'เกิน · รอคืน', need: ['po', 'part_no'] },
  buy:   { label: 'ซื้อทดแทน',    need: ['scrap_entry_id'] }
};

/** ของขาดมีสองแบบ — Delta บอกจำนวนที่ขาดมา กับบอกแค่ว่ายังไม่ส่ง */
export const SHORT_TYPES = ['ขาด', 'รอส่ง'];

/** มาจากไหน — แกะจากไฟล์ PO · คีย์เอง · หรือระบบคำนวณให้แล้วคนกดยืนยัน */
/* 'delta' = มาจากไฟล์ MAT'L FOLLOWING ที่ Delta ส่งมา · ต่อท้ายเท่านั้น
 * ⚠️ migrateFollow เขียน source ที่ไม่รู้จักทับเป็น 'file' — เครื่องรุ่นเก่าจึงลบป้ายนี้ทิ้งได้
 *    การจับคู่ตอนนำเข้าซ้ำจึงห้ามพึ่ง source (ดู planMatFollow ของ matfollow.js) */
export const SOURCES = ['file', 'manual', 'auto', 'delta'];

const FIELD_LABEL = {
  po: 'PO', type: 'ประเภท (ขาด/รอส่ง)', part_no: 'P/N',
  scrap_entry_id: 'รายการของเสียที่เป็นต้นเหตุ'
};

const txt = v => String(v == null ? '' : v).trim();
const numOrNull = v => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return isFinite(n) ? round5(n) : null;
};

let seq = 0;
/** ⚠️ ต้องไม่ชนกันข้ามเครื่องที่คีย์พร้อมกันโดยไม่มีเน็ต — สูตรเดียวกับ ledger.js */
function newId() {
  seq = (seq + 1) % 1000;
  return 'F' + Date.now().toString(36) + seq.toString(36).padStart(2, '0')
       + Math.random().toString(36).slice(2, 6);
}

/**
 * สร้างเรื่องตามงานใหม่
 *
 * ⚠️ entity ขาดไม่ได้เด็ดขาด (INVARIANTS A3) · ที่นี่ไม่มีค่าตั้งต้นให้โดยตั้งใจ
 *    เพราะการเดาผิดจะทำให้เรื่องไปโผล่ผิดนิติบุคคลแบบเงียบ ๆ
 */
export function makeFollow(input = {}) {
  const kind = txt(input.kind);
  const def = FOLLOW_KINDS[kind];
  if (!def) throw new Error('ไม่รู้จักชนิดของงานตาม: ' + (kind || '(ว่าง)'));

  const entity = txt(input.entity);
  if (!entity) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');

  const code = txt(input.code).toUpperCase();
  if (!code) throw new Error('ต้องระบุรหัสวัตถุดิบ');

  const qty = Number(input.qty);
  if (!isFinite(qty) || qty <= 0) throw new Error('จำนวนต้องมากกว่าศูนย์');

  // ซื้อทดแทนที่คีย์เอง (ไม่ได้มาจากของเสีย) ไม่มีรายการของเสียให้ผูก — เจ้าของเคาะ 2 ต.ค. 2026
  // ⚠️ ยกเว้นเฉพาะ source 'manual' · เรื่องที่ระบบตั้งจากของเสีย (auto) ยังต้องผูกเสมอ ไม่งั้นตั้งซ้ำได้ไม่รู้ตัว
  const skipNeed = kind === 'buy' && txt(input.source) === 'manual';
  for (const f of skipNeed ? [] : def.need) {
    if (!txt(input[f])) throw new Error(`งานตามแบบ "${def.label}" ต้องระบุ ${FIELD_LABEL[f] || f}`);
  }
  if (kind === 'short' && SHORT_TYPES.indexOf(txt(input.type)) < 0) {
    throw new Error('ประเภทของขาดต้องเป็น "ขาด" หรือ "รอส่ง" เท่านั้น');
  }

  const now = txt(input.now) || new Date().toISOString();
  return {
    id: txt(input.id) || newId(),
    entity, kind, code,
    source: SOURCES.indexOf(txt(input.source)) >= 0 ? txt(input.source) : 'manual',
    date: txt(input.date) || now.slice(0, 10),
    po: txt(input.po),
    type: kind === 'short' ? txt(input.type) : '',
    eta: txt(input.eta),
    part_no: txt(input.part_no),
    unit: txt(input.unit),
    qty: round5(qty),
    done_qty: 0,
    done: false,
    /* ⚠️ สามตัวนี้ "แช่แข็ง" ไว้ตั้งแต่ตอนคนกดตั้งเรื่อง ไม่คิดใหม่ตอนอ่าน
     *    เหมือนที่ ledger.js แช่แข็ง delta ของการปรับยอด
     *    ถ้าคิดใหม่ตอนอ่าน ใบรับเข้าที่คีย์ทีหลังจะทำให้ยอดของการคืนที่เกิดไปแล้วขยับเอง */
    order_qty: numOrNull(input.order_qty),
    bom_qty: numOrNull(input.bom_qty),
    recv_qty: numOrNull(input.recv_qty),
    return_entry_id: '', receive_entry_id: '',
    scrap_entry_id: txt(input.scrap_entry_id),
    next_po: txt(input.next_po),
    // ใบสั่งซื้อทดแทน (FM-PU-02) ที่เรื่องนี้ถูกใส่ไปแล้ว — ว่าง = ยังไม่ได้ออกใบ (เจ้าของเคาะ 2 ต.ค. 2026)
    pr_no: txt(input.pr_no), pr_date: txt(input.pr_date),
    // ใบขอสั่งซื้อ — ผู้ขอ · แผนก · ผู้อนุมัติ (เจ้าของสั่ง 16 พ.ย. 2026) · วันที่ขอ = date · ว่าง = เรื่องก่อนมีใบขอ
    req_by: txt(input.req_by), req_dept: txt(input.req_dept), req_approver: txt(input.req_approver),
    note: txt(input.note),
    created_at: now, created_by: txt(input.by),
    done_at: '', done_by: '',
    updated_at: now,
    voided: false, void_reason: '', void_by: '', void_at: ''
  };
}

/** ยอดที่ยังค้างอยู่ของเรื่องนี้ */
export function remainOf(row) {
  const q = Number(row && row.qty) || 0;
  const d = Number(row && row.done_qty) || 0;
  return round5(Math.max(0, q - d));
}

/**
 * สถานะของเรื่อง — คิดสดทุกครั้ง ไม่เก็บเป็นข้อความ
 *
 * ⚠️ status ที่เก็บไว้คือแหล่งความจริงที่สอง ซึ่งวันหนึ่งจะขัดกับตัวแรก
 *    แล้วไม่มีใครรู้ว่าควรเชื่ออันไหน
 *
 * ⚠️ แถวเก่าที่แกะจากไฟล์ PO มี qty เป็น 0 ได้ (Delta บอกแค่ว่ายังไม่ส่ง ไม่บอกจำนวน)
 *    จึงห้ามใช้ "ค้างเหลือ 0 = จบแล้ว" กับแถวพวกนั้น ไม่งั้นของขาดทั้งกองจะกลายเป็นเสร็จหมด
 */
export function statusOf(row) {
  if (!row) return 'open';
  if (row.voided) return 'cancelled';
  if (row.done) return 'done';
  /* ⚠️ ปัดทั้งสองฝั่งก่อนเทียบ (A2) — ยอดที่วิ่งผ่านชีตกลับมาอาจเป็น 0.30000000000000004
   *    เทียบค่าดิบแล้ว done_qty 0.3 จะไม่ถึง qty ไปตลอดกาล แถวค้างเป็น "เหลือ 0" ปิดไม่ลงทั้งสองทาง */
  const q = round5(Number(row.qty) || 0);
  const d = round5(Number(row.done_qty) || 0);
  if (q > 0 && d >= q) return 'done';
  return d > 0 ? 'partial' : 'open';
}

/** ยังไม่จบและเลยวันที่ Delta นัดไว้ — เกณฑ์เดียวกับที่ v1 ใช้ระบายแดง */
export function overdue(row, today) {
  if (!row || !txt(row.eta) || !txt(today)) return false;
  const st = statusOf(row);
  if (st !== 'open' && st !== 'partial') return false;
  return txt(row.eta) < txt(today);
}

/**
 * ปิดเรื่อง — ปิดทั้งใบ หรือปิดบางส่วนเมื่อของทยอยมา
 *
 * ไม่ส่ง qty มา = ปิดทั้งใบ (เคสปกติที่กดปุ่มเดียวจบ)
 *
 * `doneAt` = วันที่ของงานจริง (คนเลือกเอง คีย์ย้อนหลังได้) ลงเฉพาะ `done_at`
 * ⚠️ `updated_at` ห้ามถอยหลังตาม — เป็นเวลาที่ชั้นซิงค์ใช้ตัดสินว่าของใครใหม่กว่า
 *    ถอยหลังแล้วการแก้นี้จะถูกเครื่องอื่นมองข้ามตลอดไป (INVARIANTS D5)
 */
export function closeFollow(row, { qty, by = '', at, doneAt } = {}) {
  if (!row) throw new Error('ไม่มีรายการให้ปิด');
  if (row.voided) throw new Error('รายการนี้ถูกยกเลิกไปแล้ว ปิดไม่ได้');
  const now = txt(at) || new Date().toISOString();
  const remain = remainOf(row);

  let add;
  if (qty === undefined || qty === null || qty === '') {
    add = remain;
  } else {
    add = Number(qty);
    if (!isFinite(add) || add <= 0) throw new Error('จำนวนที่ปิดต้องมากกว่าศูนย์');
    // ปัดก่อนเทียบ ไม่งั้นเศษ float ทำให้ปิดยอดที่เหลือพอดีไม่ผ่าน
    // ⚠️ เทียบ "ยอดที่จะบวกเข้าจริง" (bookedAdd) ไม่ใช่ round5(ยอดที่กรอก) — done_qty ด้านล่างปัดหลังบวกยอดสะสม
    //    สะสม 0.00003 กรอก 0.000525 บวกจริง 0.00052 แต่ปัดเดี่ยว ๆ ได้ 0.00053 (codex รอบ 2 ข้อ 7 · กฎเดียวกับ capGate)
    if (Number(row.qty) > 0 && bookedAdd(row, add) > remain) {
      throw new Error(`ปิดได้ไม่เกินยอดที่ค้างอยู่ (${remain})`);
    }
  }

  const done_qty = round5((Number(row.done_qty) || 0) + add);
  // ⚠️ qty ต้องปัดด้วย — done_qty ปัดแล้ว ถ้า qty ยังดิบ การปิดยอดที่เหลือพอดีจะไม่ติด done
  const q = round5(Number(row.qty) || 0);
  return { ...row, done_qty, done: q > 0 ? done_qty >= q : true,
           done_at: txt(doneAt) || now, done_by: txt(by), updated_at: now };
}

/** ตัวคั่นท่อนในช่องหมายเหตุของเรื่อง */
export const NOTE_SEP = ' · ';

/**
 * คำนำหน้าท่อนร่องรอย "เอากลับ" ที่ reopenFollow ต่อท้าย note
 *
 * ⚠️ เป็นค่าคงที่เพราะมีคนอ่านท่อนนี้กลับ — planMatFollow ใช้แยกว่าท่อนไหนมาจากไฟล์ Delta
 *    (ไฟล์เขียนทับได้) ท่อนไหนเป็นร่องรอยที่คนทำไว้ (ห้ามทับ) · เขียนสตริงซ้ำสองที่แล้ว
 *    แก้ข้อความที่เดียวจะทำให้การแยกท่อนพังเงียบ (ผู้ตรวจ #142 ข้อ 1)
 */
export const REOPEN_MARK = 'เอากลับ ';

/**
 * แยกหมายเหตุของเรื่องเป็น { base, trace }
 *   base  = ท่อนที่มาจากไฟล์ / คนคีย์ไว้
 *   trace = ท่อน "เอากลับ …" ทั้งหมดนับจากท่อนแรกที่เจอ (เอากลับหลายรอบได้หลายท่อน)
 */
export function splitNoteTrace(note) {
  const s = txt(note);
  if (!s) return { base: '', trace: '' };
  const parts = s.split(NOTE_SEP);
  const i = parts.findIndex(p => p.trimStart().startsWith(REOPEN_MARK));
  if (i < 0) return { base: s, trace: '' };
  return { base: parts.slice(0, i).join(NOTE_SEP).trim(), trace: parts.slice(i).join(NOTE_SEP).trim() };
}

/** ต่อท้ายหมายเหตุจากไฟล์ด้วยท่อนร่องรอยที่มีอยู่เดิม — ท่อนว่างไม่ทิ้งตัวคั่นค้าง */
export function joinNote(...parts) {
  return parts.map(txt).filter(Boolean).join(NOTE_SEP);
}

/**
 * เปิดเรื่องกลับมาใหม่ — ใช้ตอนกดผิดใบ
 *
 * ⚠️ ล้างยอดที่ปิดไปแล้วทิ้งทั้งหมด เพราะ "ยังไม่จบ" ที่มียอดปิดค้างครึ่งทาง
 *    อ่านแล้วไม่รู้ว่าตกลงของมาถึงเท่าไหร่แล้ว · อยากได้ครึ่งทางให้ปิดใหม่เป็นยอดที่ถูก
 * ⚠️ ล้าง done_by / done_at แล้วร่องรอยหาย — จดไว้ที่หมายเหตุของเรื่องว่าใครเอากลับ และเดิมใครปิด
 *    (ผู้ตรวจ #131 · เจ้าของเลือก 19 ต.ค. 2026 ให้ต่อท้าย note ไม่เพิ่มช่องใหม่ — ไม่ต้องแก้ชีต / Apps Script)
 */
export function reopenFollow(row, { at, by = '' } = {}) {
  if (!row) throw new Error('ไม่มีรายการให้เปิดใหม่');
  const now = txt(at) || new Date().toISOString();
  const was = (txt(row.done_by) || txt(row.done_at))
    ? ` (เดิมปิด ${localDate(row.done_at) || '—'} โดย ${txt(row.done_by) || 'ไม่ระบุชื่อ'})` : '';
  const trace = `${REOPEN_MARK}${localDate(now)} โดย ${txt(by) || 'ไม่ระบุชื่อ'}${was}`;
  return { ...row, done: false, done_qty: 0, done_at: '', done_by: '', updated_at: now,
           note: joinNote(row.note, trace) };
}

/**
 * ของ short มาแล้ว — ปิดเรื่อง (ทั้งใบหรือบางส่วน) และรับเข้าคลังในก้าวเดียว (เจ้าของสั่ง 10 ต.ค. 2026)
 * เดิมกด "มาแล้ว" แล้วต้องไปคีย์รับเข้าซ้ำที่หน้ารับเข้า = งานซ้ำ
 *
 * qty ว่าง = ปิดยอดที่ค้างทั้งหมด
 * ⚠️ รับเข้าคลังทุกครั้ง ไม่มีทางปิดเรื่องอย่างเดียวแล้ว (เจ้าของสั่ง 26 พ.ย. 2026 — เดิมมีช่องติ๊ก receive ให้เอาออกได้)
 *    ปิดแบบไม่รับเข้าทำให้ยอดค้างกับยอดที่ระบบคิดได้ห่างกัน แล้วป้าย "ต่าง" ขึ้นเอง
 *    เรื่องที่ไม่ระบุจำนวน (qty 0 · แถวเก่าจากไฟล์ PO) ต้องใส่ยอดที่มาเสมอ เพราะไม่รู้ว่ามาเท่าไหร่
 * ⚠️ รายการรับเข้าอ้าง PO ของเรื่อง short เดิม (เจ้าของเลือก) → ยอดขาดของ PO นั้นลดตามจริง การ์ดไม่ขึ้นให้ตั้งซ้ำ
 * ⚠️ ล็อต = วันที่รับเข้า (กติกาเดียวกับหน้ารับเข้า) · วันหมดอายุเว้นไว้ เติมทีหลังได้ที่แท็บ Log
 * ⚠️ date/at = วันที่ของมาจริง (แก้ย้อนหลังได้) → ใช้กับรายการรับเข้า ล็อต และ done_at ของเรื่อง
 *    แต่ updated_at ของเรื่องต้องเป็นเวลาจริงตอนกด ไม่งั้นคีย์ย้อนวันแล้วแพ้ตอนซิงค์ (D5 · กฎเดียวกับ returnOver / offsetShorts ของ over)
 * ⚠️ นิติบุคคลมาจากเรื่องนั้นเอง ไม่ใช่หัวจอ (A3) · ผูกเลขที่รายการรับเข้าไว้ที่เรื่อง ให้ "เอากลับ" ยกเลิกตามได้
 * ⚠️ bom = ผลของ bomLeftOf ที่คิดจากสมุดล่าสุดตอนกด — บังคับส่ง กันคนเรียกใหม่ลืมเพดาน (เจ้าของเคาะ 9 ธ.ค. 2026 · ดู arriveCap)
 * คืน { rec, entry }
 */
export function arriveShort(row, { qty, person = '', device = '', date = '', at = '', now, bom } = {}) {
  if (!row || row.kind !== 'short') throw new Error('ใช้ได้กับเรื่อง short เท่านั้น');
  const lim = arriveCap(row, bom);
  if (!row.voided) {                         // เรื่องที่ยกเลิกแล้ว ให้ closeFollow บอกเหตุที่ถูก
    // แถวล่าสุดจากฐาน (freshFollow) ปิดไปแล้ว = อีกแท็บ/เครื่องรับไปแล้ว — บอกตรง ๆ ไม่ใช่ข้อความเพดาน (codex ข้อ 3)
    if (statusOf(row) === 'done') throw new Error('เรื่องนี้ปิดไปแล้ว (อาจมีคนกด "มาแล้ว" จากอีกแท็บหรืออีกเครื่อง) — ไม่ต้องรับซ้ำ · ดูที่ปุ่ม "ปิดแล้ว"');
    const wrong = poEntityProblem(row);
    if (wrong) throw new Error(wrong);
    capGate(row, qty, lim);
  }
  const rec = closeFollow(row, { qty, by: person, at: now, doneAt: at });
  const added = round5((Number(rec.done_qty) || 0) - (Number(row.done_qty) || 0));   // = bookedAdd(row, ยอดที่ closeFollow บวก)
  if (!(added > 0)) throw new Error('ใส่ยอดที่มาในช่อง "ยอดที่มารอบนี้" ก่อน — เรื่องนี้ไม่ได้บอกจำนวนไว้ ต้องรู้ว่ามาเท่าไหร่ถึงรับเข้าคลังได้');
  /* ⚠️ เทียบเพดานซ้ำกับ "ยอดที่จะลงสมุดจริง" (A2 · codex ข้อ 7) — closeFollow บวกเข้ายอดสะสมก่อนปัด
   *    ยอดที่ลงสมุดจึงต่างจากยอดที่กรอกปัดแยกได้หนึ่งหลักสุดท้าย เทียบแค่ยอดที่กรอกแล้วทะลุเพดานได้ที่ขอบการปัด */
  if (lim.left != null && added > lim.cap) throw new Error(overCapMsg(row, lim));
  // เดิมไปโยนที่ makeEntry ว่า "รับเข้า ต้องอ้างอิงเอกสาร" — ไม่บอกว่าขาดอะไร และไม่บอกทางออก (G3)
  // ⚠️ ห้ามชี้ไปปุ่ม "เพิ่มเรื่องเอง" — ตัดออกแล้ว 9 ธ.ค. 2026 (26 พ.ย. 2026 ลดทุกทางที่พนักงานคีย์ยอดเอง)
  //    เรื่อง short ใหม่ทุกทางต้องมีเลข PO อยู่แล้ว (makeFollow) · ที่ไม่มีคือแถวเก่าเท่านั้น
  if (!txt(row.po)) throw new Error('เรื่องนี้ไม่มีเลข PO — รับเข้าคลังไม่ได้ · กด "ยกเลิกเรื่อง" แล้วแจ้งให้ Delta ส่งใบแจ้งที่มีเลข PO มาใหม่');
  // G3 — ชื่อที่อ้างต้องมีอยู่บนจอจริง ห้ามบอกให้ไปกดปุ่มที่ไม่มี (ผู้ตรวจ #104 · #130 รอบ 4)
  if (!txt(row.entity)) throw new Error('เรื่องนี้ยังไม่รู้ว่าเป็นของนิติบุคคลไหน — เลือกนิติบุคคลที่หัวจอ '
    + 'แล้วกดปุ่ม "เป็นของ" ในการ์ด "ยังไม่รู้ว่าเป็นของนิติบุคคลไหน" ที่หัวแท็บก่อน (INVARIANTS A3)');
  if (!txt(person)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — รับเข้าคลังต้องมีชื่อคนรับ');
  const day = txt(date) || txt(at).slice(0, 10);
  const entry = makeEntry({
    entity: row.entity, kind: 'receive', material_code: row.code, qty: added,
    lot: day || '(ไม่ระบุ)', doc_kind: 'po', doc_ref: txt(row.po), part_no: txt(row.part_no),
    at: txt(at) || undefined, person, device, note: 'รับจากเรื่อง short (กด "มาแล้ว")'
  });
  rec.receive_entry_id = [txt(row.receive_entry_id), entry.id].filter(Boolean).join(' ');
  return { rec, entry };
}

/**
 * แถวเรื่องล่าสุดจากฐานข้อมูลในเครื่อง (stored) — ไม่มีในฐาน (เช่นเพิ่งสร้าง) ใช้แถวที่ส่งมา (codex ข้อ 3)
 * ⚠️ ปุ่ม "มาแล้ว" ต้องใช้แถวนี้ ไม่ใช่แถวที่ค้างในหน่วยความจำของแท็บ — อีกแท็บอาจรับไปแล้ว ยอดค้างเก่าจะรับซ้ำได้
 */
export function freshFollow(stored, row) {
  const id = txt(row && row.id);
  return (id && (stored || []).find(x => x && txt(x.id) === id)) || row;
}

/**
 * เพดานของปุ่ม "มาแล้ว" — กติกาอยู่ที่นี่ที่เดียว (เจ้าของเคาะ 9 ธ.ค. 2026 "ทุกอย่างต้องเป็นไปตามไฟล์")
 *   คิด BOM ได้ (bom.left เป็นเลข): ใช้กับเรื่องทุกที่มา รวมใบแจ้งของ Delta (Q1)
 *     เรื่องบอกจำนวน = ไม่เกินทั้งยอดค้างของเรื่อง และยอดที่ BOM ของ PO ยังขาด · ไม่บอกจำนวน = ไม่เกินยอดที่ BOM ยังขาด
 *     กันรับซ้ำเมื่อของมากับไฟล์ Kit List ไปแล้ว (เดิมเพดานคือยอดค้างที่แช่แข็งไว้ตอนตั้งเรื่อง)
 *   คิด BOM ไม่ได้ (ไม่มีหัว PO / ไม่มีสูตร / รหัสไม่อยู่ในสูตร):
 *     ⚠️ ช่องที่เจ้าของรับทราบและเลื่อนไว้ (Q2 · 9 ธ.ค. 2026 "ปล่อยไปก่อน" เจ้าของจะตรวจเองว่ายังเหลือเรื่องแบบนี้ไหม)
 *     คงพฤติกรรมเดิม: เรื่องบอกจำนวน = ไม่เกินยอดค้าง (closeFollow) · ไม่บอกจำนวน = ไม่มีเพดาน (cap: null)
 *     ห้ามเปลี่ยนเป็นบล็อกโดยเจ้าของไม่ได้สั่ง — มีเทสล็อกไว้
 * คืน { cap, left, remain } · cap null = ไม่มีเพดาน · remain null = เรื่องไม่ได้บอกจำนวน
 */
export function arriveCap(row, bom) {
  if (!bom || typeof bom !== 'object' || !('left' in bom)) {
    throw new Error('ต้องส่งผลเทียบ BOM (bomLeftOf) มาด้วย — ปุ่ม "มาแล้ว" ต้องมีเพดานตาม BOM');
  }
  const told = round5(Number(row && row.qty) || 0) > 0;
  const remain = told ? remainOf(row) : null;
  // หน่วยในข้อความ = หน่วยของบรรทัด BOM (เรื่องจากใบแจ้งของ Delta ไม่มีหน่วย) · ไม่มีก็ใช้หน่วยของเรื่อง
  const unit = upTxt(bom.unit) || upTxt(row && row.unit);
  if (bom.left == null) return { cap: remain, left: null, remain, unit };
  const left = round5(Math.max(0, Number(bom.left) || 0));
  return { cap: told ? Math.min(remain, left) : left, left, remain, unit };
}

const upTxt = v => txt(v).toUpperCase();

/**
 * นิติบุคคลของเรื่องต้องตรงกับที่เลข PO บอก — คืนข้อความ หรือ '' (codex ข้อ 5)
 * เจ้าของสั่ง 19 ก.ย. 2026: นิติบุคคลของ PO ดูจากเลข PO เท่านั้น · เลข PO ที่ไม่เข้ารูปแบบ = ตัดสินไม่ได้ ไม่บล็อก
 * ⚠️ เรื่องเก่าที่ผูกผิดบริษัท ถ้าปล่อยให้รับ = สูตรของ PO บริษัทหนึ่ง เทียบกับสมุดของอีกบริษัท แล้วยอดไปลงผิดบริษัท (A3)
 */
export function poEntityProblem(row) {
  const want = entityOfPo(row && row.po), have = txt(row && row.entity);
  if (!want || !have || want === have) return '';
  // ฝั่ง over (ต้นทางของการทดแทน) ใช้กฎเดียวกัน — ส่งคืนจากสมุดผิดบริษัทก็คือยอดลงผิดบริษัท (codex รอบ 2 ข้อ 3)
  const over = row.kind === 'over';
  return `PO ${txt(row.po)} เป็นของนิติบุคคล ${want} (ดูจากเลข PO) แต่เรื่อง${over ? ' over' : ''}นี้ผูกไว้กับ ${have} — `
    + `${over ? 'ส่งคืน / ทดแทน' : 'รับเข้า'}ไม่ได้ กันยอดไปลงผิดบริษัท (INVARIANTS A3) · `
    + `กด "ยกเลิกเรื่อง" ที่แท็บ "${over ? 'over รอคืน' : 'short รอส่ง'}" แล้วเลือก ${want} ที่หัวจอ ตั้งเรื่องใหม่จากปุ่ม "ต้องตั้งเรื่อง"`;
}

/** หน่วยของเรื่องกับหน่วยของบรรทัด BOM ต้องตรงกัน ถึงเทียบยอดกันได้ (codex ข้อ 6) · เรื่องไม่มีหน่วย หรือ BOM ไม่มีหน่วย = ไม่เทียบ */
export function bomUnitProblem(row, bom) {
  const mine = upTxt(row && row.unit), theirs = upTxt(bom && bom.unit);
  if (!mine || !theirs || mine === theirs || !bom || bom.left == null) return '';
  return `หน่วยของเรื่องนี้ (${mine}) ไม่ตรงกับหน่วยใน BOM ของ PO ${txt(row.po)} (${theirs}) — เทียบยอดกันไม่ได้ จึงรับด้วยปุ่มนี้ไม่ได้ · `
    + 'แจ้งผู้ดูแลให้ตรวจหน่วยในสูตร หรือรับของผ่านไฟล์ Kit List ที่แท็บ "รับเข้า"';
}

const capWhy = (row, { left, remain, unit }) => {
  const u = unit ? ' ' + unit : '';
  return `BOM ของ PO ${txt(row.po)} ยังขาดอีก ${left}${u}` + (remain != null ? ` · เรื่องนี้ค้าง ${remain}${u}` : '');
};
const overCapMsg = (row, lim) => `รับได้ไม่เกิน ${lim.cap}${lim.unit ? ' ' + lim.unit : ''} — ${capWhy(row, lim)}`
  + ' · ถ้าของมาเกินนี้จริง ให้รับผ่านไฟล์ Kit List ที่แท็บ "รับเข้า"';

/** ด่านเพดาน BOM ของ arriveShort — โยนพร้อมบอกยอดสูงสุดและเหตุ (G3) · คิด BOM ไม่ได้ = ไม่แตะ (closeFollow คุมเหมือนเดิม) */
function capGate(row, qty, lim) {
  const { cap, left, remain } = lim;
  if (left == null) return;
  const bad = bomUnitProblem(row, { left, unit: lim.unit });
  if (bad) throw new Error(bad);
  const unit = lim.unit ? ' ' + lim.unit : '';
  const po = txt(row.po);
  // G3 — ชื่อที่อ้างต้องมีบนจอจริง: แท็บ "รับเข้า" · หัวคอลัมน์ "ยอดที่มารอบนี้" · ปุ่ม "มาแล้ว" / "ยกเลิกเรื่อง" (มีเทสเทียบกับ index.html)
  if (!(cap > 0)) {
    throw new Error(`PO ${po} รับ ${txt(row.code)} ครบตาม BOM แล้ว (ของอาจมากับไฟล์ Kit List ที่แท็บ "รับเข้า") — `
      + 'รับเพิ่มด้วยปุ่มนี้ไม่ได้ · ถ้าเป็นของก้อนเดียวกัน กด "ยกเลิกเรื่อง"');
  }
  const why = capWhy(row, lim);
  if (qty === undefined || qty === null || qty === '') {
    // เว้นช่อง = ปิดทั้งใบ · เพดานต่ำกว่ายอดค้าง = ห้ามปิดบางส่วนให้เงียบ ๆ ต้องให้คนใส่ยอดที่มาจริง
    if (remain != null && cap < remain) {
      throw new Error(`รับทั้งใบไม่ได้ — ${why} · ใส่ยอดที่มาจริงในช่อง "ยอดที่มารอบนี้" (ไม่เกิน ${cap}${unit}) แล้วกด "มาแล้ว"`);
    }
    return;
  }
  const n = Number(qty);
  if (!isFinite(n) || n <= 0) return;                 // closeFollow โยนเอง
  /* ⚠️ เทียบ "ยอดที่จะลงสมุดจริง" ไม่ใช่ round5(ยอดที่กรอก) (A2 · codex รอบ 2 ข้อ 7)
   *    closeFollow บวกยอดสะสมก่อนปัด — สะสม 0.00003 กรอก 0.000525 ลงสมุด 0.00052 แต่ round5(0.000525) = 0.00053
   *    ปัดแยกแล้วด่านนี้ปฏิเสธยอดที่พอดีเพดาน · ด่านหลังใน arriveShort ใช้สูตรเดียวกัน (bookedAdd) */
  if (bookedAdd(row, n) > cap) throw new Error(overCapMsg(row, lim));
}

/** ยอดที่ closeFollow จะบวกเข้าเรื่องจริง = round5(สะสม + ยอด) − สะสม (ปัดอีกรอบ) — ใช้ทั้งสองด่านเพดาน BOM ให้ปัดเหมือนกัน */
const bookedAdd = (row, n) => {
  const prev = Number(row && row.done_qty) || 0;
  return round5(round5(prev + n) - prev);
};

/**
 * เอาเรื่อง short กลับ (กด "มาแล้ว" ผิด) — เปิดเรื่องใหม่ และยกเลิกรายการรับเข้าที่ปุ่มนั้นสร้าง (เจ้าของเลือก 10 ต.ค. 2026)
 * ยกเลิกแบบไม่ลบ (B1) · คืน { rec, voids } — ผู้เรียกบันทึก voids ลงสมุดเอง
 */
export function reopenShort(row, entries = [], { by = '', at = '', follows = [] } = {}) {
  if (!row) throw new Error('ไม่มีรายการให้เปิดใหม่');
  const ids = String(row.receive_entry_id || '').split(/\s+/).filter(Boolean);
  const hit = (entries || []).filter(e => e && ids.includes(e.id) && !e.voided);
  if (hit.length && !txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครยกเลิกรายการรับเข้า');
  const voids = hit.map(e => voidEntry(e, { by: txt(by), reason: 'เอาเรื่อง short กลับ — กด "มาแล้ว" ผิด' }));
  // รับเข้าที่มาจาก "คืนของ แบบ 2" มีคู่ส่งคืนฝั่ง over — ต้องถอยทั้งคู่ ไม่งั้นยอด over หายไปฟรี ๆ (เจ้าของสั่ง 27 พ.ย. 2026)
  const { voids: pv, recs: overRecs } = undoPairs(hit, entries, follows, { side: 'short', by, at });
  // ล้างเศษที่ทำหลังใบเหล่านี้ ยกเลิกตาม (เจ้าของสั่ง 5 ธ.ค. 2026 · fracTwinsOf) — แยกจาก voids เพราะ splitPairs นับเป็นใบเดี่ยว
  const fracs = fracTwinsOf(entries, [...voids, ...pv]).map(e => voidEntry(e, { by: txt(by), reason: 'ยกเลิกตามใบที่ "เอาเรื่อง short กลับ" ยกเลิก' }));
  return { rec: { ...reopenFollow(row, { at, by }), receive_entry_id: '' }, voids: [...voids, ...pv], fracs, overRecs };
}

/**
 * ยอดคงคลังหลังยกเลิกรายการกลุ่มนี้ — คืนเฉพาะคู่ที่จะติดลบ
 * ใช้เตือนก่อนกด "เอากลับ" (A4 — เตือนได้ ห้ามบล็อก)
 *
 * ⚠️ ต้องหักสะสมต่อคู่ (นิติบุคคล + รหัส) ไม่ใช่เทียบรายการทีละใบกับยอดก้อนเดิม
 *    รายการรับเข้าของเรื่อง short ใบเดียวเป็น "รหัสเดียวกันทั้งหมด" เสมอ (arriveShort ใช้ row.code)
 *    เทียบทีละใบจึงเตือนน้อยกว่าความจริงเป็นระบบทันทีที่มีสองใบขึ้นไป
 *    เช่น รับ 3+3 เบิกออก 1 เหลือ 5 → ทีละใบได้ 5−3=2 ผ่านทั้งคู่ ทั้งที่หักครบแล้วเหลือ −1
 *    (ผู้ตรวจ #130 รอบ 6 ข้อ 1 · ตรรกะเดิมอยู่ใน app.js จึงไม่มีเทสจับ)
 *
 * ยอดตั้งต้นต้องเป็นยอด "ก่อน" ยกเลิก — ส่ง entries ชุดที่ยังไม่ได้เขียน voids ลงไป
 * คืน [{ entity, material_code, after }] เรียงตามลำดับที่เจอ · after = ยอดหลังยกเลิกครบทุกใบของคู่นั้น
 */
export function negAfterVoids(entries = [], voids = []) {
  const after = new Map();
  for (const v of voids || []) {
    if (!v || !txt(v.entity)) continue;                       // ไม่มีนิติบุคคล = balanceOf โยน (A3) · ข้ามไปไม่เตือน
    const code = String(v.material_code == null ? '' : v.material_code);
    const key = v.entity + '|' + code;
    const base = after.has(key) ? after.get(key).after : balanceOf(entries || [], v.entity, code);
    after.set(key, { entity: v.entity, material_code: code, after: round5(base - signedQty(v)) });
  }
  return [...after.values()].filter(x => x.after < 0);
}

/** ยกเลิกเรื่อง — ไม่ลบทิ้ง (INVARIANTS B1) แบบเดียวกับ voidEntry ของสมุด */
export function voidFollow(row, { by, reason } = {}) {
  if (!row) throw new Error('ไม่มีรายการให้ยกเลิก');
  if (!txt(reason)) throw new Error('ยกเลิกต้องบอกเหตุผล');
  if (!txt(by)) throw new Error('ยกเลิกต้องบอกว่าใครยกเลิก');
  const now = new Date().toISOString();
  return { ...row, voided: true, void_reason: txt(reason), void_by: txt(by),
           void_at: now, updated_at: now };
}

/**
 * ซ่อมแถวเก่าให้มีช่องที่โครงใหม่ต้องใช้
 *
 * ⚠️ ต้องเรียกได้ซ้ำโดยได้ผลเดิม และต้อง "คืนแถวเดิมทั้งตัว" เมื่อไม่มีอะไรต้องเติม
 *    ผู้เรียกใช้การเทียบตัวตน (!==) ตัดสินว่าจะเขียนลงฐานข้อมูลไหม
 *    ถ้าคืนอ็อบเจกต์ใหม่ทุกครั้ง ทุกแถวจะติดธง dirty แล้วถูกส่งขึ้นเซิร์ฟเวอร์ใหม่ทุกครั้งที่เปิดโปรแกรม
 *
 * ⚠️ entity เติมให้เฉพาะเมื่อ "รู้จริง" คือเลขที่ PO บอกได้ และรหัสนั้นมีในทะเบียน
 *    (from === 'guess') · ห้ามใช้ค่าที่เลือกค้างอยู่บนจอ
 *    และห้ามใช้รหัสที่ยังไม่มีในทะเบียน เพราะไม่มีใครเลือกรหัสนั้นได้
 *    เติมไปแล้วแถวจะหายจากทุกจอ ส่วนแถวที่ว่างยังขึ้นให้ทุกนิติบุคคลเห็น
 *
 *    เดิมเติมจากคอลัมน์ผู้รับเหมาในไฟล์ PO — เลิกใช้แล้ว เจ้าของยืนยัน 19 ก.ย. 2026
 *    ว่า Delta กรอกมาไม่ตรงเป็นบางใบ · ความผิดพลาดของ A3 เงียบเสมอ
 *    เติมผิดแล้วแถวจะหายไปจากนิติบุคคลที่เป็นเจ้าของ โดยไม่มีอะไรบอก
 */
export function migrateFollow(row, { known = null, now } = {}) {
  if (!row || typeof row !== 'object') return row;
  const patch = {};

  if (!FOLLOW_KINDS[row.kind]) patch.kind = 'short';
  if (SOURCES.indexOf(row.source) < 0) patch.source = 'file';

  if (row.done_qty == null || !isFinite(Number(row.done_qty))) {
    patch.done_qty = row.done ? (Number(row.qty) || 0) : 0;
  }

  // แถวเก่าไม่มีเวลาสร้างเลยสักช่อง — ใช้วันที่ที่ไฟล์ PO บอกไว้เป็นหลักฐานที่ใกล้ที่สุดที่มี
  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(String(row.date || ''))
    ? row.date + 'T00:00:00.000Z'
    : (txt(now) || new Date().toISOString());
  if (!txt(row.created_at)) patch.created_at = stamp;
  if (!txt(row.updated_at)) patch.updated_at = stamp;

  if (!txt(row.entity)) {
    // ไม่ส่งทะเบียนมา = ไม่รู้ว่ารหัสไหนเลือกได้ = ไม่เติม (known || [] ทำให้ทุกรหัสเป็น unregistered)
    const got = resolveEntity(row.po, { known: known || [] });
    if (got.from === 'guess' && got.code) patch.entity = got.code;
  }

  return Object.keys(patch).length ? { ...row, ...patch } : row;
}

/**
 * กรองนิติบุคคลของกองงานตาม
 *
 * ⚠️ แถวที่ยังไม่มี entity ต้องเห็นในทุกนิติบุคคล ไม่ใช่ถูกกรองหาย
 *    มันเป็นงานของใครคนหนึ่งแน่ ๆ แค่ยังไม่รู้ว่าใคร ซ่อนแล้วจะไม่มีใครมาเลือกให้เลย
 *
 * ⚠️ ยังไม่ได้เลือกนิติบุคคล = เห็นได้แค่แถวที่ยังไม่มีเจ้าของ
 *    ห้ามแปลว่า "ไม่กรอง" เพราะนั่นคือการโชว์ยอดข้ามนิติบุคคล ซึ่งเป็นอาการของ A3 ที่เงียบที่สุด
 */
export const sameEntity = (row, entity) =>
  entity ? (!row.entity || row.entity === entity) : !row.entity;

/** เรื่องของนิติบุคคลนี้ (sameEntity) · entity === undefined = ไม่กรอง (พฤติกรรมเดิม) */
const mineOf = (follows, entity) =>
  entity === undefined ? follows : (follows || []).filter(f => f && sameEntity(f, entity));

const matchKind = (row, kind) => !kind || row.kind === kind;

/** P/N ของเรื่อง — เรื่องที่ไม่ได้จด P/N (เพิ่มเองด้วยมือ · หมายเหตุไฟล์ PO) หาจากไฟล์ PO ที่นำเข้าไว้
 *  fromPo = true ให้จอแสดงตัวจาง รู้ว่าไม่ได้มากับเรื่อง · หาไม่เจอ = '' (เจ้าของสั่ง 7 พ.ย. 2026) */
export function partNoOf(s, headerOf = null) {
  const own = txt(s && s.part_no);
  if (own) return { pn: own, fromPo: false };
  const head = s && typeof headerOf === 'function' ? headerOf(s.po) : null;
  const pn = txt(head && head.pn);
  return { pn, fromPo: !!pn };
}

/**
 * แถวที่หน้าจอจะแสดง — เรียงของที่เลยกำหนดขึ้นก่อน แล้วไล่ตาม ETA ที่ใกล้ที่สุด
 *
 * ⚠️ อยู่ในไฟล์นี้ ไม่ใช่ใน app.js เพราะการกรองนิติบุคคล (A3) เป็นกฎที่พังแล้วเงียบที่สุด
 *    และตรรกะที่เทสแตะไม่ถึง คือตรรกะที่คนถัดไปแก้แล้วไม่มีอะไรฟ้อง
 *
 * ⚠️ ต้องกรอง kind ด้วย · ตารางนี้เก็บงานตามสามแบบในกองเดียว
 *    ไม่กรองแล้วเรื่องของเกิน/ซื้อทดแทนจะไหลมาโผล่ในหน้าของขาด
 */
export function listFollow(rows, { kind = '', entity = '', q = '',
                                   showDone = false, today = '', limit = 0, headerOf = null } = {}) {
  const needle = String(q || '').trim().toLowerCase();
  const out = (rows || []).filter(s => {
    if (!matchKind(s, kind)) return false;
    if (!sameEntity(s, entity)) return false;
    const st = statusOf(s);
    if (st === 'cancelled') return false;
    if (!showDone && st === 'done') return false;
    if (!needle) return true;
    // ค้นด้วย P/N ได้ด้วย — ตัวเดียวกับที่จอแสดง (partNoOf) · พิมพ์ที่เห็นแล้วต้องเจอ
    return [s.po, s.code, partNoOf(s, headerOf).pn, s.note].join(' ').toLowerCase().includes(needle);
  }).map(s => ({ s, st: statusOf(s), late: overdue(s, today), remain: remainOf(s) }));

  out.sort((a, b) => (Number(b.late) - Number(a.late))
    || String(a.s.eta || '9999-99-99').localeCompare(String(b.s.eta || '9999-99-99'))
    || String(a.s.date || '').localeCompare(String(b.s.date || '')));
  return limit > 0 ? out.slice(0, limit) : out;
}

/** เรื่องที่ยังต้องตามของนิติบุคคลนี้ — ตัวเลขที่ขึ้นหน้าแรก */
export function openFollow(rows, { kind = '', entity = '' } = {}) {
  return (rows || []).filter(s => {
    if (!matchKind(s, kind)) return false;
    if (!sameEntity(s, entity)) return false;
    const st = statusOf(s);
    return st === 'open' || st === 'partial';
  });
}

/**
 * แถวที่ยังไม่รู้ว่าเป็นของนิติบุคคลไหน
 *
 * ⚠️ เอาแค่ที่ยังต้องตาม · เรื่องที่ปิดจบไปแล้วไม่มีใครต้องมาเลือกนิติบุคคลให้อีก
 *    ปล่อยไว้จะค้างในแถบเตือนของทุกนิติบุคคลตลอดไป แล้วคนจะเลิกอ่านแถบนั้น
 */
export function orphanFollow(rows, { kind = '' } = {}) {
  return (rows || []).filter(s => {
    if (s.entity) return false;
    if (!matchKind(s, kind)) return false;
    const st = statusOf(s);
    return st === 'open' || st === 'partial';
  });
}

/** สามตัวเลขบนหัวหน้าจอ */
export function sumFollow(rows, { today = '' } = {}) {
  const list = rows || [];
  return {
    open: list.filter(s => statusOf(s) === 'open').length,
    partial: list.filter(s => statusOf(s) === 'partial').length,
    late: list.filter(s => overdue(s, today)).length
  };
}

/* ══════════ หน้า short / over จัดกลุ่มราย PO (เจ้าของสั่ง 21 พ.ย. 2026 · แบบเดียวกับแท็บ MRP) ══════════ */

/** ปุ่มกรองบนหัวหน้า — ลำดับตามขั้นของงาน · k ตรงกับคีย์ของ followCounts / stopCounts
 *  ยกเลิก กับ ไม่ติดตาม แยกเป็นสองปุ่ม (เจ้าของสั่ง 28 พ.ย. 2026) · k = ค่าของ stopMarkOf */
export const FOLLOW_SEG = {
  short: [{ k: 'new', label: 'ต้องตั้งเรื่อง', dot: 'warn' }, { k: 'open', label: 'รอของ', dot: 'bad' },
          { k: 'done', label: 'ปิดแล้ว', dot: 'ok' },
          { k: 'cancel', label: 'ยกเลิกแล้ว', dot: '' }, { k: 'skip', label: 'ไม่ติดตามแล้ว', dot: '' }],
  over:  [{ k: 'new', label: 'ต้องตั้งเรื่อง', dot: 'warn' }, { k: 'open', label: 'รอคืน', dot: 'bad' },
          { k: 'done', label: 'คืนแล้ว', dot: 'ok' },
          { k: 'cancel', label: 'ยกเลิกแล้ว', dot: '' }, { k: 'skip', label: 'ไม่ติดตามแล้ว', dot: '' }]
};
/** ปุ่มกรองนี้เป็นของเรื่องที่หยุดตามไหม (ยกเลิกแล้ว / ไม่ติดตามแล้ว) */
export const isStopSeg = k => k === 'cancel' || k === 'skip';
/** ตัวนับของสองปุ่มหยุดตาม — รับแถวจาก stoppedShorts / stoppedOvers */
export const stopCounts = rows => ({ cancel: (rows || []).filter(x => x.mark === 'cancel').length,
                                     skip: (rows || []).filter(x => x.mark === 'skip').length });

/** ตัวเลขบนปุ่มกรอง — open นับรวมที่ได้มาบางส่วน (partial) · กรองชนิดและนิติบุคคลแบบเดียวกับ listFollow */
export function followCounts(rows, { kind = '', entity = '' } = {}) {
  const c = { open: 0, partial: 0, done: 0 };
  for (const s of rows || []) {
    if (!matchKind(s, kind) || !sameEntity(s, entity)) continue;
    const st = statusOf(s);
    if (st === 'done') c.done++;
    else if (st === 'open' || st === 'partial') {
      c.open++;
      if (st === 'partial') c.partial++;
    }
  }
  return c;
}

/** เรื่องที่ "ได้มาบางส่วน" (short) / "คืนไปบางส่วน" (over) — รายการใน bubble ของป้ายบนหัวหน้า (เจ้าของขอ 6 ธ.ค. 2026)
 *  กรองชุดเดียวกับ followCounts ทุกตัว (kind · entity · statusOf === 'partial') → จำนวนแถว = เลขบนป้ายเสมอ
 *  เรียงตาม PO แล้วรหัส · คืนตัวเรื่องเดิม (จอคิด ยังค้าง ด้วย remainOf) */
export function partialList(rows, { kind = '', entity = '' } = {}) {
  return (rows || []).filter(s => matchKind(s, kind) && sameEntity(s, entity) && statusOf(s) === 'partial')
    .sort((a, b) => txt(a.po).localeCompare(txt(b.po)) || txt(a.code).localeCompare(txt(b.code)));
}

/** ช่องค้น · pick(แถว) → { po, pn, code, text } · ค้นด้วย PO · P/N · รหัส · ข้อความ ไม่สนตัวพิมพ์
 *  ⚠️ ต้องค้นก่อนตัดที่ SHOW_MAX เสมอ — ตัดก่อนแล้วเรื่องที่อยู่เลยเพดานจะค้นไม่เจอแบบเงียบ ๆ (ผู้ตรวจ #177) */
export function filterPick(items, { pick, q = '' } = {}) {
  const needle = txt(q).toLowerCase();
  if (!needle) return [...(items || [])];
  return (items || []).filter(it => {
    const k = pick(it);
    return [k.po, k.pn, k.code, k.text].join(' ').toLowerCase().includes(needle);
  });
}

/**
 * จัดกลุ่มราย PO + ช่องค้น (filterPick) · pick(แถว) → { po, pn, code, text }
 * ลำดับกลุ่ม = แถวแรกที่เจอ — คงลำดับเดิมของรายการไว้ (เช่น listFollow เอาเรื่องที่เลย ETA ขึ้นก่อน)
 */
export function groupByPo(items, { pick, q = '' } = {}) {
  const groups = new Map();
  for (const it of filterPick(items, { pick, q })) {
    const k = pick(it);
    const po = txt(k.po);
    let g = groups.get(po);
    if (!g) groups.set(po, g = { po, pn: txt(k.pn), items: [] });
    else if (!g.pn) g.pn = txt(k.pn);
    g.items.push(it);
  }
  return [...groups.values()];
}

/** ปุ่ม "ปิดแล้ว" / "คืนแล้ว" — ปิดล่าสุดขึ้นก่อน · listFollow เรียงตาม ETA ซึ่งเรื่องที่ปิดแล้วไม่มีความหมาย
 *  เรื่องที่ปิดสะสมเป็นพันเรื่อง ตัดที่ SHOW_MAX แล้วต้องเห็นของล่าสุด ไม่ใช่ของเก่าสุด */
export const newestDone = rows => [...(rows || [])]
  .sort((a, b) => txt(b.s.done_at).localeCompare(txt(a.s.done_at)));

/** หมายเหตุที่ควรขึ้นจอ — ตัดข้อความที่ระบบใส่ให้ทุกเรื่องที่ตั้งจากการ์ด (ซ้ำกันทุกแถว ไม่บอกอะไร) */
export const followNote = s => txt(s && s.note).split(NOTE_SEP)
  .filter(p => p && p !== SYS_SHORT_NOTE).join(NOTE_SEP);

/** ซ่อมทั้งกอง — คืนเฉพาะแถวที่เปลี่ยนจริง ให้ผู้เรียกเอาไปเขียนลงฐานข้อมูล */
export function migrateAll(rows, opts = {}) {
  const out = [], changed = [];
  for (const r of rows || []) {
    const m = migrateFollow(r, opts);
    out.push(m);
    if (m !== r) changed.push(m);
  }
  return { rows: out, changed };
}

/* ══════════ ของเกินรอคืน (Mat Follow up 6/8) ══════════ */

/**
 * ค่าเผื่อ — ต่ำกว่านี้ไม่นับว่าเกิน (เจ้าของเคาะไว้ตอนออกแบบ)
 * ⚠️ ค่าเดียวใช้ทุกหมวด · ถ้าวันหนึ่งเคมี (กก.) กับเทป (ชิ้น) ต้องใช้คนละเกณฑ์
 *    แก้ที่นี่ที่เดียวให้เป็นรายหมวด อย่าไปกระจายเกณฑ์ไว้ตามหน้าจอ
 */
export const OVER_MIN = 1;

const pairKey = (po, code) => txt(po) + '|' + txt(code).toUpperCase();

/**
 * ของเกินของนิติบุคคลนี้ — คิดสดจากสมุด ไม่เก็บ
 *
 *   เกิน = รับเข้าตามใบนี้ − ส่งคืน Delta ตามใบนี้ − (ต่อชิ้น × จำนวนสั่งของใบนี้)
 *
 * ⚠️ ต้องหักยอดที่คืนไปแล้ว ไม่งั้นรายการเดิมโผล่กลับมาทุกครั้งที่เปิดจอ
 *    แล้วจะมีคนกดคืนซ้ำ — ซึ่งตัดสต็อกจริงรอบที่สอง
 *
 * ⚠️ usageOf ต้องคืน "ตัวเลขต่อชิ้น" ตรง ๆ (หรือ null ถ้าไม่มีในสูตร)
 *    ห้ามส่ง byPn() ของ bom.js เข้ามา — ตัวนั้นคืนอ็อบเจกต์ทั้งแถว คูณแล้วได้ NaN เงียบ ๆ
 *    (กับดักเดิมของตัวคิดยอดเกินรุ่นแรกใน balance.js ซึ่งลบทิ้งไปแล้วในใบ 8)
 *
 * ⚠️ คู่ที่คำนวณไม่ได้ต้องคืนออกมาด้วย พร้อมเหตุผลใน why
 *    ถ้าเงียบไปเลย PO พวกนั้นจะหายจากจอโดยไม่มีใครรู้ว่าตกหล่น
 *
 * คืน [{ po, pn, code, recv, sentBack, bom_qty, over, order, why }] เรียงตาม PO แล้วรหัส
 *
 * withVoided = เก็บคู่ที่รับเข้าถูกยกเลิกหมดทุกใบด้วย (รับเข้า 0 · เกินติดลบ) — ให้ตัวจับ "ยอดเกินลดลง" (overDrops)
 *   เห็นเรื่องที่ยกเลิกรับเข้าจนไม่เหลือ ไม่งั้นคู่นั้นหายจากผลไปเลยแล้วถูกอ่านว่า "คิดไม่ได้" (เจ้าของสั่ง 8 ธ.ค. 2026)
 *   คู่พวกนี้ที่คิดไม่ได้ (why) ไม่คืนออกมา — ไม่มีของเหลือให้ตามแล้ว การ์ด "คำนวณไม่ได้" ไม่ต้องขึ้น
 */
export function overAll(entries, entity, { headerOf, usageOf, min = OVER_MIN, withVoided = false } = {}) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  if (typeof headerOf !== 'function') throw new Error('ต้องส่ง headerOf เข้ามา');
  if (typeof usageOf !== 'function') throw new Error('ต้องส่ง usageOf เข้ามา');

  /* เดินสมุดรอบเดียวแล้วเก็บเป็น Map — ถ้าเรียก movedOfDoc ทีละใบ
   * จะเดินสมุดทั้งเล่มซ้ำทุก PO และหน้านี้คิดใหม่ทุกครั้งที่จอรีเฟรช
   * เงื่อนไขการนับต้องตรงกับ movedOfDoc ของ balance.js เป๊ะ (มีเทสยืนยันไว้) */
  const recvOf = new Map(), backOf = new Map(), live = new Set();
  for (const e of entries || []) {
    if (withVoided && e && e.entity === entity && e.voided && e.kind === 'receive' && txt(e.doc_ref)) {
      const k = pairKey(txt(e.doc_ref), e.material_code);
      if (!recvOf.has(k)) recvOf.set(k, 0);
    }
    if (!e || e.entity !== entity || e.voided) continue;
    if (e.kind !== 'receive' && e.kind !== 'sendback') continue;
    const po = txt(e.doc_ref);
    if (!po) continue;
    const k = pairKey(po, e.material_code);
    const box = e.kind === 'receive' ? recvOf : backOf;
    box.set(k, round5((box.get(k) || 0) + (Number(e.qty) || 0)));
    if (e.kind === 'receive') live.add(k);
  }

  const out = [];
  for (const [k, recv] of recvOf) {
    const [po, code] = k.split('|');
    const sentBack = backOf.get(k) || 0;
    const head = headerOf(po);
    const pn = head ? txt(head.pn) : '';
    const order = head ? Number(head.order) || 0 : 0;
    const row = { po, pn, code, recv: round5(recv), sentBack: round5(sentBack),
                  bom_qty: null, over: null, order, why: '' };

    const gone = !live.has(k);   // withVoided: รับเข้าถูกยกเลิกหมด — คิดไม่ได้ก็ไม่ต้องขึ้น
    if (!head || !pn) { row.why = 'ยังไม่รู้ P/N ของใบนี้'; if (!gone) out.push(row); continue; }
    if (!order)       { row.why = 'ยังไม่รู้จำนวนสั่งของใบนี้'; if (!gone) out.push(row); continue; }

    const usage = usageOf(pn, code, head.since, c => live.has(pairKey(po, c)));
    if (usage == null || !isFinite(Number(usage))) {
      row.why = 'ไม่มีรหัสนี้ในสูตรของ ' + pn;
      if (!gone) out.push(row); continue;
    }

    row.bom_qty = round5(Number(usage) * order);
    row.over = round5(recv - sentBack - row.bom_qty);
    if (row.over >= min) out.push(row);
  }

  out.sort((a, b) => String(a.po).localeCompare(String(b.po))
                  || String(a.code).localeCompare(String(b.code)));
  return out;
}

/**
 * ตัดคู่ PO+รหัสที่ตั้งเรื่องคืนไว้แล้วออก
 * ไม่ตัด รายการเดิมจะขึ้นพร้อมกันทั้งการ์ด "ที่ระบบคำนวณได้" และ "เรื่องที่ตั้งไว้แล้ว"
 * แล้วคนจะตั้งเรื่องซ้ำใบเดิมโดยไม่รู้ตัว
 */
export function overPending(rows, follows, { stops = true, entity } = {}) {
  follows = mineOf(follows, entity);   // กติกาเดียวกับ shortPending — ข้อความแก้นิติบุคคลของ over ชี้มาที่ "ต้องตั้งเรื่อง" เหมือนกัน
  const busy = new Set();
  for (const f of follows || []) {
    if (!f || f.kind !== 'over') continue;
    const st = statusOf(f);
    if (st === 'open' || st === 'partial') busy.add(pairKey(f.po, f.code));
  }
  /* ยกเลิก / ไม่ติดตาม (เจ้าของสั่ง 5 พ.ย. 2026 — แบบเดียวกับ short) · ไม่ขึ้นอีกจนกว่ายอดเกินจะมากกว่ายอดค้างตอนกด
   * ⚠️ stops: false = ใบตัดยอดของ Delta (ocPending) — ของที่ไม่ติดตามยังอยู่ในคลังจริง ต้องนับเป็น "ของเกินที่เรามี" (เจ้าของเคาะ) */
  const stopped = stops ? overSettled(follows) : () => false;
  return (rows || []).filter(r => !busy.has(pairKey(r.po, r.code)) && !stopped(r.po, r.code, r.over));
}

/**
 * เตือนเรื่อง "ใบนี้ยังรับมาไม่ครบ" ให้ใบนี้ได้ไหม — คืน '' ถ้าเตือนได้ · ถ้าไม่ได้คืนว่าติดตรงไหน
 *
 * ⚠️ มีตัวนี้เพราะ shortOfPo คืน [] ทั้งตอน "รับครบแล้ว" และตอน "ไม่มีข้อมูลให้เทียบ"
 *    บนกล่องที่ตัดของจริงออกจากคลัง "ไม่มีคำเตือน" ต้องไม่ถูกอ่านว่า "ตรวจแล้วไม่มีปัญหา"
 *    (ผู้ตรวจ #90 รอบ 2 ข้อ 1 · เจ้าของสั่งให้แก้ 20 ก.ย. 2026)
 */
export function shortWhyOf(po, { headerOf, bomRowsOf } = {}) {
  if (typeof headerOf !== 'function' || typeof bomRowsOf !== 'function') {
    throw new Error('ต้องส่ง headerOf และ bomRowsOf เข้ามา');
  }
  const key = txt(po);
  if (!key) return 'ไม่มีเลข PO ให้เทียบ';
  const head = headerOf(key);
  if (!head) return 'ยังไม่รู้จัก PO ใบนี้ — ยังไม่ได้นำเข้าไฟล์ PO ของวันนั้น';
  if (!txt(head.pn)) return 'ยังไม่รู้ P/N ของใบนี้';
  if (!(Number(head.order) || 0)) return 'ยังไม่รู้จำนวนสั่งของใบนี้';
  const rows = (bomRowsOf(head.pn, head.since) || []).filter(b => (Number(b && b.usage) || 0) > 0);
  if (!rows.length) return 'ไม่มีสูตรของ ' + txt(head.pn);
  return '';
}

/**
 * PO ใบนี้ยังรับมาไม่ครบตามสูตรอีกกี่รหัส — คิดสดจากของวันนี้ ไม่ใช่ค่าที่แช่แข็งไว้
 *
 * ⚠️ ใช้เตือนก่อนกดคืน ไม่ใช่ใช้บล็อก (INVARIANTS A4)
 *    รหัสหนึ่งเกินในขณะที่อีกรหัสของใบเดียวกันยังมาไม่ครบ เกิดขึ้นจริงได้
 *    แต่ก็เป็นอาการของ "คีย์รับเข้าผิดใบ" ได้เหมือนกัน คนกดควรได้เห็นก่อนตัดของจริงออกจากคลัง
 *
 * ⚠️ [] แปลว่า "ไม่มีรหัสไหนขาด" เท่านั้น · กรณีที่เทียบไม่ได้ก็คืน [] เหมือนกัน
 *    คนเรียกที่ต้องบอกผู้ใช้ให้ถาม shortWhyOf ควบคู่เสมอ
 *
 * bomRowsOf(pn) ต้องคืนบรรทัดสูตรที่ยังใช้อยู่ [{ code, usage }]
 */
export function shortOfPo(entries, entity, po, { headerOf, bomRowsOf } = {}) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  if (shortWhyOf(po, { headerOf, bomRowsOf })) return [];
  const key = txt(po);
  const head = headerOf(key);
  if (!head) return [];   // shortWhyOf กันไว้แล้ว · กันไว้อีกชั้นกันคนแก้สองที่ให้หลุดจากกัน
  const order = Number(head.order) || 0;

  /* ⚠️ หักยอดที่ส่งคืนไปแล้วด้วย เงื่อนไขการนับต้องตรงกับ overAll
   * ไม่หัก ใบที่คืนของไปแล้วจะกลายเป็น "รับไม่ครบ" ทั้งที่เป็นของที่เราคืนเอง */
  const got = new Map(), recv = new Set();
  for (const e of entries || []) {
    if (!e || e.entity !== entity || e.voided) continue;
    if (e.kind !== 'receive' && e.kind !== 'sendback') continue;
    if (txt(e.doc_ref) !== key) continue;
    const c = txt(e.material_code).toUpperCase();
    const sign = e.kind === 'receive' ? 1 : -1;
    if (e.kind === 'receive') recv.add(c);
    got.set(c, round5((got.get(c) || 0) + sign * (Number(e.qty) || 0)));
  }

  const out = [];
  // รหัสที่ไม่ได้อยู่ทุกรุ่น ตัดสินจากของที่ใบนี้รับมาจริง (bom.js bomIndex · เจ้าของสั่ง 29 พ.ย. 2026)
  for (const b of bomRowsOf(head.pn, head.since, c => recv.has(c)) || []) {
    const need = round5((Number(b && b.usage) || 0) * order);
    if (need <= 0) continue;
    /* ⚠️ ตัดไม่ให้ติดลบ — ยอดคืนที่มากกว่ายอดรับเกิดได้ถ้าใบรับเข้าถูกยกเลิกทีหลัง
     * หรือเรื่องถูกตั้งด้วยมือเกินของจริง · ปล่อยติดลบแล้วคำเตือนจะขึ้น "ขาด 40"
     * ทั้งที่ทั้งใบสั่งมาแค่ 4 ซึ่งอ่านเหมือนข้อมูลเพี้ยนมากกว่าคำเตือน (ผู้ตรวจ #90 รอบ 3 ข้อ 1) */
    const have = Math.max(0, got.get(txt(b.code).toUpperCase()) || 0);
    const miss = round5(need - have);
    if (miss > 0) out.push({ code: txt(b.code), need, have: round5(have), miss });
  }
  return out;
}

/* ══════════ ของขาดที่คิดจากการรับเข้า (เจ้าของสั่ง 28 ก.ย. 2026) ══════════ */

/**
 * ขาดตั้งแต่เท่าไหร่ถึงนับ — **นับทุกยอดที่ขาดมากกว่าศูนย์** (เจ้าของเคาะ 28 ก.ย. 2026 หลังรีวิว #115)
 * ⚠️ ต่างจาก OVER_MIN โดยตั้งใจ: ของขาดแม้นิดเดียวก็อาจทำให้ผลิตไม่ได้ (เคมียอดตามสูตรระดับ 0.06 กก. เป็นปกติ
 *    ใช้เกณฑ์ 1 หน่วยแล้วรหัสเคมีที่ยังไม่ได้รับเลยจะไม่ขึ้นการ์ด) · ส่วนของเกินนิดเดียวไม่คุ้มตั้งเรื่องคืน
 */
export const SHORT_MIN = 0;

/**
 * ของขาดของนิติบุคคลนี้ — คิดสดจากสมุด แบบเดียวกับ overAll แต่กลับด้าน
 *
 *   ขาด = (ต่อชิ้น × จำนวนสั่งของใบนี้) − (รับเข้าตามใบนี้ − ส่งคืน Delta ตามใบนี้)
 *
 * เจ้าของเคาะ 28 ก.ย. 2026:
 *   - **คิดเฉพาะ PO ที่มีการรับเข้าในระบบแล้ว** — PO เก่าก่อนเริ่มใช้ระบบจะไม่กลายเป็นขาดทั้งใบ
 *     แต่รหัสใน BOM ที่ยังไม่ได้รับเลยของ PO นั้น นับว่าขาดด้วย — **เฉพาะรหัสที่อยู่ทุกรุ่นของสูตร**
 *     รหัสที่เพิ่ม/ถอดระหว่างรุ่น ยังไม่ได้รับ = ไม่อยู่ในสูตรของใบนั้น ไม่ขึ้นขาด (เจ้าของสั่ง 29 พ.ย. 2026 · bom.js bomIndex)
 *   - **ไม่ตั้งเรื่องเอง** — ของมาเป็นรอบ รับรอบแรกแล้วยอดต่ำกว่า BOM เป็นเรื่องปกติ
 *     ระบบแค่ขึ้นการ์ดให้ดู คนกดตั้งเรื่องเองเมื่อแน่ใจว่าใบนั้นไม่มีของมาเพิ่ม (fromShortRow)
 *
 * ⚠️ ยอดรับหักยอดที่ส่งคืนแล้ว และตัดไม่ให้ติดลบ — เงื่อนไขเดียวกับ shortOfPo (มีเทสยืนยัน)
 * ⚠️ PO ที่คิดไม่ได้คืนแถวเดียวพร้อม why (ไม่มี code) ไม่ใช่หายเงียบ — แบบเดียวกับ overAll
 * min = ขาดตั้งแต่เท่าไหร่ถึงคืนออกมา · ค่าตั้งต้น SHORT_MIN = นับทุกยอดที่ขาดมากกว่าศูนย์
 * tolOf(code) = เกณฑ์เศษของรหัสนั้น (fracTolOf ของหน่วย · core/ledger.js) — ขาดต่ำกว่านี้ = เศษจากสูตร ไม่ใช่ของขาดจริง
 *   ไม่คืนออกมา · ตอน all: true คืนพร้อม tiny: true ให้ผู้เรียกกรองเอง (เจ้าของเคาะ 22 พ.ย. 2026)
 *   ⚠️ นับเป็นเศษเฉพาะเมื่อรับมาแล้วบ้าง (have > 0) — ยังไม่ได้รับเลยแม้ยอดตามสูตรไม่ถึงเกณฑ์ = ของขาดจริงทั้งก้อน
 *      (เช่นกล่อง 1/12 ต่อชิ้น สั่ง 10 = 0.83 ใบ ยังไม่มา · ผู้ตรวจ #182 รอบ 2 · เจ้าของเคาะ)
 * all: true = คืนทุกรหัสในสูตรรวมที่ไม่ขาด (short 0) ใช้เทียบกับยอดที่ Delta แจ้ง
 *
 * คืน [{ po, pn, code, order, need, have, short, why }] เรียงตาม PO แล้วรหัส
 */
export function shortAll(entries, entity, { headerOf, bomRowsOf, min = SHORT_MIN, all = false, tolOf = () => 0 } = {}) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  if (typeof headerOf !== 'function' || typeof bomRowsOf !== 'function') {
    throw new Error('ต้องส่ง headerOf และ bomRowsOf เข้ามา');
  }
  // เดินสมุดรอบเดียว — ห้ามเรียก shortOfPo ทีละใบ (เดินทั้งเล่มซ้ำทุก PO ทุกครั้งที่จอรีเฟรช)
  const got = new Map(), pos = new Set(), recv = new Set();
  for (const e of entries || []) {
    if (!e || e.entity !== entity || e.voided) continue;
    if (e.kind !== 'receive' && e.kind !== 'sendback') continue;
    const po = txt(e.doc_ref);
    if (!po) continue;
    const k = pairKey(po, e.material_code);
    if (e.kind === 'receive') { pos.add(po); recv.add(k); }
    got.set(k, round5((got.get(k) || 0) + (e.kind === 'receive' ? 1 : -1) * (Number(e.qty) || 0)));
  }

  const out = [];
  for (const po of [...pos].sort()) {
    const why = shortWhyOf(po, { headerOf, bomRowsOf });
    if (why) {
      out.push({ po, pn: '', code: '', order: 0, need: null, have: null, short: null, why });
      continue;
    }
    const head = headerOf(po);
    const order = Number(head.order) || 0;
    // รหัสที่ไม่ได้อยู่ทุกรุ่น ตัดสินจากของที่ใบนี้รับมาจริง (bom.js bomIndex · เจ้าของสั่ง 29 พ.ย. 2026)
    for (const b of bomRowsOf(head.pn, head.since, c => recv.has(pairKey(po, c))) || []) {
      const need = round5((Number(b && b.usage) || 0) * order);
      if (need <= 0) continue;
      const code = txt(b.code).toUpperCase();
      const have = round5(Math.max(0, got.get(pairKey(po, code)) || 0));
      const short = round5(Math.max(0, need - have));
      const tiny = short > 0 && have > 0 && short < (Number(tolOf(code)) || 0);
      if (!all && (!(short > 0 && short >= min) || tiny)) continue;
      out.push({ po, pn: txt(head.pn), code, order, need, have, short, tiny, why: '' });
    }
  }
  out.sort((a, b) => String(a.po).localeCompare(String(b.po)) || String(a.code).localeCompare(String(b.code)));
  return out;
}

/**
 * PO + รหัสนี้ยังขาดตาม BOM อีกเท่าไหร่ — เพดานของปุ่ม "มาแล้ว" (arriveCap · เจ้าของเคาะ 9 ธ.ค. 2026)
 *   left = ต่อชิ้น × จำนวนสั่ง − (รับเข้า − ส่งคืน Delta) ของ PO + รหัสนี้ ตัดไม่ให้ติดลบ — สูตรเดียวกับ shortAll (มีเทสเทียบ)
 * ⚠️ ต่างจาก shortAll ข้อเดียว: คิดได้แม้ PO ยังไม่เคยรับเข้า (shortAll ข้าม PO แบบนั้นเพราะเป็นการ์ด · เพดานต้องคิดได้)
 * ⚠️ ผู้เรียกต้องส่งสมุดล่าสุดตอนกด ไม่ใช่ค่าในตาราง — ซิงค์อาจเพิ่งดึงใบรับเข้าจากเครื่องอื่นมา
 * bomRowsOf ตัวเดียวกับที่ shortAll ใช้ (bomIdx.rowsOf) ให้รุ่นสูตรตรงกัน · คิดไม่ได้ = { left: null, why }
 * ⚠️ หัว PO / สูตรใช้ได้เฉพาะเมื่อเลข PO เป็นของนิติบุคคลเดียวกับสมุดที่คิด (เลข PO เท่านั้น · codex ข้อ 5)
 *    คนละบริษัท = ไม่คิด (left null + owner) · ผู้เรียกที่จะรับเข้าต้องบล็อกเองด้วย poEntityProblem
 * คืน unit = หน่วยของบรรทัด BOM ('' = สูตรไม่ได้บอก) ใช้เทียบกับหน่วยของเรื่องและใส่ในข้อความ (codex ข้อ 6)
 */
export function bomLeftOf(entries, entity, po, code, { headerOf, bomRowsOf } = {}) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  const owner = entityOfPo(po);
  if (owner && owner !== txt(entity)) return { left: null, why: `PO ${txt(po)} เป็นของนิติบุคคล ${owner} ไม่ใช่ ${txt(entity)}`, owner };
  const why = shortWhyOf(po, { headerOf, bomRowsOf });
  if (why) return { left: null, why };
  const key = txt(po), want = pairKey(key, code), recv = new Set();
  let got = 0;
  for (const e of entries || []) {
    if (!e || e.entity !== entity || e.voided) continue;
    if (e.kind !== 'receive' && e.kind !== 'sendback') continue;
    if (txt(e.doc_ref) !== key) continue;
    const k = pairKey(key, e.material_code);
    if (e.kind === 'receive') recv.add(k);
    if (k === want) got = round5(got + (e.kind === 'receive' ? 1 : -1) * (Number(e.qty) || 0));
  }
  const head = headerOf(key);
  // รหัสที่ไม่ได้อยู่ทุกรุ่น ตัดสินจากของที่ใบนี้รับมาจริง — เหมือน shortAll
  const b = (bomRowsOf(head.pn, head.since, c => recv.has(pairKey(key, c))) || [])
    .find(r => r && pairKey(key, r.code) === want && (Number(r.usage) || 0) > 0);
  if (!b) return { left: null, why: 'ไม่มีรหัสนี้ในสูตรของใบนี้' };
  const need = round5((Number(b.usage) || 0) * (Number(head.order) || 0));
  const have = round5(Math.max(0, got));
  return { left: round5(Math.max(0, need - have)), need, have, unit: upTxt(b.unit), why: '' };
}

/**
 * ตัดคู่ PO+รหัสที่มีเรื่องขาดอยู่แล้วออก — ทุกที่มา (Delta แจ้ง · ไฟล์ PO · ตั้งเอง)
 * เจ้าของเคาะ 28 ก.ย. 2026: เรื่องที่ Delta แจ้งมาแล้วไม่ขึ้นซ้ำในการ์ดคำนวณ
 *
 * ⚠️ เรื่องที่ปิดแล้วก็กันด้วย ถ้ายอดที่คิดได้ตอนนี้เท่ากับยอดของเรื่องที่ปิด (เจ้าของเคาะ 6 ต.ค. 2026)
 *    ของที่ส่งมาแทนมักรับเข้าด้วย PO อื่น ยอดขาดของ PO เดิมจึงไม่หายไปไหน
 *    เดิมปิดเรื่องแล้วคู่นั้นโผล่ในการ์ดอีก แล้วถูกตั้งซ้ำทั้งที่ยอดเท่าเดิม
 *    (วัดจากชีตจริง 6 ต.ค.: เรื่องที่ตั้งช่วงเย็น 198 จาก 215 เรื่อง เป็นคู่ที่เคยปิดไปแล้ว)
 *    ยอดต่างจากเรื่องที่ปิด = ขาดเพิ่มจริง ยังขึ้นให้ตั้งเรื่องได้ · เรื่องที่ยกเลิกไม่กัน
 * ⚠️ entity = นิติบุคคลของจอ — นับเฉพาะเรื่องของนิติบุคคลนี้ (sameEntity) (codex รอบ 2 ข้อ 6)
 *    กุญแจ PO+รหัสไม่มีนิติบุคคล ถ้าส่งเรื่องทุกบริษัทเข้ามา เรื่องที่ผูกผิดบริษัทแล้วถูกยกเลิก
 *    (ตามข้อความของ poEntityProblem) จะไปกันแถว "ต้องตั้งเรื่อง" ของบริษัทที่ถูก ตั้งเรื่องใหม่ไม่ได้
 *    ไม่ส่ง entity = นับทุกเรื่องแบบเดิม (ผู้เรียกกรองมาเองแล้ว เช่น mrp.js)
 */
export function shortPending(rows, follows, { entity } = {}) {
  follows = mineOf(follows, entity);
  const busy = new Set();
  for (const f of follows || []) {
    if (!f || f.kind !== 'short' || f.voided) continue;
    const st = statusOf(f);
    if (st === 'open' || st === 'partial') busy.add(pairKey(f.po, f.code));
  }
  const settled = shortSettled(follows);
  return (rows || []).filter(r => !busy.has(pairKey(r.po, r.code)) && !settled(r.po, r.code, r.short));
}

/**
 * ยอดขาดของคู่ PO+รหัสนี้ "จบเรื่องแล้ว" ไหม — คืน (po, code, ยอดขาดตอนนี้) => boolean
 * จบ = ปิดเรื่องด้วยยอดเท่ายอดขาดตอนนี้ · หรือ ยกเลิกเรื่อง / ไม่ติดตาม แล้วยอดขาดยังไม่เกินที่หยุดไว้
 * ใช้ร่วมกันระหว่างการ์ด "ยังรับไม่ครบตาม BOM" (shortPending) กับแท็บ MRP (mrp.js)
 * ให้สองจอพูดตรงกัน (เจ้าของเคาะ 12 พ.ย. 2026) · ไม่กรองนิติบุคคลเอง — ผู้เรียกกรองมาก่อน
 */
export function shortSettled(follows) {
  const by = shortSettledBy(follows);
  return (po, code, short) => !!by(po, code, short);
}

/**
 * เหมือน shortSettled แต่บอกด้วยว่าจบเพราะเรื่องไหน — คืน (po, code, ยอดขาด) => { how, id } | null
 * how: 'cancel' / 'skip' = ยกเลิกเรื่อง / ไม่ติดตาม (ตรงกับคีย์ปุ่มกรองที่เรื่องนั้นอยู่) · 'done' = ปิดเรื่องตรงยอด
 * id = เรื่องที่ทำให้จบ — แท็บ MRP ใช้กระโดดไปแถวนั้นในแท็บ short (เจ้าของสั่ง 15 พ.ย. 2026)
 * ⚠️ เรื่องหยุดมาก่อน — ปุ่มกรองยกเลิกแล้ว / ไม่ติดตามแล้ว เป็นที่ที่เจ้าของขอให้ลิงก์ไป · ปิดตรงยอดใช้เมื่อไม่มีเรื่องหยุด
 */
export function shortSettledBy(follows) {
  const closed = new Map();
  for (const f of follows || []) {
    if (!f || f.kind !== 'short' || f.voided || statusOf(f) !== 'done') continue;
    const k = pairKey(f.po, f.code);
    if (!closed.has(k)) closed.set(k, []);
    closed.get(k).push(f);
  }
  // เกณฑ์ "ยอดเท่ากัน" เดียวกับ shortChecker — ต่างกันไม่เกินครึ่งของหลักทศนิยมที่สาม
  const sameAsClosed = (po, code, short) => (closed.get(pairKey(po, code)) || [])
    .find(f => { const q = round5(Number(f.qty) || 0); return q > 0 && Math.abs(q - (Number(short) || 0)) < 5e-4; });
  // ยกเลิก / ไม่ติดตาม (เจ้าของสั่ง 4 พ.ย. 2026) — กฎอยู่ที่ stopGate ใช้ร่วมกับ over
  const stillStopped = stopGate(follows, 'short');
  return (po, code, short) => {
    const st = stillStopped(po, code, short);
    if (st) return { how: stopMarkOf(st), id: st.id };
    const d = sameAsClosed(po, code, short);
    return d ? { how: 'done', id: d.id } : null;
  };
}

/**
 * ยอดเกินของคู่ PO+รหัสนี้ "จบเรื่องแล้ว" ไหม — คืน (po, code, ยอดเกินตอนนี้) => boolean
 * จบ = ยกเลิกเรื่อง / ไม่ติดตาม แล้วยอดเกินยังไม่มากกว่าที่หยุดไว้ (stopGate) · กฎเดียวกับการ์ด over (overPending)
 * ใช้ร่วมกับแท็บ MRP (เจ้าของสั่ง 14 พ.ย. 2026) · คืนครบแล้วไม่ต้องนับตรงนี้ — ส่งคืนหักยอดรับอยู่แล้ว Over หายเอง
 * ไม่กรองนิติบุคคลเอง — ผู้เรียกกรองมาก่อน
 */
export function overSettled(follows) {
  const gate = stopGate(follows, 'over');
  return (po, code, over) => !!gate(po, code, over);
}

/** เหมือน overSettled แต่บอกเรื่องที่ทำให้จบ — คืน (po, code, ยอดเกิน) => { how: 'cancel' | 'skip', id } | null (ดู shortSettledBy) */
export function overSettledBy(follows) {
  const gate = stopGate(follows, 'over');
  return (po, code, over) => { const f = gate(po, code, over); return f ? { how: stopMarkOf(f), id: f.id } : null; };
}

/**
 * เพดาน "ไม่ขึ้นอีก" ของคู่ที่หยุดตาม (ยกเลิกเรื่อง / ไม่ติดตาม) — คืน (po, code, ยอดที่คิดได้ตอนนี้) => เรื่องที่หยุดไว้ | null
 * ใช้ร่วมกันทั้ง short (shortPending) และ over (overPending) · ย้ายมาจาก shortPending (#146) พฤติกรรมเดิม
 * ⚠️ เพดาน = ยอดที่ยังค้างในเรื่องตอนกด (remainOf) ไม่ใช่ qty เต็ม (ผู้ตรวจ #146 รอบ 4)
 * ⚠️ เก็บรอบที่หยุดล่าสุดรอบเดียวต่อคู่ — กฎเดียวกับปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" (ผู้ตรวจ #146 รอบ 6)
 * ⚠️ คู่ที่มีเรื่องตั้งหลังเวลายกเลิก (กลับมาติดตาม / ตั้งเอง) = เพดานหมดอายุ (ผู้ตรวจ #146 รอบ 7)
 */
function stopGate(follows, kind) {
  const stopped = new Map(), liveAt = new Map();
  for (const f of follows || []) {
    if (!f || f.kind !== kind) continue;
    const k = pairKey(f.po, f.code);
    if (f.voided) {
      if (!stopMarkOf(f)) continue;
      const cur = stopped.get(k);
      if (!cur || txt(f.void_at) > txt(cur.void_at)) stopped.set(k, f);
      continue;
    }
    const c = txt(f.created_at);
    if (c > txt(liveAt.get(k) || '')) liveAt.set(k, c);
  }
  return (po, code, qty) => {
    const k = pairKey(po, code), f = stopped.get(k);
    if (!f) return null;
    if (txt(liveAt.get(k) || '') > txt(f.void_at)) return null;
    return (Number(qty) || 0) <= stopRemainOf(f) + 5e-4 ? f : null;
  };
}

/* ══════════ short: ยกเลิกเรื่อง / ไม่ติดตาม (เจ้าของสั่ง 4 พ.ย. 2026) ══════════
 * ของบางตัวขาดนิดเดียว ไม่คุ้มตาม — ปุ่ม "ยกเลิกเรื่อง" ที่เรื่องที่ตั้งแล้ว · ปุ่ม "ไม่ติดตาม" ที่การ์ด "ยังรับไม่ครบตาม BOM"
 * ทั้งสองเก็บเป็นเรื่อง short ที่ยกเลิกไว้ (voided) — ใช้ช่องที่มีอยู่ ไม่ต้องแก้ชีต / Apps Script
 * เหตุผลขึ้นต้นด้วยคำคงที่ไว้แยกว่ามาจากปุ่มไหน · ยกเลิกแบบอื่น (เช่น เรื่องซ้ำ) ไม่นับ
 * เจ้าของเคาะ: เดิมอยู่การ์ดเดียวกัน · ตั้งแต่ 28 พ.ย. 2026 แยกเป็นปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" · ยอดขาดเพิ่มขึ้น = กลับมาขึ้น
 *             นำเข้าไฟล์ Delta ซ้ำ = ไม่สร้างใหม่ ถ้ายอดในไฟล์เท่าตอนยกเลิก (matfollow.js)
 */
export const CANCEL_MARK = 'ยกเลิกเรื่อง';
export const SKIP_MARK = 'ไม่ติดตาม';
const MARK_SEP = ' — ';
/** 'cancel' | 'skip' | '' — เรื่องนี้ถูกหยุดตามด้วยปุ่มไหน */
export function stopMarkOf(f) {
  if (!f || !f.voided) return '';
  const s = txt(f.void_reason);
  if (s === CANCEL_MARK || s.startsWith(CANCEL_MARK + MARK_SEP)) return 'cancel';
  if (s === SKIP_MARK || s.startsWith(SKIP_MARK + MARK_SEP)) return 'skip';
  return '';
}
/**
 * เปิดกล่องคืนของกลับได้ไหม (ปุ่ม "กลับไปกล่องคืนของ" หน้ายอดคงคลัง · #227) — '' = ได้ · ไม่งั้นคืนข้อความแดงที่บอกทางออก
 * ระหว่างไปดูคงคลัง เครื่องอื่นอาจคืนครบ / ยกเลิก / ไม่ติดตาม ไปแล้ว หรือหัวจอสลับนิติบุคคล (ผู้ตรวจ #227 ข้อสังเกต 1 · 2 · 5)
 */
export function returnBackProblem(row, entity) {
  if (!row) return 'ไม่เจอเรื่องนี้แล้ว';
  if (txt(row.entity) !== txt(entity))
    return `เรื่องนี้เป็นของ ${txt(row.entity) || '(ไม่ระบุ)'} — เปลี่ยนนิติบุคคลที่หัวจอกลับเป็น ${txt(row.entity) || '(ไม่ระบุ)'} ก่อน`;
  const seg = k => FOLLOW_SEG.over.find(x => x.k === k).label;
  const mark = stopMarkOf(row);
  if (mark) return `เรื่องนี้ถูก${mark === 'skip' ? 'ตั้งไม่ติดตาม' : 'ยกเลิก'}ไปแล้ว — ดูได้ที่ปุ่มกรอง "${seg(mark)}"`;
  if (row.voided) return 'เรื่องนี้ถูกยกเลิกไปแล้ว';
  const st = statusOf(row);
  if (st !== 'open' && st !== 'partial') return `เรื่องนี้คืนครบแล้ว — ดูได้ที่ปุ่มกรอง "${seg('done')}"`;
  return '';
}
const stopReason = (mark, why) => txt(why) ? mark + MARK_SEP + txt(why) : mark;
/* ต้องพิมพ์เหตุผลจริงทุกครั้ง (เจ้าของสั่ง 25 พ.ย. 2026) — เคยเติมคำให้ก่อน แล้วพนักงานกดตกลงเลยไม่แก้
 * เจ้าของเลือกข้อ 2: มีตัวหนังสือไทยหรืออังกฤษอย่างน้อย 1 ตัว + ยาวอย่างน้อย 5 ตัวอักษรไม่นับช่องว่าง
 * กัน "-" "." "123" "ก" "ไม่" · เรื่องเก่าที่หยุดไว้โดยไม่มีเหตุผล stopMarkOf ยังอ่านได้เหมือนเดิม */
export const WHY_MIN = 5;
/** รูปเหตุผลขั้นต่ำ (มีตัวหนังสือ · ยาวพอ) — ใช้ทั้งเหตุผลที่คนพิมพ์และที่ระบบเขียนเอง */
function whyShape(why) {
  const s = txt(why);
  if (!s) return 'ต้องพิมพ์เหตุผลก่อนกดตกลง';
  if (!/[A-Za-zก-ฮ]/.test(s)) return 'เหตุผลต้องมีตัวหนังสือ — "-" "." หรือตัวเลขอย่างเดียวใช้ไม่ได้';
  if (s.replace(/\s/g, '').length < WHY_MIN) return `เหตุผลสั้นเกินไป — พิมพ์อย่างน้อย ${WHY_MIN} ตัวอักษร`;
  return '';
}
/** '' = เหตุผลที่คนพิมพ์ใช้ได้ · ไม่งั้นคืนข้อความบอกว่าทำไมไม่ผ่าน (จอใช้ถามซ้ำ)
 *  ⚠️ คำนำหน้าลดยอด (DROP_WHY / DROP_WHY_SHORT) เป็นของระบบเท่านั้น — dropToOf อ่าน N จากข้อความนี้เป็นเพดาน "ไม่ขึ้นอีก"
 *     คนพิมพ์เองแล้วเพดานเพี้ยนตามเลขที่พิมพ์ (codex R2-1 · เกณฑ์ 5.6) · ตัวลดยอดของระบบผ่าน cancelStop(…, sys = true) */
export function stopWhyProblem(why) {
  const bad = whyShape(why);
  if (bad) return bad;
  const s = txt(why);
  if (s.startsWith(DROP_WHY_SHORT) || s.startsWith(DROP_WHY)) {
    return `ข้อความที่ขึ้นต้นด้วย "${DROP_WHY_SHORT}" / "${DROP_WHY}" ระบบใช้จดการลดยอดเอง — พิมพ์เหตุผลด้วยคำของตัวเอง`
      + ' · ถ้ายอดค้างไม่ตรงกับที่ขาด/เกินจริง ใช้ปุ่มแดง "ลดยอดเรื่อง…" ในแถวนั้น';
  }
  return '';
}
/* ปุ่ม "ไม่ติดตาม" ไม่ถามเหตุผล (เจ้าของสั่ง 28 พ.ย. 2026) — ปุ่มนี้มีไว้เคลียร์ยอดน้อยอย่างเดียว เหตุผลมีแค่ข้อเดียว
 * บังคับพิมพ์ทุกครั้งไม่ได้อะไรเพิ่ม แต่ทำให้งานสะดุด · ระบบจดให้เป็น "ไม่ติดตาม — ยอดน้อย"
 * ยอดที่หยุด (ขาด / เกิน ณ ตอนกด) อยู่ในปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" ข้างเหตุผลอยู่แล้ว คนตรวจเห็นว่าน้อยจริงไหม
 * ปุ่ม "ยกเลิกเรื่อง" ยังต้องพิมพ์เหตุผลเหมือนเดิม (เหตุผลมีได้หลายแบบ) */
export const SKIP_WHY = 'ยอดน้อย';
function needWhy(why) {
  const bad = stopWhyProblem(why);
  if (bad) throw new Error(bad);
}
/** เหตุผลที่คนพิมพ์ โดยไม่มีคำนำหน้าของปุ่ม — จอแสดงชื่อปุ่มเป็นป้ายแยกอยู่แล้ว (หน้า short / over 21 พ.ย. 2026) */
export function stopWhy(f) {
  const s = txt(f && f.void_reason);
  for (const m of [CANCEL_MARK, SKIP_MARK]) {
    if (s === m) return '';
    if (s.startsWith(m + MARK_SEP)) return s.slice((m + MARK_SEP).length);
  }
  return s;
}

/**
 * หลักฐานของแถวในปุ่มกรอง "ยกเลิก / ไม่ติดตาม" — ตาม BOM · รับเข้าแล้ว · ขาด ณ ตอนหยุด
 * ให้คนดูเห็นว่าขาดน้อยจริงจึงหยุดตาม (เจ้าของสั่ง 24 พ.ย. 2026)
 *
 * ขาด = ยอดค้างตอนหยุด (stopRemainOf — ลดยอดแล้ว = N) · รับเข้า = ตาม BOM − ขาด (ยอดขาดคิดจาก need − have ตรง ๆ)
 * ⚠️ ห้ามใช้ recv_qty ตรง ๆ — แช่ไว้ตอนตั้งเรื่อง ไม่นับของที่กด "มาแล้ว" ทีหลัง
 *    และเรื่องที่กลับมาติดตามแล้วตั้งใหม่ก๊อป recv_qty ของรอบแรกมา แต่ qty เป็นยอดค้างของรอบแรก → บวกลบไม่ลง
 * ไม่รู้ยอดตาม BOM (เรื่องเก่าจากไฟล์ PO · ตั้งเอง) = bom / recv เป็น null ให้จอขึ้น —
 */
export function stopEvidence(row) {
  // ยอดเดียวกับที่ "กลับมาติดตาม" ตั้งจริง — เรื่องที่ปิดด้วยการลดยอด = N (ขาดจริงตอนลดยอด) ไม่ใช่ยอดค้างเดิม
  const short = stopRemainOf(row);
  const b = row ? row.bom_qty : null;
  if (b == null || b === '' || !isFinite(Number(b))) return { bom: null, recv: null, short };
  const bom = round5(Number(b));
  return { bom, recv: round5(Math.max(0, bom - short)), short };
}

/**
 * หลักฐานแบบเดียวกันของ over — ตาม BOM · รับเข้า · คืนไปแล้ว · เกิน
 * อ่านจากสมุดคลังสด ๆ ผ่านแถว overAll ของคู่ PO+รหัสนั้น (เจ้าของเลือก 25 พ.ย. 2026)
 *
 * calc = แถวของ overAll ({ recv, sentBack, bom_qty, over, why }) ของคู่นี้ · null = สมุดไม่มีรับเข้าของคู่นี้
 * เกิน = รับเข้า − คืนไปแล้ว − ตาม BOM ตัวเดียวกับที่ overAll คิด → บวกลบลงเสมอ
 * stopAt = ยอดค้างตอนหยุด (remainOf) ไว้ให้จอบอก "ตอนหยุด X" เมื่อสมุดขยับไปแล้ว (เช่น คืนเพิ่มหลังหยุด)
 *
 * ⚠️ ห้ามกลับไปคิดจาก bom_qty / recv_qty ที่แช่ไว้ในเรื่อง — สองช่องนี้มาจากคนละแหล่งได้
 *    (นำเข้าไฟล์ MAT'L FOLLOWING ของ Delta ทับ qty / recv_qty แต่ไม่แตะ bom_qty — planMatFollow)
 *    แล้ว "คืนไปแล้ว" ที่คิดจากเศษจะโผล่ทั้งที่ไม่เคยคืน (ผู้ตรวจ #190 รอบ 2–3)
 * คิดยอดตาม BOM ไม่ได้ (why) = bom / over เป็น null แต่ยังโชว์รับเข้า / คืนจากสมุดได้
 */
/**
 * หลักฐานของ "ยอดที่ตั้งเรื่อง" ของเรื่อง over ในปุ่มกรอง "รอคืน" (ผู้ตรวจ #197)
 * คืน { from: 'bom' | 'delta', recv, base } เฉพาะเมื่อการลบลงตัวกับ qty จริง — ไม่ลงตัว = null (ไม่โชว์)
 *   bom   = รับมา − ตามสูตร (เรื่องที่ระบบตั้ง)   · delta = ส่งจริง − สั่ง (เรื่องจากไฟล์ MAT'L FOLLOWING)
 * ⚠️ ห้ามโชว์การลบโดยไม่เช็ก — recv_qty ที่แช่ไว้เป็นยอดก่อนหักของที่คืนไปแล้ว · เรื่องที่กลับมาติดตามได้ qty เป็นยอดค้าง
 *    · ไฟล์ Delta ทับ qty / recv_qty แต่ไม่แตะ bom_qty (กับดักเดียวกับ overStopEvidence · ผู้ตรวจ #146 #190)
 *    การลบที่ผลไม่ตรงกับช่องข้าง ๆ แย่กว่าไม่โชว์ เพราะคนจะเชื่อว่าช่องยอดผิด
 */
export function overSetEvidence(f) {
  if (!f) return null;
  const num = v => (v == null || v === '' || !isFinite(Number(v)) ? null : round5(Number(v)));
  const q = round5(Number(f.qty) || 0), recv = num(f.recv_qty), bom = num(f.bom_qty), order = num(f.order_qty);
  if (!(q > 0) || recv == null) return null;
  if (bom != null && Math.abs(round5(recv - bom) - q) < 5e-4) return { from: 'bom', recv, base: bom };
  if (order != null && Math.abs(round5(recv - order) - q) < 5e-4) return { from: 'delta', recv, base: order };
  return null;
}

export function overStopEvidence(row, calc) {
  const stopAt = remainOf(row);
  if (!calc) return { bom: null, recv: null, back: null, over: null, stopAt, moved: true };
  const recv = round5(Number(calc.recv) || 0), back = round5(Number(calc.sentBack) || 0);
  if (calc.why || calc.bom_qty == null || calc.over == null) return { bom: null, recv, back, over: null, stopAt, moved: true };
  const over = round5(Number(calc.over));
  // moved = ยอดเกินตอนนี้ไม่เท่าตอนหยุด → จอบอก "ตอนหยุด X" ด้วย (ปุ่มกลับมาติดตามตั้งเรื่องด้วยยอดตอนหยุด)
  return { bom: round5(Number(calc.bom_qty)), recv, back, over, stopAt, moved: Math.abs(over - stopAt) >= 1e-4 };
}

/** ที่มาของเรื่อง — บรรทัดเล็กใต้ "ตั้งเรื่อง" ในไทม์ไลน์ (storyLog) */
export const SOURCE_LABEL = { file: 'จากไฟล์ PO', delta: 'จากไฟล์ Delta', auto: 'จากยอดที่ระบบคำนวณ', manual: 'คีย์เอง' };

/**
 * ไทม์ไลน์ทั้งเรื่องของคู่ PO + รหัส — ปุ่ม ? ในปุ่มกรอง "ยกเลิกแล้ว / ไม่ติดตามแล้ว" ของ short และ over (เจ้าของขอ 8 ธ.ค. 2026)
 * เหตุผลที่พนักงานพิมพ์ไว้สั้นจนอ่านไม่ออกว่าทำไมยกเลิก — เจ้าของอยากเห็น log ทั้งเรื่องเป็นหลักฐาน
 * แทนตัวหนังสือเล็ก ๆ บนแถว (คนไม่ถนัดคอมอ่านไม่ได้)
 *
 * รวมสองแหล่ง เรียงตามเวลาที่เกิดจริงในระบบ:
 *   สมุดคลัง — รับเข้า / ส่งคืนของคู่นี้ทุกใบ (รวมที่ยกเลิกแล้ว: ลงตอนสร้าง แล้วลงอีกแถวตอนยกเลิก พร้อมเหตุผล)
 *   เรื่อง   — ตั้งเรื่อง · กลับมาติดตาม · ปิดเรื่อง · ยกเลิกเรื่อง / ไม่ติดตาม ทุกรอบของคู่นี้
 * กรอง entity ตรง ๆ (A3) · ไม่นับจ่ายออก (ไม่เข้าสูตรขาด / เกิน)
 * ⚠️ เวลาใช้ created_at ไม่ใช่ at — at ของใบรับเข้าคีย์ย้อนวันได้ แต่ void_at / created_at ของเรื่องเป็นเวลาจริงตอนกด
 *    เรียงปนกันแล้วลำดับเหตุการณ์จะสลับ
 * ⚠️ "ไม่ติดตาม" ตั้งเรื่องแล้วยกเลิกทันทีในก้าวเดียว (skipOver / skipShort) — ไม่ลงแถวตั้งเรื่องให้ซ้ำ
 *
 * bom = ยอดตามสูตรของคู่นี้ตอนนี้ (null = ไม่รู้)
 * คืน [{ at, act, qty, by, why, note, sid, net, bom, diff }]
 *   act: 'recv' 'void-recv' 'back' 'void-back' | 'set' 'restart' 'done' 'cancel' 'skip' 'void'
 *   qty บวกเสมอ (act บอกทิศ) · แถวเรื่องใช้ยอดของเรื่อง (ตั้ง = qty · หยุด = ยอดค้างตอนหยุด · ปิด = done_qty)
 *   net  = รับเข้าสุทธิ (รับ − คืน) หลังแถวนี้ — แถวสุดท้ายเท่ากับที่ overAll คิดได้ตอนนี้
 *          (short: shortAll นับติดลบเป็น 0 แต่ไทม์ไลน์ไม่ตัด — เกิดได้แค่ยกเลิกรับเข้าหลังคืนของ · เจ้าของให้ปล่อย 9 ธ.ค. 2026)
 *   bom  = ยอดตามสูตร ซ้ำทุกแถว — จอวางเป็นคอลัมน์ข้างรับเข้ารวม ให้เทียบได้ทีละบรรทัด (เจ้าของสั่ง 8 ธ.ค. 2026:
 *          เดิมอยู่บนหัวหน้าต่างที่เดียว คนไม่เห็น แล้วยอดติดลบหลังยกเลิกรับเข้าอ่านไม่ออก)
 *   diff = net − bom หลังแถวนี้ · บวก = เกิน · ลบ = ขาด (ทั้ง short และ over ใช้ตัวเดียวกัน) · null = ไม่รู้ bom
 *   sid  = เลขเรื่อง (แถวเรื่องเท่านั้น) ให้จอไฮไลต์แถวที่หยุดของเรื่องที่เปิดดู
 */
export function storyLog(follows, entries, { kind, entity, po, code, bom = null } = {}) {
  if (!txt(entity) || (kind !== 'short' && kind !== 'over')) return [];
  const k = pairKey(po, code), ev = [];
  for (const e of entries || []) {
    if (!e || e.entity !== entity || (e.kind !== 'receive' && e.kind !== 'sendback') || pairKey(e.doc_ref, e.material_code) !== k) continue;
    const q = round5(Number(e.qty) || 0), recv = e.kind === 'receive';
    ev.push({ at: txt(e.created_at) || txt(e.at), act: recv ? 'recv' : 'back', qty: q, d: recv ? q : -q,
              by: txt(e.person), why: '', note: txt(e.note), sid: '' });
    if (e.voided) ev.push({ at: txt(e.void_at), act: recv ? 'void-recv' : 'void-back', qty: q, d: recv ? -q : q,
                            by: txt(e.void_by), why: txt(e.void_reason), note: '', sid: '' });
  }
  const mine = (follows || []).filter(f => f && f.kind === kind && f.entity === entity && pairKey(f.po, f.code) === k);
  for (const f of mine) {
    const mark = stopMarkOf(f), at = txt(f.created_at);
    if (mark !== 'skip') {
      // เรื่องที่ปุ่มลดยอดตั้งให้ = ตั้งเรื่องใหม่ ไม่ใช่กลับมาติดตาม แม้จะมีเรื่องที่หยุดไว้ก่อนหน้า
      const back = txt(f.note) !== DROP_NEW_NOTE && mine.some(p => p !== f && stopMarkOf(p) && txt(p.void_at) && txt(p.void_at) <= at);
      ev.push({ at, act: back ? 'restart' : 'set', qty: round5(Number(f.qty) || 0), d: 0, by: txt(f.created_by),
                why: '', note: txt(f.note) === DROP_NEW_NOTE ? DROP_NEW_NOTE : SOURCE_LABEL[txt(f.source)] || '', sid: f.id });
    }
    if (f.done && txt(f.done_at)) ev.push({ at: txt(f.done_at), act: 'done', qty: round5(Number(f.done_qty) || 0), d: 0,
                                           by: txt(f.done_by), why: '', note: '', sid: f.id });
    if (f.voided) ev.push({ at: txt(f.void_at), act: mark || 'void', qty: remainOf(f), d: 0, by: txt(f.void_by),
                            why: mark ? stopWhy(f) : txt(f.void_reason), note: '', sid: f.id });
  }
  ev.forEach((x, i) => { x.i = i; });
  ev.sort((a, b) => a.at.localeCompare(b.at) || a.i - b.i);
  const b = bom == null || bom === '' || !isFinite(Number(bom)) ? null : round5(Number(bom));
  let net = 0;
  return ev.map(({ d, i, ...x }) => {
    net = round5(net + d);
    return { ...x, net, bom: b, diff: b == null ? null : round5(net - b) };
  });
}

/**
 * ยอดตาม BOM ของเรื่อง short ในหน้าต่างไทม์ไลน์ (ผู้ตรวจ #243 ข้อ 2) — live = ยอดที่คิดได้ตอนนี้ (null = คิดไม่ได้)
 * ใช้ bom_qty ที่แช่ไว้ในเรื่องก่อน = ตัวเดียวกับคอลัมน์ "ยอดตาม BOM" บนแถวที่กด ? (stopEvidence) · ไม่มีค่อยใช้ live
 * (over ใช้ live ตรง ๆ อยู่แล้ว = ตัวเดียวกับแถว overStopEvidence)
 */
export function storyBom(story, live) {
  const num = v => (v == null || v === '' || !isFinite(Number(v)) ? null : round5(Number(v)));
  const kept = num(story && story.bom_qty);
  return kept != null ? kept : num(live);
}

/**
 * คำเตือนก่อน "ยกเลิกเรื่อง" — คืน '' ถ้าไม่ต้องเตือน (เจ้าของเลือกแบบ ก 4 พ.ย. 2026 · ผู้ตรวจ #146 รอบ 5)
 * เพดาน "ไม่ขึ้นอีก" = ยอดที่ค้างในเรื่องตอนกด · ถ้าระบบคิดได้ว่าขาดไม่เท่านั้น (เช่น คีย์รับเข้าที่หน้ารับเข้า
 * แต่ไม่ได้กด "มาแล้ว") เพดานจะไม่ใช่เลขที่คนกดเห็นว่าขาดจริง — บอกให้กด "มาแล้ว" ก่อน
 * calc = ยอดขาดที่ระบบคิดได้ (null = คิดไม่ได้ ไม่เตือน)
 */
export function cancelShortWarn(row, calc) {
  if (!row || calc == null || !isFinite(Number(calc))) return '';
  const remain = remainOf(row), c = round5(Number(calc));
  if (Math.abs(remain - c) < 5e-4) return '';
  return `เรื่องนี้ยังค้าง ${remain} แต่ระบบคิดได้ว่าขาดจริง ${c}\n`
    + `ยกเลิกแล้วจะไม่ขึ้นในการ์ด "ยังรับไม่ครบตาม BOM" อีก จนกว่ายอดขาดจะเกิน ${remain} (ยอดที่ค้างในเรื่อง)`
    + (c <= 0 ? `\n\nระบบคิดได้ว่ารับครบแล้ว — กด "มาแล้ว" ปิดเรื่องได้เลย ไม่ต้องยกเลิก`
      : c < remain ? `\n\nถ้าของมาแล้วบางส่วน ให้กด "มาแล้ว" ใส่ยอดที่มาก่อน (ค้างจะเหลือ ${c}) แล้วค่อยยกเลิก` : '');
}

/** ยกเลิกเรื่อง short ที่ตั้งแล้ว — ไม่ลบ (B1) · ต้องมีชื่อคนกด */
export function cancelShort(row, opts = {}) { return cancelStop(row, 'short', opts); }
/** ยกเลิกเรื่อง over ที่ตั้งแล้ว — กติกาเดียวกับ short (เจ้าของสั่ง 5 พ.ย. 2026) */
export function cancelOver(row, opts = {}) { return cancelStop(row, 'over', opts); }
/* sys = เหตุผลที่ระบบเขียนเอง (overDropFix / shortDropFix) — ตรวจแค่รูป ไม่กันคำนำหน้าลดยอด
 * ⚠️ ต้องเป็นพารามิเตอร์ตัวที่สี่แยกจาก opts เสมอ · cancelShort / cancelOver ส่งแค่ opts
 *    ถ้าอ่านจาก opts จอส่ง { sys: true } มาแล้วข้ามด่านเหตุผลของคนได้ (เกณฑ์ 5.6) */
function cancelStop(row, kind, { by = '', why = '' } = {}, sys = false) {
  if (!row || row.kind !== kind) throw new Error(`ใช้ได้กับเรื่อง ${kind} เท่านั้น`);
  if (row.voided) throw new Error('เรื่องนี้ถูกยกเลิกไปแล้ว');
  if (statusOf(row) === 'done') throw new Error(kind === 'over' ? 'เรื่องนี้คืนครบแล้ว — ไม่ต้องยกเลิก' : 'เรื่องนี้ปิดไปแล้ว — ไม่ต้องยกเลิก');
  /* ⚠️ แถวที่ยังไม่มี entity ขึ้นในตาราง short ของทุกนิติบุคคล (ดู sameEntity) ยกเลิกแล้วจะหายจากทุกจอ
   *    แต่ยังกดทับการ์ด "ยังรับไม่ครบตาม BOM" อยู่ (pairKey ไม่มี entity) และปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว"
   *    ซึ่งกรองตาม entity ตรง ๆ (A3) จะไม่แสดงให้ กดกลับมาติดตามไม่ได้ → กันที่ทางเข้า (ผู้ตรวจ #146 รอบ 1 ข้อ 1) */
  if (!txt(row.entity)) throw new Error('เรื่องนี้ยังไม่รู้ว่าเป็นของนิติบุคคลไหน — เลือกนิติบุคคลที่หัวจอ '
    + 'แล้วกดปุ่ม "เป็นของ" ในการ์ด "ยังไม่รู้ว่าเป็นของนิติบุคคลไหน" ที่หัวแท็บก่อน แล้วค่อยยกเลิก (INVARIANTS A3)');
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครยกเลิก');
  if (sys === true) { const bad = whyShape(why); if (bad) throw new Error(bad); }
  else needWhy(why);
  return voidFollow(row, { by, reason: stopReason(CANCEL_MARK, why) });
}

/** over: ไม่ติดตามแถวที่ระบบคิดได้ (ยังไม่มีเรื่อง) — ตั้งเรื่องด้วย fromOverRow แล้วยกเลิกทันที เก็บยอดเกิน ณ ตอนกดไว้เทียบ */
export function skipOver(calcRow, { entity, person = '', unit = '', date = '', at = '', follows = null } = {}) {
  if (!txt(person)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครตัดสินใจไม่ติดตาม');
  const rec = fromOverRow(calcRow, { entity, person, unit, date, at, follows });
  return voidFollow(rec, { by: person, reason: stopReason(SKIP_MARK, SKIP_WHY) });
}

/** over: คำเตือนก่อน "ยกเลิกเรื่อง" — ยอดค้างในเรื่องไม่ตรงกับยอดเกินที่ระบบคิดได้ · calc null = คิดไม่ได้ ไม่เตือน
 *  ⚠️ ห้ามชวนกด "คืนแล้ว" แบบ short ชวนกด "มาแล้ว" — คืนแล้วตัดสต็อกจริง ถ้ายอดเกินลดเพราะคืนไปทางอื่นแล้วจะตัดซ้ำ */
export function cancelOverWarn(row, calc, back = null) {
  if (!row || calc == null || !isFinite(Number(calc))) return '';
  const remain = remainOf(row), c = round5(Number(calc));
  if (Math.abs(remain - c) < 5e-4) return '';
  return `เรื่องนี้ยังค้าง ${remain} แต่ระบบคิดได้ว่าเกินจริง ${overTxt(c, back)}\n`
    + `ยกเลิกแล้วจะไม่ขึ้นในการ์ด "ของเกินที่ระบบคำนวณได้" อีก จนกว่ายอดเกินจะเกิน ${remain} (ยอดที่ค้างในเรื่อง)`;
}

/** ไม่ติดตามแถวที่ระบบคิดได้ (ยังไม่มีเรื่อง) — ตั้งเรื่องแล้วยกเลิกทันที เก็บยอดขาด ณ ตอนกดไว้เทียบ */
export function skipShort(calcRow, { entity, person = '', unit = '', date = '', at = '', follows = null } = {}) {
  if (!txt(person)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครตัดสินใจไม่ติดตาม');
  const rec = fromShortRow(calcRow, { entity, person, unit, date, at, follows });
  return voidFollow(rec, { by: person, reason: stopReason(SKIP_MARK, SKIP_WHY) });
}

/**
 * ปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" — เรื่อง short ที่หยุดด้วยสองปุ่มนี้ ของนิติบุคคลนี้ ใหม่สุดก่อน
 * คืน [{ s, mark }] · ซ่อนคู่ที่กด "กลับมาติดตาม" แล้ว (มีเรื่อง short ที่ไม่ยกเลิกของคู่นั้น ตั้งหลังเวลายกเลิก)
 * คู่ PO+รหัสละแถวเดียว = รอบที่หยุดไว้ล่าสุด (รอบเก่ายังอยู่ในฐานข้อมูลเป็นประวัติ ไม่ได้ลบ · B1)
 */
export function stoppedShorts(follows, opts = {}) { return stoppedOf(follows, 'short', opts); }

/**
 * ตัดรายการให้เหลือ max แถวตอนแสดง แต่แถวที่ keep(แถว) = true ต้องขึ้นเสมอ — อยู่เลยเพดาน = ต่อท้าย
 * ใช้กับแถวที่กดมาจากป้าย "จบเรื่องแล้ว" ในแท็บ MRP ให้ไปถึงแถวนั้นได้ทุกครั้ง (เจ้าของสั่ง 15 พ.ย. 2026)
 */
export function sliceKeep(rows, max, keep) {
  const all = rows || [], out = all.slice(0, max);
  if (!keep || out.some(keep)) return out;
  const hit = all.slice(max).find(keep);
  return hit ? [...out, hit] : out;
}
/** ปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" ของ over — กติกาเดียวกับ short */
export function stoppedOvers(follows, opts = {}) { return stoppedOf(follows, 'over', opts); }
function stoppedOf(follows, kind, { entity } = {}) {
  if (!txt(entity)) return [];
  const live = (follows || []).filter(f => f && f.kind === kind && !f.voided && f.entity === entity);
  const rows = (follows || [])
    .filter(f => f && f.kind === kind && f.entity === entity && stopMarkOf(f))
    .filter(f => !live.some(l => pairKey(l.po, l.code) === pairKey(f.po, f.code)
                                 && txt(l.created_at) > txt(f.void_at)));
  /* ⚠️ คู่เดียวกันหยุดไว้หลายรอบ (หยุด → กลับมา → หยุดอีก) = เก็บรอบล่าสุดรอบเดียว
   *    รอบเก่าถือยอดค้าง "ของตอนนั้น" ซึ่งยังไม่หักของที่รอบหลังกด "มาแล้ว" รับเข้าคลังไปแล้ว
   *    กด "กลับมาติดตาม" ที่รอบเก่าแล้วยอดนั้นถูกนับใหม่ = คงคลังเกินจริง (ผู้ตรวจ #146 รอบ 3 ข้อ 1) */
  const newest = new Map();
  for (const f of rows) {
    const k = pairKey(f.po, f.code), cur = newest.get(k);
    if (!cur || txt(f.void_at) > txt(cur.void_at)) newest.set(k, f);
  }
  return [...newest.values()]
    .sort((a, b) => txt(b.void_at).localeCompare(txt(a.void_at)))
    .map(s => ({ s, mark: stopMarkOf(s) }));   // mark = คีย์ปุ่มกรอง (cancel / skip) · จอแยกปุ่มจาก mark หลังเลือกรอบล่าสุดแล้ว
}

/** over: กลับมาติดตาม — ตั้งเรื่อง over ใหม่ด้วยยอดที่ยังค้าง (ของเดิมยังยกเลิกอยู่ เป็นประวัติ) · ยอดที่คืนไปแล้วไม่นับซ้ำ */
export function restartOver(rec, { by = '', date = '', at = '', follows = null } = {}) {
  if (!rec || rec.kind !== 'over' || !stopMarkOf(rec)) throw new Error('ใช้ได้กับเรื่อง over ที่ยกเลิก / ไม่ติดตามไว้เท่านั้น');
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน');
  if (dropToOf(rec) === 0) throw new Error('เรื่องนี้ปิดไปตอนยอดเกินจริงเหลือ 0 — ถ้าตอนนี้เกินขึ้นมาใหม่ จะขึ้นที่ปุ่มกรอง "ต้องตั้งเรื่อง" เอง');
  if (!(stopRemainOf(rec) > 0)) throw new Error('เรื่องนี้ไม่มียอดค้าง — ตั้งเรื่องใหม่จากการ์ด "ของเกินที่ระบบคำนวณได้"');
  if (follows && openPairFor(follows, 'over', rec.entity, rec.po, rec.code)) {
    throw new Error(`PO ${txt(rec.po)} · ${txt(rec.code)} มีเรื่องคืนเปิดอยู่แล้ว`);
  }
  return makeFollow({
    kind: 'over', entity: rec.entity, source: txt(rec.source) || 'manual',
    code: rec.code, po: rec.po, part_no: rec.part_no, unit: rec.unit, qty: stopRemainOf(rec),
    order_qty: rec.order_qty, bom_qty: rec.bom_qty, recv_qty: rec.recv_qty,
    note: splitNoteTrace(rec.note).base, by, now: at, date
  });
}

/** กลับมาติดตาม — ตั้งเรื่อง short ใหม่จากเรื่องที่หยุดไว้ (ของเดิมยังยกเลิกอยู่ เป็นประวัติ) */
export function restartShort(rec, { by = '', date = '', at = '', follows = null } = {}) {
  if (!rec || rec.kind !== 'short' || !stopMarkOf(rec)) throw new Error('ใช้ได้กับเรื่อง short ที่ยกเลิก / ไม่ติดตามไว้เท่านั้น');
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน');
  if (dropToOf(rec) === 0) throw new Error('เรื่องนี้ปิดไปตอนยอดขาดจริงเหลือ 0 — ถ้าตอนนี้ขาดขึ้นมาใหม่ จะขึ้นที่ปุ่มกรอง "ต้องตั้งเรื่อง" เอง');
  // ⚠️ ยอดที่ยังค้าง ไม่ใช่ qty เต็มของเรื่องเดิม — makeFollow ตั้ง done_qty เป็น 0 และล้าง receive_entry_id
  //    ถ้าส่ง qty เต็มไป ยอดที่กด "มาแล้ว" รับเข้าคลังไปแล้วจะถูกนับใหม่ได้อีก = คงคลังเกินจริง (ผู้ตรวจ #146 รอบ 2 ข้อ 1)
  // G3 — แผง "เพิ่มเรื่องเอง" ถูกตัดแล้ว (เจ้าของสั่ง 8 ธ.ค. 2026) ห้ามชี้ไปที่นั่น · ชี้ปุ่ม/แท็บที่มีบนจอจริง
  // เช็กด้วยยอดเดียวกับที่จะตั้งจริง (stopRemainOf) — เรื่องที่ลดยอดหลังมาแล้วบางส่วน remainOf อาจเป็น 0 ทั้งที่ N > 0 (Tess #246 ข้อ 1)
  if (!(stopRemainOf(rec) > 0)) throw new Error('เรื่องนี้ไม่มียอดค้าง (ไม่ได้บอกจำนวน หรือของมาครบแล้ว) จึงกลับมาติดตามไม่ได้ — '
    + 'ถ้ายังขาดจริง ดูปุ่ม "ต้องตั้งเรื่อง" หรือนำเข้าที่แท็บ "นำเข้าใบแจ้งของ Delta"');
  if (follows && openPairFor(follows, 'short', rec.entity, rec.po, rec.code)) {
    throw new Error(`PO ${txt(rec.po)} · ${txt(rec.code)} มีเรื่อง short เปิดอยู่แล้ว`);
  }
  return makeFollow({
    kind: 'short', type: txt(rec.type) || 'ขาด', entity: rec.entity, source: txt(rec.source) || 'manual',
    // เรื่องที่ปิดด้วยการลดยอด = ยอดที่ขาดจริงตอนลดยอด (N) ไม่ใช่ยอดค้างเดิม (X) — กฎเดียวกับ restartOver
    code: rec.code, po: rec.po, part_no: rec.part_no, unit: rec.unit, qty: stopRemainOf(rec), eta: rec.eta,
    order_qty: rec.order_qty, bom_qty: rec.bom_qty, recv_qty: rec.recv_qty,
    note: splitNoteTrace(rec.note).base, by, now: at, date
  });
}

/**
 * ยอดขาดที่ระบบคิดได้ของเรื่องนี้ — เทียบกับยอดที่ยังค้างของเรื่อง (remainOf = ยอดที่ตั้งเรื่อง − ยอดที่มาแล้ว)
 * calcRows = shortAll(..., { all: true }) · คืน { calc, why, same }
 *   calc = ยอดขาดที่คิดได้ตอนนี้ (0 = รับครบตามสูตรแล้ว) · null = คิดไม่ได้ ดู why
 *   same = ยอดที่ยังค้างของเรื่องตรงกับยอดขาดที่คิดได้ (ต่างกันไม่เกินครึ่งของหลักทศนิยมที่สาม)
 *          null = เรื่องนี้ไม่ได้แจ้งจำนวนมา จึงไม่มียอดให้เทียบ — คนละเรื่องกับ "แจ้งมาแล้วไม่ตรง"
 */
export function shortChecker(calcRows) {
  // ทำดัชนีครั้งเดียว — ตารางเรื่องเรียกทุกแถว ไล่ calcRows ทั้งก้อนทุกครั้งช้าสามเท่า (ผู้ตรวจ #115 ข้อ 1)
  const pair = new Map(), whyOf = new Map(), pos = new Set();
  for (const r of calcRows || []) {
    if (r.why) { whyOf.set(r.po, r.why); continue; }
    pos.add(r.po);
    pair.set(pairKey(r.po, r.code), r.short);
  }
  // ⚠️ same: null ทุกกิ่งที่ไม่มียอดให้เทียบ — ไม่ใช่ false ซึ่งแปลว่า "แจ้งมาแล้วไม่ตรง" (ผู้ตรวจ #115 ข้อ 3)
  return follow => {
    const po = txt(follow && follow.po);
    if (!po) return { calc: null, why: 'เรื่องนี้ไม่มีเลข PO', same: null };
    if (whyOf.has(po)) return { calc: null, why: whyOf.get(po), same: null };
    const k = pairKey(po, follow.code);
    if (!pair.has(k)) {
      return { calc: null, why: pos.has(po) ? 'ไม่มีรหัสนี้ในสูตรของใบนี้' : 'ยังไม่มีการรับเข้าของใบนี้ในระบบ', same: null };
    }
    const calc = pair.get(k), q = Number(follow.qty) || 0;
    /* ⚠️ เรื่องประเภท "รอส่ง" (และแถวที่แกะจากไฟล์ PO แล้วอ่านจำนวนไม่ออก) มี qty = 0 โดยการออกแบบ —
     *    ช่อง "ยอดที่ตั้งเรื่อง" ของแถวพวกนั้นเป็น — อยู่แล้ว ไม่มียอดให้เทียบ จึงห้ามตอบ same: false
     *    เพราะจอจะขึ้นป้าย "ต่าง" ทั้งที่ไม่มีอะไรให้ทำต่อ แล้วคนจะเลิกเชื่อป้ายนี้ทั้งคอลัมน์ (G3) */
    if (!(q > 0)) return { calc, why: '', same: null };
    /* เทียบกับยอดที่ยังค้าง ไม่ใช่ยอดที่ตั้งเรื่อง — มาแล้วบางส่วน การรับเข้าก็ลดยอดที่ระบบคิดได้ลงเท่ากัน
     *    เทียบกับ qty ทำให้ทุกแถวที่มาบางส่วนขึ้น "ต่าง" ทั้งที่ตรงกันอยู่ (เจอตอนทำหน้ารอส่ง 25 พ.ย. 2026)
     *    ตอนตั้งเรื่อง done_qty = 0 ยอดค้าง = qty จึงได้ผลเท่าเดิม */
    return { calc, why: '', same: Math.abs(remainOf(follow) - calc) < 5e-4 };
  };
}
export const shortCheckOf = (follow, calcRows) => shortChecker(calcRows)(follow);

/**
 * ทำไม "ค้าง" ในเรื่องถึงไม่ตรงกับ "ระบบคิดได้" — คืนบรรทัดหลักฐานให้จอโชว์ใต้ป้าย "ต่าง" (เจ้าของขอ 25 พ.ย. 2026)
 * เดิมต้องเปิดชีตไล่เทียบ BOM / PO / รับเข้าเองทีละตัว ใช้เวลาเป็นวัน
 *
 * เกณฑ์ "ต่าง" ตรงกับ shortChecker — เทียบยอดที่ยังค้าง (qty − done_qty) กับที่คิดได้ตอนนี้
 * เทียบยอดที่แช่แข็งไว้ตอนตั้งเรื่อง (order_qty · bom_qty · recv_qty) กับที่คิดได้ตอนนี้ แยกเป็นตัวต่อตัว:
 *   ตามสูตรเปลี่ยน (ต่อชิ้น / จำนวนสั่ง) · ยอดรับเข้าไม่เท่ากับที่กด "มาแล้ว" · ยอดในเรื่องไม่ได้มาจากสูตรตอนตั้ง
 * ⚠️ รับเข้าหลังตั้งเรื่องหักยอดที่กด "มาแล้ว" ในเรื่องนี้ก่อน — มาบางส่วนแล้วกดมาแล้วตามปกติ ไม่ใช่เหตุที่ต่าง
 * ⚠️ เรื่องที่ไฟล์ MAT'L FOLLOWING ของ Delta ทับยอดแช่แข็งไปแล้ว ห้ามประกาศเหตุจากสามช่องนั้น — ดูคอมเมนต์ที่ deltaShaped
 * แล้วบอกเรื่องอื่นของคู่ PO + รหัสเดียวกันที่ยังไม่ยกเลิก (เช่นเรื่องที่ปิดไปแล้ว แต่มีคนเอาเรื่องเก่ากลับมา)
 *
 * calcRows = shortAll(..., { all: true }) · follows = เรื่องทั้งหมด · bomRowOf(pn, code, po) = บรรทัดสูตรรุ่นที่ PO นี้ใช้ (ไม่ส่ง = ไม่บอกที่มาสูตร)
 *   ⚠️ ต้องเป็นรุ่นเดียวกับที่ shortAll ใช้คิดยอด (รุ่นตามวันที่ PO) — ไม่ใช่รุ่นล่าสุด ไม่งั้นบอกชื่อใบเบิกผิดใบ (ผู้ตรวจ #209 รอบ 16–17)
 * คืน follow => [ข้อความ] · [] = ไม่มีอะไรต้องอธิบาย (ตรงกัน หรือคิดไม่ได้)
 */
export function shortDiffExplainer(calcRows, follows, bomRowOf) {
  const calcOf = new Map(), byPair = new Map();
  for (const r of calcRows || []) if (!r.why) calcOf.set(pairKey(r.po, r.code), r);
  for (const f of follows || []) {
    if (!f || f.kind !== 'short' || f.voided) continue;
    const k = pairKey(f.po, f.code);
    if (!byPair.has(k)) byPair.set(k, []);
    byPair.get(k).push(f);
  }
  const n = x => String(round5(Number(x) || 0));
  const sign = d => (d > 0 ? '+' : '') + n(d);
  const has = x => x != null && x !== '' && isFinite(Number(x));
  const SRC = { delta: 'ใบที่ Delta แจ้ง', file: 'ไฟล์ PO', manual: 'ที่ตั้งเอง' };
  return follow => {
    const k = pairKey(follow && follow.po, follow && follow.code);
    const now = calcOf.get(k), q = Number(follow && follow.qty) || 0;
    if (!now || !(q > 0)) return [];
    const remain = remainOf(follow), done = round5(Number(follow.done_qty) || 0);
    if (Math.abs(remain - now.short) < 5e-4) return [];
    const out = [];
    const fo = Number(follow.order_qty), fb = Number(follow.bom_qty), fr = Number(follow.recv_qty) || 0;
    /* ⚠️ แถวที่นำเข้าไฟล์ MAT'L FOLLOWING ของ Delta ทับแล้ว — ห้ามอ่าน order_qty / recv_qty เป็นค่าตอนตั้งเรื่อง
     *    planMatFollow (matfollow.js) ทับสองช่องนี้ลงบนเรื่องที่มีอยู่แล้ว โดยไม่แตะ bom_qty และไม่เปลี่ยน source
     *    ความหมายเปลี่ยนไปคนละเรื่อง: order_qty จาก "จำนวนสั่ง (ชิ้น)" → "ยอดในคอลัมน์ P/O"
     *    · recv_qty จาก "รับเข้าคลังตอนตั้งเรื่อง" → "ACTUAL (ส่งจริง) ที่ Delta แจ้ง"
     *    อ่านตรง ๆ แล้วกุเหตุที่ไม่เคยเกิด — "จำนวนสั่ง 2.6 → 200" · "มีการยกเลิกใบรับเข้า" ทั้งที่คลังไม่ขยับ
     *    (ผู้ตรวจ #209 รอบ 2 · กับดักเดียวกับที่ overSetEvidence / overStopEvidence เตือนไว้ในไฟล์นี้)
     * สัญญาณที่ใช้คือ **หมายเหตุประจำที่ fromShortRow ติดไว้หายไป** อย่างเดียว
     *   ไฟล์ทับช่องหมายเหตุทุกครั้งที่ทับตัวเลข (fields.note ใน planMatFollow) และ planMatFollow เป็นทางเดียว
     *   ที่ทับสามช่องแช่แข็ง + ช่องหมายเหตุของเรื่องที่มีอยู่แล้ว (ไล่ทุกที่ที่เขียนสามช่องนี้และ note แล้ว
     *   ไม่มีช่องแก้หมายเหตุบนจอ · reopenFollow / restartShort ยก base เดิมมา · migrateFollow ไม่แตะ)
     *   และ bom_qty เขียนจาก 6 ที่เท่านั้น (fromShortRow · fromOverRow · restartShort · restartOver · overDropFix · shortDropFix)
     *   แถวที่เข้ากิ่ง canBom จึงเป็นแถว auto กับลูกของมัน และเรื่องที่ตั้งใหม่ตอนลดยอด (DROP_NEW_NOTE · แช่ need/have/order ตอนลด)
     * ⚠️ ห้ามเอารูปยอด (order_qty − recv_qty ≈ qty) มาเป็นสัญญาณร่วม — เคยทำแล้วพลาดสองทาง (ผู้ตรวจ #209 รอบ 4 ข้อ 1)
     *    restartShort ยกยอดแช่แข็งกับ base มาครบ แต่ตั้ง qty = ยอดที่ยังค้าง รูปยอดจึงหลุดทันทีที่กด "มาแล้ว" ไว้ก่อนยกเลิก
     *    แล้วเรื่องที่ "กลับมาติดตาม" ตกมากิ่งล่างแล้วกุเหตุชุดเดิมกลับมาทั้งดุ้น (ปุ่มที่ cancelShortWarn แนะให้พนักงานกดเอง)
     *    หมายเหตุประจำเป็นธงที่ติดทนข้ามการยกเลิก / กลับมาติดตาม ต่างจากรูปยอดที่เพี้ยนทันทีที่ qty เปลี่ยน
     * cut (Cut Return ที่ไฟล์เขียนลงหมายเหตุ) ใช้แค่พิมพ์ในข้อความ ไม่ใช้ตัดสินแล้ว — rowToFollow ตั้ง qty = VAR − cut
     *    ⚠️ ห้าม import readNote จาก matfollow.js — matfollow.js import ไฟล์นี้อยู่แล้ว จะ import วนกัน (ใช้ regex เดียวกันในไฟล์นี้)
     */
    const canBom = has(follow.bom_qty) && fo > 0;
    const base = splitNoteTrace(follow.note).base;
    const cutM = /cut\s*return\s*:?\s*(-?[\d,.]+)/i.exec(base);
    const cutN = cutM ? Number(String(cutM[1]).replace(/,/g, '')) : null;
    const cut = cutN != null && isFinite(cutN) ? cutN : null;
    // เรื่องจากปุ่มลดยอด (DROP_NEW_NOTE) แช่ยอดตามสูตรไว้ตอนลด ไม่ได้มาจากไฟล์ Delta — ห้ามขึ้นเหตุ MAT'L FOLLOWING
    const deltaShaped = canBom && base !== SYS_SHORT_NOTE && base !== DROP_NEW_NOTE;
    if (deltaShaped) {
      out.push(`ยอดในเรื่อง ${n(q)} มาจากไฟล์ MAT'L FOLLOWING ของ Delta (สั่ง ${n(fo)} · ส่งจริง ${n(fr)}${cut != null ? ` · หัก Cut Return ${n(cut)}` : ''}) ไม่ใช่ยอดตอนตั้งเรื่อง`
        + (done > 0 ? ` (มาแล้ว ${n(done)} ยังค้าง ${n(remain)})` : '')
        + ` · ตอนนี้ตามสูตร ${n(now.need)} − รับแล้ว ${n(now.have)} = ${n(now.short)}`);
    } else if (canBom) {
      const dNeed = round5(now.need - fb);
      if (Math.abs(dNeed) >= 5e-4) {
        const parts = [];
        if (Math.abs(fo - now.order) >= 5e-4) parts.push(`จำนวนสั่ง ${n(fo)} → ${n(now.order)}`);
        const u0 = fb / fo, u1 = now.order ? now.need / now.order : 0;
        /* ⚠️ เทียบเลขที่พิมพ์ออกจอ ไม่ใช่ float ดิบ — bom_qty กับ need ผ่าน round5 มาแล้ว หารคืนด้วยจำนวนสั่งที่ต่างกัน
         *    เศษปัดไม่หักล้างกัน (ต่อชิ้น 1/12 · สั่ง 1000 → 1200) เคยขึ้น "ต่อชิ้น 0.08333 → 0.08333" ทั้งที่สูตรไม่เปลี่ยน (ผู้ตรวจ #209 รอบ 9–13) */
        const perPiece = n(u0) !== n(u1);
        if (perPiece) parts.push(`ต่อชิ้น ${n(u0)} → ${n(u1)}`);
        const b = typeof bomRowOf === 'function' ? bomRowOf(now.pn, now.code, now.po) : null;
        // ที่มาของสูตรบอกเมื่อต่อชิ้นเปลี่ยนจริง (หรือบอกเหตุอื่นไม่ได้) — เปลี่ยนแค่จำนวนสั่งแล้วชี้ไปใบเบิก = พาไปไล่ผิดไฟล์
        const from = (perPiece || !parts.length) && b && (b.source || b.imported_at)
          ? ` · สูตรที่ PO นี้ใช้มาจาก ${txt(b.source) || '—'}${b.imported_at ? ' โหลด ' + localDate(b.imported_at) : ''}` : '';
        out.push(`ตามสูตรเปลี่ยนหลังตั้งเรื่อง ${n(fb)} → ${n(now.need)} (${sign(dNeed)})`
          + (parts.length ? ': ' + parts.join(' · ') : '') + from);
      }
      const dHave = round5(now.have - fr), x = round5(dHave - done);
      if (Math.abs(x) >= 5e-4) {
        const recv = `${n(fr)} → ${n(now.have)}`;
        out.push(x > 0
          ? `รับเข้าตาม PO นี้หลังตั้งเรื่อง ${n(dHave)} (${recv}) แต่${done > 0 ? `กด "มาแล้ว" ในเรื่องนี้แค่ ${n(done)}` : 'ไม่ได้กด "มาแล้ว" ในเรื่องนี้'} — รับเข้าเกินที่กดไว้ ${n(x)}`
          : done > 0
            ? `กด "มาแล้ว" ในเรื่องนี้ ${n(done)} แต่รับเข้าตาม PO นี้หลังตั้งเรื่องแค่ ${n(dHave)} (${recv}) — ส่วนต่าง ${n(-x)} อาจกดมาแล้วโดยไม่ได้รับเข้าคลัง หรือรับเข้าด้วย PO อื่น`
            : `ยอดรับเข้าตาม PO นี้ลดลงหลังตั้งเรื่อง ${recv} — มีการยกเลิกใบรับเข้า หรือส่งคืน Delta`);
      }
      const atSet = round5(Math.max(0, fb - fr));
      if (Math.abs(q - atSet) >= 5e-4) {
        out.push(`ยอดในเรื่อง ${n(q)} ไม่ได้มาจากสูตรตอนตั้ง (ตามสูตร ${n(fb)} − รับแล้ว ${n(fr)} = ${n(atSet)})`);
      }
    } else {
      const src = SRC[txt(follow.source)] || 'ที่ตั้งไว้';
      out.push(`ยอดในเรื่อง ${n(q)} มาจาก${src} ไม่ได้คิดจากสูตร`
        + (done > 0 ? ` (มาแล้ว ${n(done)} ยังค้าง ${n(remain)})` : '')
        + ` · ตอนนี้ตามสูตร ${n(now.need)} − รับแล้ว ${n(now.have)} = ${n(now.short)}`);
    }
    for (const o of byPair.get(k) || []) {
      if (o.id === follow.id || o.entity !== follow.entity) continue;
      const st = statusOf(o);
      out.push(st === 'done'
        ? `คู่นี้มีอีกเรื่องที่ปิดแล้ว — ตั้ง ${txt(o.date) || '—'} ยอด ${n(o.qty)} · มาครบ ${o.done_at ? localDate(o.done_at) : '—'} ยอด ${has(o.done_qty) ? n(o.done_qty) : '—'}`
        : `คู่นี้มีอีกเรื่องที่ยังเปิดอยู่ — ตั้ง ${txt(o.date) || '—'} ยอด ${n(o.qty)}`);
    }
    return out;
  };
}

/* หมายเหตุประจำที่ fromShortRow ติดให้ทุกแถวที่ระบบตั้ง — เหมือนกันเป๊ะทุกใบ
 * ⚠️ ประกาศไว้ที่เดียว เพราะ enriched (บรรทัด ~705) ต้องไม่นับข้อความนี้ว่าเป็น "ข้อมูลเพิ่ม" */
const SYS_SHORT_NOTE = 'รับไม่ครบตามสูตร (ระบบคำนวณจากการรับเข้า)';

/**
 * ตั้งเรื่องขาดจากแถวที่ระบบคำนวณได้ — ประเภท "ขาด" · ที่มา auto
 * ⚠️ ยอดสั่ง · ยอดตามสูตร · ยอดรับ แช่แข็งลงในเรื่องตรงนี้ เหมือน fromOverRow
 */
export function fromShortRow(row, { entity, person = '', at = '', unit = '', date = '', follows = null } = {}) {
  if (!row) throw new Error('ไม่มีแถวให้ตั้งเรื่อง');
  if (row.why) throw new Error('แถวนี้คำนวณยอดขาดไม่ได้: ' + row.why);
  // ด่านที่สอง ถ้ากดซ้ำหลุดมาได้ (เช่นสองเครื่อง หรือการ์ดยังไม่ทันคิดใหม่) — ส่ง follows มาเพื่อเช็ค
  if (follows && openPairFor(follows, 'short', entity, row.po, row.code)) {
    throw new Error(`PO ${txt(row.po)} · ${txt(row.code)} มีเรื่อง short เปิดอยู่แล้ว — ไม่ต้องตั้งซ้ำ`);
  }
  return makeFollow({
    kind: 'short', type: 'ขาด', entity, source: 'auto',
    code: row.code, po: row.po, part_no: row.pn, unit,
    qty: row.short,
    order_qty: row.order, bom_qty: row.need, recv_qty: row.have,
    note: SYS_SHORT_NOTE,
    by: person, now: at, date
  });
}

/* ══════════ กันกดตั้งเรื่องซ้ำ (เจ้าของสั่ง 7 ต.ค. 2026) ══════════
 * วัดจากชีตจริง 7 ต.ค.: over เปิดค้างซ้ำคู่เดียวกัน 38 คู่ รวมเกินมา 144 เรื่อง
 * สร้างห่างกัน 0–1 วินาที (กลางราว 0.4 วิ) ยอดเท่ากันทุกเรื่อง = กดปุ่มซ้ำระหว่างที่ยังบันทึกไม่เสร็จ
 * แถวยังไม่หายจากการ์ดจนกว่าการเขียนลงเครื่องจะเสร็จ กดอีกทีก็ได้อีกเรื่อง
 * ⚠️ เรื่อง over ที่ซ้ำ = เสี่ยงคืนของซ้ำ = ตัดสต็อกเกินจริง
 */

/** กุญแจของปุ่มตั้งเรื่องหนึ่งแถว — short/over ใช้คู่ PO+รหัส · buy ใช้เลขที่ของเสีย */
export const startKey = (kind, row) => kind === 'buy'
  ? 'buy|' + txt(row && row.id)
  : kind + '|' + pairKey(row && row.po, row && row.code);

/**
 * ทำงานทีละครั้งต่อกุญแจ — กดซ้ำระหว่างที่ครั้งแรกยังไม่เสร็จ = ไม่ทำอะไร คืน false
 * busy = Set (ฝั่งจอส่ง reactive Set มา เพื่อให้ปุ่มกดไม่ได้ระหว่างรอ) · เสร็จหรือพังก็ปลดกุญแจเสมอ
 */
export async function startOnce(busy, key, fn) {
  if (busy.has(key)) return false;
  busy.add(key);
  try { await fn(); return true; }
  finally { busy.delete(key); }
}

/** เรื่องที่ยังเปิดอยู่ของคู่ PO+รหัสนี้ (ชนิดเดียวกัน · นิติบุคคลเดียวกัน) — ไม่มี = null */
export function openPairFor(follows, kind, entity, po, code) {
  const k = pairKey(po, code);
  return (follows || []).find(f => f && f.kind === kind && f.entity === entity
    && pairKey(f.po, f.code) === k && ['open', 'partial'].includes(statusOf(f))) || null;
}

/* ══════════ ล้างเรื่องซ้ำที่ค้างในข้อมูลเดิม (เจ้าของสั่ง 10 ต.ค. 2026) ══════════
 * #123 กับ #125 กันได้แต่เรื่องใหม่ · ของที่ตั้งซ้ำไปก่อนหน้ายังค้างในชีต
 * (วัด 7 ต.ค.: over เปิดซ้ำ 38 คู่ เกินมา 144 เรื่อง · short ที่ตั้งซ้ำหลังปิดไปแล้วอีกหลายร้อย)
 *
 * กติกา — เรื่อง "ซ้ำ" ต้องครบทุกข้อ:
 *   1. ชนิดเดียวกัน · นิติบุคคลเดียวกัน · PO + รหัสเดียวกัน · ยังไม่ถูกยกเลิก
 *   2. ตัวมันเองยังไม่มีความคืบหน้าเลย (ยังเปิด · ไม่มียอดปิด · ไม่ผูกรายการในสมุด)
 *   3. มีอีกเรื่องในคู่เดียวกันที่ยอดเท่ากัน (ต่างไม่เกิน 5e-4 · เกณฑ์เดียวกับ shortPending)
 *      - over ซ้ำได้กับเรื่องที่ยังไม่ปิดเท่านั้น (เจ้าของเคาะ 11 ต.ค. 2026 · ผู้ตรวจ #131 รอบ 6)
 *        คืนครบไปแล้ว แล้วรับเข้าเพิ่มจนเกินอีกเท่าเดิมพอดี = ของเกินก้อนใหม่ ไม่ใช่เรื่องซ้ำ
 *        short ไม่มีช่องนี้ เพราะ shortPending ไม่ให้ตั้งเรื่องที่ยอดเท่ากับเรื่องที่ปิดแล้วตั้งแต่แรก (#123)
 *      - ลำดับที่เก็บไว้: มีความคืบหน้า → มีข้อมูลเพิ่ม (ETA · หมายเหตุที่ไฟล์ Delta เขียนมา) → ตั้งก่อน
 *        ⚠️ ไฟล์ MAT'L FOLLOWING อัปเดต "ใบแรกที่เจอ" ซึ่งอาจเป็นใบที่ตั้งทีหลัง (ผู้ตรวจ #131 ข้อ 1)
 *           เก็บตามวันที่ตั้งอย่างเดียว = เสนอยกเลิกใบที่มีวันนัดของ Delta แล้วเก็บใบเปล่าไว้
 *      - ยอด 0 (รอส่ง ไม่บอกจำนวน) ซ้ำได้กับเรื่องที่ยังเปิดเท่านั้น — เรื่องปิดแล้วยอด 0 ไม่บอกว่าเป็นของก้อนเดียวกัน
 * ⚠️ เรื่องที่มีความคืบหน้าไม่ถูกเสนอให้ยกเลิกเลย · ยอดต่างกัน = ขาด/เกินเพิ่มจริง ไม่นับว่าซ้ำ
 * ⚠️ แค่เสนอรายการ · คนติ๊กและกดยืนยันเอง · ยกเลิกแบบไม่ลบ (B1)
 */
const SAME_QTY = (a, b) => Math.abs(a - b) < 5e-4;
const idsOf = v => String(v || '').split(/\s+/).filter(Boolean);
/* มีข้อมูลที่คนหรือไฟล์ Delta เติมให้จริง — ยกเลิกใบนี้แล้วข้อมูลนั้นหายจากจอ
 * ⚠️ ห้ามใช้ updated_at > created_at เป็นสัญญาณ "ถูกแก้หลังตั้ง" — markSynced เขียน updated_at
 *    ทับทุกแถวที่ส่งขึ้นสำเร็จตาม D4 (core/sync.js) ข้อมูลที่มาล้างซิงค์แล้วทั้งหมดโดยนิยาม
 *    จึงไม่มีผลกับของจริง และทำให้สองเครื่องเสนอยกเลิกใบตรงข้ามกันของคู่เดียวกัน (ผู้ตรวจ #131 รอบ 3)
 *    ดูแค่ข้อมูลที่มีอยู่จริง ซึ่งเท่ากันทุกเครื่องและเป็นคอลัมน์ที่คนเห็นบนจอ
 * ⚠️ หมายเหตุที่ fromShortRow ใส่เองไม่นับว่า "ข้อมูลเพิ่ม" — ทุกใบที่ระบบตั้งมีข้อความนี้เหมือนกันหมด
 *    นับด้วยแล้วคู่ที่ซ้ำจะ enriched เสมอกันทั้งคู่ แล้วกฎนี้ไม่มีผลกับหน้า short เลย (ผู้ตรวจ #131 รอบ 4) */
const enriched = f => !!txt(f.eta) || (!!txt(f.note) && txt(f.note) !== SYS_SHORT_NOTE);
const moved = f => statusOf(f) !== 'open' || idsOf(f.return_entry_id).length > 0
                   || idsOf(f.receive_entry_id).length > 0;

/** คืน [{ row, twin, why }] เรียงตาม PO · รหัส · วันที่ตั้ง — row = เรื่องที่เสนอให้ยกเลิก · twin = เรื่องที่เก็บไว้ */
export function dupFollows(follows, { kind, entity } = {}) {
  if (kind !== 'short' && kind !== 'over') throw new Error('หาเรื่องซ้ำได้เฉพาะ short กับ over');
  if (!txt(entity)) return [];
  const groups = new Map();
  for (const f of follows || []) {
    if (!f || f.kind !== kind || f.entity !== entity || f.voided) continue;
    const k = pairKey(f.po, f.code);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  const out = [];
  for (const rows of groups.values()) {
    if (rows.length < 2) continue;
    /* ⚠️ ชั้นสุดท้ายต้องเป็น id (B3 ห้ามแก้หลังสร้าง) ไม่ใช่ลำดับในอาร์เรย์ — แถวเก่าที่ migrateFollow เติม created_at ให้
     *    ละเอียดแค่ระดับวัน เสมอกันได้จริง · ลำดับในอาร์เรย์ต่างกันตามเครื่อง (ของที่ซิงค์มาต่อท้าย)
     *    สองเครื่องเสนอใบตรงข้ามกัน แล้วกดทั้งคู่ = ยกเลิกทั้งสองใบ (ผู้ตรวจ #131 รอบ 5 ข้อ 1) */
    const byTime = [...rows].sort((a, b) => (enriched(b) - enriched(a))
      || txt(a.created_at).localeCompare(txt(b.created_at)) || txt(a.id).localeCompare(txt(b.id)));
    const kept = byTime.filter(moved);
    for (const f of byTime) {
      if (moved(f)) continue;
      const q = round5(Number(f.qty) || 0);
      const twin = kept.find(k => SAME_QTY(round5(Number(k.qty) || 0), q)
        && (statusOf(k) !== 'done' || (q > 0 && kind === 'short')));
      if (!twin) { kept.push(f); continue; }
      const st = statusOf(twin);
      out.push({ row: f, twin, why: `ซ้ำกับเรื่อง${st === 'done' ? 'ที่ปิดแล้ว' : 'ที่ยังเปิดอยู่'} ตั้ง ${txt(twin.date) || '—'}` });
    }
  }
  return out.sort((a, b) => txt(a.row.po).localeCompare(txt(b.row.po)) || txt(a.row.code).localeCompare(txt(b.row.code))
                          || txt(a.row.created_at).localeCompare(txt(b.row.created_at)));
}

/**
 * PO + รหัสของ over ที่ต้องตรวจเรื่องคืนของ — อาจตัดสต็อกซ้ำ ต้องให้คนดูเอง ไม่ตัดสินแทน
 * ขึ้นเมื่อ (1) คืนไปแล้วมากกว่าหนึ่งเรื่อง หรือ (2) มีเรื่องเดียวแต่คืนไปรวมเกินยอดที่เกินจริง (verdict 'over')
 *   (2) เจ้าของสั่ง 6 ธ.ค. 2026 — เช่น คีย์รับเข้าเกินแล้วแก้ลงทีหลัง · สูตร / จำนวนสั่งเปลี่ยนหลังคืน · ใบส่งคืนของเรื่องที่ถูกยกเลิก
 *   เดิมนับแค่ (1) ของที่คืนเกินจากเรื่องเดียวไม่ขึ้นที่ไหนเลย
 * นับเฉพาะรายการส่งคืนในสมุดที่ยังไม่ถูกยกเลิก · คืน [{ po, code, rows: [{ row, returned }], total, ...หลักฐาน }]
 *
 * หลักฐานตัดสิน (เจ้าของถาม 6 ธ.ค. 2026 "บอกให้ตรวจแต่ไม่บอกว่าแก้ยังไง") — calcOf(po, code) = แถว overAll ของคู่นั้น
 *   เกินจริง = รับมา − ตามสูตร · คืนเกินไป = คืนรวมทุกรายการของคู่นี้ − เกินจริง (= −over ของ overAll)
 *   verdict 'ok'      คืนรวมไม่เกินยอดที่เกินจริง = แต่ละเรื่องคืนคนละส่วนของของเกิน ไม่ได้ตัดซ้ำ (เช่น คืนบางส่วนแล้วตั้งเรื่องใหม่ให้ส่วนที่เหลือ)
 *           'over'    คืนไปมากกว่าที่เกินจริง = ตัดสต็อกซ้ำ · suspect = เรื่องที่ยอดคืนเท่ากับยอดที่คืนเกินพอดี (ล่าสุดก่อน) ถ้ามี
 *           'unknown' คิดยอดเกินไม่ได้ (ไม่ส่ง calcOf · ไม่รู้ P/N / จำนวนสั่ง / สูตร) — ต้องให้คนดูเหมือนเดิม
 */
export function doubleReturns(follows, entries, { entity, calcOf = null } = {}) {
  if (!txt(entity)) return [];
  const live = new Map();
  // กรองนิติบุคคลอีกชั้น — เลขที่รายการไม่ชนข้ามนิติบุคคลอยู่แล้ว แต่ไม่ฝากความปลอดภัยไว้ที่ตรงนั้น (A3 · ผู้ตรวจ #131)
  for (const e of entries || []) if (e && e.kind === 'sendback' && !e.voided && e.entity === entity) live.set(e.id, Number(e.qty) || 0);
  const groups = new Map();
  for (const f of follows || []) {
    if (!f || f.kind !== 'over' || f.entity !== entity || f.voided) continue;
    const returned = round5(idsOf(f.return_entry_id).reduce((s, id) => s + (live.get(id) || 0), 0));
    if (!(returned > 0)) continue;
    const k = pairKey(f.po, f.code);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ row: f, returned });
  }
  const byTime = (a, b) => txt(a.row.created_at).localeCompare(txt(b.row.created_at)) || txt(a.row.id).localeCompare(txt(b.row.id));
  return [...groups.values()].map(g => {
    const rows = [...g].sort(byTime), po = txt(rows[0].row.po), code = txt(rows[0].row.code);
    const c = typeof calcOf === 'function' ? calcOf(po, code) : null;
    const known = !!(c && !c.why && c.bom_qty != null && c.over != null);
    // ยอดที่คืนเกินไป ไม่เกินของที่คืนออกไปจริง (รับยังไม่ถึงสูตร ≠ คืนเกิน) — ตัวเดียวกับหน้าต่างตรวจ
    //   เจ้าของสั่ง 6 ธ.ค. 2026 หลัง #235: การ์ดกับหน้าต่างต้องพูดเลขเดียวกัน (เดิมการ์ดใช้ −over ดิบ เช่น รับ 150 · สูตร 200 · คืน 60 ขึ้น 110)
    const extra = known ? overReturned({ sentBack: c.sentBack, over: c.over }) : null;
    const verdict = !known ? 'unknown' : extra > 0.00001 ? 'over' : 'ok';
    const hit = verdict === 'over' ? [...rows].reverse().find(x => Math.abs(x.returned - extra) <= 0.00001) : null;
    return { po, code, rows, total: round5(rows.reduce((s, x) => s + x.returned, 0)),
             recv: known ? c.recv : null, bom_qty: known ? c.bom_qty : null,
             ...excessOf(known ? c : null), sentBack: known ? c.sentBack : null,
             extra, verdict, why: c && c.why ? c.why : '', suspect: hit ? hit.row.id : '' };
  }).filter(g => g.rows.length > 1 || g.verdict === 'over');
}

/**
 * รายการเคลื่อนไหวของคู่ PO + รหัส ให้หน้าต่าง "ตรวจ · แก้" ของคืนซ้ำ (เจ้าของสั่ง 6 ธ.ค. 2026 — ตรวจ แก้ กลับที่เดิม ในที่เดียว ไม่ต้องสลับแท็บ)
 * เฉพาะรับเข้า / ส่งคืนที่ยังไม่ยกเลิก ของนิติบุคคลนี้ (A3) · ส่งคืนบอกว่าผูกกับเรื่อง over ไหน · เรียงตามวันที่
 * คืน [{ e, kind: 'receive' | 'sendback', story: เรื่องที่ผูก | null, gone: เรื่องที่ผูกแต่ถูกยกเลิกไปแล้ว | null }]
 * ⚠️ gone — ยกเลิกเรื่องที่คืนไปบางส่วนแล้ว ใบส่งคืนยังอยู่ในสมุด (ยังนับในคืนไปรวม) แต่ไม่มีเรื่องให้กด เอากลับ
 *    ต้องบอกให้เห็นและยกเลิกใบนั้นตรง ๆ ไม่งั้นคนไปเอากลับเรื่องที่ไม่ผิด (ผู้ตรวจ #234 ข้อ ก)
 */
export function pairMoves(entries, follows, { entity, po, code } = {}) {
  if (!txt(entity)) return [];
  const k = pairKey(po, code), byEntry = new Map(), goneBy = new Map();
  for (const f of follows || []) {
    if (!f || f.kind !== 'over' || f.entity !== entity) continue;
    for (const id of idsOf(f.return_entry_id)) (f.voided ? goneBy : byEntry).set(id, f);
  }
  return (entries || []).filter(e => e && !e.voided && e.entity === entity && (e.kind === 'receive' || e.kind === 'sendback')
      && pairKey(e.doc_ref, e.material_code) === k)
    .map(e => {
      const story = e.kind === 'sendback' ? byEntry.get(e.id) || null : null;
      return { e, kind: e.kind, story, gone: e.kind === 'sendback' && !story ? goneBy.get(e.id) || null : null };
    })
    .sort((a, b) => txt(a.e.at).localeCompare(txt(b.e.at)) || txt(a.e.id).localeCompare(txt(b.e.id)));
}

/**
 * หน้าต่างตรวจคืนซ้ำอยู่ขั้นไหน — คืน 'return' | 'cancel' | 'done'
 *   'return' ยังคืนเกินยอดที่เกินจริง (หรือคิดไม่ได้) → กด เอากลับ ที่เรื่องของใบส่งคืนที่ซ้ำ
 *   'cancel' ไม่คืนเกินแล้ว แต่ยังมีเรื่องเปิดค้าง ทั้งที่ไม่มีของเกินเหลือให้คืน (ยอดเกินตอนนี้ต่ำกว่า OVER_MIN)
 *            = เรื่องที่เพิ่งเอากลับมา → กด ยกเลิกเรื่อง ไม่งั้นจะมีคนกดคืนของซ้ำอีก
 *   'done'   เรียบร้อย
 * bad = คู่นี้ยังอยู่ในกล่องคืนซ้ำ (verdict ไม่ใช่ ok) · open = เรื่องที่ยังเปิด · over = ยอดเกินตอนนี้ (null = คิดไม่ได้)
 * sentBack = ยอดที่คืนไปรวมของคู่นี้ (null = ไม่รู้ = พฤติกรรมเดิม)
 * ⚠️ ห้ามตัดสินด้วย bad อย่างเดียว — กล่องคืนซ้ำนับเฉพาะคู่ที่มีเรื่องคืนไปแล้วเกินหนึ่งเรื่อง (g.length > 1)
 *    เอากลับไปเรื่องหนึ่งแล้วคู่หลุดจากกล่อง bad เป็น false ทั้งที่ over ยังติดลบ = ยังคืนออกไปเกินของที่เกินจริง
 *    จะขึ้น "เรียบร้อย ✓" แล้วปุ่มแก้หายทั้งคอลัมน์ ของที่เหลือไม่ขึ้นที่ไหนอีก (ผู้ตรวจ #235 รอบ 1 ข้อ 1)
 *    ค่าความคลาดเคลื่อน 0.00001 ตัวเดียวกับที่ doubleReturns ใช้ตัดสิน verdict
 * ⚠️ และห้ามดู over ดิบ ๆ อย่างเดียวด้วย — over ติดลบมีสองความหมาย: คืนออกไปเกินของที่เกินจริง (ที่หน้าต่างนี้จับ)
 *    กับ "รับมายังไม่ถึงยอดตามสูตร" ซึ่งไม่เกี่ยวกับการคืนเลย เกิดได้แม้ไม่มีใบส่งคืนแม้ใบเดียว
 *    ไม่มีใบส่งคืนเหลือในสมุด = ไม่มีแถวไหนให้กด เอากลับ สั่ง 'return' ไปก็เป็นทางตัน (ผู้ตรวจ #235 รอบ 3 ข้อ 1)
 */
export function doubleFixStep({ bad = false, open = [], over = null, sentBack = null } = {}) {
  const backLeft = sentBack == null || sentBack > 0.00001;   // ไม่มีใบส่งคืนเหลือ = ไม่มีอะไรให้เอากลับ
  if (bad || (over != null && over < -0.00001 && backLeft)) return 'return';
  if ((open || []).length && over != null && over < OVER_MIN) return 'cancel';
  return 'done';
}

/**
 * ยอดที่เกินจริง (รับมา − ตามสูตร) ไม่ติดลบ + ยอดที่ยังขาดตามสูตร (เจ้าของสั่ง 6 ธ.ค. 2026 · ข้อสังเกตผู้ตรวจ #236)
 * เดิมโชว์ −50 แล้วคนลบเอง "คืนไปรวม − เกินจริง" ได้ 60 − (−50) = 110 ไม่ตรงกับ "คืนเกินไป" 60 บนจอ
 * รับยังไม่ถึงสูตร = ไม่มีของเกิน (0) · ส่วนที่ขาดเป็นเรื่อง short บอกแยก · calc null / คิดไม่ได้ = null ทั้งคู่
 */
export function excessOf(c) {
  if (!c || c.why || c.recv == null || c.bom_qty == null) return { excess: null, lack: null };
  const d = round5(Number(c.recv) - Number(c.bom_qty));
  return { excess: d > 0 ? d : 0, lack: d < 0 ? round5(-d) : 0 };
}

/**
 * ยอดที่คืนเกินไปจริงของคู่ PO + รหัส — ไม่มีทางเกินของที่คืนออกไปจริง (ผู้ตรวจ #235 รอบ 3 ข้อ 1)
 * = min(คืนไปรวม, −over) · 0 ถ้าไม่ได้คืนเกิน หรือคิดยอดไม่ได้ · sentBack = null (ไม่รู้ยอดคืน) → ใช้ −over เหมือนเดิม
 * เหตุผล: over = รับมา − คืนไปรวม − ตามสูตร · ส่วนที่ติดลบเพราะ "ตามสูตร > รับมา" ไม่ใช่ของที่คืนออกไป
 * โชว์ดิบ ๆ จะขัดกับช่อง "ยอดที่คืนไปรวม" ที่อยู่เหนือมัน (เช่น คืนไปรวม 0 แต่คืนเกินไป 50)
 * ⚠️ การ์ดคืนซ้ำ (`g.extra` ใน doubleReturns) ใช้ตัวนี้ตัวเดียวกันตั้งแต่ #236 — การ์ดกับหน้าต่างตรวจต้องพูดเลขเดียวกัน
 *    (เดิมการ์ดใช้ −over ดิบ · เจ้าของสั่งให้ตรงกัน 6 ธ.ค. 2026) แก้ที่นี่กระทบทั้งสองที่ ต้องดูทั้งคู่เสมอ
 */
export function overReturned({ sentBack = null, over = null } = {}) {
  if (over == null || !(over < -0.00001)) return 0;
  const x = round5(-over);
  if (sentBack == null) return x;
  const back = round5(Number(sentBack) || 0);
  return back > 0 ? round5(Math.min(back, x)) : 0;
}

// ใบส่งคืนที่เรื่อง over นี้ผูกไว้และยังไม่ยกเลิก — ฐานร่วมของ returnedOf / trimSlipsOf
function liveReturnsOf(row, entries = []) {
  const ids = idsOf(row && row.return_entry_id);
  return (entries || []).filter(e => e && e.kind === 'sendback' && !e.voided && ids.includes(e.id));
}

/**
 * ยอดที่เรื่อง over นี้คืนไปแล้ว (ใบส่งคืนที่ผูกไว้และยังไม่ยกเลิก)
 */
export function returnedOf(row, entries = []) {
  return round5(liveReturnsOf(row, entries).reduce((s, e) => s + (Number(e.qty) || 0), 0));
}

// ใบส่งคืนที่ยังนับอยู่ของ target — เรื่อง over = ทุกใบที่ผูกไว้ · ใบส่งคืน = ใบนั้นใบเดียว · เรียงตามวันที่
function trimSlipsOf(target, entries = []) {
  if (!target) return [];
  const hit = target.kind === 'over' ? liveReturnsOf(target, entries)
    : (entries || []).filter(e => e && e.kind === 'sendback' && !e.voided && e.id === target.id);
  return hit.sort((a, b) => txt(a.at).localeCompare(txt(b.at)) || txt(a.id).localeCompare(txt(b.id)));
}

/**
 * id ของใบส่งคืนที่ trimReturn หักก่อน (ใบล่าสุด) — จอวางปุ่ม "ลดยอดคืน" ไว้แถวนี้แถวเดียว
 * เรื่องที่คืนหลายใบ ถ้าปุ่มขึ้นทุกแถว แถวใบเก่าจะดูเหมือนกดแล้วแก้ใบนั้น ทั้งที่ไปหักใบล่าสุด (ผู้ตรวจ #238 ข้อสังเกต 2)
 */
export function trimFirstOf(target, entries = []) {
  const hit = trimSlipsOf(target, entries);
  return hit.length ? hit[hit.length - 1].id : '';
}

/**
 * เหตุที่ลดยอดคืน (trimReturn) ให้ไม่ได้ — คืนข้อความเหตุผล หรือ '' ถ้าลดได้
 * ⚠️ ตัวกั้นชุดเดียวที่ trimReturn (โยน) และฝั่งจอ (doubleFixOf → ซ่อนปุ่ม) ใช้ร่วมกัน ห้ามเขียนกฎนี้ซ้ำที่อื่น
 *    แยกกันเขียนแล้วปุ่มจะโผล่ในเคสที่กดแล้วแดงทุกครั้ง = ทางตัน (G3 · ผู้ตรวจ #237 รอบ 1 ข้อ 1 · รอบ 2 ข้อ 1)
 *   คู่ทดแทน / ล้างเศษ   ยกเลิกใบเดิมแล้วอีกฝั่งเพี้ยน · ทางที่ทำได้คือ เอากลับ / ยกเลิกใบนี้ ซึ่งยกเลิกคู่ให้ด้วย
 *   ไม่มีใบเหลือ   ไม่มีใบให้ลด (ใบถูกยกเลิกไปแล้ว) — ทุกข้อความบอกทางออกที่มีปุ่มให้กดจริง (G3)
 */
export function trimBlockOf(target, entries = []) {
  const hit = trimSlipsOf(target, entries);
  if (!hit.length) return 'ไม่มีใบส่งคืนที่ยังนับอยู่ให้แก้ — ใช้ เอากลับ / ยกเลิกใบนี้ แทน';
  if (hit.some(e => pairTwins(entries, e).length)) return 'ใบส่งคืนนี้เป็นคู่ทดแทน short — ลดยอดคืนให้ไม่ได้ ใช้ เอากลับ / ยกเลิกใบนี้ ที่ยกเลิกคู่ให้ด้วย';
  if (fracTwinsOf(entries, hit).length) return 'ใบส่งคืนนี้มีล้างเศษผูกอยู่ — ลดยอดคืนให้ไม่ได้ ใช้ เอากลับ / ยกเลิกใบนี้ ที่ยกเลิกล้างเศษให้ด้วย';
  return '';
}

/**
 * คืนเกินไป extra — เรื่อง / ใบส่งคืนที่คืนไป returned ควรแก้ทางไหน (เจ้าของสั่ง 6 ธ.ค. 2026)
 *   'reopen' = คืนไปไม่เกิน extra ทั้งก้อนเป็นของที่คืนซ้ำ → เอากลับ / ยกเลิกใบ ได้ (ยอดเกินที่เหลือไม่ค้าง)
 *   'trim'   = คืนไปมากกว่า extra → ห้ามเอากลับทั้งก้อน ให้ลดยอดคืนลงเท่า extra (trimReturn)
 *              เอากลับทั้งก้อนแล้วยกเลิกเรื่อง = ของที่เกินจริงกลับมาค้างในคลังโดยไม่มีเรื่องคืน
 *              และปุ่ม "ต้องตั้งเรื่อง" ไม่ขึ้นให้ เพราะยอดเกินไม่ถึงยอดค้างตอนยกเลิก (stopGate)
 *   ''       = ไม่ได้คืนเกิน / คิดยอดไม่ได้
 * blocked = เหตุที่ลดยอดคืนให้ไม่ได้ (trimBlockOf) · ไม่ว่าง = 'reopen' เสมอ
 *   ตัวกั้นทุกตัวของ trimReturn ต้องมาถึงที่นี่ ไม่งั้นปุ่ม "ลดยอดคืน" โชว์แล้วกดแดงทุกครั้ง (ผู้ตรวจ #237)
 */
export function doubleFixOf({ returned = 0, extra = null, blocked = '' } = {}) {
  if (extra == null || !(round5(extra) > 0.00001)) return '';
  if (txt(blocked)) return 'reopen';
  return round5(returned) - round5(extra) > 0.00001 ? 'trim' : 'reopen';
}

/**
 * ลดยอดคืนลง cut — หักจากใบส่งคืนล่าสุดก่อน แล้วย้อนขึ้นไปทีละใบ (เจ้าของสั่ง 7 ธ.ค. 2026)
 *   ใบที่ยอด ≤ ยอดที่ยังต้องหัก → ยกเลิกทั้งใบ (ไม่ลบ B1) · ใบที่ยอดมากกว่า → ยกเลิก แล้วลงใบใหม่ = ยอดเดิม − ส่วนที่เหลือต้องหัก
 *   ใบที่ไม่ต้องแตะ ไม่แตะเลย — ทุกใบที่เหลือคงล็อต · วันที่ · คนคืน ของตัวเอง
 *   ⚠️ ห้ามยุบหลายใบเป็นใบเดียว: ล็อตของใบเก่าไปหักจากล็อตใบล่าสุด = ล็อตติดลบที่ lotsOf ซ่อนไว้ · วันที่เลื่อน (ผู้ตรวจ #237)
 * target = เรื่อง over (ใบส่งคืนทุกใบที่ผูกไว้) หรือใบส่งคืนใบเดียวที่ไม่มีเรื่อง
 * เรื่องยังปิดอยู่ ยอดที่ตั้งเรื่อง = ยอดใหม่ ผูกใบที่ไม่แตะ + ใบใหม่ (ไม่มียอดค้าง)
 * คืน { rec (null ถ้า target เป็นใบ), voids, entry (null ถ้าหักพอดีทั้งใบ), kept (ใบที่ไม่แตะ) }
 * ⚠️ เคสที่ลดยอดคืนให้ไม่ได้ (คู่ทดแทน short · ล้างเศษ) อยู่ที่ trimBlockOf ตัวเดียว — จอใช้ตัวเดียวกันซ่อนปุ่ม
 */
export function trimReturn(target, entries = [], { cut, by = '', at = '', device = '' } = {}) {
  if (!target) throw new Error('ไม่มีรายการให้แก้');
  const story = target.kind === 'over' ? target : null;
  if (!story && target.kind !== 'sendback') throw new Error('แก้ยอดคืนได้เฉพาะเรื่อง over หรือใบส่งคืน');
  if (target.voided) throw new Error('รายการนี้ถูกยกเลิกไปแล้ว');
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครแก้ยอดคืน');
  const hit = trimSlipsOf(target, entries);
  const blocked = trimBlockOf(target, entries);   // ชุดเดียวกับที่จอใช้ซ่อนปุ่ม — ห้ามเช็กซ้ำที่นี่เอง
  if (blocked) throw new Error(blocked);
  const returned = round5(hit.reduce((s, e) => s + (Number(e.qty) || 0), 0)), c = round5(Number(cut));
  if (!isFinite(c) || c <= 0) throw new Error('ยอดที่จะลดต้องมากกว่าศูนย์');
  if (!(returned - c > 0.00001)) throw new Error('ยอดที่จะลดไม่น้อยกว่ายอดที่คืนไป — ใช้ปุ่ม เอากลับ / ยกเลิกใบนี้ แทน');
  const keep = round5(returned - c), now = txt(at) || new Date().toISOString();
  const why = `แก้ยอดคืน ${returned} → ${keep} (คืนเกินยอดที่เกินจริง ${c})`;
  const voids = [];
  // ยอดทุกตัวผ่าน round5 แล้ว ห่างกันทีละ 0.00001 → เทียบที่ครึ่งขั้น
  // เดิมเทียบที่ 0.00001 เต็มขั้น เศษขั้นสุดท้ายหลุด: เรื่องบอก 1.99999 แต่สมุดยังนับ 2 (ผู้ตรวจ #238 ข้อสังเกต 1)
  const half = 0.000005;
  let left = c, entry = null;
  for (const e of [...hit].reverse()) {            // ใบล่าสุดก่อน
    if (!(left > half)) break;
    const q = round5(Number(e.qty) || 0);
    voids.push(voidEntry(e, { by: txt(by), reason: why }));
    if (q - left > half) {                      // ใบนี้เหลือบางส่วน → ใบใหม่ ล็อต · วันที่ · คนคืน ของใบนี้
      entry = makeEntry({
        kind: 'sendback', entity: e.entity, material_code: e.material_code, qty: round5(q - left), lot: e.lot,
        doc_kind: 'po', doc_ref: e.doc_ref, part_no: e.part_no, person: e.person, device, at: e.at,
        reason_code: e.reason_code, note: joinNote(e.note, `${why} · ใบนี้ ${q} → ${round5(q - left)} แทนใบที่ยกเลิก · แก้โดย ${txt(by)}`)
      });
      left = 0;
    } else left = round5(left - q);
  }
  const kept = hit.filter(e => !voids.some(v => v.id === e.id));
  const rec = story ? { ...story, qty: keep, done_qty: keep, done: true, updated_at: now,
                        return_entry_id: [...kept.map(e => e.id), ...(entry ? [entry.id] : [])].join(' '),
                        note: joinNote(story.note, `${why} ${localDate(now)} โดย ${txt(by)}`) } : null;
  return { rec, voids, entry, kept };
}

/**
 * เอาเรื่อง over กลับ (กด "คืนแล้ว" ผิด หรือคืนซ้ำ) — เปิดเรื่องใหม่ และยกเลิกรายการส่งคืนที่ผูกไว้ทุกรอบ
 * ยกเลิกแบบไม่ลบ (B1) · ยอดคงคลังกลับมาเท่าที่คืนไป · คืน { rec, voids } — ผู้เรียกบันทึก voids ลงสมุดเอง
 * ⚠️ เดิมไม่มีทางย้อน · ยกเลิกรายการส่งคืนที่แท็บ Log แล้วเรื่องยังขึ้น "คืนครบแล้ว" ค้างไว้
 */
export function reopenOver(row, entries = [], { by = '', at = '', follows = [] } = {}) {
  if (!row || row.kind !== 'over') throw new Error('ใช้ได้กับเรื่อง over เท่านั้น');
  if (row.voided) throw new Error('เรื่องนี้ถูกยกเลิกไปแล้ว เอากลับไม่ได้');
  const ids = idsOf(row.return_entry_id);
  const hit = (entries || []).filter(e => e && ids.includes(e.id) && !e.voided);
  if (hit.length && !txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครยกเลิกรายการส่งคืน');
  const voids = hit.map(e => voidEntry(e, { by: txt(by), reason: 'เอาเรื่อง over กลับ — กด "คืนของ" ผิดหรือคืนซ้ำ' }));
  // ส่งคืนที่เป็น "ทดแทน short" มีคู่รับเข้าฝั่ง short — ถอยทั้งคู่ และคืนยอดค้างให้เรื่อง short (เจ้าของสั่ง 27 พ.ย. 2026)
  const { voids: pv, recs: shortRecs } = undoPairs(hit, entries, follows, { side: 'over', by, at });
  const fracs = fracTwinsOf(entries, [...voids, ...pv]).map(e => voidEntry(e, { by: txt(by), reason: 'ยกเลิกตามใบที่ "เอาเรื่อง over กลับ" ยกเลิก' }));
  return { rec: { ...reopenFollow(row, { at, by }), return_entry_id: '' }, voids: [...voids, ...pv], fracs, shortRecs };
}

/* ══════════ Short / Over บน Bin Card (เจ้าของสั่ง 28 ก.ย. 2026) ══════════ */

/**
 * Short / Over สะสมราย PO ทีละบรรทัดของการ์ด — ใส่ถัดจากคอลัมน์ Balance ทั้งบนจอและใน Excel
 *
 * เจ้าของเคาะ: **สะสมราย PO** — แถวรับเข้า (และส่งคืน Delta) บอกว่า PO ของแถวนั้น
 * หลังรายการนี้ยังขาดหรือเกินตามสูตรเท่าไร · แถวอื่น (จ่ายออก · ของเสีย · ปรับยอด ฯลฯ) ได้ค่าว่าง = "-"
 *
 *   รับแล้วสะสม = รับเข้าตาม PO นี้ − ส่งคืนตาม PO นี้ (ถึงบรรทัดนี้)
 *   ขาด = ตามสูตร − รับแล้วสะสม (ถ้ามากกว่าศูนย์) · เกิน = รับแล้วสะสม − ตามสูตร (ถ้ามากกว่าศูนย์)
 *
 * rows = cardRows() ของรหัสเดียว **เรียงเก่าไปใหม่** (ไม่รวมรายการที่ยกเลิก) · คืนอาร์เรย์ยาวเท่า rows
 * แต่ละช่องได้ { short, over, need } — need (ต้องใช้) = ตามสูตรของ PO แถวนั้น ขึ้นทุกแถวที่มี PO · บนจออย่างเดียว ไม่ลง Excel
 * ⚠️ ใช้สูตรกับจำนวนสั่ง "ของวันนี้" ทั้งการ์ด — ถ้าสูตรหรือจำนวนสั่งของ PO เปลี่ยนทีหลัง แถวเก่าก็เปลี่ยนตาม
 * ⚠️ PO ที่คิดไม่ได้ (ไม่รู้ P/N · จำนวนสั่ง · ไม่มีรหัสนี้ในสูตร) ได้ "-" เหมือนแถวที่ไม่เกี่ยว — ไม่เดา
 *    ไม่ใช้เกณฑ์ขั้นต่ำ (SHORT_MIN / OVER_MIN) เพราะคอลัมน์นี้คือยอดสะสมตามจริง ไม่ใช่การ์ดเตือน
 */
export function cardShortOver(rows, { headerOf, usageOf } = {}) {
  if (typeof headerOf !== 'function' || typeof usageOf !== 'function') {
    throw new Error('ต้องส่ง headerOf และ usageOf เข้ามา');
  }
  const NONE = { short: null, over: null, need: null };
  // ตามสูตรของ PO (ต่อชิ้น × จำนวนสั่ง) — คิดไม่ได้ = null ไม่เดา
  const needOf = (po, code) => {
    const head = headerOf(po);
    const order = head ? Number(head.order) || 0 : 0;
    if (!head || !txt(head.pn) || !order) return null;
    const usage = usageOf(txt(head.pn), code, head.since, c => recvPo.has(pairKey(po, c)));
    if (usage == null || !isFinite(Number(usage))) return null;
    return round5(Number(usage) * order);
  };
  // PO ที่เคยรับรหัสนี้ (rows = รหัสเดียว) — รหัสที่ไม่ได้อยู่ทุกรุ่นตัดสินจากของที่รับจริง (bom.js bomIndex)
  const recvPo = new Set((rows || []).filter(r => r && !r.voided && r.kind === 'receive').map(r => pairKey(r.doc_ref, r.material_code)));
  const got = new Map();
  return (rows || []).map(r => {
    if (!r || r.voided) return NONE;
    const po = txt(r.doc_ref);
    if (!po) return NONE;
    // ต้องใช้ = ตามสูตรของ PO แถวนั้น ขึ้นทุกแถวที่มี PO (จ่ายออกด้วย) ไว้เทียบบนจอ (เจ้าของสั่ง 16 พ.ย. 2026)
    const need = needOf(po, r.material_code);
    if (r.kind !== 'receive' && r.kind !== 'sendback') return { short: null, over: null, need };
    const have = round5((got.get(po) || 0) + (r.kind === 'receive' ? 1 : -1) * (Number(r.qty) || 0));
    got.set(po, have);
    if (need == null) return NONE;
    /* ⚠️ ตัดไม่ให้ติดลบตอนเทียบ แบบเดียวกับ shortAll:490 (ยอดสะสมใน got ยังเก็บตามจริง)
     * ยอดคืนที่มากกว่ายอดรับเกิดได้ถ้าใบรับเข้าถูกยกเลิกทีหลัง — ปล่อยติดลบแล้วการ์ด
     * จะขึ้น "ขาด 14" ทั้งที่ทั้งใบสั่งมาแค่ 10 และไม่ตรงกับหน้า Mat Follow up (ผู้ตรวจ #117 รอบ 1 ข้อ 2) */
    const d = round5(Math.max(0, have) - need);
    return { short: d < 0 ? round5(-d) : null, over: d > 0 ? d : null, need };
  });
}

/**
 * สรุป Short / Over ราย PO ของรหัสเดียว — ส่วนสรุปบนหน้าการ์ด
 * calcAll = shortAll(..., { all: true }) · เจ้าของเคาะ: ทุก PO ที่มีรหัสนี้ในสูตรและเริ่มรับแล้ว (รวมที่ครบพอดี)
 * follows = เรื่องตามงาน — แนบเรื่องขาด/เกินที่ยังเปิดอยู่ของคู่นั้นไว้ให้เห็น
 */
export function codeShortOver(calcAll, code, follows = []) {
  const c = txt(code).toUpperCase();
  if (!c) return [];
  const open = new Map();
  for (const f of follows || []) {
    if (!f || (f.kind !== 'short' && f.kind !== 'over')) continue;
    const st = statusOf(f);
    if (st === 'open' || st === 'partial') open.set(pairKey(f.po, f.code) + '|' + f.kind, f);
  }
  return (calcAll || [])
    .filter(r => !r.why && r.code === c)
    .map(r => {
      const over = round5(Math.max(0, r.have - r.need));
      return { po: r.po, pn: r.pn, order: r.order, need: r.need, have: r.have,
               short: r.short > 0 ? r.short : 0, over,
               follow: open.get(pairKey(r.po, c) + '|short') || open.get(pairKey(r.po, c) + '|over') || null };
    });
}

/**
 * ยอด Short / Over รวมทุก PO ของรหัสเดียว (เจ้าของสั่ง 16 ต.ค. 2026)
 * ไว้เทียบกับของจริงและข้อมูลของ Delta ว่า over ที่ถืออยู่ยังเท่ากันไหม — เผลอจ่ายของ over ออกไปแล้วมีปัญหาตามมา
 * poRows = codeShortOver(...) · ⚠️ ห้ามบวกคอลัมน์ Short/Over ของแถวในการ์ด — แถวพวกนั้นเป็นยอดสะสมราย PO
 *    PO เดียวรับสามรอบ = สามแถวที่ซ้ำยอดเดิม บวกกันแล้วได้สามเท่า
 * คืน { short, over, pos } · pos = จำนวน PO ที่คิดได้ (0 = ไม่มี PO ไหนคิดได้ ให้ผู้เรียกโชว์ "-")
 */
export function shortOverTotal(poRows) {
  let short = 0, over = 0, pos = 0;
  for (const p of poRows || []) {
    if (!p) continue;
    pos++;
    short += Number(p.short) || 0;
    over += Number(p.over) || 0;
  }
  return { short: round5(short), over: round5(over), pos };
}

/**
 * ตั้งเรื่องคืนจากแถวที่ระบบคำนวณได้
 * ⚠️ ยอดสั่ง · ยอดตามสูตร · ยอดรับ ถูกแช่แข็งลงไปในเรื่องตรงนี้
 *    ใบรับเข้าที่คีย์ทีหลังจะทำให้ยอดของเรื่องที่ตั้งไปแล้วขยับเองถ้าไม่แช่แข็ง
 */
export function fromOverRow(row, { entity, person = '', at = '', unit = '', date = '', follows = null } = {}) {
  if (!row) throw new Error('ไม่มีแถวให้ตั้งเรื่อง');
  if (row.why) throw new Error('แถวนี้คำนวณยอดเกินไม่ได้: ' + row.why);
  if (follows && openPairFor(follows, 'over', entity, row.po, row.code)) {
    throw new Error(`PO ${txt(row.po)} · ${txt(row.code)} มีเรื่องคืนเปิดอยู่แล้ว — ไม่ต้องตั้งซ้ำ`);
  }
  return makeFollow({
    kind: 'over', entity, source: 'auto',
    code: row.code, po: row.po, part_no: row.pn, unit,
    qty: row.over,
    order_qty: row.order, bom_qty: row.bom_qty, recv_qty: row.recv,
    // ⚠️ คนเรียกต้องส่ง date ตามเวลาไทยมาเอง — ค่าตั้งต้นของ makeFollow สไลซ์จาก
    //    toISOString() ซึ่งเป็น UTC ช่วงตีศูนย์ถึงเจ็ดโมงเช้าจะได้ "ตั้งวันที่" เป็นเมื่อวาน
    by: person, now: at, date
  });
}

/**
 * ใบส่งคืน Delta หนึ่งรายการ — คืน makeEntry ให้ผู้เรียกไปบันทึก ไม่เขียนเอง
 *
 * ⚠️ ต้องพกเลข PO ไปด้วย (doc_ref) ของเกินนิยามต่อใบ
 *    ไม่พกไปแล้วยอดที่คืนจะหักกับใบไหนไม่ได้ และ overAll จะเห็นของเกินก้อนเดิมอีกรอบ
 */
export function sendbackEntry(row, { qty, person, device = '', at = '',
                                     reason_code = '', lot = '', note = '' } = {}) {
  if (!row) throw new Error('ไม่มีเรื่องให้คืน');
  if (row.kind !== 'over') throw new Error('คืนของได้เฉพาะเรื่องของเกิน');
  if (row.voided) throw new Error('เรื่องนี้ถูกยกเลิกไปแล้ว');
  const n = Number(qty);
  if (!isFinite(n) || n <= 0) throw new Error('จำนวนที่คืนต้องมากกว่าศูนย์');
  if (round5(n) > remainOf(row)) {
    throw new Error(`คืนได้ไม่เกินยอดที่ค้างอยู่ (${remainOf(row)})`);
  }
  return makeEntry({
    kind: 'sendback', entity: row.entity, material_code: row.code,
    qty: n, lot, doc_kind: 'po', doc_ref: row.po, part_no: row.part_no,
    person, device, at, reason_code, note
  });
}

/**
 * คืนแล้ว ในก้าวเดียว (เจ้าของสั่ง 5 พ.ย. 2026 — แบบเดียวกับ "มาแล้ว" ของ short ไม่ต้องเปิดกล่อง)
 * qty ว่าง = คืนยอดที่ค้างทั้งหมด · ใส่ยอด = คืนบางส่วน · เหตุผลตั้งต้น 'over' · ล็อตไม่บังคับ
 * คืน { rec, entry } — ผู้เรียกบันทึก entry ลงสมุดก่อน แล้วค่อยบันทึก rec (ของออกจากคลังจริงแม้ปิดเรื่องไม่สำเร็จ)
 * ⚠️ at = วันที่คืนจริง (แก้ย้อนหลังได้) → ใช้กับรายการส่งคืนและ done_at · updated_at ยังเป็นเวลาจริง (closeFollow · D5)
 * ⚠️ ต่อท้ายเลขที่รายการส่งคืน ไม่ทับของเดิม — คืนบางส่วนหลายรอบได้ และ "เอากลับ" ยกเลิกตามได้ครบ
 */
export function returnOver(row, { qty, person = '', device = '', at = '', reason_code = 'over', lot = '', note = '' } = {}) {
  if (!txt(person)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครคืนของ');
  const n = qty === '' || qty == null ? remainOf(row) : Number(qty);
  const entry = sendbackEntry(row, { qty: n, person: txt(person), device, at, reason_code, lot, note });
  const rec = closeFollow(row, { qty: n, by: txt(person), doneAt: at });
  rec.return_entry_id = [txt(row.return_entry_id), entry.id].filter(Boolean).join(' ');
  return { rec, entry };
}

/* ══════════ คืนของ แบบ 2 — เอา over ไปทดแทนเรื่อง short ที่ค้าง (เจ้าของสั่ง 27 พ.ย. 2026) ══════════
 * ของไม่ได้ออกจากโรงงาน — ลงเป็นคู่ "ส่งคืนจาก PO ของ over" + "รับเข้า PO ของ short" ยอดเท่ากัน
 * คงคลังรวมจึงเท่าเดิม แต่ยอดเกินของ PO เก่ากับยอดขาดของ PO ใหม่หายไปพร้อมกันตามจริง
 *
 * ⚠️ คู่ผูกกันด้วยเลขที่: รับเข้า = เลขที่ส่งคืน + PAIR_SUFFIX · เลขที่จาก makeEntry เป็นตัวเล็กล้วน
 *    ตัวใหญ่ 'P' ท้ายเลขจึงไม่ชนกับเลขที่ปกติ · ไม่ต้องเพิ่มช่องใหม่ในสมุด (ไม่ต้องแก้ชีต / Apps Script)
 * ⚠️ "เอากลับ" ฝั่งไหนก็ตาม ต้องถอยทั้งคู่ (undoPairs) — ถอยข้างเดียวแล้วยอดคลังเพี้ยนไปเท่ายอดนั้น */
export const PAIR_SUFFIX = 'P';
export const pairIdOf = sendbackId => txt(sendbackId) + PAIR_SUFFIX;

/**
 * ใบที่คู่กับรายการนี้ ถ้ามันมาจาก "คืนของ แบบ 2" (ยังไม่ถูกยกเลิก) · ไม่ใช่คู่ = []
 * ปุ่ม "ยกเลิก" ในการ์ด / แท็บ Log แตะรายการได้ทีละใบ — ยกเลิกข้างเดียวแล้วคงคลังเพี้ยน
 * ไปเท่ายอดที่ทดแทน โดยไม่มีอะไรฟ้อง (ผู้ตรวจ #199 รอบ 3 ข้อ 1) ผู้เรียกต้องยกเลิกคู่ไปด้วย
 * ⚠️ ผูกกันด้วยเลขที่เท่านั้น (รับเข้า = เลขที่ส่งคืน + PAIR_SUFFIX) · เช็กชนิดอีกใบด้วย
 *    เพื่อไม่ให้เลขที่จากทางอื่นที่เผอิญลงท้าย P ถูกนับเป็นคู่
 */
/**
 * แยกรายการที่จะยกเลิกเป็น "คู่ทดแทน" (ส่งคืน + รับเข้าที่ผูกกันด้วยเลขที่) กับ "รายการเดี่ยว"
 * ใช้เขียนกล่องยืนยันของปุ่ม "เอากลับ" ให้ตรงผลจริง — คู่ทดแทนยกเลิกแล้วคงคลังไม่ขยับ · รายการเดี่ยวขยับ
 * (ผู้ตรวจ #199 รอบ 4 ข้อสังเกต 4: กล่องนับใบคู่รวมกับใบส่งคืน แล้วบอกว่าคงคลังจะกลับมา ทั้งที่ไม่ขยับ)
 * คืน { pairs: [ใบส่งคืนของแต่ละคู่], singles: [รายการที่ไม่มีคู่ในชุดนี้] }
 */
export function splitPairs(list = []) {
  const byId = new Map((list || []).filter(Boolean).map(e => [txt(e.id), e]));
  const pairs = [], singles = [];
  for (const e of list || []) {
    if (!e) continue;
    const id = txt(e.id);
    const mate = e.kind === 'sendback' ? byId.get(pairIdOf(id)) : null;
    if (mate && mate.kind === 'receive') { pairs.push(e); continue; }
    if (e.kind === 'receive' && id.endsWith(PAIR_SUFFIX)) {
      const back = byId.get(id.slice(0, -PAIR_SUFFIX.length));
      if (back && back.kind === 'sendback') continue;   // นับไปแล้วผ่านใบส่งคืนของคู่
    }
    singles.push(e);
  }
  return { pairs, singles };
}

export function pairTwins(entries, e) {
  if (!e) return [];
  const id = txt(e.id);
  const pid = e.kind === 'sendback' ? pairIdOf(id)
    : (e.kind === 'receive' && id.endsWith(PAIR_SUFFIX) ? id.slice(0, -PAIR_SUFFIX.length) : '');
  if (!pid) return [];
  const mateKind = e.kind === 'sendback' ? 'receive' : 'sendback';
  return (entries || []).filter(x => x && txt(x.id) === pid && x.kind === mateKind && !x.voided);
}

/**
 * ยอดที่เคยทดแทนให้เรื่อง short ใบนี้ไปแล้วด้วยคู่ "คืนของ แบบ 2 / 3" (ทุกรอบที่ยังไม่ถูกยกเลิก)
 * หาจากสมุดตรง ๆ ไม่ต้องเพิ่มช่องใหม่และไม่ต้องอ่านสตริงของหมายเหตุ:
 * ใบ 'receive' ที่เลขที่ลงท้าย PAIR_SUFFIX · PO + รหัส + นิติบุคคลเดียวกับเรื่อง (A3)
 * และมีใบ 'sendback' คู่ที่ยังไม่ถูกยกเลิก (ตรรกะเดียวกับ splitPairs)
 * ⚠️ ยกเลิกคู่แล้วยอดคืนมาเอง เพราะนับแค่ใบที่ยังไม่ถูกยกเลิกทั้งสองข้าง
 */
export function pairedInQty(entries, short) {
  if (!short || !txt(short.po)) return 0;
  const po = txt(short.po), code = txt(short.code).toUpperCase(), ent = txt(short.entity);
  const byId = new Map((entries || []).filter(Boolean).map(e => [txt(e.id), e]));
  let sum = 0;
  for (const e of entries || []) {
    if (!e || e.voided || e.kind !== 'receive') continue;
    const id = txt(e.id);
    if (!id.endsWith(PAIR_SUFFIX)) continue;
    if (txt(e.doc_ref) !== po || txt(e.material_code).toUpperCase() !== code) continue;
    if (ent && txt(e.entity) !== ent) continue;
    const back = byId.get(id.slice(0, -PAIR_SUFFIX.length));
    if (!back || back.kind !== 'sendback' || back.voided) continue;
    sum = round5(sum + (Number(e.qty) || 0));
  }
  return sum;
}

/**
 * เพดาน PC return ที่ยังเหลือของ PO + รหัสของเรื่อง short ใบนี้ · null = หมายเหตุไฟล์ PO ไม่ได้กำหนดเพดาน
 * ⚠️ เป็นเพดานของ PO ไม่ใช่ของเรื่อง — เรื่องซ้ำหลายใบของ PO + รหัสเดียวกันใช้เพดานก้อนเดียวกันนี้
 * ⚠️ เพดาน "Short N" ในหมายเหตุเป็น **ยอดรวม** ไม่ใช่ต่อการกดบันทึกหนึ่งครั้ง
 *    ไม่หักยอดที่เคยทดแทนไปแล้ว กดสองรอบติดจะทะลุเพดานได้ทุกครั้งที่เพดานมีผล
 *    (ผู้ตรวจ #205 รอบ 2 ข้อ 1) — over ของ PO หนึ่งจะถูกตัดไปลง short อีก PO
 *    มากกว่าที่ Delta อนุญาต แล้วกระทบยอดราย PO กับ Delta ไม่ตรง
 */
export function pcCapLeft(entries, short, cap) {
  if (cap == null || cap === '') return null;
  return Math.max(0, round5(Number(cap) - pairedInQty(entries, short)));
}

/**
 * picks = [{ row: เรื่อง short, qty }] · แถวที่ qty ว่าง / 0 ข้ามไป
 * คืน { overRec, shortRecs, entries } — ผู้เรียกบันทึก entries ลงสมุดก่อน แล้วค่อยบันทึกเรื่อง
 * ⚠️ date/at = วันที่คืนจริง (แก้ย้อนได้) · updated_at ของเรื่องเป็นเวลาจริงตอนกด (now · D5) แบบ returnOver
 * ⚠️ bomOf(เรื่อง short) = bomLeftOf ของ PO ปลายทาง — บังคับส่ง (codex ข้อ 4 · เจ้าของเลือก 9 ธ.ค. 2026)
 *    ยอดรับเข้าฝั่ง PO ปลายทางรวมทุกแถวของ PO + รหัสเดียวกัน ไม่เกินที่ BOM ยังขาด · กติกาเดียวกับ "มาแล้ว" (arriveCap)
 *    คิด BOM ไม่ได้ = คงพฤติกรรมเดิม (ช่องที่เจ้าของเลื่อนไว้ Q2)
 */
export function offsetShorts(over, picks = [], { person = '', device = '', date = '', at = '', now, bomOf } = {}) {
  if (!over || over.kind !== 'over') throw new Error('ใช้ได้กับเรื่อง over เท่านั้น');
  if (typeof bomOf !== 'function') throw new Error('ต้องส่งตัวคิด BOM ของ PO ปลายทาง (bomOf) มาด้วย — ทดแทน short ต้องมีเพดานตาม BOM');
  if (over.voided) throw new Error('เรื่องนี้ถูกยกเลิกไปแล้ว');
  // ต้นทาง over ก็ต้องตรงกับเลข PO (A3 · codex รอบ 2 ข้อ 3) — เดิมตรวจแค่ปลายทาง short ส่งคืนจากสมุดผิดบริษัทได้
  const overWrong = poEntityProblem(over);
  if (overWrong) throw new Error(overWrong);
  if (!txt(person)) throw new Error('ใส่ชื่อผู้คืนก่อน');
  const use = (picks || []).filter(p => p && p.row && Number(p.qty) > 0);
  if (!use.length) throw new Error('ใส่ยอดที่ทดแทนอย่างน้อยหนึ่งแถว');
  let total = 0;
  /* เพดาน "Short N" เป็นยอดรวมของ PO + รหัส ไม่ใช่ต่อเรื่อง short — PO + รหัสเดียวกันมีเรื่อง
   * เปิดค้างได้สองใบ (ฟอร์มคีย์เรื่องเองไม่มีด่านกันซ้ำ · เรื่องซ้ำในชีตมีอยู่แล้ว) ถ้าเทียบ cap
   * ทีละแถว ทั้งสองแถวได้เพดานเต็มใบละ แล้วรวมกันทะลุที่ Delta แจ้งในการกดครั้งเดียว
   * (ผู้ตรวจ #205 รอบ 3 ข้อ 1) จึงต้องรวมยอดด้วยกุญแจ PO + รหัส แล้วเทียบยอดสะสม */
  const capSum = new Map(), bomSum = new Map();
  for (const { row: s, qty, cap } of use) {
    if (s.kind !== 'short' || s.voided) throw new Error('ทดแทนได้เฉพาะเรื่อง short ที่ยังไม่ถูกยกเลิก');
    if (txt(s.entity) !== txt(over.entity)) throw new Error(`short ${txt(s.po)} เป็นของนิติบุคคลอื่น — ทดแทนข้ามนิติบุคคลไม่ได้ (INVARIANTS A3)`);
    if (txt(s.code).toUpperCase() !== txt(over.code).toUpperCase()) throw new Error(`short ${txt(s.po)} เป็นคนละรหัสกับ over`);
    if (!txt(s.po)) throw new Error('เรื่อง short นี้ไม่มีเลข PO — รับเข้าคลังไม่ได้');
    const wrong = poEntityProblem(s);
    if (wrong) throw new Error(wrong);
    const n = round5(Number(qty));
    if (n > remainOf(s)) throw new Error(`short ${txt(s.po)} ทดแทนได้ไม่เกินยอดที่ยังค้าง (${remainOf(s)})`);
    // เพดาน BOM ของ PO ปลายทาง — รวมยอดทุกแถวของ PO + รหัสเดียวกันในการกดครั้งนี้ (แบบเดียวกับ capSum)
    const bk = txt(s.po) + '|' + upTxt(s.code);
    if (!bomSum.has(bk)) {
      const b = bomOf(s);
      if (!b || typeof b !== 'object' || !('left' in b)) throw new Error('bomOf ต้องคืนผลของ bomLeftOf');
      bomSum.set(bk, { b, left: b.left == null ? null : round5(Math.max(0, Number(b.left) || 0)),
                       unit: upTxt(b.unit) || upTxt(s.unit), sum: 0 });
    }
    const bs = bomSum.get(bk);
    // ตรวจหน่วยทุกแถว ไม่ใช่แค่แถวแรกของ PO + รหัส — แถวที่สองหน่วยต่างก็ต้องโดน (codex รอบ 2 ข้อ 4)
    const bad = bomUnitProblem(s, bs.b);
    if (bad) throw new Error(bad);
    if (bs.left != null) {
      bs.sum = round5(bs.sum + n);
      const u = bs.unit ? ' ' + bs.unit : '';
      if (!(bs.left > 0)) throw new Error(`PO ${txt(s.po)} รับ ${txt(s.code)} ครบตาม BOM แล้ว — ทดแทนให้เรื่องนี้ไม่ได้ · เว้นช่องของแถวนี้ไว้`);
      if (bs.sum > bs.left) throw new Error(`short ${txt(s.po)} รับได้ไม่เกิน ${bs.left}${u} — BOM ของ PO นี้ยังขาดอีก ${bs.left}${u}`
        + (bs.sum === n ? '' : ` (รวมทุกเรื่องของ PO นี้ที่ใส่ไว้ ${bs.sum}${u})`) + ' · ลดยอดที่ใส่ลง');
    }
    /* แบบ 3 PC return: "Short N" ในหมายเหตุไฟล์ PO = เพดานของ PO นั้น (เจ้าของสั่ง 27 พ.ย. 2026)
     * ⚠️ เพดานเป็นยอดรวมของ PO นั้น ไม่ใช่ต่อครั้งและไม่ใช่ต่อเรื่อง ผู้เรียกต้องส่ง cap ที่หัก
     *    ยอดที่เคยทดแทนไปแล้วเข้ามา (pcCapLeft) · ส่งเพดานดิบเข้ามา ด่านนี้จะบังคับแค่ต่อครั้ง
     *    แล้วกดสองรอบติดทะลุได้ · ยอดของหลายเรื่องใน PO เดียวกันรวมกันที่นี่ (capSum) */
    if (cap != null) {
      const key = txt(s.po) + '|' + txt(s.code).toUpperCase();
      const got = capSum.get(key) || { cap: Number(cap), sum: 0 };
      got.cap = Math.min(got.cap, Number(cap));
      got.sum = round5(got.sum + n);
      capSum.set(key, got);
      if (got.sum > got.cap) throw new Error(got.sum === n
        ? `short ${txt(s.po)} PC return ได้ไม่เกิน ${got.cap} ตามหมายเหตุในไฟล์ PO`
        : `short ${txt(s.po)} PC return รวมทุกเรื่องของ PO นี้ ${got.sum} เกินเพดาน ${got.cap} ตามหมายเหตุในไฟล์ PO — ลดยอดที่ใส่ลง`);
    }
    total = round5(total + n);
  }
  if (total > remainOf(over)) throw new Error(`รวมทดแทน ${total} เกินยอด over ที่ยังค้าง (${remainOf(over)})`);
  const day = txt(date) || txt(at).slice(0, 10);
  const entries = [], shortRecs = [], backIds = [];
  for (const { row: s, qty, tag } of use) {
    const n = round5(Number(qty));
    const via = txt(tag) ? `คืนของ · ${txt(tag)}` : 'คืนของ';   // แบบ 3 ติดป้าย PC / MC RETURN ให้ตามรอยได้
    const back = makeEntry({
      kind: 'sendback', entity: over.entity, material_code: over.code, qty: n,
      doc_kind: 'po', doc_ref: txt(over.po), part_no: txt(over.part_no), reason_code: 'carry',
      at: txt(at) || undefined, person: txt(person), device, note: `ทดแทน short PO ${txt(s.po)} (${via})`
    });
    const recv = makeEntry({
      id: pairIdOf(back.id), kind: 'receive', entity: s.entity, material_code: s.code, qty: n,
      lot: day || '(ไม่ระบุ)', doc_kind: 'po', doc_ref: txt(s.po), part_no: txt(s.part_no),
      at: txt(at) || undefined, person: txt(person), device, note: `ทดแทนจาก over PO ${txt(over.po)} (${via})`
    });
    entries.push(back, recv);
    backIds.push(back.id);
    const rec = closeFollow(s, { qty: n, by: txt(person), at: now, doneAt: at });
    rec.receive_entry_id = [txt(s.receive_entry_id), recv.id].filter(Boolean).join(' ');
    shortRecs.push(rec);
  }
  const overRec = closeFollow(over, { qty: total, by: txt(person), at: now, doneAt: at });
  overRec.return_entry_id = [txt(over.return_entry_id), ...backIds].filter(Boolean).join(' ');
  return { overRec, shortRecs, entries };
}

/**
 * ถอยคู่ของ "คืนของ แบบ 2" — hit = รายการที่ฝั่งที่กด "เอากลับ" กำลังยกเลิก
 *   side 'over'  → หา "รับเข้า" คู่ของส่งคืนแต่ละใบ · ยกเลิก + ลดยอดที่ปิดไว้ของเรื่อง short เจ้าของ
 *   side 'short' → หา "ส่งคืน" คู่ของรับเข้าแต่ละใบ · ยกเลิก + ลดยอดที่ปิดไว้ของเรื่อง over เจ้าของ
 * ลดแค่ยอดของคู่นั้น ไม่เปิดทั้งเรื่อง — อีกฝั่งอาจได้ยอดมาจากทางอื่นด้วย · คืน { voids, recs }
 */
function undoPairs(hit, entries, follows, { side, by, at }) {
  const byId = new Map((entries || []).filter(Boolean).map(e => [e.id, e]));
  const recs = new Map(), voids = [];
  const now = txt(at) || new Date().toISOString();
  for (const e of hit || []) {
    const id = String(e.id);
    const pid = side === 'over' ? pairIdOf(id)
      : (id.endsWith(PAIR_SUFFIX) ? id.slice(0, -PAIR_SUFFIX.length) : '');
    const mate = pid && byId.get(pid);
    if (!mate || mate.voided) continue;
    voids.push(voidEntry(mate, { by: txt(by), reason: side === 'over'
      ? 'เอาเรื่อง over กลับ — ยกเลิกคู่ทดแทน short' : 'เอาเรื่อง short กลับ — ยกเลิกคู่ทดแทนจาก over' }));
    const kind = side === 'over' ? 'short' : 'over';
    const field = side === 'over' ? 'receive_entry_id' : 'return_entry_id';
    const own = [...recs.values()].find(f => idsOf(f[field]).includes(pid))
      || (follows || []).find(f => f && f.kind === kind && !f.voided && idsOf(f[field]).includes(pid));
    if (!own) continue;
    recs.set(own.id, backOff(own, field, pid, mate.qty, { by, now, why: `ยกเลิกคู่ทดแทน ${mate.qty}` }));
  }
  return { voids, recs: [...recs.values()] };
}

/* ถอยยอดที่ปิดไว้ของเรื่องหนึ่งเรื่อง เมื่อรายการที่ผูกไว้ในช่อง field ถูกยกเลิก
 * ลดแค่ยอดของรายการนั้น ไม่เปิดทั้งเรื่อง (คืนหลายรอบแล้วยกเลิกรอบเดียว = เหลือรอบที่ยังอยู่)
 * ร่องรอยต่อท้าย note แบบเดียวกับ "เอากลับ" — ใช้ร่วมกันระหว่าง undoPairs กับ storiesOfVoid */
function backOff(own, field, id, qty, { by, now, why }) {
  const q = round5(Number(own.qty) || 0);
  const done_qty = round5(Math.max(0, (Number(own.done_qty) || 0) - (Number(qty) || 0)));
  const done = q > 0 ? done_qty >= q : false;
  return { ...own, done_qty, done, done_at: done ? own.done_at : '', done_by: done ? own.done_by : '',
    [field]: idsOf(own[field]).filter(x => x !== id).join(' '), updated_at: now,
    note: joinNote(own.note, `${REOPEN_MARK}${localDate(now)} โดย ${txt(by) || 'ไม่ระบุชื่อ'} (${why})`) };
}

/**
 * ยกเลิกรายการด้วยปุ่ม "ยกเลิก" (แท็บ Log / การ์ด) → เรื่อง over / short ที่ผูกรายการนั้นไว้ถอยตาม
 * (เจ้าของเลือกแบบ ก · 2 ธ.ค. 2026 — เจอจริง: ยกเลิกส่งคืนที่ Log แล้วเรื่อง over ยังขึ้น "คืนแล้ว"
 *  พร้อมกับขึ้นที่ "ต้องตั้งเรื่อง" อีกที่ ดูเหมือน over ซ้ำ)
 *   over  ผูกส่งคืนไว้ที่ return_entry_id (คืนของ แบบ 1 · ฝั่งส่งคืนของแบบ 2 / 3)
 *   short ผูกรับเข้าไว้ที่ receive_entry_id (กด "มาแล้ว" · ฝั่งรับเข้าของแบบ 2 / 3)
 * voided = ทุกใบที่กำลังยกเลิก (ใบที่กด + ใบที่ยกเลิกตาม เช่นคู่ทดแทน) · อ่านแค่ id · qty · entity
 * ⚠️ นิติบุคคลของเรื่องต้องตรงกับของรายการ (A3) · เรื่องที่ยกเลิกไปแล้วไม่แตะ
 * คืนเรื่องที่ต้องบันทึก (สำเนาใหม่ ไม่แก้ follows เดิม) · ไม่มีเรื่องผูก = []
 */
export function storiesOfVoid(voided, follows, { by = '', at = '' } = {}) {
  const now = txt(at) || new Date().toISOString();
  const recs = new Map();
  for (const e of voided || []) {
    if (!e || !txt(e.id)) continue;
    const id = txt(e.id);
    for (const [kind, field] of [['over', 'return_entry_id'], ['short', 'receive_entry_id']]) {
      const hit = f => f && f.kind === kind && !f.voided && txt(f.entity) === txt(e.entity) && idsOf(f[field]).includes(id);
      const own = [...recs.values()].find(hit) || (follows || []).find(hit);
      if (!own) continue;
      recs.set(own.id, backOff(own, field, id, e.qty, { by, now, why: `ยกเลิกรายการที่ผูกไว้ ${e.qty}` }));
    }
  }
  return [...recs.values()];
}

/**
 * คนกดยกเลิกใบรับเข้าไม่ได้ (เจ้าของสั่ง 8 ธ.ค. 2026 "ทุกอย่างต้องเป็นไปตามไฟล์" · 9 ธ.ค. นำเข้าผิดไม่ต้องมีทางแก้ ยอดจากไฟล์ถือว่าถูกเสมอ)
 * คืนข้อความบอกทางออกตามที่มาของใบ (G3) · ชนิดอื่นคืน '' = ยกเลิกได้ตามเดิม
 * ใช้ที่ทางเข้าเท่านั้น (askVoid · doVoid) — ระบบยังยกเลิกใบรับเข้าเองได้ตามเดิม ไม่ผ่านตัวนี้:
 *   "เอากลับ" เรื่อง short (reopenShort) · ยกเลิกส่งคืนที่คู่กัน (voidBundle → pairTwins) · "เอากลับ" ฝั่ง over (undoPairs)
 * ⚠️ แยกที่มาจากเลขที่ ไม่อ่าน note — คู่ทดแทน = เลขที่ลงท้าย PAIR_SUFFIX · ใบ "มาแล้ว" = อยู่ใน receive_entry_id ของเรื่อง short
 *   คู่ทดแทนก็อยู่ใน receive_entry_id ด้วย จึงเช็กคู่ก่อน (ทางที่ยกเลิกได้ทั้งคู่ในครั้งเดียว)
 */
export function userVoidBlock(e, follows = []) {
  if (!e || e.kind !== 'receive') return '';
  const id = txt(e.id);
  const head = 'ใบรับเข้ายกเลิกไม่ได้ — ';
  if (id.endsWith(PAIR_SUFFIX)) return head + 'ใบนี้คู่กับการคืนของ ยกเลิกที่แถว "ส่งคืน Delta" ที่คู่กัน ใบรับเข้าจะถูกยกเลิกตามให้เอง';
  /* ข้อความตามสถานะของเรื่อง (codex ใบ 3 ข้อ 2–3 · เจ้าของเลือก 13 ธ.ค. 2026) — "เอากลับ" มีเฉพาะเรื่องที่ปิดแล้ว
   * และย้อนทุกรอบที่รับผ่านเรื่องนั้น (reopenShort) · เรื่องที่ยกเลิกไปแล้วยังเก็บเลขใบไว้ — นับเป็นที่มาด้วย ไม่งั้นขึ้นว่าเป็นใบจากไฟล์ */
  const linked = (follows || []).filter(f => f && f.kind === 'short' && idsOf(f.receive_entry_id).includes(id));
  const story = linked.find(f => !f.voided) || linked[0];
  const via = 'ใบนี้มาจากปุ่ม "มาแล้ว" ของเรื่อง short';
  if (story && story.voided) return head + via + ' ที่ยกเลิกไปแล้ว — ยกเลิกใบนี้ไม่ได้';
  if (story && statusOf(story) === 'done') return head + via + ' ย้อนได้ด้วยปุ่ม "เอากลับ" ที่เรื่องนั้น (หน้า short รอส่ง ปุ่ม "ปิดแล้ว") — ย้อนทุกรอบที่รับของเรื่องนั้น';
  if (story) return head + via + ' — ย้อนได้เมื่อเรื่องปิดแล้ว ด้วยปุ่ม "เอากลับ" (ย้อนทุกรอบที่รับของเรื่องนั้น)';
  return head + 'ยอดรับเข้าเป็นไปตามไฟล์';
}

/**
 * คำเตือนในกล่องคืนของ · คืน '' ถ้าไม่ต้องเตือน
 * ⚠️ ข้อพวกนี้เตือนได้ ห้ามบล็อก (INVARIANTS A4) · "ไม่มีคำเตือน" ต้องไม่แปลว่า "ตรวจแล้ว" — เทียบไม่ได้ก็ต้องบอก
 *    คืนเกินยอดที่เกินจริง ไม่อยู่ที่นี่แล้ว — บล็อกที่ returnOverProblem (เจ้าของสั่ง 8 ธ.ค. 2026)
 * after = ยอดคงคลังหลังคืน · short = shortOfPo(...) · shortWhy = shortWhyOf(...) (ว่าง = เทียบได้)
 */
export function returnOverWarn({ after = 0, short = [], shortWhy = '' } = {}) {
  const out = [];
  if (Number(after) < 0) out.push(`ยอดคงคลังจะติดลบเป็น ${round5(Number(after))} — ตรวจก่อนว่ายอดรับเข้าครบหรือยัง`);
  if ((short || []).length) {
    out.push(`PO ใบนี้ยังรับมาไม่ครบตามสูตรอีก ${short.length} รหัส (`
      + short.slice(0, 4).map(x => `${x.code} ขาด ${x.miss}`).join(', ') + (short.length > 4 ? ' …' : '')
      + ') — ดูให้แน่ก่อนว่าไม่ได้คีย์รับเข้าผิดใบ');
  } else if (txt(shortWhy)) {
    out.push(`เทียบไม่ได้ว่าใบนี้รับมาครบตามสูตรหรือยัง — ${txt(shortWhy)}`);
  }
  return out.join('\n\n');
}

/** ยอดเกินที่ระบบคิดได้ เป็นข้อความ · ติดลบ = คืนไปเกินแล้ว (พูดให้คนอ่านเข้าใจ ไม่ใช่ "เกินจริง -2" เฉย ๆ)
 *  back = ยอดที่คืนไปรวมของคู่นั้น — ติดลบแยกเป็น "คืนไปเกินแล้ว" (ไม่เกินยอดที่คืนจริง · overReturned) กับ "รับยังไม่ถึงสูตร"
 *  เดิมพูด −110 (คืนไปเกินแล้ว 110) ทั้งที่คืนออกไปแค่ 60 อีก 50 คือรับยังไม่ครบ (เจ้าของสั่ง 6 ธ.ค. 2026 · ข้อสังเกตผู้ตรวจ #236)
 *  back null (คนเรียกไม่รู้ยอดคืน) = พูดแบบเดิม */
function overTxt(o, back = null) {
  const n = round5(Number(o));
  if (n >= 0) return String(n);
  if (back == null) return `${n} (คืนไปเกินแล้ว ${round5(-n)})`;
  const { back: x, lack } = overSplit({ over: n, sentBack: back });
  return '0 (' + [x > 0 ? `คืนไปเกินแล้ว ${x}` : '', lack > 0 ? `รับยังไม่ถึงสูตรอีก ${lack}` : ''].filter(Boolean).join(' · ') + ')';
}

/** ยอดเกินจริงติดลบ (over = รับ − คืนไปรวม − ตามสูตร) แยกเป็นสองก้อน: คืนไปเกิน (ไม่เกินยอดที่คืนจริง · overReturned) + รับยังไม่ครบสูตร
 *  ใช้ทั้งคำเตือน (overTxt) และช่อง "ยอดที่เกินจริงตอนนี้" ของหน้า over รอคืน — เดิมช่องนั้นขึ้น "ขาด 20" ทั้งก้อน
 *  ทั้งที่ 16 คือคืนไปเกิน ขาดสูตรจริงแค่ 4 (เรื่องเดียวกับ #242) · over ≥ 0 / คิดไม่ได้ = 0 ทั้งคู่ */
export function overSplit(c) {
  const n = c && c.over != null && isFinite(Number(c.over)) ? round5(Number(c.over)) : 0;
  if (!(n < 0)) return { back: 0, lack: 0 };
  const back = overReturned({ sentBack: c.sentBack == null ? null : Number(c.sentBack), over: n });
  return { back, lack: round5(-n - back) };
}

/* ══════════ over: ยอดเกินลดลงหลังตั้งเรื่อง (เจ้าของสั่ง 8 ธ.ค. 2026) ══════════
 * พนักงานตั้งเรื่อง over แล้วไปยกเลิกรับเข้า (คีย์ซ้ำ · คีย์ผิด PO) → ของเกินจริงน้อยกว่ายอดที่ค้างในเรื่อง
 * เดิมจอไม่บอก (เรื่องที่เปิดอยู่ซ่อนแถวคำนวณของคู่นั้น) และกล่องคืนแค่เตือน → คืนตามยอดเรื่อง = ตัดสต็อกเกินของจริง
 * เจ้าของเลือก 4 ข้อ: โชว์ยอดที่เกินจริงข้างยอดค้าง + ป้าย · ปุ่มลดยอด / ปิดเรื่อง · ปุ่มกรอง · บล็อกคืนเกินยอดที่เกินจริง
 *
 * ลดยอด = ยกเลิกเรื่องเดิม (ไม่ลบ B1 · ระบบเขียนเหตุผลให้) แล้วตั้งเรื่องใหม่ด้วยยอดที่เกินจริง — ประวัติอยู่ครบในไทม์ไลน์ ?
 * ⚠️ เหตุผลขึ้นต้นด้วย DROP_WHY (short = DROP_WHY_SHORT) + "จาก X เหลือ N" ตายตัว — stopGate / restartOver / restartShort อ่าน N เป็นเพดานแทนยอดค้าง X
 *    ไม่งั้นเรื่องที่ปิดตอนเกินจริง 0 จะกันการ์ด "ต้องตั้งเรื่อง" ไว้จนเกินถึง X (ของเกินก้อนใหม่หายเงียบ)
 *    และ "กลับมาติดตาม" จะได้ยอดเก่า X กลับมา · ไม่ต้องเพิ่มช่องในชีต (ไม่แตะ Apps Script)
 */
export const DROP_WHY = 'ยอดเกินลดลงจาก';
/** คำนำหน้าเดียวกันของ short (ยอดขาดจริงน้อยกว่ายอดค้าง) — DROP_RE อ่านได้ทั้งสองแบบ เพดานกับ "กลับมาติดตาม" จึงใช้ N เหมือนกัน */
export const DROP_WHY_SHORT = 'ยอดขาดลดลงจาก';
export const DROP_NEW_NOTE = 'ตั้งใหม่ตามยอดจริง';
// ทนจุลภาคในเลข ("เหลือ 1,200") — ตัวเขียน (overDropFix) ไม่ใส่จุลภาค แต่เหตุผลที่คนพิมพ์มืออาจมี · ไม่งั้นอ่านได้ 1
const DROP_RE = /^ยอด(เกิน|ขาด)ลดลงจาก (-?[\d.,]+) เหลือ ([\d.,]+)/;
/** ยอดเกิน / ขาดจริงตอนกดลดยอด (N) ของเรื่องที่ปิดด้วยการลดยอด · null = ไม่ใช่เรื่องแบบนั้น
 *  "ขาด" นับเฉพาะเรื่อง short · "เกิน" เฉพาะเรื่อง over — คำนำหน้าไม่ตรงชนิดเรื่อง (คนพิมพ์มือ) = ยกเลิกธรรมดา */
export function dropToOf(f) {
  if (stopMarkOf(f) !== 'cancel') return null;
  const m = DROP_RE.exec(stopWhy(f));
  if (!m || f.kind !== (m[1] === 'ขาด' ? 'short' : 'over')) return null;
  const n = Number(m[3].replace(/,/g, ''));
  return isFinite(n) ? round5(n) : null;
}
/** เพดาน "ไม่ขึ้นอีก" / ยอดกลับมาติดตาม ของเรื่องที่หยุดไว้ — ลดยอดแล้ว = N · ที่เหลือ = ยอดค้างตอนกด */
export function stopRemainOf(f) {
  const to = dropToOf(f);
  return to == null ? remainOf(f) : to;
}

/**
 * ตัวจับร่วมของ overDrops / shortDrops — เรื่องที่ยังเปิด (open / partial · ไม่ยกเลิก) ชนิด kind ของนิติบุคคลนี้
 * คืน [{ f, c }] · c = calcOf(po, code) ที่คิดได้ (null / why = ข้าม)
 * ⚠️ คู่ที่มีเรื่องเปิดซ้อนกันหลายเรื่องไม่จับ — แบ่งยอดให้เรื่องไหนไม่ได้ · การ์ด "เรื่องซ้ำที่ค้างอยู่" จัดการก่อน
 */
function dropsOf(follows, kind, calcOf, entity) {
  if (!txt(entity) || typeof calcOf !== 'function') return [];
  const open = (follows || []).filter(f => f && f.kind === kind && f.entity === entity && !f.voided
                                           && ['open', 'partial'].includes(statusOf(f)));
  const n = new Map();
  for (const f of open) { const k = pairKey(f.po, f.code); n.set(k, (n.get(k) || 0) + 1); }
  const out = [];
  for (const f of open) {
    if (n.get(pairKey(f.po, f.code)) > 1) continue;
    const c = calcOf(f.po, f.code);
    if (!c || c.why) continue;
    out.push({ f, c });
  }
  return out;
}

/**
 * เรื่อง over ที่ยอดเกินจริงตอนนี้น้อยกว่ายอดที่ยังค้าง — คืน Map(id → { remain, real, to })
 * calcOf(po, code) = แถว overAll (withVoided) ของคู่นั้น · null / why = คิดไม่ได้ ไม่จับ
 *   real = รับเข้า − คืนไปแล้ว − ตาม BOM (ติดลบได้) · to = ยอดที่ควรค้าง (ไม่ต่ำกว่า 0)
 * ⚠️ คู่ที่มีเรื่องเปิดซ้อนกันหลายเรื่องไม่จับ — แบ่งยอดเกินให้เรื่องไหนไม่ได้ · การ์ด "เรื่องซ้ำที่ค้างอยู่" จัดการก่อน
 * ⚠️ ยอดเกิน "เพิ่มขึ้น" หลังตั้งเรื่องไม่อยู่ในนี้ (เจ้าของยังไม่ได้สั่ง)
 * เกินจริงต่ำกว่า OVER_MIN (เศษ) = ถือ 0 → ปิดเรื่อง ไม่ตั้งเรื่องใหม่ (เจ้าของตอบ 11 ธ.ค. 2026 ข้อ 6 · เกณฑ์ 5.2)
 */
export function overDrops(follows, calcOf, { entity } = {}) {
  const out = new Map();
  for (const { f, c } of dropsOf(follows, 'over', calcOf, entity)) {
    if (c.over == null || !isFinite(Number(c.over))) continue;
    const remain = remainOf(f), real = round5(Number(c.over));
    if (real > remain - 5e-4) continue;
    out.set(f.id, { remain, real, to: real < OVER_MIN ? 0 : Math.max(0, real) });
  }
  return out;
}

/**
 * เรื่อง short ที่ยอดขาดจริงตอนนี้น้อยกว่ายอดที่ยังค้าง — คืน Map(id → { remain, real, to }) รูปเดียวกับ overDrops
 * calcOf(po, code) = แถว shortAll(..., { all: true }) ทั้งแถว (ต้อง all ไม่งั้นแถว tiny ไม่ถูกคืน)
 *   real = ยอดขาดตามสูตร (c.short) · to = ยอดที่ควรค้าง
 * ⚠️ เรื่องที่ไม่บอกจำนวน (qty 0 · ยอดค้าง 0) ไม่จับ — ไม่มียอดให้ลด
 * ⚠️ แถวเศษ (c.tiny จาก shortAll · เกณฑ์เศษของหน่วย เฉพาะที่รับมาแล้วบ้าง) = ถือว่าขาด 0 และนับว่าต่างเสมอ (เกณฑ์ 4.6)
 *    ห้ามใช้ 0.0005 เป็นเกณฑ์เศษ — นั่นคือเกณฑ์ "เท่ากัน" ของการปัด (A2)
 */
export function shortDrops(follows, calcOf, { entity } = {}) {
  const out = new Map();
  for (const { f, c } of dropsOf(follows, 'short', calcOf, entity)) {
    if (c.short == null || !isFinite(Number(c.short))) continue;
    const remain = remainOf(f), real = round5(Number(c.short)), tiny = c.tiny === true;
    if (!(remain > 0)) continue;
    if (!tiny && real > remain - 5e-4) continue;
    out.set(f.id, { remain, real, to: tiny ? 0 : Math.max(0, real) });
  }
  return out;
}

/**
 * เหตุที่ยอดเกิน / ขาดลดลง หลังตั้งเรื่อง + ยอดตาม BOM ที่เปลี่ยน
 * คืน [{ at, act: 'recv' | 'void-recv' | 'back' | 'bom', qty, by, why, from }] เรียงตามเวลาที่คีย์จริง (created_at)
 * calc = แถวคำนวณตอนนี้ (ใช้เทียบ BOM กับที่แช่ไว้ตอนตั้งเรื่อง) · over = แถว overAll (bom_qty) · short = แถว shortAll (need)
 *   over: รับเข้า / ยกเลิกรับเข้า / ส่งคืนที่ไม่ใช่ของเรื่องนี้ (return_entry_id)
 *   short: รับเข้า / ยกเลิกรับเข้า ที่ไม่ใช่ของปุ่ม "มาแล้ว" · ไม่นับ sendback (ของฝั่ง over · เกณฑ์ 5.8)
 *     ⚠️ ตัดรับเข้าที่ id อยู่ใน receive_entry_id ของทุกเรื่อง short ของคู่ + นิติบุคคลนี้ รวมที่ยกเลิกแล้ว (ส่ง follows)
 *        ไม่ส่ง follows = ใช้แค่ของ row · "ยกเลิกรับเข้า" ยังนับ (ข้อมูลเก่า / ระบบยกเลิกเองตอนเอากลับ — H4)
 */
export function overDropCauses(row, entries, calc = null, { follows = null } = {}) {
  if (!row) return [];
  const short = row.kind === 'short';
  const k = pairKey(row.po, row.code), at = txt(row.created_at), out = [];
  const own = new Set(idsOf(short ? row.receive_entry_id : row.return_entry_id));
  if (short) {
    for (const f of follows || []) {
      if (f && f.kind === 'short' && f.entity === row.entity && pairKey(f.po, f.code) === k) {
        for (const id of idsOf(f.receive_entry_id)) own.add(id);
      }
    }
  }
  for (const e of entries || []) {
    if (!e || e.entity !== row.entity || pairKey(e.doc_ref, e.material_code) !== k) continue;
    if (e.kind !== 'receive' && (short || e.kind !== 'sendback')) continue;
    const q = round5(Number(e.qty) || 0), made = txt(e.created_at) || txt(e.at);
    if (e.kind === 'sendback') {
      if (!e.voided && !own.has(e.id) && made > at) out.push({ at: made, act: 'back', qty: q, by: txt(e.person), why: '' });
      continue;
    }
    if (made > at && !(short && own.has(e.id))) out.push({ at: made, act: 'recv', qty: q, by: txt(e.person), why: '' });
    if (e.voided && txt(e.void_at) > at) out.push({ at: txt(e.void_at), act: 'void-recv', qty: q, by: txt(e.void_by), why: txt(e.void_reason) });
  }
  out.sort((a, b) => a.at.localeCompare(b.at));
  const was = row.bom_qty == null || row.bom_qty === '' ? null : Number(row.bom_qty);
  const nowBom = calc ? (short ? calc.need : calc.bom_qty) : null;
  if (nowBom != null && was != null && isFinite(was) && Math.abs(round5(was) - round5(Number(nowBom))) >= 5e-4) {
    out.push({ at: '', act: 'bom', qty: round5(Number(nowBom)), by: '', why: '', from: round5(was) });
  }
  return out;
}
const CAUSE_TXT = { recv: 'รับเข้า', 'void-recv': 'ยกเลิกรับเข้า', back: 'ส่งคืน' };
function causeLine(c) {
  if (c.act === 'bom') return `ยอดตาม BOM ${c.from} → ${c.qty}`;
  return `${CAUSE_TXT[c.act]} ${c.qty}` + (c.why ? ` (${c.why})` : '');
}
/** เหตุผลที่ระบบเขียนตอนลดยอด — "<คำนำหน้า> X เหลือ N · สาเหตุสูงสุด 3 บรรทัด" เลขดิบไม่มีจุลภาค (DROP_RE อ่านกลับ) */
function dropWhy(prefix, d, causes) {
  const lines = causes.map(causeLine);
  return `${prefix} ${d.remain} เหลือ ${d.to}` + (lines.length ? ' · ' + lines.slice(0, 3).join(' · ') + (lines.length > 3 ? ' …' : '') : '');
}
/* ⚠️ เรื่องใหม่ต้องตั้ง "หลัง" เวลายกเลิกเรื่องเดิมจริง ๆ — ตั้งมิลลิวินาทีเดียวกันแล้ว stoppedOf / stopGate ไม่นับว่ามีเรื่องใหม่
 *    เรื่องเดิมจะค้างในปุ่มกรอง "ยกเลิกแล้ว" คู่กับเรื่องใหม่ที่รอคืน (เจอตอนกดทดสอบ 8 ธ.ค. 2026) */
const afterVoid = (old, at) => txt(at) > old.void_at ? txt(at) : new Date(Date.parse(old.void_at) + 1).toISOString();
/* เรื่องฉบับล่าสุดที่จะยกเลิก + ด่านกดซ้อน — follows = ข้อมูลล่าสุดตอนกด (ไม่ส่ง = ใช้ row ตามเดิม)
 * ⚠️ ต้องยกเลิกฉบับใน follows ไม่ใช่ row ที่จอถือไว้ — อีกเครื่องกด "มาแล้ว" / "คืนแล้ว" แล้วซิงค์เข้ามาก่อนยืนยัน
 *    ยกเลิกจากสำเนาเก่าแล้ว done_qty / receive_entry_id / return_entry_id ถูกทับกลับเป็นค่าเก่า ประวัติหาย (codex 16 ธ.ค. 2026 ข้อ 1)
 * ⚠️ อีกแท็บ / เครื่องลดไปแล้ว (เรื่องนี้ยกเลิก หรือมีเรื่องเปิดอื่นของคู่นี้) = โยน ไม่เขียนอะไร */
function dropGate(row, kind, follows) {
  if (!follows) return row;
  const cur = follows.find(f => f && f.id === row.id) || row;
  const other = openPairFor(follows.filter(f => f && f.id !== row.id), kind, cur.entity, cur.po, cur.code);
  if (cur.voided || other) {
    throw new Error(`PO ${txt(cur.po)} · ${txt(cur.code)} ถูกลดยอด / ยกเลิกไปแล้ว หรือมีเรื่อง ${kind} อื่นเปิดอยู่ (อาจกดจากอีกแท็บหรืออีกเครื่อง)`
      + ' — ดูยอดค้างในแถวของเรื่องที่เปิดอยู่ หรือจัดการที่การ์ด "เรื่องซ้ำที่ค้างอยู่" ก่อน');
  }
  return cur;
}

/**
 * ลดยอดเรื่องให้เท่ายอดที่เกินจริง — คืน { old, fresh } ให้ผู้เรียกบันทึก old ก่อน แล้วค่อย fresh
 *   old   = เรื่องเดิมยกเลิก (ปุ่มกรอง "ยกเลิกแล้ว") เหตุผล "ยอดเกินลดลงจาก X เหลือ N · เหตุ…"
 *   fresh = เรื่องใหม่ยอด N (null เมื่อ N = 0 = ปิดเรื่อง ไม่เกินแล้ว)
 * ⚠️ บันทึก fresh ไม่สำเร็จ กู้ได้ด้วย "กลับมาติดตาม" ที่เรื่องเดิม — ได้ยอด N (stopRemainOf) ไม่ใช่ X
 * ⚠️ follows = ข้อมูลล่าสุดตอนกด — ยกเลิกฉบับล่าสุด · กดซ้อนจากอีกแท็บ / เครื่อง = ไม่เขียนอะไร (dropGate)
 */
export function overDropFix(row, calc, entries, { by = '', at = '', date = '', follows = null } = {}) {
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครแก้ยอด');
  if (!row || row.kind !== 'over') throw new Error('ใช้ได้กับเรื่อง over เท่านั้น');
  const cur = dropGate(row, 'over', follows);
  const d = overDrops(follows || [cur], () => calc, { entity: cur.entity }).get(cur.id);
  if (!d) throw new Error('ยอดเกินจริงไม่ได้น้อยกว่ายอดที่ค้างแล้ว — ไม่ต้องแก้');
  const old = cancelStop(cur, 'over', { by, why: dropWhy(DROP_WHY, d, overDropCauses(cur, entries, calc)) }, true);
  const fresh = d.to > 0 ? makeFollow({
    kind: 'over', entity: cur.entity, source: txt(cur.source) || 'auto',
    code: cur.code, po: cur.po, part_no: cur.part_no, unit: cur.unit, qty: d.to,
    order_qty: calc.order != null ? calc.order : cur.order_qty, bom_qty: calc.bom_qty, recv_qty: calc.recv,
    note: DROP_NEW_NOTE, by, now: afterVoid(old, at), date
  }) : null;
  return { old, fresh, drop: d };
}

/**
 * ลดยอดเรื่อง short ให้เท่ายอดที่ขาดจริง — ท่าเดียวกับ overDropFix · คืน { old, fresh, drop } บันทึก old ก่อน fresh
 *   calc = แถว shortAll(..., { all: true }) ของคู่นี้ · fresh แช่ order / need / have ตอนลด (shortDiffExplainer อ่าน)
 * ⚠️ ไม่สร้างรายการในสมุด ไม่เรียก "มาแล้ว" — คลังไม่เปลี่ยน (A1 · H1)
 * ⚠️ ด่านนิติบุคคลต้องมาก่อนตัวจับ — shortDrops กรองแถวไม่มีนิติบุคคลทิ้ง แล้วจะได้ข้อความ "ไม่ต้องแก้" ที่ไม่บอกทาง (A3)
 * ⚠️ follows = ข้อมูลล่าสุดตอนกด — ยกเลิกฉบับล่าสุด · กดซ้อนจากอีกแท็บ / เครื่อง = ไม่เขียนอะไร (dropGate)
 */
export function shortDropFix(row, calc, entries, { by = '', at = '', date = '', follows = null } = {}) {
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครแก้ยอด');
  if (!row || row.kind !== 'short') throw new Error('ใช้ได้กับเรื่อง short เท่านั้น');
  const cur = dropGate(row, 'short', follows);
  if (!txt(cur.entity)) cancelStop(cur, 'short', { by, why: DROP_WHY_SHORT }, true);   // โยนข้อความเดิมที่บอกทาง (ปุ่ม "เป็นของ")
  const d = shortDrops(follows || [cur], () => calc, { entity: cur.entity }).get(cur.id);
  if (!d) throw new Error('ยอดขาดจริงไม่ได้น้อยกว่ายอดที่ค้างแล้ว — ไม่ต้องแก้');
  const why = dropWhy(DROP_WHY_SHORT, d, overDropCauses(cur, entries, calc, { follows }));
  const old = cancelStop(cur, 'short', { by, why }, true);
  const fresh = d.to > 0 ? makeFollow({
    kind: 'short', type: txt(cur.type) || 'ขาด', entity: cur.entity, source: txt(cur.source) || 'auto',
    code: cur.code, po: cur.po, part_no: cur.part_no, unit: cur.unit, eta: cur.eta, qty: d.to,
    order_qty: calc.order, bom_qty: calc.need, recv_qty: calc.have,
    note: DROP_NEW_NOTE, by, now: afterVoid(old, at), date
  }) : null;
  return { old, fresh, drop: d };
}

/**
 * คืนเกินยอดที่เกินจริงตอนนี้ = บันทึกไม่ได้ (เจ้าของสั่ง 8 ธ.ค. 2026 — เดิมเตือนเฉย ๆ ตามที่เคาะไว้ 5 พ.ย.)
 * ใช้ทั้ง 3 แบบของกล่องคืนของ (คืน Delta · ทดแทน short · PC return) — ทุกแบบกินยอดเกินของ PO นี้
 * over = ยอดเกินจริงตอนนี้ (overAll) · null = ระบบคิดไม่ได้ ไม่บล็อก · คืน '' = ผ่าน
 */
export function returnOverProblem(qty, over) {
  if (over == null || over === '' || !isFinite(Number(over))) return '';
  const q = round5(Number(qty) || 0), cap = Math.max(0, round5(Number(over)));
  if (q - cap < 5e-4) return '';
  return cap > 0 ? `คืนได้ไม่เกิน ${cap} — ยอดที่เกินจริงตอนนี้` : 'ตอนนี้ไม่มียอดเกินจริงแล้ว — คืนไม่ได้';
}

/* ══════════ ซื้อแมททดแทนของเสีย (Mat Follow up 7/8) ══════════
 * ของเสียตัดออกจากคลังไปแล้วด้วยรายการชนิด scrap · ของที่หายไปต้องซื้อทดแทนผ่าน Delta
 * เรื่องซื้อทดแทนจึงผูกกับ "รายการของเสียใบนั้น" เสมอ ไม่ใช่ผูกกับรหัสลอย ๆ
 * ไม่งั้นไล่ย้อนไม่ได้ว่าซื้อมาทดแทนของที่เสียครั้งไหน และตั้งเรื่องซ้ำใบเดิมได้ไม่รู้ตัว
 */

/** ยกเลิกเรื่องซื้อทดแทน — ไม่ลบ (B1) · เหตุผลกฎเดียวกับ short / over (stopWhyProblem · เจ้าของสั่ง 26 พ.ย. 2026)
 *  ไม่มีคำนำหน้าแบบ CANCEL_MARK — หน้าซื้อไม่มีปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" ให้แยกป้าย */
export function cancelBuy(row, { by = '', why = '' } = {}) {
  if (!row || row.kind !== 'buy') throw new Error('ใช้ได้กับเรื่องซื้อทดแทนเท่านั้น');
  needWhy(why);
  return voidFollow(row, { by, reason: txt(why) });
}

/** เรื่องซื้อทดแทนที่ผูกกับรายการของเสียใบนี้อยู่แล้ว — ที่ยกเลิกไปแล้วไม่นับ */
export function buyFor(follows, scrapEntryId) {
  const key = txt(scrapEntryId);
  if (!key) return null;
  return (follows || []).find(f => f && f.kind === 'buy' && !f.voided
                                && txt(f.scrap_entry_id) === key) || null;
}

/**
 * ของเสียของนิติบุคคลนี้ที่ยังไม่มีใครตั้งเรื่องซื้อทดแทน — คิดสดจากสมุด ไม่เก็บ
 * ใหม่สุดขึ้นก่อน เพราะของที่เพิ่งเสียคือของที่ต้องรีบสั่ง
 */
export function pendingScraps(entries, entity, follows) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  return (entries || [])
    .filter(e => e && e.entity === entity && e.kind === 'scrap' && !e.voided
                 && !buyFor(follows, e.id))
    .map(e => ({ id: txt(e.id), code: txt(e.material_code), qty: round5(Number(e.qty) || 0),
                 lot: txt(e.lot), at: txt(e.at), reason_code: txt(e.reason_code),
                 note: txt(e.note), person: txt(e.person),
                 // PO ที่ของเสียเกิด + P/N — ช่อง "Old Po." / "Part NO." ของใบสั่งซื้อ FM-PU-02
                 po: txt(e.doc_ref), part_no: txt(e.part_no) }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * ตั้งเรื่องซื้อทดแทนจากรายการของเสียหนึ่งใบ
 * ⚠️ ส่ง follows เข้ามาด้วยเสมอ — กันตั้งเรื่องซ้ำใบเดิม ซึ่งจะกลายเป็นสั่งของสองเท่า
 * PO ยังว่างได้ เพราะตอนตั้งเรื่องมักยังไม่รู้ว่า Delta จะออกใบไหนให้
 */
export function fromScrapRow(row, { entity, person = '', unit = '', date = '',
                                    at = '', follows = null, req = null } = {}) {
  if (!row || !txt(row.id)) throw new Error('ไม่มีรายการของเสียให้ตั้งเรื่อง');
  if (follows && buyFor(follows, row.id)) {
    throw new Error('ของเสียใบนี้ตั้งเรื่องซื้อทดแทนไว้แล้ว');
  }
  return makeFollow({
    kind: 'buy', entity, source: 'auto',
    code: row.code, qty: row.qty, unit,
    scrap_entry_id: row.id,
    // po = PO เดิมที่ของเสียเกิด (Old Po.) · PO ใหม่ที่ Delta ออกให้ทีหลังเก็บที่ next_po
    po: txt(row.po), part_no: txt(row.part_no),
    note: txt(row.note), by: person, now: at, date,
    req_by: req && req.by, req_dept: req && req.dept, req_approver: req && req.approver
  });
}

/**
 * ใบขอสั่งซื้อ — ติ๊กของเสียหลายใบ + หัวใบ (ผู้ขอ · แผนก · ผู้อนุมัติ · วันที่ขอ) → เรื่องซื้อทีละใบ
 * (เจ้าของสั่ง 16 พ.ย. 2026 · แทนปุ่ม "ตั้งเรื่องซื้อ" ทีละแถว)
 * หัวใบต้องครบทุกช่อง · วันที่ขอเป็น "ตั้งวันที่" ของเรื่อง · ผู้ขอเป็นผู้ตั้งเรื่อง
 * ⚠️ ตรวจซ้ำทั้งชุดก่อนคืนผล — ใบไหนตั้งเรื่องไว้แล้ว ทั้งชุดไม่ผ่าน จะได้ไม่ตั้งไปครึ่งใบ
 */
export const REQ_FIELDS = [['by', 'ผู้ขอสั่งซื้อ'], ['dept', 'แผนก'], ['approver', 'ผู้อนุมัติ'], ['date', 'วันที่ขอสั่งซื้อ']];
export function buyRequest(rows, head = {}, { entity, unitOf = () => '', follows = null, at = '' } = {}) {
  const h = Object.fromEntries(REQ_FIELDS.map(([k]) => [k, txt(head[k])]));
  const missing = REQ_FIELDS.filter(([k]) => !h[k]).map(([, label]) => label);
  if (missing.length) return { ok: false, missing, recs: [], why: 'ยังไม่ได้กรอก ' + missing.join(' · ') };
  const list = (rows || []).filter(Boolean);
  if (!list.length) return { ok: false, missing, recs: [], why: 'ยังไม่ได้ติ๊กรายการ' };
  const seen = new Set();
  const recs = list.map(row => {
    if (seen.has(txt(row.id))) throw new Error('ติ๊กของเสียใบเดียวกันซ้ำ');
    seen.add(txt(row.id));
    return fromScrapRow(row, { entity, person: h.by, unit: unitOf(row.code), date: h.date, at, follows,
                               req: { by: h.by, dept: h.dept, approver: h.approver } });
  });
  return { ok: true, missing, recs, why: '' };
}

/* ── ใบสั่งซื้อทดแทน FM-PU-02 "ISSUE MATERIAL LOSS FOR SUBCONTRACT" (เจ้าของเคาะ 2 ต.ค. 2026) ──
 * ไฟล์ Excel เดิมตั้งชื่อชีตเป็น "วัน.เดือน.ปี นิติบุคคล" เช่น 22.9.26 H — เลขใบใช้แบบเดียวกัน
 * วันเดียวกันออกหลายใบ ต่อท้าย -2 -3 · ใบจัดกลุ่มเป็น Item = Part NO. + Old Po. เหมือนฟอร์มเดิม */

/** ตัวย่อนิติบุคคลบนเลขใบ — TUE-H → H · ไม่มีขีดใช้ทั้งรหัส */
export const entityTag = e => {
  const s = txt(e).toUpperCase();
  const i = s.lastIndexOf('-');
  return i >= 0 ? s.slice(i + 1) : s;
};

/** เลขใบสั่งซื้อ — taken = เลขที่ใช้ไปแล้วของนิติบุคคลนี้ */
export function buyDocNo(date, entity, taken = []) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(date));
  if (!m) throw new Error('วันที่ใบสั่งซื้อไม่ถูกต้อง — เลือกวันที่ใหม่');
  const base = `${+m[3]}.${+m[2]}.${m[1].slice(2)} ${entityTag(entity)}`;
  const used = new Set((taken || []).map(txt));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(base + '-' + n)) return base + '-' + n;
}

/** เลขใบที่ออกไปแล้วของนิติบุคคลนี้ (นับทั้งที่ยกเลิกเรื่องไปแล้ว — เลขที่เคยใช้ห้ามใช้ซ้ำ) */
export const buyDocNos = (follows, entity) => [...new Set((follows || [])
  .filter(f => f && f.kind === 'buy' && f.entity === entity && txt(f.pr_no)).map(f => txt(f.pr_no)))];

/**
 * เรื่องที่ใส่ในใบได้ — คืน { rows, skipped: [{ id, why }] }
 * ⚠️ เรื่องที่ออกใบไปแล้วห้ามใส่ซ้ำ = สั่งของสองรอบ
 */
export function buyDocPick(follows, entity, ids) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  const want = new Set((ids || []).map(txt));
  const rows = [], skipped = [];
  for (const f of follows || []) {
    if (!f || !want.has(txt(f.id))) continue;
    const why = f.kind !== 'buy' ? 'ไม่ใช่เรื่องซื้อทดแทน'
      : f.entity !== entity ? 'เป็นของนิติบุคคลอื่น'
      : f.voided ? 'ยกเลิกเรื่องไปแล้ว'
      : statusOf(f) === 'done' ? 'รับของครบแล้ว'
      : txt(f.pr_no) ? 'ออกใบไปแล้ว (' + txt(f.pr_no) + ')' : '';
    if (why) skipped.push({ id: txt(f.id), code: f.code, why });
    else rows.push(f);
  }
  return { rows, skipped };
}

/**
 * เรื่องทั้งหมดที่อยู่ในใบเลขนี้ — ใช้ตอนพิมพ์ใบเดิมซ้ำ
 * ⚠️ รวมเรื่องที่ยกเลิกทีหลังด้วย เพราะใบที่ส่งให้ผู้ขายไปแล้วมีบรรทัดนั้นอยู่
 *    ตัดออก = ใบเลขเดียวกันสองใบมีจำนวนบรรทัดไม่เท่ากัน (ผู้ตรวจ #121 รอบ 1 ข้อ 1)
 */
export function buyDocRows(follows, entity, no) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  const want = txt(no);
  if (!want) return [];
  return (follows || []).filter(f =>
    f && f.kind === 'buy' && f.entity === entity && txt(f.pr_no) === want);
}

/**
 * จัดกลุ่มเป็น Item ของฟอร์ม — Part NO. + Old Po. · เรียงตาม P/N แล้ว PO · บรรทัดในกลุ่มเรียงตามรหัส
 *
 * qty = 'remain' (ตั้งต้น) ยอดที่ยังค้าง — ใบที่ออกใหม่ สั่งเฉพาะของที่ยังไม่มา
 * qty = 'order'  จำนวนที่ตั้งเรื่องไว้ (`qty` ซึ่งไม่ขยับหลังสร้าง) — **ใบที่พิมพ์ซ้ำต้องใช้ตัวนี้**
 *   ถ้าพิมพ์ซ้ำด้วย 'remain' จำนวนในใบจะลดลงทุกครั้งที่รับของ และเป็น 0 เมื่อรับครบ
 *   ทั้งที่ใบจริงที่ส่งให้ผู้ขายเขียนจำนวนเดิม (ผู้ตรวจ #121 รอบ 1 ข้อ 1)
 */
export function buyDocGroups(rows, { qty = 'remain' } = {}) {
  const qtyOf = qty === 'order' ? f => round5(Number(f && f.qty) || 0) : remainOf;
  const by = new Map();
  for (const f of rows || []) {
    const key = txt(f.part_no) + '|' + txt(f.po);
    if (!by.has(key)) by.set(key, { part_no: txt(f.part_no), po: txt(f.po), lines: [] });
    by.get(key).lines.push({ id: txt(f.id), code: txt(f.code), qty: qtyOf(f), unit: txt(f.unit),
                             // REMARK ของใบที่ส่งผู้ขาย — ตัดท่อนร่องรอย "เอากลับ" ภายในออก (ผู้ตรวจ #142 รอบ 2 ข้อสังเกต 1)
                             note: splitNoteTrace(f.note).base, voided: !!f.voided });
  }
  const groups = [...by.values()].sort((a, b) =>
    a.part_no.localeCompare(b.part_no) || a.po.localeCompare(b.po));
  for (const g of groups) g.lines.sort((a, b) => a.code.localeCompare(b.code));
  return groups;
}

/**
 * จำนวนเงินของเรื่องซื้อ = ราคาต่อหน่วย (ไฟล์ราคา) × จำนวน — แบบคอลัมน์ "จำนวนเงิน" ของฟอร์ม Excel เดิม (เจ้าของสั่ง 8 พ.ย. 2026)
 * จำนวน = ต้องซื้อ (qty) · ส่ง qty มาเองได้ (บรรทัดในใบสั่งซื้อใช้ยอดในใบ)
 * ⚠️ ไฟล์ราคาไม่มีหน่วย — ถือว่าเป็นราคาต่อหน่วยในทะเบียน · หน่วยของเรื่องไม่ตรงทะเบียน = ไม่คิดเงิน (ไม่เดาตัวคูณ)
 * ไม่มีราคา / หน่วยไม่ตรง → amount = null พร้อมเหตุผล · ห้ามเป็น 0 เพราะยอดรวมจะดูครบทั้งที่ขาด
 */
export function buyPrice(s, { prices = null, unitOf = null, qty = null } = {}) {
  const unit = priceOf(prices, s && s.code);
  if (unit == null) return { unit: null, amount: null, why: 'ไม่มีราคา' };
  const mu = txt(typeof unitOf === 'function' ? unitOf(s.code) : '').toUpperCase();
  const su = txt(s.unit).toUpperCase();
  if (mu && su && mu !== su)
    return { unit, amount: null, why: `หน่วยไม่ตรง — ราคาในไฟล์เป็นต่อ ${mu} (ตามทะเบียน) แต่เรื่องนี้เป็น ${su}` };
  const q = qty == null ? Number(s.qty) || 0 : Number(qty) || 0;
  return { unit, amount: Math.round(unit * q * 1e4) / 1e4, why: '' };
}

/** ปัดเงินเป็นสตางค์ — ตัดเศษ float ที่ 6 ตำแหน่งก่อน (1.475 ต้องได้ 1.48 แบบ Excel ไม่ใช่ 1.47)
 *  ⚠️ export/bincard.js writeBuyPo มีตัวเดียวกัน — ยอดบนจอกับ "รวมเงิน" ในไฟล์ต้องเท่ากัน (ผู้ตรวจ #154 ข้อ 3) */
export const money2 = x => Math.round(Number((Number(x) || 0).toFixed(6)) * 100) / 100;

/** ยอดรวมเงิน — นับเฉพาะเรื่องที่คิดเงินได้ แล้วบอกจำนวนที่ไม่มีราคา / หน่วยไม่ตรงแยกไว้ · qty 'remain' = ยอดค้าง (ตรงกับใบสั่งซื้อ) */
export function buySum(rows, { prices = null, unitOf = null, qty = 'order' } = {}) {
  const out = { total: 0, n: 0, priced: 0, noPrice: 0, badUnit: 0 };
  for (const s of rows || []) {
    out.n++;
    const p = buyPrice(s, { prices, unitOf, qty: qty === 'remain' ? remainOf(s) : null });
    // บวกผลคูณเต็ม ไม่ใช่ amount ที่ปัดแล้ว — แบบเดียวกับสูตร G×J + SUM ในใบสั่งซื้อ
    if (p.amount != null) { out.total += p.unit * (qty === 'remain' ? remainOf(s) : Number(s.qty) || 0); out.priced++; }
    else if (p.unit == null) out.noPrice++;
    else out.badUnit++;
  }
  out.total = money2(out.total);
  return out;
}

/** ติดเลขใบไว้ที่เรื่อง — ติดแล้วติดซ้ำไม่ได้ · id / created_at ไม่ขยับ (B3) */
export function stampBuyDoc(row, { no, date, now = '' } = {}) {
  if (!row || row.kind !== 'buy') throw new Error('ติดเลขใบสั่งซื้อได้เฉพาะเรื่องซื้อทดแทน');
  if (txt(row.pr_no)) throw new Error('เรื่องนี้ออกใบไปแล้ว (' + txt(row.pr_no) + ') — ห้ามสั่งซ้ำ');
  if (!txt(no) || !txt(date)) throw new Error('ต้องมีเลขใบและวันที่');
  return { ...row, pr_no: txt(no), pr_date: txt(date), updated_at: txt(now) || new Date().toISOString() };
}

/**
 * PO ที่แนะนำในช่อง "PO ที่เสีย" — PO ที่เพิ่งคีย์ของเสียไว้ขึ้นก่อน (ใหม่สุดก่อน) แล้วต่อด้วยรายการ PO
 * เจ้าของเคาะ 2 ต.ค. 2026: ไม่ค้างค่าเดิมหลังบันทึก (กัน Old Po. ผิดใบ) แต่ให้กดเลือกจากที่เคยคีย์ได้ง่าย ๆ
 * ⚠️ เฉพาะนิติบุคคลนี้ (A3) · ของเสียที่ยกเลิกแล้วไม่นับ
 */
export function scrapPoSuggest(entries, entity, poList = [], limit = 40) {
  if (!txt(entity)) return [];
  // คืน [{ po, pn }] — P/N กำกับไว้ในตัวเลือก ใบที่ P/N ต่างกันจะได้แยกออก (issue #26 · ผู้ตรวจ #119 รอบ 2 ข้อ 3)
  const pnOf = new Map();
  const list = (poList || []).filter(p => p && txt(p.po))
    // รายการ PO เรียงใหม่สุดก่อน — ถ้าปล่อยตามลำดับในฐานข้อมูล 40 ตัวแรกจะเป็นใบเก่าที่ไม่เกี่ยวกับวันนี้ (ข้อ 4)
    .sort((a, b) => txt(b.date).localeCompare(txt(a.date)) || txt(b.po).localeCompare(txt(a.po)));
  for (const p of list) if (!pnOf.has(txt(p.po))) pnOf.set(txt(p.po), txt(p.pn));
  const recent = (entries || [])
    .filter(e => e && e.entity === entity && e.kind === 'scrap' && !e.voided && txt(e.doc_ref))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  for (const e of recent) if (!pnOf.has(txt(e.doc_ref))) pnOf.set(txt(e.doc_ref), txt(e.part_no));
  const order = [...new Set([...recent.map(e => txt(e.doc_ref)), ...list.map(p => txt(p.po))])];
  return order.slice(0, limit).map(po => ({ po, pn: pnOf.get(po) || '' }));
}

/**
 * ซื้อทดแทนที่คีย์เอง — ของที่ต้องสั่งแต่ไม่ได้มาจากของเสียในสมุด (เจ้าของเคาะ 2 ต.ค. 2026)
 * ไม่มี scrap_entry_id จึงไม่ถูกนับเป็นเรื่องที่ต้นเหตุหายไป (orphanBuys ข้ามให้)
 */
export function fromManualBuy({ entity, code, qty, unit = '', po = '', part_no = '', note = '',
                                person = '', date = '', at = '' } = {}) {
  return makeFollow({
    kind: 'buy', entity, source: 'manual', code, qty, unit,
    po: txt(po), part_no: txt(part_no), note: txt(note), by: person, now: at, date
  });
}

/**
 * หน่วยที่ติดไปกับเรื่องซื้อ — ทะเบียนก่อนเสมอ ไม่มีค่อยใช้ของ BOM / ที่คีย์ (เจ้าของเคาะ 10 ต.ค. 2026)
 * หน่วยนี้ไหลไปถึงใบสั่งซื้อที่ส่งผู้ขาย · ทะเบียน = หน่วยที่ซื้อจริง
 * ⚠️ เดิมแถวที่ติ๊กจาก BOM ใช้หน่วย BOM ก่อน แต่แถวนอกสูตรใช้ทะเบียนก่อน — รหัสเดียวกันได้หน่วยคนละตัว (ผู้ตรวจ #129 ข้อ 1)
 */
export function buyUnit(regUnit, ...fallbacks) {
  for (const u of [regUnit, ...fallbacks]) if (txt(u)) return txt(u);
  return '';
}

/**
 * ตั้งเรื่องซื้อทดแทนหลายรหัสทีเดียว จากสูตรของ PO ที่เสีย (เจ้าของสั่ง 10 ต.ค. 2026)
 * คีย์เลข PO → ได้ P/N → กาง BOM → ติ๊กรหัสที่จะสั่ง + คีย์จำนวนเองทุกแถว → เป็นเรื่องซื้อ (source manual) ทีละรหัส
 * picks = [{ code, qty, unit, note }] · คืน { ok, recs, errors: [{ code, why }], dup: [code] }
 * note ของแต่ละแถว (เจ้าของสั่ง 10 ต.ค. 2026 — เดิมได้หมายเหตุเดียวทั้ง PO) · แถวที่เว้นว่างใช้ note ของทั้งชุด
 * dup = รหัสที่มีเรื่องซื้อของ PO นี้เปิดอยู่และยังไม่ออกใบ — เตือนก่อน ไม่บล็อก (สั่งเพิ่มได้จริง)
 */
export function buyFromBom({ entity, po = '', part_no = '', picks = [], note = '', person = '', date = '', at = '' } = {},
                           follows = []) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  const errors = [], recs = [], dup = [];
  if (!txt(po)) errors.push({ code: '', why: 'ใส่เลข PO ที่เสียก่อน' });
  if (!(picks || []).length) errors.push({ code: '', why: 'ยังไม่ได้ติ๊กรายการไหนเลย' });
  const seen = new Set();
  for (const p of picks || []) {
    const code = txt(p && p.code).toUpperCase();
    const q = Number(p && p.qty);
    // รหัสนอกสูตรที่ไม่มีในทะเบียน (known === false) ส่วนใหญ่คือพิมพ์ค้างครึ่งเดียว — บอกให้พิมพ์ให้ครบก่อน (ผู้ตรวจ #129)
    const half = p && p.known === false ? ' · รหัสนี้ไม่มีในทะเบียน — พิมพ์ให้ครบหรือเลือกจากตัวเลือก' : '';
    if (!(q > 0) || !isFinite(q)) { errors.push({ code, why: `${code} ใส่จำนวนที่จะสั่ง (มากกว่าศูนย์)${half}` }); continue; }
    if (!code) { errors.push({ code: '', why: 'มีแถวที่ไม่มีรหัสวัตถุดิบ — ตรวจสูตรของ P/N นี้ที่ ข้อมูลตั้งต้น → BOM' }); continue; }
    // รหัสนอกสูตรที่คีย์เอง (เจ้าของสั่ง 10 ต.ค. 2026) ซ้ำกับที่ติ๊กจากสูตรได้ — สองเรื่องรหัสเดียวกันในรอบเดียวคือคีย์พลาด
    if (seen.has(code)) { errors.push({ code, why: `${code} เลือกซ้ำ — อยู่ในสูตรแล้วหรือคีย์ซ้ำสองแถว ให้เหลือแถวเดียว` }); continue; }
    seen.add(code);
    // แถวที่มาจากสูตรไม่มีช่องหน่วยให้คีย์ ต้องบอกทางออกที่มีจริงด้วย (G3 · ผู้ตรวจ #129 ข้อ 1)
    if (!txt(p.unit)) { errors.push({ code, why: half
      ? `${code} ไม่มีในทะเบียนและไม่มีหน่วย — พิมพ์รหัสให้ครบหรือเลือกจากตัวเลือก · ถ้าเป็นรหัสใหม่จริง ใส่หน่วยในช่องหน่วยของแถวนี้`
      : `${code} ไม่มีหน่วย — ใส่หน่วยในช่องหน่วยของแถวนี้ หรือเติมหน่วยให้รหัสนี้ที่ ข้อมูลตั้งต้น → BOM / ทะเบียนวัตถุดิบ` }); continue; }
    const open = (follows || []).some(f => f && f.kind === 'buy' && f.entity === entity && !f.voided
      && !txt(f.pr_no) && statusOf(f) !== 'done' && txt(f.po) === txt(po) && txt(f.code).toUpperCase() === code);
    if (open) dup.push(code);
    /* ⚠️ ห้ามให้ error หลุดออกจากฟังก์ชันนี้ — ผู้เรียกคือ computed (fbmPlan) · โยนที่นั่น = จอหยุดอัปเดต */
    if (!errors.length) {
      try { recs.push(fromManualBuy({ entity, code, qty: q, unit: txt(p.unit), po, part_no, note: txt(p.note) || note, person, date, at })); }
      catch (err) { errors.push({ code, why: `${code} ${err.message}` }); }
    }
  }
  return { ok: !errors.length, recs: errors.length ? [] : recs, errors, dup };
}

/**
 * ของที่สั่งซื้อทดแทนมาแล้ว — ปิดเรื่องอย่างเดียว ไม่รับเข้าคลัง (เจ้าของสั่ง 11 ต.ค. 2026)
 * ของสั่งมาพอดีกับที่จะใช้ จึงไม่ต้องผ่านสมุด · เรื่องซื้อเป็นแค่ตัวเตือนให้ตามของที่ยังไม่มา
 * qty ว่าง = มาครบทั้งที่ค้าง · ใส่ยอด = มาบางส่วน เหลือค้างตามส่วนต่าง (closeFollow ตัวเดิม)
 * ⚠️ ต้องมีชื่อคนกด — ช่อง done_by คือร่องรอยเดียวว่าใครยืนยันว่าของมาแล้ว
 */
export function arriveBuy(row, { qty, by = '', at, doneAt } = {}) {
  if (!row || row.kind !== 'buy') throw new Error('ใช้ได้กับเรื่องซื้อทดแทนเท่านั้น');
  if (!txt(by)) throw new Error('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครยืนยันว่าของมาแล้ว');
  return closeFollow(row, { qty, by: txt(by), at, doneAt });
}

/**
 * เอาเรื่องซื้อกลับ (กด "มาแล้ว" ผิด) — เปิดเรื่องใหม่ ล้างยอดที่ปิดไว้
 * ⚠️ เรื่องที่ผูกกับรายการรับเข้าแล้ว (ทางเดิม "ไปรับของ") เอากลับที่นี่ไม่ได้ — ของเข้าคลังไปแล้วจริง
 *    เปิดเรื่องใหม่เฉย ๆ = เรื่องกับสมุดขัดกัน
 */
export function reopenBuy(row, { at, by = '' } = {}) {
  if (!row || row.kind !== 'buy') throw new Error('ใช้ได้กับเรื่องซื้อทดแทนเท่านั้น');
  if (row.voided) throw new Error('เรื่องนี้ถูกยกเลิกไปแล้ว เอากลับไม่ได้');
  // ปุ่มบนจอซ่อนไว้สำหรับเรื่องแบบนี้อยู่แล้ว · ไม่มีทางล้างเลขที่ผูก จึงไม่ชี้ทางออกที่ไม่มีจริง (ผู้ตรวจ #133 ข้อ 3)
  if (txt(row.receive_entry_id)) throw new Error('เรื่องนี้รับเข้าคลังทางเดิม ("ไปรับของ") ไปแล้ว — เอากลับที่นี่ไม่ได้');
  return reopenFollow(row, { at, by });
}

/**
 * เรื่องซื้อทดแทนที่ "ต้นเหตุหายไปแล้ว" — ของเสียที่ผูกไว้ถูกยกเลิก หรือหาไม่เจอในสมุด
 *
 * ⚠️ ห้ามยกเลิกเรื่องให้เอง · ของอาจสั่งไปแล้วจริง การตัดสินว่ายังต้องซื้อไหมเป็นของคน
 *    หน้าที่ของตัวนี้คือทำให้เห็น ไม่ใช่ตัดสินแทน (เจ้าของสั่ง 20 ก.ย. 2026 ให้แจ้งเตือน)
 */
export function orphanBuys(entries, entity, follows) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  const alive = new Map();
  for (const e of entries || []) {
    if (e && e.entity === entity && e.kind === 'scrap') alive.set(txt(e.id), !e.voided);
  }
  return (follows || []).filter(r => {
    if (!r || r.kind !== 'buy' || r.voided || r.entity !== entity) return false;
    if (statusOf(r) === 'done') return false;
    const key = txt(r.scrap_entry_id);
    if (!key) return false;
    return alive.get(key) !== true;   // ยกเลิกไปแล้ว หรือไม่มีในสมุดของนิติบุคคลนี้
  }).map(r => ({ ...r, why: alive.has(txt(r.scrap_entry_id))
    ? 'รายการของเสียที่ผูกไว้ถูกยกเลิกทีหลัง'
    : 'หารายการของเสียที่ผูกไว้ไม่เจอในสมุด' }));
}

/**
 * เทียบ "ยอดที่ Delta ตัดจาก over" ในไฟล์ Kit List กลุ่มจ่ายรวม กับของเกินที่เรามีอยู่จริง
 *
 * ⚠️ จับคู่ด้วย **รหัส** ไม่ใช่ PO โดยตั้งใจ
 * ของเกินเกิดจาก PO ใบเก่า แต่ Delta ไปตัดตอนจ่ายของให้ PO ใบใหม่
 * จับคู่ด้วย PO เมื่อไหร่จะไม่เจอกันสักคู่ แล้วหน้าจอจะบอกว่า "ไม่ตรงทั้งหมด" ทั้งที่ของตรง
 *
 * "ของเกินที่เรามีอยู่" = ที่ยังไม่ได้ตั้งเรื่อง (pending) + ที่ตั้งเรื่องแล้วยังคืนไม่หมด
 * สองก้อนนี้ไม่ทับกัน เพราะ overPending ตัดคู่ที่ตั้งเรื่องแล้วออกไปตั้งแต่ต้นทาง
 *
 * ⚠️ A3 — ไม่มีนิติบุคคลคืนรายการว่าง ไม่ใช่รวมทุกโรงงานมากองเดียวกัน
 * แถวที่อ่านนิติบุคคลจากเลขที่ PO ไม่ได้ ถูกนับแยกไว้ให้หน้าจอบอก ไม่ใช่เททิ้งเงียบ ๆ
 * (pending ต้องถูกกรองนิติบุคคลมาแล้วจากผู้เรียก เพราะแถวพวกนั้นมาจากสมุดโดยตรง)
 */
export function overCutMatch(cuts = [], { pending = [], follows = [], entity = '', date = '', known = null } = {}) {
  const ent = String(entity || '').trim().toUpperCase();
  const empty = { rows: [], lines: 0, unreadable: 0, unregistered: 0, dates: [], date: '' };
  if (!ent) return empty;

  const want = String(date || '').trim();
  // รอบทั้งหมดที่มีในเครื่อง — ต้องนับให้ครบ "ก่อน" กรองรอบ
  // ไม่งั้นพอเลือกรอบเก่า ช่องเลือกรอบจะเหลือรอบเดียว แล้วกลับไปรอบล่าสุดไม่ได้อีก
  const dates = new Set();
  for (const c of cuts || []) if (c && c.code && c.date) dates.add(String(c.date));
  const all = [...dates].sort().reverse();
  // ไม่ระบุรอบ = รอบล่าสุด ห้ามรวมทุกรอบมากองเดียวแล้วติดป้ายว่าเป็นรอบล่าสุด
  // (ยอดที่เอาไปเทียบก่อนตัดของจริงออกจากคลัง จะบวกยอดของรอบเก่าที่เก็บไว้เข้ามาด้วย)
  const pick = want || all[0] || '';

  // ⚠️ รหัสนิติบุคคลที่อ่านจากเลข PO ได้ แต่ยังไม่มีในทะเบียน ต้องนับแยกไว้บอก
  // ไม่ใช่ทิ้งเงียบ ๆ ปนกับ "เป็นของอีกโรงงานจริง ๆ" (ผู้ตรวจ #101)
  // เครื่องมือนี้มีหน้าที่ตอบว่า "ของเกินที่เรามีตรงกับที่ Delta แจ้งไหม"
  // แถวที่หายเงียบจะทำให้คำตอบเป็น "ตรง" ทั้งที่ไม่ตรง
  // ไม่ส่งทะเบียนมา = ไม่เช็ก (พฤติกรรมเดิม) แต่หน้าจอควรส่งมาเสมอ
  const reg = known ? new Set((known || []).map(x => String(x).trim().toUpperCase())) : null;
  const mine = [];
  let unreadable = 0, unregistered = 0;
  for (const c of cuts || []) {
    if (!c || !c.code) continue;
    if (pick && String(c.date || '') !== pick) continue;
    const e = entityOfPo(c.po);
    if (!e) { unreadable++; continue; }
    if (reg && !reg.has(e)) { unregistered++; continue; }
    if (e === ent) mine.push(c);
  }

  const cut = new Map();
  for (const c of mine) {
    const key = String(c.code);
    const hit = cut.get(key) || { code: key, cut: 0, lines: 0, pos: [] };
    hit.cut = round5(hit.cut + (Number(c.issue) || 0));
    hit.lines++;
    if (c.po && !hit.pos.includes(c.po)) hit.pos.push(c.po);
    cut.set(key, hit);
  }

  const have = new Map();
  const add = (code, n) => {
    const key = String(code);
    if (!key || !n) return;
    have.set(key, round5((have.get(key) || 0) + n));
  };
  for (const p of pending || []) add(p.code, Number(p.over) || 0);
  for (const f of follows || []) {
    if (!f || f.kind !== 'over' || f.voided) continue;
    if (String(f.entity || '').trim().toUpperCase() !== ent) continue;
    const st = statusOf(f);
    if (st !== 'open' && st !== 'partial') continue;
    add(f.code, remainOf(f));
  }

  const rows = [...cut.values()].map(x => {
    const own = have.get(x.code) || 0;
    return { ...x, have: own, diff: round5(own - x.cut) };
  }).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)
                 || String(a.code).localeCompare(String(b.code)));

  return { rows, lines: mine.length, unreadable, unregistered, dates: all, date: pick };
}

/**
 * แก้ยอดรายการรับเข้า (ยกเลิกใบเดิม + ใบแทน) → เรื่อง short ที่ผูกใบเดิมไว้ (receive_entry_id · กด "มาแล้ว")
 * ย้ายไปผูกใบแทน และยอดที่มาขยับตามส่วนต่าง (เจ้าของสั่ง 3 ธ.ค. 2026)
 *   ถ้าใช้ storiesOfVoid ตรง ๆ เรื่องจะกลับมาค้างทั้งที่ของมาแล้ว แค่คีย์จำนวนผิด
 *   oldE = ใบเดิม · newE = ใบแทน (null เมื่อแก้เป็น 0 = ยกเลิกอย่างเดียว → ถอยแบบ storiesOfVoid)
 *   done_qty = เดิม − ยอดเดิม + ยอดใหม่ (ไม่ต่ำกว่า 0) · done ตามยอดเรื่อง · ร่องรอยต่อท้าย note
 * ⚠️ นิติบุคคลของเรื่องต้องตรงกับของรายการ (A3) · เรื่องที่ยกเลิกไปแล้วไม่แตะ · ไม่มีเรื่องผูก = []
 */
export function storiesOfRecvFix(oldE, newE, follows, { by = '', at = '' } = {}) {
  if (!oldE || !txt(oldE.id)) return [];
  if (!newE) return storiesOfVoid([oldE], follows, { by, at });
  const now = txt(at) || new Date().toISOString(), id = txt(oldE.id);
  const oldQ = round5(Number(oldE.qty) || 0), newQ = round5(Number(newE.qty) || 0);
  return (follows || []).filter(f => f && f.kind === 'short' && !f.voided && txt(f.entity) === txt(oldE.entity)
                                     && idsOf(f.receive_entry_id).includes(id))
    .map(own => {
      const q = round5(Number(own.qty) || 0);
      const done_qty = round5(Math.max(0, (Number(own.done_qty) || 0) - oldQ + newQ));
      const done = q > 0 ? done_qty >= q : !!own.done;
      return { ...own, done_qty, done, done_at: done ? own.done_at : '', done_by: done ? own.done_by : '',
        receive_entry_id: idsOf(own.receive_entry_id).map(x => (x === id ? txt(newE.id) : x)).join(' '), updated_at: now,
        note: joinNote(own.note, `แก้ยอดรับเข้าที่ผูกไว้ ${oldQ} → ${newQ} · ${localDate(now)} โดย ${txt(by) || 'ไม่ระบุชื่อ'}`) };
    });
}
