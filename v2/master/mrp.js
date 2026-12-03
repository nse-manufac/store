/**
 * MRP ราย PO — PO แต่ละใบรับวัตถุดิบครบตาม BOM × จำนวนสั่งแล้วหรือยัง (เจ้าของสั่ง 12 พ.ย. 2026)
 *
 * ── เทียบอะไรกับอะไร ─────────────────────────────────────────────
 *   ต้องใช้ = ต่อชิ้นในสูตร × จำนวนสั่งของใบ
 *   รับแล้ว = รับเข้าด้วยเลข PO นี้ − ส่งคืน Delta ตาม PO นี้ (ตัวเดียวกับ shortAll / overAll)
 *             **ไม่หักยอดจ่าย** (เจ้าของเคาะ)
 *   Short = รับแล้ว < ต้องใช้ · นับทุกยอดที่ขาด (SHORT_MIN = 0 แบบการ์ด short) · ยกเว้นเศษต่ำกว่า tolOf(code) (FRAC_TOL ของหน่วย)
 *           ยอดขาดที่ "จบเรื่องแล้ว" (ปิดเรื่องตรงยอด · ยกเลิกเรื่อง · ไม่ติดตาม) = skip นับว่าครบ
 *           กฎเดียวกับการ์ด "ยังรับไม่ครบตาม BOM" (shortSettled)
 *   Over  = รับเกินตั้งแต่ OVER_MIN แบบการ์ด over (เจ้าของเคาะ) · เกินไม่ถึงเกณฑ์ = ครบ
 *           ยอดเกินที่ "จบเรื่องแล้ว" (ยกเลิกเรื่อง · ไม่ติดตาม) = oskip นับว่าครบ — กฎเดียวกับการ์ด over (overSettled)
 *           (เจ้าของสั่ง 14 พ.ย. 2026 — แบบเดียวกับ Short) · คืนครบแล้ว Over หายเองเพราะส่งคืนหักยอดรับ
 *           รหัสที่รับเข้ามาแต่ไม่อยู่ในสูตรของใบ = extra นับเป็น Over (เจ้าของเคาะ)
 *
 * ── ใบไหนขึ้น (เจ้าของเคาะ 13 พ.ย. 2026) ─────────────────────────
 *   ใบที่คิด = ใบในไฟล์ PO (posVisible) + ใบที่มีรับเข้าแต่ยังไม่ได้นำเข้าไฟล์ (ขึ้นแบบคิดไม่ได้)
 *   มีข้อมูลจากโปรแกรม plan (plan = planMap(...)) → plan เป็นคนตัดสิน ไม่สนวันที่:
 *     ใบที่ plan รู้จัก = ขึ้นทุกใบ · ส่งครบแล้ว = จบ (done) จอซ่อนไว้ใต้ "แสดง PO ที่จบแล้ว"
 *     ใบที่ไม่มีใน plan: มีรับเข้าแล้ว = ขึ้นพร้อม notInPlan (ไม่หายเงียบ) · ยังไม่รับ = ไม่ขึ้น
 *       plan บอกอะไรใบนี้ไม่ได้ → ใช้กฎ freshDays วันกับใบนี้ (เก่ากว่า = จบ · เจ้าของเคาะ 14 พ.ย. 2026)
 *     ⚠️ ใบที่มีใน plan แต่ไม่อยู่ในไฟล์ PO ของนิติบุคคลนี้และยังไม่รับ ไม่ขึ้น — plan ไม่บอกว่าเป็นของนิติบุคคลไหน (A3)
 *   ยังไม่มีข้อมูลจาก plan (plan = null) → กฎ freshDays วัน (เจ้าของเคาะ 90 วัน · 13 พ.ย. 2026):
 *     ใบที่วันที่ PO เก่ากว่า freshDays วัน = จบ (done) ไม่ว่าจะรับแล้วหรือยัง — จอซ่อนไว้ใต้ "แสดง PO ที่จบแล้ว"
 *     ใบที่ไม่มีวันที่ ขึ้นพร้อม noDate ให้เติมวันที่ได้ (fillPoDate) — ไม่ตัดทิ้งเงียบ (ผู้ตรวจ #156 ข้อ 3 · เจ้าของเคาะ)
 *     ใบที่ไม่อยู่ในไฟล์ PO รู้อายุไม่ได้ ขึ้นแบบคิดไม่ได้ ไม่จบ
 *   เรียง: ใบใหม่สุดขึ้นก่อน — WK มากไปน้อย → วันที่ใหม่ไปเก่า → เลข PO → P/N (เจ้าของสั่ง 14 พ.ย. 2026)
 *     ไม่มี WK / ไม่มีวันที่ ไปท้าย
 *   WK: ของ plan ก่อน → WK ที่พิมพ์เอง (weeks · ตาราง weeks ที่ซิงค์ · เจ้าของเคาะ 15 พ.ย. 2026)
 *     → WK จากเลขล็อตตอนรับเข้า (W45 · W-45 · WK 45) ที่เจอบ่อยสุดในใบ (weekFrom = 'lot' · เจ้าของเคาะ 14 พ.ย. 2026)
 *   ข้ามปี: WK เทียบด้วย weekKey = วันจันทร์ของสัปดาห์นั้นในปีที่ใกล้วันอ้างอิงที่สุด
 *     (วันที่ PO → วันรับเข้าครั้งแรก → วันนี้) — WK1 ของปีใหม่จึงขึ้นเหนือ WK52 ของปีก่อน (เจ้าของสั่ง 15 พ.ย. 2026)
 *   รหัสในใบเรียงตามหมวดในทะเบียน (ลำดับ CATEGORIES: CORE → WIRE → TAPE …) แล้วตามรหัส (เจ้าของเคาะ 13 พ.ย. 2026)
 *     — ระบบไม่ได้เก็บลำดับบรรทัดของ BOM (id = pn|code เรียงตามรหัส) เรียงตามรหัสล้วนแล้วหมวดสลับกันจนงง
 *     รหัสที่ไม่มีหมวด / หมวดที่ไม่รู้จัก ไปท้ายกลุ่ม · รหัสนอกสูตรยังอยู่ท้ายตารางเหมือนเดิม
 *   จบ (done) = plan บอกว่าส่งลูกค้าครบแล้ว (เจ้าของเคาะ 13 พ.ย. 2026) — ไม่ดูยอดจ่ายแล้ว
 *     ซ่อนบนจอจนกว่าจะติ๊กดู · ยังไม่มีข้อมูล plan = ใบที่ PO เก่ากว่า freshDays วัน (ข้างบน)
 *     issued ของแต่ละรหัส (จ่าย − คืนของ ที่อ้าง PO นี้) ยังคิดไว้ แต่ไม่ใช้ตัดสินจบและจอไม่แสดง
 *
 * ⚠️ สูตรที่มีรหัสเดียวกันหลายบรรทัด ใช้บรรทัดแรกที่ต่อชิ้นมากกว่า 0 (บรรทัดที่ใช้ 0 ข้าม)
 *    — ต่างจาก bomIndex.usageOf ที่การ์ด over ใช้ (บรรทัดแรกเสมอ แม้ใช้ 0) · ผลตรงกันเมื่อบรรทัดแรกใช้มากกว่า 0
 *    (ผู้ตรวจ #156 รอบ 2 ข้อ 1 — การ์ด over จะตามหรือไม่ เจ้าของตัดสินเป็นใบแยก)
 * ⚠️ ห้ามกรองนิติบุคคลของรายการด้วยอย่างอื่นนอกจาก e.entity === entity (A3)
 *    เรื่องติดตามใช้ sameEntity (เรื่องที่ยังไม่มีเจ้าของนับให้ทุกนิติบุคคล — แบบการ์ด short)
 */
import { round5, KINDS, REASONS, isFracAdj } from '../core/ledger.js';
import { lastIssueAt } from '../core/balance.js';
import { shortWhyOf, shortSettledBy, overSettledBy, sameEntity, OVER_MIN } from './follow.js';
import { poHeaderIndex } from './po-kit.js';
import { CATEGORIES } from './materials.js';

export const MRP_FRESH_DAYS = 90;

const txt = v => String(v == null ? '' : v).trim();
const codeKey = c => txt(c).toUpperCase();
const pairKey = (po, code) => txt(po) + '|' + codeKey(code);

/** วันที่ (YYYY-MM-DD) ถอยหลัง n วัน — คิดแบบ UTC ล้วน ไม่ให้เวลาเครื่องทำวันเลื่อน */
function daysBefore(date, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(txt(date));
  if (!m) return '';
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]) - n * 864e5;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * คืน [{ po, pn, week, date, order, why, none, notInPlan, lines, nShort, nOver, nSkip, state, done }]
 *   lines = [{ code, usage, need, have, issued, diff, state, via }]
 *     state: ok · short · skip (ขาดแต่จบเรื่องแล้ว) · over · oskip (เกินแต่จบเรื่องแล้ว)
 *            · extra (ไม่อยู่ในสูตร) · zero (สูตรใช้ 0) · na (ใบคิดไม่ได้)
 *            · pool (รายการหน้ารายรหัส · pool(code) — ยังโชว์ยอด แต่ไม่นับเป็น Short / Over · เจ้าของสั่ง 28 พ.ย. 2026
 *              ไม่ติดตาม short / over ของกลุ่มนี้แล้ว นับต่อไปใบจะค้างในกลุ่ม Short / Over ตลอดเพราะไม่มีเรื่องให้ปิด)
 *     via: skip / oskip = { how: 'cancel' | 'skip' | 'done', id } เรื่องที่ทำให้จบ (ป้ายกดไปแถวนั้นในแท็บ short / over) · อื่น ๆ = null
 *   noDate = ใบในไฟล์ PO ที่ไม่มีวันที่ — จอให้เติมวันที่ได้
 *   state ของใบ: short (มี Short) · over (มี Over ไม่มี Short) · ok · na (คิดไม่ได้ — why บอกเหตุ)
 *
 * poList = รายการ PO ที่นิติบุคคลนี้มองเห็น (posVisible) · bomRowsOf(pn) = บรรทัดสูตรที่ยังใช้อยู่
 * today = 'YYYY-MM-DD' ตามเวลาไทย (todayLocal) — ส่งเข้ามาเพื่อเทสได้ · ไม่มี plan ต้องมีเสมอ
 * plan = Map จาก planMap(list) · null = ยังไม่ได้ดึงจาก plan · catOf(code) = หมวดในทะเบียน (ใช้เรียงรหัส)
 * weekFrom = 'plan' · 'manual' (พิมพ์เอง) · 'lot' · '' (ไม่มี WK) · weekKey = 'YYYY-MM-DD' ใช้เรียง ('' = ไม่มี WK)
 * weeks = Map จาก poWeekMap(rows) · null = ไม่มี WK ที่พิมพ์เอง
 */
export function mrpRows(entries, entity, { poList = [], bomRowsOf, follows = [], today = '', plan = null, catOf = () => '', weeks = null,
                                           freshDays = MRP_FRESH_DAYS, overMin = OVER_MIN, tolOf = () => 0, pool = () => false } = {}) {
  if (!txt(entity)) throw new Error('ต้องระบุนิติบุคคล — INVARIANTS A3');
  if (typeof bomRowsOf !== 'function') throw new Error('ต้องส่ง bomRowsOf เข้ามา');
  // ไม่ส่ง today = ตัดใบทุกใบที่มีวันที่ทิ้งเงียบ ๆ — โยนให้รู้แทน (ผู้ตรวจ #156 รอบ 4 ข้อ 1)
  if (!plan && !/^\d{4}-\d{2}-\d{2}$/.test(txt(today))) throw new Error('ต้องส่ง today (YYYY-MM-DD) — ยังไม่มีข้อมูล plan ต้องใช้กฎ PO ใหม่ใน ' + freshDays + ' วัน');

  // เดินสมุดรอบเดียว
  const got = new Map(), used = new Map(), codesOf = new Map(), started = new Set(), lotWk = new Map(), firstAt = new Map(), recvKeys = new Set();
  for (const e of entries || []) {
    if (!e || e.entity !== entity || e.voided) continue;
    const po = txt(e.doc_ref);
    if (!po) continue;
    const k = pairKey(po, e.material_code), q = Number(e.qty) || 0;
    if (e.kind === 'receive' || e.kind === 'sendback') {
      if (e.kind === 'receive') {
        started.add(po); recvKeys.add(k);
        const d = txt(e.at).slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (!firstAt.has(po) || d < firstAt.get(po))) firstAt.set(po, d);
        const w = lotWeek(e.lot);
        if (w) { if (!lotWk.has(po)) lotWk.set(po, new Map()); const m = lotWk.get(po); m.set(w, (m.get(w) || 0) + 1); }
      }
      got.set(k, round5((got.get(k) || 0) + (e.kind === 'receive' ? q : -q)));
      if (!codesOf.has(po)) codesOf.set(po, new Set());
      codesOf.get(po).add(codeKey(e.material_code));
    } else if (e.kind === 'issue' || e.kind === 'return') {
      used.set(k, round5((used.get(k) || 0) + (e.kind === 'issue' ? q : -q)));
    }
  }
  const haveOf = k => round5(Math.max(0, got.get(k) || 0));
  const usedOf = k => round5(Math.max(0, used.get(k) || 0));

  const headerOf = poHeaderIndex(poList);
  const mine = (follows || []).filter(f => f && sameEntity(f, entity));
  const settled = shortSettledBy(mine), oSettled = overSettledBy(mine);
  const since = txt(today) ? daysBefore(today, freshDays) : '';
  const oldPo = head => !!since && !!head && !!txt(head.date) && txt(head.date) < since;
  // WK จากล็อต: ที่เจอบ่อยสุดในใบ · เท่ากัน = เลขน้อยกว่า · คืน [WK, ข้อความบอกที่มา]
  const weekOfLots = po => {
    const m = lotWk.get(po);
    if (!m) return ['', ''];
    const all = [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    return ['WK' + all[0][0], 'จากล็อตรับเข้า: ' + all.map(([w, n]) => 'WK' + w + ' ×' + n).join(' · ')];
  };
  const catRank = c => { const i = CATEGORIES.indexOf(txt(catOf(c)).toUpperCase()); return i < 0 ? CATEGORIES.length : i; };
  const codeCmp = (a, b) => catRank(a) - catRank(b) || a.localeCompare(b);
  const planOf = po => (plan ? plan.get(txt(po).toUpperCase()) || null : null);

  const cand = new Set(started);
  for (const p of poList || []) { const po = txt(p && p.po); if (po) cand.add(po); }
  const pos = [];
  for (const po of cand) {
    if (plan) {
      const p = planOf(po);
      if (p || started.has(po)) pos.push(po);   // ส่งครบแล้ว = จบ (ซ่อนที่จอ) · ไม่มีใน plan ขึ้นเฉพาะใบที่รับแล้ว
    } else {
      pos.push(po);   // ไม่มี plan: ทุกใบขึ้น · ใบที่เก่ากว่า freshDays วัน = จบ (ดู done ข้างล่าง · เจ้าของเคาะ)
    }
  }

  const out = [];
  for (const po of pos) {
    const head = headerOf(po), p = planOf(po);
    const pw = p && txt(p.week) ? txt(p.week) : '';
    const mw = !pw && weeks ? weeks.get(txt(po).toUpperCase()) || null : null;
    const [lw, lwRaw] = pw || mw ? ['', ''] : weekOfLots(po);
    const row = { po, pn: head ? txt(head.pn) : '',
                  week: pw || (mw ? 'WK' + mw : lw), weekRaw: pw ? txt(p.weekRaw) : mw ? 'พิมพ์เอง' : lwRaw,
                  weekFrom: pw ? 'plan' : mw ? 'manual' : lw ? 'lot' : '',
                  date: head ? head.date : '',
                  order: head ? head.order || 0 : 0, notInPlan: !!plan && !p,
                  why: '', none: !started.has(po), lines: [], nShort: 0, nOver: 0, nSkip: 0, state: 'ok',
                  done: p ? !(p.left > 0)     // จบ = plan บอกว่าส่งครบ
                          : oldPo(head) };    // plan บอกไม่ได้ (ไม่มี plan / ไม่มีใน plan) = เก่ากว่า freshDays วัน
    // WK จากล็อต: อิงวันรับเข้าครั้งแรก + มองไปข้างหน้าไม่เกิน LOT_WK_AHEAD สัปดาห์ (ล็อตเก่าห้ามกลายเป็นปีหน้า · รีวิว #160)
    row.weekKey = row.weekFrom === 'lot'
      ? weekKeyOf(weekNumOf(row.week), firstAt.get(po) || txt(row.date) || txt(today), { ahead: LOT_WK_AHEAD })
      : weekKeyOf(weekNumOf(row.week), txt(row.date) || firstAt.get(po) || txt(today));
    row.noDate = !!head && !txt(row.date);   // ใบที่ไม่อยู่ในไฟล์ PO เติมวันที่ไม่ได้ — ต้องนำเข้าไฟล์ก่อน
    row.why = shortWhyOf(po, { headerOf, bomRowsOf });
    if (row.why) {
      row.state = 'na';
      for (const c of [...(codesOf.get(po) || [])].sort(codeCmp)) {
        const k = pairKey(po, c);
        row.lines.push({ code: c, usage: null, need: null, have: haveOf(k), issued: usedOf(k), diff: null, state: 'na', via: null });
      }
      out.push(row);
      continue;
    }
    const seen = new Set(), zero = new Set();
    // รุ่นสูตรตามวันที่ของใบ · รหัสที่ไม่ได้อยู่ทุกรุ่นตัดสินจากของที่ใบนี้รับมาจริง (bom.js bomIndex)
    for (const b of bomRowsOf(row.pn, head && head.since, c => recvKeys.has(pairKey(po, c))) || []) {
      const usage = Number(b && b.usage) || 0, code = codeKey(b && b.code);
      if (!code || seen.has(code)) continue;
      if (usage <= 0) { zero.add(code); continue; }   // อยู่ในสูตรแต่ใช้ 0 — รับเข้ามาเมื่อไหร่ขึ้นแบบ zero
      seen.add(code);
      const k = pairKey(po, code);
      const need = round5(usage * row.order), have = haveOf(k), issued = usedOf(k), diff = round5(have - need);
      let state = 'ok', via = null;
      // ขาดต่ำกว่าเกณฑ์เศษ = ครบ · เฉพาะที่รับมาแล้วบ้าง — ยังไม่ได้รับเลย = ขาดจริง (แบบ shortAll)
      if (pool(code)) state = 'pool';
      else if (diff < 0 && !(have > 0 && -diff < (Number(tolOf(code)) || 0))) state = (via = settled(po, code, -diff)) ? 'skip' : 'short';
      else if (diff >= overMin) state = (via = oSettled(po, code, diff)) ? 'oskip' : 'over';
      row.lines.push({ code, usage, need, have, issued, diff, state, via });
    }
    row.lines.sort((a, b) => codeCmp(a.code, b.code));
    for (const c of [...(codesOf.get(po) || [])].sort(codeCmp)) {
      if (seen.has(c)) continue;
      const k = pairKey(po, c), have = haveOf(k);
      if (!(have > 0)) continue;           // รับแล้วส่งคืนหมด = ไม่มีอะไรค้าง
      // ใช้ 0 ในสูตร = นับเป็น Over เหมือนกัน (overAll ให้ over = ยอดรับ) แต่ป้ายต้องไม่บอกว่า "ไม่อยู่ใน BOM" (ผู้ตรวจ #156 ข้อ 4)
      const z = zero.has(c);
      // ไม่อยู่ในสูตร / ใช้ 0 ก็หยุดตามได้ (ตั้งเรื่องเอง) — ยอดเกิน = ยอดรับทั้งหมด แบบ overAll
      const via = pool(c) ? null : oSettled(po, c, have);
      row.lines.push({ code: c, usage: z ? 0 : null, need: z ? 0 : null, have, issued: usedOf(k), diff: have,
                       state: pool(c) ? 'pool' : via ? 'oskip' : z ? 'zero' : 'extra', via });
    }
    row.nShort = row.lines.filter(l => l.state === 'short').length;
    row.nOver = row.lines.filter(l => l.state === 'over' || l.state === 'extra' || l.state === 'zero').length;
    row.nSkip = row.lines.filter(l => l.state === 'skip' || l.state === 'oskip').length;
    row.state = row.nShort ? 'short' : row.nOver ? 'over' : 'ok';
    out.push(row);
  }
  out.sort(mrpOrder);
  return out;
}

/**
 * เรียงแถว: ใบใหม่สุดขึ้นก่อน (เจ้าของสั่ง 14 พ.ย. 2026)
 *   WK ใหม่ไปเก่า (weekKey — รู้ปี · เจ้าของสั่ง 15 พ.ย. 2026) → วันที่ PO ใหม่ไปเก่า → เลข PO น้อยไปมาก → P/N · ค่าว่างไปท้าย
 *   แถวที่ไม่มี weekKey (เรียกตรง ๆ ด้วยอ็อบเจกต์ธรรมดา) คิดจาก week + date ของแถวเอง
 */
export function mrpOrder(a, b) {
  const blankLast = (x, y, cmp) => (!x && !y ? 0 : !x ? 1 : !y ? -1 : cmp(x, y));
  const num = (x, y) => x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' });
  const desc = (x, y) => num(y, x);
  const key = r => (r.weekKey !== undefined ? txt(r.weekKey) : weekKeyOf(weekNumOf(r.week), txt(r.date)));
  return blankLast(key(a), key(b), desc) || blankLast(txt(a.date), txt(b.date), desc)
    || num(txt(a.po), txt(b.po)) || num(txt(a.pn), txt(b.pn));
}

/** เลขสัปดาห์จากข้อความ "WK45" · "45" → 45 · ไม่มี = 0 */
export function weekNumOf(w) {
  const m = /(\d{1,2})\s*$/.exec(txt(w).replace(/^WK?\s*/i, ''));
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 53 ? n : 0;
}

/**
 * WK จากล็อตมาหลังวันรับเข้าครั้งแรกได้ไม่เกินกี่สัปดาห์ — ข้อมูลจริง 14 พ.ย. 2026: ส่วนใหญ่ก่อนวันรับ 0–1 สัปดาห์ · มากสุดหลังวันรับ 8 สัปดาห์
 * เกินนี้ถือว่าเป็นล็อตของปีก่อน (ล็อต W10 รับเข้า พ.ย. = WK10 ปีนี้ ไม่ใช่ปีหน้า)
 */
export const LOT_WK_AHEAD = 12;

/**
 * วันจันทร์ของสัปดาห์ที่ n (นับแบบ ISO) ในปีที่ใกล้วันอ้างอิงที่สุด — คืน 'YYYY-MM-DD' ไว้เรียง · ไม่มี WK / ไม่มีวันอ้างอิง = ''
 * WK ไม่บอกปี จึงเดาจากวันที่ PO: ใบลงวันที่ 30 ธ.ค. + WK1 = WK1 ของปีถัดไป (เจ้าของสั่ง 15 พ.ย. 2026 — ข้ามปีเรียงผิด)
 * ahead (สัปดาห์) = ไม่เอาปีที่ใกล้สุด แต่เอาวันจันทร์ล่าสุดที่ไม่เกินวันอ้างอิง + ahead สัปดาห์ (ใช้กับ WK จากล็อต)
 * ⚠️ ใช้เรียงเท่านั้น ไม่ได้บอกว่าสัปดาห์ของลูกค้าเริ่มวันไหนจริง
 */
export function weekKeyOf(n, ref, { ahead = null } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(txt(ref));
  if (!n || !m) return '';
  const at = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const monday = y => {
    const jan4 = new Date(Date.UTC(y, 0, 4)), dow = (jan4.getUTCDay() + 6) % 7;
    return jan4.getTime() - dow * 864e5 + (n - 1) * 7 * 864e5;
  };
  let best = null;
  for (const y of [+m[1] - 1, +m[1], +m[1] + 1]) {
    const t = monday(y);
    if (ahead !== null) { if (t <= at + ahead * 7 * 864e5 && (best === null || t > best)) best = t; }
    else if (best === null || Math.abs(t - at) < Math.abs(best - at)) best = t;
  }
  return new Date(best).toISOString().slice(0, 10);
}

/**
 * WK ที่พิมพ์เอง — ช่องพิมพ์ในแท็บ MRP ของใบที่ plan กับล็อตไม่มี WK (เจ้าของสั่ง 15 พ.ย. 2026)
 * เก็บในตาราง weeks (ซิงค์ทุกเครื่อง · ชีต PoWeeks) แยกจากไฟล์ PO — นำเข้าไฟล์ PO ใหม่แล้ว WK ไม่หาย
 * แถว: { id: 'WK|' + PO ตัวพิมพ์ใหญ่, po, week: 1–53, by, deleted, created_at, updated_at }
 *
 * parseWeekInput: "45" · "WK45" · "wk 45" · "W-45" → 45 · ว่าง → '' (ลบ) · อย่างอื่น → null (ไม่ถูกต้อง)
 */
export function parseWeekInput(v) {
  const s = txt(v);
  if (!s) return '';
  const m = /^(?:WK?[\s-]*)?0*(\d{1,2})$/i.exec(s);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 53 ? n : null;
}

/** ตั้ง / ลบ WK ที่พิมพ์เองของ PO หนึ่ง — แก้ในที่ คืนแถวที่เปลี่ยน (null = ไม่มีอะไรเปลี่ยน) · ติด dirty ให้ซิงค์ */
export function setPoWeek(rows, po, input, { by = '', now = '' } = {}) {
  const key = txt(po).toUpperCase();
  if (!key) throw new Error('ไม่มีเลข PO');
  const n = parseWeekInput(input);
  if (n === null) throw new Error('WK ต้องเป็นเลข 1–53 เช่น 45 หรือ WK45 — เว้นว่างเพื่อลบ');
  const id = 'WK|' + key;
  const cur = (rows || []).find(r => r && r.id === id);
  if (n === '') {
    if (!cur || cur.deleted) return null;
    cur.deleted = true; cur.dirty = true;
    return cur;
  }
  if (cur && !cur.deleted && Number(cur.week) === n) return null;
  if (cur) { cur.week = n; cur.deleted = false; cur.by = txt(by) || cur.by || ''; cur.dirty = true; return cur; }
  const row = { id, po: txt(po), week: n, by: txt(by), deleted: false, created_at: now || new Date().toISOString(), dirty: true };
  rows.push(row);
  return row;
}

/** แถวตาราง weeks → Map(PO ตัวพิมพ์ใหญ่ → เลขสัปดาห์) · ข้ามแถวที่ลบ / เลขไม่ถูกต้อง */
export function poWeekMap(rows) {
  const m = new Map();
  for (const r of rows || []) {
    if (!r || r.deleted === true || String(r.deleted).toUpperCase() === 'TRUE') continue;
    const n = parseWeekInput(r.week);
    if (typeof n === 'number' && txt(r.po)) m.set(txt(r.po).toUpperCase(), n);
  }
  return m;
}

/**
 * สถานะส่งของจากโปรแกรม plan (เจ้าของสั่ง 13 พ.ย. 2026) — คืนรายการราย PO [{ po, week, qty, shipped, left }]
 * orders / records = แถวจากตาราง Orders / Records ของ plan (pullRows ของ Apps Script ฝั่ง plan)
 *   ส่งแล้ว = ผลรวม Records ขั้น 'shipping' ที่ไม่ยกเลิก ของ order นั้น (buildCumMap ของ plan)
 *   เหลือส่ง = Σ ต่อแถว max(0, orderQty − ส่งแล้ว) (wipBalance ของ plan) — PO เดียวมีหลาย P/N ได้ ครบทุกแถวถึงนับว่าส่งครบ
 *   ใบที่ยกเลิกใน plan ไม่นับ (activeOrders ของ plan)
 * ⚠️ ผูกกับชื่อคอลัมน์ของ plan: Orders.id · poNo · week · orderQty · voided · Records.orderId · process · qty · voided
 *    และ id ขั้น 'shipping' ซึ่ง plan ล็อกไว้ห้ามเปลี่ยน (LOCKED_PROCESS_IDS) — plan เปลี่ยนชื่อพวกนี้เมื่อไหร่ ต้องแก้ที่นี่ด้วย
 */
export function planShipList(orders, records) {
  const voided = v => v === true || String(v).toUpperCase() === 'TRUE';
  const shipped = new Map();
  for (const r of records || []) {
    if (!r || voided(r.voided) || txt(r.process) !== 'shipping') continue;
    const id = txt(r.orderId);
    shipped.set(id, round5((shipped.get(id) || 0) + (Number(r.qty) || 0)));
  }
  const byPo = new Map();
  for (const o of orders || []) {
    if (!o || voided(o.voided)) continue;
    const po = txt(o.poNo);
    if (!po) continue;
    const key = po.toUpperCase(), qty = Number(o.orderQty) || 0, s = shipped.get(txt(o.id)) || 0;
    const cur = byPo.get(key) || { po, week: '', weekRaw: '', qty: 0, shipped: 0, left: 0 };
    cur.qty = round5(cur.qty + qty);
    cur.shipped = round5(cur.shipped + s);
    cur.left = round5(cur.left + Math.max(0, qty - s));
    if (!cur.week && txt(o.week)) { cur.week = planWeek(o.week); cur.weekRaw = txt(o.week); }
    byPo.set(key, cur);
  }
  return [...byPo.values()];
}

/**
 * WK ของ plan เป็นชื่อชีตของไฟล์แผน เช่น "Plan WK 31  1-4.6. 26" หรือ "WK 25  6-9.4.26" (หน้าตาแบบเดียวกับข้อมูลจริง 13 พ.ย. 2026 · ตัวอย่างนี้แต่งขึ้น)
 * ตัดเหลือ "WK31" ให้จออ่านง่ายและเรียงเป็นตัวเลขได้ — ไม่มีคำว่า WK = ใช้ข้อความเดิม
 */
export function planWeek(raw) {
  const m = /WK\s*0*(\d{1,2})(?!\d)/i.exec(txt(raw));
  return m ? 'WK' + m[1] : txt(raw);
}

/**
 * WK จากเลขล็อตตอนรับเข้า — ล็อตที่พนักงานพิมพ์เป็นสัปดาห์ เช่น "W45" "W-45" "WK 45" "wk09" → 45 / 9
 * ล็อตแบบอื่น (วันที่รับเข้าที่ระบบเติมให้ · เลขล็อตของผู้ขาย) = null · รับ 1–53 เท่านั้น
 */
export function lotWeek(lot) {
  const m = /^WK?[\s-]*0*(\d{1,2})$/i.exec(txt(lot));
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 53 ? n : null;
}

/** รายการจาก planShipList (หรือที่เก็บไว้ในเครื่อง) → Map ที่ mrpRows ใช้ · กุญแจ = PO ตัดช่องว่าง ตัวพิมพ์ใหญ่ */
export function planMap(list) {
  if (!Array.isArray(list)) return null;
  const m = new Map();
  for (const p of list) if (p && txt(p.po)) m.set(txt(p.po).toUpperCase(), p);
  return m;
}

/** นับใบตามตัวกรองบนจอ — PO ทั้งหมด · ครบ · มี Short · มี Over · คิดไม่ได้ */
export const MRP_FILTERS = {
  all: () => true,
  ok: r => r.state === 'ok',
  short: r => r.nShort > 0,
  over: r => r.nOver > 0,
  na: r => r.state === 'na'
};

/** ปุ่มตัวกรองบนจอ — ลำดับ · ชื่อ · สีจุด */
export const MRP_SEG = [
  { k: 'all', label: 'ทั้งหมด', dot: '' },
  { k: 'ok', label: 'ครบ', dot: 'ok' },
  { k: 'short', label: 'มี Short', dot: 'bad' },
  { k: 'over', label: 'มี Over', dot: 'warn' },
  { k: 'na', label: 'คิดไม่ได้', dot: 'na' }
];

/** ตัวเลขบนจอ — คั่นหลักพัน ทศนิยมไม่เกินสี่ตำแหน่ง · ไม่มีค่า = — */
/* ไม่ขึ้น "-0" (เจ้าของแจ้ง 28 พ.ย. 2026) — เช็กหลังจัดรูป ไม่ใช่ก่อน: ค่าติดลบจิ๋วอย่าง −0.00001 ผ่าน round5 มาได้
 * แล้วถูกตัดเหลือทศนิยมสี่ตำแหน่งตอนจัดรูปจนเป็น "-0" (ผู้ตรวจ #212 ข้อสังเกต 1) */
export const mrpNum = n => {
  if (n == null || !isFinite(Number(n))) return '—';
  const s = round5(Number(n)).toLocaleString('en-US', { maximumFractionDigits: 4 });
  return s === '-0' ? '0' : s;
};

/** ป้ายช่อง "จ่ายเทียบ BOM" ของหน้ายอดคงคลัง — d = issueDiff ของ stockPnRows · คืน [ข้อความ, คลาสสี]
 *  ส่วนต่างที่ปัดแล้วเป็น 0 (เศษทศนิยมหลักที่ 5) นับว่าครบ ไม่ขึ้น "จ่ายเกิน 0"
 *  ยังจ่ายไม่ครบ = ไม่มีป้าย ['', ''] (เจ้าของสั่ง 27 พ.ย. 2026) — ขึ้นแทบทุกแถวจนรกตา
 *  ยอดที่ยังจ่ายได้ตาม BOM ดูได้ในกล่องของปุ่ม "จ่าย" อยู่แล้ว */
export function bpDiffLabel(d) {
  if (d == null || !isFinite(Number(d))) return ['—', ''];
  const t = mrpNum(Math.abs(d));
  if (t === '0') return ['ครบ', 'ok'];
  return d > 0 ? ['จ่ายเกิน ' + t, 'bad'] : ['', ''];
}

/** ป้ายสถานะของรหัสหนึ่งในตาราง BOM — คืน [ข้อความ, คลาสสี] */
export function mrpLineLabel(l) {
  if (!l) return ['', 'mute'];
  if (l.state === 'ok') return ['ครบ', 'ok'];
  if (l.state === 'short') return ['Short ' + mrpNum(-l.diff), 'bad'];
  if (l.state === 'over') return ['Over ' + mrpNum(l.diff), 'warn'];
  if (l.state === 'skip') return ['ขาด ' + mrpNum(-l.diff) + ' · จบเรื่องแล้ว', 'mute'];
  if (l.state === 'oskip') return ['เกิน ' + mrpNum(l.diff) + ' · จบเรื่องแล้ว', 'mute'];
  if (l.state === 'extra') return ['ไม่อยู่ใน BOM · Over ' + mrpNum(l.have), 'warn'];
  if (l.state === 'zero') return ['BOM ใช้ 0 · Over ' + mrpNum(l.have), 'warn'];
  // pool (รายการหน้ารายรหัส) = ช่องสถานะว่าง ไม่ต้องมีป้าย ประหยัดที่จอ (เจ้าของสั่ง 28 พ.ย. 2026) — ตกไปบรรทัดล่างสุดเอง
  return ['', 'mute'];
}

/**
 * จ่ายออกที่ไม่ได้ใส่เลข PO ของนิติบุคคลนี้กี่รายการ — นับให้ใบไหนไม่ได้ ใบที่ใช้ของนั้นจึงอาจค้างไม่ "จบ"
 * จอขึ้นป้ายบอกเหตุ (ผู้ตรวจ #156 ข้อ 1 · เจ้าของเคาะ — แบบเดียวกับที่ #155 มี)
 */
export function mrpNoPoIssues(entries, entity) {
  if (!txt(entity)) return 0;
  let n = 0;
  for (const e of entries || []) {
    if (e && e.entity === entity && !e.voided && e.kind === 'issue' && !txt(e.doc_ref)) n++;
  }
  return n;
}

/**
 * เติมวันที่ให้ใบในไฟล์ PO ที่ไม่มีวันที่ (เจ้าของเคาะ 12 พ.ย. 2026) — แก้ในที่ คืนแถวที่แก้
 * แก้เฉพาะแถวของ PO นั้นที่ยังไม่มีวันที่ · ใบที่มีวันที่อยู่แล้วไม่แตะ (ไม่ใช่ช่องแก้วันที่)
 * date ต้องเป็น YYYY-MM-DD ที่มีจริง ไม่งั้นโยนพร้อมบอกว่าต้องใส่แบบไหน (G3)
 * ⚠️ ติด dirty ให้ด้วย — ตัวซิงค์หาแถวที่ต้องส่งจาก dirty บนอ็อบเจกต์ในหน่วยความจำ
 */
export function fillPoDate(poList, po, date) {
  const d = txt(date), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  const real = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) === d;
  if (!real) throw new Error('วันที่ไม่ถูกต้อง — เลือกจากปฏิทิน หรือพิมพ์แบบ 2026-11-12');
  const key = txt(po), out = [];
  for (const p of poList || []) {
    if (!p || txt(p.po) !== key || txt(p.date)) continue;
    p.date = d; p.dirty = true; out.push(p);
  }
  return out;
}

/**
 * ใบที่ขึ้นในตาราง = ใบที่ผ่านตัวกรอง (shown) + ใบที่ปุ่ม "กลับไป MRP" พากลับมา (pin = เลข PO)
 * ใบ pin ขึ้นแม้หลุดตัวกรอง · คำค้น · ซ่อนใบที่จบ — ไม่ไปล้างตัวกรองที่ผู้ใช้ตั้งไว้ (เจ้าของสั่ง 15 พ.ย. 2026)
 * ลำดับตาม all (เรียงแล้ว)
 */
export function mrpKeep(all, shown, pin) {
  if (!txt(pin)) return shown;
  const on = new Set(shown);
  return (all || []).filter(r => on.has(r) || r.po === pin);
}

/** ค้นด้วยเลข PO · P/N · WK · รหัสวัตถุดิบ (ตัวพิมพ์เล็กใหญ่ไม่มีผล) */
export function mrpMatch(row, q) {
  const s = txt(q).toUpperCase();
  if (!s) return true;
  return row.po.toUpperCase().includes(s) || row.pn.toUpperCase().includes(s)
    || txt(row.week).toUpperCase().includes(s)
    || row.lines.some(l => l.code.includes(s));
}

/**
 * ตัวกรอง keepPo ของหน้ายอดคงคลัง — "PO ที่ยังไม่ปิด" ใช้กฎเดียวกับแท็บ MRP (ใบที่ MRP นับว่าจบ = ปิดแล้ว)
 *   rows = ผลของ mrpRows (mrpAll) · คืนฟังก์ชัน keepPo(po) ส่งต่อให้ stockPnRows
 * ⚠️ ใบที่ MRP **ไม่มีแถวให้เลย** ไม่ใช่ "ใบที่ปิดแล้ว" แต่คือใบที่ MRP ตัดสินไม่ได้ จึงห้ามซ่อน
 *   (แนวเดียวกับ lockLeaks — INVARIANTS B4 ห้ามซ่อนของที่ตัดสินไม่ได้)
 *   mrpRows สร้างแถวจาก "ใบที่เคยรับเข้า ∪ ไฟล์ PO" และเมื่อมี plan ยังตัดอีกชั้น
 *   ใบที่มีแต่รายการจ่ายออก (พิมพ์เลข PO ผิด · คีย์จ่ายก่อนรับและยังไม่มีใน plan) จึงไม่มีแถว
 *   ถ้ากรองออก ยอดติดลบของใบพวกนั้นมองไม่เห็นทั้งหน้า ทั้งที่เป็นเคสที่หน้านี้ตั้งใจจับ (ผู้ตรวจ #175 รอบ 2)
 */
export function openPoKeep(rows) {
  const open = new Set(), known = new Set();
  for (const r of rows || []) { known.add(r.po); if (!r.done) open.add(r.po); }
  return po => open.has(po) || !known.has(po);
}

/**
 * ยอดคงคลังราย P/N (เจ้าของสั่ง 18 พ.ย. 2026 · หน้ายอดคงคลัง) — แถวละ P/N → วัตถุดิบ → แยกราย PO
 *   stocks = poStocks(entries, entity) · headerOf = poHeaderIndex(posVisible) · bomRowsOf(pn) · catOf(code)
 *   keepPo(po) = PO ที่นับ (จอส่ง openPoKeep = "ยังไม่ปิด" ตามกฎแท็บ MRP) · ไม่ส่ง = ทุกใบ
 * คืน [{ pn, pos, oldest, lines, nLeft, nNeg, empty }] เรียงตาม P/N
 *   pos   = [{ po, date, order }] PO ของ P/N นี้ที่มีการเคลื่อนไหว เรียงวันที่เก่าก่อน · oldest = วันที่ PO เก่าสุด
 *   lines = [{ code, inBom, recv, sendback, issued, bal, byPo, live, neg }] ยอดรวมทุก PO ของ P/N นี้
 *           live / neg = ยังมีของ / ติดลบ โดยดู**ยอดราย PO ด้วย** (จ่ายผิดใบแล้วยอดรวมหายกันพอดี ก็ยังต้องเห็น)
 *           รหัสในสูตรทุกตัว (ยังไม่รับก็ขึ้นเป็น 0) + รหัสนอกสูตร (inBom = false) · เรียงตามหมวดแบบ MRP
 *           byPo = [{ po, date, order, recv, sendback, issued, bal }] ใบที่รหัสนี้เคลื่อนไหว — ยอดของใบตาม poStockOf
 *           usage / need = ใช้ต่อชิ้นตามสูตร / ยอดตามสูตรรวมทุก PO (usage × PO qty.) · byPo[].need = ของใบนั้น
 *             (เจ้าของสั่ง 22 พ.ย. 2026 — ให้เห็นว่าจ่ายถูกจ่ายผิด) · usage เลือกบรรทัดแบบ mrpRows (บรรทัดแรกที่ใช้ > 0)
 *             นอกสูตร → null · ใบที่ไม่รู้ PO qty. → need ของใบ = null และยอดรวมเป็น null ด้วย (ไม่เดาเป็น 0)
 *             issueDiff = จ่ายออก − ตามสูตร (บวก = จ่ายเกินสูตร · ลบ = ยังจ่ายไม่ครบ) · null เมื่อ need เป็น null
 *           รหัสในสูตรที่ใช้ > 0 ขึ้นครบทุก PO ของ P/N นี้ แม้ใบนั้นยังไม่เคลื่อนไหว (ยอด 0 · จะได้เห็นว่ายังไม่จ่าย)
 *   nLeft / nNeg = จำนวนบรรทัดที่ live / neg · empty = ไม่มีบรรทัด live เลย
 *   PO ที่ไม่รู้ P/N (ยังไม่นำเข้าไฟล์ PO) รวมไว้ใต้ pn = ''
 * ⚠️ ยอดของแต่ละใบมาจาก poStocks ตัวเดียว — ห้ามคิดใหม่ในนี้ ไม่งั้นหน้าจ่ายออกกับหน้านี้บอกคนละเลข
 *   skip(code) = true → ไม่ขึ้นหน้านี้เลย ทั้งในสูตรและนอกสูตร (รายการหน้ารายรหัส · isPoolItem · เจ้าของสั่ง 28 พ.ย. 2026)
 */
export function stockPnRows(stocks, { headerOf, bomRowsOf, catOf = () => '', keepPo = null, skip = null } = {}) {
  const catRank = c => { const i = CATEGORIES.indexOf(txt(catOf(c)).toUpperCase()); return i < 0 ? CATEGORIES.length : i; };
  const groups = new Map();
  for (const [po, codes] of stocks) {
    if (keepPo && !keepPo(po)) continue;
    const head = headerOf ? headerOf(po) : null, pn = head ? txt(head.pn) : '';
    if (!groups.has(pn)) groups.set(pn, []);
    groups.get(pn).push({ po, date: head ? txt(head.date) : '', since: head ? txt(head.since) : '',
                          order: head ? head.order || 0 : 0, codes });
  }
  const out = [];
  for (const [pn, list] of groups) {
    list.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.po.localeCompare(b.po));
    const lines = new Map();
    const line = (code, inBom) => {
      if (!lines.has(code)) lines.set(code, { code, inBom, usage: null, need: null, issueDiff: null,
                                              recv: 0, sendback: 0, issued: 0, bal: 0, byPo: [] });
      return lines.get(code);
    };
    /* สูตรของแต่ละใบตามวันที่ของใบ (bom.js versionAt) — P/N เดียวกันคนละใบใช้คนละรุ่นได้
     * useOf = ต่อชิ้นตามรุ่นของใบนั้น (บรรทัดแรกที่ใช้ > 0 แบบ mrpRows) · ไม่มีรหัสในรุ่นของใบ = ไม่มีค่า → need ของใบ = null
     * l.usage (ตัวที่โชว์) = ของใบท้ายสุดในรายการที่ใช้รหัสนั้น > 0 · สูตรรุ่นเดียว = ทุกใบเท่ากัน = แบบเดิม */
    const useOf = new Map();
    for (const p of list) {
      // รหัสที่ไม่ได้อยู่ทุกรุ่น ตัดสินจากของที่ใบนี้รับมาจริง (bom.js bomIndex · เจ้าของสั่ง 29 พ.ย. 2026)
      const got = new Set([...p.codes].filter(([, s]) => s && s.recv !== 0).map(([c]) => txt(c).toUpperCase()));
      for (const b of (pn && bomRowsOf ? bomRowsOf(pn, p.since, c => got.has(c)) : null) || []) {
        const c = txt(b && b.code), u = Number(b && b.usage) || 0;
        if (!c || (skip && skip(c))) continue;
        const l = line(c, true), k = p.po + '|' + c;
        if (l.usage === null) l.usage = 0;
        if (!useOf.has(k)) useOf.set(k, 0);
        if (u > 0 && !(useOf.get(k) > 0)) { useOf.set(k, u); l.usage = u; }
      }
    }
    /* ⚠️ จดรหัสในสูตรไว้ก่อน แล้วลูปล่างข้ามจากเซ็ตนี้ ห้ามเช็ก lines.has(code)
     * เพราะลูปล่างใส่รหัสนอกสูตรเข้า lines เอง → ใบที่ 2 ขึ้นไปของรหัสนั้นจะถูกข้ามทั้งก้อน (ผู้ตรวจ #184 รอบ 1) */
    const bomCodes = new Set(lines.keys());
    const zero = { recv: 0, sendback: 0, issued: 0, bal: 0 };
    for (const p of list) for (const l of lines.values()) {
      const s = p.codes.get(l.code);
      if (!s && !(useOf.get(p.po + '|' + l.code) > 0)) continue;
      if (s) for (const k of ['recv', 'sendback', 'issued', 'bal']) l[k] = round5(l[k] + s[k]);
      l.byPo.push({ po: p.po, date: p.date, order: p.order, ...(s || zero) });
    }
    for (const p of list) for (const [code, s] of p.codes) {
      if (bomCodes.has(code) || (skip && skip(code))) continue;
      const l = line(code, false);
      for (const k of ['recv', 'sendback', 'issued', 'bal']) l[k] = round5(l[k] + s[k]);
      l.byPo.push({ po: p.po, date: p.date, order: p.order, ...s });
    }
    for (const l of lines.values()) {
      for (const b of l.byPo) {
        const u = useOf.get(b.po + '|' + l.code);
        b.need = u === undefined || !(b.order > 0) ? null : round5(u * b.order);
        b.issueDiff = b.need === null ? null : round5(b.issued - b.need);
      }
      if (l.usage !== null && l.byPo.length && l.byPo.every(b => b.need !== null)) {
        l.need = round5(l.byPo.reduce((t, b) => t + b.need, 0));
        l.issueDiff = round5(l.issued - l.need);
      }
    }
    const ls = [...lines.values()].sort((a, b) =>
      (a.inBom === b.inBom ? 0 : a.inBom ? -1 : 1) || catRank(a.code) - catRank(b.code) || a.code.localeCompare(b.code));
    /* ⚠️ live / neg ดูยอดราย PO ด้วย ไม่ใช่แค่ยอดรวม — จ่ายผิดใบแล้วอีกใบบวกหายกันพอดี ยอดรวมจะเป็น 0
     * ถ้านับจากยอดรวมอย่างเดียว แถวนั้นจะถูกซ่อนทั้ง P/N และป้าย "จ่ายเกินรับ" จะไม่ขึ้น ทั้งที่นี่คือเคสที่หน้านี้ตั้งใจจับ */
    for (const l of ls) {
      l.live = l.bal !== 0 || l.byPo.some(p => p.bal !== 0);
      l.neg  = l.bal < 0 || l.byPo.some(p => p.bal < 0);
    }
    const nLeft = ls.filter(l => l.live).length;
    out.push({ pn, pos: list.map(({ po, date, order }) => ({ po, date, order })), oldest: list.find(p => p.date)?.date || '',
               lines: ls, nLeft, nNeg: ls.filter(l => l.neg).length, empty: !nLeft });
  }
  const num = (x, y) => x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' });
  return out.sort((a, b) => (!a.pn) - (!b.pn) || num(a.pn, b.pn));
}

/**
 * บรรทัดวัตถุดิบใต้ P/N ขึ้นจอไหม (ยอดคงคลังราย P/N)
 *   ปกติ = เฉพาะที่ยังมีของ (live) · zero = ติ๊ก "แสดงรายการที่ยอดเป็นศูนย์ด้วย" (เจ้าของขอ 1 ธ.ค. 2026)
 *   ยอดศูนย์ = เคยเคลื่อนไหวใน PO ที่นับแล้ว (รับ · จ่าย · ส่งคืน · ล้างเศษ) จนเหลือ 0
 *   บรรทัดตาม BOM ที่ยังไม่เคยเคลื่อนไหวเลยไม่นับ — ยังเป็นของปุ่ม "แสดงทุกรายการตาม BOM" เหมือนเดิม
 */
export function pnLineShown(l, { zero = false } = {}) {
  if (l.live) return true;
  return !!zero && (l.byPo || []).some(p => p.recv || p.issued || p.sendback || p.frac);
}

/**
 * ค้นรหัสในหน้ายอดคงคลังราย P/N (เจ้าของขอ 28 พ.ย. 2026)
 * เดิมค้นรหัสแล้วเหลือแถว P/N ที่พับไว้ ต้องกางเองแล้วไล่หาว่ารหัสนั้นอยู่บรรทัดไหน
 *
 * hits  = P/N → รหัสที่ตรงคำค้น (เฉพาะบรรทัดที่ยังมีของ แบบเดียวกับตัวกรองแถว P/N) — ใช้ซ่อนบรรทัดอื่นตอนกาง
 *         P/N ที่เจอเพราะเลข P/N / PO ตรง แต่ไม่มีรหัสไหนตรง ไม่อยู่ใน hits → กางแล้วเห็นทุกบรรทัดเหมือนเดิม
 * exact = รหัสที่พิมพ์มาเต็มตัว — แอปกาง P/N กับยอดราย PO ของรหัสนั้นให้เลย
 *         พิมพ์ไม่ครบไม่กางให้ เพราะเลขสองสามตัวตรงเกือบทุก P/N แล้วจอจะกางทั้งหน้า
 */
export function stockPnFocus(rows, q, { zero = false } = {}) {
  const t = txt(q).toUpperCase(), hits = new Map(), exact = [];
  if (!t) return { hits, exact };
  for (const r of rows || []) {
    const s = new Set((r.lines || []).filter(l => pnLineShown(l, { zero }) && txt(l.code).toUpperCase().includes(t)).map(l => l.code));
    if (!s.size) continue;
    hits.set(r.pn, s);
    for (const c of s) if (txt(c).toUpperCase() === t) exact.push({ pn: r.pn, code: c });
  }
  return { hits, exact };
}

/**
 * จ่ายออกทีละ PO จากหน้ายอดคงคลังราย P/N (เจ้าของสั่ง 25 พ.ย. 2026) — ปุ่ม "จ่าย" ท้ายแถว PO ใต้วัตถุดิบ
 *   p = แถว byPo จาก stockPnRows ({ need, recv, sendback, issued, bal }) · qty = ยอดที่จะจ่ายครั้งนี้
 * กฎสองข้อ (เจ้าของสั่ง):
 *   1. จ่ายสะสมของ PO นี้ห้ามเกิน BOM — issued + qty ≤ need (issued = จ่ายให้ฝ่ายผลิต ไม่รวมส่งคืน Delta แบบคอลัมน์จ่ายเทียบ BOM)
 *      ไม่รู้ยอดตาม BOM (รหัสนอกสูตร · ไม่รู้ PO qty.) → ไม่มีเพดานข้อนี้ (bomLeft = null) ใช้ข้อ 2 อย่างเดียว
 *   2. ห้ามจ่ายเกินของที่ PO นี้รับเข้ามา — qty ≤ คงเหลือของ PO นี้ (รับ − ส่งคืน − จ่ายไปแล้ว) ไม่เผื่อเศษ (แบบ #192)
 *      ใช้คงเหลือ ไม่ใช่ยอดรับรวม — ไม่งั้นจ่ายหลายครั้งรวมกันเกินที่รับได้ แล้วยอด PO ติดลบ
 * คืน { qty, bomLeft, bal, max, overBom, overRecv, ok }
 *   max = จ่ายได้สูงสุดครั้งนี้ (ไม่ต่ำกว่า 0) · ok = qty > 0 และไม่ติดทั้งสองข้อ
 */
export function poIssueCheck(p, qty) {
  const q = round5(Number(qty) || 0);
  const bal = round5(Number(p && p.bal) || 0);
  const need = p && p.need != null ? Number(p.need) : null;
  const bomLeft = need === null ? null : round5(need - (Number(p.issued) || 0));
  const max = round5(Math.max(0, bomLeft === null ? bal : Math.min(bal, bomLeft)));
  const overBom = bomLeft !== null && q > bomLeft, overRecv = q > bal;
  return { qty: q, bomLeft, bal, max, overBom, overRecv, ok: q > 0 && !overBom && !overRecv };
}

/**
 * แก้รายการจ่ายออกที่ทำให้ PO จ่ายเกิน — เกิน BOM หรือเกินของที่รับเข้า (คงเหลือ PO ติดลบ) จากหน้ายอดคงคลัง (เจ้าของสั่ง 28 พ.ย. 2026)
 *   วิธีแก้ = ยกเลิกรายการเดิม (ยังอยู่ในสมุด ขีดฆ่า · B1) แล้วบันทึกจำนวนที่ถูกแทน — ไม่เปลี่ยนสูตรยอด
 *   p = แถว byPo ({ need, issued, bal }) · oldQty = จำนวนของรายการที่เลือก · newQty = จำนวนที่ถูกต้อง
 * กฎ: ลดได้เสมอ (0 = รายการนี้ไม่ควรมีเลย คีย์ซ้ำ / ผิด PO ยกเลิกอย่างเดียว)
 *   เพิ่มได้ด้วย (คีย์น้อยไป · เจ้าของสั่ง 28 พ.ย. 2026 — ปุ่มแก้ไขทุกแถว) แต่ต้องไม่ทำให้เกิน BOM หรือเกินคงเหลือ PO (A4 แบบปุ่มจ่าย)
 *   maxUp = เดิม + min(ที่ BOM ยังให้จ่าย, คงเหลือ PO) · ใส่เท่าเดิม = ไม่มีอะไรให้แก้
 *   หลังแก้ยังเกินอยู่ก็บันทึกได้ (ดีขึ้นแล้ว · อาจมีอีกรายการที่ต้องแก้) จอบอกยอดที่ยังเกินให้เห็น
 * คืน { qty, old, after, afterDiff, balAfter, suggest, same, up, maxUp, overUp, ok }
 *   after = จ่ายรวมของ PO นี้หลังแก้ · afterDiff = after − ตาม BOM (null เมื่อไม่รู้ยอดตาม BOM)
 *   balAfter = คงเหลือ PO หลังแก้ (คงเหลือเดิม + ที่ลดลง)
 *   suggest = จำนวนที่ทำให้หายเกินทั้งสองข้อ — จ่ายรวมไม่เกิน BOM และคงเหลือไม่ติดลบ (ไม่ต่ำกว่า 0)
 *             null เมื่อไม่รู้ยอดตาม BOM และคงเหลือไม่ติดลบ (ไม่มีอะไรให้เทียบ)
 */
export function poFixCheck(p, oldQty, newQty) {
  const old = round5(Number(oldQty) || 0);
  const issued = round5(Number(p && p.issued) || 0);
  const bal = round5(Number(p && p.bal) || 0);
  const need = p && p.need != null ? Number(p.need) : null;
  const blank = newQty === '' || newQty == null || !isFinite(Number(newQty));
  const q = blank ? null : round5(Number(newQty));
  const after = q === null ? null : round5(issued - old + q);
  const afterDiff = after === null || need === null ? null : round5(after - need);
  const balAfter = q === null ? null : round5(bal + old - q);
  const cut = Math.max(0, need === null ? 0 : issued - need, -bal);   // ต้องลดอย่างน้อยเท่านี้ถึงหายเกินทั้งสองข้อ
  const suggest = need === null && bal >= 0 ? null : round5(Math.max(0, old - cut));
  const same = q !== null && q === old, up = q !== null && q > old;
  const room = Math.min(need === null ? Infinity : round5(need - issued), bal);
  const maxUp = round5(old + Math.max(0, room));
  const overUp = up && q > maxUp;
  return { qty: q, old, after, afterDiff, balAfter, suggest, same, up, maxUp, overUp, ok: q !== null && q >= 0 && !same && !overUp };
}

/**
 * รายการจ่ายของ PO × รหัส เรียงตามวันที่ พร้อมบอกว่ารายการไหนทำให้ยอดเกิน (เจ้าของสั่ง 28 พ.ย. 2026 — "ต้องเห็นจริง ๆ ว่ารายการไหน")
 *   list = รายการจ่ายที่ยังนับอยู่ เรียงตามเวลาแล้ว · p = แถว byPo ({ need, issued, bal }) · dayOf(e) = วันที่ของรายการ (เทียบคีย์ซ้ำ)
 *   เดินยอดสะสมทีละรายการ:
 *     overBom  = ส่วนของรายการนี้ที่ทำให้จ่ายสะสมเกิน BOM (0 = ไม่เกิน)
 *     overRecv = ส่วนของรายการนี้ที่ทำให้จ่ายสะสมเกินของที่รับเข้า — เพดาน = รับ − ส่งคืน + ล้างเศษ = คงเหลือ + จ่ายแล้ว (สูตรเดียวกับ poStockOf)
 *     dupOf    = รายการก่อนหน้าที่วันเดียวกันและจำนวนเท่ากัน (น่าจะคีย์ซ้ำ) · null = ไม่มี
 *   ⚠️ บอกได้แค่ "ยอดสะสมเกินตั้งแต่รายการไหน" — ตัวที่คีย์ผิดจริงอาจเป็นรายการก่อนหน้า จอต้องบอกให้ตรวจกับใบเบิกก่อนเลือก
 */
export function poOverRows(list, p, dayOf = e => String(e.at || '').slice(0, 10)) {
  const need = p && p.need != null ? Number(p.need) : null;
  const cap = round5((Number(p && p.bal) || 0) + (Number(p && p.issued) || 0));
  let cum = 0;
  const rows = (list || []).map(e => {
    const qty = round5(Number(e.qty) || 0);
    cum = round5(cum + qty);
    const overBom = need === null ? 0 : round5(Math.max(0, Math.min(qty, cum - need)));
    const overRecv = round5(Math.max(0, Math.min(qty, cum - cap)));
    return { e, qty, cum, overBom, overRecv, dupOf: null };
  });
  rows.forEach((r, i) => {
    const d = rows.slice(0, i).find(x => x.qty === r.qty && dayOf(x.e) === dayOf(r.e));
    if (d) r.dupOf = d.e;
  });
  return rows;
}

/**
 * เวลาที่ใช้ล้างเศษหลังแก้รายการจ่ายที่เกิน (ผู้ตรวจ #206 รอบ 1)
 *   กล่องแก้ให้เลือกแถวเก่าได้ (รายการที่ผิดจริงอาจเป็นแถวก่อนหน้า) — ถ้าล้างเศษ ณ วันของใบเก่า
 *   แล้ววันหลังมีคนยกเลิกใบจ่ายที่ใหม่กว่า fracTwins ผูกคู่ไม่เจอ รายการ −เศษ ค้าง ยอด PO ขาดเงียบ ๆ
 *   → ใช้เวลาที่ไม่เก่ากว่าใบจ่ายใบล่าสุดที่ยังไม่ยกเลิกของ PO + รหัสนั้น (lastIssueAt · core/balance.js)
 *   ต้องเรียกหลังใส่ใบแทนลงสมุดแล้ว · ห้ามแก้ fracTwins แทน (core/balance.js · CLAUDE.md ข้อ 7)
 */
export function fixSweepAt(entries, entity, po, code, srcAt) {
  const floor = lastIssueAt(entries, entity, po, code);
  return floor && String(floor) > String(srcAt || '') ? floor : srcAt;
}

/**
 * PO ของรหัสหนึ่ง — ให้กล่องจ่ายออกจากหน้ายอดคงคลัง "รายรหัส" เลือก PO (เจ้าของสั่ง 28 พ.ย. 2026)
 *   stocks = poStocks(entries, entity) · headerOf = poHeaderIndex(posVisible) ให้ PO Date กับ P/N ของใบ
 *   ปกติเฉพาะใบที่คงเหลือ > 0 · all = true รวมใบที่ของหมด / ติดลบด้วย (ใบที่เคยมีความเคลื่อนไหวของรหัสนี้)
 *     — หน้านี้จ่ายเกินคงเหลือ PO ได้ (จ่ายตามประมาณ · A4 ข้อยกเว้น) ใบที่ของหมดแล้วจึงยังต้องเลือกได้
 *   ไม่กรองใบที่ปิดแล้ว — เคมีใช้รวมกันข้ามใบ ของค้างในใบเก่าได้
 *   เรียง PO Date เก่าก่อน (ของเก่าออกก่อน) · ไม่รู้วันที่ไว้ท้าย
 *   ยอดของใบมาจาก poStocks ตัวเดียวกับหน้าราย P/N และหน้าจ่ายออก — ห้ามคิดใหม่ในนี้
 * คืน [{ po, date, pn, recv, sendback, issued, bal }]
 */
export function codePoRows(stocks, code, headerOf, { all = false } = {}) {
  const c = txt(code), out = [];
  if (!c) return out;
  for (const [po, codes] of stocks || []) {
    const s = codes && codes.get(c);
    if (!s || !(all || s.bal > 0)) continue;
    const h = headerOf ? headerOf(po) : null;
    out.push({ po, date: h ? txt(h.date) : '', pn: h ? txt(h.pn) : '',
               recv: s.recv, sendback: s.sendback, issued: s.issued, bal: s.bal });
  }
  return out.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.po.localeCompare(b.po));
}

/**
 * จัด PO ที่ยังมีของ (จาก codePoRows) เป็นกลุ่มราย P/N ให้กล่องจ่ายของหน้ารายรหัสกาง P/N → PO แบบหน้าราย P/N (เจ้าของสั่ง 28 พ.ย. 2026)
 *   คืน [{ pn, date, bal, pos }] · date = PO Date เก่าสุดของกลุ่ม · bal = คงเหลือรวมของกลุ่ม
 *   เรียงกลุ่มตาม PO ใบเก่าสุดก่อน (ของเก่าออกก่อน) · ใบในกลุ่มคงลำดับเดิมของ codePoRows · ไม่รู้ P/N รวมเป็นกลุ่ม '' ไว้ท้าย
 */
export function codePnGroups(rows) {
  const m = new Map();
  for (const r of rows || []) {
    const k = txt(r.pn);
    if (!m.has(k)) m.set(k, { pn: k, date: '', bal: 0, pos: [] });
    const g = m.get(k);
    g.pos.push(r);
    g.bal = round5(g.bal + (Number(r.bal) || 0));
    if (r.date && (!g.date || r.date < g.date)) g.date = r.date;
  }
  return [...m.values()].sort((a, b) => (a.pn ? 0 : 1) - (b.pn ? 0 : 1)
    || (a.date || '9999').localeCompare(b.date || '9999') || a.pn.localeCompare(b.pn));
}

/**
 * ตัวเลขของกล่องจ่ายหน้ารายรหัส (เจ้าของสั่ง 28 พ.ย. 2026) — จ่ายตามประมาณ (เคมีเป็นขวด ยังไม่รู้ว่าขวดละกี่ KG · TUBE / TAPE / TERMINAL / SOLDER ใช้กฎเดียวกัน)
 *   จึง **ไม่บล็อก** จ่ายเกินคงเหลือ PO / เกินยอดคงคลังรวม (ข้อยกเว้นของ A4) และไม่คุม BOM — เตือนอย่างเดียว ให้เห็นยอดรวมไว้คุมของจริง
 *   total = ยอดคงคลังรวมของรหัส (balances) · qty = จำนวนที่จะจ่าย · ส่วนที่เกินคงเหลือ PO แบ่งไปใบอื่นที่ fifoSplit
 * คืน { qty, totalAfter, overTotal, ok } · ok = qty > 0 อย่างเดียว
 *   (เดิมมีคำเตือนกินของที่ต้องคืน Delta — เจ้าของสั่งเอาออก 28 พ.ย. 2026 เพราะไม่ไล่ over ของกลุ่มนี้แล้ว)
 */
export function codeIssueCheck(total, qty) {
  const q = round5(Number(qty) || 0), tot = round5(Number(total) || 0);
  return { qty: q, totalAfter: round5(tot - q), overTotal: q > tot, ok: q > 0 };
}

/**
 * แก้รายการจ่ายของรหัสหน้ารายรหัสจากการ์ด (เจ้าของสั่ง 29 พ.ย. 2026) — กฎเดียวกับกล่องจ่ายหน้ารายรหัส (A4 ข้อยกเว้น)
 *   ไม่บล็อกเกินคงเหลือ PO / ยอดรวม ไม่คุม BOM · บอกยอดคงคลังรวมก่อน → หลังแก้ ให้คุมของจริง
 *   total = ยอดคงคลังรวมของรหัส · oldQty = จำนวนเดิม · newQty = จำนวนที่ถูก (0 = ยกเลิกอย่างเดียว)
 *   ok เมื่อใส่ตัวเลข ≥ 0 และไม่เท่าเดิม
 */
export function codeFixCheck(total, oldQty, newQty) {
  const old = round5(Number(oldQty) || 0), tot = round5(Number(total) || 0);
  const blank = newQty === '' || newQty == null || !isFinite(Number(newQty));
  const q = blank ? null : round5(Number(newQty));
  return { qty: q, old, same: q !== null && q === old,
           totalAfter: q === null ? null : round5(tot + old - q),
           ok: q !== null && q >= 0 && q !== old };
}

/**
 * แบ่งยอดจ่ายของหน้ารายรหัสลงหลาย PO — ตัดจาก PO ที่เลือกก่อน ที่เกินตัดจาก PO อื่นที่ยังมีของ ใบเก่าก่อน (เจ้าของเลือกแบบ ก 28 พ.ย. 2026)
 *   เคมีจ่ายตามประมาณและข้าม PO — ถ้าลงใบที่เลือกใบเดียว ใบนั้นติดลบแน่ หน้าราย P/N ขึ้นแดง / ปุ่มแก้ไข ทั้งที่จ่ายถูก
 *   rows = codePoRows (เฉพาะใบที่ยังมีของ เรียงเก่าก่อน) · sel = ใบที่เลือก ({ po, pn, bal } อาจเป็นใบที่ของหมดแล้ว) · qty = ยอดที่จ่าย
 *   ของทั้งคลัง (ที่อ้าง PO) ไม่พอ → ส่วนที่เหลือลงใบที่เลือก ใบนั้นติดลบ = สัญญาณจริงว่าลืมคีย์รับเข้า / ประมาณเกิน
 * คืน [{ po, pn, qty }] ใบที่เลือกอยู่แถวแรกเสมอเมื่อมีส่วนของมัน · ไม่มีอะไรให้ตัด / qty ≤ 0 = []
 */
export function fifoSplit(rows, sel, qty) {
  let left = round5(Number(qty) || 0);
  const out = [];
  if (!(left > 0) || !sel || !txt(sel.po)) return out;
  const take = (r, q) => {
    const hit = out.find(x => x.po === r.po);
    if (hit) hit.qty = round5(hit.qty + q); else out.push({ po: r.po, pn: txt(r.pn), qty: round5(q) });
    left = round5(left - q);
  };
  if (Number(sel.bal) > 0) take(sel, Math.min(left, round5(Number(sel.bal))));
  for (const r of rows || []) {
    if (!(left > 0)) break;
    if (r.po === sel.po || !(Number(r.bal) > 0)) continue;
    take(r, Math.min(left, round5(Number(r.bal))));
  }
  if (left > 0) take(sel, left);
  return out.sort((a, b) => (a.po === sel.po ? -1 : 0) - (b.po === sel.po ? -1 : 0));
}

/**
 * รายการที่หน้ายอดคงคลัง "รายรหัส" แสดง และจ่ายจากยอดรวมได้ (เจ้าของสั่ง 28 พ.ย. 2026 — แทนเคมี + METAL PART ของ 25 พ.ย.)
 *   หมวด CHEMICAL ทั้งหมด + ชื่อมีคำ TERMINAL หรือ SOLDER (ไม่ว่าอยู่หมวดไหน — ทะเบียนไม่มีหมวดสองตัวนี้แยก
 *   terminal อยู่ใน METAL PART ปนกับ STRIP / CLIP / PIN · solder wire ถูกจัดเป็น WIRE หรือ CHEMICAL)
 *   หน้าคำต้องไม่ใช่ตัวอักษรอังกฤษ — ตัวเลข / สัญลักษณ์ / ไทยติดหน้าได้ (0.3TERMINAL · SN-SOLDER นับ · XTERMINAL ไม่นับ · เจ้าของสั่ง 28 พ.ย. 2026)
 *   ท้ายคำไม่บังคับ (TERMINALS · SOLDERING นับ) · METAL PART ตัวอื่นไปดูราย P/N
 *   + หมวด TUBE · TAPE (ตามหมวดในทะเบียนเท่านั้น ไม่ดูคำในชื่อ · เจ้าของสั่ง 28 พ.ย. 2026)
 * รายการกลุ่มนี้ (มูลค่าต่ำ · เศษเยอะ) ไม่ขึ้นหน้าราย P/N และไม่ขึ้นเรื่อง short / over (เจ้าของสั่ง 28 พ.ย. 2026)
 *   — แก้กลุ่มนี้ที่นี่ที่เดียว ทุกหน้าที่ซ่อน / แสดงตามกลุ่มนี้อ่านจากฟังก์ชันนี้
 */
const POOL_CATS = ['CHEMICAL', 'TUBE', 'TAPE'];
const POOL_WORDS = ['TERMINAL', 'SOLDER'];
export function isPoolItem(category, desc) {
  if (POOL_CATS.includes(txt(category).toUpperCase())) return true;
  const d = txt(desc).toUpperCase();
  return POOL_WORDS.some(w => new RegExp('(?:^|[^A-Z])' + w).test(d));
}

/**
 * การ์ดรหัสหน้ารายรหัส (เจ้าของสั่ง 29 พ.ย. 2026) — ไม่มีช่องประเภท / หมายเหตุ / ผู้ทำ
 *
 * moveTagOf: ป้ายสั้นติดตัวเลขเข้า/ออก เฉพาะรายการที่ไม่ใช่รับเข้า / จ่ายออกธรรมดา — ไม่งั้นแถวส่งคืน Delta
 *   จะดูเหมือนจ่ายออก · คืน { tag, sub } หรือ null
 *   ล้างเศษที่ระบบทำเอง = "ล้างเศษ" · ปรับยอด = "ปรับยอด" + "เหตุผล · นับได้ X"
 *   ⚠ แถว adjust มี counted_qty เสมอ (makeEntry โยน error ถ้าไม่ส่ง · core/ledger.js) — ถ้าเช็ก counted_qty ก่อน
 *   บรรทัดเหตุผลจะวิ่งไม่ถึงเลย แล้วแถว "คีย์ผิดแล้วเพิ่งรู้" / "เจอของที่ไม่เคยบันทึก" จะขึ้นว่า "นับได้ X"
 *   ทั้งที่ไม่ได้มาจากการนับ (ผู้ตรวจ #220 รอบ 2 · 3) · ต่อเหตุผลกับเลขนับเหมือน noteCell ในหน้าอื่น
 *   ⚠ ต้องต่อ e.note ด้วย เพราะเหตุผล other บังคับให้เขียนอธิบายเพิ่ม (core/ledger.js) แล้วป้ายขึ้นว่า
 *   "อื่น ๆ (ต้องเขียนเพิ่ม)" — ถ้าไม่ต่อ note การ์ดนี้จะบอกว่ามีข้อความอยู่แต่ไม่โชว์ (ผู้ตรวจ #220 รอบ 5)
 */
export function moveTagOf(e) {
  if (!e || e.kind === 'receive' || e.kind === 'issue') return null;
  if (isFracAdj(e)) return { tag: 'ล้างเศษ', sub: '' };
  const tag = (KINDS[e.kind] || {}).label || String(e.kind || '');
  if (e.kind !== 'adjust') return { tag, sub: '' };
  const r = (REASONS.adjust || []).find(x => x.code === e.reason_code);
  const why = r ? r.label : String(e.reason_code || '');
  return { tag, sub: [why, e.counted_qty != null ? 'นับได้ ' + e.counted_qty : '',
                      String(e.note || '')].filter(Boolean).join(' · ') };
}

/**
 * ผู้เบิกของรายการจ่าย — กล่องจ่ายเก็บไว้ต้นหมายเหตุ "ผู้เบิก: X · …" (#204 · ไม่มีช่องแยก ไม่ต้องแก้ Apps Script)
 * รายการที่คีย์ก่อนมีช่องผู้เบิก / นำเข้าจากไฟล์ = ''
 *
 * ⚠ ค่าว่างมีความหมาย: แถวจ่ายที่ requesterOf = '' คือแถวที่คีย์จากหน้าจ่ายออกหลัก (saveOut)
 *   ซึ่งช่องบนจอชื่อ "ผู้เบิก" → e.person ของแถวนั้นคือ **ผู้เบิก** ไม่ใช่ผู้จ่าย
 *   (กล่องจ่ายหน้ารายรหัส / ราย P/N เท่านั้นที่ person = ผู้จ่าย และจะมี "ผู้เบิก:" ในหมายเหตุคู่กันเสมอ)
 *   หน้าจอจึงต้องใช้ requesterOf เป็นตัวบอกว่า person แปลว่าอะไร — ผู้ตรวจ #220 รอบ 3 ข้อ 1
 */
export function requesterOf(e) {
  const m = /^ผู้เบิก:\s*([^·]*?)\s*(?:·|$)/.exec(String((e && e.note) || ''));
  return m ? m[1] : '';
}

/**
 * รายการที่คีย์แล้วทำให้ยอดออกสะสมของ PO มากกว่ารับเข้า (เจ้าของสั่ง 30 พ.ย. 2026)
 *   กดยอดติดลบในกล่องจ่ายหน้ารายรหัส → การ์ดเฉพาะ PO นั้น ไฮไลต์ทุกแถวที่คืนจากนี่
 *   moves = poMoves(...) เรียงเก่าไปใหม่ พร้อม qty (มีเครื่องหมาย) และ run (คงเหลือ PO สะสม = รับ − ออก)
 *   คืน id ของทุกแถวจ่ายออก (kind 'issue') ที่หลังบันทึกแล้วยอดติดลบ — ตามลำดับเก่าไปใหม่
 *   ส่งคืน Delta ถือว่าถูก (เจ้าของเคาะ 30 พ.ย. 2026 · ผู้ตรวจ #224 ข้อสังเกต 1) จึง
 *     - แถวส่งคืน / ล้างเศษ ไม่แดง แม้ยอดหลังรายการติดลบ
 *     - ของที่รับไว้จริง = รับเข้า − ส่งคืนทั้งหมดของ PO → ส่งคืนที่บันทึกทีหลังก็หักจากยอดตอนจ่ายด้วย
 *       เช่น รับ 330 จ่าย 330 แล้วส่งคืน 300 → ใบจ่าย 330 แดง (รับไว้จริงแค่ 30)
 *       ไม่หัก = PO ที่ติดลบตอนส่งคืนไม่มีแถวแดงเลย (ข้อมูลจริง TUE-H 38 จาก 417 ใบ)
 *   ระบบบอกไม่ได้ว่าใบไหนคีย์ผิด เช่น จ่ายก่อนของเข้า แล้วจ่ายซ้ำหลังรับ → แดงทั้งสองใบ ให้คนเลือกแก้เอง
 *   แถวรับเข้าไม่นับ แม้ยอดหลังรับยังติดลบ — รับเข้าไม่ได้ทำให้ออกเกินรับ
 */
export function overIssueIds(moves) {
  const m = moves || [], out = [];
  let later = 0;   // ส่งคืนที่บันทึกหลังแถวนี้ (ค่าบวก) — ไล่จากใหม่ไปเก่า
  for (let i = m.length - 1; i >= 0; i--) {
    const x = m[i];
    if (!x || !x.e) continue;
    if (x.e.kind === 'issue' && round5(x.run - later) < 0) out.push(String(x.e.id));
    if (x.e.kind === 'sendback') later = round5(later - x.qty);
  }
  return out.reverse();
}

/**
 * แก้ยอดรายการรับเข้าที่คีย์ผิด (เจ้าของสั่ง 3 ธ.ค. 2026 — เช่น ตาม BOM 382 แต่คีย์รับ 3820)
 *   ต่อไปรับเข้าด้วยมือจะปิด เหลือแต่ไฟล์ Delta → คีย์ผิดต้องแก้เลขได้ ไม่ใช่ยกเลิกแล้วคีย์ใหม่
 *   วิธีแก้ = ยกเลิกรายการเดิม (ยังอยู่ในสมุด · B1) แล้วบันทึกจำนวนที่ถูกแทน · ไม่เปลี่ยนสูตรยอด
 *   p = แถว byPo ({ recv, sendback, issued, bal, need? }) · oldQty = จำนวนเดิม · newQty = จำนวนที่ถูก
 * กฎ:
 *   - ลดได้ตราบที่คงเหลือ PO ไม่ติดลบ — รับน้อยกว่าที่จ่ายไปแล้ว = ต้องแก้ใบจ่ายก่อน (low)
 *     minQty = จำนวนต่ำสุดที่ลดได้ · PO ติดลบอยู่แล้ว = ลดไม่ได้เลย
 *   - เพิ่มได้ ไม่บล็อก (ของมาเกินจริงได้) · overNeed = รับรวมหลังแก้ − ตาม BOM ให้เห็นว่าเกินเท่าไหร่
 *   - 0 = รายการนี้ไม่ควรมีเลย (ยกเลิกอย่างเดียว) ถ้ายอดยังพอ
 * คืน { qty, old, recvAfter, balAfter, overNeed, minQty, same, low, ok }
 */
export function recvFixCheck(p, oldQty, newQty) {
  const old = round5(Number(oldQty) || 0);
  const recv = round5(Number(p && p.recv) || 0), bal = round5(Number(p && p.bal) || 0);
  const need = p && p.need != null && isFinite(Number(p.need)) ? round5(Number(p.need)) : null;
  const blank = newQty === '' || newQty == null || !isFinite(Number(newQty));
  const q = blank ? null : round5(Number(newQty));
  const recvAfter = q === null ? null : round5(recv - old + q);
  const balAfter = q === null ? null : round5(bal - old + q);
  const overNeed = recvAfter === null || need === null ? null : round5(recvAfter - need);
  const minQty = bal < 0 ? old : round5(Math.max(0, old - bal));
  const same = q !== null && q === old;
  const low = q !== null && q < old && balAfter < 0;
  return { qty: q, old, recvAfter, balAfter, overNeed, minQty, same, low, ok: q !== null && q >= 0 && !same && !low };
}
