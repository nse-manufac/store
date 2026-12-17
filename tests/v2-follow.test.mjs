/**
 * เทสงานตามวัตถุดิบ — รันด้วย node
 *   node tests/v2-follow.test.mjs
 *
 * หมวด C สำคัญที่สุด — การย้ายข้อมูลเก่า
 * ของขาดที่อยู่ในเครื่องพนักงานวันนี้ไม่มีช่อง entity เลยสักแถว
 * ถ้าย้ายผิด แถวจะไปโผล่ผิดนิติบุคคลแบบเงียบ ๆ (ละเมิด INVARIANTS A3)
 * และถ้าย้ายไม่ idempotent ทุกแถวจะติดธง dirty ใหม่ทุกครั้งที่เปิดโปรแกรม
 */
import fs from 'node:fs';
import { cancelOver, cancelOverWarn, skipOver, stoppedOvers, restartOver, overSetEvidence } from '../v2/master/follow.js';
import { returnOver, returnOverWarn, returnOverProblem, partNoOf, buyPrice, buySum, money2 } from '../v2/master/follow.js';
import { writeBuyPo } from '../v2/export/bincard.js';
import { offsetShorts, pairIdOf, PAIR_SUFFIX, pairTwins, splitPairs, pairedInQty, pcCapLeft, reopenShort as reopenShortP } from '../v2/master/follow.js';
import { buyRequest, REQ_FIELDS, cancelBuy } from '../v2/master/follow.js';
import { FOLLOW_SEG, isStopSeg, stopCounts, followCounts, groupByPo, filterPick, followNote, newestDone, stopWhy, stopEvidence, overStopEvidence } from '../v2/master/follow.js';
import { splitNoteTrace, returnBackProblem, userVoidBlock } from '../v2/master/follow.js';
import { rowToFollow, planMatFollow } from '../v2/master/matfollow.js';
import { cancelShort, cancelShortWarn, skipShort, stoppedShorts, restartShort, stopMarkOf, CANCEL_MARK, SKIP_MARK, SKIP_WHY, stopWhyProblem, WHY_MIN } from '../v2/master/follow.js';
import { FOLLOW_KINDS, SHORT_TYPES, SOURCES, makeFollow, migrateFollow, migrateAll,
         statusOf, remainOf, overdue, closeFollow, reopenFollow, voidFollow,
         listFollow, openFollow, orphanFollow, sumFollow,
         OVER_MIN, overAll, overPending, overCutMatch, fromOverRow, sendbackEntry, shortOfPo, shortWhyOf,
         buyFor, pendingScraps, fromScrapRow, fromManualBuy, buyFromBom, scrapPoSuggest, orphanBuys,
         entityTag, buyDocNo, buyDocNos, buyDocPick, buyDocGroups, buyDocRows, stampBuyDoc,
         shortAll, shortPending, shortCheckOf, shortChecker, shortDiffExplainer, fromShortRow, SHORT_MIN,
         cardShortOver, codeShortOver, shortOverTotal, startKey, startOnce, openPairFor, arriveShort, reopenShort,
         negAfterVoids, buyUnit, dupFollows, doubleReturns, reopenOver, arriveBuy, reopenBuy, storiesOfVoid,
         bomLeftOf, arriveCap, freshFollow, poEntityProblem, bomUnitProblem }
  from '../v2/master/follow.js';
import { receivedOfDoc, balanceOf } from '../v2/core/balance.js';
import { normCode } from '../v2/master/materials.js';
import { makeManualRow, activeBomRowsOf } from '../v2/master/bom.js';
import { signedQty, KINDS, round5, makeEntry, fracTolOf, FRAC_TOL } from '../v2/core/ledger.js';
import { localDate, atFrom, rollDay } from '../v2/core/localtime.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ผ่าน  ' + name); }
  else { fail++; console.log('  ตก    ' + name + (extra ? '  → ' + extra : '')); }
};
const throws = (name, fn, want) => {
  try { fn(); ok(name, false, 'ไม่โยน error'); }
  catch (e) { ok(name, !want || e.message.includes(want), e.message); }
};
/* arriveShort บังคับส่งผลเทียบ BOM ตั้งแต่ 9 ธ.ค. 2026 · เทสเดิมที่ไม่ได้ทดสอบเพดานส่ง "คิด BOM ไม่ได้"
 * = พฤติกรรมเดิมทุกอย่าง (ช่องที่เจ้าของเลื่อนไว้ Q2 · ดูหมวด H3) — ค่าที่คาดหวังของเทสเดิมจึงไม่ต้องแก้ */
const NOBOM = { left: null, why: 'เทสเดิม — ไม่เทียบ BOM' };
const NOBOMF = () => NOBOM;   // offsetShorts ต้องได้ตัวคิด BOM ของ PO ปลายทาง (codex ข้อ 4) · เทสเดิม = คิดไม่ได้ = พฤติกรรมเดิม

const E = 'NSE';
const CODE = '4010600100';
const NOW = '2026-09-10T02:00:00.000Z';
const base = extra => Object.assign({
  entity: E, kind: 'short', code: CODE, qty: 10, unit: 'PCE',
  po: 'TMU001A', type: 'ขาด', now: NOW, by: 'สมชาย'
}, extra);

console.log('=== A. สร้างเรื่องตามงาน ===');
const s1 = makeFollow(base());
ok('ได้ id ที่ขึ้นต้นด้วย F', /^F/.test(s1.id), s1.id);
ok('เก็บนิติบุคคลไว้ครบ', s1.entity === E);
ok('เริ่มต้นยังไม่มีอะไรปิด', s1.done === false && s1.done_qty === 0);
ok('created_at กับ updated_at เท่ากันตอนเกิด', s1.created_at === NOW && s1.updated_at === NOW);
ok('วันที่เอามาจากเวลาที่สร้างถ้าไม่ได้ส่งมา', s1.date === '2026-09-10');
ok('คีย์เองถือเป็น source manual', s1.source === 'manual');
ok('รหัสวัตถุดิบถูกทำเป็นตัวใหญ่', makeFollow(base({ code: 'ab10600100' })).code === 'AB10600100');
ok('เรื่องที่คีย์เองยังไม่ผูกกับรายการในสมุด',
   s1.return_entry_id === '' && s1.receive_entry_id === '');

throws('ต้องระบุนิติบุคคล — A3', () => makeFollow(base({ entity: '' })), 'A3');
throws('ต้องระบุรหัสวัตถุดิบ', () => makeFollow(base({ code: '' })), 'รหัสวัตถุดิบ');
throws('ชนิดที่ไม่รู้จักไม่ผ่าน', () => makeFollow(base({ kind: 'อะไรก็ไม่รู้' })), 'ไม่รู้จักชนิด');
throws('จำนวนต้องมากกว่าศูนย์', () => makeFollow(base({ qty: 0 })), 'มากกว่าศูนย์');
throws('จำนวนติดลบไม่ผ่าน', () => makeFollow(base({ qty: -5 })), 'มากกว่าศูนย์');
throws('ของขาดต้องมี PO', () => makeFollow(base({ po: '' })), 'PO');
throws('ประเภทของขาดต้องเลือกจากรายการ',
       () => makeFollow(base({ type: 'ขาดมาก' })), 'ขาด');
throws('ของเกินต้องมี P/N',
       () => makeFollow(base({ kind: 'over', part_no: '' })), 'P/N');
throws('ซื้อทดแทนต้องผูกกับรายการของเสีย',
       () => makeFollow(base({ kind: 'buy', scrap_entry_id: '' })), 'ของเสีย');

const ov = makeFollow(base({ kind: 'over', part_no: '2870627900',
                             order_qty: 500, bom_qty: 100, recv_qty: 120, qty: 20 }));
ok('ของเกินเก็บตัวเลขที่แช่แข็งไว้ครบสามตัว',
   ov.order_qty === 500 && ov.bom_qty === 100 && ov.recv_qty === 120);
ok('ของเกินไม่มีช่องประเภทของขาดติดมา', ov.type === '');
const bu = makeFollow(base({ kind: 'buy', scrap_entry_id: 'Emno1z001abc', po: '' }));
ok('ซื้อทดแทนไม่ต้องมี PO ตอนตั้งเรื่อง', bu.po === '' && bu.scrap_entry_id === 'Emno1z001abc');

ok('ชนิดที่ระบบรู้จักมีสามแบบ',
   Object.keys(FOLLOW_KINDS).join(',') === 'short,over,buy', Object.keys(FOLLOW_KINDS).join(','));
ok('ทุกชนิดบอกชื่อไทยไว้', Object.values(FOLLOW_KINDS).every(d => d.label));
/* 'delta' ต่อท้ายเมื่อ 20 ก.ย. 2026 ตอนเปิดทางนำเข้าไฟล์ MAT'L FOLLOWING ของ Delta
 * ⚠️ ต่อท้ายเท่านั้น · migrateFollow เขียน source ที่ไม่รู้จักทับเป็น 'file' เครื่องรุ่นเก่าจึงลบป้ายนี้ได้ */
ok('แหล่งที่มามีสี่ทาง', SOURCES.join(',') === 'file,manual,auto,delta', SOURCES.join(','));
ok('ประเภทของขาดมีสองแบบ', SHORT_TYPES.join(',') === 'ขาด,รอส่ง');

console.log('\n=== B. ปิดเรื่อง · ปิดบางส่วน ===');
const c1 = closeFollow(s1, { qty: 4, by: 'สมหญิง', at: '2026-09-11T01:00:00.000Z' });
ok('ปิดบางส่วนแล้วยังค้างอยู่', statusOf(c1) === 'partial', statusOf(c1));
ok('ยอดค้างลดลงตามที่ปิด', remainOf(c1) === 6, String(remainOf(c1)));
ok('รู้ว่าใครปิดและปิดเมื่อไหร่',
   c1.done_by === 'สมหญิง' && c1.done_at === '2026-09-11T01:00:00.000Z');
ok('updated_at ขยับตามตอนปิด — D5', c1.updated_at === '2026-09-11T01:00:00.000Z');
ok('id กับ created_at ไม่เปลี่ยนหลังปิด — B3',
   c1.id === s1.id && c1.created_at === s1.created_at);

const c2 = closeFollow(c1, { qty: 6, by: 'สมหญิง', at: NOW });
ok('ปิดครบพอดีถือว่าเสร็จ', statusOf(c2) === 'done' && c2.done === true, statusOf(c2));
ok('ยอดค้างเหลือศูนย์', remainOf(c2) === 0);
throws('ปิดเกินยอดที่ค้างอยู่ไม่ผ่าน', () => closeFollow(c1, { qty: 7 }), 'ไม่เกินยอดที่ค้าง');
throws('ปิดด้วยจำนวนศูนย์ไม่ผ่าน', () => closeFollow(s1, { qty: 0 }), 'มากกว่าศูนย์');

const cAll = closeFollow(s1, { by: 'ก', at: NOW });
ok('ไม่ส่งจำนวนมา = ปิดทั้งใบ',
   statusOf(cAll) === 'done' && cAll.done_qty === 10, JSON.stringify(cAll.done_qty));

/* ⚠️ ของขาดที่แกะจากไฟล์ PO มี qty เป็น 0 ได้ — Delta บอกแค่ว่ายังไม่ส่ง ไม่บอกจำนวน
 *    ถ้าใช้กฎ "ค้างเหลือ 0 = จบแล้ว" กับแถวพวกนั้น ของขาดทั้งกองจะกลายเป็นเสร็จหมดทันที */
const noQty = { id: 'S0', entity: E, kind: 'short', code: CODE, qty: 0, done: false, done_qty: 0 };
ok('แถวที่ไม่มีจำนวนและยังไม่ติ๊ก ต้องยังค้างอยู่', statusOf(noQty) === 'open', statusOf(noQty));
ok('แถวที่ไม่มีจำนวน กดปิดแล้วต้องจบ',
   statusOf(closeFollow(noQty, { at: NOW })) === 'done');

const frac = closeFollow({ ...s1, qty: 0.3 }, { qty: 0.1, at: NOW });
ok('ยอดค้างผ่าน round5 ไม่เหลือเศษ float — A2', remainOf(frac) === 0.2, String(remainOf(frac)));

const re = reopenFollow(c2, { at: '2026-09-12T00:00:00.000Z' });
ok('เปิดกลับมาแล้วค้างใหม่ทั้งใบ',
   statusOf(re) === 'open' && re.done_qty === 0 && remainOf(re) === 10);
ok('เปิดกลับมาแล้วล้างคนปิดกับเวลาปิดทิ้ง', re.done_at === '' && re.done_by === '');
ok('เปิดกลับมา updated_at ก็ต้องขยับ', re.updated_at === '2026-09-12T00:00:00.000Z');

console.log('\n=== C. ย้ายข้อมูลเก่า (สำคัญที่สุด) ===');
/* แถวจริงที่อยู่ในเครื่องพนักงานวันนี้ — po-kit.js สร้างไว้แค่เท่านี้
 * ไม่มี entity · ไม่มี kind · ไม่มี created_at · ไม่มี updated_at */
const legacy = () => ({
  id: 'S2026-08-01-TMU001A-4010600100-abc',
  date: '2026-08-01', po: 'TMU001A', code: CODE,
  type: 'ขาด', qty: 5, unit: 'PCE', eta: '2026-08-05',
  note: 'ข้อความจากไฟล์ PO', done: false
});
// เลขที่ PO อ่านได้เป็น TUE-A ส่วนคอลัมน์ผู้รับเหมาในไฟล์เขียน tue-u — สองแหล่งขัดกัน
// เจ้าของสั่ง 19 ก.ย. 2026 ให้เชื่อเลขที่ PO และเลิกดูคอลัมน์นั้นทั้งระบบ
const poList = [{ po: 'TMU001A', sub: 'tue-u', date: '2026-08-01' }];
const known = ['TUE-A', 'TUE-H'];

const m1 = migrateFollow(legacy(), { known, poList, now: NOW });
ok('แถวเดิมที่ไม่มี kind ถือเป็นของขาด', m1.kind === 'short');
ok('แถวเดิมถือว่ามาจากไฟล์ PO', m1.source === 'file');
ok('เติมยอดที่ปิดแล้วเป็นศูนย์', m1.done_qty === 0);
ok('เติมเวลาสร้างจากวันที่ที่ไฟล์บอกไว้',
   m1.created_at === '2026-08-01T00:00:00.000Z' && m1.updated_at === '2026-08-01T00:00:00.000Z');
ok('เติมนิติบุคคลจากเลขที่ PO ไม่ใช่จากคอลัมน์ผู้รับเหมาในไฟล์',
   m1.entity === 'TUE-A', m1.entity);
ok('ไม่แต่งชื่อคนสร้างขึ้นมาเอง', !m1.created_by);
ok('ของเดิมไม่ถูกแตะ', m1.note === 'ข้อความจากไฟล์ PO' && m1.qty === 5 && m1.eta === '2026-08-05');

/* ⚠️ ข้อนี้คือหัวใจของหมวดนี้ — ไม่รู้จริงต้องปล่อยว่าง
 *    เติมผิดแล้วแถวจะหายไปจากนิติบุคคลที่เป็นเจ้าของแบบเงียบ ๆ
 *    ส่วนแถวที่ว่างยังขึ้นให้ทุกนิติบุคคลเห็น แล้วมีคนมาเลือกให้ได้ */
const offReg = migrateFollow(legacy(), { known: ['TUE-H'], now: NOW });
ok('เลขบอกเป็นรหัสที่ยังไม่มีในทะเบียน ต้องปล่อยว่าง — ไม่มีใครเลือกรหัสนั้นได้ (A3)',
   !offReg.entity, JSON.stringify(offReg.entity));
const noKnown = migrateFollow(legacy(), { now: NOW });
ok('ไม่ส่งทะเบียนมา ต้องปล่อยว่าง ไม่ใช่เติมมั่ว — A3', !noKnown.entity, JSON.stringify(noKnown.entity));
const badPo = migrateFollow({ ...legacy(), po: 'XX-1' }, { known, now: NOW });
ok('เลขที่ PO อ่านไม่ออก ต้องปล่อยว่าง — A3', !badPo.entity, JSON.stringify(badPo.entity));
const lyingSub = migrateFollow(legacy(), { known: ['TUE-A', 'TUE-U'], now: NOW });
ok('คอลัมน์ผู้รับเหมาเขียนเป็นอีกรหัสก็ไม่มีผล', lyingSub.entity === 'TUE-A', lyingSub.entity);

const m2 = migrateFollow(m1, { known, now: NOW });
ok('ย้ายซ้ำได้ผลเดิม และคืนแถวเดิมทั้งตัว (ไม่ติดธง dirty ฟรี ๆ)', m2 === m1);
const already = makeFollow(base());
ok('แถวที่ครบแล้วต้องคืนตัวเดิม', migrateFollow(already, { known, now: NOW }) === already);

const ticked = migrateFollow({ ...legacy(), done: true }, { known, now: NOW });
ok('แถวที่ติ๊กไว้แล้ว ต้องไม่ถูกเปิดกลับ', ticked.done === true);
ok('แถวที่ติ๊กไว้แล้ว ยอดที่ปิดต้องเท่ากับยอดของมัน', ticked.done_qty === 5, String(ticked.done_qty));
ok('แถวที่ติ๊กไว้แล้วอ่านสถานะได้ว่าเสร็จ', statusOf(ticked) === 'done');

const keepEntity = migrateFollow({ ...legacy(), entity: 'TUE-H' }, { known, now: NOW });
ok('แถวที่มี entity อยู่แล้ว ห้ามถูกทับด้วยค่าจากไฟล์ PO', keepEntity.entity === 'TUE-H');

const noDate = migrateFollow({ ...legacy(), date: '' }, { known, now: NOW });
ok('แถวที่ไม่มีวันที่ ใช้เวลาปัจจุบันแทน ไม่ปล่อยว่าง', noDate.created_at === NOW);
ok('ย้ายของที่ไม่ใช่อ็อบเจกต์ต้องไม่พัง',
   migrateFollow(null) === null && migrateFollow(undefined) === undefined);

const many = migrateAll([legacy(), already, { ...legacy(), id: 'S3' }], { known, now: NOW });
ok('ซ่อมทั้งกองแล้วคืนครบทุกแถว', many.rows.length === 3);
ok('บอกเฉพาะแถวที่เปลี่ยนจริง ให้เอาไปเขียนลงฐานข้อมูล',
   many.changed.length === 2, String(many.changed.length));

console.log('\n=== D. เลย ETA ===');
const TODAY = '2026-09-10';
ok('ETA ผ่านมาแล้วและยังไม่ได้ของ = เลยกำหนด', overdue(legacy(), TODAY) === true);
ok('ETA ยังไม่ถึงไม่นับ', overdue({ ...legacy(), eta: '2026-12-31' }, TODAY) === false);
ok('ETA วันนี้พอดียังไม่นับว่าเลย', overdue({ ...legacy(), eta: TODAY }, TODAY) === false);
ok('ไม่มี ETA ไม่นับ', overdue({ ...legacy(), eta: '' }, TODAY) === false);
ok('ปิดเรื่องแล้วไม่นับว่าเลยกำหนด แม้ ETA จะผ่านไปแล้ว',
   overdue({ ...legacy(), done: true }, TODAY) === false);
ok('ยกเลิกแล้วก็ไม่นับ',
   overdue({ ...legacy(), voided: true }, TODAY) === false);
ok('ปิดไปบางส่วนแต่ยังค้าง ยังนับว่าเลยกำหนด',
   overdue({ ...legacy(), done_qty: 2 }, TODAY) === true);
ok('ไม่ส่งวันนี้มาก็ไม่พัง', overdue(legacy(), '') === false);

console.log('\n=== E. ยกเลิก ===');
throws('ยกเลิกต้องบอกเหตุผล', () => voidFollow(s1, { by: 'ก' }), 'เหตุผล');
throws('ยกเลิกต้องบอกว่าใครยกเลิก', () => voidFollow(s1, { reason: 'คีย์ผิด' }), 'ใครยกเลิก');
const v1 = voidFollow(s1, { by: 'หัวหน้า', reason: 'คีย์ผิดใบ' });
ok('ยกเลิกแล้วยังอยู่ครบ ไม่ถูกลบทิ้ง — B1',
   v1.id === s1.id && v1.qty === s1.qty && v1.code === s1.code);
ok('ยกเลิกแล้วบันทึกเหตุผลกับคนยกเลิกไว้',
   v1.voided === true && v1.void_reason === 'คีย์ผิดใบ' && v1.void_by === 'หัวหน้า' && !!v1.void_at);
ok('สถานะอ่านได้ว่ายกเลิกแล้ว', statusOf(v1) === 'cancelled');
throws('ยกเลิกแล้วปิดต่อไม่ได้', () => closeFollow(v1, { qty: 1 }), 'ยกเลิกไปแล้ว');

console.log('\n=== F. กรอง · เรียง · สรุป (หน้าจอ Mat Follow up) ===');
/* หมวดนี้คุมกฎที่พังแล้วเงียบที่สุดในหน้านี้ — การกรองนิติบุคคล (A3)
 * และการกรองชนิดงาน ซึ่งจะสำคัญจริงเมื่อหน้า over/buy เข้ามาใช้กองเดียวกัน */
const TD = '2026-09-10';
const row = (id, o) => Object.assign({
  id, kind: 'short', entity: 'NSE', code: CODE, qty: 10, done_qty: 0,
  done: false, po: 'PO-' + id, date: '2026-09-01', eta: '', note: ''
}, o);
const pool = [
  row('a', { eta: '2026-09-01' }),                    // ของเรา เลยกำหนด
  row('b', { entity: 'TUE-H' }),                      // ของอีกนิติบุคคล
  row('c', { entity: '' }),                           // ยังไม่มีเจ้าของ
  row('d', { done: true, done_qty: 10 }),             // ปิดแล้ว
  row('e', { done_qty: 4, eta: '2026-12-31' }),       // ปิดบางส่วน ยังไม่เลย
  row('f', { voided: true }),                         // ยกเลิกแล้ว
  row('g', { kind: 'over', part_no: '2870627900' }),  // งานตามอีกชนิด
  row('h', { entity: '', done: true, done_qty: 10 })  // ไม่มีเจ้าของ แต่ปิดจบแล้ว
];
const ids = list => list.map(r => (r.s || r).id).join(',');

const shown = listFollow(pool, { kind: 'short', entity: 'NSE', today: TD });
ok('ของนิติบุคคลอื่นไม่โผล่ — A3', !ids(shown).includes('b'), ids(shown));
ok('แถวที่ยังไม่มีเจ้าของโผล่ทุกนิติบุคคล', ids(shown).includes('c'), ids(shown));
ok('แถวที่ปิดแล้วไม่โผล่ถ้าไม่ได้ขอดู', !ids(shown).includes('d'), ids(shown));
ok('แถวที่ยกเลิกไม่โผล่เลย', !ids(shown).includes('f'), ids(shown));
ok('งานตามชนิดอื่นไม่ไหลมาโผล่ในหน้าของขาด', !ids(shown).includes('g'), ids(shown));
ok('เลยกำหนดขึ้นก่อน แล้วไล่ตาม ETA ที่ใกล้ที่สุด', ids(shown) === 'a,e,c', ids(shown));
/* แถวที่ไม่มี ETA เลยต้องตกท้าย — ของที่ Delta นัดวันไว้แล้วต้องมาก่อนของที่ยังไม่นัด
 * (แถว c ไม่มี ETA จึงอยู่หลังแถว e ที่นัดไว้สิ้นปี) */
ok('แถวที่ไม่มี ETA ตกท้ายสุด', shown[shown.length - 1].s.id === 'c', ids(shown));
ok('บอกสถานะกับยอดค้างมาให้พร้อม',
   shown[1].st === 'partial' && shown[1].remain === 6, JSON.stringify(shown[1].remain));
ok('บอกด้วยว่าแถวไหนเลยกำหนด', shown[0].late === true && shown[1].late === false);

/* ⚠️ ข้อข้างบนพิสูจน์เกณฑ์ "เลยกำหนดขึ้นก่อน" ไม่ได้ — แถวที่เลยกำหนดมี ETA เก่าที่สุดอยู่แล้ว
 *    เรียงด้วย ETA เพียว ๆ ก็ได้ลำดับเดียวกัน (ถอดเกณฑ์ออกแล้วเทสยังเขียว ลองมาแล้ว)
 *    เคสที่แยกสองเกณฑ์ออกจากกันได้จริงคือ "แถวที่ปิดแล้วมี ETA เก่ากว่าแถวที่ยังค้าง" */
const mix = [row('x', { eta: '2026-08-01', done: true, done_qty: 10 }),
             row('y', { eta: '2026-09-05' })];
const mixed = listFollow(mix, { kind: 'short', entity: 'NSE', showDone: true, today: TD });
ok('เรื่องที่ยังค้างและเลยกำหนด ขึ้นก่อนเรื่องที่ปิดแล้ว แม้ ETA จะเก่ากว่า',
   ids(mixed) === 'y,x', ids(mixed));

ok('ขอดูที่ปิดแล้วก็เห็น',
   ids(listFollow(pool, { kind: 'short', entity: 'NSE', showDone: true, today: TD }))
     .includes('d'));
ok('ค้นหาตรง PO ได้',
   ids(listFollow(pool, { kind: 'short', entity: 'NSE', q: 'po-a', today: TD })) === 'a');
ok('ค้นหาไม่เจอก็คืนกองว่าง ไม่ใช่คืนทั้งกอง',
   listFollow(pool, { kind: 'short', entity: 'NSE', q: 'ไม่มีคำนี้' }).length === 0);
ok('จำกัดจำนวนแถวได้',
   listFollow(pool, { kind: 'short', entity: 'NSE', today: TD, limit: 2 }).length === 2);
ok('ไม่ระบุชนิดก็ได้ทุกชนิดที่เหลือ',
   ids(listFollow(pool, { entity: 'NSE', today: TD })).includes('g'));

/* ยังไม่ได้เลือกนิติบุคคล ห้ามแปลว่า "ไม่กรอง"
 * การโชว์ยอดข้ามนิติบุคคลคืออาการของ A3 ที่ไม่มีอะไรฟ้อง */
const noEnt = listFollow(pool, { kind: 'short', entity: '', today: TD });
ok('ยังไม่เลือกนิติบุคคล เห็นได้แค่แถวที่ยังไม่มีเจ้าของ — A3',
   ids(noEnt) === 'c', ids(noEnt));

const openList = openFollow(pool, { kind: 'short', entity: 'NSE' });
ok('งานค้างนับเฉพาะของนิติบุคคลนี้บวกที่ยังไม่มีเจ้าของ',
   ids(openList) === 'a,c,e', ids(openList));
ok('งานค้างไม่นับที่ปิดแล้วและที่ยกเลิก',
   !ids(openList).includes('d') && !ids(openList).includes('f'));

const orph = orphanFollow(pool, { kind: 'short' });
ok('แถวไม่มีเจ้าของที่ยังต้องตาม ขึ้นแถบเตือน', ids(orph) === 'c', ids(orph));
ok('แถวไม่มีเจ้าของที่ปิดจบแล้ว ต้องหายจากแถบเตือน ไม่ค้างตลอดไป',
   !ids(orph).includes('h'), ids(orph));

const sum = sumFollow(openList, { today: TD });
ok('สรุปสามตัวเลขถูก',
   sum.open === 2 && sum.partial === 1 && sum.late === 1, JSON.stringify(sum));
/* ตัวเลขของหน้า over (เดิม foSum · ตั้งแต่ 21 พ.ย. 2026 คือปุ่มกรองรอคืน foCounts) — ต้องนับแค่เรื่องคืน
 * ไม่งั้นเรื่อง short ทั้งร้อยกว่าเรื่องจะไหลมาโผล่เป็นยอดค้างคืน */
const pool2 = [...pool,
  row('o1', { kind: 'over' }),
  row('o2', { kind: 'over', done_qty: 3 }),
  row('o3', { kind: 'over', done: true, done_qty: 10 }),
  row('o4', { kind: 'over', entity: 'TUE-H' })];
const overSum = sumFollow(openFollow(pool2, { kind: 'over', entity: 'NSE' }));
ok('หน้า over นับเฉพาะเรื่องคืนของนิติบุคคลนี้ที่ยังค้าง',
   overSum.open === 2 && overSum.partial === 1, JSON.stringify(overSum));
ok('ส่งกองว่างมาก็ไม่พัง',
   listFollow(null).length === 0 && openFollow(null).length === 0 &&
   orphanFollow(null).length === 0 && sumFollow(null).open === 0);


console.log('\n=== G. เศษทศนิยมที่วิ่งผ่านชีตกลับมา ===');
/* ⚠️ ยอดที่ผ่าน Google Sheets กลับมาอาจเป็น 0.30000000000000004 แทน 0.3
 *    เดิมทั้ง statusOf และ closeFollow เทียบค่าดิบ แถวจึงค้างเป็น "เหลือ 0" ตลอดไป
 *    ปิดทั้งใบก็ไม่ติด done · ใส่ยอดเองก็โดนกฎต้องมากกว่าศูนย์ — ผู้ตรวจ #67 รันเจอ */
const fz = { id: 'FZ', kind: 'short', entity: 'NSE', code: CODE,
             qty: 0.1 + 0.2, done_qty: 0, done: false };
const fz1 = closeFollow(fz, { qty: 0.1, at: NOW });
ok('ปิดบางส่วนของยอดที่มีเศษ float ยังค้างตามจริง',
   statusOf(fz1) === 'partial' && remainOf(fz1) === 0.2,
   JSON.stringify({ st: statusOf(fz1), remain: remainOf(fz1) }));
const fz2 = closeFollow(fz1, { at: NOW });
ok('ปิดที่เหลือของยอดที่มีเศษ float ต้องจบจริง ไม่ค้างเป็นเหลือ 0',
   fz2.done === true && statusOf(fz2) === 'done',
   JSON.stringify({ done: fz2.done, done_qty: fz2.done_qty, st: statusOf(fz2) }));
ok('แถวที่ยอดปิดเท่ากับยอดหลังปัดแล้ว อ่านสถานะว่าเสร็จ แม้ไม่มีธง done',
   statusOf({ qty: 0.1 + 0.2, done_qty: 0.3 }) === 'done');
ok('ต่างกันจริงในห้าตำแหน่ง ยังนับว่าค้าง ไม่ใช่ปัดทิ้งจนกลายเป็นเสร็จ',
   statusOf({ qty: 10, done_qty: 9.9999 }) === 'partial');


console.log('\n=== H. ไม่มีทางตั้งเรื่อง short ด้วยมือบนจอ (เจ้าของสั่ง 8 ธ.ค. 2026 "ทุกอย่างต้องเป็นไปตามไฟล์") ===');
/* เดิมหมวด H/I ยืนยันว่าแผง "เพิ่มเรื่องเอง" มีอยู่ (วันที่แบบเวลาไทยของ fuSave · ปุ่มค้นไม่ถูกทับ)
 * แผงนั้นตัดออกแล้ว — แทนที่ด้วยการยืนยันว่าไม่มี · node เรนเดอร์จอไม่ได้ จึงตรวจที่ตัวโค้ด */
const appSrc = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const htmlSrc = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
ok('index.html ไม่มีแผง/ปุ่มเพิ่มเรื่องเอง (fuShow · fuSave · fol-add · ข้อความ "เพิ่มเรื่องเอง")',
   !htmlSrc.includes('fuShow') && !htmlSrc.includes('fuSave') && !htmlSrc.includes('fol-add') && !htmlSrc.includes('เพิ่มเรื่องเอง'));
ok('app.js ไม่มีฟอร์มเพิ่มเรื่องเอง (function fuSave · fuShow · fuReady · onFuCode) และไม่เรียก makeFollow ตรง ๆ',
   !/function fuSave\b/.test(appSrc) && !/\bfuShow\b/.test(appSrc) && !/\bfuReady\b/.test(appSrc)
   && !/\bonFuCode\b/.test(appSrc) && !/\bmakeFollow\(/.test(appSrc));
/* เรื่องเก่าที่เคยคีย์เองยังต้องอยู่ — ห้ามลบ 'manual' ออกจาก SOURCES
 * migrateFollow เขียน source ที่ไม่รู้จักทับเป็น 'file' ลบแล้วเรื่องเก่าจะถูกเปลี่ยนป้ายเงียบ ๆ และส่งขึ้นชีตใหม่ทั้งกอง */
{
  const oldManual = makeFollow({ kind: 'short', entity: 'TUE-H', code: 'MX1', qty: 3, po: 'PO-T9', type: 'ขาด',
                                 source: 'manual', date: '2026-11-01', now: '2026-11-01T02:00:00.000Z' });
  ok('SOURCES ยังมี manual', SOURCES.includes('manual'));
  ok('migrateFollow(เรื่อง manual เก่า) คืนแถวเดิมทั้งตัว — ไม่เปลี่ยนป้าย ไม่ติดธงส่งขึ้นชีตใหม่',
     migrateFollow(oldManual, { known: ['TUE-H'] }) === oldManual && oldManual.source === 'manual');
  ok('listFollow ยังแสดงเรื่อง manual เก่า', listFollow([oldManual], { kind: 'short', entity: 'TUE-H' }).length === 1);
}

/* วันที่ที่ผู้เรียกส่งมาต้องชนะค่าตั้งต้นจริง ๆ ไม่ใช่แค่รับไว้เฉย ๆ (ผู้ตรวจ #68 · ยังใช้กับทุกทางที่ตั้งเรื่อง) */
const dz = makeFollow({ kind: 'short', entity: E, code: CODE, qty: 1, po: 'PO-TZ',
                        type: 'ขาด', date: '2026-09-11',
                        now: '2026-09-10T18:30:00.000Z' });
ok('date ที่ผู้เรียกส่งมาชนะวันที่แบบ UTC ที่แกะจาก created_at',
   dz.date === '2026-09-11' && dz.created_at === '2026-09-10T18:30:00.000Z',
   JSON.stringify({ date: dz.date, created_at: dz.created_at }));


console.log('\n=== J. ของเกินรอคืน (คิดสดจากสมุด) ===');
/* PO หนึ่งใบสั่ง 10 ชิ้น · สูตรใช้รหัสนี้ชิ้นละ 10 ⇒ ต้องใช้ 100
 * เลขทั้งหมดสมมติขึ้นมา ไม่ใช่ของจริงจากงาน */
const PO = 'TM9000H001', PO2 = 'TM9000H002', C1 = 'MC-100', C2 = 'MC-200', PN = '7001';
const recv = (o = {}) => ({ id: 'E' + Math.random().toString(36).slice(2, 8),
  entity: 'TUE-H', kind: 'receive', material_code: C1, qty: 120, doc_ref: PO,
  doc_kind: 'po', at: '2026-09-01T03:00:00.000Z', person: 'ก', voided: false, ...o });
const headerOf = po => po === PO ? { pn: PN, order: 10, date: '2026-09-01' }
                     : po === PO2 ? { pn: PN, order: 5, date: '2026-09-02' } : null;
const usageOf = (pn, code) => (pn === PN && code === C1) ? 10 : null;
const opt = { headerOf, usageOf };

const o1 = overAll([recv()], 'TUE-H', opt);
ok('รับ 120 สูตรต้องใช้ 100 ⇒ เกิน 20',
   o1.length === 1 && o1[0].over === 20 && o1[0].bom_qty === 100 && o1[0].recv === 120,
   JSON.stringify(o1[0]));
ok('บอก P/N กับจำนวนสั่งของใบนั้นมาด้วย', o1[0].pn === PN && o1[0].order === 10);

ok('รับเท่าสูตรพอดี ไม่ขึ้นเป็นของเกิน',
   overAll([recv({ qty: 100 })], 'TUE-H', opt).length === 0);
ok('เกินน้อยกว่าค่าเผื่อ ไม่ขึ้น',
   overAll([recv({ qty: 100 + OVER_MIN - 0.5 })], 'TUE-H', opt).length === 0);
ok('เกินเท่าค่าเผื่อพอดี ขึ้น',
   overAll([recv({ qty: 100 + OVER_MIN })], 'TUE-H', opt).length === 1);

// ⚠️ ข้อนี้คือหัวใจ — ไม่หักของที่คืนไปแล้ว รายการเดิมจะโผล่กลับมาแล้วมีคนคืนซ้ำ
const back = { ...recv({ kind: 'sendback', qty: 20, id: 'B1' }) };
ok('คืนไปแล้วต้องหักออก จนไม่เหลือของเกิน',
   overAll([recv(), back], 'TUE-H', opt).length === 0);
const half = overAll([recv(), { ...back, qty: 5 }], 'TUE-H', opt);
ok('คืนไปบางส่วน เหลือเท่าที่ยังไม่ได้คืน',
   half.length === 1 && half[0].over === 15 && half[0].sentBack === 5, JSON.stringify(half[0]));

ok('รายการที่ยกเลิกแล้วไม่นับ (B1)',
   overAll([recv(), recv({ id: 'E9', qty: 50, voided: true })], 'TUE-H', opt)[0].recv === 120);
ok('ใบส่งคืนที่ยกเลิกแล้วก็ไม่นับ',
   overAll([recv(), { ...back, voided: true }], 'TUE-H', opt).length === 1);

ok('ของนิติบุคคลอื่นไม่ปนเข้ามา (A3)',
   overAll([recv(), recv({ id: 'E8', entity: 'TUE-U', qty: 900 })], 'TUE-H', opt)[0].recv === 120);
ok('คนละ PO แยกกันคนละแถว',
   overAll([recv(), recv({ id: 'E7', doc_ref: PO2, qty: 70 })], 'TUE-H', opt).length === 2);
ok('รับเข้าที่ไม่ได้อ้าง PO ไม่ถูกนับ',
   overAll([recv({ doc_ref: '' })], 'TUE-H', opt).length === 0);
ok('ชนิดอื่นในสมุดไม่ถูกนับเป็นยอดรับ',
   overAll([recv({ kind: 'issue', qty: 900 }), recv()], 'TUE-H', opt)[0].recv === 120);

throws('ลืมส่งนิติบุคคลต้องดัง ไม่ใช่คิดรวมทุกโรงงาน',
       () => overAll([recv()], '', opt), 'A3');
throws('ลืมส่ง usageOf ต้องดัง', () => overAll([recv()], 'TUE-H', { headerOf }), 'usageOf');

/* ⚠️ คู่ที่คำนวณไม่ได้ต้องโผล่พร้อมเหตุผล ไม่ใช่เงียบหาย และไม่ใช่ "เกินทั้งก้อน" */
const noBom = overAll([recv({ material_code: C2 })], 'TUE-H', opt);
ok('รหัสที่ไม่มีในสูตร = คำนวณไม่ได้ ไม่ใช่เกินทั้งก้อน',
   noBom.length === 1 && noBom[0].over === null && noBom[0].why.includes('ไม่มีรหัสนี้ในสูตร'),
   JSON.stringify(noBom[0]));
const noHead = overAll([recv({ doc_ref: 'TM9000H999' })], 'TUE-H', opt);
ok('ไม่รู้ P/N ของใบนั้น = คำนวณไม่ได้', noHead.length === 1 && noHead[0].why.includes('P/N'));
const noOrder = overAll([recv({ doc_ref: PO2 })], 'TUE-H',
                        { headerOf: () => ({ pn: PN, order: 0 }), usageOf });
ok('ยังไม่รู้จำนวนสั่ง = คำนวณไม่ได้ ไม่ใช่เกินทั้งก้อน',
   noOrder.length === 1 && noOrder[0].why.includes('จำนวนสั่ง'));

// ⚠️ กับดักที่ตัวคิดยอดเกินรุ่นแรกตกไปแล้ว — byPn() คืนอ็อบเจกต์ทั้งแถว คูณแล้วได้ NaN
const objUsage = overAll([recv()], 'TUE-H',
                         { headerOf, usageOf: () => ({ usage: 10 }) });
ok('ส่ง usageOf ที่คืนอ็อบเจกต์ ต้องกลายเป็นคำนวณไม่ได้ ไม่ใช่ NaN เงียบ ๆ',
   objUsage.length === 1 && objUsage[0].over === null && !!objUsage[0].why,
   JSON.stringify(objUsage[0]));

// ยอดรับที่หน้านี้ใช้ ต้องเป็นยอดเดียวกับที่หน้ารับเข้าใช้ ไม่ใช่คนละสูตรที่ค่อย ๆ เพี้ยนจากกัน
const bookMix = [recv(), recv({ id: 'E6', qty: 30 }), recv({ id: 'E5', qty: 9, voided: true }), back];
ok('ยอดรับตรงกับ receivedOfDoc ของ balance.js',
   overAll(bookMix, 'TUE-H', opt)[0].recv === receivedOfDoc(bookMix, 'TUE-H', PO).get(C1).qty);

console.log('\n=== K. ตั้งเรื่องคืน · ใบส่งคืน Delta ===');
const candRow = overAll([recv()], 'TUE-H', opt)[0];
ok('ตัดคู่ที่ตั้งเรื่องไว้แล้วออก',
   overPending([candRow], [makeFollow({ kind: 'over', entity: 'TUE-H', code: C1, po: PO,
                                     part_no: PN, qty: 20 })]).length === 0);
ok('เรื่องที่ปิดจบแล้วไม่กันไว้ ถ้าเกินอีกก็ต้องเห็นอีก',
   overPending([candRow], [{ ...makeFollow({ kind: 'over', entity: 'TUE-H', code: C1, po: PO,
                                          part_no: PN, qty: 20 }), done: true }]).length === 1);
ok('เรื่องของ PO อื่นไม่กัน',
   overPending([candRow], [makeFollow({ kind: 'over', entity: 'TUE-H', code: C1, po: PO2,
                                     part_no: PN, qty: 20 })]).length === 1);

const overCase = fromOverRow(candRow, { entity: 'TUE-H', person: 'ผู้ทดสอบ' });
ok('ตั้งเรื่องแล้วได้งานตามแบบของเกิน', overCase.kind === 'over' && overCase.qty === 20);
ok('แช่แข็งยอดสั่ง · ตามสูตร · ที่รับมา ไว้ในเรื่อง',
   overCase.order_qty === 10 && overCase.bom_qty === 100 && overCase.recv_qty === 120, JSON.stringify(overCase));
ok('รู้ว่ามาจากระบบคำนวณให้', overCase.source === 'auto' && overCase.created_by === 'ผู้ทดสอบ');
throws('แถวที่คำนวณไม่ได้ ตั้งเรื่องไม่ได้', () => fromOverRow(noBom[0], { entity: 'TUE-H' }));
throws('ตั้งเรื่องโดยไม่บอกนิติบุคคลไม่ได้ (A3)', () => fromOverRow(candRow, {}), 'A3');

// ⚠️ เวลาไทยเร็วกว่า UTC 7 ชม. — กดตั้งเรื่องก่อนเจ็ดโมงเช้าแล้วปล่อยให้ makeFollow
//    สไลซ์วันที่จาก toISOString() เอง จะได้ "ตั้งวันที่" เป็นเมื่อวาน (กับดักเดิมของผู้ตรวจ #68)
const dawnAt = '2026-09-19T23:00:00.000Z';   // = 06:00 น. ของวันที่ 20 ก.ย. ตามเวลาไทย
ok('ตั้งเรื่องก่อนเจ็ดโมงเช้า ต้องได้วันที่ตามเวลาไทย ไม่ใช่ UTC',
   fromOverRow(candRow, { entity: 'TUE-H', person: 'ผู้ทดสอบ',
                          at: dawnAt, date: '2026-09-20' }).date === '2026-09-20',
   fromOverRow(candRow, { entity: 'TUE-H', at: dawnAt, date: '2026-09-20' }).date);
ok('เวลาที่บันทึกยังเป็น ISO เต็มตามเดิม (D5)',
   fromOverRow(candRow, { entity: 'TUE-H', at: dawnAt, date: '2026-09-20' }).created_at === dawnAt);

// ยอดที่แช่แข็งต้องไม่ขยับตามใบที่คีย์ทีหลัง
const later = overAll([recv(), recv({ id: 'E4', qty: 500 })], 'TUE-H', opt)[0];
ok('คีย์รับเพิ่มทีหลัง ยอดในเรื่องที่ตั้งไปแล้วต้องไม่ขยับ',
   overCase.recv_qty === 120 && later.recv === 620);

const sb = sendbackEntry(overCase, { qty: 20, person: 'ผู้ทดสอบ', device: 'test',
                                 reason_code: 'over', at: '2026-09-05T03:00:00.000Z' });
ok('ใบส่งคืนเป็นชนิด sendback', sb.kind === 'sendback' && sb.qty === 20);
ok('ใบส่งคืนต้องพกเลข PO ไปด้วย ไม่งั้นหักกับใบเดิมไม่ได้',
   sb.doc_ref === PO && sb.doc_kind === 'po');
ok('ใบส่งคืนตัดสต็อกจริง (sign = -1)', signedQty(sb) === -20, String(signedQty(sb)));
ok('ติดรหัสวัตถุดิบกับ P/N ไปด้วย', sb.material_code === C1 && sb.part_no === PN);
throws('คืนเกินยอดที่ค้างอยู่ไม่ได้', () => sendbackEntry(overCase, { qty: 21, person: 'ก',
                                                                 reason_code: 'over' }), 'ไม่เกิน');
throws('คืนจำนวนศูนย์ไม่ได้', () => sendbackEntry(overCase, { qty: 0, person: 'ก', reason_code: 'over' }));
throws('ต้องเลือกเหตุผล', () => sendbackEntry(overCase, { qty: 1, person: 'ก' }), 'เหตุผล');
throws('เลือกอื่น ๆ แล้วต้องเขียนอธิบาย',
       () => sendbackEntry(overCase, { qty: 1, person: 'ก', reason_code: 'other' }), 'อธิบาย');
throws('เรื่องของขาดเอามาคืนไม่ได้',
       () => sendbackEntry(makeFollow({ kind: 'short', entity: 'TUE-H', code: C1, po: PO,
                                        type: 'ขาด', qty: 1 }), { qty: 1, person: 'ก',
                                        reason_code: 'over' }), 'ของเกิน');
throws('เรื่องที่ยกเลิกแล้วคืนไม่ได้',
       () => sendbackEntry({ ...overCase, voided: true }, { qty: 1, person: 'ก',
                                                        reason_code: 'over' }), 'ยกเลิก');
ok('ล็อตไม่บังคับ — ของเกินคิดต่อ PO ล็อตมักไม่รู้ (A4)', KINDS.sendback.lot === false);

// คืนแล้วต้องหายไปจากรายการที่ระบบคำนวณได้ทันที
ok('บันทึกใบส่งคืนแล้ว ของเกินก้อนนั้นหายไปจากจอ',
   overAll([recv(), sb], 'TUE-H', opt).length === 0);

console.log('\n=== L. ใบนี้ยังรับมาไม่ครบอีกกี่รหัส (คำเตือนก่อนกดคืน) ===');
/* ⚠️ เตือนอย่างเดียว ห้ามบล็อก (A4) — แต่ต้องเตือน เพราะ "รหัสหนึ่งเกินทั้งที่อีกรหัสยังไม่มา"
 *    เป็นอาการของการคีย์รับเข้าผิดใบได้พอ ๆ กับเป็นเรื่องปกติ */
const bomRowsOf = pn => pn === PN ? [{ code: C1, usage: 10 }, { code: C2, usage: 2 }] : [];
const sOpt = { headerOf, bomRowsOf };

const sh1 = shortOfPo([recv()], 'TUE-H', PO, sOpt);
ok('รหัสที่ยังไม่ได้รับเลย ขึ้นว่าขาดเต็มจำนวน',
   sh1.length === 1 && sh1[0].code === C2 && sh1[0].miss === 20 && sh1[0].have === 0,
   JSON.stringify(sh1));
ok('รหัสที่รับเกินแล้วไม่ขึ้นในรายการขาด', !sh1.some(x => x.code === C1));

ok('รับครบทุกรหัสแล้วไม่เตือนอะไร',
   shortOfPo([recv(), recv({ id: 'X1', material_code: C2, qty: 20 })], 'TUE-H', PO, sOpt).length === 0);
const sh2 = shortOfPo([recv(), recv({ id: 'X2', material_code: C2, qty: 5 })], 'TUE-H', PO, sOpt);
ok('รับมาบางส่วน บอกว่าขาดอีกเท่าไหร่', sh2[0].miss === 15 && sh2[0].have === 5);

/* ⚠️ ต้องหักของที่คืนไปแล้วออกจากยอดรับ เงื่อนไขเดียวกับ overAll (ผู้ตรวจ #90 รอบ 1 ข้อสังเกต 3)
 *    ของที่คืนได้ถูกจำกัดไว้ไม่เกินส่วนที่เกินอยู่แล้ว ใบที่คืนตามปกติจึงยังไม่ขึ้นว่าขาด */
ok('รับเกินแล้วคืนส่วนที่เกิน ยังไม่นับว่าขาด',
   shortOfPo([recv(), recv({ id: 'X3', material_code: C2, qty: 25 }),
              { ...back, material_code: C2, qty: 5 }], 'TUE-H', PO, sOpt).length === 0);
ok('คืนไปจนต่ำกว่าที่สูตรต้องใช้ ต้องขึ้นว่าขาดตามจริง',
   (shortOfPo([recv(), recv({ id: 'X3b', material_code: C2, qty: 25 }),
              { ...back, material_code: C2, qty: 8 }], 'TUE-H', PO, sOpt)[0] || {}).miss === 3);
ok('ใบส่งคืนที่ยกเลิกแล้วไม่ถูกหัก',
   shortOfPo([recv(), recv({ id: 'X3c', material_code: C2, qty: 20 }),
              { ...back, material_code: C2, qty: 20, voided: true }], 'TUE-H', PO, sOpt).length === 0);
ok('รายการที่ยกเลิกแล้วไม่นับเป็นของที่รับมา',
   shortOfPo([recv(), recv({ id: 'X4', material_code: C2, qty: 20, voided: true })],
             'TUE-H', PO, sOpt)[0].miss === 20);
ok('ของนิติบุคคลอื่นไม่นับ (A3)',
   shortOfPo([recv(), recv({ id: 'X5', material_code: C2, qty: 20, entity: 'TUE-U' })],
             'TUE-H', PO, sOpt)[0].miss === 20);
ok('ของ PO อื่นไม่นับ',
   shortOfPo([recv(), recv({ id: 'X6', material_code: C2, qty: 20, doc_ref: PO2 })],
             'TUE-H', PO, sOpt)[0].miss === 20);

ok('ไม่รู้จำนวนสั่ง = ไม่มีอะไรให้เทียบ ตอบว่าง ไม่ใช่เตือนมั่ว',
   shortOfPo([recv()], 'TUE-H', PO, { headerOf: () => ({ pn: PN, order: 0 }), bomRowsOf }).length === 0);
ok('ไม่รู้จัก PO ใบนี้ ตอบว่าง', shortOfPo([recv()], 'TUE-H', 'TM9000H777', sOpt).length === 0);
ok('ไม่มีสูตรของ P/N นั้น ตอบว่าง',
   shortOfPo([recv()], 'TUE-H', PO, { headerOf, bomRowsOf: () => [] }).length === 0);
throws('ลืมส่งนิติบุคคลต้องดัง', () => shortOfPo([recv()], '', PO, sOpt), 'A3');
throws('ลืมส่งสูตรต้องดัง', () => shortOfPo([recv()], 'TUE-H', PO, { headerOf }), 'bomRowsOf');

/* ⚠️ shortOfPo คืน [] ทั้งตอนรับครบและตอนเทียบไม่ได้ · บนกล่องที่ตัดของจริง
 *    "ไม่มีคำเตือน" ต้องไม่ถูกอ่านว่า "ตรวจแล้วไม่มีปัญหา" (ผู้ตรวจ #90 รอบ 2 ข้อ 1) */
ok('รับครบแล้ว = เทียบได้ และไม่มีเหตุผลค้าง',
   shortWhyOf(PO, sOpt) === '' &&
   shortOfPo([recv(), recv({ id: 'W1', material_code: C2, qty: 20 })], 'TUE-H', PO, sOpt).length === 0);
ok('ไม่รู้จัก PO ใบนี้ บอกว่ายังไม่ได้นำเข้าไฟล์ PO',
   shortWhyOf('TM9000H777', sOpt).includes('ยังไม่รู้จัก PO'), shortWhyOf('TM9000H777', sOpt));
ok('ยังไม่รู้จำนวนสั่ง บอกตรง ๆ',
   shortWhyOf(PO, { headerOf: () => ({ pn: PN, order: 0 }), bomRowsOf }).includes('จำนวนสั่ง'));
ok('ไม่มี P/N ของใบนั้น บอกตรง ๆ',
   shortWhyOf(PO, { headerOf: () => ({ pn: '', order: 3 }), bomRowsOf }).includes('P/N'));
ok('ไม่มีสูตรของ P/N นั้น บอกว่าไม่มีสูตรและบอกว่า P/N ไหน',
   shortWhyOf(PO, { headerOf, bomRowsOf: () => [] }) === 'ไม่มีสูตรของ ' + PN);
ok('สูตรที่มีแต่บรรทัดต่อชิ้นศูนย์ ก็เทียบไม่ได้',
   shortWhyOf(PO, { headerOf, bomRowsOf: () => [{ code: C1, usage: 0 }] }).includes('ไม่มีสูตร'));
ok('ไม่มีเลข PO ก็ต้องบอก ไม่ใช่เงียบ', shortWhyOf('', sOpt) !== '');
throws('ลืมส่งสูตรต้องดัง (shortWhyOf)', () => shortWhyOf(PO, { headerOf }), 'bomRowsOf');

/* ⚠️ ยอดคืนมากกว่ายอดรับเกิดได้ถ้าใบรับเข้าถูกยกเลิกทีหลัง หรือเรื่องถูกตั้งด้วยมือเกินของจริง
 *    ถ้าปล่อยให้ "รับมาแล้ว" ติดลบ เลขขาดจะโตเกินยอดสั่งจนอ่านเหมือนข้อมูลเพี้ยน
 *    (ผู้ตรวจ #90 รอบ 3 ข้อ 1 · เจ้าของสั่งให้แก้) */
{
  const over = [recv(), { ...back, material_code: C2, qty: 50 }];   // คืน C2 ทั้งที่ไม่เคยรับ
  const r = shortOfPo(over, 'TUE-H', PO, sOpt)[0];
  ok('คืนมากกว่าที่รับ "ขาด" ต้องไม่เกินยอดที่สูตรต้องใช้',
     r.have === 0 && r.miss === r.need && r.need === 20, JSON.stringify(r));
}

/* ── ข้อ 2 · วันที่ปิดเรื่องตามวันที่คนคีย์ · เวลาซิงค์ห้ามถอยหลัง (D5) ── */
{
  const base = makeFollow({ kind: 'over', entity: 'TUE-H', code: C1, po: PO, part_no: PN, qty: 10 });
  const yday = '2026-09-19T03:00:00.000Z';
  const rec = closeFollow(base, { qty: 4, by: 'ก', doneAt: yday });
  ok('done_at ตามวันที่ที่คนคีย์', rec.done_at === yday, rec.done_at);
  ok('updated_at ยังเป็นเวลาจริง ไม่ถอยหลังตาม (D5)',
     rec.updated_at !== yday && rec.updated_at > yday, rec.updated_at);
  ok('ไม่ส่ง doneAt ก็ยังเป็นเวลาปัจจุบันเหมือนเดิม',
     closeFollow(base, { qty: 4, by: 'ก' }).done_at > yday);
  ok('done_qty ยังคิดเหมือนเดิม ไม่โดนวันที่กวน', rec.done_qty === 4 && rec.done === false);
}

console.log('\n=== M. ต่อสายหน้า over รอคืน (อ่านซอร์ส) ===');
const appOver = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const htmlOver = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');

ok('มีแท็บ over รอคืน ในกลุ่ม Mat Follow up',
   /\{ k: 'fover',\s+label: 'over รอคืน' \}/.test(appOver));
ok('มีแผงรองรับจริง ไม่ใช่ปุ่มที่กดแล้วได้จอเปล่า',
   htmlOver.includes(`tab==='fover'`));

// ⚠️ กับดักเดิมของตัวคิดยอดเกินรุ่นแรก — ส่งอ็อบเจกต์ทั้งแถวเข้าไปแล้วคูณได้ NaN เงียบ ๆ
ok('หน้าจอส่ง usageOf ที่คืนตัวเลขต่อชิ้น ไม่ใช่ byPn ทั้งแถว',
   /const bomUsageOf = \(pn, code, date, has\) => bomIdx\.value\.usageOf\(pn, code, date, has\)/.test(appOver)   // ดัชนีคืนตัวเลข (มีเทสหมวด SP)
   && !/usageOf: byPn/.test(appOver));
ok('ตัดคู่ที่ตั้งเรื่องไว้แล้วออกจากรายการที่ระบบคำนวณได้',
   /overPending\(foCalc\.value\.filter\(r => !r\.why\), shorts\.value, \{ entity: entity\.value \}\)/.test(appOver));   // นิติบุคคลบนจอ (codex รอบ 2 ข้อ 6)
ok('การ์ด "คำนวณไม่ได้" มีจริง — ไม่งั้น PO พวกนั้นหายจากจอเงียบ ๆ',
   /foBlocked/.test(appOver) && htmlOver.includes('v-if="foBlocked.length"'));

// การ์ดเทียบยอดที่ Delta ตัด ซ่อนไว้ชั่วคราว (เจ้าของสั่ง 15 พ.ย. 2026) — ลบทิ้งจริงทีหลัง แล้วเปลี่ยนข้อนี้
ok('การ์ดเทียบยอดที่ Delta ตัด ซ่อนอยู่ ไม่โผล่ในแท็บ over รอคืน',
   htmlOver.includes('<div class="card" v-if="false && ocMatch.dates.length">'));

/* ⚠️ การ์ดเทียบยอดที่ Delta ตัด ต้องคิดของเกินฝั่งเราแบบไม่มีเพดาน OVER_MIN
 *    ส่ง foNew เข้าไปเมื่อไหร่ ของเกินต่ำกว่า 1 หน่วย (ค่าปกติของไฟล์เคมี) จะหายทั้งก้อน
 *    แล้วการ์ดขึ้นแถบแดงว่า "เรามีน้อยกว่า" ทั้งที่ยอดตรงกันเป๊ะ (ผู้ตรวจ #102 รอบ 1) */
ok('การ์ดเทียบยอด Delta ตัด ใช้ของเกินที่ไม่มีเพดาน OVER_MIN ไม่ใช่ foNew',
   /pending: ocPending\.value/.test(appOver)
   && /const foCalc0 = computed\([\s\S]{0,400}min: -Infinity/.test(appOver)
   // stops: false — ใบตัดยอดนับของที่ไม่ติดตามด้วย (ของยังอยู่ในคลัง · เจ้าของเคาะ 5 พ.ย. 2026)
   // r.over >= 0 — foCalc0 เก็บแถวติดลบไว้ให้คำเตือน · ใบตัดยอดได้แถวเท่าเดิม (= min: 0)
   && /const ocPending = computed\(\(\) => overPending\(foCalc0\.value\.filter\(r => !r\.why && r\.over >= 0\), shorts\.value, \{ stops: false \}\)\)/.test(appOver)
   && !/pending: foNew\.value/.test(appOver));
ok('การ์ด "ของเกินที่ระบบคำนวณได้" ยังคงเพดาน 1 หน่วยไว้เหมือนเดิม',
   /const foCalc = computed\(\(\) => foCalc0\.value\.filter\(r => r\.why \|\| r\.over >= OVER_MIN\)\)/.test(appOver)
   && htmlOver.includes('ยอดที่ต่ำกว่า 1 หน่วยไม่นับว่าเกิน'));

ok('foStart ส่งวันที่ตามเวลาไทยเข้าไปเอง ไม่ปล่อยให้เป็น UTC',
   /fromOverRow\(row, \{[\s\S]{0,160}date: todayLocal\(\)/.test(appOver));

// 27 พ.ย. 2026: ปุ่ม "คืนแล้ว" + ช่องยอด + กล่อง "รายละเอียด…" ถูกแทนด้วยหน้าต่าง "คืนของ" (เจ้าของสั่ง)
//   ล็อตตัดทิ้ง · เหตุผล + หมายเหตุอยู่ในแบบ 1 · ไม่ถามซ้ำเมื่อคงคลังจะติดลบ (over ต้องคืนได้ทุกกรณี)
ok('ปุ่มคืนของเปิดหน้าต่าง · ไม่มีปุ่มคืนแล้ว ช่องยอดในแถว หรือกล่องรายละเอียดเดิมเหลืออยู่',
   /@click="openReturn\(r\.s\)">คืนของ<\/button>/.test(htmlOver) && /v-if="rt\.row"/.test(htmlOver)
   && !/foReturn|askReturn|doReturn|foGot|v-if="rb\.row"|รายละเอียด…<\/button>/.test(htmlOver + appOver));
ok('หน้าต่างคืนของไม่มีช่องล็อต (เจ้าของสั่งตัด 27 พ.ย. 2026)',
   !/rt\.lot|rbLots/.test(htmlOver + appOver));
/* ⚠️ เคมีคิดเป็นกิโลกรัม มีทศนิยม · ลบ float ดิบ ๆ ในเทมเพลตจะได้ 1.3499999999999999
 *    ขณะที่ตารางข้างหลังขึ้น 1.35 เพราะผ่าน remainOf (ผู้ตรวจ #90 รอบ 1 · INVARIANTS A2) */
ok('ยอด "ยังค้าง" ในหน้าต่างคืนของมาจาก remainOf ผ่าน mrpNum ไม่ใช่ลบ float ดิบ ๆ ในเทมเพลต — A2',
   /const rtRemain = computed\(\(\) => \(rt\.row \? remainOf\(rt\.row\) : 0\)\)/.test(appOver)
   && htmlOver.includes('{{ mrpNum(rtRemain) }}') && !/rt\.row\.qty\s*-\s*\(?(Number\()?rt\.row\.done_qty/.test(htmlOver)
   && /\brtRemain\b/.test(appOver.slice(appOver.lastIndexOf('return {'))));
{ // ค่าที่ rtRemain คืน ต้องตรงกับค่าตั้งต้นของช่อง "จำนวนที่คืน" เป๊ะ (ทางเดียวกัน)
  const frac2 = { qty: 2.96, done_qty: 1.61 };
  ok('เคสทศนิยมที่เคยโชว์ยาวเกินจอ ผ่าน remainOf แล้วได้ 1.35',
     remainOf(frac2) === 1.35 && frac2.qty - frac2.done_qty !== 1.35,
     `${remainOf(frac2)} vs ${frac2.qty - frac2.done_qty}`);
}
ok('ใบยังรับไม่ครบตามสูตร / คืนเกินยอดที่ระบบคิดได้ = เตือนในหน้าต่าง ไม่บล็อก (rtWarn ไม่อยู่ในเงื่อนไขปุ่ม)',
   htmlOver.includes('v-if="rtWarn"') && /const rtWarn = computed/.test(appOver)
   && /const rtReady = computed\(\(\) => !!\(rt\.row && !rt\.busy && rtQty\.value > 0 && rt\.person\.trim\(\) && !rtProblem\.value\)\)/.test(appOver));
ok('คงคลังจะติดลบ = ไม่ถามซ้ำ ไม่บล็อก (เจ้าของสั่ง 27 พ.ย. 2026 — ให้หน้ายอดคงคลังขึ้นจ่ายเกินเอง)',
   !/confirm\(/.test(appOver.slice(appOver.indexOf('async function saveReturnPop'), appOver.indexOf('async function foReopen'))));
ok('บันทึกลงสมุดก่อน แล้วค่อยบันทึกเรื่อง และผูกเลขที่รายการไว้ให้ไล่ย้อนได้',
   /await db\.put\('entries', add\);[\s\S]{0,120}for \(const r of recs\) await fsPut\(r\)/.test(appOver)
   && /rec\.return_entry_id = /.test(fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8')));

/* ── ข้อสังเกตหกข้อของผู้ตรวจ #90 (เจ้าของสั่งให้แก้ 20 ก.ย. 2026) ── */
ok('จับค่าจาก rt.row ไว้ก่อน await — หน้าต่างปิดกลางคันแล้วต้องไม่โยน TypeError',
   /const row = plain\(rt\.row\), at = atFrom\(rt\.date\), person = rt\.person\.trim\(\);/.test(appOver)
   && !/flash\(`[^`]*\$\{rt\.row/.test(appOver));
{
  // ย้ายไปอยู่ใน returnOver (ทั้งกล่องและปุ่มกดทีเดียวใช้ตัวเดียวกัน) — เทสพฤติกรรมแทนการอ่านซอร์ส
  const ov = makeFollow({ kind: 'over', entity: 'TUE-H', po: 'TM0001H901', code: 'C9', part_no: 'PN', qty: 5 });
  const a1 = returnOver(ov, { qty: 2, person: 'ก', at: '2026-11-05T03:00:00.000Z' });
  const a2 = returnOver(a1.rec, { qty: 1, person: 'ก', at: '2026-11-05T04:00:00.000Z' });
  ok('คืนหลายรอบต้องต่อท้ายเลขที่รายการ ไม่ทับของเดิม',
     a2.rec.return_entry_id === a1.entry.id + ' ' + a2.entry.id && remainOf(a2.rec) === 2);
}
ok('หน้าต่างคืนของมีช่องวันที่ ตั้งเป็นวันนี้ทุกครั้งที่เปิด และส่ง atFrom(rt.date) เข้าไป',
   /v-model="rt\.date" type="date"/.test(htmlOver) && /at = atFrom\(rt\.date\)/.test(appOver)
   && /Object\.assign\(rt, \{ row, mode: 1, person: fsBy\.value \|\| '', date: todayLocal\(\)/.test(appOver));
ok('วันที่ที่คนคีย์เป็นวันที่ปิดเรื่องด้วย (ผ่าน returnOver)',
   /returnOver\(row, \{ qty: rtQty\.value, person, device: device\.value, at,/.test(appOver)
   && returnOver(makeFollow({ kind: 'over', entity: 'TUE-H', po: 'P', code: 'C', part_no: 'PN', qty: 3 }),
                 { person: 'ก', at: '2026-10-01T03:00:00.000Z' }).rec.done_at === '2026-10-01T03:00:00.000Z');
/* ⚠️ หน้าต่าง "คืนของ" ตัดของจริงออกจากคลัง · shortOfPo คืน [] ทั้งตอนรับครบและตอนเทียบไม่ได้
 *    "ไม่มีคำเตือน" จึงต้องไม่ถูกอ่านว่า "ตรวจแล้วไม่มีปัญหา" — ต้องถาม shortWhyOf ควบคู่เสมอ
 *    (ผู้ตรวจ #90 รอบ 3 ข้อ 3 · ผู้ตรวจ #199 รอบ 1 ข้อ 1 — เคยหายไปตอนย้ายจากกล่องเดิมมาหน้าต่าง) */
{
  const rtSrc = appOver.slice(appOver.indexOf('const rtWarn = computed('), appOver.indexOf('async function saveReturnPop'));
  ok('ยังไม่เลือกนิติบุคคลที่หัวจอ หน้าต่างต้องบอกว่าเทียบไม่ได้ ไม่ใช่เงียบ (A3)',
     /if \(!entity\.value\) return 'เทียบไม่ได้[^']*ยังไม่ได้เลือกนิติบุคคลที่หัวจอ';/.test(rtSrc)
     && !/!entity\.value\) return '';/.test(rtSrc) && htmlOver.includes('v-if="rtWarn"'), rtSrc);
  ok('เทียบไม่ได้ต้องขึ้นบอกในหน้าต่าง ไม่ใช่เงียบเหมือนตอนรับครบ (rtWarn ส่ง shortWhy)',
     /shortWhy: short\.length \? '' : shortWhyOf\(o\.po, opt\)/.test(rtSrc)
     // ที่ต้องส่ง: ไม่ส่ง shortWhy แล้ว returnOverWarn เงียบเท่ากับตอนรับครบ แยกสองกรณีไม่ออก
     && returnOverWarn({ after: 0, short: [], qty: 5, over: null }) === ''
     && returnOverWarn({ after: 0, short: [], shortWhy: shortWhyOf('TM9000H777', sOpt), qty: 5, over: null })
          .includes('เทียบไม่ได้'), rtSrc);
}
ok('แบบ 2 รายการ short กรองนิติบุคคลของเรื่อง over เอง (A3) และใช้ offsetShorts',
   /s\.entity === o\.entity/.test(appOver) && /offsetShorts\(row, picks, \{ person, device: device\.value, date: rt\.date, at,\s*bomOf: s => bomNowOf\(entries\.value, s\) \}\)/.test(appOver));
ok('เลือก อื่น ๆ แต่หมายเหตุว่าง = ข้อความแดง + ปุ่มบันทึกกดไม่ได้ · ช่องหมายเหตุไม่มีคำอธิบายล่วงหน้า (เจ้าของสั่ง 27 พ.ย. 2026)',
   /rt\.reason === 'other' && !rt\.note\.trim\(\)\) return 'เลือก "อื่น ๆ" แล้ว — ใส่หมายเหตุก่อน/.test(appOver)
   && htmlOver.includes('<div class="msg bad" v-if="rtProblem">') && htmlOver.includes('<input v-model="rt.note"></label>')
   && htmlOver.includes(':disabled="!rtReady"'));
ok('แบบ 1 ไม่มีเหตุผล "ยกไป PO ถัดไป" (คือแบบ 2 แล้ว)',
   /const rtReasons = REASONS\.sendback\.filter\(r => r\.code !== 'carry'\)\.map\(r => \(r\.code === 'other' \? \{ \.\.\.r, label: 'อื่น ๆ' \} : r\)\)/.test(appOver));
// cancelShort / cancelOver / cancelBuy ใน follow.js ล้วนจบที่ voidFollow (เทสของแต่ละตัวยืนยัน voided + id เดิม)
ok('ยกเลิกเรื่องใช้ voidFollow ไม่ใช่ลบทิ้ง (B1)',
   /(voidFollow|cancelShort|cancelOver|cancelBuy)\(plain\(row\)/.test(appOver) && !/db\.del\('shorts'/.test(appOver));

/* ── ผู้ตรวจ #90 รอบ 4 ข้อ 1 — วันที่คืนที่โชว์กลับมาในตาราง ──────────────
 * done_at ของเรื่องของเกินเป็นวันที่ที่คนเลือกเอง (atFrom) แล้ว
 * ถ้าเทมเพลต slice เอา 10 ตัวแรกของ ISO จะได้วันที่ตาม UTC
 * คนกะเช้ากดตอนตีห้าครึ่งจะเห็น "เมื่อวาน" ขณะที่รายการในสมุดลงวันที่ที่เลือกจริง
 * (ตรวจเฉพาะบล็อกแท็บ fover — บรรทัดของแท็บ fshort เป็นของเดิม ไม่ใช่ของใบนี้) */
{
  const iOver = htmlOver.indexOf(`tab==='fover'`);
  const foverSrc = iOver < 0 ? ''
    : htmlOver.slice(iOver, htmlOver.indexOf(`v-else-if="tab===`, iOver + 1));
  ok('หาบล็อกแท็บ over รอคืน ใน index.html เจอ', foverSrc.length > 0);
  ok('วันที่คืนในตารางผ่าน localDate ไม่ slice ISO เอาเอง',
     /\{\{ localDate\(r\.s\.done_at\) \}\}/.test(foverSrc)
     && !/done_at[^}]*\.slice\(0,\s*10\)/.test(foverSrc));
  ok('localDate ส่งออกให้เทมเพลตใช้ได้จริง',
     /\blocalDate\b/.test(appOver.slice(appOver.lastIndexOf('return {'))));
  // 26 พ.ย. 2026: รอคืน โชว์การลบ ตั้งไว้ − คืนแล้ว = ยังค้าง (สกิล record-ui-evidence · แบบเดียวกับ short รอของ)
  const headO = (foverSrc.match(/<tr v-if="foSeg === 'open'" class="fol-th">.*?<\/tr>/) || [''])[0];
  const colsO = [...headO.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map(m => m[1]);
  // 27 พ.ย. 2026: ช่องปุ่มไม่มีหัว — ยอดที่คืนรอบนี้ย้ายเข้าหน้าต่างคืนของ
  // 8 ธ.ค. 2026: + ยอดที่เกินจริงตอนนี้ ข้างยอดที่ยังค้าง (เจ้าของสั่ง) — ช่องที่ 9 มีเฉพาะปุ่มกรองรอคืน
  ok('รอคืน: หัวคอลัมน์ ยอดที่ตั้งเรื่อง → ยอดที่คืนแล้ว → ยอดที่ยังค้าง → ยอดที่เกินจริงตอนนี้ → ช่องปุ่ม (9 ช่อง)',
     colsO.length === 9 && colsO[3] === 'วัตถุดิบ · วันที่ตั้งเรื่อง' && colsO[4] === 'ยอดที่ตั้งเรื่อง' && colsO[5] === 'ยอดที่คืนแล้ว'
     && colsO[6] === 'ยอดที่ยังค้าง' && colsO[7] === 'ยอดที่เกินจริงตอนนี้' && colsO[8] === '', JSON.stringify(colsO));
  const colgO = (foverSrc.match(/<colgroup>.*?<\/colgroup>/) || [''])[0];
  ok('รอคืน: colgroup 8 ช่อง + ช่องที่ 9 เฉพาะรอคืน · หัว PO / แถวว่างกว้างตาม · ตาราง fol even (ช่องไฟเท่ากัน)',
     (colgO.match(/<col\b/g) || []).length === 9 && (colgO.match(/<col v-if="foSeg === 'open'"/g) || []).length === 1
     && (foverSrc.match(/:colspan="foSeg === 'open' \? 9 : 8"/g) || []).length === 2 && foverSrc.includes('<table class="fol even">'), colgO);
  ok('รอคืน: ยอดที่คืนแล้วอ่านจาก done_qty · ที่มาของยอดตั้งเรื่องผ่าน overSetEvidence (ไม่เขียนเงื่อนไขในเทมเพลต)',
     foverSrc.includes('{{ mrpNum(Number(r.s.done_qty) || 0) }}')
     && foverSrc.includes('<template v-for="ev in [overSetEv(r.s)]"') && !foverSrc.includes('รับมา <span class="mono">{{ mrpNum(r.s.recv_qty) }}</span> −'));
  // ผู้ตรวจ #197: การลบต้องลงตัวกับยอดที่ตั้งเรื่อง — ไม่ลงตัว = ไม่โชว์ (เคสจริงสามแบบที่ผู้ตรวจรันให้ดู)
  ok('overSetEvidence: ตั้งจากระบบ รับมา 100 − ตามสูตร 80 = 20 ลงตัว → โชว์',
     JSON.stringify(overSetEvidence({ qty: 20, recv_qty: 100, bom_qty: 80 })) === '{"from":"bom","recv":100,"base":80}');
  ok('overSetEvidence: คืนไปแล้ว 15 ก่อนตั้งเรื่อง (qty 5 · รับมา 100 · สูตร 80) → ไม่โชว์',
     overSetEvidence({ qty: 5, recv_qty: 100, bom_qty: 80 }) === null);
  ok('overSetEvidence: กลับมาติดตามหลังคืนบางส่วน (qty 3 · รับมา 100 · สูตร 80) → ไม่โชว์',
     overSetEvidence({ qty: 3, recv_qty: 100, bom_qty: 80, order_qty: 10 }) === null);
  ok('overSetEvidence: Delta ทับยอด (qty 3 · ส่งจริง 13 · สั่ง 10 · สูตรเดิม 80) → โชว์แบบ Delta ไม่ใช่ 13 − 80',
     JSON.stringify(overSetEvidence({ qty: 3, recv_qty: 13, bom_qty: 80, order_qty: 10 })) === '{"from":"delta","recv":13,"base":10}');
  ok('overSetEvidence: ทศนิยมเคมี 2.96 − 1.61 = 1.35 ลงตัวหลังปัด (A2) · ไม่มีตัวเลข = ไม่โชว์',
     overSetEvidence({ qty: 1.35, recv_qty: 2.96, bom_qty: 1.61 })?.from === 'bom'
     && overSetEvidence({ qty: 5, recv_qty: null, bom_qty: 1 }) === null && overSetEvidence({ qty: 5, recv_qty: '', order_qty: '' }) === null);
  ok('หัว over รอคืน ใหญ่กลางจอ (class fol-title)', foverSrc.includes('<h2 class="fol-title">over รอคืน</h2>'));
}
{ /* พิสูจน์ว่าสองวิธีให้คนละคำตอบจริง ไม่ใช่เทสที่เขียวทั้งก่อนและหลัง
   * เครื่องในโรงงานตั้งเป็นเวลาไทย (+7) แต่เครื่องที่รันเทสอาจเป็น UTC
   * จึงเลือกเวลาหลังเที่ยงคืนนิดเดียว ซึ่งเลื่อนวันแน่นอนในทุกโซนที่เร็วกว่า UTC */
  const early = new Date(2026, 8, 19, 0, 30, 0);
  const doneAt = atFrom('2026-09-19', early);
  const rec = closeFollow(makeFollow({ kind: 'over', entity: 'TUE-H', code: C1, po: PO,
                                       part_no: PN, qty: 10 }),
                          { qty: 10, by: 'ก', doneAt });
  ok('วันที่คืนที่คนเลือกอ่านกลับมาผ่าน localDate ได้ตรงเดิม',
     localDate(rec.done_at) === '2026-09-19', rec.done_at);
  const eastOfUtc = early.getTimezoneOffset() < 0;   // ไทยคือ -420
  ok('โซนที่เร็วกว่า UTC — slice ISO ได้คนละวันกับ localDate (เครื่องที่รันที่ UTC ข้ามข้อนี้)',
     !eastOfUtc || rec.done_at.slice(0, 10) === '2026-09-18', rec.done_at);
}

console.log('\n=== N. ซื้อแมททดแทนของเสีย ===');
/* ของเสียถูกตัดออกจากคลังไปแล้ว · ของที่หายไปต้องสั่งทดแทนผ่าน Delta
 * เรื่องผูกกับรายการของเสียใบนั้นเสมอ ไม่ใช่ผูกกับรหัสลอย ๆ */
const scrap = (o = {}) => ({ id: 'S1', entity: 'TUE-H', kind: 'scrap', material_code: C1,
  qty: 6, lot: 'L-9', at: '2026-09-10T03:00:00.000Z', reason_code: 'wind',
  person: 'ก', note: '', voided: false, ...o });

{
  const list = pendingScraps([scrap(), recv()], 'TUE-H', []);
  ok('ของเสียที่ยังไม่มีใครตั้งเรื่อง ขึ้นในรายการ · ใบรับเข้าไม่ปนมา',
     list.length === 1 && list[0].id === 'S1' && list[0].qty === 6, JSON.stringify(list));
  ok('พกล็อตกับเหตุผลมาให้ดูด้วย', list[0].lot === 'L-9' && list[0].reason_code === 'wind');
}
ok('ของเสียที่ยกเลิกแล้วไม่ขึ้น (B1)',
   pendingScraps([scrap({ voided: true })], 'TUE-H', []).length === 0);
ok('ของเสียของนิติบุคคลอื่นไม่ปน (A3)',
   pendingScraps([scrap({ entity: 'TUE-U' })], 'TUE-H', []).length === 0);
throws('ลืมส่งนิติบุคคลต้องดัง ไม่ใช่รวมทุกโรงงาน',
       () => pendingScraps([scrap()], '', []), 'A3');
ok('ใหม่สุดขึ้นก่อน',
   pendingScraps([scrap(), scrap({ id: 'S2', at: '2026-09-12T03:00:00.000Z' })],
                 'TUE-H', [])[0].id === 'S2');

const scrapRow = pendingScraps([scrap()], 'TUE-H', [])[0];
const buyCase = fromScrapRow(scrapRow, { entity: 'TUE-H', person: 'ผู้ทดสอบ', unit: 'PCS' });
ok('ตั้งเรื่องแล้วได้งานตามแบบซื้อทดแทน',
   buyCase.kind === 'buy' && buyCase.qty === 6 && buyCase.code === C1);
ok('ผูกกับรายการของเสียใบนั้นไว้ ไล่ย้อนได้ว่าซื้อแทนของที่เสียครั้งไหน',
   buyCase.scrap_entry_id === 'S1' && buyCase.source === 'auto');
// po ของเรื่องซื้อ = PO เดิมที่ของเสียเกิด (Old Po.) · ของเสียที่ไม่ได้อ้าง PO ก็ว่างได้
ok('ของเสียไม่ได้อ้าง PO — เรื่องซื้อตั้งได้ PO ว่าง · PO ใหม่ (next_po) ยังไม่รู้',
   buyCase.po === '' && buyCase.next_po === '');
throws('ตั้งเรื่องโดยไม่บอกนิติบุคคลไม่ได้ (A3)', () => fromScrapRow(scrapRow, {}), 'A3');
throws('ไม่มีรายการของเสียก็ตั้งเรื่องไม่ได้',
       () => fromScrapRow(null, { entity: 'TUE-H' }), 'ของเสีย');

// ⚠️ ตั้งซ้ำใบเดิม = สั่งของสองเท่าโดยไม่มีใครรู้
throws('ของเสียใบเดียวตั้งเรื่องซ้ำไม่ได้',
       () => fromScrapRow(scrapRow, { entity: 'TUE-H', follows: [buyCase] }), 'ตั้งเรื่อง');
ok('ตั้งเรื่องไว้แล้ว ของเสียใบนั้นหายจากรายการที่รอ',
   pendingScraps([scrap()], 'TUE-H', [buyCase]).length === 0);
ok('เรื่องที่ยกเลิกไปแล้วไม่กันไว้ — ของเสียใบนั้นต้องกลับมาตั้งเรื่องใหม่ได้',
   pendingScraps([scrap()], 'TUE-H', [{ ...buyCase, voided: true }]).length === 1);
ok('buyFor หาเรื่องที่ผูกอยู่เจอ และไม่สับสนกับของเสียใบอื่น',
   buyFor([buyCase], 'S1') === buyCase && buyFor([buyCase], 'S2') === null);


/* ── I · ของเสียต้นเรื่องถูกยกเลิกทีหลัง — ต้องเห็น ไม่ใช่ค้างเงียบ (เจ้าของสั่ง 20 ก.ย. 2026) ── */
{
  const dead = [scrap({ voided: true })];
  const o = orphanBuys(dead, 'TUE-H', [buyCase]);
  ok('ของเสียถูกยกเลิกทีหลัง เรื่องซื้อขึ้นเป็นรายการที่ต้นเหตุหายไป',
     o.length === 1 && o[0].id === buyCase.id && o[0].why.includes('ยกเลิก'), JSON.stringify(o[0] || {}));
  ok('ของเสียยังอยู่ดี ๆ ไม่ขึ้นเป็นรายการที่ต้องเตือน',
     orphanBuys([scrap()], 'TUE-H', [buyCase]).length === 0);
  ok('หารายการของเสียไม่เจอในสมุด ก็ต้องเตือนเหมือนกัน',
     orphanBuys([], 'TUE-H', [buyCase])[0].why.includes('ไม่เจอ'));
  ok('เรื่องที่รับของครบแล้ว ไม่ต้องเตือนย้อนหลัง',
     orphanBuys(dead, 'TUE-H', [{ ...buyCase, done: true, done_qty: buyCase.qty }]).length === 0);
  ok('เรื่องที่ยกเลิกไปแล้ว ไม่ต้องเตือน',
     orphanBuys(dead, 'TUE-H', [{ ...buyCase, voided: true }]).length === 0);
  ok('เรื่องของนิติบุคคลอื่นไม่ปน (A3)',
     orphanBuys(dead, 'TUE-H', [{ ...buyCase, entity: 'TUE-U' }]).length === 0);
  ok('เรื่องของขาด/ของเกิน ไม่เกี่ยวกับการ์ดนี้',
     orphanBuys(dead, 'TUE-H', [{ ...buyCase, kind: 'short' }]).length === 0);
  throws('ลืมส่งนิติบุคคลต้องดัง', () => orphanBuys(dead, '', [buyCase]), 'A3');
  ok('ไม่ยกเลิกเรื่องให้เอง — คืนสำเนาพร้อมเหตุผล ของเดิมไม่ถูกแตะ (B1)',
     o[0] !== buyCase && buyCase.voided === false && !('why' in buyCase));
}

console.log('\n=== O. ต่อสายหน้าซื้อแมททดแทน (อ่านซอร์ส) ===');
const appBuy = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const htmlBuy = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');

ok('มีแท็บซื้อแมททดแทนในกลุ่ม Mat Follow up',
   /\{ k: 'fbuy',\s+label: 'ซื้อแมททดแทน' \}/.test(appBuy));
ok('มีแผงรองรับจริง ไม่ใช่ปุ่มที่กดแล้วได้จอเปล่า', htmlBuy.includes(`tab==='fbuy'`));
ok('รายการของเสียที่รอ คิดจาก pendingScraps และกรองนิติบุคคล (A3)',
   /pendingScraps\(entries\.value, entity\.value, shorts\.value\)/.test(appBuy));
ok('ตั้งเรื่องส่ง follows เข้าไปด้วย — กันตั้งซ้ำใบเดิม',
   /fromScrapRow\(row, \{[\s\S]{0,220}follows: shorts\.value/.test(appBuy));

// fbVoid ผ่าน cancelBuy (บังคับเหตุผล · 26 พ.ย. 2026) ซึ่งจบที่ voidFollow — เทส cancelBuy ยืนยัน voided + id เดิม
ok('ยกเลิกเรื่องใช้ voidFollow ไม่ลบทิ้ง (B1)', /fbVoid[\s\S]{0,400}cancelBuy\(plain\(row\)/.test(appBuy));
ok('การ์ดเตือนเรื่องที่ต้นเหตุหายไปมีจริงบนจอ',
   /const fbOrphans = computed/.test(appBuy) && /v-if="fbOrphans\.length"/.test(htmlBuy));

ok('ชื่อที่เทมเพลตเรียก ถูกส่งออกจาก setup() ครบ',
   ['fbNew','fbRows','fbAll','fbStart','fbVoid','fbSearch','fbShowDone','fbOrphans']
     .every(n => new RegExp('\\b' + n + '\\b').test(appBuy.slice(appBuy.lastIndexOf('return {')))));


console.log('\n=== P. คอลัมน์หมวดหมู่ทุกตารางฝั่ง Mat Follow up (เจ้าของ 22 ก.ย. 2026) ===');
// เจ้าของบอกว่า "มีแค่ code mat แล้วไม่รู้ว่าคืออะไร" — ทุกตารางที่โชว์รหัสต้องบอกหมวดหมู่ด้วย
// นับหัวคอลัมน์แทนการไล่ดูทีละตาราง จะได้ไม่ลืมตอนมีคนเพิ่มตารางใหม่ในอนาคต
const appSrcP = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const blockOf = tab => {
  const i = htmlSrc.indexOf("tab==='" + tab + "'");
  if (i < 0) return '';
  const j = htmlSrc.indexOf('<template v-else-if', i + 10);   // ข้าม <template> ซ้อนในบล็อกเดียวกัน
  return htmlSrc.slice(i, j < 0 ? htmlSrc.length : j);
};
const count = (str, needle) => str.split(needle).length - 1;
for (const tab of ['fshort', 'fover', 'fbuy', 'fmat']) {
  const b = blockOf(tab);
  // นับหัวที่ "ขึ้นต้นด้วยรหัส" ไม่ใช่คำว่ารหัสเป๊ะ ๆ — ตารางใหม่ที่ตั้งหัวว่า "รหัสวัตถุดิบ"
  // เคยรอดเทสนี้ไปได้ (ผู้ตรวจ #100 รอบสามพิสูจน์ด้วยการกลายพันธุ์ไฟล์)
  const codes = (b.match(/>รหัส[^<]*<\/th>/g) || []).length, cats = count(b, '>หมวดหมู่</th>');
  ok('แท็บ ' + tab + ' — ทุกตารางที่โชว์รหัส มีหมวดหมู่ครบ',
     codes > 0 && codes === cats, 'รหัส ' + codes + ' · หมวดหมู่ ' + cats);
}
ok('ทุกช่องหมวดหมู่อ่านจาก catOf ไม่ใช่เดาเอง',
   count(htmlSrc, 'catOf(') >= count(htmlSrc, '>หมวดหมู่</th>'),
   count(htmlSrc, 'catOf(') + ' / ' + count(htmlSrc, '>หมวดหมู่</th>'));
// ⚠️ ต้องอ่านผ่านดัชนี ไม่ใช่ไล่ทะเบียนทั้งก้อน — ช่องนี้ถูกเรียกทุกแถวทุกครั้งที่เรนเดอร์
ok('catOf อ่านจากดัชนีทะเบียนวัตถุดิบ และเปิดให้เทมเพลตใช้จริง',
   /matIndex\.value\.get\(normCode\(code\)\)/.test(appSrcP)
   && /const matIndex = computed\(/.test(appSrcP) && /entity, catOf,/.test(appSrcP));
ok('ดัชนีเก็บตัวแรกที่เจอ ให้ผลเท่ากับ find() เดิมเมื่อทะเบียนมีรหัสซ้ำ',
   /if \(!m\.has\(k\)\) m\.set\(k, x\);/.test(appSrcP));
// รหัสที่ยังไม่มีในทะเบียนต้องขึ้นขีด ไม่ใช่ช่องว่างเปล่าที่ดูเหมือนยังโหลดไม่เสร็จ
const catCells = htmlSrc.match(/\{\{ catOf\([^)]*\)[^}]*\}\}/g) || [];
ok('ทุกช่องหมวดหมู่ ถ้าไม่มีในทะเบียนต้องขึ้นขีด',
   catCells.length === count(htmlSrc, 'catOf(') && catCells.every(c => c.includes("|| '—'")),
   JSON.stringify(catCells.filter(c => !c.includes("|| '—'"))));
// แทรกคอลัมน์แล้วลืมบวก colspan ของแถว "ไม่มีเรื่อง" = แถวว่างเหลื่อมไปหนึ่งช่อง
// เทสนับหัวคอลัมน์ข้างบนมองไม่เห็น จึงต้องไล่ colspan เทียบ <th> ของตารางเดียวกันด้วย
for (const tab of ['fshort', 'fover', 'fbuy', 'fmat']) {
  const tables = blockOf(tab).split('<table').slice(1);
  const bad = [];
  tables.forEach((t, k) => {
    const head = (t.match(/<thead>[\s\S]*?<\/thead>/) || t.match(/<tr[^>]*class="fol-th">[\s\S]*?<\/tr>/) || [''])[0];
    const th = (head.match(/<th[ >]/g) || []).length;
    for (const m of t.matchAll(/colspan="(\d+)"/g)) {
      if (+m[1] !== th) bad.push(`ตารางที่ ${k + 1}: colspan=${m[1]} แต่หัวมี ${th}`);
    }
  });
  ok('แท็บ ' + tab + ' — colspan ของแถวว่างเท่ากับจำนวนหัวคอลัมน์',
     tables.length > 0 && bad.length === 0, bad.join(' · '));
}


console.log('\n=== Q. เทียบยอดที่ Delta ตัดจาก over กับของที่เรามี (เจ้าของ 22 ก.ย. 2026) ===');
// ⚠️ ต้องจับคู่ด้วยรหัส ไม่ใช่ PO — ของเกินเกิดจาก PO ใบเก่า แต่ Delta ตัดตอนจ่ายของให้ PO ใบใหม่
const cuts = [
  { po: 'TM9269H001', code: '9000000001', issue: 2, date: '2026-09-22', src: 'chemover' },
  { po: 'TM9269H002', code: '9000000001', issue: 1, date: '2026-09-22', src: 'chemover' },
  { po: 'TM9269H003', code: '9000000002', issue: 5, date: '2026-09-22', src: 'chemover' },
  { po: 'TM4269U001', code: '9000000001', issue: 9, date: '2026-09-22', src: 'chemover' },  // คนละโรงงาน
  { po: 'PO-เก่า',     code: '9000000001', issue: 7, date: '2026-09-22', src: 'chemover' }   // อ่านเลขไม่ออก
];
const pend = [{ po: 'TM9269H900', code: '9000000001', over: 3 }];
const tickets = [
  { id: 'F1', kind: 'over', entity: 'TUE-H', po: 'TM9269H901', code: '9000000001', qty: 2, done_qty: 1 },
  { id: 'F2', kind: 'over', entity: 'TUE-U', po: 'TM4269U900', code: '9000000001', qty: 8, done_qty: 0 },
  { id: 'F3', kind: 'over', entity: 'TUE-H', po: 'TM9269H902', code: '9000000002', qty: 4, done_qty: 4 },
  { id: 'F4', kind: 'over', entity: 'TUE-H', po: 'TM9269H903', code: '9000000002', qty: 6, done_qty: 0, voided: true }
];
const m = overCutMatch(cuts, { pending: pend, follows: tickets, entity: 'TUE-H' });

ok('รวมยอดที่ตัดรายรหัส ข้าม PO ให้', m.rows.find(r => r.code === '9000000001').cut === 3,
   JSON.stringify(m.rows));
ok('บอกด้วยว่ามาจาก PO ไหนบ้าง กี่บรรทัด',
   m.rows.find(r => r.code === '9000000001').pos.length === 2
   && m.rows.find(r => r.code === '9000000001').lines === 2);
// ของที่เรามี = ที่ยังไม่ตั้งเรื่อง (3) + ที่ตั้งแล้วยังค้าง (2-1=1) = 4
ok('ของเกินที่เรามี รวมทั้งที่ยังไม่ตั้งเรื่องและที่ตั้งแล้วยังคืนไม่หมด',
   m.rows.find(r => r.code === '9000000001').have === 4,
   String(m.rows.find(r => r.code === '9000000001').have));
ok('ต่างกันเท่าไหร่ คิดจาก ของที่เรามี − ที่ Delta ตัด',
   m.rows.find(r => r.code === '9000000001').diff === 1);
ok('เรื่องที่ปิดแล้วกับที่ถูกยกเลิก ไม่นับเป็นของที่เรามี',
   m.rows.find(r => r.code === '9000000002').have === 0
   && m.rows.find(r => r.code === '9000000002').diff === -5);
// A3 — ข้อสำคัญที่สุดในหมวดนี้
ok('แถวของอีกโรงงานไม่ถูกนับมารวม (A3)',
   m.rows.find(r => r.code === '9000000001').cut === 3 && m.lines === 3, String(m.lines));
ok('เรื่องของอีกโรงงานก็ไม่ถูกนับเป็นของที่เรามี (A3)',
   m.rows.find(r => r.code === '9000000001').have === 4);
ok('แถวที่อ่านนิติบุคคลจากเลขที่ PO ไม่ได้ ต้องนับแยกไว้บอก ไม่ใช่เททิ้งเงียบ',
   m.unreadable === 1, String(m.unreadable));
ok('ไม่มีนิติบุคคล = ไม่ตอบ ไม่ใช่รวมทุกโรงงาน (A3)',
   overCutMatch(cuts, { pending: pend, follows: tickets }).rows.length === 0);
ok('เรียงเอาคู่ที่ต่างกันมากที่สุดขึ้นก่อน',
   m.rows[0].code === '9000000002', JSON.stringify(m.rows.map(r => r.code + ':' + r.diff)));
ok('บอกวันที่ของรอบที่เทียบ และรอบทั้งหมดที่มีในเครื่อง',
   m.date === '2026-09-22' && m.dates.join(',') === '2026-09-22', m.date + ' / ' + m.dates.join(','));
// เลือกดูรอบเก่าได้ ไม่งั้นข้อมูลที่เก็บไว้ก็ไม่มีประโยชน์
const two = overCutMatch([...cuts, { po: 'TM9269H001', code: '9000000001', issue: 4, date: '2026-09-15' }],
                         { pending: [], follows: [], entity: 'TUE-H', date: '2026-09-15' });
ok('เลือกดูเฉพาะรอบที่ต้องการได้', two.rows.length === 1 && two.rows[0].cut === 4,
   JSON.stringify(two.rows));
// ⚠️ ในเครื่องมีหลายรอบคือเคสปกติ (เก็บไว้กลับมาดูทีหลังได้)
// "ไม่ระบุรอบ" ต้องหมายถึงรอบล่าสุด ไม่ใช่รวมทุกรอบมากองเดียวแล้วติดป้ายว่าเป็นรอบล่าสุด
const rounds = [
  { po: 'TM9269H001', code: '9000000001', issue: 2, date: '2026-09-22', src: 'chemover' },
  { po: 'TM9269H001', code: '9000000001', issue: 1, date: '2026-09-15', src: 'chemover' }
];
const last = overCutMatch(rounds, { entity: 'TUE-H' });
ok('ไม่ระบุรอบ = เอาเฉพาะรอบล่าสุด ไม่ใช่รวมทุกรอบมากองเดียว',
   last.rows.length === 1 && last.rows[0].cut === 2 && last.lines === 1,
   JSON.stringify(last.rows) + ' / ' + last.lines);
ok('วันที่ที่คืนต้องเป็นรอบเดียวกับยอดที่คืน', last.date === '2026-09-22', last.date);
// เลือกรอบเก่าแล้วต้องกลับไปรอบล่าสุดได้ — ช่องเลือกรอบอ่านจาก dates
const older = overCutMatch(rounds, { entity: 'TUE-H', date: '2026-09-15' });
ok('เลือกรอบเก่าแล้ว รอบอื่นต้องยังอยู่ในรายการรอบครบ',
   older.dates.join(',') === '2026-09-22,2026-09-15' && older.rows[0].cut === 1,
   older.dates.join(',') + ' / ' + JSON.stringify(older.rows));
ok('ไม่มีอะไรเลยก็ไม่พัง',
   overCutMatch([], { entity: 'TUE-H' }).rows.length === 0
   && overCutMatch(null, { entity: 'TUE-H' }).lines === 0);

// ⚠️ PO ที่รูปแบบถูกแต่ตัวอักษรโรงงานไม่มีในทะเบียน เคยหายไปเงียบทั้งแถว (ผู้ตรวจ #101)
// เครื่องมือที่มีหน้าที่ตอบว่า "ตรงกับที่ Delta แจ้งไหม" ห้ามทิ้งแถวโดยไม่บอก
const odd = [
  { po: 'TM9269H001', code: '9000000001', issue: 2, date: '2026-09-22' },
  { po: 'TM9269G001', code: '9000000001', issue: 5, date: '2026-09-22' },   // G ไม่มีในทะเบียน
  { po: 'อ่านไม่ออก',   code: '9000000001', issue: 9, date: '2026-09-22' }
];
const withReg = overCutMatch(odd, { entity: 'TUE-H', known: ['TUE-H', 'TUE-U'] });
ok('รหัสที่เดาได้แต่ไม่มีในทะเบียน ถูกนับแยกไว้บอก ไม่ใช่หายเงียบ',
   withReg.unregistered === 1 && withReg.unreadable === 1 && withReg.rows[0].cut === 2,
   JSON.stringify({ u: withReg.unregistered, r: withReg.unreadable }));
ok('ส่งทะเบียนมาแล้ว ยอดของโรงงานที่ไม่มีในทะเบียนต้องไม่ปนเข้ามา',
   withReg.rows.length === 1 && withReg.lines === 1);
ok('ไม่ส่งทะเบียนมา = ไม่เช็ก (พฤติกรรมเดิม ไม่พัง)',
   overCutMatch(odd, { entity: 'TUE-H' }).unregistered === 0);

/* ⚠️ เส้นทางจริงทั้งสาย overAll → overPending → overCutMatch (ผู้ตรวจ #102 รอบ 1)
 *    ไฟล์กลุ่มจ่ายรวมเป็นเคมี ยอดต่ำกว่า 1 หน่วยคือค่าปกติ
 *    ถ้าฝั่งเราคิดด้วยเพดาน OVER_MIN ของเกินก้อนนั้นหายไปก่อนถึงการ์ด
 *    แล้วการ์ดขึ้นแถบแดง "เรามีน้อยกว่า" ทั้งที่ยอดตรงกันเป๊ะ */
const CHEM = '9000000001', CPO = 'TM9269H001';
const chemBook = [{ id: 'EC1', entity: 'TUE-H', kind: 'receive', material_code: CHEM,
                    qty: 100.062, doc_ref: CPO, at: '2026-09-01T03:00:00.000Z', voided: false }];
const chemCut = [{ po: CPO, code: CHEM, issue: 0.062, date: '2026-09-22', src: 'chemover' }];
const chainOf = min => overCutMatch(chemCut, {
  entity: 'TUE-H', known: ['TUE-H'], follows: [],
  pending: overPending(
    overAll(chemBook, 'TUE-H', { headerOf: po => po === CPO ? { pn: PN, order: 100 } : null,
                                 usageOf: (pn, code) => (pn === PN && code === CHEM) ? 1 : null,
                                 min }).filter(r => !r.why), [])
}).rows[0];
ok('ของเกิน 0.062 ที่ยังไม่ได้ตั้งเรื่อง เทียบกับที่ Delta ตัด 0.062 แล้วต้องตรงพอดี',
   chainOf(0).have === 0.062 && chainOf(0).diff === 0, JSON.stringify(chainOf(0)));
ok('คิดด้วยเพดาน OVER_MIN แล้วของก้อนนี้หายทั้งก้อน — เหตุผลที่การ์ดต้องใช้ min: 0',
   chainOf(OVER_MIN).have === 0 && chainOf(OVER_MIN).diff === -0.062,
   JSON.stringify(chainOf(OVER_MIN)));

console.log('\n=== R. ของขาดที่คิดจากการรับเข้า (เจ้าของสั่ง 28 ก.ย. 2026) ===');
{
  const E = 'TUE-H';
  const heads = { TM9269H001: { pn: 'PN1', order: 10 }, TM9269H002: { pn: 'PN1', order: 5 }, TM9269H009: { pn: '', order: 3 } };
  const boms = { PN1: [{ code: 'A', usage: 2 }, { code: 'B', usage: 1 }, { code: 'C', usage: 0.5 }] };
  const opt = { headerOf: po => heads[po], bomRowsOf: pn => boms[pn] || [] };
  const en = (kind, po, code, qty, x = {}) => ({ id: po + code + kind + qty, entity: E, kind, doc_ref: po,
                                                  material_code: code, qty, voided: false, ...x });
  const led = [
    en('receive', 'TM9269H001', 'A', 12),                // A ต้องการ 20 ได้ 12 → ขาด 8
    en('receive', 'TM9269H001', 'B', 10),                // B ครบ
    en('receive', 'TM9269H001', 'B', 3),                 // B เกิน — ไม่ขาด
    en('sendback', 'TM9269H001', 'B', 5),                // คืน 5 → เหลือ 8 → ขาด 2
    en('receive', 'TM9269H001', 'A', 50, { voided: true }),   // ยกเลิกแล้ว ไม่นับ
    en('receive', 'TM9269H001', 'A', 50, { entity: 'TUE-U' }), // คนละนิติบุคคล ไม่นับ (A3)
    en('receive', 'TM9269H009', 'A', 1)                  // ไม่รู้ P/N
    // TM9269H002 ไม่มีรับเข้าเลย → ไม่คิด (เจ้าของเคาะ)
  ];
  const sa = shortAll(led, E, opt);
  const f = (rows, po, c) => rows.find(r => r.po === po && r.code === c);
  ok('ขาด = ตามสูตร − รับแล้ว', f(sa, 'TM9269H001', 'A') && f(sa, 'TM9269H001', 'A').short === 8);
  ok('หักยอดที่ส่งคืนแล้ว', f(sa, 'TM9269H001', 'B') && f(sa, 'TM9269H001', 'B').short === 2);
  ok('รหัสในสูตรที่ยังไม่ได้รับเลย นับว่าขาดทั้งหมด', f(sa, 'TM9269H001', 'C') && f(sa, 'TM9269H001', 'C').short === 5);
  ok('PO ที่ยังไม่มีการรับเข้าเลย ไม่คิด', !sa.some(r => r.po === 'TM9269H002'));
  ok('PO ที่คิดไม่ได้ ขึ้นแถวเดียวพร้อมเหตุผล ไม่หายเงียบ',
     sa.filter(r => r.po === 'TM9269H009').length === 1 && /P\/N/.test(f(sa, 'TM9269H009', '').why));
  // เจ้าของเคาะ 28 ก.ย. 2026 หลังรีวิว #115 — short นับทุกยอดที่ขาด (เคมียอดตามสูตรต่ำกว่า 1 หน่วยเป็นปกติ)
  ok('ค่าตั้งต้น — นับทุกยอดที่ขาดมากกว่าศูนย์ แม้ไม่ถึง 1 หน่วย', SHORT_MIN === 0
     && shortAll([en('receive', 'TM9269H001', 'A', 19.5), en('receive', 'TM9269H001', 'B', 10), en('receive', 'TM9269H001', 'C', 5)], E, opt)
          .map(r => r.code + ':' + r.short).join() === 'A:0.5');
  ok('รหัสที่รับครบพอดี ไม่คืนออกมา (ขาด 0 ไม่นับ)',
     !shortAll([en('receive', 'TM9269H001', 'A', 20), en('receive', 'TM9269H001', 'B', 10), en('receive', 'TM9269H001', 'C', 5)], E, opt)
       .some(r => !r.why));
  ok('ส่ง min มาเองได้', shortAll([en('receive', 'TM9269H001', 'A', 19.5)], E, { ...opt, min: 1 }).map(r => r.code).join() === 'B,C');
  // เจ้าของเคาะ 22 พ.ย. 2026: ขาดต่ำกว่าเกณฑ์เศษของหน่วย = เศษจากสูตร ไม่ตั้งเรื่อง (ข้อมูลจริง: short อัตโนมัติไม่ถึง 1 หน่วย 3,338 เรื่อง)
  ok('เกณฑ์เศษต่อหน่วย: ชิ้น 1 · กิโล 1 กรัม · เมตร 1 ซม. · หน่วยอื่น 0 · ไม่สนตัวพิมพ์/ช่องว่าง',
     fracTolOf('PCE') === 1 && fracTolOf(' kgm ') === 0.001 && fracTolOf('MTR') === 0.01
     && fracTolOf('NPR') === 0 && fracTolOf('') === 0 && fracTolOf(undefined) === 0 && Object.isFrozen(FRAC_TOL));
  const tolOf = c => ({ A: 1, B: 0.001 })[c] || 0;   // A = ชิ้น · B = กิโล · C = หน่วยอื่น
  const tinyLed = [en('receive', 'TM9269H001', 'A', 19.5), en('receive', 'TM9269H001', 'B', 9.9995), en('receive', 'TM9269H001', 'C', 4.9995)];
  ok('ขาดต่ำกว่าเกณฑ์เศษไม่คืนออกมา (ชิ้นขาด 0.5 · กิโลขาด 0.0005) · หน่วยที่ไม่มีเกณฑ์ยังนับทุกยอด',
     shortAll(tinyLed, E, { ...opt, tolOf }).map(r => r.code + ':' + r.short).join() === 'C:0.0005',
     JSON.stringify(shortAll(tinyLed, E, { ...opt, tolOf })));
  ok('all: true ยังคืนแถวเศษ แต่ติด tiny ให้ผู้เรียกกรอง · ขาดเต็มหน่วยไม่ติด',
     shortAll(tinyLed, E, { ...opt, tolOf, all: true }).map(r => r.code + (r.tiny ? '~' : '')).join() === 'A~,B~,C'
     && shortAll([en('receive', 'TM9269H001', 'A', 18.9)], E, { ...opt, tolOf, all: true }).find(r => r.code === 'A').tiny === false);
  // ผู้ตรวจ #182: กล่องช่วยเหลือต้องบอกกฎใหม่ · ตัวเลขดึงจาก FRAC_TOL ไม่พิมพ์ซ้ำในหน้าจอ
  ok('จอ: กล่องช่วยเหลือการ์ดขาด + แท็บ MRP บอกว่าเศษจากสูตรไม่ขึ้น · ตัวเลขมาจาก FRAC_TOL',
     !/แม้ไม่ถึง 1 หน่วย/.test(htmlSrc) && (htmlSrc.match(/\{\{ FRAC_TOL\.PCE \}\}/g) || []).length === 2
     && /\{\{ FRAC_TOL\.KGM \}\}/.test(htmlSrc) && /\{\{ FRAC_TOL\.MTR \}\}/.test(htmlSrc) && /OVER_MIN, FRAC_TOL,/.test(appSrc));
  ok('ยังไม่ได้รับเลยแม้ยอดตามสูตรไม่ถึงเกณฑ์ = ขาดจริง ไม่ใช่เศษ (ผู้ตรวจ #182 รอบ 2 · เจ้าของเคาะ)',
     (() => { const r = shortAll([en('receive', 'TM9269H001', 'A', 20), en('receive', 'TM9269H001', 'B', 10)], E,
                                 { headerOf: po => ({ pn: 'PN1', order: 10 }), bomRowsOf: () => [{ code: 'A', usage: 2 }, { code: 'B', usage: 1 }, { code: 'C', usage: 1 / 12 }], tolOf: () => 1 });
              return r.length === 1 && r[0].code === 'C' && r[0].have === 0 && r[0].tiny === false; })());
  ok('ไม่ส่ง tolOf = เหมือนเดิมทุกอย่าง', shortAll(tinyLed, E, opt).map(r => r.code).join() === 'A,B,C');
  ok('จอ: การ์ดขาดกรองแถวเศษออก · ส่งเกณฑ์ตามหน่วยในทะเบียนเข้า shortAll',
     /all: true, tolOf: fracTolAt \}\)/.test(appSrc) && /r\.short > SHORT_MIN && !r\.tiny/.test(appSrc)
     && /const fracTolAt = code => fracTolOf\(matIndex\.value\.get\(normCode\(code\)\)\?\.unit\)/.test(appSrc));
  ok('all: true คืนทุกรหัสในสูตร รวมที่ไม่ขาด', shortAll([en('receive', 'TM9269H001', 'C', 5)], E, { ...opt, all: true })
       .map(r => r.code + r.short).join() === 'A20,B10,C0');
  throws('ไม่บอกนิติบุคคล = โยน (A3)', () => shortAll(led, '', opt), 'A3');
  // ต้องได้ผลเดียวกับ shortOfPo ที่ใช้อยู่ในกล่องคืนของ (เงื่อนไขการนับต้องตรงกันเป๊ะ)
  ok('ตรงกับ shortOfPo ทุกรหัส', shortOfPo(led, E, 'TM9269H001', opt)
       .every(m => f(sa, 'TM9269H001', m.code) && f(sa, 'TM9269H001', m.code).short === m.miss));

  const tickets = [makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H001', code: 'A', qty: 8, source: 'delta' }),
                   { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H001', code: 'B', qty: 3 }), done: true }];
  const pend = shortPending(sa.filter(r => !r.why), tickets);
  ok('คู่ที่มีเรื่องเปิดอยู่ (รวมที่ Delta แจ้ง) ไม่ขึ้นซ้ำ · เรื่องที่ปิดแล้วยอดต่างจากตอนนี้ ไม่กัน (ขาดเพิ่มจริง)',
     !pend.some(r => r.code === 'A') && pend.some(r => r.code === 'B') && pend.some(r => r.code === 'C'));
  // เจ้าของเคาะ 6 ต.ค. 2026 — ปิดเรื่องแล้วยอดที่คิดได้ยังเท่าเดิม ห้ามขึ้นให้ตั้งซ้ำ
  //   (ของที่ส่งมาแทนรับเข้าด้วย PO อื่น ยอดขาดของ PO เดิมจึงยังอยู่ — ชีตจริงมีเรื่องซ้ำแบบนี้ราว 365 คู่)
  const closedSame = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H001', code: 'B', qty: 2 }), done: true };
  ok('เรื่องที่ปิดแล้ว ยอดเท่าที่คิดได้ตอนนี้ — กัน ไม่ขึ้นซ้ำ',
     !shortPending(sa.filter(r => !r.why), [closedSame]).some(r => r.code === 'B'));
  ok('ปิดด้วยยอดรับครบ (done_qty ถึง qty) ก็นับว่าปิด — กันเหมือนกัน',
     !shortPending(sa.filter(r => !r.why), [{ ...closedSame, done: false, done_qty: 2 }]).some(r => r.code === 'B'));
  ok('ยอดที่วิ่งผ่านชีตมาเพี้ยนทศนิยม (2.0000001) ยังนับว่าเท่ากัน',
     !shortPending(sa.filter(r => !r.why), [{ ...closedSame, qty: 2.0000001 }]).some(r => r.code === 'B'));
  ok('เรื่องที่ยกเลิก ไม่กัน — ยังตั้งเรื่องใหม่ได้',
     shortPending(sa.filter(r => !r.why), [{ ...closedSame, voided: true }]).some(r => r.code === 'B'));
  ok('เรื่องที่ปิดแล้วแต่ไม่มียอด (qty 0 · เรื่องรอส่ง) ไม่กัน — ไม่มียอดให้เทียบ',
     shortPending(sa.filter(r => !r.why), [{ ...closedSame, qty: 0 }]).some(r => r.code === 'B'));
  ok('ปิดหลายรอบ — ยอดตรงกับรอบไหนก็กัน',
     !shortPending(sa.filter(r => !r.why), [{ ...closedSame, qty: 7 }, closedSame]).some(r => r.code === 'B'));
  ok('เรื่องของ PO อื่นที่รหัสเดียวกัน ไม่กันคู่นี้',
     shortPending(sa.filter(r => !r.why), [{ ...closedSame, po: 'TM9269H002' }]).some(r => r.code === 'B'));

  const all0 = shortAll(led, E, { ...opt, all: true });
  // 25 พ.ย. 2026: มาแล้วบางส่วน — เทียบกับยอดที่ยังค้าง (qty − done_qty) ไม่ใช่ qty
  ok('เทียบ — มาบางส่วน: ค้าง 5 (ตั้ง 8 มา 3) กับระบบคิดได้ 5 = ตรง ไม่ขึ้น ต่าง',
     shortCheckOf({ po: 'TM9269H001', code: 'C', qty: 8, done_qty: 3 }, all0).same === true
     && shortCheckOf({ po: 'TM9269H001', code: 'C', qty: 8, done_qty: 2 }, all0).same === false);
  ok('เทียบกับยอดที่ Delta แจ้ง — ตรง', JSON.stringify(shortCheckOf(tickets[0], all0)) === JSON.stringify({ calc: 8, why: '', same: true }));
  ok('เทียบ — ต่าง', shortCheckOf({ po: 'TM9269H001', code: 'C', qty: 3 }, all0).same === false
     && shortCheckOf({ po: 'TM9269H001', code: 'C', qty: 3 }, all0).calc === 5);
  /* เรื่องประเภท "รอส่ง" ที่แกะจากไฟล์ PO มี qty = 0 โดยการออกแบบ (Delta บอกแค่ว่ายังไม่ส่ง ไม่บอกจำนวน)
     ช่อง "ที่แจ้งมา" ของแถวพวกนั้นเป็น — จึงไม่มียอดให้เทียบ ห้ามตีเป็น "ต่าง" */
  ok('เรื่องที่ไม่ได้แจ้งจำนวนมา (รอส่ง qty 0) ไม่ได้ป้าย "ต่าง" — same เป็น null',
     shortCheckOf({ kind: 'short', type: 'รอส่ง', entity: E, po: 'TM9269H001', code: 'A', qty: 0, done: false }, all0).same === null
     && shortCheckOf({ po: 'TM9269H001', code: 'A', qty: 0 }, all0).calc === 8,
     JSON.stringify(shortCheckOf({ po: 'TM9269H001', code: 'A', qty: 0 }, all0)));
  // 21 พ.ย. 2026: ตรง = ตัวจาง (ไม่มีป้าย) · ต่าง = ป้าย — same null (ไม่มียอดเทียบ) ต้องไม่ได้ป้าย "ต่าง"
  // 26 พ.ย. 2026: เจ้าของสั่งให้ขึ้นแค่ป้าย ต่าง · ตัวเลขทั้งสองยอดย้ายไปอยู่ในกล่องข้อความตอนชี้เมาส์ (เดิมบรรทัดยาวล้นคอลัมน์)
  ok('ยอดที่ยังค้าง: ขึ้นแค่ป้าย ต่าง เมื่อ same === false · กล่องข้อความบอกทั้งยอดค้างและยอดที่ระบบคิดได้',
     htmlSrc.includes('<div v-if="fsCheck(r.s).same === false" style="font-weight:400"><button v-if="fsWhy(r.s).length" type="button" class="tag warn why-tag"')
     && htmlSrc.includes('<span v-else class="tag warn" style="cursor:help"')
     && htmlSrc.includes("'ยอดที่ยังค้าง ' + mrpNum(r.remain) + ' แต่ระบบคิดจากการรับเข้าเทียบสูตรได้ ' + mrpNum(fsCheck(r.s).calc)")
     && !htmlSrc.includes('ระบบคิดได้ {{ mrpNum(fsCheck(r.s).calc) }}'));   // 1200 → 1400: แถวยาวขึ้นเพราะคอลัมน์วันที่ PO (14 พ.ย. 2026)
  // 25 พ.ย. 2026: รอส่ง โชว์การลบ ตั้งไว้ − มาแล้ว = ยังค้าง (สกิล record-ui-evidence) · ยอดที่ระบบคิดได้เป็นบรรทัดเล็กใต้ยอดที่ตั้งเรื่อง โชว์เฉพาะเมื่อไม่ตรง
  {
    const head = (htmlSrc.match(/<tr v-if="fsSeg === 'open'" class="fol-th">.*?<\/tr>/) || [''])[0];
    const cols = [...head.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map(m => m[1]);
    ok('รอส่ง: หัวคอลัมน์ ยอดที่ตั้งเรื่อง → ยอดที่มาแล้ว → ยอดที่ยังค้าง → ยอดที่มารอบนี้ (8 ช่องเท่า colgroup)',
       cols.length === 8 && cols[3] === 'วัตถุดิบ · วันที่ตั้งเรื่อง' && cols[4] === 'ยอดที่ตั้งเรื่อง' && cols[5] === 'ยอดที่มาแล้ว'
       && cols[6] === 'ยอดที่ยังค้าง' && cols[7] === 'ยอดที่มารอบนี้', JSON.stringify(cols));
    ok('รอส่ง: ยอดที่มาแล้วอ่านจาก done_qty',
       htmlSrc.includes('{{ mrpNum(Number(r.s.done_qty) || 0) }}'));
    /* ผู้ตรวจ #195 ข้อ 1 — กล่องช่วยเหลือต้องบอกฐานเทียบตรงกับ shortChecker (ยอดที่ยังค้าง ไม่ใช่ยอดที่แจ้งไว้)
       และห้ามอ้างว่ามีป้าย "ตรง" เพราะจอซ่อนบรรทัดทิ้งเมื่อเท่ากัน (G3) */
    const helpCalc = (htmlSrc.match(/ป้าย <b>ต่าง<\/b> ใต้ <b>ยอดที่ยังค้าง<\/b> =[^]*?<\/p>/) || [''])[0];
    ok('กล่องช่วยเหลือ: ป้าย ต่าง บอกว่าเทียบกับยอดที่ยังค้าง · ขึ้นเฉพาะเมื่อไม่เท่ากัน · ไม่อ้างป้าย "ตรง"',
       helpCalc.includes('ยอดที่ยังค้าง') && !helpCalc.includes('ยอดที่แจ้งไว้')
       && !/\(\s*ตรง\s*\/\s*ต่าง\s*\)/.test(helpCalc), helpCalc.slice(0, 200));
    /* ผู้ตรวจ #209 รอบ 8 ข้อ 1 — กล่องช่วยเหลือต้องสอนท่าที่ใช้ได้จริง (G3)
       แถวที่บอกเหตุได้ (ส่วนใหญ่) เป็น <button> ชี้เมาส์ไม่เห็นสองยอดแล้ว ต้องกด ·
       ท่าชี้เมาส์เหลือแค่แถวที่บอกเหตุไม่ได้ (กิ่ง v-else) ข้อความต้องบอกเงื่อนไขนั้นด้วย */
    ok('กล่องช่วยเหลือ: ป้าย ต่าง สอนให้ "กด" เพื่อดูเหตุ · ท่าชี้เมาส์ผูกกับแถวที่บอกเหตุไม่ได้เท่านั้น',
       /กดที่ป้าย/.test(helpCalc) && /ทำไมต่าง/.test(helpCalc)
       && !/ชี้เมาส์ที่ป้ายเพื่อดูทั้งสองยอด/.test(helpCalc)
       && /บอกเหตุไม่ได้[^·]*ชี้เมาส์/.test(helpCalc), helpCalc.slice(0, 400));
    /* ผู้ตรวจ #195 รอบ 2 ข้อ 1 — คำอธิบายในโค้ดต้องบอกฐานเทียบตรงกับ shortChecker ด้วย
       ไม่ใช่แค่ข้อความบนจอ · JSDoc ที่บอกฐานเทียบผิดคือกับดักของ agent คนถัดไป */
    const folSrc = fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8');
    const iChk = folSrc.indexOf('export function shortChecker(');
    const doc = iChk < 0 ? '' : folSrc.slice(folSrc.lastIndexOf('/**', iChk), iChk);
    ok('JSDoc ของ shortChecker บอกฐานเทียบว่าเป็นยอดที่ยังค้าง ไม่ใช่ยอดที่เรื่องแจ้งไว้',
       doc.includes('ยอดที่ยังค้าง') && !doc.includes('แจ้งไว้'), doc.slice(0, 300));
    const fsCalcDoc = (appSrc.match(/คอลัมน์ "ระบบคิดได้" ในตารางเรื่อง =[^\n]*/) || [''])[0];
    ok('คอมเมนต์หัว fsCalc บอกฐานเทียบว่าเป็นยอดที่ยังค้าง',
       fsCalcDoc.includes('ยอดที่ยังค้าง') && !fsCalcDoc.includes('แจ้งไว้'), fsCalcDoc);
  }

  /* ── ป้าย "ต่าง" ต้องบอกเหตุ (เจ้าของขอ 25 พ.ย. 2026) ──
     เคสจริง TM5269H789 · 3513605200: ตั้งเรื่อง 1 ต.ค. ต่อชิ้น 0.013 × 200 = 2.6 · 5 ต.ค. โหลดสูตรใหม่ 0.01389 → 2.778
     แล้ว 10 ต.ค. ตั้งเรื่องใหม่ 2.778 ปิดไป · 25 พ.ย. มีคนเอาเรื่องเก่า (2.6) กลับมา — เดิมต้องเปิดชีตไล่เองถึงรู้ */
  {
    const nowRow = { po: 'TM5269H789', pn: '2877679001', code: '3513605200', order: 200, need: 2.778, have: 0, short: 2.778, why: '' };
    /* ⚠️ ตั้งด้วย fromShortRow จริง ไม่ใช่ makeFollow — เรื่องที่ระบบตั้งต้องมีหมายเหตุประจำติดมาด้วย
       makeFollow เปล่า ๆ ได้ note = '' ซึ่งหน้าตาเหมือนแถวที่ไฟล์ MAT'L FOLLOWING ทับแล้วเป๊ะ (ผู้ตรวจ #209 รอบ 4 ข้อ 1) */
    const old = { ...fromShortRow({ po: 'TM5269H789', pn: '2877679001', code: '3513605200',
                  order: 200, need: 2.6, have: 0, short: 2.6, why: '' }, { entity: E, date: '2026-10-01' }) };
    const dup = { ...fromShortRow({ po: 'TM5269H789', pn: '2877679001', code: '3513605200',
                  order: 200, need: 2.778, have: 0, short: 2.778, why: '' }, { entity: E, date: '2026-10-10' }),
                  done: true, done_qty: 2.778, done_at: '2026-10-10T08:31:43.389Z' };
    const bomRow = { pn: '2877679001', code: '3513605200', usage: 0.01389, source: 'ใบเบิก ชีต 113 · 2026-09-29', imported_at: '2026-10-05T01:23:18.878Z' };
    const why = shortDiffExplainer([nowRow], [old, dup], () => bomRow)(old);
    ok('ต่างเพราะสูตรเปลี่ยน — บอกยอดตามสูตรเดิม → ใหม่ · ต่อชิ้นเดิม → ใหม่ · ที่มาของสูตร',
       why.length === 2 && why[0].includes('2.6 → 2.778 (+0.178)') && why[0].includes('ต่อชิ้น 0.013 → 0.01389')
       && why[0].includes('ใบเบิก ชีต 113') && why[0].includes('โหลด 2026-10-05') && !why[0].includes('จำนวนสั่ง'), JSON.stringify(why));
    ok('บอกว่าคู่นี้มีอีกเรื่องที่ปิดแล้ว พร้อมวันที่ · ยอดตั้ง · ยอดที่มา',
       /อีกเรื่องที่ปิดแล้ว — ตั้ง 2026-10-10 ยอด 2.778 · มาครบ 2026-10-10 ยอด 2.778/.test(why[1]), why[1]);
    ok('เรื่องที่ตรงกับที่คิดได้ ไม่มีอะไรต้องอธิบาย',
       shortDiffExplainer([nowRow], [old, dup], () => bomRow)({ ...dup, done: false, done_qty: 0 }).length === 0);

    const orderUp = shortDiffExplainer([{ ...nowRow, order: 250, need: 3.25, short: 3.25 }], [], null)(old);
    ok('จำนวนสั่งเปลี่ยน — บอกจำนวนสั่งเดิม → ใหม่ ไม่บอกต่อชิ้น (ต่อชิ้นเท่าเดิม)',
       orderUp.length === 1 && orderUp[0].includes('2.6 → 3.25') && orderUp[0].includes('จำนวนสั่ง 200 → 250')
       && !orderUp[0].includes('ต่อชิ้น') && !orderUp[0].includes('สูตรที่ PO นี้ใช้มาจาก'), JSON.stringify(orderUp));
    // ผู้ตรวจ #209 รอบ 9–13: ต่อชิ้นทศนิยมไม่จบ (กล่อง 1/12) · เปลี่ยนแค่จำนวนสั่ง — ยอดที่ผ่าน round5 หารคืนแล้วเศษไม่หักล้าง
    //   เดิมขึ้น "ต่อชิ้น 0.08333 → 0.08333" + "สูตรที่ PO นี้ใช้มาจาก ใบเบิก…" ทั้งที่สูตรไม่เปลี่ยน
    {
      const u = 1 / 12, fb12 = round5(u * 1000), need12 = round5(u * 1200);
      const s12 = { ...old, qty: fb12, order_qty: 1000, bom_qty: fb12, recv_qty: 0 };
      const w12 = shortDiffExplainer([{ ...nowRow, order: 1200, need: need12, have: 0, short: need12 }], [], () => bomRow)(s12);
      ok('ต่อชิ้น 1/12 เปลี่ยนแค่จำนวนสั่ง 1000 → 1200 — ไม่กุ "ต่อชิ้น A → A" และไม่ชี้ไปใบเบิก',
         w12.length === 1 && w12[0].includes('จำนวนสั่ง 1000 → 1200')
         && !w12[0].includes('ต่อชิ้น') && !w12[0].includes('สูตรที่ PO นี้ใช้มาจาก'), JSON.stringify(w12));
      const both = shortDiffExplainer([{ ...nowRow, order: 1200, need: round5(u * 2 * 1200), have: 0, short: round5(u * 2 * 1200) }], [], () => bomRow)(s12);
      ok('ต่อชิ้นเปลี่ยนจริงพร้อมจำนวนสั่ง — บอกครบสองท่อน + ที่มาของสูตร',
         both.length === 1 && both[0].includes('จำนวนสั่ง 1000 → 1200') && both[0].includes('ต่อชิ้น 0.08333 → 0.16667')
         && both[0].includes('สูตรที่ PO นี้ใช้มาจาก'), JSON.stringify(both));
      const grid = [1/12, 1/6, 1/3, 1/7, 1/24, 1/48, 2/3, 5/6, 0.013, 0.01389, 0.0025, 1];
      const pairs = [[1000, 1200], [200, 250], [500, 480], [7, 9], [1, 3], [300, 1000]];
      const fake = [];
      for (const g of grid) for (const [a, c] of pairs) {
        const f0 = round5(g * a), n1 = round5(g * c);
        const w = shortDiffExplainer([{ ...nowRow, order: c, need: n1, have: 0, short: n1 }], [], () => bomRow)
                  ({ ...old, qty: f0, order_qty: a, bom_qty: f0, recv_qty: 0 });
        if (w.some(x => x.includes('ต่อชิ้น') || x.includes('สูตรที่ PO นี้ใช้มาจาก'))) fake.push(`${g}:${a}→${c}`);
      }
      ok('กริดต่อชิ้น 12 ค่า × จำนวนสั่งเปลี่ยน 6 คู่ (สูตรไม่เปลี่ยนเลย) — ไม่มีเหตุ "ต่อชิ้น" / ที่มาของสูตรสักเคส',
         fake.length === 0, fake.join(' '));

      // ผู้ตรวจ #209 รอบ 16–17: P/N มีสูตรหลายรุ่น (BOM หลายรุ่น 29 พ.ย. 2026) — ชื่อใบเบิกต้องเป็นรุ่นที่ PO ใช้คิดยอด ไม่ใช่รุ่นล่าสุด
      //   เดิม rowsOf(pn) ไม่ส่งวันที่ = รุ่นล่าสุด → ยอดมาจากชีต 150 แต่ bubble ส่งไปเปิดชีต 220 (เลขสมมติทั้งหมด)
      const { bomIndex } = await import('../v2/master/bom.js');
      const PNV = '9900000009', CV = '9100000901', POV = 'TM0009H001';
      const V = (from, usage, sheet) => ({ id: `${PNV}@${from}|${CV}`, pn: PNV, code: CV, usage, valid_from: from,
                                           source: `ใบเบิก ชีต ${sheet}`, imported_at: from + 'T01:00:00.000Z' });
      const ixV = bomIndex([V('2026-09-29', 0.013, 113), V('2026-10-02', 0.01389, 150), V('2026-11-20', 0.02, 220)]);
      const headV = po => po === POV ? { pn: PNV, order: 200, since: '2026-10-05' } : null;
      const calcV = shortAll([{ entity: E, kind: 'receive', doc_ref: POV, material_code: '9100000999', qty: 1 }], E,
                             { headerOf: headV, bomRowsOf: ixV.rowsOf, all: true }).filter(r => r.code === CV);
      const storyV = { ...old, po: POV, code: CV, part_no: PNV, qty: 2.6, order_qty: 200, bom_qty: 2.6, recv_qty: 0 };
      // ต่อสายแบบเดียวกับ app.js (fsWhyById): รุ่นตามวันที่ PO · () => true
      const wV = shortDiffExplainer(calcV, [], (pn, code, po) =>
        ixV.rowsOf(pn, (headV(po) || {}).since || '', () => true).find(b => normCode(b.code) === normCode(code)) || null)(storyV);
      ok('สูตรหลายรุ่น — bubble บอกใบเบิกของรุ่นที่ PO ใช้คิดยอด (ชีต 150) ไม่ใช่รุ่นล่าสุด (ชีต 220)',
         calcV.length === 1 && calcV[0].need === 2.778 && wV.length === 1 && wV[0].includes('ต่อชิ้น 0.013 → 0.01389')
         && wV[0].includes('สูตรที่ PO นี้ใช้มาจาก ใบเบิก ชีต 150') && !wV[0].includes('ชีต 220'), JSON.stringify({ calcV, wV }));
      ok('จอ: ส่งเลข PO ไปเลือกรุ่นสูตรตามวันที่ PO (poSince) แบบเดียวกับ shortAll',
         appSrc.includes('(pn, code, po) => rowsOf(pn, poSince(po), () => true).find(b => normCode(b.code) === normCode(code)) || null)'));
    }

    const recv = shortDiffExplainer([{ ...nowRow, need: 2.6, have: 1, short: 1.6 }], [], null)(old);
    ok('รับเข้าเพิ่มหลังตั้งเรื่องแต่ไม่ได้กด "มาแล้ว" — บอกยอดรับเดิม → ใหม่ และว่าเกินที่กดไว้เท่าไหร่',
       recv.length === 1 && recv[0].includes('(0 → 1)') && recv[0].includes('ไม่ได้กด "มาแล้ว"')
       && recv[0].includes('รับเข้าเกินที่กดไว้ 1'), JSON.stringify(recv));
    // มาบางส่วน (PR #195 เทียบกับยอดที่ยังค้าง) — กดมาแล้วตามที่รับเข้าจริง ไม่ใช่เหตุที่ต่าง
    const part = { ...old, done_qty: 1 };
    const partNow = h => [{ ...nowRow, need: 2.6, have: h, short: round5(2.6 - h) }];
    ok('มาบางส่วน กดมาแล้ว 1 รับเข้า 1 — ตรงกัน ไม่มีอะไรต้องอธิบาย',
       shortDiffExplainer(partNow(1), [], null)(part).length === 0);
    const more = shortDiffExplainer(partNow(1.5), [], null)(part);
    ok('มาบางส่วน รับเข้า 1.5 แต่กดมาแล้วแค่ 1 — บอกส่วนที่รับเข้าเกินที่กดไว้ 0.5',
       more.length === 1 && more[0].includes('กด "มาแล้ว" ในเรื่องนี้แค่ 1') && more[0].includes('รับเข้าเกินที่กดไว้ 0.5'), JSON.stringify(more));
    const less = shortDiffExplainer(partNow(0), [], null)(part);
    ok('กดมาแล้ว 1 แต่ไม่มีรับเข้า — บอกว่าอาจกดมาแล้วโดยไม่ได้รับเข้าคลัง',
       less.length === 1 && less[0].includes('กด "มาแล้ว" ในเรื่องนี้ 1 แต่รับเข้าตาม PO นี้หลังตั้งเรื่องแค่ 0')
       && less[0].includes('ส่วนต่าง 1'), JSON.stringify(less));
    const voided = shortDiffExplainer([{ ...nowRow, need: 2.6, have: 0, short: 2.6 }], [], null)({ ...old, qty: 2, recv_qty: 0.6, bom_qty: 2.6 });
    ok('ยอดรับเข้าลดลงหลังตั้งเรื่อง (ยกเลิกใบรับ / ส่งคืน) — บอกยอดรับเดิม → ใหม่',
       voided.length === 1 && voided[0].includes('ลดลงหลังตั้งเรื่อง 0.6 → 0'), JSON.stringify(voided));

    const edited = shortDiffExplainer([{ ...nowRow, need: 2.6, short: 2.6 }], [], null)({ ...old, qty: 2 });
    ok('ยอดในเรื่องไม่ได้มาจากสูตรตอนตั้ง (เช่นเรื่องที่ตั้งใหม่จากเรื่องเก่า) — บอกยอดที่ควรเป็นตอนตั้ง',
       edited.length === 1 && edited[0].includes('ยอดในเรื่อง 2 ไม่ได้มาจากสูตรตอนตั้ง') && edited[0].includes('= 2.6'), JSON.stringify(edited));

    const delta = shortDiffExplainer([nowRow], [], null)(makeFollow({ kind: 'short', type: 'ขาด', entity: E, source: 'delta',
                    po: 'TM5269H789', code: '3513605200', qty: 2.5 }));
    ok('เรื่องที่ Delta แจ้ง (ไม่มียอดแช่แข็ง) — บอกว่ายอดมาจาก Delta พร้อมตัวตั้งที่ระบบคิดตอนนี้',
       delta.length === 1 && delta[0].includes('มาจากใบที่ Delta แจ้ง') && delta[0].includes('2.778 − รับแล้ว 0 = 2.778'), JSON.stringify(delta));
    ok('อีกเรื่องที่ยกเลิกแล้ว / ของนิติบุคคลอื่น ไม่นับ',
       shortDiffExplainer([nowRow], [old, { ...dup, voided: true }, { ...dup, id: 'x2', entity: 'OTHER' }], () => bomRow)(old).length === 1);
    ok('จอ: กดป้าย "ต่าง" แล้วขึ้น bubble บอกเหตุ (ไม่วางกล่องใต้ชื่อให้รกจอ)',
       htmlSrc.includes('@click.stop="fsWhyFlip(r.s.id, $event)">ต่าง</button>') && htmlSrc.includes('<div v-if="fsWhyId === r.s.id" class="why-pop" :style="fsWhyPos" @click.stop>')
       // แถวล่างสุดของตารางเคยถูกกล่องเลื่อนตัด — bubble ต้องเป็น fixed ไม่ใช่ absolute ในเซลล์
       && /\.why-pop\{position:fixed;/.test(htmlSrc) && !htmlSrc.includes('why-cell')
       && !htmlSrc.includes('class="fol-why"') && /shortDiffExplainer\(fsCalc\.value, shorts\.value/.test(appSrc));
  }

  /* ── ผู้ตรวจ #209 รอบ 2 ข้อ 1 — เรื่องที่ไฟล์ MAT'L FOLLOWING ของ Delta ทับยอดแช่แข็งแล้ว ห้ามกุเหตุ ──
     ตั้งเรื่องด้วย fromShortRow จริง แล้วส่งผ่าน planMatFollow จริง (ตั้งค่าในมือจะไม่ได้คุ้มทางข้อมูลที่พัง)
     ไฟล์ทับ order_qty = คอลัมน์ P/O · recv_qty = ACTUAL แต่ไม่แตะ bom_qty และไม่เปลี่ยน source (ยังเป็น auto) */
  {
    const EH = 'TUE-H', PO = 'TM5269H789', PN = '2877679001', CODE = '3513605200';
    const at = '2026-10-03T02:00:00.000Z';
    // แถวไฟล์ Delta หนึ่งแถว: [วันที่, P/O, PN, CODE, DES., P/O(สั่ง), ACTUAL(ส่งจริง), VAR., หมายเหตุ, หมายเหตุ]
    const matRow = (order, actual, note = '') => rowToFollow(['2026-10-03', PO, PN, CODE, '', order, actual, round5(order - actual), note, '']);
    const overwritten = (setCalc, order, actual, note = '') => {
      const set = fromShortRow({ ...setCalc, po: PO, pn: PN, code: CODE, why: '' }, { entity: EH, date: '2026-10-01' });
      const plan = planMatFollow([matRow(order, actual, note)], [set], { now: at, by: 'ก' });
      if (plan.update.length !== 1) throw new Error('ไฟล์ไม่ได้ทับเรื่องเดิม: ' + JSON.stringify(plan.failed) + plan.create.length);
      return { set, rec: plan.update[0].rec };
    };

    // เคส A — PO สั่ง 200 ชิ้นไม่เคยเปลี่ยน · ต่อชิ้น 0.013 → 0.01389 · ไฟล์ทับ order_qty 200 → 2.6
    const a = overwritten({ order: 200, need: 2.6, have: 0, short: 2.6 }, 2.6, 0);
    const aWhy = shortDiffExplainer([{ po: PO, pn: PN, code: CODE, order: 200, need: 2.778, have: 0, short: 2.778, why: '' }], [], null)(a.rec);
    ok('ไฟล์ Delta ทับยอดแช่แข็งแล้ว — ไม่กุว่า "จำนวนสั่ง" หรือ "ต่อชิ้น" เปลี่ยน แต่บอกว่ายอดมาจากไฟล์ พร้อมตัวตั้งที่คิดได้ตอนนี้',
       aWhy.length === 1 && !aWhy[0].includes('จำนวนสั่ง') && !aWhy[0].includes('ต่อชิ้น')
       && aWhy[0].includes("มาจากไฟล์ MAT'L FOLLOWING ของ Delta (สั่ง 2.6 · ส่งจริง 0)")
       && aWhy[0].includes('ตามสูตร 2.778 − รับแล้ว 0 = 2.778'), JSON.stringify(aWhy));

    // เคส B — คลังรับ 0.6 เท่าเดิมตั้งแต่ต้น · สูตรไม่เปลี่ยน · Delta แจ้ง ACTUAL 1.5 (ไม่ตรงกับที่คลังรับ)
    const b = overwritten({ order: 200, need: 2.6, have: 0.6, short: 2 }, 2.6, 1.5);
    const bWhy = shortDiffExplainer([{ po: PO, pn: PN, code: CODE, order: 200, need: 2.6, have: 0.6, short: 2, why: '' }], [], null)(b.rec);
    ok('ไฟล์ Delta ทับ recv_qty แล้ว — ไม่กุว่ามีการยกเลิกใบรับเข้า / ส่งคืน ทั้งที่คลังไม่ขยับ',
       bWhy.length === 1 && !bWhy[0].includes('ยกเลิกใบรับเข้า') && !bWhy[0].includes('ลดลงหลังตั้งเรื่อง')
       && bWhy[0].includes("(สั่ง 2.6 · ส่งจริง 1.5)") && bWhy[0].includes('ตามสูตร 2.6 − รับแล้ว 0.6 = 2'), JSON.stringify(bWhy));
    ok('ไฟล์ทับจริง — order_qty / recv_qty เปลี่ยน แต่ bom_qty กับ source คงเดิม (ทางข้อมูลที่ทำให้พัง)',
       b.set.order_qty === 200 && b.set.recv_qty === 0.6 && b.rec.order_qty === 2.6 && b.rec.recv_qty === 1.5
       && b.rec.bom_qty === 2.6 && b.rec.source === 'auto', JSON.stringify([b.set.order_qty, b.rec.order_qty, b.rec.source]));

    /* เคส C — ต่อชิ้น = 1 พอดี (ป้าย 1 ดวงต่อชิ้น) ไฟล์ไม่เคยทับ
       รูปยอด order_qty − recv_qty = qty เข้าเหมือนแถวที่ไฟล์ทับเป๊ะ ๆ เพราะจำนวนสั่ง = ยอดตามสูตร
       ดักด้วยรูปยอดอย่างเดียวจะกลืนเหตุจริงทิ้ง แล้วกุว่ามาจากไฟล์ Delta ที่ไม่เคยนำเข้า */
    const one = fromShortRow({ po: PO, pn: PN, code: 'LBL1', order: 200, need: 200, have: 0, short: 200, why: '' }, { entity: EH, date: '2026-10-01' });
    const oneNow = [{ po: PO, pn: PN, code: 'LBL1', order: 200, need: 210, have: 0, short: 210, why: '' }];
    const cWhy = shortDiffExplainer(oneNow, [], null)(one);
    ok('ต่อชิ้น = 1 และไฟล์ไม่เคยทับ — ยังบอกเหตุจริงว่าสูตรเปลี่ยน ไม่ไปอ้างไฟล์ Delta',
       cWhy.length === 1 && cWhy[0].includes('ต่อชิ้น 1 → 1.05') && !cWhy[0].includes('MAT'), JSON.stringify(cWhy));
    ok('หมายเหตุประจำของเรื่องที่ระบบตั้งหาย = สัญญาณว่าไฟล์ทับ (ไฟล์ทับช่องหมายเหตุทุกครั้งที่ทับตัวเลข)',
       splitNoteTrace(one.note).base === splitNoteTrace(b.set.note).base && splitNoteTrace(b.rec.note).base !== splitNoteTrace(b.set.note).base
       && shortDiffExplainer(oneNow, [], null)({ ...one, note: '' })[0].includes("มาจากไฟล์ MAT'L FOLLOWING"), JSON.stringify([one.note, b.rec.note]));

    /* ── ผู้ตรวจ #209 รอบ 3 ข้อ 1 — แถวที่ไฟล์แจ้ง Cut Return ก็ห้ามกุเหตุ ──
       rowToFollow ตั้ง qty = VAR − cut (matfollow.js) รูปยอด order_qty − recv_qty จึงเกินไปเท่า cut
       ไม่เผื่อ cut ที่หมายเหตุบอกไว้ แถวพวกนี้ตกไปกิ่งล่างแล้วกุเหตุเหมือนก่อนแก้ทุกตัวอักษร */
    const cutA = overwritten({ order: 200, need: 2.6, have: 0, short: 2.6 }, 2.6, 0, 'Cut Return 0.5');
    ok('ไฟล์แจ้ง Cut Return — qty = VAR − cut จริง และหมายเหตุประจำถูกไฟล์ทับไปแล้ว (ทางข้อมูลที่ทำให้พัง)',
       cutA.rec.qty === 2.1 && cutA.rec.order_qty === 2.6 && cutA.rec.recv_qty === 0
       && splitNoteTrace(cutA.rec.note).base.includes('Cut Return 0.5'), JSON.stringify([cutA.rec.qty, cutA.rec.note]));
    const cutAWhy = shortDiffExplainer([{ po: PO, pn: PN, code: CODE, order: 200, need: 2.778, have: 0, short: 2.778, why: '' }], [], null)(cutA.rec);
    ok('ไฟล์แจ้ง Cut Return — ไม่กุว่า "จำนวนสั่ง" / "ต่อชิ้น" เปลี่ยน · บอกว่ายอดมาจากไฟล์ พร้อมยอดที่หัก Cut Return ไว้',
       cutAWhy.length === 1 && !cutAWhy[0].includes('จำนวนสั่ง') && !cutAWhy[0].includes('ต่อชิ้น')
       && !cutAWhy[0].includes('ไม่ได้มาจากสูตรตอนตั้ง')
       && cutAWhy[0].includes("มาจากไฟล์ MAT'L FOLLOWING ของ Delta (สั่ง 2.6 · ส่งจริง 0 · หัก Cut Return 0.5)")
       && cutAWhy[0].includes('ตามสูตร 2.778 − รับแล้ว 0 = 2.778'), JSON.stringify(cutAWhy));

    // คลังรับ 0 เท่าเดิมตลอด · Delta แจ้ง ACTUAL 0.6 พร้อม Cut Return — ห้ามกุว่ามีคนยกเลิกใบรับเข้า
    const cutB = overwritten({ order: 200, need: 2.6, have: 0, short: 2.6 }, 2.6, 0.6, 'Cut Return 0.5');
    const cutBWhy = shortDiffExplainer([{ po: PO, pn: PN, code: CODE, order: 200, need: 2.6, have: 0, short: 2.6, why: '' }], [], null)(cutB.rec);
    ok('ไฟล์แจ้ง Cut Return + ACTUAL ไม่ตรงกับที่คลังรับ — ไม่กุว่ายกเลิกใบรับเข้า / ส่งคืน ทั้งที่คลังไม่ขยับ',
       cutB.rec.qty === 1.5 && cutBWhy.length === 1 && !cutBWhy[0].includes('ยกเลิกใบรับเข้า') && !cutBWhy[0].includes('ลดลงหลังตั้งเรื่อง')
       && cutBWhy[0].includes("(สั่ง 2.6 · ส่งจริง 0.6 · หัก Cut Return 0.5)")
       && cutBWhy[0].includes('ตามสูตร 2.6 − รับแล้ว 0 = 2.6'), JSON.stringify([cutB.rec.qty, cutBWhy]));

    /* หมายเหตุประจำยังเป็นสัญญาณกันเคส C เหมือนเดิม — SYS_SHORT_NOTE ไม่มีคำว่า cut return
       แถวที่ไฟล์ไม่เคยทับจึงได้ cut = null แล้วตกลงเป็นเงื่อนไขเดิมเป๊ะ ไม่ได้ถอดสัญญาณไหนออก */
    ok('ต่อชิ้น = 1 ไฟล์ไม่เคยทับ — การเผื่อ Cut Return ไม่ทำให้แถวนี้เปลี่ยนคำตอบ',
       JSON.stringify(shortDiffExplainer(oneNow, [], null)(one)) === JSON.stringify(cWhy), JSON.stringify(cWhy));

    /* ── ผู้ตรวจ #209 รอบ 4 ข้อ 1 — กดปุ่ม "กลับมาติดตาม" แล้วห้ามกุเหตุชุดเดิมกลับมา ──
       restartShort ยกยอดแช่แข็งทั้งสามช่องและหมายเหตุมาครบ แต่ตั้ง qty = ยอดที่ยังค้าง
       รูปยอด order_qty − recv_qty จึงหลุดทันทีที่กด "มาแล้ว" ไว้ก่อนยกเลิก ซึ่ง cancelShortWarn แนะให้พนักงานทำแบบนั้นเอง
       เดินเส้นจริงทั้งเส้น: fromShortRow → planMatFollow → arriveShort → cancelShort → restartShort (ห้ามตั้งค่าในมือ)
       ⚠️ calcRows ของสองเคสนี้ตั้งมือเป็น "ยอดที่ระบบคิดได้ตอนนี้" เหมือนเคสอื่นในบล็อกนี้ — เทียบข้อความที่ bubble พูด */
    const cycle = rec => {
      const got = arriveShort(rec, { bom: NOBOM, qty: 0.5, person: 'ก', date: '2026-11-20', at: '2026-11-20T02:00:00.000Z' }).rec;
      const off = cancelShort(got, { by: 'ก', why: 'Delta ไม่ส่งของที่เหลือ' });
      return restartShort(off, { by: 'ก', date: '2026-11-25', at: '2026-11-25T02:00:00.000Z' });
    };
    // คลังรับ 0.6 ตั้งแต่ 1 ต.ค. แล้วไม่ขยับอีกเลย · สูตรไม่เปลี่ยน · ไม่มีการยกเลิกใบรับเข้า ไม่มีการส่งคืน
    // (ไฟล์แจ้ง ACTUAL 1.5 ทับ recv_qty ไว้ → ตัวเลข 1.5 ไม่ใช่ยอดรับเข้าคลัง ห้ามเอามาประกาศเหตุ)
    const back = cycle(overwritten({ order: 200, need: 2.6, have: 0.6, short: 2 }, 2.6, 1.5).rec);
    const backWhy = shortDiffExplainer([{ po: PO, pn: PN, code: CODE, order: 200, need: 2.6, have: 0.6, short: 2, why: '' }], [], null)(back);
    ok('กลับมาติดตามเรื่องที่ไฟล์ Delta ทับยอดไว้ — ยอดแช่แข็งยังเชื่อถือไม่ได้ ต้องไม่กุเหตุชุดเดิมกลับมา',
       back.qty === 0.6 && back.order_qty === 2.6 && back.recv_qty === 1.5 && backWhy.length === 1
       && !backWhy[0].includes('ยกเลิกใบรับเข้า') && !backWhy[0].includes('ลดลงหลังตั้งเรื่อง')
       && !backWhy[0].includes('จำนวนสั่ง') && !backWhy[0].includes('ต่อชิ้น') && !backWhy[0].includes('ไม่ได้มาจากสูตรตอนตั้ง')
       && backWhy[0].includes("มาจากไฟล์ MAT'L FOLLOWING ของ Delta (สั่ง 2.6 · ส่งจริง 1.5)")
       && backWhy[0].includes('ตามสูตร 2.6 − รับแล้ว 0.6 = 2'), JSON.stringify([back.qty, backWhy]));

    // แถว auto ที่ไฟล์ไม่เคยทับ — กลับมาติดตามแล้วคำตอบต้องเท่าเดิม (restartShort ยกหมายเหตุประจำมาด้วย)
    const backSys = cycle(fromShortRow({ po: PO, pn: PN, code: CODE, order: 200, need: 2.6, have: 0.6, short: 2, why: '' },
                          { entity: EH, date: '2026-10-01' }));
    const backSysWhy = shortDiffExplainer([{ po: PO, pn: PN, code: CODE, order: 200, need: 2.6, have: 0.6, short: 2, why: '' }], [], null)(backSys);
    ok('กลับมาติดตามแถว auto ที่ไฟล์ไม่เคยทับ — ยอดแช่แข็งยังเชื่อถือได้ คำตอบเท่าเดิม ไม่ไปอ้างไฟล์ Delta',
       backSys.qty === 1.5 && splitNoteTrace(backSys.note).base === splitNoteTrace(one.note).base
       && backSysWhy.length === 1 && !backSysWhy[0].includes('MAT')
       && backSysWhy[0].includes('ยอดในเรื่อง 1.5 ไม่ได้มาจากสูตรตอนตั้ง (ตามสูตร 2.6 − รับแล้ว 0.6 = 2)'),
       JSON.stringify([backSys.qty, backSysWhy]));
  }

  ok('เทียบ — PO ยังไม่มีรับเข้า / ไม่มีในสูตร / คิดไม่ได้ บอกเหตุผล',
     /ยังไม่มีการรับเข้า/.test(shortCheckOf({ po: 'TM9269H002', code: 'A', qty: 1 }, all0).why)
     && /ไม่มีรหัสนี้ในสูตร/.test(shortCheckOf({ po: 'TM9269H001', code: 'Z', qty: 1 }, all0).why)
     && /P\/N/.test(shortCheckOf({ po: 'TM9269H009', code: 'A', qty: 1 }, all0).why));

  // ผู้ตรวจ #115 ข้อ 3 — ทุกกิ่งที่ไม่มียอดให้เทียบต้องเป็น same: null ไม่ใช่ false ("แจ้งมาแล้วไม่ตรง")
  ok('คิดไม่ได้ / ไม่มีในสูตร / ยังไม่มีรับเข้า / ไม่มี PO → same เป็น null ทุกกิ่ง',
     [{ po: 'TM9269H009', code: 'A', qty: 1 }, { po: 'TM9269H001', code: 'Z', qty: 1 },
      { po: 'TM9269H002', code: 'A', qty: 1 }, { po: '', code: 'A', qty: 1 }]
       .every(x => shortCheckOf(x, all0).same === null && shortCheckOf(x, all0).calc === null));
  ok('ตัวเทียบแบบทำดัชนีครั้งเดียว ให้ผลเท่ากับเรียกทีละครั้ง',
     (() => { const c = shortChecker(all0);
              return [tickets[0], { po: 'TM9269H001', code: 'C', qty: 3 }, { po: 'TM9269H002', code: 'A', qty: 1 }]
                .every(x => JSON.stringify(c(x)) === JSON.stringify(shortCheckOf(x, all0))); })());
  const rec = fromShortRow(f(sa, 'TM9269H001', 'C'), { entity: E, person: 'สมชาย', unit: 'KGM', date: '2026-09-28' });
  ok('ตั้งเรื่องขาด — ประเภทขาด · ที่มา auto · แช่แข็งยอดสั่ง/ตามสูตร/รับแล้ว',
     rec.kind === 'short' && rec.type === 'ขาด' && rec.source === 'auto' && rec.qty === 5
     && rec.order_qty === 10 && rec.bom_qty === 5 && rec.recv_qty === 0 && rec.part_no === 'PN1' && rec.date === '2026-09-28');
  throws('แถวที่คิดไม่ได้ ตั้งเรื่องไม่ได้', () => fromShortRow(f(sa, 'TM9269H009', ''), { entity: E }), 'คำนวณ');
}

console.log('\n=== S. Short / Over บน Bin Card (เจ้าของสั่ง 28 ก.ย. 2026) ===');
{
  const heads = { PA: { pn: 'PN1', order: 10 }, PB: { pn: 'PN1', order: 8 }, PX: { pn: '', order: 1 } };
  const use = (pn, code) => (pn === 'PN1' && code === 'M' ? 1 : null);
  const opt = { headerOf: po => heads[po], usageOf: use };
  // ตัวอย่างเดียวกับที่ถามเจ้าของ: PO A ตามสูตร 10 · PO B ตามสูตร 8
  const rows = [
    { kind: 'receive', doc_ref: 'PA', material_code: 'M', qty: 6 },
    { kind: 'receive', doc_ref: 'PB', material_code: 'M', qty: 8 },
    { kind: 'receive', doc_ref: 'PA', material_code: 'M', qty: 5 },
    { kind: 'issue', doc_ref: 'PA', material_code: 'M', qty: 3 },
    { kind: 'sendback', doc_ref: 'PA', material_code: 'M', qty: 1 },
    { kind: 'receive', doc_ref: 'PX', material_code: 'M', qty: 2 },
    { kind: 'receive', doc_ref: '', material_code: 'M', qty: 2 }
  ];
  const so = cardShortOver(rows, opt).map(x => (x.short ?? '-') + '/' + (x.over ?? '-'));
  ok('สะสมราย PO: A6→ขาด4 · B8→ครบ · A+5→เกิน1 · จ่ายออก→- · ส่งคืน A1→ครบ',
     so.slice(0, 5).join(' ') === '4/- -/- -/1 -/- -/-', so.join(' '));
  ok('PO ที่คิดไม่ได้ / ไม่มีเลข PO → "-"', so[5] === '-/-' && so[6] === '-/-');
  ok('ยาวเท่าแถวการ์ด', cardShortOver(rows, opt).length === rows.length);
  const need = cardShortOver(rows, opt).map(x => x.need ?? '-');
  ok('ต้องใช้ = ตามสูตรของ PO แถวนั้น ขึ้นทั้งรับเข้า จ่ายออก ส่งคืน · คิดไม่ได้/ไม่มี PO → "-"',
     need.join(' ') === '10 8 10 10 10 - -', need.join(' '));
  const needV = cardShortOver([{ kind: 'issue', doc_ref: 'PA', material_code: 'M', qty: 3, voided: true },
                               { kind: 'issue', doc_ref: 'PA', material_code: 'Z', qty: 3 }], opt);
  ok('แถวที่ยกเลิก / รหัสที่ไม่อยู่ในสูตร → ไม่มีต้องใช้', needV.every(x => x.need === null), JSON.stringify(needV));
  throws('ไม่ส่งตัวช่วยมา = โยน', () => cardShortOver(rows), 'headerOf');

  const E = 'TUE-H';
  const calc = shortAll([
    { entity: E, kind: 'receive', doc_ref: 'PA', material_code: 'M', qty: 12, voided: false },
    { entity: E, kind: 'receive', doc_ref: 'PB', material_code: 'M', qty: 3, voided: false },
    { entity: E, kind: 'receive', doc_ref: 'PC', material_code: 'Q', qty: 1, voided: false }
  ], E, { headerOf: po => ({ PA: { pn: 'PN1', order: 10 }, PB: { pn: 'PN1', order: 8 }, PC: { pn: 'PN2', order: 1 } })[po],
          bomRowsOf: pn => (pn === 'PN1' ? [{ code: 'M', usage: 1 }] : [{ code: 'Q', usage: 1 }]), all: true });
  const tk = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'PB', code: 'M', qty: 5 });
  const sum = codeShortOver(calc, 'm', [tk]);
  ok('สรุปราย PO ของรหัสเดียว — ทุก PO ที่มีรหัสในสูตรและเริ่มรับ (PC ไม่มีรหัสนี้ในสูตร ไม่ขึ้น)',
     sum.map(r => r.po + ':' + r.short + '/' + r.over).join() === 'PA:0/2,PB:5/0', JSON.stringify(sum));
  ok('แนบเรื่องที่เปิดอยู่ของคู่นั้น', sum[1].follow && sum[1].follow.id === tk.id && sum[0].follow === null);
  ok('ไม่มีรหัส = ว่าง', codeShortOver(calc, '').length === 0);

  /* ⚠️ ส่งคืนมากกว่ารับ (ใบรับเข้าถูกยกเลิกทีหลัง) ต้องไม่ทำให้ขาดเกินยอดทั้งใบ
   * และต้องตรงกับหน้า Mat Follow up ของข้อมูลชุดเดียวกัน (ผู้ตรวจ #117 รอบ 1 ข้อ 2) */
  const negOpt = { headerOf: po => ({ PA: { pn: 'PN1', order: 10 } })[po], usageOf: (pn, c) => (pn === 'PN1' && c === 'M' ? 1 : null) };
  const negRows = [
    { kind: 'receive', doc_ref: 'PA', material_code: 'M', qty: 1 },
    { kind: 'sendback', doc_ref: 'PA', material_code: 'M', qty: 5 }
  ];
  const neg = cardShortOver(negRows, negOpt);
  const negCalc = shortAll([{ entity: E, kind: 'receive', doc_ref: 'PA', material_code: 'M', qty: 1, voided: false },
                            { entity: E, kind: 'sendback', doc_ref: 'PA', material_code: 'M', qty: 5, voided: false }], E,
                           { headerOf: negOpt.headerOf, bomRowsOf: () => [{ code: 'M', usage: 1 }] });
  ok('ส่งคืนมากกว่ารับ → ขาดไม่เกินยอดตามสูตร และแถวสุดท้ายตรงกับ shortAll ชุดเดียวกัน',
     neg[1].short === 10 && neg[1].over === null && negCalc[0].short === 10,
     JSON.stringify(neg) + ' vs ' + JSON.stringify(negCalc));
  // ใบรับเข้าถูกยกเลิกไปแล้ว — cardRows กรองออก เหลือแต่แถวส่งคืน
  ok('เหลือแต่แถวส่งคืน (ใบรับเข้าถูกยกเลิก) → ขาดเท่ายอดตามสูตร ไม่ใช่ 15',
     cardShortOver([negRows[1]], negOpt)[0].short === 10, JSON.stringify(cardShortOver([negRows[1]], negOpt)));
  ok('ยอดสะสมยังเก็บตามจริง — รับเพิ่ม 6 หลังติดลบ 4 ได้ขาด 8 ไม่ใช่ 4',
     cardShortOver([...negRows, { kind: 'receive', doc_ref: 'PA', material_code: 'M', qty: 6 }], negOpt)[2].short === 8);
}

console.log('\n=== O. ใบสั่งซื้อทดแทน — PO ที่เสีย · คีย์เพิ่มเอง (เจ้าของเคาะ 2 ต.ค. 2026) ===');
{
  const sc = scrap({ doc_kind: 'po', doc_ref: 'PO-OLD-1', part_no: 'PN-1' });
  const row = pendingScraps([sc], 'TUE-H', [])[0];
  ok('ของเสียที่อ้าง PO — รายการรอตั้งเรื่องพก PO กับ P/N มาด้วย', row.po === 'PO-OLD-1' && row.part_no === 'PN-1',
     JSON.stringify(row));
  const b = fromScrapRow(row, { entity: 'TUE-H', person: 'ก', unit: 'PCS' });
  ok('เรื่องซื้อจากของเสีย — po = PO เดิม · part_no ติดไป · next_po ยังว่าง',
     b.po === 'PO-OLD-1' && b.part_no === 'PN-1' && b.next_po === '' && b.scrap_entry_id === 'S1');

  const m = fromManualBuy({ entity: 'TUE-H', code: C1, qty: 3, unit: 'MTR', po: 'PO-OLD-2', part_no: 'PN-2',
                            note: '5 Roll', person: 'ก' });
  ok('ซื้อที่คีย์เอง — ไม่ต้องผูกของเสีย · source manual · รหัสเป็นตัวใหญ่',
     m.kind === 'buy' && m.source === 'manual' && m.scrap_entry_id === '' && m.code === C1.toUpperCase()
     && m.po === 'PO-OLD-2' && m.part_no === 'PN-2' && m.note === '5 Roll', JSON.stringify(m));
  ok('ซื้อที่คีย์เองไม่ถูกนับเป็นเรื่องที่ต้นเหตุหายไป', orphanBuys([sc], 'TUE-H', [m]).length === 0);
  throws('ซื้อที่คีย์เอง ไม่บอกนิติบุคคลไม่ได้ (A3)', () => fromManualBuy({ code: C1, qty: 1 }), 'A3');
  throws('ซื้อที่คีย์เอง จำนวนต้องมากกว่าศูนย์', () => fromManualBuy({ entity: 'TUE-H', code: C1, qty: 0 }), 'จำนวน');
  // ⚠️ ยกเว้นเฉพาะ manual — เรื่องที่ระบบตั้ง (auto) ไม่ผูกของเสีย = ตั้งซ้ำได้โดยไม่รู้ตัว
  throws('เรื่องซื้อที่ไม่ใช่คีย์เอง ยังต้องผูกรายการของเสีย',
         () => makeFollow({ kind: 'buy', entity: 'TUE-H', code: C1, qty: 1, source: 'auto' }), 'ต้องระบุ');

  const appSrc = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('หน้าของเสียเขียน PO ลง doc_ref เฉพาะชนิดของเสีย',
     appSrc.includes("...(mk.kind === 'scrap' && mk.po ? { doc_kind: 'po', doc_ref: mk.po } : {})"));
}

console.log('\n=== P. ออกใบสั่งซื้อทดแทน FM-PU-02 (เจ้าของเคาะ 2 ต.ค. 2026) ===');
{
  ok('ตัวย่อนิติบุคคล — TUE-H → H · ไม่มีขีดใช้ทั้งรหัส', entityTag('TUE-H') === 'H' && entityTag('nse') === 'NSE');
  ok('เลขใบแบบชื่อชีตเดิม "วัน.เดือน.ปี นิติบุคคล"', buyDocNo('2026-09-22', 'TUE-H') === '22.9.26 H');
  ok('วันเดียวกันออกใบที่สอง/สาม ต่อท้าย -2 -3',
     buyDocNo('2026-09-22', 'TUE-H', ['22.9.26 H']) === '22.9.26 H-2'
     && buyDocNo('2026-09-22', 'TUE-H', ['22.9.26 H', '22.9.26 H-2']) === '22.9.26 H-3');
  throws('เลขใบไม่บอกนิติบุคคลไม่ได้ (A3)', () => buyDocNo('2026-09-22', ''), 'A3');
  throws('วันที่ผิดรูปต้องบอกทางออก', () => buyDocNo('22/9/2026', 'TUE-H'), 'วันที่');

  const B = (o = {}) => ({ ...fromManualBuy({ entity: 'TUE-H', code: C1, qty: 4, unit: 'MTR', po: 'PO-A', part_no: 'PN-2' }), ...o });
  const b1 = B({ id: 'B1', code: 'Z9' }), b2 = B({ id: 'B2', code: 'A1' }),
        b3 = B({ id: 'B3', po: 'PO-B', part_no: 'PN-1' }),
        bDone = B({ id: 'B4', done: true, done_qty: 4 }), bVoid = B({ id: 'B5', voided: true }),
        bU = B({ id: 'B6', entity: 'TUE-U' }), bStamped = B({ id: 'B7', pr_no: '1.10.26 H', pr_date: '2026-10-01' });
  const all = [b1, b2, b3, bDone, bVoid, bU, bStamped];
  const pick = buyDocPick(all, 'TUE-H', all.map(x => x.id));
  ok('ใส่ในใบได้เฉพาะเรื่องที่ยังเปิด · ไม่ยกเลิก · นิติบุคคลเดียวกัน · ยังไม่ออกใบ',
     pick.rows.map(x => x.id).join() === 'B1,B2,B3' && pick.skipped.length === 4, JSON.stringify(pick.skipped));
  ok('เรื่องที่ออกใบแล้วบอกเลขใบเดิม', pick.skipped.some(x => x.id === 'B7' && x.why.includes('1.10.26 H')));
  ok('เลขใบที่ใช้ไปแล้วนับเฉพาะนิติบุคคลนี้', buyDocNos(all, 'TUE-H').join() === '1.10.26 H' && buyDocNos(all, 'TUE-U').length === 0);

  const g = buyDocGroups(pick.rows);
  ok('จัดกลุ่ม Item = P/N + PO · เรียงตาม P/N · บรรทัดในกลุ่มเรียงตามรหัส',
     g.length === 2 && g[0].part_no === 'PN-1' && g[1].part_no === 'PN-2'
     && g[1].lines.map(l => l.code).join() === 'A1,Z9', JSON.stringify(g));
  ok('จำนวนในใบ = ยอดที่ยังค้าง', g[0].lines[0].qty === 4);

  /* ── พิมพ์ใบเดิมซ้ำ ต้องได้ใบเดิม ไม่ใช่ใบตามยอดค้างวันนี้ (ผู้ตรวจ #121 รอบ 1 ข้อ 1) ── */
  const p1 = B({ id: 'P1', code: 'C1', pr_no: '2.10.26 H', pr_date: '2026-10-02', done_qty: 2 }),
        p2 = B({ id: 'P2', code: 'C2', pr_no: '2.10.26 H', pr_date: '2026-10-02', done_qty: 4, done: true }),
        p3 = B({ id: 'P3', code: 'C3', pr_no: '2.10.26 H', pr_date: '2026-10-02', voided: true }),
        p4 = B({ id: 'P4', code: 'C4', pr_no: '3.10.26 H', pr_date: '2026-10-03' }),
        p5 = B({ id: 'P5', code: 'C5', entity: 'TUE-U', pr_no: '2.10.26 H', pr_date: '2026-10-02' });
  const inDoc = buyDocRows([...all, p1, p2, p3, p4, p5], 'TUE-H', '2.10.26 H');
  ok('เรื่องในใบเลขนี้ — รวมที่ยกเลิกทีหลัง · ไม่เอาใบอื่น/นิติบุคคลอื่น',
     inDoc.map(x => x.id).join() === 'P1,P2,P3', inDoc.map(x => x.id).join());
  throws('หาเรื่องในใบ ไม่บอกนิติบุคคลไม่ได้ (A3)', () => buyDocRows(all, '', '2.10.26 H'), 'A3');
  ok('ไม่บอกเลขใบ = ไม่คืนอะไรเลย', buyDocRows(all, 'TUE-H', '').length === 0);

  const gr = buyDocGroups(inDoc, { qty: 'order' });
  ok('ใบที่พิมพ์ซ้ำใช้จำนวนที่สั่งไป ไม่ใช่ยอดค้าง — รับของแล้วจำนวนในใบไม่ขยับ',
     gr.length === 1 && gr[0].lines.map(l => l.code + '=' + l.qty).join() === 'C1=4,C2=4,C3=4',
     JSON.stringify(gr[0].lines));
  ok('ใบที่พิมพ์ซ้ำยังมีบรรทัดของเรื่องที่ยกเลิกทีหลัง และติดธงไว้ให้บอกบนใบ',
     gr[0].lines.filter(l => l.voided).map(l => l.code).join() === 'C3');
  ok('ใบที่ออกใหม่ยังใช้ยอดค้างเหมือนเดิม (ตั้งต้น remain)',
     buyDocGroups(inDoc)[0].lines.map(l => l.code + '=' + l.qty).join() === 'C1=2,C2=0,C3=4');
  const appJs = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('เส้นทางพิมพ์ซ้ำใน app.js เรียกด้วย order และใช้ buyDocRows (ตรรกะอยู่ใน master/ ไม่ใช่ app.js)',
     /buyDocRows\(shorts\.value, entity\.value, no\)/.test(appJs)
     && /buyDocFile\(no, rows\[0\]\.pr_date, rows, 'order'\)/.test(appJs));

  const st = stampBuyDoc(b1, { no: '2.10.26 H', date: '2026-10-02', now: '2026-10-02T03:00:00.000Z' });
  ok('ติดเลขใบแล้ว id / created_at ไม่ขยับ (B3) · updated_at เดินหน้า',
     st.pr_no === '2.10.26 H' && st.pr_date === '2026-10-02' && st.id === b1.id && st.created_at === b1.created_at
     && st.updated_at === '2026-10-02T03:00:00.000Z');
  throws('ติดเลขซ้ำไม่ได้ — กันสั่งของสองรอบ', () => stampBuyDoc(st, { no: 'x', date: '2026-10-02' }), 'ออกใบไปแล้ว');
  throws('ติดเลขใบได้เฉพาะเรื่องซื้อ', () => stampBuyDoc({ kind: 'short' }, { no: 'x', date: 'y' }), 'ซื้อทดแทน');
  ok('เรื่องใหม่เริ่มที่ยังไม่ออกใบ', b1.pr_no === '' && b1.pr_date === '');
}

console.log('\n=== O2. ช่อง PO ที่เสีย — ไม่ค้างค่าเดิม · dropdown แนะนำ (เจ้าของเคาะ 2 ต.ค. 2026) ===');
{
  const ents = [scrap({ id: 'a', doc_ref: 'PO-1', at: '2026-09-01T00:00:00Z' }),
                scrap({ id: 'b', doc_ref: 'PO-2', at: '2026-09-03T00:00:00Z' }),
                scrap({ id: 'c', doc_ref: 'PO-1', at: '2026-09-02T00:00:00Z' }),
                scrap({ id: 'd', doc_ref: 'PO-X', voided: true }),
                scrap({ id: 'e', doc_ref: 'PO-U', entity: 'TUE-U' }),
                recv()];
  const got = scrapPoSuggest(ents, 'TUE-H', [{ po: 'PO-9', pn: 'PN-9', date: '2026-08-01' }, { po: 'PO-1', pn: 'PN-1', date: '2026-09-01' },
                                             { po: 'PO-8', pn: 'PN-8', date: '2026-09-20' }]);
  const pos = got.map(x => x.po);
  ok('PO ที่เพิ่งคีย์ของเสียขึ้นก่อน (ใหม่สุดก่อน) แล้วต่อด้วยรายการ PO ใหม่สุดก่อน · ไม่ซ้ำ',
     pos.join() === 'PO-2,PO-1,PO-8,PO-9', pos.join());
  ok('ของเสียที่ยกเลิก / ของนิติบุคคลอื่น ไม่ถูกแนะนำ (A3)', !pos.includes('PO-X') && !pos.includes('PO-U'));
  ok('แต่ละตัวเลือกมี P/N กำกับ — จากรายการ PO ก่อน ไม่มีค่อยใช้ของในใบของเสีย (issue #26)',
     got.find(x => x.po === 'PO-1').pn === 'PN-1' && got.find(x => x.po === 'PO-8').pn === 'PN-8', JSON.stringify(got));
  ok('ตัดที่เพดาน — ไม่ล้น dropdown', scrapPoSuggest(ents, 'TUE-H', [], 1).length === 1);
  ok('ไม่มีนิติบุคคล = ไม่แนะนำอะไร', scrapPoSuggest(ents, '', [{ po: 'PO-9' }]).length === 0);
  const appSrc = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  /* ⚠️ ฟอร์ม "งานอื่น ๆ" ใช้ร่วมกันสามชนิด — ถ้าล้าง PO เฉพาะตอนบันทึกชนิด scrap
   *    คนที่พิมพ์ PO ไว้แล้วสลับไปบันทึกคืนของ/ปรับยอด จะเหลือ PO ค้างสวมของเสียใบถัดไป
   *    (ผู้ตรวจ #119 รอบ 6 ข้อ 1) → ล้างทุกครั้งที่บันทึกสำเร็จ ห้ามอยู่ใต้เงื่อนไขชนิด */
  ok('บันทึกสำเร็จแล้วล้าง PO ทุกครั้ง ไม่ใช่เฉพาะชนิดของเสีย — ไม่ค้างข้ามใบ',
     /\n\s*mk\.po = '';/.test(appSrc) && !/if \(mk\.kind === 'scrap'\)[^\n]*mk\.po/.test(appSrc));
  ok('บันทึกของเสียแล้วล้าง P/N ด้วย (ชนิดอื่นยังคงค่าไว้ตามเดิม)',
     appSrc.includes("if (mk.kind === 'scrap') { mk.part_no = ''; }"));
  ok('เพิ่มเรื่องซื้อเองแล้วล้าง PO ด้วย', appSrc.includes("Object.assign(fbm, { po: '', part_no: '', pick: {}, qty: {}, rnote: {}, extra: [] })"));
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('ช่อง PO ที่เสียมี dropdown แนะนำ', (html.match(/list="scrappolist"/g) || []).length === 2 && html.includes('id="scrappolist"'));
  ok('ป้ายเตือนขึ้นหลังออกจากช่องเท่านั้น ไม่ใช่ทุกตัวอักษร (ผู้ตรวจ #119 รอบ 2 ข้อ 2)',
     html.includes('checked.mkPo === mk.po && poUnknown(mk.po)') && html.includes('checked.fbmPo === fbm.po && poUnknown(fbm.po)'));
  // ⚠️ ป้ายโผล่ตอน @change = ตอน mousedown บนปุ่มบันทึก · ถ้าป้ายเพิ่มความสูง ปุ่มเลื่อนหนีเมาส์ก่อน mouseup แล้วคลิกไม่ติด
  //    (ผู้ตรวจ #119 รอบ 3) → จองที่ไว้เสมอ สลับแค่ visibility ห้ามใช้ v-if
  ok('ป้ายเตือน PO/รหัส จองที่ไว้ (visibility) ไม่ใช่ v-if — ปุ่มบันทึกไม่เลื่อนตอนกด',
     !/v-if="[^"]*(poUnknown\((mk|fbm)\.po\)|checked\.fbmCode)/.test(html)
     && (html.match(/:style="\{ visibility: [^"]*(poUnknown\((mk|fbm)\.po\)|checked\.fbmCode)/g) || []).length === 2);   // ช่องรหัสของแผงคีย์เองเลิกใช้ (เปลี่ยนเป็นติ๊กจาก BOM 10 ต.ค. 2026)
  ok('คอลัมน์ PO ใหม่ซ่อนไว้ก่อน (ผู้ตรวจ #119 ข้อ 1)', !html.includes("r.s.next_po || 'ยังไม่รู้'"));
}

console.log('\n=== O3. ฟังก์ชันที่เทมเพลตเรียก ต้องถูกส่งออกจาก setup ===');
{
  /* ⚠️ เทมเพลตเรียกฟังก์ชันที่ setup ไม่ได้ return = หน้าจอขาวทั้งหน้าตอนเปิดแท็บนั้น (Vue prod กลืน error)
   *    เจอจริงตอนเปิดเบราว์เซอร์ตรวจ #119 — ป้าย "ไม่มีในทะเบียน" เรียก matOf ที่ไม่ได้ส่งออก */
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const ret = app.slice(app.lastIndexOf('return {'));
  const used = [...new Set([...html.matchAll(/\b(matOf|catOf|unitOf|poUnknown|fbCanPick)\(/g)].map(m => m[1]))];
  const missing = used.filter(f => !new RegExp('\\b' + f + '\\b').test(ret));
  ok('ฟังก์ชันที่เทมเพลตเรียก (matOf · catOf · poUnknown …) ส่งออกครบ', missing.length === 0, missing.join(','));
}

console.log('\n=== T. กันกดตั้งเรื่องซ้ำ (เจ้าของสั่ง 7 ต.ค. 2026) ===');
{
  // ชีตจริง 7 ต.ค.: over เปิดค้างซ้ำ 38 คู่ (เกิน 144 เรื่อง) สร้างห่างกันไม่ถึงวินาที = กดรัว
  const busy = new Set();
  let runs = 0, release;
  const slow = () => new Promise(r => { release = r; });
  const first = startOnce(busy, 'over|PO|A', async () => { runs++; await slow(); });
  const again = await startOnce(busy, 'over|PO|A', async () => { runs++; });
  ok('กดซ้ำระหว่างที่ครั้งแรกยังบันทึกไม่เสร็จ — ไม่ทำซ้ำ คืน false', again === false && runs === 1);
  ok('ระหว่างรอ กุญแจยังจับอยู่ (ปุ่มกดไม่ได้)', busy.has('over|PO|A'));
  const other = await startOnce(busy, 'over|PO|B', async () => { runs++; });
  ok('แถวอื่นกดได้ตามปกติ ไม่ติดกุญแจของแถวแรก', other === true && runs === 2);
  release(); const done = await first;
  ok('เสร็จแล้วปลดกุญแจ กดใหม่ได้', done === true && !busy.has('over|PO|A'));
  let threw = false;
  try { await startOnce(busy, 'k', async () => { throw new Error('พัง'); }); } catch (e) { threw = e.message === 'พัง'; }
  ok('งานพัง — โยน error ต่อ และปลดกุญแจ (ไม่ติดค้างจนกดไม่ได้อีก)', threw && !busy.has('k'));

  ok('กุญแจ: short/over ใช้คู่ PO+รหัส (ไม่สนตัวพิมพ์ของรหัส) · buy ใช้เลขที่ของเสีย',
     startKey('over', { po: 'P1', code: 'a1' }) === startKey('over', { po: 'P1', code: 'A1' })
     && startKey('over', { po: 'P1', code: 'A1' }) !== startKey('short', { po: 'P1', code: 'A1' })
     && startKey('buy', { id: 'E9' }) === 'buy|E9');

  const E = 'TUE-H';
  const openOver = makeFollow({ kind: 'over', entity: E, po: 'P1', code: 'A1', part_no: 'PN', qty: 5 });
  const row = { po: 'P1', code: 'A1', pn: 'PN', over: 5, order: 10, recv: 15 };
  ok('openPairFor หาเรื่องที่เปิดอยู่ของคู่นี้เจอ', openPairFor([openOver], 'over', E, 'P1', 'a1') === openOver);
  ok('openPairFor ไม่นับเรื่องที่ปิดแล้ว · ยกเลิกแล้ว · นิติบุคคลอื่น · ชนิดอื่น',
     !openPairFor([{ ...openOver, done: true }, { ...openOver, voided: true }, { ...openOver, entity: 'TUE-U' },
                   { ...openOver, kind: 'short' }], 'over', E, 'P1', 'A1'));
  throws('ตั้งเรื่องคืนซ้ำคู่ที่เปิดอยู่ = โยน (ด่านที่สองถ้ากดซ้ำหลุดมา)',
         () => fromOverRow(row, { entity: E, follows: [openOver] }), 'เปิดอยู่แล้ว');
  ok('เรื่องเดิมปิดแล้ว ตั้งใหม่ได้', fromOverRow(row, { entity: E, follows: [{ ...openOver, done: true }] }).kind === 'over');
  ok('ไม่ส่ง follows มา = ไม่เช็ค (ของเดิมไม่พัง)', fromOverRow(row, { entity: E }).kind === 'over');
  const openShort = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'P1', code: 'A1', qty: 2 });
  throws('ตั้งเรื่อง short ซ้ำคู่ที่เปิดอยู่ = โยน',
         () => fromShortRow({ po: 'P1', code: 'A1', pn: 'PN', short: 2, order: 1, need: 3, have: 1 },
                            { entity: E, follows: [openShort] }), 'เปิดอยู่แล้ว');

  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('ปุ่มตั้งเรื่องทั้งสามแบบ กดไม่ได้ระหว่างบันทึก',
     // ซื้อ: ปุ่มทีละแถวเปลี่ยนเป็นปุ่มส่งใบขอสั่งซื้อ (16 พ.ย. 2026) — จางระหว่างส่งด้วย fbReqBusy
     ["isStarting('short', r)", "isStarting('over', r)", ':disabled="!entity || fbReqBusy'].every(x => html.includes(x)));
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('ทั้งสามทางเดินผ่าน startOnce และส่ง follows ให้ด่านที่สอง',
     // 5 = ตั้งเรื่อง short / over / buy + "ไม่ติดตาม" short / over · ปุ่ม "คืนแล้ว" ของการ์ดของเกินเอาออกแล้ว (15 พ.ย. 2026)
     (app.match(/await startOnce\(starting, startKey\('(short|over|buy)'/g) || []).length === 5
     && /fromShortRow\(row, \{[^}]*follows: shorts\.value/.test(app) && /fromOverRow\(row, \{[^}]*follows: shorts\.value/.test(app));
}

console.log('\n=== U. ซื้อทดแทนจาก BOM ของ PO — ติ๊กเลือกหลายรหัส (เจ้าของสั่ง 10 ต.ค. 2026) ===');
{
  const E = 'TUE-H';
  const base = { entity: E, po: 'PO-B1', part_no: 'PN-B', person: 'สมหญิง', date: '2026-10-10', at: '2026-10-10T03:00:00.000Z' };
  const a = buyFromBom({ ...base, note: 'แตก', picks: [{ code: 'a1', qty: 5, unit: 'MTR' }, { code: 'A2', qty: 2, unit: 'PCE' }] });
  ok('ติ๊ก 2 รหัส = เรื่องซื้อ 2 เรื่อง — PO ที่เสีย · P/N · หน่วย · หมายเหตุติดไป · ที่มา manual · รหัสตัวใหญ่',
     a.ok && a.recs.length === 2 && a.recs.every(r => r.kind === 'buy' && r.source === 'manual' && r.po === 'PO-B1'
       && r.part_no === 'PN-B' && r.note === 'แตก' && r.entity === E) && a.recs[0].code === 'A1' && a.recs[0].unit === 'MTR' && a.recs[0].qty === 5,
     JSON.stringify(a.errors));
  const b = buyFromBom({ ...base, picks: [{ code: 'A1', qty: 5 }, { code: 'A2', qty: null }] });
  ok('ติ๊กแล้วไม่ใส่จำนวน = ไม่เพิ่มสักเรื่อง บอกว่ารหัสไหน', !b.ok && b.recs.length === 0 && b.errors.some(e => e.code === 'A2'));
  ok('ไม่ได้ติ๊กเลย / ไม่มี PO = บอกทางออก', !buyFromBom({ ...base, picks: [] }).ok
     && /PO/.test(buyFromBom({ ...base, po: '', picks: [{ code: 'A1', qty: 1, unit: 'PCE' }] }).errors[0].why));
  throws('ไม่บอกนิติบุคคล = โยน (A3)', () => buyFromBom({ ...base, entity: '', picks: [{ code: 'A1', qty: 1, unit: 'PCE' }] }), 'A3');
  const openBuy = fromManualBuy({ entity: E, code: 'A1', qty: 3, po: 'PO-B1', part_no: 'PN-B' });
  const c = buyFromBom({ ...base, picks: [{ code: 'A1', qty: 1, unit: 'PCE' }, { code: 'A2', qty: 1, unit: 'PCE' }] }, [openBuy]);
  ok('รหัสที่มีเรื่องซื้อของ PO นี้เปิดอยู่ (ยังไม่ออกใบ) = เตือน ไม่บล็อก', c.ok && c.dup.join() === 'A1' && c.recs.length === 2);
  ok('เรื่องเดิมออกใบแล้ว / ปิดแล้ว / ยกเลิก / PO อื่น / นิติบุคคลอื่น ไม่นับว่าซ้ำ',
     ['pr_no', 'done', 'voided'].every(k => !buyFromBom({ ...base, picks: [{ code: 'A1', qty: 1, unit: 'PCE' }] },
        [{ ...openBuy, [k]: k === 'pr_no' ? '1.10.26 H' : true }]).dup.length)
     && !buyFromBom({ ...base, picks: [{ code: 'A1', qty: 1, unit: 'PCE' }] }, [{ ...openBuy, po: 'PO-X' }]).dup.length
     && !buyFromBom({ ...base, picks: [{ code: 'A1', qty: 1, unit: 'PCE' }] }, [{ ...openBuy, entity: 'TUE-U' }]).dup.length);
  /* ⚠️ ผู้เรียกคือ computed (fbmPlan) — โยน error ที่นั่น = Vue เรนเดอร์ล้ม จอหยุดอัปเดต
        ค่าพวกนี้ถึงมือพนักงานได้จริงจาก <input type="number"> (พิมพ์/วาง 1e999 ได้ตามสเปก HTML) */
  const guard = [
    ['จำนวนเป็น Infinity (พิมพ์ 1e999)', [{ code: 'A1', qty: Infinity }]],
    ['จำนวนเป็น -Infinity', [{ code: 'A1', qty: -Infinity }]],
    ['แถวที่ไม่มีรหัสวัตถุดิบ', [{ code: '', qty: 5 }]],
    ['รหัสเป็นช่องว่างล้วน', [{ code: '  ', qty: 5 }]],
  ];
  for (const [why, picks] of guard) {
    let r, thrown = '';
    try { r = buyFromBom({ ...base, picks }); } catch (err) { thrown = err.message; }
    ok(`${why} = คืน errors ไม่โยน (ผู้เรียกเป็น computed)`,
       !thrown && r && r.ok === false && r.recs.length === 0 && r.errors.length > 0, thrown);
  }
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: กาง BOM ของ P/N ให้ติ๊ก · ช่องจำนวนเปิดเมื่อติ๊ก · ปุ่มเพิ่มกันกดซ้ำ (startOnce)',
     html.includes('v-for="r in fbmRows"') && html.includes(':disabled="!fbm.pick[r.code]"')
     && /startOnce\(starting, 'buybom\|'/.test(app) && /activeBomRowsOf\(bom\.value, fbm\.part_no, same \? fbmHead\.value\.since : ''\)/.test(app));
}

console.log('\n=== U2. ซื้อทดแทน — รหัสนอกสูตร · ปุ่มบอกว่ากำลังเพิ่ม (เจ้าของสั่ง 10 ต.ค. 2026) ===');
{
  const base = { entity: 'TUE-H', po: 'PO-B1', part_no: 'PN-B', person: 'สมหญิง', date: '2026-10-10', at: '2026-10-10T03:00:00.000Z' };
  const a = buyFromBom({ ...base, picks: [{ code: 'A1', qty: 5, unit: 'MTR' }, { code: 'X9', qty: 2, unit: 'pce' }] });
  ok('ติ๊กจากสูตร + รหัสนอกสูตร = เรื่องซื้อครบทั้งสอง', a.ok && a.recs.map(r => r.code).join() === 'A1,X9');
  const d = buyFromBom({ ...base, picks: [{ code: 'A1', qty: 5, unit: 'MTR' }, { code: 'a1', qty: 1, unit: 'MTR' }] });
  ok('รหัสนอกสูตรซ้ำกับที่ติ๊กจากสูตร (หรือคีย์ซ้ำสองแถว) = ผิด ไม่เพิ่มสักเรื่อง', !d.ok && d.recs.length === 0 && /ซ้ำ/.test(d.errors[0].why));
  const u = buyFromBom({ ...base, picks: [{ code: 'X9', qty: 2, unit: '' }] });
  ok('รหัสนอกทะเบียนที่ไม่ได้ใส่หน่วย = ผิด บอกทางออก', !u.ok && /ใส่หน่วย/.test(u.errors[0].why));
  // ตารางสูตรไม่มีช่องหน่วยให้คีย์ ข้อความต้องบอกทางออกที่มีจริงด้วย (G3 · ผู้ตรวจ #129 ข้อ 1)
  ok('ข้อความ "ไม่มีหน่วย" บอกที่เติมหน่วยให้แถวที่มาจากสูตรด้วย', /ข้อมูลตั้งต้น → BOM/.test(u.errors[0].why));
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: แถวรหัสนอกสูตรใช้ codeSuggest · ชื่อ/หน่วยจากทะเบียน (matIndex) · พิมพ์เปลี่ยนรหัสล้างหน่วย',
     /fxSugList = computed[\s\S]{0,200}codeSuggest\(materials\.value/.test(app) && /fxMats = computed[\s\S]{0,120}matIndex/.test(app)
     && /function fxTyping\(i\) \{ const l = fbm\.extra\[i\]; if \(l\) l\.unit = ''/.test(app) && html.includes('v-for="(l, i) in fbm.extra"'));
  // แถว BOM ที่คีย์มือทีละแถวไม่บังคับหน่วย (makeManualRow) — ติ๊กแล้วต้องตั้งเรื่องได้เหมือนเดิม (ผู้ตรวจ #129 ข้อ 1)
  const reg = new Map([['A1', { material_code: 'A1', description: 'ของในทะเบียน', unit: 'MTR' }]]);
  const bomRow = makeManualRow({ pn: 'PN-B', code: 'A1', desc: '', usage: 2, by: 'สมหญิง' }, []);
  const fromBom = buyFromBom({ ...base, picks: activeBomRowsOf([bomRow], 'PN-B')
    .map(r => ({ code: normCode(r.code), qty: 4, unit: buyUnit((reg.get(normCode(r.code)) || {}).unit, r.unit) })) });
  ok('แถวจากสูตรที่หน่วยว่าง แต่ทะเบียนมีหน่วย = ตั้งเรื่องได้ · fbmRows ถอยไปเอาหน่วยจากทะเบียน (ผู้ตรวจ #129 ข้อ 1)',
     bomRow.unit === '' && fromBom.ok && fromBom.recs.length === 1 && fromBom.recs[0].unit === 'MTR'
     && /unit: buyUnit\(\(matIndex\.value\.get\(normCode\(r\.code\)\) \|\| \{\}\)\.unit, r\.unit\)/.test(app),
     JSON.stringify(fromBom.errors));
  ok('ปุ่มเพิ่มจางและบอก "กำลังเพิ่ม..." ระหว่างบันทึก (ผู้ตรวจ #128 ข้อ 3)',
     html.includes(':disabled="!fbmPlan || !fbmPlan.ok || fbmBusy"') && html.includes("กำลังเพิ่ม...")
     && /fbmBusy = computed\(\(\) => starting\.has\('buybom\|' \+ fbm\.po\)\)/.test(app));
}

console.log('\n=== V. short "มาแล้ว" = รับเข้าคลังด้วย (เจ้าของสั่ง 10 ต.ค. 2026) ===');
{
  const E = 'TUE-H';
  const sh = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H001', code: 'A1', part_no: 'PN1', qty: 8 });
  const at = '2026-10-10T03:00:00.000Z';
  const a = arriveShort(sh, { bom: NOBOM, person: 'สมชาย', device: 'PC-T', date: '2026-10-10', at });
  ok('เว้นยอด = ปิดทั้งเรื่อง + รับเข้า 8 · อ้าง PO ของเรื่อง · ล็อต = วันที่ · นิติบุคคลของเรื่อง · ผูกเลขที่ไว้',
     statusOf(a.rec) === 'done' && a.entry && a.entry.kind === 'receive' && a.entry.qty === 8 && a.entry.doc_ref === 'TM9269H001'
     && a.entry.doc_kind === 'po' && a.entry.part_no === 'PN1' && a.entry.lot === '2026-10-10' && a.entry.entity === E
     && a.entry.material_code === 'A1' && a.rec.receive_entry_id === a.entry.id && a.entry.person === 'สมชาย', JSON.stringify(a.entry));
  const b = arriveShort(sh, { bom: NOBOM, qty: 3, person: 'สมชาย', date: '2026-10-10', at });
  ok('ใส่ยอด 3 = มาบางส่วน รับเข้า 3 เหลือค้าง 5', statusOf(b.rec) === 'partial' && b.entry.qty === 3 && remainOf(b.rec) === 5);
  const b2 = arriveShort(b.rec, { bom: NOBOM, qty: 5, person: 'สมชาย', date: '2026-10-11', at: '2026-10-11T03:00:00.000Z' });
  ok('รอบสองรับที่เหลือ — ผูกเลขที่ต่อท้าย ไม่ทับของเดิม', statusOf(b2.rec) === 'done' && b2.entry.qty === 5
     && b2.rec.receive_entry_id === b.entry.id + ' ' + b2.entry.id);
  // 26 พ.ย. 2026: เจ้าของสั่งให้รับเข้าคลังทุกครั้ง — ส่ง receive: false มาก็ไม่มีผล
  const c0 = arriveShort(sh, { bom: NOBOM, receive: false, person: 'สมชาย', at });
  ok('ส่ง receive: false มา = ยังรับเข้าคลัง (ไม่มีทางปิดเรื่องอย่างเดียวแล้ว)', statusOf(c0.rec) === 'done' && c0.entry && c0.entry.qty === 8);
  // เรื่องเก่าที่ปิดไปแบบไม่รับเข้า (ก่อน 26 พ.ย. 2026) ยังเอากลับได้
  const c = { rec: closeFollow(sh, { by: 'สมชาย', at }) };
  // แถวที่แกะจากไฟล์ PO แล้วไม่บอกจำนวนมี qty 0 โดยการออกแบบ (makeFollow ไม่สร้างให้ จึงต่อเอง)
  const z = { ...makeFollow({ kind: 'short', type: 'รอส่ง', entity: E, po: 'TM9269H002', code: 'B1', qty: 1 }), qty: 0 };
  throws('เรื่องไม่ระบุจำนวน + เว้นยอด = โยน บอกให้ใส่ยอดที่มา (รับเข้าคลังทุกครั้ง)', () => arriveShort(z, { bom: NOBOM, person: 'สมชาย', at }), 'ใส่ยอดที่มา');
  const z2 = arriveShort(z, { bom: NOBOM, qty: 12, person: 'สมชาย', date: '2026-10-10', at });
  ok('เรื่องไม่ระบุจำนวน + ใส่ยอด 12 = ปิด + รับเข้า 12', statusOf(z2.rec) === 'done' && z2.entry && z2.entry.qty === 12);
  throws('รับเข้าแต่ไม่มีชื่อผู้บันทึก = โยน บอกทางออก', () => arriveShort(sh, { bom: NOBOM, at }), 'ผู้บันทึก');
  throws('เรื่องไม่มีนิติบุคคล = ไม่รับเข้าให้ (A3)', () => arriveShort({ ...sh, entity: '' }, { bom: NOBOM, person: 'ก', at }), 'A3');
  throws('ใช้กับเรื่องชนิดอื่นไม่ได้', () => arriveShort({ ...sh, kind: 'over' }, { bom: NOBOM, person: 'ก', at }), 'short');

  const r = reopenShort(b2.rec, [b.entry, b2.entry, { ...a.entry }], { by: 'หัวหน้า' });
  ok('เอากลับ = เปิดเรื่องใหม่ ล้างเลขที่ผูก · ยกเลิกรายการรับเข้าทั้งสองรอบแบบไม่ลบ (B1) · ไม่แตะรายการอื่น',
     statusOf(r.rec) === 'open' && r.rec.receive_entry_id === '' && r.voids.length === 2
     && r.voids.every(v => v.voided && v.void_by === 'หัวหน้า' && /short/.test(v.void_reason))
     && r.voids.map(v => v.id).sort().join() === [b.entry.id, b2.entry.id].sort().join());
  ok('รายการที่ยกเลิกไปแล้ว ไม่ยกเลิกซ้ำ', reopenShort(b2.rec, [{ ...b.entry, voided: true }, b2.entry], { by: 'ก' }).voids.length === 1);
  throws('มีรายการให้ยกเลิกแต่ไม่มีชื่อผู้บันทึก = โยน', () => reopenShort(b2.rec, [b.entry], {}), 'ผู้บันทึก');
  ok('เรื่องที่ปิดแบบไม่รับเข้า เอากลับได้โดยไม่ต้องมีชื่อ', reopenShort(c.rec, [], {}).voids.length === 0);
  // คีย์ย้อนวัน — ของมาเมื่อวานแต่เพิ่งกดวันนี้ (เจ้าของสั่ง 10 ต.ค. 2026)
  const nowIso = '2026-10-12T02:00:00.000Z';
  const bk = arriveShort(sh, { bom: NOBOM, person: 'สมชาย', date: '2026-10-11', at: '2026-10-11T02:00:00.000Z', now: nowIso });
  ok('วันที่ของมาย้อนหลัง = รายการรับเข้า/ล็อต/วันปิดเรื่องเป็นวันนั้น · updated_at ของเรื่องเป็นเวลาจริงตอนกด (D5)',
     bk.entry.lot === '2026-10-11' && bk.entry.at === '2026-10-11T02:00:00.000Z'
     && bk.rec.done_at === '2026-10-11T02:00:00.000Z' && bk.rec.updated_at === nowIso, JSON.stringify(bk.rec));
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: ช่อง "วันที่ของมา" ผูก fsDate และส่งเข้า arriveShort',
     /v-model="fsDate" type="date"/.test(fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8'))
     && /const day = fsDayNow\(\)/.test(app) && /return fsDate\.value \|\| t/.test(app));
  // จอเปิดค้างข้ามคืน (ผู้ตรวจ #130 รอบ 2 ข้อ 2)
  ok('ข้ามวัน + คนไม่ได้แก้ช่อง = เลื่อนเป็นวันนี้', rollDay('2026-10-10', '2026-10-10', '2026-10-11') === '2026-10-11');
  ok('ข้ามวัน + คนตั้งวันอื่นไว้เอง = คงไว้', rollDay('2026-10-08', '2026-10-10', '2026-10-11') === '2026-10-08');
  ok('จอ: เช็กข้ามวันตอนกด "มาแล้ว" และตอนเปิดหน้า short', /fsDateOn !== t\) \{ fsDate\.value = rollDay\(/.test(app)
     && /watch\(tab, k => \{ if \(k === 'fshort'\) fsDayNow\(\); \}\)/.test(app));
  ok('จอ: วันปิดเรื่องโชว์ตามวันที่ไทย ไม่สไลซ์ ISO แบบ UTC (ผู้ตรวจ #130 รอบ 2 ข้อ 3)',
     fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').includes("{{ localDate(r.s.done_at) }}") && !/done_at[^}]*\.slice\(0,\s*10\)/.test(fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8')));
  {
    // กดตี 5 ครึ่งเวลาไทย เลือกวันที่ 8 → ISO เป็นวันที่ 7 ตาม UTC แต่ต้องโชว์วันที่ 8
    const early = atFrom('2026-10-08', new Date(2026, 9, 10, 5, 30));
    ok('localDate ของวันปิดเรื่องได้วันที่ที่คนเลือก', localDate(early) === '2026-10-08');
  }
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ไม่มีช่องติ๊ก "รับเข้าคลังด้วย" แล้ว (26 พ.ย. 2026) · ช่องจำนวนทุกแถว (รวมเรื่องไม่ระบุจำนวน)',
     !html.includes('fsRecv') && !app.includes('fsRecv') && !html.includes('<input v-if="r.s.qty > 0" v-model="fsGot[r.s.id]"'));
  // ข้อความ A3 ต้องชี้ของที่มีอยู่จริงบนจอ — เดินถึงได้จริงเมื่อยังไม่เลือกนิติบุคคลที่หัวจอ
  // แล้วตารางเหลือแต่แถวกำพร้า (G3 · ผู้ตรวจ #130 รอบ 4 ข้อ 1)
  {
    let msg = '';
    try { arriveShort({ ...sh, entity: '' }, { bom: NOBOM, person: 'ก', at }); } catch (e) { msg = e.message; }
    const named = [...msg.matchAll(/"([^"]+)"/g)].map(m => m[1]);
    const ghost = named.filter(n => !html.includes(n));
    ok('ข้อความ A3 อ้างแต่ปุ่ม/การ์ดที่มีอยู่จริงใน index.html (G3)',
       named.length > 0 && ghost.length === 0, 'ไม่มีบนจอ: ' + ghost.join(' · ') + '  ← ' + msg);
    ok('ข้อความ A3 บอกทางออกครบ — ต้องเลือกนิติบุคคลที่หัวจอก่อน (G3)', /หัวจอ/.test(msg), msg);
  }
  /* คำเตือนยอดติดลบก่อนกด "เอากลับ" (A4 · ผู้ตรวจ #130 รอบ 6 ข้อ 1)
   * รายการรับเข้าของเรื่องเดียวเป็นรหัสเดียวกันทั้งหมด เทียบทีละใบกับยอดก้อนเดิมจะเตือนน้อยกว่าจริง */
  {
    const sh6 = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H003', code: 'C1', part_no: 'PN1', qty: 6 });
    const d1 = arriveShort(sh6, { bom: NOBOM, qty: 3, person: 'สมชาย', date: '2026-10-10', at });
    const d2 = arriveShort(d1.rec, { bom: NOBOM, qty: 3, person: 'สมชาย', date: '2026-10-10', at });
    const issued = makeEntry({ entity: E, kind: 'issue', material_code: 'C1', qty: 1,
      doc_kind: 'po', doc_ref: 'TM9269H003', at, person: 'สมชาย' });
    const led6 = [d1.entry, d2.entry, issued];
    const r6 = reopenShort(d2.rec, led6, { by: 'หัวหน้า' });
    ok('รับสองรอบ 3+3 เบิกออก 1 → ยอดก่อนเอากลับ 5', balanceOf(led6, E, 'C1') === 5, String(balanceOf(led6, E, 'C1')));
    const neg6 = negAfterVoids(led6, r6.voids);
    ok('เตือนติดลบ 1 คู่ และบอกเลขที่จะติดลบจริง = −1 (หักสะสม ไม่ใช่ทีละใบ)',
       r6.voids.length === 2 && neg6.length === 1 && neg6[0].after === -1
       && neg6[0].entity === E && neg6[0].material_code === 'C1', JSON.stringify(neg6));
    const after6 = balanceOf(led6.map(e => r6.voids.find(v => v.id === e.id) || e), E, 'C1');
    ok('เลขในคำเตือนตรงกับยอดคงคลังจริงหลังยกเลิกครบ', after6 === (neg6[0] || {}).after, String(after6));
    ok('คู่เดียวเตือนครั้งเดียว ไม่พิมพ์รหัสซ้ำตามจำนวนใบ',
       neg6.map(n => n.material_code).join(',') === 'C1');
    // ของยังอยู่ในคลังพอ = ไม่ต้องเตือน
    const got = makeEntry({ entity: E, kind: 'receive', material_code: 'C1', qty: 10,
      lot: '2026-10-01', doc_kind: 'po', doc_ref: 'TM9269H003', at, person: 'สมชาย' });
    ok('ยอดเหลือพอหักครบ = ไม่เตือน', negAfterVoids([...led6, got], r6.voids).length === 0);
    ok('ไม่มีรายการให้ยกเลิก = ไม่เตือน', negAfterVoids(led6, []).length === 0);
    // A2 — เลขในคำเตือนต้องปัดแล้ว ไม่ใช่ −0.30000000000000004
    const f1 = arriveShort(makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H004', code: 'D1', qty: 0.3 }),
      { bom: NOBOM, qty: 0.1, person: 'สมชาย', date: '2026-10-10', at });
    const f2 = arriveShort(f1.rec, { bom: NOBOM, qty: 0.2, person: 'สมชาย', date: '2026-10-10', at });
    const issued2 = makeEntry({ entity: E, kind: 'issue', material_code: 'D1', qty: 0.3,
      doc_kind: 'po', doc_ref: 'TM9269H004', at, person: 'สมชาย' });
    const rf = reopenShort(f2.rec, [f1.entry, f2.entry, issued2], { by: 'หัวหน้า' });
    const negF = negAfterVoids([f1.entry, f2.entry, issued2], rf.voids);
    ok('เลขในคำเตือนปัดทศนิยมแล้ว (A2)', negF.length === 1 && negF[0] && negF[0].after === -0.3, JSON.stringify(negF));
    // A3 — ยอดของนิติบุคคลอื่นห้ามปนเข้ามาคิด
    const otherLed = [...led6, makeEntry({ entity: 'OTHER', kind: 'receive', material_code: 'C1', qty: 999,
      lot: '2026-10-01', doc_kind: 'po', doc_ref: 'PO-X', at, person: 'ก' })];
    ok('ยอดนิติบุคคลอื่นไม่ปนเข้ามาคิดคำเตือน (A3)', (negAfterVoids(otherLed, r6.voids)[0] || {}).after === -1);
    ok('จอ: fsReopen ใช้ negAfterVoids และยังเป็นคำเตือน ไม่บล็อก (A4)',
       /const neg = negAfterVoids\(entries\.value, \[\.\.\.voids, \.\.\.fracs\]\)/.test(app) && /ติดลบเป็น \$\{n\.after\}/.test(app));
  }
}

console.log('\n=== W. ล้างเรื่องซ้ำที่ค้างอยู่ · over เอากลับได้ (เจ้าของสั่ง 10 ต.ค. 2026) ===');
{
  const E = 'TUE-H';
  const mk = (kind, po, code, qty, day, extra = {}) => ({ ...makeFollow({ kind, type: 'ขาด', entity: E, po, code, part_no: 'PN1',
    qty: qty || 1, by: 'ก', now: `2026-10-0${day}T03:00:00.000Z` }), ...(qty === 0 ? { qty: 0 } : {}), ...extra });
  const o1 = mk('over', 'TM9269H001', 'A1', 3, 1), o2 = mk('over', 'TM9269H001', 'A1', 3, 2), o3 = mk('over', 'TM9269H001', 'a1', 3, 3);
  const d1 = dupFollows([o3, o1, o2], { kind: 'over', entity: E });
  ok('over เปิดซ้ำยอดเท่ากัน = เก็บเรื่องที่ตั้งก่อน เสนอยกเลิกที่เหลือ (รหัสตัวพิมพ์เล็กนับเป็นคู่เดียวกัน)',
     d1.length === 2 && d1.every(d => d.twin.id === o1.id) && d1.map(d => d.row.id).sort().join() === [o2.id, o3.id].sort().join());
  const s1 = closeFollow(mk('short', 'TM9269H002', 'B1', 5, 1), { by: 'ก' }), s2 = mk('short', 'TM9269H002', 'B1', 5, 4);
  const d2 = dupFollows([s1, s2], { kind: 'short', entity: E });
  ok('short ตั้งซ้ำหลังปิดไปแล้ว ยอดเท่ากัน = เสนอยกเลิกเรื่องที่เปิดอยู่ (กฎเดียวกับ #123)',
     d2.length === 1 && d2[0].row.id === s2.id && /ที่ปิดแล้ว/.test(d2[0].why));
  {
    // over คืนครบแล้ว + over ใหม่ยอดเท่ากัน = ของเกินก้อนใหม่หลังรับเพิ่ม ไม่ใช่เรื่องซ้ำ (เจ้าของเคาะ 11 ต.ค. 2026)
    const od = closeFollow(mk('over', 'TM9269H010', 'K1', 2, 1), { by: 'ก' }), on = mk('over', 'TM9269H010', 'K1', 2, 4);
    const on2 = mk('over', 'TM9269H010', 'K1', 2, 5);
    ok('over: ซ้ำกับเรื่องที่ปิดแล้วไม่นับ · ซ้ำกับเรื่องที่ยังเปิดยังนับ',
       dupFollows([od, on], { kind: 'over', entity: E }).length === 0
       && dupFollows([od, on, on2], { kind: 'over', entity: E }).map(d => d.row.id).join() === on2.id);
  }
  ok('ยอดต่างจากเรื่องที่ปิด = ขาดเพิ่มจริง ไม่นับว่าซ้ำ',
     dupFollows([s1, mk('short', 'TM9269H002', 'B1', 7, 4)], { kind: 'short', entity: E }).length === 0);
  const p1 = closeFollow(mk('over', 'TM9269H003', 'C1', 4, 3), { qty: 1, by: 'ก' }), p0 = mk('over', 'TM9269H003', 'C1', 4, 1);
  const d3 = dupFollows([p0, p1], { kind: 'over', entity: E });
  ok('เรื่องที่มีความคืบหน้าถูกเก็บไว้เสมอ แม้ตั้งทีหลัง — เสนอยกเลิกเรื่องที่ยังไม่ได้ทำอะไร',
     d3.length === 1 && d3[0].row.id === p0.id && d3[0].twin.id === p1.id);
  const r1 = mk('over', 'TM9269H004', 'D1', 2, 1), r2 = mk('over', 'TM9269H004', 'D1', 2, 2, { return_entry_id: 'E-x' });
  ok('เรื่องที่ผูกรายการในสมุดแล้วไม่ถูกเสนอให้ยกเลิก', dupFollows([r1, r2], { kind: 'over', entity: E }).every(d => d.row.id !== r2.id));
  ok('นิติบุคคลอื่นไม่นับเป็นคู่เดียวกัน (A3) · ไม่มีนิติบุคคล = ไม่เสนออะไร',
     dupFollows([o1, { ...o2, entity: 'TUE-U' }], { kind: 'over', entity: E }).length === 0 && dupFollows([o1, o2], { kind: 'over', entity: '' }).length === 0);
  ok('เรื่องที่ยกเลิกไปแล้วไม่นับ', dupFollows([o1, { ...o2, voided: true }], { kind: 'over', entity: E }).length === 0);
  const z1 = mk('short', 'TM9269H005', 'E1', 0, 1), z2 = mk('short', 'TM9269H005', 'E1', 0, 2);
  ok('ยอด 0 เปิดซ้ำกัน = ซ้ำ · ยอด 0 ที่ปิดแล้วไม่ใช้เป็นคู่ซ้ำ',
     dupFollows([z1, z2], { kind: 'short', entity: E }).length === 1
     && dupFollows([closeFollow(z1, { by: 'ก' }), z2], { kind: 'short', entity: E }).length === 0);
  throws('ชนิด buy ไม่ได้', () => dupFollows([], { kind: 'buy', entity: E }), 'short');
  // ไฟล์ Delta อัปเดตใบแรกที่เจอ ซึ่งอาจเป็นใบที่ตั้งทีหลัง (ผู้ตรวจ #131 ข้อ 1)
  const ea = mk('short', 'TM9269H006', 'F1', 5, 1), eb = mk('short', 'TM9269H006', 'F1', 5, 2, { eta: '2026-10-20' });
  const de = dupFollows([ea, eb], { kind: 'short', entity: E });
  ok('ใบที่มี ETA ถูกเก็บไว้แม้ตั้งทีหลัง — เสนอยกเลิกใบเปล่า', de.length === 1 && de[0].row.id === ea.id && de[0].twin.id === eb.id);
  const ec = mk('short', 'TM9269H006', 'F1', 5, 2, { note: 'Delta แจ้ง 8 ต.ค.' });
  const du = dupFollows([ea, ec], { kind: 'short', entity: E });
  ok('ใบที่มีหมายเหตุจากไฟล์ Delta ถูกเก็บไว้ก่อนใบเปล่า',
     du.length === 1 && du[0].row.id === ea.id && du[0].twin.id === ec.id);
  /* ⚠️ markSynced เขียน updated_at ทับทุกแถวที่ส่งขึ้นสำเร็จ (D4 · core/sync.js)
   * ข้อมูลที่ใบนี้มาล้างซิงค์แล้วทั้งหมด → "updated_at ขยับ" ไม่ใช่ร่องรอยว่ามีใครเติมข้อมูล
   * และถ้าใช้เป็นเกณฑ์ สองเครื่องจะเสนอยกเลิกใบตรงข้ามกัน (ผู้ตรวจ #131 รอบ 3 ข้อ 1) */
  const es = { ...ea, updated_at: '2026-10-09T10:00:00.000Z' };
  const ds = dupFollows([es, eb], { kind: 'short', entity: E });
  ok('ใบเปล่าที่ซิงค์แล้ว (updated_at ถูกเขียนทับตาม D4) ไม่นับว่า "มีข้อมูลเพิ่ม" — ยังเก็บใบที่มี ETA',
     ds.length === 1 && ds[0].row.id === es.id && ds[0].twin.id === eb.id);
  const f1 = mk('short', 'TM9269H007', 'G1', 5, 1), f2 = mk('short', 'TM9269H007', 'G1', 5, 2);
  const pick = rows => { const d = dupFollows(rows, { kind: 'short', entity: E }); return d.length === 1 ? d[0].row.id : '?'; };
  ok('สองใบเปล่าที่ต่างกันแค่ว่าเครื่องไหนส่งขึ้นแล้ว = เสนอใบเดียวกันทุกเครื่อง (ใบที่ตั้งทีหลัง)',
     pick([f1, f2]) === f2.id && pick([{ ...f1, updated_at: '2026-10-09T10:00:00.000Z' }, f2]) === f2.id
     && pick([f1, { ...f2, updated_at: '2026-10-09T10:00:00.000Z' }]) === f2.id);
  {
    // created_at เสมอกันเป๊ะ (แถวเก่าที่ migrateFollow เติมให้ระดับวัน) — ผลต้องไม่ขึ้นกับลำดับในอาร์เรย์
    const day = '2026-10-03T00:00:00.000Z';
    const ta = { ...mk('over', 'TM9269H009', 'J1', 2, 3), id: 'F-aaa', created_at: day };
    const tb = { ...mk('over', 'TM9269H009', 'J1', 2, 3), id: 'F-bbb', created_at: day };
    const x1 = dupFollows([ta, tb], { kind: 'over', entity: E }), x2 = dupFollows([tb, ta], { kind: 'over', entity: E });
    ok('วันที่ตั้งเสมอกัน = ตัดสินด้วยเลขที่เรื่อง · สลับลำดับแล้วเสนอใบเดียวกันทุกเครื่อง (ผู้ตรวจ #131 รอบ 5)',
       x1.length === 1 && x2.length === 1 && x1[0].row.id === 'F-bbb' && x2[0].row.id === 'F-bbb');
  }
  ok('ความคืบหน้ายังชนะข้อมูลเพิ่มเสมอ', dupFollows([eb, closeFollow(ea, { qty: 1, by: 'ก' })], { kind: 'short', entity: E })
     .every(d => d.row.id === eb.id));
  /* ⚠️ แถวที่เกิดจากปุ่มตั้งเรื่องของหน้า short มีหมายเหตุประจำติดมาทุกใบ (fromShortRow)
   * นับหมายเหตุนั้นว่า "ข้อมูลเพิ่ม" = คู่ที่ซ้ำเสมอกันทั้งคู่ แล้วกฎนี้ไม่มีผลกับหน้า short เลย
   * fixture ที่ใช้ makeFollow ตรง ๆ ได้ note: '' ซึ่งไม่เหมือนของจริง (ผู้ตรวจ #131 รอบ 4 ข้อ 1) */
  const sr = { po: 'TM9269H008', code: 'H1', pn: 'PN1', short: 5, order: 10, need: 10, have: 5 };
  const g1 = fromShortRow(sr, { entity: E, person: 'ก', at: '2026-10-01T03:00:00.000Z', date: '2026-10-01' });
  const g2 = { ...fromShortRow(sr, { entity: E, person: 'ก', at: '2026-10-02T03:00:00.000Z', date: '2026-10-02' }),
               eta: '2026-10-20' };
  const dg = dupFollows([g1, g2], { kind: 'short', entity: E });
  ok('หมายเหตุที่ระบบใส่เองไม่นับว่ามีข้อมูลเพิ่ม — คู่ที่ตั้งจากปุ่มของหน้า short ยังเก็บใบที่มี ETA',
     dg.length === 1 && dg[0].row.id === g1.id && dg[0].twin.id === g2.id,
     JSON.stringify(dg.map(d => ({ voidEta: d.row.eta, keepEta: d.twin.eta }))));

  const at = '2026-10-05T03:00:00.000Z';
  const ra = sendbackEntry(o1, { qty: 3, person: 'ก', at, reason_code: 'over' }), rb = sendbackEntry(o2, { qty: 3, person: 'ก', at, reason_code: 'over' });
  const c1 = { ...closeFollow(o1, { by: 'ก' }), return_entry_id: ra.id }, c2 = { ...closeFollow(o2, { by: 'ก' }), return_entry_id: rb.id };
  const g = doubleReturns([c1, c2], [ra, rb], { entity: E });
  ok('คู่ที่คืนไปแล้วสองเรื่อง = ขึ้นให้ตรวจ พร้อมยอดคืนรวม', g.length === 1 && g[0].total === 6 && g[0].rows.length === 2);
  ok('รายการส่งคืนที่ยกเลิกไปแล้วไม่นับ', doubleReturns([c1, c2], [ra, { ...rb, voided: true }], { entity: E }).length === 0);

  const ra2 = sendbackEntry({ ...o1, done_qty: 0 }, { qty: 1, person: 'ก', at, reason_code: 'over' });
  const c1b = { ...c1, return_entry_id: ra.id + ' ' + ra2.id };
  const u = reopenOver(c1b, [ra, ra2, rb], { by: 'หัวหน้า' });
  ok('เอากลับ = เปิดเรื่องใหม่ ล้างเลขที่ผูก · ยกเลิกรายการส่งคืนทุกรอบแบบไม่ลบ (B1) · ไม่แตะรายการของเรื่องอื่น',
     statusOf(u.rec) === 'open' && u.rec.return_entry_id === '' && u.voids.length === 2
     && u.voids.every(v => v.voided && v.void_by === 'หัวหน้า' && /over/.test(v.void_reason))
     && !u.voids.some(v => v.id === rb.id));
  ok('รายการที่ยกเลิกไปแล้ว ไม่ยกเลิกซ้ำ', reopenOver(c1b, [{ ...ra, voided: true }, ra2], { by: 'ก' }).voids.length === 1);
  throws('มีรายการให้ยกเลิกแต่ไม่มีชื่อผู้บันทึก = โยน', () => reopenOver(c1b, [ra], {}), 'ผู้บันทึก');
  ok('เรื่องที่ไม่ได้ผูกรายการ เอากลับได้โดยไม่ต้องมีชื่อ', reopenOver(closeFollow(o3, { by: 'ก' }), [], {}).voids.length === 0);
  throws('ใช้กับ short ไม่ได้', () => reopenOver(s1, [], {}), 'over');
  throws('เรื่องที่ยกเลิกแล้ว เอากลับไม่ได้', () => reopenOver({ ...c1, voided: true }, [ra], { by: 'ก' }), 'ยกเลิก');

  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ปุ่มเอากลับของ over (ปิดแล้ว + บางส่วน) · ยกเลิกก่อนปิดเรื่องแบบเดียวกับ short',
     (html.match(/@click="foReopen\(r\.s\)"/g) || []).length === 2 && /reopenOver\(plain\(row\), entries\.value/.test(app)
     && /await db\.put\('entries', \[\.\.\.voids, \.\.\.fracs\]\)[\s\S]{0,300}await fsPut\(rec\)/.test(app));
  ok('จอ: การ์ดเรื่องซ้ำทั้งหน้า short และ over · ติ๊กไว้เป็นค่าตั้งต้น · ยกเลิกด้วย voidFollow ไม่ลบ',
     html.includes(`@click="dupVoid('short')"`) && html.includes(`@click="dupVoid('over')"`)
     && html.includes(':checked="!dupSkip[d.row.id]"') && /voidFollow\(plain\(d\.row\)/.test(app) && html.includes('v-if="foDoubleBad.length"')
     && !/d\.row\.eta/.test(html));
}

console.log('\n=== X. ซื้อทดแทน — หน่วยจากทะเบียนก่อน · หมายเหตุรายรหัส (เจ้าของสั่ง 10 ต.ค. 2026) ===');
{
  ok('หน่วย: ทะเบียนก่อน', buyUnit('MTR', 'ROLL') === 'MTR');
  ok('หน่วย: ทะเบียนว่าง = ใช้ของ BOM / ที่คีย์', buyUnit('', ' ROLL ') === 'ROLL' && buyUnit(undefined, '', 'pce') === 'pce');
  ok('หน่วย: ไม่มีที่ไหนเลย = ว่าง (ด่านไม่มีหน่วยของ buyFromBom จับต่อ)', buyUnit(null, '', undefined) === '');
  const base = { entity: 'TUE-H', po: 'PO-N1', part_no: 'PN-N', person: 'สมหญิง', date: '2026-10-10', at: '2026-10-10T03:00:00.000Z' };
  const r = buyFromBom({ ...base, note: 'ทั้งชุด', picks: [{ code: 'A1', qty: 2, unit: 'MTR', note: ' 5 Roll ' }, { code: 'B1', qty: 1, unit: 'pce', note: '' }] });
  ok('หมายเหตุรายรหัส ติดไปกับเรื่องของรหัสนั้น · แถวที่เว้นว่างใช้หมายเหตุของทั้งชุด',
     r.ok && r.recs[0].note === '5 Roll' && r.recs[1].note === 'ทั้งชุด', JSON.stringify(r.recs.map(x => x.note)));
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: แถวจากสูตรและแถวนอกสูตรใช้ buyUnit ทั้งคู่ · ส่ง note รายแถว',
     /unit: buyUnit\(m && m\.unit, l\.unit\), note: l\.note/.test(app) && /unit: r\.unit, note: fbm\.rnote\[r\.code\]/.test(app));
  ok('จอ: ช่องหมายเหตุทุกแถว (สูตร + นอกสูตร) · ไม่มีช่องหมายเหตุเดียวทั้ง PO แล้ว · บอกเมื่อหน่วย BOM ไม่ตรงทะเบียน',
     html.includes('v-model="fbm.rnote[r.code]"') && html.includes('v-model="l.note"') && !html.includes('v-model="fbm.note"')
     && html.includes('(BOM {{ r.bomUnit }})'));
  ok('จอ: เปลี่ยน PO / P/N / บันทึกแล้ว ล้างหมายเหตุรายแถวด้วย',
     /fbm\.pick = \{\}; fbm\.qty = \{\}; fbm\.rnote = \{\}; fbm\.extra = \[\]/.test(app) && html.includes('fbm.pick = {}; fbm.qty = {}; fbm.rnote = {}'));
}

console.log('\n=== Y. ซื้อทดแทน — กด "มาแล้ว" ปิดเรื่องอย่างเดียว ไม่รับเข้าคลัง (เจ้าของสั่ง 11 ต.ค. 2026) ===');
{
  const b = fromManualBuy({ entity: 'TUE-H', code: 'A1', qty: 10, unit: 'MTR', po: 'PO-Y1', person: 'ก', at: '2026-10-11T03:00:00.000Z' });
  const p1 = arriveBuy(b, { qty: 4, by: 'สมชาย' });
  ok('ใส่ยอด 4 = มาบางส่วน เหลือค้าง 6 · ไม่มีรายการรับเข้า', statusOf(p1) === 'partial' && remainOf(p1) === 6 && !p1.receive_entry_id && p1.done_by === 'สมชาย');
  const p2 = arriveBuy(p1, { by: 'สมชาย' });
  ok('เว้นยอด = มาครบที่เหลือ', statusOf(p2) === 'done' && p2.done_qty === 10);
  const bk = arriveBuy(b, { by: 'ก', doneAt: '2026-10-09T03:00:00.000Z' });
  ok('วันที่ของมาย้อนหลัง = done_at เป็นวันนั้น · updated_at เป็นเวลาจริง (D5)',
     bk.done_at === '2026-10-09T03:00:00.000Z' && bk.updated_at > '2026-10-10');
  throws('มาเกินยอดที่ค้าง = โยน', () => arriveBuy(p1, { qty: 7, by: 'ก' }), 'ไม่เกิน');
  throws('ไม่มีชื่อผู้บันทึก = โยน', () => arriveBuy(b, { qty: 1 }), 'ผู้บันทึก');
  throws('ใช้กับ short ไม่ได้', () => arriveBuy({ ...b, kind: 'short' }, { by: 'ก' }), 'ซื้อทดแทน');
  const r = reopenBuy(p2);
  ok('เอากลับ = เปิดเรื่องใหม่ ล้างยอดที่ปิด', statusOf(r) === 'open' && r.done_qty === 0);
  throws('เรื่องที่ผูกรายการรับเข้าแล้ว (ทางเดิม) เอากลับไม่ได้', () => reopenBuy({ ...p2, receive_entry_id: 'E-1' }), 'ไปรับของ');
  throws('เรื่องที่ยกเลิกแล้ว เอากลับไม่ได้', () => reopenBuy({ ...p2, voided: true }), 'ยกเลิก');
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ปุ่ม "มาแล้ว" + ช่องยอดแทน "ไปรับของ" · เอากลับเฉพาะเรื่องที่ไม่ได้ผูกรายการรับเข้า · ไม่ลงสมุด',
     html.includes('@click="fbClose(r.s)">มาแล้ว</button>') && !html.includes('@click="fbGo(r.s)"')
     && html.includes('v-if="!r.s.receive_entry_id"') && /async function fbClose[\s\S]{0,500}arriveBuy\(/.test(app)
     && !/async function fbClose[\s\S]{0,600}(makeEntry|db\.put\('entries')/.test(app));
  ok('จอ: ช่อง "วันที่ของมา" ผูก fbDate · ส่งเป็น doneAt · เลื่อนเป็นวันนี้เองเมื่อข้ามวัน',
     html.includes('v-model="fbDate" type="date"') && /doneAt: atFrom\(fbDayNow\(\)\)/.test(app)
     && /fbDateOn !== t\) \{ fbDate\.value = rollDay\(/.test(app) && /watch\(tab, k => \{ if \(k === 'fbuy'\) fbDayNow\(\); \}\)/.test(app));
}

console.log('\n=== Z. Short / Over รวมทุก PO ของรหัสเดียว (เจ้าของสั่ง 16 ต.ค. 2026) ===');
{
  const t = shortOverTotal([{ po: 'A', short: 0, over: 4 }, { po: 'B', short: 0, over: 2 }, { po: 'C', short: 1, over: 0 }]);
  ok('รวมยอดปัจจุบันของแต่ละ PO: Short 1 · Over 6 · 3 ใบ', t.short === 1 && t.over === 6 && t.pos === 3, JSON.stringify(t));
  const f = shortOverTotal([{ short: 0.1, over: 0.2 }, { short: 0.2, over: 0.1 }]);
  ok('ปัดทศนิยม (A2) — ไม่ได้ 0.30000000000000004', f.short === 0.3 && f.over === 0.3, JSON.stringify(f));
  // คอมเมนต์หัวของ codeShortOver ต้องติดกับตัวมันเอง ไม่ถูกฟังก์ชันอื่นแทรกกลาง (ผู้ตรวจ #137 ข้อ 3)
  ok('คอมเมนต์ของ codeShortOver อยู่ติดฟังก์ชัน',
     /ทุก PO ที่มีรหัสนี้ในสูตรและเริ่มรับแล้ว[^]*?\*\/\nexport function codeShortOver\(/.test(
       fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n'))
     && !/\*\/\n\/\*\*\n \* ยอด Short \/ Over รวมทุก PO/.test(fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n')));
  ok('ไม่มี PO = ศูนย์ทั้งคู่ · pos 0 (ผู้เรียกโชว์ "-")', JSON.stringify(shortOverTotal([])) === '{"short":0,"over":0,"pos":0}'
     && shortOverTotal(null).pos === 0);
}

console.log('\n=== Z. เรื่องจุกจิก Mat Follow up (เจ้าของสั่ง 19 ต.ค. 2026) ===');
{
  const E = 'TUE-H';
  const sh = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM9269H101', code: 'A1', qty: 4 });
  const at = '2026-10-19T03:00:00.000Z';
  // short ไม่มีเลข PO + ติ๊กรับเข้า — เดิมโยน "รับเข้า ต้องอ้างอิงเอกสาร" ไม่บอกทางออก
  throws('short ไม่มี PO = บอกว่าไม่มีเลข PO', () => arriveShort({ ...sh, po: '' }, { bom: NOBOM, person: 'ก', at }), 'ไม่มีเลข PO');
  const htmlZ = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const appZ = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  {
    let msg = '';
    try { arriveShort({ ...sh, po: '' }, { bom: NOBOM, person: 'ก', at }); } catch (e) { msg = e.message; }
    // G3 — ทางออกที่ข้อความบอกต้องเป็นปุ่มที่มีอยู่จริงบนจอ
    // ไม่ชี้ "เพิ่มเรื่องเอง" — เจ้าของจะเอาปุ่มนั้นออก (26 พ.ย. 2026)
    ok('ไม่มี PO: ข้อความชี้ปุ่ม "ยกเลิกเรื่อง" ที่มีอยู่จริงบนจอ (G3) · ไม่ชี้ "เพิ่มเรื่องเอง"',
       msg.includes('"ยกเลิกเรื่อง"') && !msg.includes('เพิ่มเรื่องเอง')
       && htmlZ.includes('>ยกเลิกเรื่อง</button>'), msg);
  }

  // เอากลับ — จดร่องรอยไว้ที่หมายเหตุ (ไม่เพิ่มช่องใหม่)
  const closed = closeFollow({ ...sh, note: 'ตามกับผู้ขาย' }, { by: 'สมชาย', at: '2026-10-18T03:00:00.000Z' });
  const re = reopenFollow(closed, { at, by: 'หัวหน้า' });
  ok('เอากลับ = หมายเหตุเดิมยังอยู่ + ต่อท้ายว่าใครเอากลับ และเดิมใครปิด',
     re.note.startsWith('ตามกับผู้ขาย · เอากลับ ') && re.note.includes('โดย หัวหน้า') && re.note.includes('เดิมปิด')
     && re.note.includes('โดย สมชาย') && re.done_by === '' && statusOf(re) === 'open', re.note);
  ok('เอากลับเรื่องที่ยังไม่เคยปิด = ไม่มีวงเล็บ "เดิมปิด"', !reopenFollow(sh, { at, by: 'ก' }).note.includes('เดิมปิด'));
  ok('ไม่บอกชื่อ = จดว่าไม่ระบุชื่อ ไม่เว้นว่าง', reopenFollow(closed, { at }).note.includes('โดย ไม่ระบุชื่อ'));
  ok('เอากลับ short ที่ไม่มีรายการรับเข้า = มีร่องรอยในหมายเหตุ', reopenShort(closed, [], { by: 'หัวหน้า', at }).rec.note.includes('โดย หัวหน้า'));
  const ov = closeFollow(makeFollow({ kind: 'over', entity: E, po: 'TM9269H102', code: 'B1', qty: 2, part_no: 'PN1' }), { by: 'สมชาย', at });
  ok('เอากลับ over ที่ไม่มีรายการส่งคืน = มีร่องรอยในหมายเหตุ', reopenOver(ov, [], { by: 'หัวหน้า', at }).rec.note.includes('โดย หัวหน้า'));
  const bu = arriveBuy(fromManualBuy({ entity: E, code: 'A1', qty: 3, unit: 'MTR', po: 'PO-Z1', person: 'ก', at }), { by: 'สมชาย' });
  ok('เอากลับเรื่องซื้อ = มีร่องรอยในหมายเหตุ', reopenBuy(bu, { by: 'หัวหน้า' }).note.includes('โดย หัวหน้า'));
  ok('จอ: เอากลับเรื่องซื้อส่งชื่อผู้บันทึก', /reopenBuy\(plain\(row\), \{ by: fsBy\.value \}\)/.test(appZ));

  // ตรวจคืนซ้ำ — กรองนิติบุคคลของรายการส่งคืนอีกชั้น
  const o1 = { ...makeFollow({ kind: 'over', entity: E, po: 'TM9269H103', code: 'C1', qty: 2, part_no: 'PN1' }), return_entry_id: 'SB-1' };
  const o2 = { ...makeFollow({ kind: 'over', entity: E, po: 'TM9269H103', code: 'C1', qty: 2, part_no: 'PN1' }), return_entry_id: 'SB-2' };
  const sbs = [{ id: 'SB-1', kind: 'sendback', qty: 2, entity: E }, { id: 'SB-2', kind: 'sendback', qty: 2, entity: E }];
  ok('คืนซ้ำสองเรื่องของนิติบุคคลเดียวกัน = ขึ้น', doubleReturns([o1, o2], sbs, { entity: E }).length === 1);
  ok('รายการส่งคืนของนิติบุคคลอื่น (เลขที่ชนกัน) = ไม่นับ (A3)',
     doubleReturns([o1, o2], [sbs[0], { ...sbs[1], entity: 'TUE-A' }], { entity: E }).length === 0);

  // ซื้อทดแทน — รหัสนอกสูตรที่ไม่มีในทะเบียน (พิมพ์ค้างครึ่งเดียว)
  const base = { entity: E, po: 'PO-Z2', part_no: 'PN-Z', person: 'ก', date: '2026-10-19', at };
  const h1 = buyFromBom({ ...base, picks: [{ code: '0910', qty: 2, unit: '', known: false }] });
  ok('รหัสนอกสูตรไม่มีในทะเบียน + ไม่มีหน่วย = บอกให้พิมพ์รหัสให้ครบก่อน', !h1.ok && /พิมพ์รหัสให้ครบ/.test(h1.errors[0].why), h1.errors[0].why);
  const h2 = buyFromBom({ ...base, picks: [{ code: '0910', qty: '', unit: 'PCE', known: false }] });
  ok('ไม่มีในทะเบียน + ไม่ใส่จำนวน = บอกด้วยว่ารหัสไม่มีในทะเบียน', !h2.ok && /ไม่มีในทะเบียน/.test(h2.errors[0].why));
  const h3 = buyFromBom({ ...base, picks: [{ code: 'A1', qty: 2, unit: '' }] });
  ok('แถวจากสูตร (ไม่บอก known) = ข้อความเดิม ชี้ไปเติมหน่วยที่ BOM / ทะเบียน', !h3.ok && /ข้อมูลตั้งต้น → BOM/.test(h3.errors[0].why));
  ok('จอ: แถวนอกสูตรบอกว่ามีในทะเบียนไหม', /note: l\.note, known: !!m \}/.test(appZ));

  // จอ
  // 26 พ.ย. 2026: รับเข้าคลังทุกครั้ง — ไม่มีกรณีปิดเรื่องแล้วไม่ได้รับเข้า · ข้อความแจ้งต้องบอกยอดที่รับเข้าเสมอ
  ok('จอ: กด "มาแล้ว" สำเร็จ = บอกยอดที่รับเข้าคลังทุกครั้ง', appZ.includes("const recv = ` · รับเข้าคลัง ${entry.qty} แล้ว`;")
     && !appZ.includes('ไม่ได้รับเข้าคลัง (ไม่ได้ใส่จำนวนที่มา)'));
  ok('จอ: ปุ่ม "มาแล้ว" จางระหว่างบันทึก', htmlZ.includes(`:disabled="starting.has('fsclose|' + r.s.id)"`));
  ok('จอ: เปลี่ยน P/N ล้างรหัสนอกสูตรด้วย', htmlZ.includes('fbm.rnote = {}; fbm.extra = []"'));
  ok('จอ: ตารางเรื่องซ้ำแสดงทีละ SHOW_MAX และยกเลิกเฉพาะที่แสดง',
     /dupShown = kind => dupLists\.value\[kind\]\.slice\(0, SHOW_MAX\)/.test(appZ) && /dupPicked = kind => dupShown\(kind\)/.test(appZ)
     && (htmlZ.match(/v-for="d in dupShown\('(short|over)'\)"/g) || []).length === 2 && !/v-for="d in dupLists\./.test(htmlZ));
  ok('ไม่มี import reopenFollow ค้างใน app.js', !/reopenFollow/.test(appZ));
}

console.log('\n=== Z2. ใบสั่งซื้อทดแทนไม่พิมพ์ร่องรอย "เอากลับ" ไปให้ผู้ขาย ===');
{
  const b = arriveBuy(fromManualBuy({ entity: 'TUE-H', code: 'A1', qty: 3, unit: 'MTR', po: 'PO-Z3', person: 'ก',
                                      note: 'ของเสียจากไลน์', at: '2026-10-23T03:00:00.000Z' }), { by: 'สมชาย' });
  const r = reopenBuy(b, { by: 'หัวหน้า' });
  const line = buyDocGroups([r])[0].lines[0];
  ok('เรื่องมีร่องรอยในหมายเหตุ แต่ REMARK ของใบเหลือแค่หมายเหตุเดิม',
     r.note.includes('เอากลับ') && line.note === 'ของเสียจากไลน์', JSON.stringify(line.note));
}

console.log('\n=== ST. short: ยกเลิกเรื่อง / ไม่ติดตาม (เจ้าของสั่ง 4 พ.ย. 2026) ===');
{
  const E = 'TUE-H', at = '2026-11-04T03:00:00.000Z';
  const calc = { po: 'TM0001H201', pn: 'PN1', code: '9100000201', order: 100, need: 200, have: 195, short: 5, why: '' };
  const sk = skipShort(calc, { entity: E, person: 'สมชาย', unit: 'PCE', date: '2026-11-04', at, why: 'ยอดน้อย' });
  ok('ไม่ติดตาม = เรื่อง short ที่ยกเลิกไว้ · จดยอดขาดตอนกด · เหตุผลขึ้นต้นด้วยคำคงที่',
     sk.kind === 'short' && sk.voided && sk.qty === 5 && sk.void_by === 'สมชาย' && sk.void_reason === SKIP_MARK + ' — ยอดน้อย'
     && stopMarkOf(sk) === 'skip', JSON.stringify(sk));
  throws('ไม่ติดตามแต่ไม่มีชื่อผู้บันทึก = โยน', () => skipShort(calc, { entity: E, at }), 'ผู้บันทึก');
  ok('ยอดขาดเท่าเดิม = ไม่ขึ้นในการ์ดอีก', shortPending([calc], [sk]).length === 0);
  ok('ยอดขาดลดลง = ไม่ขึ้น', shortPending([{ ...calc, short: 3 }], [sk]).length === 0);
  ok('ยอดขาดเพิ่มขึ้น (เช่น ยกเลิกรับเข้า 20) = กลับมาขึ้น', shortPending([{ ...calc, have: 175, short: 25 }], [sk]).length === 1);
  const dupVoided = { ...sk, void_reason: 'เรื่องซ้ำ — ยอดเท่ากัน' };
  ok('ยกเลิกแบบอื่น (เรื่องซ้ำ) ไม่นับว่าไม่ติดตาม', !stopMarkOf(dupVoided) && shortPending([calc], [dupVoided]).length === 1);

  const open = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H202', code: '9100000202', qty: 4, by: 'ก', now: at });
  const cx = cancelShort(open, { by: 'หัวหน้า', why: 'ยอดน้อย ไม่ติดตาม' });
  ok('ยกเลิกเรื่อง = ไม่ลบ · เหตุผลขึ้นต้นด้วยคำคงที่', cx.voided && cx.id === open.id && stopMarkOf(cx) === 'cancel'
     && cx.void_reason === CANCEL_MARK + ' — ยอดน้อย ไม่ติดตาม');
  // ต้องพิมพ์เหตุผลทุกครั้ง (เจ้าของสั่ง 25 พ.ย. 2026) — เคยเติมคำให้ก่อน แล้วพนักงานกดตกลงเลยไม่แก้
  throws('ยกเลิกเรื่องไม่ใส่เหตุผล = โยน', () => cancelShort(open, { by: 'ก' }), 'เหตุผล');
  throws('ยกเลิกเรื่องเหตุผลมีแต่ช่องว่าง = โยน', () => cancelShort(open, { by: 'ก', why: '   ' }), 'เหตุผล');
  // ปุ่มไม่ติดตามไม่ถามเหตุผลแล้ว (เจ้าของสั่ง 28 พ.ย. 2026 — มีไว้เคลียร์ยอดน้อยอย่างเดียว) ระบบจด "ยอดน้อย" ให้
  const skNo = skipShort(calc, { entity: E, person: 'ก', at });
  ok('ไม่ติดตาม short ไม่ต้องใส่เหตุผล · ระบบจด "ไม่ติดตาม — ยอดน้อย" · ยังจดยอดขาดตอนกด',
     SKIP_WHY === 'ยอดน้อย' && skNo.voided && skNo.void_reason === SKIP_MARK + ' — ' + SKIP_WHY
     && stopMarkOf(skNo) === 'skip' && stopWhy(skNo) === SKIP_WHY && skNo.qty === 5, JSON.stringify(skNo));
  // เจ้าของเลือกข้อ 2: มีตัวหนังสือไทย/อังกฤษ + ยาวอย่างน้อย 5 ตัวไม่นับช่องว่าง
  for (const w of ['-', '.', '---', '12345', '- - - - -', 'ก', 'ไม่', ' a b ']) {
    ok(`เหตุผล "${w}" ไม่ผ่าน`, stopWhyProblem(w) !== '', stopWhyProblem(w));
  }
  for (const w of ['ยอดน้อย', 'Delta ไม่ส่ง', 'short', '  ของหมด  ']) {
    ok(`เหตุผล "${w}" ผ่าน`, stopWhyProblem(w) === '', stopWhyProblem(w));
  }
  ok('ไม่ผ่านแล้วบอกสาเหตุ', stopWhyProblem('-').includes('ตัวหนังสือ') && stopWhyProblem('ไม่').includes(`${WHY_MIN} ตัวอักษร`));
  throws('ยกเลิกเรื่องเหตุผล "-" = โยน', () => cancelShort(open, { by: 'ก', why: '-' }), 'ตัวหนังสือ');
  ok('ไม่ติดตาม short: คำที่ส่งมาทาง why ไม่ถูกใช้ (ปุ่มนี้มีเหตุผลเดียว)',
     skipShort(calc, { entity: E, person: 'ก', at, why: '-' }).void_reason === SKIP_MARK + ' — ' + SKIP_WHY);
  // ยกเลิกเรื่องหน้าซื้อ — กฎเหตุผลเดียวกัน (เจ้าของสั่ง 26 พ.ย. 2026)
  throws('ยกเลิกเรื่องซื้อไม่ใส่เหตุผล = โยน', () => cancelBuy(bu, { by: 'ก' }), 'เหตุผล');
  throws('ยกเลิกเรื่องซื้อเหตุผล "-" = โยน', () => cancelBuy(bu, { by: 'ก', why: '-' }), 'ตัวหนังสือ');
  throws('ยกเลิกเรื่องซื้อเหตุผลสั้นเกิน = โยน', () => cancelBuy(bu, { by: 'ก', why: 'ซ้ำ' }), 'สั้นเกินไป');
  throws('cancelBuy ใช้กับ short ไม่ได้', () => cancelBuy(open, { by: 'ก', why: 'ตั้งผิดตัว' }), 'ซื้อทดแทน');
  { const bx = cancelBuy(bu, { by: 'หัวหน้า', why: '  ตั้งเรื่องซ้ำกับใบเดิม  ' });
    ok('ยกเลิกเรื่องซื้อ = ไม่ลบ · เก็บเหตุผลตามที่พิมพ์ (ตัดช่องว่างหัวท้าย) ไม่มีคำนำหน้าของปุ่ม short / over',
       bx.voided && bx.id === bu.id && bx.void_reason === 'ตั้งเรื่องซ้ำกับใบเดิม' && bx.void_by === 'หัวหน้า' && stopMarkOf(bx) === '',
       bx.void_reason); }
  throws('ยกเลิกเรื่องไม่มีชื่อ = โยน', () => cancelShort(open, {}), 'ผู้บันทึก');
  throws('ยกเลิกเรื่องที่ปิดแล้ว = โยน', () => cancelShort(closeFollow(open, { by: 'ก' }), { by: 'ก' }), 'ปิดไปแล้ว');
  throws('ยกเลิกซ้ำ = โยน', () => cancelShort(cx, { by: 'ก' }), 'ยกเลิกไปแล้ว');
  // แถว entity ว่างขึ้นในตาราง short ของทุกนิติบุคคล — ยกเลิกแล้วหายจากทุกจอ แต่ยังกดทับการ์ดคิดได้ และเอากลับไม่ได้
  throws('ยกเลิกเรื่องที่ยังไม่รู้นิติบุคคล = โยน', () => cancelShort({ ...open, entity: '' }, { by: 'ก' }), 'นิติบุคคล');
  ok('ยกเลิกเรื่องแล้ว คู่นั้นไม่ขึ้นในการ์ดคิดได้ (ยอดไม่มากกว่าเดิม)',
     shortPending([{ po: 'TM0001H202', code: '9100000202', short: 4 }], [cx]).length === 0);
  // ยกเลิกเรื่องที่ของมาบางส่วน = เพดานต้องเป็นยอดที่ยังค้างตอนกด ไม่ใช่ qty เต็ม
  // ไม่งั้นยกเลิกรายการรับเข้าแล้วของขาดโตกลับ แต่การ์ดไม่กลับมาขึ้น (ผู้ตรวจ #146 รอบ 4 ข้อ 1)
  const partGot = cancelShort({ ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H205',
                                code: '9100000205', qty: 10, by: 'ก', now: at }), done_qty: 4 }, { by: 'ก', why: 'ยอดน้อย' });
  const calc5 = { po: 'TM0001H205', code: '9100000205', short: 6 };
  ok('ยกเลิกเรื่องที่ของมาบางส่วน: ขาดเท่าตอนกด (6) = ไม่ขึ้น · ขาดโตกลับเป็น 10 (ยกเลิกรับเข้า) = กลับมาขึ้น',
     shortPending([calc5], [partGot]).length === 0 && shortPending([{ ...calc5, short: 10 }], [partGot]).length === 1);

  // การ์ด "ยกเลิก / ไม่ติดตามแล้ว"
  const other = { ...sk, id: 'X-OTHER', entity: 'TUE-A' };
  const list = stoppedShorts([sk, cx, dupVoided, other], { entity: E });
  ok('การ์ดรวมทั้งสองปุ่ม · เฉพาะนิติบุคคลนี้ (A3) · ไม่รวมยกเลิกแบบอื่น',
     list.length === 2 && list.every(x => x.s.entity === E) && list.map(x => x.mark).sort().join() === 'cancel,skip', JSON.stringify(list.map(x => x.mark)));
  ok('ไม่บอกนิติบุคคล = ว่าง', stoppedShorts([sk], {}).length === 0);
  // หยุด → กลับมา → หยุดอีก = การ์ดต้องเหลือรอบล่าสุดรอบเดียว ไม่งั้นกดรอบเก่าแล้วยอดที่รอบหลังรับเข้าคลัง
  // ไปแล้วถูกนับใหม่ = คงคลังเกินจริง (ผู้ตรวจ #146 รอบ 3 ข้อ 1)
  const c1 = { ...cancelShort(makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H204',
               code: '9100000204', qty: 10, by: 'ก', now: at }), { by: 'ก', why: 'ยอดน้อย' }),
               done_qty: 4, void_at: '2026-11-04T01:00:00.000Z' };
  const c2 = { ...c1, id: 'ST-2', qty: 6, done_qty: 1, void_at: '2026-11-04T05:00:00.000Z' };
  const card = stoppedShorts([c1, c2], { entity: E });
  ok('คู่เดียวกันหยุดไว้สองรอบ = การ์ดเหลือรอบล่าสุดรอบเดียว (กันกดรอบเก่าแล้วรับเข้าคลังเกิน)',
     card.length === 1 && card[0].s.id === 'ST-2' && restartShort(card[0].s, { by: 'ก' }).qty === 5,
     JSON.stringify(card.map(x => x.s.id)));
  ok('คู่ต่างกันที่หยุดไว้ยังขึ้นครบทุกคู่ (ไม่ถูกยุบรวม)',
     stoppedShorts([c1, c2, sk, cx], { entity: E }).length === 3);

  // กลับมาติดตาม
  // ⚠️ void_at ของ sk มาจากนาฬิกาจริง (voidFollow) · เวลาตายตัวจะกลายเป็น "ก่อนหยุด" เมื่อรันข้ามวัน แล้วเพดานไม่หมดอายุ
  //    (ตกตั้งแต่ 6 พ.ย. 2026) — ตั้งเวลากลับมาติดตามให้หลังเวลาหยุดเสมอ แบบที่เกิดในแอปจริง
  const back = restartShort(sk, { by: 'หัวหน้า', date: '2026-11-05', at: new Date(Date.parse(sk.void_at) + 3600e3).toISOString() });
  ok('กลับมาติดตาม = เรื่อง short ใหม่ ยอดเดิม · ของเดิมยังยกเลิก', back.id !== sk.id && !back.voided && back.qty === 5
     && back.po === sk.po && back.code === sk.code && back.entity === E && statusOf(back) === 'open');
  ok('กลับมาติดตามแล้ว หายจากการ์ด · คู่นั้นมีเรื่องเปิด (ไม่ขึ้นในการ์ดคิดได้)',
     stoppedShorts([sk, back], { entity: E }).length === 0 && shortPending([calc], [sk, back]).length === 0);
  throws('กลับมาติดตามซ้ำทั้งที่มีเรื่องเปิดอยู่ = โยน', () => restartShort(sk, { by: 'ก', follows: [back] }), 'เปิดอยู่แล้ว');
  // แผง "เพิ่มเรื่องเอง" ตัดแล้ว 9 ธ.ค. 2026 — ข้อความต้องชี้ปุ่ม/แท็บที่มีบนจอจริง (G3)
  throws('เรื่องไม่ระบุจำนวน = บอกทางออกที่มีบนจอ (ปุ่ม "ต้องตั้งเรื่อง")', () => restartShort({ ...cx, qty: 0 }, { by: 'ก' }), 'ต้องตั้งเรื่อง');
  {
    let msg = '';
    try { restartShort({ ...cx, qty: 0 }, { by: 'ก' }); } catch (e) { msg = e.message; }
    const htmlR = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
    const appR = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    const named = [...msg.matchAll(/"([^"]+)"/g)].map(m => m[1]);
    // ชื่อที่อ้าง = ปุ่มกรองของแท็บ short (FOLLOW_SEG) · ชื่อแท็บ (label ใน app.js) · หรือข้อความที่มีใน index.html
    const ghost = named.filter(n => !FOLLOW_SEG.short.some(x => x.label === n) && !appR.includes("label: '" + n + "'") && !htmlR.includes(n));
    ok('กลับมาติดตามไม่ได้: ไม่ชี้ "เพิ่มเรื่องเอง" · ชื่อที่อ้างมีอยู่จริงในจอ (G3)',
       !msg.includes('เพิ่มเรื่องเอง') && named.length > 0 && ghost.length === 0, msg);
  }
  // ของมาแล้วบางส่วน (รับเข้าคลังไปแล้ว) แล้วยกเลิก → กลับมาติดตามต้องถือแค่ยอดที่ยังค้าง
  // ไม่งั้นกด "มาแล้ว" ทั้งใบรอบสองจะรับเข้าคลังซ้ำยอดที่มาแล้ว (ผู้ตรวจ #146 รอบ 2 ข้อ 1)
  const half = closeFollow(makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H203',
                                        code: '9100000203', qty: 10, by: 'ก', now: at }), { qty: 4, by: 'ก' });
  const halfBack = restartShort(cancelShort(half, { by: 'ก', why: 'ยอดน้อย' }), { by: 'ก', at });
  ok('กลับมาติดตามเรื่องที่ของมาแล้วบางส่วน = ตั้งยอดเท่าที่ยังค้าง ไม่ใช่ยอดเต็ม (กันรับเข้าคลังเกิน)',
     halfBack.qty === 6 && remainOf(halfBack) === 6, JSON.stringify({ q: halfBack.qty, remain: remainOf(halfBack) }));
  throws('เรื่องที่ของมาครบแล้วแต่ยกเลิกไว้ = ไม่มียอดค้าง บอกทางออกที่มีบนจอ',
         () => restartShort({ ...cx, qty: 10, done_qty: 10 }, { by: 'ก' }), 'ไม่มียอดค้าง');
  throws('ใช้กับเรื่องที่ยกเลิกแบบอื่นไม่ได้', () => restartShort(dupVoided, { by: 'ก' }), 'ยกเลิก / ไม่ติดตาม');

  const appS = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlS = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ปุ่มยกเลิกเรื่องในตาราง short · ไม่ติดตามในการ์ดคิดได้ · การ์ดยกเลิก/ไม่ติดตาม · กลับมาติดตาม',
     htmlS.includes('@click="fsVoid(r.s)">ยกเลิกเรื่อง</button>') && htmlS.includes('@click="fsSkip(r)">ไม่ติดตาม</button>')
     && appS.includes('...stopCounts(fsStopped.value)') && htmlS.includes("<template v-if=\"isStopSeg(fsSeg)\">") && htmlS.includes('@click="fsRestart(x.s)">กลับมาติดตาม</button>')
     && /fsStopped = computed\(\(\) => stoppedShorts\(shorts\.value, \{ entity: entity\.value \}\)/.test(appS));
}

console.log('\n=== ST2. คู่เดียวกันหยุดสองรอบ — เพดานใช้รอบล่าสุด (ผู้ตรวจ #146 รอบ 6) ===');
{
  const E = 'TUE-H';
  const t = h => `2026-11-0${h}T03:00:00.000Z`;
  const r1 = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H501', code: '9100000501', qty: 10, by: 'ก', now: t(1) });
  const stop1 = { ...cancelShort(r1, { by: 'ก', why: 'ยอดน้อย' }), void_at: t(2) };                    // รอบ 1: ค้าง 10
  const r2 = { ...restartShort(stop1, { by: 'ก', at: t(3) }), created_at: t(3) };
  const got8 = closeFollow(r2, { qty: 8, by: 'ก' });                                     // มาแล้ว 8 → ค้าง 2
  const stop2 = { ...cancelShort(got8, { by: 'ก', why: 'ยอดน้อย' }), void_at: t(4) };                   // รอบ 2: ค้าง 2
  const all = [stop1, stop2];
  const pend = short => shortPending([{ po: 'TM0001H501', code: '9100000501', short }], all).length;
  ok('หยุดสองรอบ (10 แล้ว 2): ขาด 2 = ไม่ขึ้น · ขาด 3 / 6 / 10 = ขึ้น',
     pend(2) === 0 && pend(3) === 1 && pend(6) === 1 && pend(10) === 1, [2, 3, 6, 10].map(pend).join());
  ok('ลำดับในรายการไม่มีผล (รอบล่าสุดดูจากเวลายกเลิก)',
     shortPending([{ po: 'TM0001H501', code: '9100000501', short: 6 }], [stop2, stop1]).length === 1);
  ok('การ์ดกับตัวกรองใช้รอบเดียวกัน', stoppedShorts(all, { entity: E }).length === 1
     && remainOf(stoppedShorts(all, { entity: E })[0].s) === 2);
  ok('หยุดรอบเดียวยังได้ผลเดิม', shortPending([{ po: 'TM0001H501', code: '9100000501', short: 10 }], [stop1]).length === 0
     && shortPending([{ po: 'TM0001H501', code: '9100000501', short: 10.1 }], [stop1]).length === 1);
}

console.log('\n=== ST3. หยุดแล้วกลับมาทำต่อ = เพดานเก่าหมดอายุ (ผู้ตรวจ #146 รอบ 7) ===');
{
  const E = 'TUE-H';
  const t = h => `2026-11-0${h}T03:00:00.000Z`;
  const P = 'TM0001H601', C = '9100000601';
  const pend = (short, all) => shortPending([{ po: P, code: C, short }], all).length;
  // เส้นที่ 1: ยกเลิกตอนค้าง 10 → กลับมาติดตาม → มาครบ → ปิด
  const r1 = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: P, code: C, qty: 10, by: 'ก', now: t(1) });
  const stop1 = { ...cancelShort(r1, { by: 'ก', why: 'ยอดน้อย' }), void_at: t(2) };
  const back = { ...restartShort(stop1, { by: 'ก', at: t(3) }), created_at: t(3) };
  const closed = closeFollow(back, { by: 'ก' });
  ok('กลับมาติดตามแล้วปิดเรื่อง → ของขาดใหม่ 5 = ขึ้น · 10 (เท่าเรื่องที่ปิด) = ไม่ขึ้นตามกฎเดิม',
     pend(5, [stop1, closed]) === 1 && pend(10, [stop1, closed]) === 0);
  // เส้นที่ 2: ไม่ติดตามตอนขาด 8 → ตั้งเรื่องเอง → ปิด
  const sk = { ...skipShort({ po: P, code: C, pn: 'PN', short: 8, order: 1, need: 8, have: 0, why: '' },
                              { entity: E, person: 'ก', at: t(1), why: 'ยอดน้อย' }), void_at: t(2) };
  const own = closeFollow({ ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: P, code: C, qty: 8, by: 'ก', now: t(4) }), created_at: t(4) }, { by: 'ก' });
  ok('ไม่ติดตามแล้วไปตั้งเรื่องเองจนปิด → ของขาดใหม่ 4 = ขึ้น', pend(4, [sk, own]) === 1);
  // ไม่มีเรื่องตั้งทีหลัง = ผลเดิม
  ok('ไม่มีเรื่องตั้งหลังยกเลิก = เพดานยังอยู่', pend(10, [stop1]) === 0 && pend(4, [sk]) === 0);
  const older = closeFollow({ ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: P, code: C, qty: 3, by: 'ก', now: t(1) }), created_at: '2026-10-01T03:00:00.000Z' }, { by: 'ก' });
  ok('เรื่องที่ตั้งก่อนเวลายกเลิก ไม่ทำให้เพดานหมดอายุ', pend(8, [sk, older]) === 0);
}

console.log('\n=== ST4. เตือนก่อนยกเลิกเรื่อง เมื่อยอดค้างไม่ตรงกับที่ระบบคิดได้ (เจ้าของเลือกแบบ ก) ===');
{
  const r = makeFollow({ kind: 'short', type: 'ขาด', entity: 'TUE-H', po: 'TM0001H701', code: '9100000701', qty: 10, by: 'ก' });
  const w = cancelShortWarn(r, 2);
  ok('ค้าง 10 · คิดได้ 2 = เตือน บอกเพดาน และบอกให้กด "มาแล้ว" ก่อน',
     w.includes('ค้าง 10') && w.includes('ขาดจริง 2') && w.includes('เกิน 10') && w.includes('กด "มาแล้ว"'), w);
  ok('ค้าง 10 · คิดได้ 12 = เตือน แต่ไม่ชวนกดมาแล้ว', cancelShortWarn(r, 12) !== '' && !cancelShortWarn(r, 12).includes('กด "มาแล้ว"'));
  ok('ตรงกัน = ไม่เตือน · คิดไม่ได้ = ไม่เตือน', cancelShortWarn(r, 10) === '' && cancelShortWarn(r, 10.0001) === ''
     && cancelShortWarn(r, null) === '' && cancelShortWarn(r, undefined) === '');
  ok('ใช้ยอดค้าง (มาแล้วบางส่วน) ไม่ใช่ยอดเต็ม', cancelShortWarn(closeFollow(r, { qty: 8, by: 'ก' }), 2) === '');
  ok('ระบบคิดได้ว่ารับครบ (0) = บอกให้กดมาแล้วปิดเรื่อง ไม่ชวนไปยกเลิก',
     cancelShortWarn(r, 0).includes('ไม่ต้องยกเลิก') && !cancelShortWarn(r, 0).includes('แล้วค่อยยกเลิก'));
  const appW = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlW = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: เตือนก่อนถามเหตุผล · กันกดซ้ำ · ปุ่มจาง',
     /cancelShortWarn\(row, fsCheck\(row\)\.calc\)[\s\S]{0,120}confirm\(/.test(appW) && /startOnce\(starting, 'fsvoid\|' \+ row\.id/.test(appW)
     && htmlW.includes(`:disabled="starting.has('fsvoid|' + r.s.id)"`));
}

console.log('\n=== SP. ความเร็วหน้า over / short — ดัชนีให้ผลเท่าของเดิม (เจ้าของแจ้ง 4 พ.ย. 2026) ===');
{
  const { poHeader, poHeaderIndex } = await import('../v2/master/po-kit.js');
  const { bomIndex } = await import('../v2/master/bom.js');
  // รายการ PO สมมติ: เลขซ้ำหลายวัน · วันเท่ากัน · เว้นวรรค · ตัวเลข · ไม่มีวันที่ · แถวว่าง
  const pos = [
    { po: 'TM0001H001', pn: 'PN-A', qty: 10, date: '2026-10-01' },
    { po: 'TM0001H001', pn: 'PN-B', qty: 12, date: '2026-10-03' },
    { po: 'TM0001H001', pn: 'PN-C', qty: 14, date: '2026-10-02' },
    { po: ' TM0001H002 ', pn: 'PN-D', qty: 5, date: '2026-10-05' },
    { po: 'TM0001H003', pn: 'PN-E', qty: 1, date: '2026-10-05' },
    { po: 'TM0001H003', pn: 'PN-F', qty: 2, date: '2026-10-05' },
    { po: 'TM0001H004', pn: 'PN-G', qty: 'x' },
    null, { po: '', pn: 'PN-H', qty: 1 }
  ];
  const look = poHeaderIndex(pos);
  const keys = ['TM0001H001', 'TM0001H002', ' TM0001H002', 'TM0001H003', 'TM0001H004', 'TM0001H009', '', null, undefined];
  ok('poHeaderIndex = poHeader ทุกกรณี (ซ้ำ · วันเท่ากัน · เว้นวรรค · ไม่มีวันที่ · ไม่มีใบ)',
     keys.every(k => JSON.stringify(look(k)) === JSON.stringify(poHeader(pos, k))),
     JSON.stringify(keys.map(k => [k, look(k), poHeader(pos, k)])));
  const bom = [
    { pn: 'PN-A', code: '9100000101', usage: 0.5 }, { pn: 'PN-A', code: ' 9100000101 ', usage: 9 },
    { pn: 'PN-A', code: '9100000102', usage: '2' }, { pn: 'PN-A', code: '9100000103', usage: 1, deleted: true },
    { pn: 1234, code: '9100000104', usage: 3 }, { pn: 'PN-B', code: '9100000105', usage: 'abc' }
  ];
  const ix = bomIndex(bom);
  const oldUse = (pn, code) => { const hit = activeBomRowsOf(bom, pn).find(r => normCode(r.code) === normCode(code)); return hit ? Number(hit.usage) || 0 : null; };
  const q = [['PN-A', '9100000101'], ['PN-A', '9100000102'], ['PN-A', '9100000103'], ['1234', '9100000104'], [1234, '9100000104'], ['PN-B', '9100000105'], ['PN-Z', '9100000101']];
  ok('bomIndex.usageOf = การค้นแบบเดิม (แถวแรกที่ตรง · ตัวเลข · ข้ามแถวที่ลบ · P/N ตัวเลข)',
     q.every(([p, c]) => ix.usageOf(p, c) === oldUse(p, c)), JSON.stringify(q.map(([p, c]) => [ix.usageOf(p, c), oldUse(p, c)])));
  ok('bomIndex.rowsOf = activeBomRowsOf (ลำดับเดิม)', ['PN-A', 'PN-B', 1234, 'PN-Z'].every(p => JSON.stringify(ix.rowsOf(p)) === JSON.stringify(activeBomRowsOf(bom, p))));

  // overAll ไม่มีเพดาน แล้วกรอง = overAll เพดานเดิม · ทั้งแบบดัชนีและแบบเดิมได้ผลเท่ากัน
  const E = 'TUE-H';
  const ents = [];
  for (const [po, code, qty] of [['TM0001H001', '9100000105', 30], ['TM0001H001', '9100000106', 12.4], ['TM0001H002', '9100000107', 5.3],
                                 ['TM0001H003', '9100000108', 1], ['TM0001H009', '9100000109', 4], ['TM0001H004', '9100000110', 2]]) {
    ents.push(makeEntry({ entity: E, kind: 'receive', material_code: code, qty, lot: 'L', doc_kind: 'po', doc_ref: po, person: 'ก' }));
  }
  const bom2 = [{ pn: 'PN-B', code: '9100000105', usage: 2 }, { pn: 'PN-B', code: '9100000106', usage: 1 }, { pn: 'PN-D', code: '9100000107', usage: 1 },
                { pn: 'PN-F', code: '9100000108', usage: 0.5 }];
  const ix2 = bomIndex(bom2);
  const oldUse2 = (pn, code) => { const hit = activeBomRowsOf(bom2, pn).find(r => normCode(r.code) === normCode(code)); return hit ? Number(hit.usage) || 0 : null; };
  const before = overAll(ents, E, { headerOf: po => poHeader(pos, po), usageOf: oldUse2 });
  const all0 = overAll(ents, E, { headerOf: poHeaderIndex(pos), usageOf: ix2.usageOf, min: 0 });
  ok('ของเกิน: ดัชนี + ไม่มีเพดานแล้วกรอง OVER_MIN = แบบเดิมเป๊ะ (รวมแถวที่คิดไม่ได้)',
     JSON.stringify(all0.filter(r => r.why || r.over >= OVER_MIN)) === JSON.stringify(before) && before.some(r => r.why),
     JSON.stringify({ before, all0 }));
  ok('ใบตัดยอด: ไม่มีเพดาน = แบบเดิมที่ส่ง min: 0',
     JSON.stringify(all0) === JSON.stringify(overAll(ents, E, { headerOf: po => poHeader(pos, po), usageOf: oldUse2, min: 0 })));
}

console.log('\n=== SP2. ความเร็ว — การ์ดยังรับไม่ครบตาม BOM และ Short / Over บนการ์ด ผ่านดัชนี = ของเดิม (ผู้ตรวจ #145 ข้อสังเกต 4) ===');
{
  const { poHeader, poHeaderIndex } = await import('../v2/master/po-kit.js');
  const { bomIndex } = await import('../v2/master/bom.js');
  // ข้อมูลสุ่มแบบกำหนดเมล็ด — ผลเหมือนเดิมทุกรอบที่รัน
  let seed = 20261104;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const E = 'TUE-H', CODES = ['9100000401', '9100000402', '9100000403', '9100000404', '9100000405'];
  const pos = [], bom = [], ents = [];
  for (let i = 0; i < 40; i++) {
    const po = 'TM0001H' + String(400 + rnd(25)).padStart(3, '0');             // เลข PO ซ้ำได้
    pos.push({ po: rnd(5) ? po : ' ' + po + ' ', pn: rnd(9) ? 'PN' + rnd(6) : '', qty: rnd(7) ? 1 + rnd(20) : 0,
               date: '2026-10-' + String(1 + rnd(4)).padStart(2, '0') });          // วันเท่ากันได้
  }
  for (let i = 0; i < 6; i++) for (const c of CODES) bom.push({ pn: 'PN' + i, code: c, usage: 1 + (i % 3) });   // ทุกสูตรมีครบทุกรหัส
  for (let i = 0; i < 60; i++) {
    bom.push({ pn: rnd(8) ? 'PN' + rnd(6) : 3, code: (rnd(6) ? '' : ' ') + CODES[rnd(CODES.length)], usage: rnd(5) ? (1 + rnd(4)) / 2 : 'x',
               deleted: !rnd(10) });                                                // รหัสซ้ำในสูตร · แถวที่ลบ · usage ไม่ใช่ตัวเลข
  }
  for (let i = 0; i < 400; i++) {
    const kind = ['receive', 'receive', 'receive', 'sendback', 'issue'][rnd(5)];
    // แถวสมุดแบบย่อ — สองฟังก์ชันนี้อ่านแค่ entity / kind / รหัส / ยอด / PO / voided
    const e = { id: 'SP2-' + i, entity: rnd(12) ? E : 'TUE-A', kind, material_code: CODES[rnd(CODES.length)], qty: 1 + rnd(15),
                doc_kind: 'po', doc_ref: 'TM0001H' + String(400 + rnd(28)).padStart(3, '0'), voided: false };
    ents.push(rnd(15) ? e : { ...e, voided: true });
  }
  const ix = bomIndex(bom), head = poHeaderIndex(pos);
  const oldHead = po => poHeader(pos, po);
  const oldRows = pn => activeBomRowsOf(bom, pn);
  const oldUse = (pn, code) => { const hit = activeBomRowsOf(bom, pn).find(r => normCode(r.code) === normCode(code)); return hit ? Number(hit.usage) || 0 : null; };
  for (const all of [true, false]) {
    const a = shortAll(ents, E, { headerOf: oldHead, bomRowsOf: oldRows, all });
    const b = shortAll(ents, E, { headerOf: head, bomRowsOf: ix.rowsOf, all });
    const real = a.filter(r => !r.why).length;   // ต้องมีแถวที่คิดยอดได้จริง ไม่ใช่มีแต่แถวที่คิดไม่ได้
    ok(`shortAll (all: ${all}) ผ่านดัชนี = ของเดิม · ${a.length} แถว (คิดยอดได้ ${real})`, real > 0 && JSON.stringify(a) === JSON.stringify(b));
  }
  let same = 0, rowsN = 0;
  for (const code of CODES) {
    const rows = ents.filter(e => e.entity === E && !e.voided && e.material_code === code);
    rowsN += rows.length;
    const a = cardShortOver(rows, { headerOf: oldHead, usageOf: oldUse });
    const b = cardShortOver(rows, { headerOf: head, usageOf: ix.usageOf });
    if (JSON.stringify(a) === JSON.stringify(b)) same++;
  }
  ok(`cardShortOver (Short / Over บนการ์ด) ผ่านดัชนี = ของเดิม ทุกรหัส · ${rowsN} บรรทัด`, same === CODES.length && rowsN > 0);
  const appSP = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: การ์ดยังรับไม่ครบตาม BOM และ Short / Over บนการ์ด ใช้ดัชนีจริง',
     /shortAll\(entries\.value, entity\.value, \{ headerOf: poIdx\.value,\s+bomRowsOf: bomIdx\.value\.rowsOf, all: true, tolOf: fracTolAt \}\)/.test(appSP)
     && /cardShortOver\(rows, \{ headerOf: poIdx\.value, usageOf: bomUsageOf \}\)/.test(appSP));
}

console.log('\n=== Z3. ทางเดิม "ไปรับของ" ถูกถอดแล้ว (ผู้ตรวจ #133 ข้อ 1 · เจ้าของเคาะ 19 ต.ค. 2026) ===');
{
  const appX = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlX = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('ไม่เหลือชื่อของทางเดิมในจอ', !/\b(fbGo|buyWaits|cancelBuyWaits|keepBuyLine|linkBuy|linkReceive)\b/.test(appX + htmlX));
  // ครอบไฟล์ logic ด้วย — เอา linkReceive กลับเข้า follow.js อย่างเดียว เทสต้องแดง (ผู้ตรวจ #144 ข้อสังเกต 2)
  const followX = fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8');
  ok('ไม่เหลือ linkReceive ในไฟล์ logic · ไม่มีใคร export ชื่อนี้', !/\blinkReceive\b/.test(followX)
     && !('linkReceive' in await import('../v2/master/follow.js')));
  ok('บันทึกรับเข้าขึ้นข้อความยืนยันเหมือนเดิม', appX.includes('flash(`บันทึกรับเข้า ${posted.length} รายการ · ${where}`);'));
}

console.log('\n=== OR. over: คืนแล้วกดทีเดียว (เจ้าของสั่ง 5 พ.ย. 2026) ===');
{
  const E = 'TUE-H', at = '2026-11-05T03:00:00.000Z';
  const ov = makeFollow({ kind: 'over', entity: E, po: 'TM0001H902', code: '9100000902', part_no: 'PN', qty: 6 });
  const all = returnOver(ov, { person: 'สมชาย', device: 'PC', at });
  ok('เว้นยอด = คืนที่ค้างทั้งหมด · เรื่องปิด · รายการส่งคืนอ้าง PO · เหตุผล over · นิติบุคคลของเรื่อง',
     all.entry.kind === 'sendback' && all.entry.qty === 6 && all.entry.doc_ref === 'TM0001H902' && all.entry.reason_code === 'over'
     && all.entry.entity === E && statusOf(all.rec) === 'done' && all.rec.done_by === 'สมชาย' && all.rec.return_entry_id === all.entry.id);
  const part = returnOver(ov, { qty: 2, person: 'สมชาย', at });
  ok('ใส่ยอด 2 = คืนบางส่วน เรื่องยังค้าง 4', part.entry.qty === 2 && statusOf(part.rec) === 'partial' && remainOf(part.rec) === 4);
  ok('ยอดจากช่องเป็นข้อความ "2" ก็ได้', returnOver(ov, { qty: '2', person: 'ก', at }).entry.qty === 2);
  throws('ไม่มีชื่อผู้บันทึก = โยน', () => returnOver(ov, { at }), 'ผู้บันทึก');
  throws('คืนเกินยอดที่ค้าง = โยน', () => returnOver(ov, { qty: 7, person: 'ก', at }), 'ไม่เกิน');
  throws('ยอดศูนย์ = โยน', () => returnOver(ov, { qty: 0, person: 'ก', at }), 'มากกว่าศูนย์');
  ok('เอากลับได้เหมือนเดิม (ยกเลิกรายการส่งคืนที่ผูกไว้)', reopenOver(all.rec, [all.entry], { by: 'หัวหน้า' }).voids.length === 1);

  ok('เตือน: ยอดติดลบ', /ติดลบเป็น -1/.test(returnOverWarn({ after: -1 })));
  ok('เตือน: ใบยังรับไม่ครบตามสูตร', /ไม่ครบตามสูตรอีก 1 รหัส/.test(returnOverWarn({ after: 3, short: [{ code: 'X1', miss: 2 }] })));
  ok('เตือน: เทียบไม่ได้ ต้องบอก ไม่ใช่เงียบ', /เทียบไม่ได้/.test(returnOverWarn({ after: 3, shortWhy: 'ยังไม่รู้ P/N ของใบนี้' })));
  ok('ไม่มีปัญหา = ไม่เตือน', returnOverWarn({ after: 0, short: [], shortWhy: '' }) === '');

  const appR = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlR = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  // 27 พ.ย. 2026: ช่องยอด + ช่องวันที่คืนย้ายเข้าหน้าต่างคืนของ — ช่องวันที่มีที่เดียว
  ok('จอ: ตาราง over ไม่มีช่องยอดในแถวแล้ว · ช่องวันที่คืนอยู่ในหน้าต่างคืนของที่เดียว',
     !htmlR.includes('foGot') && (htmlR.match(/v-model="rt\.date" type="date"/g) || []).length === 1
     && !htmlR.includes('v-model="foDate"'));
  {
    // เจ้าของสั่ง 15 พ.ย. 2026: ของเกินที่ยังไม่ตั้งเรื่อง ต้องตั้งเรื่องก่อน ห้ามคืนข้ามขั้น
    // 21 พ.ย. 2026: การ์ดนี้กลายเป็นปุ่มกรอง "ต้องตั้งเรื่อง" ในตารางจัดกลุ่มราย PO
    const iNew = htmlR.indexOf("<template v-if=\"foSeg === 'new'\">");
    const card = iNew < 0 ? '' : htmlR.slice(iNew, htmlR.indexOf("<template v-if=\"foSeg === 'open'\">", iNew));
    ok('จอ: การ์ดของเกินที่ยังไม่ตั้งเรื่อง ไม่มีปุ่มคืนแล้ว · มีตั้งเรื่องคืน + ไม่ติดตาม',
       card.length > 0 && !card.includes('คืนแล้ว</button>') && !card.includes('foDate')
       && card.includes('@click="foStart(r)"') && card.includes('@click="foSkip(r)">ไม่ติดตาม</button>')
       && !/foReturnNew/.test(appR + htmlR));
  }
  // วันที่คืนตั้งใหม่เป็นวันนี้ทุกครั้งที่เปิดหน้าต่าง จึงไม่ค้างข้ามคืนแบบช่องถาวรเดิม
  ok('จอ: วันที่คืนเป็นวันนี้ทุกครั้งที่เปิดหน้าต่าง (ไม่ค้างข้ามคืน)',
     /function openReturn\(row\) \{[\s\S]{0,450}date: todayLocal\(\)/.test(appR));
  ok('จอ: ปุ่มบันทึกกันกดซ้ำระหว่างเซฟ · แบบ 1 ใช้ returnOver ตัวเดียวกับทางเดิม',
     /if \(!rtReady\.value \|\| futureBlocked\(rt\.date\)\) return;\s*rt\.busy = true;/.test(appR) && /!rt\.busy/.test(appR)
     && /const \{ rec, entry \} = returnOver\(row, \{/.test(appR));
}

console.log('\n=== OS. over: ยกเลิกเรื่อง / ไม่ติดตาม แบบเดียวกับ short (เจ้าของสั่ง 5 พ.ย. 2026) ===');
{
  const E = 'TUE-H';
  const t = h => `2026-11-0${h}T03:00:00.000Z`;
  const calc = { po: 'TM0001H801', pn: 'PN8', code: '9100000801', order: 10, bom_qty: 20, recv: 23, sentBack: 0, over: 3, why: '' };
  const sk = { ...skipOver(calc, { entity: E, person: 'สมชาย', unit: 'PCE', date: '2026-11-05', at: t(1), why: 'ยอดน้อย' }), void_at: t(2) };
  ok('ไม่ติดตาม = เรื่อง over ที่ยกเลิกไว้ · จดยอดเกินตอนกด · คำนำหน้าเดียวกับ short',
     sk.kind === 'over' && sk.voided && sk.qty === 3 && sk.void_reason === SKIP_MARK + ' — ยอดน้อย' && stopMarkOf(sk) === 'skip');
  throws('ไม่ติดตามแต่ไม่มีชื่อ = โยน', () => skipOver(calc, { entity: E, at: t(1) }), 'ผู้บันทึก');
  const skNo = skipOver(calc, { entity: E, person: 'ก', at: t(1) });
  ok('ไม่ติดตาม over ไม่ต้องใส่เหตุผล · ระบบจด "ไม่ติดตาม — ยอดน้อย" (เจ้าของสั่ง 28 พ.ย. 2026)',
     skNo.voided && skNo.qty === 3 && skNo.void_reason === SKIP_MARK + ' — ' + SKIP_WHY && stopMarkOf(skNo) === 'skip');
  const pend = (over, all, opt) => overPending([{ ...calc, over }], all, opt).length;
  ok('ยอดเกินเท่าเดิม / ลดลง = ไม่ขึ้น · เพิ่มขึ้น = กลับมาขึ้น', pend(3, [sk]) === 0 && pend(2, [sk]) === 0 && pend(4, [sk]) === 1);
  ok('ใบตัดยอดของ Delta (stops: false) ยังนับของที่ไม่ติดตาม', pend(3, [sk], { stops: false }) === 1);

  const ov = makeFollow({ kind: 'over', entity: E, po: 'TM0001H802', code: '9100000802', part_no: 'PN8', qty: 10, by: 'ก', now: t(1) });
  const cx = { ...cancelOver(ov, { by: 'หัวหน้า', why: 'ยอดน้อย ไม่ติดตาม' }), void_at: t(2) };
  ok('ยกเลิกเรื่อง over = ไม่ลบ · คำนำหน้า ยกเลิกเรื่อง', cx.voided && cx.id === ov.id && stopMarkOf(cx) === 'cancel');
  throws('ยกเลิกเรื่องที่คืนครบแล้ว = โยน', () => cancelOver(closeFollow(ov, { by: 'ก' }), { by: 'ก' }), 'คืนครบแล้ว');
  throws('ยกเลิกเรื่องไม่มีชื่อ = โยน', () => cancelOver(ov, {}), 'ผู้บันทึก');
  throws('ยกเลิกเรื่อง over ไม่ใส่เหตุผล = โยน', () => cancelOver(ov, { by: 'ก' }), 'เหตุผล');
  throws('ยกเลิกเรื่องที่ไม่รู้นิติบุคคล = โยน (A3)', () => cancelOver({ ...ov, entity: '' }, { by: 'ก' }), 'A3');
  throws('cancelOver ใช้กับ short ไม่ได้', () => cancelOver({ ...ov, kind: 'short' }, { by: 'ก' }), 'over');
  const part = { ...cancelOver(closeFollow(ov, { qty: 6, by: 'ก' }), { by: 'ก', why: 'ยอดน้อย' }), void_at: t(2) };
  const pendB = over => overPending([{ ...calc, po: 'TM0001H802', code: '9100000802', over }], [part]).length;
  ok('ยกเลิกเรื่องที่คืนไปบางส่วน: เพดาน = ยอดค้าง (4) ไม่ใช่ยอดเต็ม (10)', pendB(4) === 0 && pendB(5) === 1);

  const w = cancelOverWarn(ov, 2);
  ok('เตือน: ค้าง 10 · คิดได้ 2 = บอกเพดาน · ไม่ชวนกดคืนแล้ว (คืนแล้วตัดสต็อกจริง)',
     w.includes('ค้าง 10') && w.includes('เกินจริง 2') && w.includes('เกิน 10') && !w.includes('คืนแล้ว'), w);
  ok('เตือน: ตรงกัน / คิดไม่ได้ = ไม่เตือน', cancelOverWarn(ov, 10) === '' && cancelOverWarn(ov, null) === '');

  const list = stoppedOvers([sk, cx, { ...sk, id: 'X', entity: 'TUE-A' }, { ...cx, void_reason: 'ตั้งผิด' }], { entity: E });
  ok('การ์ดรวมสองปุ่ม · เฉพาะนิติบุคคลนี้ · ยกเลิกแบบอื่นไม่นับ', list.length === 2 && list.map(x => x.mark).sort().join() === 'cancel,skip');
  ok('การ์ด short ไม่ปน over', stoppedShorts([sk, cx], { entity: E }).length === 0);
  const back = { ...restartOver(part, { by: 'หัวหน้า', at: t(3) }), created_at: t(3) };
  ok('กลับมาติดตาม = เรื่อง over ใหม่ด้วยยอดค้าง (4) · ของเดิมยังยกเลิก', back.kind === 'over' && back.qty === 4 && !back.voided
     && back.id !== part.id && statusOf(back) === 'open');
  ok('กลับมาติดตามแล้ว เพดานหมดอายุ · หายจากการ์ด', stoppedOvers([part, back], { entity: E }).length === 0
     && overPending([{ ...calc, po: 'TM0001H802', code: '9100000802', over: 4 }], [part, closeFollow(back, { by: 'ก' })]).length === 1);
  throws('กลับมาติดตามซ้ำทั้งที่มีเรื่องเปิด = โยน', () => restartOver(part, { by: 'ก', follows: [back] }), 'เปิดอยู่แล้ว');

  const appO = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlO = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ไม่ติดตามในการ์ดคิดได้ · ยกเลิกเรื่องจาง · การ์ดยกเลิก/ไม่ติดตาม · กลับมาติดตาม · เตือนก่อนยกเลิก',
     htmlO.includes('@click="foSkip(r)">ไม่ติดตาม</button>') && htmlO.includes(`:disabled="starting.has('fovoid|' + r.s.id)"`)
     && htmlO.includes("<template v-if=\"isStopSeg(foSeg)\">") && htmlO.includes('@click="foRestart(x.s)">กลับมาติดตาม</button>')
     && /const warn = cancelOverWarn\(row, foCalcOf\(row\.po, row\.code\), foBackOf\(row\.po, row\.code\)\);\s*if \(warn && !confirm\(/.test(appO) && /cancelOver\(plain\(row\), \{ by: fsBy\.value, why \}\)/.test(appO));
}

console.log('\n=== OX. over: คืนเกินยอดที่เกินจริงตอนนี้ = บันทึกไม่ได้ (เจ้าของสั่ง 8 ธ.ค. 2026 · เดิมเตือนเฉย ๆ ตั้งแต่ 5 พ.ย.) ===');
{
  ok('คืน 6 · เกินจริง 2 = บล็อก บอกว่าคืนได้ไม่เกินเท่าไหร่', returnOverProblem(6, 2) === 'คืนได้ไม่เกิน 2 — ยอดที่เกินจริงตอนนี้');
  ok('เกินจริง 0 / ติดลบ = คืนไม่ได้เลย', returnOverProblem(3, 0) === 'ตอนนี้ไม่มียอดเกินจริงแล้ว — คืนไม่ได้'
     && returnOverProblem(1, -2) === 'ตอนนี้ไม่มียอดเกินจริงแล้ว — คืนไม่ได้');
  ok('คืนเท่า / น้อยกว่ายอดเกิน = ผ่าน · ต่างกันแค่เศษทศนิยม = ผ่าน',
     returnOverProblem(2, 2) === '' && returnOverProblem(1, 2) === '' && returnOverProblem(0.30000000000000004, 0.3) === '');
  ok('ระบบคิดไม่ได้ (null) = ไม่บล็อก (ข้อเทียบไม่ได้ในคำเตือนบอกอยู่แล้ว)', returnOverProblem(6, null) === '' && returnOverProblem(6, undefined) === '');
  ok('returnOverWarn ไม่พูดเรื่องคืนเกินยอดเกินจริงแล้ว (ย้ายไปบล็อก)', returnOverWarn({ after: 3, qty: 6, over: 2 }) === '');
  const ov = makeFollow({ kind: 'over', entity: 'TUE-H', po: 'TM0001H903', code: '9100000903', part_no: 'PN', qty: 10 });
  ok('ยกเลิกเรื่องตอนเกินจริงติดลบ = เตือน (เดิมเงียบ — ผู้ตรวจ #148 ข้อ 2)', cancelOverWarn(ov, -2).includes('-2 (คืนไปเกินแล้ว 2)'));

  // overAll ไม่มีเพดาน = เก็บแถวติดลบ (ของที่ app ส่งให้ foCalc0)
  const pos = [{ po: 'TM0001H903', pn: 'PN9', order: 10 }];
  const ents = [{ id: 'r1', kind: 'receive', entity: 'TUE-H', doc_ref: 'TM0001H903', material_code: '9100000903', qty: 23 },
                { id: 'b1', kind: 'sendback', entity: 'TUE-H', doc_ref: 'TM0001H903', material_code: '9100000903', qty: 5 }];
  const use = (pn, code) => (pn === 'PN9' && code === '9100000903' ? 2 : null);
  const rowsNeg = overAll(ents, 'TUE-H', { headerOf: po => pos.find(p => p.po === po), usageOf: use, min: -Infinity });
  const rows0 = overAll(ents, 'TUE-H', { headerOf: po => pos.find(p => p.po === po), usageOf: use, min: 0 });
  ok('overAll min -Infinity เก็บแถวเกินติดลบ (23 − 5 − 20 = -2) · min 0 ไม่มีแถว',
     rowsNeg.length === 1 && rowsNeg[0].over === -2 && rows0.length === 0, JSON.stringify(rowsNeg));

  const appX = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlX = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: หน้าต่างคืนของบล็อกคืนเกินยอดเกินตอนนี้ (8 ธ.ค. 2026 · เดิมเตือน) · คำเตือนอื่นยังขึ้น · ยกเลิกเรื่องเตือนด้วยยอดเกินตอนนี้',
     /return returnOverProblem\(rtQty\.value, foRealOf\(rt\.row\)\);/.test(appX) && htmlX.includes('v-if="rtWarn"')
     && /cancelOverWarn\(row, foCalcOf\(row\.po, row\.code\), foBackOf\(row\.po, row\.code\)\)/.test(appX));
}

console.log('\n=== PN. ตาราง short แสดง P/N · ค้นด้วย P/N ได้ (เจ้าของสั่ง 7 พ.ย. 2026) ===');
{
  const E = 'TUE-H';
  const head = po => ({ TM0001H951: { po: 'TM0001H951', pn: 'PNA51' } })[po] || null;
  const own = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H951', code: '9100000951', part_no: 'PNOWN', qty: 3 });
  const bare = makeFollow({ kind: 'short', type: 'ขาด', entity: E, po: 'TM0001H951', code: '9100000952', qty: 2 });
  const lost = makeFollow({ kind: 'short', type: 'รอส่ง', entity: E, po: 'TM0001H959', code: '9100000953', qty: 1 });
  ok('เรื่องที่จด P/N ไว้ = ใช้ของเรื่อง (ไม่ใช่ตัวจาง) แม้ไฟล์ PO บอกอีกค่า',
     JSON.stringify(partNoOf(own, head)) === JSON.stringify({ pn: 'PNOWN', fromPo: false }));
  ok('เรื่องที่ไม่ได้จด P/N = หาจากไฟล์ PO (ตัวจาง)', JSON.stringify(partNoOf(bare, head)) === JSON.stringify({ pn: 'PNA51', fromPo: true }));
  ok('ไฟล์ PO ไม่มีใบนั้น / ไม่ส่งตัวหามา = ว่าง', partNoOf(lost, head).pn === '' && !partNoOf(lost, head).fromPo
     && partNoOf(bare).pn === '' && partNoOf(null, head).pn === '');
  const q = x => listFollow([own, bare, lost], { kind: 'short', entity: E, q: x, headerOf: head }).map(r => r.s.code).join();
  ok('ค้นด้วย P/N ของเรื่องเจอ · P/N ที่ได้จากไฟล์ PO ก็เจอ · ตัวพิมพ์เล็กก็ได้',
     q('PNOWN') === '9100000951' && q('pna51') === '9100000952', q('pna51'));
  ok('ไม่ส่ง headerOf = ค้นแบบเดิม + P/N ของเรื่อง (ไม่พัง)',
     listFollow([own, bare], { kind: 'short', entity: E, q: 'PNA51' }).length === 0
     && listFollow([own, bare], { kind: 'short', entity: E, q: '9100000952' }).length === 1);

  const appP = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlP = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  // 21 พ.ย. 2026: หน้า short จัดกลุ่มราย PO — PO · วันที่ PO · P/N อยู่ที่หัว PO ของทุกปุ่มกรอง (รอของ · ยกเลิก / ไม่ติดตาม ด้วย)
  const iSh = htmlP.indexOf("<template v-else-if=\"tab==='fshort'\">");
  // ⚠️ หาด้วยคำนำ '<table class="fol' — ตาราง short เป็น "fol even" แล้ว (#195) · หาแบบเต็มคำจะข้ามไปเจอตาราง over แทนโดยไม่ฟ้อง (#197)
  const iTbl = htmlP.indexOf('<table class="fol', iSh);
  const tbl = iTbl < 0 ? '' : htmlP.slice(iTbl, htmlP.indexOf('</table>', iTbl));
  ok('จอ: ตารางของขาด / รอส่ง มีคอลัมน์ PO · วันที่ PO · P/N · แถวว่างกินครบทุกคอลัมน์ · ช่องค้นบอกว่าค้น P/N ได้',
     tbl.includes("{{ poDateOf(g.po) || 'ไม่มีวันที่' }}") && tbl.includes("{{ g.po || '(ไม่มีเลข PO)' }}") && tbl.includes("{{ g.pn || '—' }}")
     && tbl.includes(':class="{ hint: g.items[0].s && fsPn(g.items[0].s).fromPo }"') && tbl.includes('colspan="8"')
     && htmlP.includes('<input v-model.trim="fsSearch" placeholder="ค้น PO · P/N · รหัส"'));
  ok('จอ: การ์ดยกเลิก / ไม่ติดตามแล้ว ของ short มี P/N',
     appP.includes('const pickStory = s => ({ po: s.po, pn: partNoOf(s, poIdx.value).pn')
     && /isStopSeg\(seg\) \? groupByPo\(stopped, \{ pick: x => pickStory\(x\.s\)/.test(appP));
  ok('จอ: ตาราง short / over ส่งตัวหา PO ให้ช่องค้น', (appP.match(/showDone: [^\n]*headerOf: poIdx\.value/g) || []).length === 2);
  // ตาราง buy แสดง part_no ของเรื่องเอง และ listFollow ค้น part_no · note อยู่แล้ว — ป้ายต้องบอก (ผู้ตรวจ #151 รอบ 2 ข้อ 1)
  ok('จอ: ป้ายช่องค้นของตาราง ซื้อแมททดแทน บอกว่าค้น P/N · ข้อความได้',
     htmlP.includes('ค้นหา รหัส · PO · P/N · ข้อความ\n              <input v-model="fbSearch"')
     || htmlP.includes('ค้นหา รหัส · PO · P/N · ข้อความ\r\n              <input v-model="fbSearch"'));
  ok('จอ: ป้ายช่องค้นของตาราง over บอกว่าค้น P/N ได้ด้วย (ผู้ตรวจ #151 ข้อ 2)',
     htmlP.includes('<input v-model.trim="foSearch" placeholder="ค้น PO · P/N · รหัส"') && !/ค้นหา PO · รหัส\r?\n/.test(htmlP));
  const fsrc = fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok('คำอธิบายของ listFollow อยู่ติดตัวมัน ไม่ไปค้างเหนือ partNoOf (ผู้ตรวจ #151 ข้อ 1)',
     /ไม่กรองแล้วเรื่องของเกิน\/ซื้อทดแทนจะไหลมาโผล่ในหน้าของขาด\n \*\/\nexport function listFollow/.test(fsrc));
}

console.log('\n=== BP. จำนวนเงินของซื้อทดแทน (เจ้าของสั่ง 8 พ.ย. 2026) — ราคาสมมติ ===');
{
  const prices = { '9100000101': 2.5, '9100000102': 10, '0901000103': 1.2345 };
  const units = { '9100000101': 'PCS', '9100000102': 'KG', '0901000103': '' };
  const opt = { prices, unitOf: c => units[c] || '' };
  const b = (code, qty, unit, extra = {}) => ({ kind: 'buy', code, qty, unit, done_qty: 0, ...extra });
  const a = buyPrice(b('9100000101', 4, 'pcs'), opt);
  ok('ราคา/หน่วย × ต้องซื้อ · หน่วยตัวพิมพ์เล็กใหญ่ไม่ต่าง', a.unit === 2.5 && a.amount === 10 && a.why === '', JSON.stringify(a));
  ok('ไม่มีในไฟล์ราคา = ไม่มีราคา (amount null ไม่ใช่ 0)',
     buyPrice(b('9100000199', 4, 'PCS'), opt).amount === null && buyPrice(b('9100000199', 4, 'PCS'), opt).why === 'ไม่มีราคา');
  const g = buyPrice(b('9100000102', 500, 'G'), opt);
  ok('หน่วยไม่ตรงทะเบียน (KG กับ G) = ไม่คิดเงิน บอกทั้งสองหน่วย',
     g.amount === null && g.unit === 10 && g.why.startsWith('หน่วยไม่ตรง') && g.why.includes('KG') && g.why.includes('G'), g.why);
  ok('ทะเบียนไม่มีหน่วย / เรื่องไม่มีหน่วย = คิดเงินได้ (ไม่มีอะไรให้เทียบ)',
     buyPrice(b('0901000103', 2, 'PCS'), opt).amount === 2.469 && buyPrice(b('9100000101', 2, ''), opt).amount === 5);
  ok('ส่ง qty มาเอง (บรรทัดในใบสั่งซื้อ) ใช้ตัวนั้น', buyPrice(b('9100000101', 4, 'PCS'), { ...opt, qty: 1 }).amount === 2.5);
  ok('ไม่มีไฟล์ราคา = ไม่มีราคาทุกเรื่อง ไม่พัง', buyPrice(b('9100000101', 4, 'PCS'), {}).why === 'ไม่มีราคา');
  const rows = [b('9100000101', 4, 'PCS'), b('9100000102', 3, 'KG', { done_qty: 1 }), b('9100000102', 1, 'G'), b('9100000199', 9, 'PCS')];
  const sm = buySum(rows, opt);
  ok('ยอดรวมนับเฉพาะที่คิดได้ · แยกนับไม่มีราคา / หน่วยไม่ตรง',
     sm.total === 40 && sm.n === 4 && sm.priced === 2 && sm.noPrice === 1 && sm.badUnit === 1, JSON.stringify(sm));
  ok('ยอดรวมแบบยอดค้าง (ที่ติ๊กไว้ = ตรงกับใบสั่งซื้อ) ใช้ ต้องซื้อ − มาแล้ว',
     buySum([rows[1]], { ...opt, qty: 'remain' }).total === 20);

  // ผู้ตรวจ #154 ข้อ 3 — ยอดบนจอกับ "รวมเงิน" ในไฟล์ต้องเท่ากัน แม้ปัดรายบรรทัดแล้วข้ามเส้นครึ่งสตางค์
  {
    // รหัสละ 0.00246 กับ 0.0025: ปัดรายบรรทัดก่อน (โค้ดเดิม) ได้ 0.01 · คูณเต็มแล้วปัดครั้งเดียว (Excel) ได้ 0.00
    const pr = { '9100000301': 0.00246, '9100000302': 0.0025 };
    const two = [b('9100000301', 1, ''), b('9100000302', 1, '')];
    const onScreen = buySum(two, { prices: pr }).total;
    const ws = (() => { const cells = new Map(); const g = a => { if (!cells.has(a)) cells.set(a, {}); return cells.get(a); };
      return { getCell: g, getColumn: () => ({}), getRow: () => ({}), mergeCells() {} }; })();
    const inFile = writeBuyPo(ws, { price: 'shown', groups: [{ part_no: 'P', po: 'Q', lines: two.map(x => ({ ...x, price: pr[x.code] })) }] }).total;
    ok('ยอดบนจอ = รวมเงินในไฟล์ (บวกผลคูณเต็มแล้วปัดครั้งเดียว)', onScreen === inFile && onScreen === 0, onScreen + ' / ' + inFile);
    ok('ปัดสตางค์แบบ Excel: 1.475 → 1.48 · เศษ float ไม่ทำให้ปัดลง', money2(1.475) === 1.48 && money2(0.1 + 0.2) === 0.3 && money2(null) === 0);
  }

  const appB = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlB = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const syncB = fs.readFileSync(new URL('../v2/core/sync.js', import.meta.url), 'utf8');
  ok('ราคาเก็บในเครื่อง (meta prices) ไม่ซิงค์ — เจ้าของเลือก 1ก',
     appB.includes("db.getMeta('prices', null)") && appB.includes("db.setMeta('prices', rec)") && !/prices/.test(syncB));
  // colspan 13 — เพิ่มคอลัมน์ "ผู้ขอ · อนุมัติ" (ใบขอสั่งซื้อ 16 พ.ย. 2026)
  ok('จอ: ตารางซื้อมี ราคา/หน่วย · จำนวนเงิน · แถวว่าง colspan 13 · ยอดรวม + ปุ่มนำเข้าไฟล์ราคา',
     htmlB.includes('>ราคา/หน่วย</th>') && htmlB.includes('>จำนวนเงิน</th>') && htmlB.includes('<tr v-if="!fbRows.length"><td colspan="13"')
     && htmlB.includes('รวม {{ bahtTxt(fbSum.total) }} บาท') && htmlB.includes('@change="onPriceFile"'));
  ok('ยอดรวมนับทุกเรื่องที่กรองอยู่ (fbAll) ไม่ใช่แค่ที่แสดง (fbRows)', /fbSum = computed\(\(\) => buySum\(fbAll\.value/.test(appB));
  ok('หาหน่วยด้วยดัชนี matIndex ไม่ไล่ทั้งทะเบียน (ผู้ตรวจ #154 ข้อ 2) · ไฟล์หัวครบแต่ราคาใช้ไม่ได้ บอกเหตุตรง (ข้อ 7)',
     appB.includes('const unitOfMat = code => { const m = matIndex.value.get(normCode(code));') && appB.includes('เจอหัวคอลัมน์แล้ว แต่ไม่มีแถวไหนที่ใช้ราคาได้'));
}

console.log('=== วันที่ PO ในหน้า short / over (เจ้าของขอ 14 พ.ย. 2026) ===');
{
  const appSrc = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const block = k => { const a = htmlSrc.indexOf(`<template v-else-if="tab==='${k}'">`); return htmlSrc.slice(a, htmlSrc.indexOf('\n      <template v-else', a + 1)); };
  const sh = block('fshort'), ov = block('fover');
  const cnt = (src, re) => (src.match(re) || []).length;
  // 21 พ.ย. 2026: ตารางหลักจัดกลุ่มราย PO — วันที่ PO อยู่ที่หัว PO (ใช้ร่วมทุกปุ่มกรอง: ต้องตั้งเรื่อง · รอของ · ปิดแล้ว · ยกเลิก)
  ok('short: ยังไม่ตั้งเรื่อง + ตั้งเรื่องแล้ว มีคอลัมน์วันที่ PO', sh.includes("{{ poDateOf(g.po) || 'ไม่มีวันที่' }}")
     && sh.includes('<tbody v-for="g in fsDraw"'));
  ok('over: ยังไม่ตั้งเรื่อง + ตั้งเรื่องแล้ว มีคอลัมน์วันที่ PO', ov.includes("{{ poDateOf(g.po) || 'ไม่มีวันที่' }}")
     && ov.includes('<tbody v-for="g in foDraw"'));
  // เจ้าของขอเพิ่ม 14 พ.ย. 2026 — ทุกตารางในสองหน้านี้ที่มีคอลัมน์ PO ต้องมีวันที่ PO ด้วย (เรื่องซ้ำ · ยังไม่รู้นิติบุคคล · คืนซ้ำ · ติดอยู่ · ยกเลิก / ไม่ติดตาม)
  // ตารางที่ยังมีหัวคอลัมน์ PO: short = เรื่องซ้ำ · ยังไม่รู้นิติบุคคล · over = คืนซ้ำ · เรื่องซ้ำ · ติดอยู่ (ที่เหลือจัดกลุ่มราย PO แล้ว)
  ok('short: ทุกตารางที่มีคอลัมน์ PO มีวันที่ PO (3 ตาราง · + bubble ได้มาบางส่วน 6 ธ.ค.)', cnt(sh, /<th[^>]*>PO<\/th>/g) === 3 && cnt(sh, /<th[^>]*>วันที่ PO<\/th>/g) === 3,
     cnt(sh, /<th[^>]*>PO<\/th>/g) + ' / ' + cnt(sh, /<th[^>]*>วันที่ PO<\/th>/g));
  ok('over: ทุกตารางที่มีคอลัมน์ PO มีวันที่ PO (4 ตาราง · + bubble คืนไปบางส่วน 6 ธ.ค.)', cnt(ov, /<th[^>]*>PO<\/th>/g) === 4 && cnt(ov, /<th[^>]*>วันที่ PO<\/th>/g) === 4,
     cnt(ov, /<th[^>]*>PO<\/th>/g) + ' / ' + cnt(ov, /<th[^>]*>วันที่ PO<\/th>/g));
  ok('ช่องวันที่ PO ของตารางที่เพิ่มต่อสายถูกตัว', ["poDateOf(d.row.po) || '—'", "poDateOf(s.po) || '—'", "poDateOf(g.po) || 'ไม่มีวันที่'"].every(t => sh.includes(t))
     && ["poDateOf(d.row.po) || '—'", "poDateOf(g.po) || '—'", "poDateOf(r.po) || '—'", "poDateOf(g.po) || 'ไม่มีวันที่'"].every(t => ov.includes(t)));
  ok('วันที่ PO มาจากไฟล์ PO (poHeaderIndex) และต่อสายออกจาก setup', /const poDateOf = po => \(poIdx\.value\(po\) \|\| \{\}\)\.date \|\| ''/.test(appSrc)
     && /planAtText, poDateOf,/.test(appSrc));
}

console.log('\n=== ใบขอสั่งซื้อ — ผู้ขอ · แผนก · ผู้อนุมัติ · วันที่ขอ (เจ้าของสั่ง 16 พ.ย. 2026) ===');
{
  const E = 'TUE-H';
  const sc = (id, code, qty) => ({ id, entity: E, kind: 'scrap', material_code: code, qty, at: '2026-11-14T03:00:00.000Z',
                                   reason_code: 'damage', doc_ref: 'PO1', part_no: 'PN1' });
  const scraps = [sc('S1', 'C1', 2), sc('S2', 'C2', 5)];
  const rows = pendingScraps(scraps, E, []);
  const head = { by: 'สมชาย', dept: 'ผลิต', approver: 'สมศักดิ์', date: '2026-11-16' };
  const p = buyRequest(rows, head, { entity: E, unitOf: c => c === 'C1' ? 'MTR' : 'PCE', follows: [], at: '2026-11-16T03:00:00.000Z' });
  ok('ติ๊ก 2 ใบ = ตั้งเรื่องซื้อ 2 เรื่อง', p.ok && p.recs.length === 2 && p.recs.every(r => r.kind === 'buy' && r.source === 'auto'));
  ok('หัวใบเก็บที่ทุกเรื่อง · ผู้ขอเป็นผู้ตั้งเรื่อง · วันที่ขอเป็นตั้งวันที่',
     p.recs.every(r => r.req_by === 'สมชาย' && r.req_dept === 'ผลิต' && r.req_approver === 'สมศักดิ์'
                       && r.created_by === 'สมชาย' && r.date === '2026-11-16'));
  ok('ผูกของเสียใบนั้น + หน่วยจากทะเบียน', p.recs[0].scrap_entry_id === 'S1' && p.recs[0].unit === 'MTR' && p.recs[1].unit === 'PCE');
  ok('ส่งแล้วของเสียหายจากรายการรอ', pendingScraps(scraps, E, p.recs).length === 0);
  for (const [k, label] of REQ_FIELDS) {
    const r = buyRequest(rows, { ...head, [k]: '  ' }, { entity: E });
    ok(`ไม่กรอก ${label} = ไม่ตั้งเรื่องเลย`, !r.ok && !r.recs.length && r.missing.includes(label));
  }
  ok('ไม่ติ๊กอะไร = ไม่ผ่าน', !buyRequest([], head, { entity: E }).ok);
  throws('ใบไหนตั้งเรื่องไว้แล้ว ทั้งชุดไม่ผ่าน (ไม่ตั้งไปครึ่งใบ)',
         () => buyRequest(rows, head, { entity: E, follows: [p.recs[1]] }), 'ตั้งเรื่อง');
  throws('ไม่บอกนิติบุคคลไม่ได้ (A3)', () => buyRequest(rows, head, {}), 'A3');
  const old = makeFollow({ kind: 'buy', entity: E, code: 'C1', qty: 1, source: 'manual' });
  ok('เรื่องที่ไม่ได้มาจากใบขอ — สามช่องว่าง', old.req_by === '' && old.req_dept === '' && old.req_approver === '');
  // สามช่องต้องอยู่ในชีต Shorts ไม่งั้นเครื่องอื่นไม่เห็น (ต้อง deploy Apps Script ใหม่)
  const gs = fs.readFileSync(new URL('../v2/sync/apps-script.gs', import.meta.url), 'utf8');
  const at0 = gs.indexOf('Shorts: {');
  const shortsCols = gs.slice(at0, gs.indexOf('bools:', at0));
  ok('ชีต Shorts มีคอลัมน์ req_by · req_dept · req_approver',
     ['req_by', 'req_dept', 'req_approver'].every(c => shortsCols.includes(`'${c}'`)));
  const appJs = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('หน้าจอส่งใบผ่าน buyRequest ไม่ตั้งเรื่องเอง', /buyRequest\(fbReqPicked\.value, fbReq,/.test(appJs));
  // ช่อง "วันที่ขอ" อยู่ถาวรบนจอ + หัวใบคงไว้หลังส่ง — จอค้างข้ามคืนแล้วใบถัดไปจะลงวันของเมื่อวาน (ผู้ตรวจ #168 ข้อ 1)
  ok('ช่อง "วันที่ขอ" เลื่อนเป็นวันนี้เองเมื่อข้ามวัน — ทั้งตอนเข้าแท็บและตอนกดส่ง',
     /fbReqDateOn !== t\) \{ fbReq\.date = rollDay\(/.test(appJs)
     && /watch\(tab, k => \{ if \(k === 'fbuy'\) fbReqDayNow\(\); \}\)/.test(appJs)
     && /async function fbReqSubmit\(\)[\s\S]{0,300}?fbReqDayNow\(\);[\s\S]{0,200}?buyRequest\(fbReqPicked/.test(appJs));
}

console.log('\n=== หน้า short / over จัดกลุ่มราย PO (เจ้าของสั่ง 21 พ.ย. 2026) ===');
{
  // เลขทั้งหมดสมมติขึ้นมา ไม่ใช่ของจริงจากงาน
  const E = 'TUE-H';
  const f = (id, o) => ({ id, kind: 'short', entity: E, po: 'TM9100H001', code: 'C1', qty: 10, done_qty: 0, done: false, voided: false, ...o });
  const rows = [
    f('a'), f('b', { done_qty: 4 }), f('c', { done: true, done_qty: 10, done_at: '2026-11-20T03:00:00.000Z' }),
    f('d', { done: true, done_qty: 10, done_at: '2026-11-21T03:00:00.000Z' }), f('e', { voided: true }),
    f('x', { entity: 'TUE-P' }), f('o', { kind: 'over' })
  ];
  const c = followCounts(rows, { kind: 'short', entity: E });
  ok('ตัวนับปุ่มกรอง: รอของนับรวมที่มาบางส่วน · ปิดแล้วแยก · ยกเลิกไม่นับ · ไม่ปนนิติบุคคลอื่น (A3) · ไม่ปนชนิดอื่น',
     c.open === 2 && c.partial === 1 && c.done === 2, JSON.stringify(c));
  ok('ปุ่มกรองเรียงตามขั้นของงาน และคีย์ตรงกับตัวนับ',
     ['short', 'over'].every(k => FOLLOW_SEG[k].map(x => x.k).join() === 'new,open,done,cancel,skip'));

  const items = [{ po: 'P2', pn: '', code: 'A' }, { po: 'P1', pn: 'N1', code: 'B' }, { po: 'P2', pn: 'N2', code: 'C' }];
  const g = groupByPo(items, { pick: r => r });
  ok('จัดกลุ่มราย PO: ลำดับกลุ่มตามแถวแรกที่เจอ (คงลำดับเดิม เช่นเลยกำหนดขึ้นก่อน) · แถวในกลุ่มเรียงตามเดิม',
     g.map(x => x.po).join() === 'P2,P1' && g[0].items.map(x => x.code).join() === 'A,C');
  ok('P/N ของกลุ่ม = ตัวแรกที่มีค่า (แถวแรกไม่มี P/N ก็ไม่ว่าง)', g[0].pn === 'N2' && g[1].pn === 'N1');
  ok('ช่องค้น: ค้นด้วย PO · P/N · รหัส · ข้อความ ไม่สนตัวพิมพ์',
     groupByPo(items, { pick: r => r, q: 'n1' }).length === 1 && groupByPo(items, { pick: r => r, q: 'c' })[0].items.length === 1
     && groupByPo([{ po: 'P3', code: 'Z', text: 'ยอดน้อย' }], { pick: r => r, q: 'ยอดน้อย' }).length === 1
     && groupByPo(items, { pick: r => r, q: 'ไม่มี' }).length === 0);

  {
    // ผู้ตรวจ #177 ข้อสังเกต 1: ปุ่ม ยกเลิก / ไม่ติดตาม เคยตัดที่ 300 ก่อนค้น — เรื่องเก่ากว่านั้นค้นไม่เจอ
    const many = Array.from({ length: 450 }, (_, i) => ({ po: 'TM91' + String(i).padStart(5, '0'), code: 'C' + i }));
    const hit = filterPick(many, { pick: r => r, q: 'TM9100420' });
    ok('ค้นก่อนตัด: เรื่องที่อยู่เลยแถวที่ 300 ยังค้นเจอ · ไม่มีคำค้น = คืนครบทุกแถว (สำเนา ไม่ใช่ตัวเดิม)',
       hit.length === 1 && hit[0].code === 'C420' && filterPick(many, { pick: r => r }).length === 450
       && filterPick(many, { pick: r => r }) !== many);
    const appQ = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    ok('จอ: ปุ่ม ยกเลิก / ไม่ติดตาม ค้นก่อนตัดที่ SHOW_MAX ทั้ง short และ over',
       appQ.includes('const fsStopShown = computed(() => sliceKeep(fsStopHit.value, SHOW_MAX,')
       && appQ.includes('const foStopShown = computed(() => sliceKeep(foStopHit.value, SHOW_MAX,')
       && appQ.includes("q: fsSearch.value }));") && appQ.includes("q: foSearch.value }));"));
  }
  ok('หมายเหตุ: ตัดข้อความที่ระบบใส่ให้ทุกเรื่อง · เก็บส่วนที่คนพิมพ์และร่องรอยเอากลับ',
     followNote({ note: 'รับไม่ครบตามสูตร (ระบบคำนวณจากการรับเข้า)' }) === ''
     && followNote({ note: 'รับไม่ครบตามสูตร (ระบบคำนวณจากการรับเข้า) · เอากลับ 2026-11-20' }) === 'เอากลับ 2026-11-20'
     && followNote({ note: 'แจ้งทางไลน์' }) === 'แจ้งทางไลน์' && followNote({}) === '');
  ok('ปิดแล้ว: ปิดล่าสุดขึ้นก่อน และไม่แก้ลำดับของรายการเดิม',
     (() => { const src = [{ s: rows[2] }, { s: rows[3] }]; const out = newestDone(src);
              return out[0].s.id === 'd' && out[1].s.id === 'c' && src[0].s.id === 'c'; })());
  const sk = skipShort({ po: 'TM9100H002', code: 'C2', short: 3 }, { entity: E, person: 'ก', date: '2026-11-21', why: 'ยอดน้อย' });
  ok('เหตุผลที่หยุด: ตัดคำนำหน้าของปุ่มออก (จอแสดงป้ายชื่อปุ่มแยกอยู่แล้ว) · ไม่มีเหตุผล = ว่าง · ยกเลิกแบบอื่นคงข้อความเดิม',
     stopWhy(sk) === 'ยอดน้อย' && stopWhy({ void_reason: CANCEL_MARK }) === ''
     && stopWhy({ void_reason: 'เรื่องซ้ำ — ตั้งซ้ำ' }) === 'เรื่องซ้ำ — ตั้งซ้ำ', stopWhy(sk));

  /* หลักฐานบนปุ่มกรอง ยกเลิก / ไม่ติดตาม: ตาม BOM − รับเข้า = ขาด ต้องบวกลบลงทุกแบบ (เจ้าของสั่ง 24 พ.ย. 2026) */
  {
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const skp = skipShort({ po: 'TM9100H003', code: 'C3', need: 10.5, have: 10.4958, short: 0.0042 },
                          { entity: E, person: 'ก', date: '2026-11-22', why: 'ยอดน้อย' });
    ok('หลักฐานหยุดตาม: ไม่ติดตาม = ตาม BOM · รับเข้า · ขาด ตอนกด',
       eq(stopEvidence(skp), { bom: 10.5, recv: 10.4958, short: 0.0042 }), JSON.stringify(stopEvidence(skp)));
    // ตั้งเรื่อง 500 (รับ 0) → มาแล้ว 200 → ยกเลิก = ขาด 300 · รับเข้าต้องนับ 200 ที่มาทีหลังด้วย ไม่ใช่ recv_qty 0 ที่แช่ไว้
    const st = fromShortRow({ po: 'TM9100H004', code: 'C4', need: 500, have: 0, short: 500 }, { entity: E, person: 'ก', date: '2026-11-10' });
    const part = cancelShort(closeFollow(st, { qty: 200, by: 'ข' }), { by: 'ค', why: 'Delta ไม่ส่งแล้ว' });
    ok('หลักฐานหยุดตาม: ยกเลิกหลังมาแล้วบางส่วน — รับเข้านับของที่มาทีหลัง (500 − 300 = 200)',
       eq(stopEvidence(part), { bom: 500, recv: 200, short: 300 }), JSON.stringify(stopEvidence(part)));
    // หยุด → กลับมาติดตาม (qty = ค้าง 300 แต่ recv_qty ยังเป็น 0 ของรอบแรก) → มาแล้ว 100 → ยกเลิก = ขาด 200 รับ 300
    const again = cancelShort(closeFollow(restartShort(part, { by: 'ง', date: '2026-11-21' }), { qty: 100, by: 'ง' }), { by: 'ง', why: 'พอแล้ว' });
    ok('หลักฐานหยุดตาม: กลับมาติดตามแล้วยกเลิกอีก — ยังบวกลบลง (500 − 200 = 300)',
       eq(stopEvidence(again), { bom: 500, recv: 300, short: 200 }), JSON.stringify(stopEvidence(again)));
    ok('หลักฐานหยุดตาม: เรื่องที่ไม่รู้ยอดตาม BOM (ตั้งเอง · ไฟล์ PO เก่า) = ตาม BOM / รับเข้า เป็น null · ขาดยังมี',
       eq(stopEvidence({ qty: 7, done_qty: 2, bom_qty: null }), { bom: null, recv: null, short: 5 })
       && eq(stopEvidence({ qty: 7, bom_qty: '' }), { bom: null, recv: null, short: 7 }));
    ok('หลักฐานหยุดตาม: ตัวเลขผ่าน round5 ไม่หลุด 0.30000000000000004 (A2)',
       eq(stopEvidence({ qty: 0.3, bom_qty: 0.6 }), { bom: 0.6, recv: 0.3, short: 0.3 })
       && eq(stopEvidence({ qty: 0.1 + 0.2, bom_qty: '0.4' }), { bom: 0.4, recv: 0.1, short: 0.3 }));

    // over: อ่านรับเข้า / คืนจากสมุดจริงผ่าน overAll (เจ้าของเลือก 25 พ.ย. 2026) — สมุด TUE-H · P/N P9 สั่ง 100 · ใช้ 5 ต่อชิ้น = ตาม BOM 500
    const OE = 'TUE-H';
    const led = (kind, po, qty) => ({ entity: OE, kind, doc_ref: po, material_code: 'C9', qty, voided: false });
    const oopt = { headerOf: () => ({ pn: 'P9', order: 100 }), usageOf: () => 5, min: -Infinity };
    const calcOf = (ents, po) => overAll(ents, OE, oopt).find(r => r.po === po) || null;
    const ostory = (po, extra = {}) => ({ kind: 'over', po, code: 'C9', qty: 12, done_qty: 0, ...extra });
    ok('หลักฐานหยุดตาม over: ไม่ติดตาม — ตาม BOM · รับเข้า · ไม่มีคืน · เกิน จากสมุด · ตรงกับตอนหยุด',
       eq(overStopEvidence(ostory('A1'), calcOf([led('receive', 'A1', 512)], 'A1')),
          { bom: 500, recv: 512, back: 0, over: 12, stopAt: 12, moved: false }));
    // คืนก่อนตั้งเรื่อง 2 + กดคืนแล้ว 4 = ใบส่งคืนในสมุด 6 → เกิน 6 = ค้างตอนหยุด (ตั้ง 10 คืน 4)
    ok('หลักฐานหยุดตาม over: คืนไปแล้ว = ใบส่งคืนจริงในสมุดทุกใบ · บวกลบลง (512 − 6 − 500 = 6)',
       eq(overStopEvidence(ostory('A2', { qty: 10, done_qty: 4 }),
                           calcOf([led('receive', 'A2', 512), led('sendback', 'A2', 2), led('sendback', 'A2', 4)], 'A2')),
          { bom: 500, recv: 512, back: 6, over: 6, stopAt: 6, moved: false }));
    // ไฟล์ Delta ทับ qty / recv_qty แต่ไม่ทับ bom_qty (ผู้ตรวจ #190) — ค่าที่แช่ในเรื่องเพี้ยน แต่สมุดไม่มีใบคืน = ต้องไม่ขึ้น "คืนไปแล้ว"
    ok('หลักฐานหยุดตาม over: เรื่องที่ไฟล์ Delta ทับ bom_qty / recv_qty ไม่ตรงกัน — ไม่ขึ้นคืนปลอม · บอกยอดตอนหยุดเมื่อไม่เท่า',
       eq(overStopEvidence(ostory('A3', { qty: 5, bom_qty: 520, recv_qty: 505 }), calcOf([led('receive', 'A3', 512)], 'A3')),
          { bom: 500, recv: 512, back: 0, over: 12, stopAt: 5, moved: true }));
    ok('หลักฐานหยุดตาม over: คืนเพิ่มหลังหยุด — เกินเป็นยอดตอนนี้ · moved บอกให้จอโชว์ยอดตอนหยุด',
       eq(overStopEvidence(ostory('A4', { qty: 6 }), calcOf([led('receive', 'A4', 512), led('sendback', 'A4', 9)], 'A4')),
          { bom: 500, recv: 512, back: 9, over: 3, stopAt: 6, moved: true }));
    ok('หลักฐานหยุดตาม over: คิดยอดตาม BOM ไม่ได้ = ยังโชว์รับเข้า / คืนจากสมุด · ไม่มีในสมุด = null ทั้งหมด',
       eq(overStopEvidence(ostory('A5', { qty: 3 }), { recv: 30, sentBack: 2, bom_qty: null, over: null, why: 'ยังไม่รู้ P/N ของใบนี้' }),
          { bom: null, recv: 30, back: 2, over: null, stopAt: 3, moved: true })
       && eq(overStopEvidence(ostory('A6', { qty: 3 }), null), { bom: null, recv: null, back: null, over: null, stopAt: 3, moved: true }));
    ok('หลักฐานหยุดตาม over: ตัวเลขผ่าน round5 (A2) · สมุดนิติบุคคลอื่นไม่ถูกนับ (A3)',
       eq(overStopEvidence(ostory('A7', { qty: 0.3 }), calcOf([led('receive', 'A7', 0.1 + 0.2 + 500), { ...led('receive', 'A7', 99), entity: 'NSE' }], 'A7')),
          { bom: 500, recv: 500.3, back: 0, over: 0.3, stopAt: 0.3, moved: false }));
  }

  const appG = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlG = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ตัวนับบนปุ่มกรองนับจากรายการเต็ม · ปุ่มกรองแทนช่องติ๊กแสดงที่ปิดแล้ว',
     appG.includes('const fsCounts = computed(() => ({ new: fsNew.value.length, ...stopCounts(fsStopped.value),')
     && appG.includes("const fsShowDone = computed(() => fsSeg.value === 'done');") && !htmlG.includes('v-model="fsShowDone"')
     && !htmlG.includes('v-model="foShowDone"'));
  ok('จอ: พับ / กาง ใช้ reactive ไม่ส่ง ref เข้าฟังก์ชัน (บทเรียน #175) · ค่าตั้งต้นกางทุกใบ',
     appG.includes('const fsFold = reactive({}), foFold = reactive({});') && htmlG.includes('@click="foldFlip(fsFold, g.po)"')
     && htmlG.includes('<template v-if="!fsFold[g.po]">'));
  ok('จอ: ป้ายจาก MRP เปิดปุ่มกรองที่เรื่องนั้นอยู่ แล้วค้นด้วยเลข PO',
     /if \(v\.how === 'done'\) fsSeg\.value = 'done';\s*else if \(over\) foSeg\.value = v\.how;[^\n]*\s*else fsSeg\.value = v\.how;/.test(appG));
  ok('จอ: ไม่โชว์ ETA ในหน้า short / over แล้ว (เจ้าของแจ้ง 21 พ.ย. 2026 — ช่องรับ short จากใบ PO ปิดไปแล้ว)',
     !htmlG.includes('v-model="fu.eta"') && !htmlG.includes('เลย ETA'));
  // กฎ "กล่องเหตุผลเปิดมาช่องว่าง ไม่เติมคำให้" (เจ้าของสั่ง 25 พ.ย. 2026) เฝ้าที่นี่ —
  // stopWhyProblem กันเหตุผลขยะได้ แต่คำเติมอย่าง "ยอดน้อย ไม่ติดตาม" ผ่านกฎนั้นสบาย ๆ
  // ถ้าใครใส่ค่าเริ่มต้นกลับ อาการเดิม (พนักงานกดตกลงทันที) กลับมาโดยไม่มีเทสข้ออื่นแดง
  const countIn = (s, sub) => s.split(sub).length - 1;
  ok('จอ: กล่องถามเหตุผลเปิดมาช่องว่างทุกครั้ง · ยกเลิกเรื่อง short / over / หน้าซื้อ ถามผ่าน askWhy · ไม่มีคำเติมค้างเป็นค่าเริ่มต้นของ prompt',
     appG.includes("let why = prompt(msg, '');")
     && (appG.match(/askWhy\(/g) || []).length === 4                  // 3 จุดเรียก + 1 บรรทัดประกาศ
     && countIn(appG, "askWhy('ยกเลิกเรื่องนี้เพราะอะไร") === 3       // fsVoid + foVoid + fbVoid (หน้าซื้อ · 26 พ.ย. 2026)
     && !appG.includes("prompt('ยกเลิกเรื่องนี้เพราะอะไร')")           // fbVoid เดิมถามตรง ๆ แล้วรับเหตุผลขยะ
     && !/prompt\([^)]*,\s*['"`]ยอดน้อย/.test(appG));
  // ปุ่มไม่ติดตามกดแล้วบันทึกเลย ไม่มีกล่องถาม (เจ้าของสั่ง 28 พ.ย. 2026 — ถามแล้วงานสะดุด เหตุผลมีข้อเดียว)
  const body = name => (appG.split(`async function ${name}(`)[1] || '').split(/\r?\n    }\r?\n/)[0];
  ok('จอ: fsSkip / foSkip ไม่ถามเหตุผล ไม่มี prompt / confirm · ยังเช็กชื่อผู้บันทึก',
     ['fsSkip', 'foSkip'].every(n => { const b = body(n); return b && !/askWhy\(|prompt\(|confirm\(|why/.test(b) && b.includes('fsBy.value'); }));
}

console.log('\n=== RT. คืนของ แบบ 2 — over ทดแทนเรื่อง short ที่ค้าง (เจ้าของสั่ง 27 พ.ย. 2026) ===');
{
  const E = 'TUE-H', at = '2026-11-27T03:00:00.000Z', now = '2026-11-27T05:00:00.000Z';
  const ov = { ...makeFollow({ kind: 'over', entity: E, code: 'A1', po: 'TM9269H001', part_no: 'PN-A', qty: 150 }), id: 'OV1' };
  const s1 = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9270H015', part_no: 'PN-C', qty: 60 }), id: 'SH1', done_qty: 20 };
  const s2 = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9271H003', part_no: 'PN-A', qty: 120 }), id: 'SH2' };
  const r = offsetShorts(ov, [{ row: s1, qty: 40 }, { row: s2, qty: 110 }, { row: s2, qty: '' }],
                         { person: 'สมชาย', device: 'PC-T', date: '2026-11-27', at, now, bomOf: NOBOMF });
  const backs = r.entries.filter(e => e.kind === 'sendback'), recvs = r.entries.filter(e => e.kind === 'receive');
  ok('ลงเป็นคู่: ส่งคืนจาก PO ของ over + รับเข้า PO ของ short · ยอดเท่ากันทุกคู่ · แถวยอดว่างข้ามไป',
     backs.length === 2 && recvs.length === 2
     && backs.every(b => b.doc_ref === 'TM9269H001' && b.reason_code === 'carry' && b.entity === E)
     && recvs[0].doc_ref === 'TM9270H015' && recvs[0].qty === 40 && recvs[1].doc_ref === 'TM9271H003' && recvs[1].qty === 110
     && recvs.every((x, i) => x.id === pairIdOf(backs[i].id) && x.lot === '2026-11-27'), JSON.stringify(r.entries.map(e => [e.kind, e.doc_ref, e.qty])));
  ok('คงคลังรวมไม่เปลี่ยน (ของไม่ได้ออกจากโรงงาน)', round5(r.entries.reduce((t, e) => t + signedQty(e), 0)) === 0);
  ok('เรื่อง over ปิดครบ 150 · ผูกเลขที่ส่งคืนทั้งสองใบ', statusOf(r.overRec) === 'done' && r.overRec.done_qty === 150
     && r.overRec.return_entry_id === backs.map(b => b.id).join(' '));
  ok('เรื่อง short: SH1 ค้าง 40 → ปิด · SH2 ค้าง 120 → เหลือ 10 · ผูกเลขที่รับเข้า',
     statusOf(r.shortRecs[0]) === 'done' && remainOf(r.shortRecs[1]) === 10
     && r.shortRecs[0].receive_entry_id === recvs[0].id && r.shortRecs[1].receive_entry_id === recvs[1].id);
  ok('updated_at = เวลาจริงตอนกด · done_at = วันที่คืน (D5)', r.overRec.updated_at === now && r.overRec.done_at === at);
  ok('เลขที่คู่ลงท้ายตัวใหญ่ P — เลขที่ปกติเป็นตัวเล็กล้วน ไม่ชนกัน', PAIR_SUFFIX === 'P' && !/[A-Z]/.test(backs[0].id.slice(1)));

  throws('รวมเกินยอด over ที่ค้าง = โยน', () => offsetShorts(ov, [{ row: s2, qty: 120 }, { row: s1, qty: 40 }], { person: 'ก', at, bomOf: NOBOMF }), 'เกินยอด over');
  throws('เกินยอด short ที่ค้างของแถวนั้น = โยน', () => offsetShorts(ov, [{ row: s1, qty: 41 }], { person: 'ก', at, bomOf: NOBOMF }), 'ไม่เกินยอดที่ยังค้าง');
  throws('ข้ามนิติบุคคล = โยน (A3)', () => offsetShorts(ov, [{ row: { ...s1, entity: 'TUE-U' }, qty: 1 }], { person: 'ก', at, bomOf: NOBOMF }), 'A3');
  throws('คนละรหัส = โยน', () => offsetShorts(ov, [{ row: { ...s1, code: 'B9' }, qty: 1 }], { person: 'ก', at, bomOf: NOBOMF }), 'คนละรหัส');
  throws('ไม่ใส่ชื่อผู้คืน = โยน', () => offsetShorts(ov, [{ row: s1, qty: 1 }], { at, bomOf: NOBOMF }), 'ผู้คืน');
  throws('ไม่ได้ใส่ยอดสักแถว = โยน', () => offsetShorts(ov, [{ row: s1, qty: '' }], { person: 'ก', at, bomOf: NOBOMF }), 'อย่างน้อยหนึ่งแถว');

  // เอากลับฝั่ง over — ยกเลิกส่งคืนทั้งสองใบ + รับเข้าคู่ · คืนยอดค้างให้ short ทีละเรื่อง (ไม่เปิดทั้งเรื่อง)
  const follows = [r.overRec, ...r.shortRecs];
  const uo = reopenOver(r.overRec, r.entries, { by: 'หัวหน้า', at: now, follows });
  ok('เอากลับฝั่ง over: ยกเลิกครบ 4 รายการ (ส่งคืน 2 + รับเข้าคู่ 2) แบบไม่ลบ (B1)',
     uo.voids.length === 4 && uo.voids.every(v => v.voided && v.void_by === 'หัวหน้า')
     && round5(uo.voids.reduce((t, v) => t + signedQty(v), 0)) === 0);
  const back1 = uo.shortRecs.find(x => x.id === 'SH1'), back2 = uo.shortRecs.find(x => x.id === 'SH2');
  ok('เอากลับฝั่ง over: short SH1 ค้างกลับเป็น 40 (มาแล้ว 20 เดิมยังอยู่) · SH2 ค้างกลับเป็น 120 · ถอดเลขที่คู่ออก · จดร่องรอยในหมายเหตุ',
     back1 && remainOf(back1) === 40 && back1.done_qty === 20 && statusOf(back1) === 'partial' && back1.receive_entry_id === ''
     && back2 && remainOf(back2) === 120 && back2.done_at === '' && /ยกเลิกคู่ทดแทน 110/.test(back2.note), JSON.stringify(back1));

  // เอากลับฝั่ง short — ยกเลิกรับเข้า + ส่งคืนคู่ · คืนยอดค้างให้เรื่อง over เท่าคู่นั้น
  const us = reopenShortP(r.shortRecs[1], r.entries, { by: 'หัวหน้า', at: now, follows });
  ok('เอากลับฝั่ง short: ยกเลิกรับเข้า + ส่งคืนคู่ · over ค้างกลับมา 110 (คู่อื่นยังอยู่)',
     us.voids.length === 2 && us.voids.some(v => v.kind === 'sendback') && us.overRecs.length === 1
     && remainOf(us.overRecs[0]) === 110 && us.overRecs[0].return_entry_id === backs[0].id && !us.overRecs[0].done, JSON.stringify(us.overRecs[0]));
  /* ⚠️ ค่าติดลบในช่องยอดของแบบ 2 — offsetShorts ทิ้งแถวที่ไม่ใช่ qty > 0 ไปเลย แต่ rtPickSum บนจอบวกค่าติดลบเข้าไปด้วย
   *    ปล่อยผ่าน = "เลขที่จอบอก" ไม่ใช่ "เลขที่ลงสมุด" แบบเงียบ ๆ และเรื่อง over ปิดครบทั้งที่จอบอกว่ายังเหลือค้าง
   *    จึงต้องกันที่ rtProblem (ปุ่มบันทึกกดไม่ได้) + min="0" ที่ช่อง (ผู้ตรวจ #199 รอบ 2 ข้อ 1) */
  {
    const rtProbSrc = appOver.slice(appOver.indexOf('const rtProblem = computed('), appOver.indexOf('const rtReady = computed('));
    ok('แบบ 2 ใส่ยอดติดลบ = ข้อความแดงบอกทางออก + ปุ่มบันทึกกดไม่ได้ (G3) · ช่องยอดมี min="0"',
       /Number\(rt\.pick\[s\.id\]\) < 0/.test(rtProbSrc) && /ติดลบไม่ได้ — ล้างช่องนั้นให้ว่าง/.test(rtProbSrc)
       && /v-model="rt\.pick\[x\.id\]" type="number" step="any" min="0"/.test(htmlOver), rtProbSrc);
    const ovN = { ...makeFollow({ kind: 'over', entity: E, code: 'A1', po: 'TM9269H001', part_no: 'PN-A', qty: 10 }), id: 'OVN' };
    const n1 = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9270H015', qty: 10 }), id: 'SN1' };
    const n2 = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9271H003', qty: 10 }), id: 'SN2' };
    const typed = ['10', '-3'];                                                  // ค่าที่พนักงานพิมพ์ลงสองช่อง
    const onScreen = round5(typed.reduce((t, v) => t + (Number(v) || 0), 0));     // สูตรเดียวกับ rtPickSum ใน app.js
    const rn = offsetShorts(ovN, [{ row: n1, qty: typed[0] }, { row: n2, qty: typed[1] }], { person: 'ก', at, bomOf: NOBOMF });
    ok('ที่ต้องกันตั้งแต่ต้น: ค่าติดลบทำให้ยอดที่ลงสมุดมากกว่ายอดที่จอบอก · เรื่อง over ปิดครบทั้งที่จอบอกว่าเหลือค้าง',
       onScreen === 7 && rn.overRec.done_qty === 10 && statusOf(rn.overRec) === 'done' && rn.entries.length === 2,
       `จอบอก ${onScreen} · ลงสมุด ${rn.overRec.done_qty}`);
  }

  /* ⚠️ ปุ่ม "ยกเลิก" ในการ์ด / แท็บ Log แตะรายการได้ทีละใบ โดยไม่ผ่านปุ่ม "เอากลับ" ของหน้า over/short
   *    คู่ทดแทนผูกกันด้วยเลขที่เท่านั้น ยกเลิกข้างเดียว = ของงอก/หายจากคลังเท่ายอดที่ทดแทน เงียบ ๆ
   *    doVoid จึงต้องรู้จักคู่ แบบเดียวกับที่รู้จัก fracTwins (ผู้ตรวจ #199 รอบ 3 ข้อ 1) */
  {
    const plainRecv = makeEntry({ kind: 'receive', entity: E, material_code: 'A1', qty: 5, lot: 'L1', doc_kind: 'po', doc_ref: 'TM9272H009', person: 'ก' });
    const plainIssue = makeEntry({ kind: 'issue', entity: E, material_code: 'A1', qty: 5, doc_kind: 'po', doc_ref: 'TM9272H009', person: 'ก' });
    const plainBack = sendbackEntry(ov, { qty: 5, person: 'ก', at, reason_code: 'over' });   // ส่งคืน Delta ธรรมดา ไม่มีคู่
    const book = [...r.entries, plainRecv, plainIssue, plainBack];
    ok('pairTwins: ส่งใบส่งคืนของคู่ → ได้ใบรับเข้าคู่ · ส่งใบรับเข้าที่ลงท้าย P → ได้ใบส่งคืนคู่',
       pairTwins(book, backs[0]).length === 1 && pairTwins(book, backs[0])[0].id === recvs[0].id
       && pairTwins(book, recvs[1]).length === 1 && pairTwins(book, recvs[1])[0].id === backs[1].id,
       JSON.stringify(pairTwins(book, backs[0]).map(x => x.id)));
    ok('pairTwins: รายการที่ไม่ใช่คู่ (รับเข้าปกติ · จ่ายออก · ส่งคืน Delta ที่ไม่มีคู่ · ไม่มีใบ) ต้องได้ว่าง',
       pairTwins(book, plainRecv).length === 0 && pairTwins(book, plainIssue).length === 0
       && pairTwins(book, plainBack).length === 0 && pairTwins(book, null).length === 0);
    ok('pairTwins: ใบคู่ที่ถูกยกเลิกไปแล้ว ไม่ถูกนับซ้ำ',
       pairTwins(book.map(x => x.id === recvs[0].id ? { ...x, voided: true } : x), backs[0]).length === 0);
    // คงคลังรวมของสมุด (นับแค่ที่ยังไม่ยกเลิก) ก่อน / หลังยกเลิกข้างเดียว เทียบกับยกเลิกพร้อมคู่
    const bal = list => round5(list.filter(e => !e.voided).reduce((t, e) => t + signedQty(e), 0));
    const pairOnly = r.entries.filter(e => e.id === backs[0].id || e.id === recvs[0].id);
    const oneSide = pairOnly.map(e => e.id === backs[0].id ? { ...e, voided: true } : e);
    const bothSides = pairOnly.map(e => pairTwins(pairOnly, pairOnly[0]).some(t => t.id === e.id) || e.id === pairOnly[0].id
                                        ? { ...e, voided: true } : e);
    ok('ยกเลิกข้างเดียวทำให้คงคลังเพี้ยนเท่ายอดที่ทดแทน · ยกเลิกพร้อมคู่แล้วคงคลังไม่ขยับ',
       bal(pairOnly) === 0 && bal(oneSide) === 40 && bal(bothSides) === 0, `${bal(oneSide)}`);
    ok('doVoid ของแท็บ Log / การ์ด เรียก pairTwins จริง และยกเลิกคู่ไปพร้อมกัน (ไม่ลบ · B1) · กล่องยืนยันบอกก่อนกด (G3)',
       /const mates = pairTwins\(entries\.value, src\);[\s\S]{0,200}const pr = mates\.map\(t => voidEntry\(t, \{ by, reason: `ยกเลิกคู่ทดแทน short ที่คู่กัน: \$\{reason\}` \}\)\)/.test(appOver)
       && /all: \[v, \.\.\.tw, \.\.\.pr\]/.test(appOver) && /db\.put\('entries', all\)/.test(appOver)
       && /const voidPairs = computed\(/.test(appOver) && /voidPairs,/.test(appOver)
       && /v-if="voidPairs\.length"/.test(htmlOver) && /คงคลังจึงไม่ขยับ/.test(htmlOver),
       appOver.slice(appOver.indexOf('async function doVoid()'), appOver.indexOf('async function doVoid()') + 900));

    // กล่องยืนยันของ "เอากลับ" ต้องแยกคู่ทดแทน (คงคลังไม่ขยับ) ออกจากรายการเดี่ยว (ผู้ตรวจ #199 รอบ 4 ข้อสังเกต 4)
    const sp = splitPairs([backs[0], recvs[0], plainBack, plainRecv, null]);
    ok('splitPairs: คู่ทดแทนนับเป็น 1 คู่ (ใบส่งคืน) · ส่งคืน Delta / รับเข้าปกติเป็นรายการเดี่ยว',
       sp.pairs.length === 1 && sp.pairs[0].id === backs[0].id
       && sp.singles.length === 2 && sp.singles.some(x => x.id === plainBack.id) && sp.singles.some(x => x.id === plainRecv.id),
       JSON.stringify(sp));
    const half = splitPairs([recvs[0]]);
    ok('splitPairs: ใบรับเข้าลงท้าย P ที่คู่ไม่อยู่ในชุด → เป็นรายการเดี่ยว (ไม่หายจากกล่อง)',
       half.pairs.length === 0 && half.singles.length === 1);
    ok('ปุ่มเอากลับทั้งสองฝั่งเรียก splitPairs · คู่ทดแทนบอกว่า "ยอดคงคลังไม่เปลี่ยน"',
       (appOver.match(/const \{ pairs, singles \} = splitPairs\(voids\);/g) || []).length === 2
       && (appOver.match(/ยอดคงคลังไม่เปลี่ยน · ยอดค้างของเรื่อง (short|over) กลับมา/g) || []).length === 2);
  }

  // แบบ 1 ของออกจากคลังจริง → rtWarn ต้องส่งคงคลังหลังคืน ไม่ใช่ 0 ตายตัว (ผู้ตรวจ #199 รอบ 4 ข้อสังเกต 2)
  ok('rtWarn: แบบ 1 ส่ง after = คงคลัง − ยอดคืน · แบบ 2 ส่ง 0 (คงคลังไม่ขยับ)',
     /const after = rt\.mode === 1 \? round5\(rtBook\.value - rtQty\.value\) : 0;/.test(appOver)
     && /returnOverWarn\(\{ after, short,/.test(appOver) && !/returnOverWarn\(\{ after: 0/.test(appOver));
  ok('returnOverWarn: after ติดลบขึ้นเตือน (ไม่บล็อก — เป็นข้อความเฉย ๆ)',
     returnOverWarn({ after: -3, qty: 5 }).includes('ยอดคงคลังจะติดลบเป็น -3'));

  const plainArr = arriveShort(s2, { bom: NOBOM, person: 'ก', at, date: '2026-11-27' });
  const plainUndo = reopenShortP(plainArr.rec, [plainArr.entry, ...r.entries], { by: 'ก', follows });
  ok('รับเข้าจาก "มาแล้ว" ปกติ (ไม่มีคู่) เอากลับแล้วยกเลิกแค่ใบนั้น ไม่แตะเรื่อง over',
     plainUndo.voids.length === 1 && plainUndo.voids[0].id === plainArr.entry.id && plainUndo.overRecs.length === 0);
}

console.log('\n=== RT3. คืนของ แบบ 3 — PC return (เจ้าของสั่ง 27 พ.ย. 2026) ===');
{
  const E = 'TUE-H', at = '2026-11-28T03:00:00.000Z';
  const ov = { ...makeFollow({ kind: 'over', entity: E, code: 'A1', po: 'TM9269H001', part_no: 'PN-A', qty: 20 }), id: 'OV3' };
  const sh = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9272H001', part_no: 'PN-B', qty: 10 }), id: 'SH3' };
  throws('"Short 5.4" ในหมายเหตุ = เพดาน · ใส่ 6 = โยน', () => offsetShorts(ov, [{ row: sh, qty: 6, cap: 5.4, tag: 'PC RETURN' }], { person: 'ก', at, bomOf: NOBOMF }), 'PC return ได้ไม่เกิน 5.4');
  const r = offsetShorts(ov, [{ row: sh, qty: 5.4, cap: 5.4, tag: 'MC RETURN' }], { person: 'ก', at, bomOf: NOBOMF });
  ok('ใส่ไม่เกินเพดานได้คู่เหมือนแบบ 2 · หมายเหตุทั้งคู่ติดป้าย MC RETURN ให้ตามรอยได้',
     r.entries.length === 2 && r.entries.every(e => e.qty === 5.4 && e.note.includes('(คืนของ · MC RETURN)'))
     && remainOf(r.shortRecs[0]) === 4.6, JSON.stringify(r.entries.map(e => e.note)));
  ok('ไม่ส่ง tag (แบบ 2) = หมายเหตุเดิม "(คืนของ)"',
     offsetShorts(ov, [{ row: sh, qty: 1 }], { person: 'ก', at, bomOf: NOBOMF }).entries.every(e => e.note.endsWith('(คืนของ)')));
  ok('จอ: แบบ 2 / 3 แยกกันด้วย pcReturnIndex · เรื่องเดียวอยู่แบบเดียว · แบบ 3 ส่ง cap + tag เข้า offsetShorts',
     /const rtList = computed\(\(\) => \(rt\.mode === 1 \? \[\] : rtShorts\.value\.filter\(s => !!rtPcOf\(s\) === \(rt\.mode === 3\)\)\)\);/.test(appOver)
     && /const rtPcIdx = computed\(\(\) => pcReturnIndex\(pos\.value\)\);/.test(appOver)
     && /cap: rtCapPo\(s\), tag: rtPcOf\(s\)\.kind \+ ' RETURN'/.test(appOver)
     && /const big = rtList\.value\.find\(s => round5\(Number\(rt\.pick\[s\.id\]\) \|\| 0\) > rtCap\(s\)\);/.test(appOver));
  ok('จอ: ปุ่มแบบ 3 + ตารางโชว์หมายเหตุจากไฟล์ PO เป็นหลักฐาน · แบบ 2 บอกว่ามีกี่ PO อยู่แบบ 3',
     htmlOver.includes('@click="rt.mode = 3">3 · PC return') && htmlOver.includes('{{ rtPcOf(x).text }}')
     && htmlOver.includes('<tr v-for="x in rtList"') && !htmlOver.includes('<tr v-for="x in rtShorts"')
     && htmlOver.includes('อยู่ในแบบ 3</div>'));
  ok('นำเข้าไฟล์ PO ซ้ำ: แถวเดิมที่หมายเหตุ L เปลี่ยนถูกเขียนลงเครื่อง (ติดธงซิงค์) และแทนที่ตัวบนจอ',
     /plan\.noteUpd = poNoteUpdates\(p\.pos, pos\.value\)/.test(appOver) && /await db\.put\('pos', \[\.\.\.rows, \.\.\.upd\]\);/.test(appOver)
     && /pos\.value\.splice\(i, 1, u\)/.test(appOver));

  /* เพดาน "Short N" เป็นยอดรวม ไม่ใช่ต่อการกดบันทึกหนึ่งครั้ง (ผู้ตรวจ #205 รอบ 2 ข้อ 1)
   * เดิมเทียบ cap ดิบทุกรอบ → กดเต็มเพดานรอบแรก ยอดค้างของ short ลดลง
   * รอบถัดไป cap กลายเป็นยอดค้างที่เหลือ แล้วผ่านด่านอีกครั้ง รวมแล้วทะลุที่ Delta แจ้ง */
  const CAP = 5.4;
  const capOf = (book, s) => pcCapLeft(book, s, CAP);
  ok('pcCapLeft: ยังไม่เคยทดแทน = เพดานเต็ม · ไม่มีเพดานในหมายเหตุ (null) = null',
     capOf([], sh) === CAP && pcCapLeft([], sh, null) === null && pairedInQty([], sh) === 0);

  // รอบ 1 — ใส่เต็มเพดาน 5.4 (ยอด short ค้าง 10 → เหลือ 4.6)
  const g1 = offsetShorts(ov, [{ row: sh, qty: CAP, cap: capOf([], sh), tag: 'PC RETURN' }], { person: 'ก', at, bomOf: NOBOMF });
  const book1 = g1.entries, sh1 = g1.shortRecs[0], ov1 = g1.overRec;
  ok('pairedInQty: นับยอดที่ทดแทนไปแล้วจากคู่ในสมุด (ใบรับเข้าที่เลขที่ลงท้าย P + มีใบส่งคืนคู่)',
     pairedInQty(book1, sh1) === CAP && remainOf(sh1) === 4.6, `${pairedInQty(book1, sh1)}`);
  ok('pcCapLeft: เพดานที่เหลือหลังรอบแรก = 0 (เทียบกับยอด short ที่ยังค้าง 4.6 — จอต้องยังโชว์ "ได้ไม่เกิน 0")',
     capOf(book1, sh1) === 0);
  throws('กดรอบสองติด: เพดานสะสมเต็มแล้ว ทดแทนยอดที่เหลือต่อไม่ได้',
         () => offsetShorts(ov1, [{ row: sh1, qty: 4.6, cap: capOf(book1, sh1), tag: 'PC RETURN' }], { person: 'ก', at, bomOf: NOBOMF }),
         'PC return ได้ไม่เกิน 0');

  // ทดแทนบางส่วนแล้วกดต่อ — เพดานที่เหลือต้องเป็นส่วนต่าง ไม่ใช่เพดานเต็มอีกรอบ
  const g2 = offsetShorts(ov, [{ row: sh, qty: 2, cap: capOf([], sh), tag: 'PC RETURN' }], { person: 'ก', at, bomOf: NOBOMF });
  const book2 = g2.entries, sh2 = g2.shortRecs[0];
  ok('ทดแทนบางส่วน 2 → เพดานเหลือ 3.4', capOf(book2, sh2) === 3.4, `${capOf(book2, sh2)}`);
  throws('รอบสองใส่ 4 (รวม 6 เกินเพดาน 5.4) = โยน',
         () => offsetShorts(g2.overRec, [{ row: sh2, qty: 4, cap: capOf(book2, sh2), tag: 'PC RETURN' }], { person: 'ก', at, bomOf: NOBOMF }),
         'PC return ได้ไม่เกิน 3.4');
  ok('รอบสองใส่ 3.4 (รวมพอดีเพดาน) ผ่าน · ยอดรวมที่ทดแทนทั้งสองรอบ = 5.4',
     (() => {
       const g3 = offsetShorts(g2.overRec, [{ row: sh2, qty: 3.4, cap: capOf(book2, sh2), tag: 'PC RETURN' }], { person: 'ก', at, bomOf: NOBOMF });
       const all = [...book2, ...g3.entries];
       return pairedInQty(all, g3.shortRecs[0]) === CAP && capOf(all, g3.shortRecs[0]) === 0;
     })());
  // ยกเลิกคู่แล้วเพดานต้องคืนมา ไม่งั้นแก้รายการผิดแล้วทำต่อไม่ได้
  ok('ยกเลิกคู่ (ส่งคืนถูกยกเลิก) → ไม่นับเป็นยอดที่ทดแทนแล้ว เพดานกลับมาเต็ม',
     capOf(book1.map(e => e.kind === 'sendback' ? { ...e, voided: true } : e), sh1) === CAP);
  ok('pairedInQty: คู่ของ PO / รหัส / นิติบุคคลอื่น ไม่ถูกนับรวม (A3)',
     pairedInQty(book1, { ...sh1, po: 'TM9999H001' }) === 0
     && pairedInQty(book1, { ...sh1, code: 'ZZ' }) === 0
     && pairedInQty(book1, { ...sh1, entity: 'OTHER' }) === 0);

  /* เพดานเป็นยอดรวมของ PO + รหัส ไม่ใช่ต่อเรื่อง short (ผู้ตรวจ #205 รอบ 3 ข้อ 1)
   * PO + รหัสเดียวกันมีเรื่องเปิดค้างสองใบได้ ถ้าเทียบ cap ทีละแถว ทั้งสองแถวได้เพดานเต็มใบละ
   * แล้วรวมกันทะลุที่ Delta แจ้งในการกดบันทึกครั้งเดียว โดยไม่มีด่านไหนฟ้อง */
  {
    const shA = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9272H001', part_no: 'PN-B', qty: 10 }), id: 'SH3A' };
    const shB = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9272H001', part_no: 'PN-B', qty: 10 }), id: 'SH3B' };
    const pick = (a, b) => [{ row: shA, qty: a, cap: CAP, tag: 'PC RETURN' },
                            { row: shB, qty: b, cap: CAP, tag: 'PC RETURN' }];
    throws('เรื่อง short สองใบของ PO + รหัสเดียวกัน ใส่ใบละเต็มเพดานในการกดครั้งเดียว = โยน',
           () => offsetShorts(ov, pick(CAP, CAP), { person: 'ก', at, bomOf: NOBOMF }), 'รวมทุกเรื่องของ PO นี้ 10.8 เกินเพดาน 5.4');
    throws('สองใบรวมเกินเพดานแม้ใบละไม่เกิน (3 + 3 = 6) = โยน',
           () => offsetShorts(ov, pick(3, 3), { person: 'ก', at, bomOf: NOBOMF }), 'เกินเพดาน 5.4');
    const okPair = offsetShorts(ov, pick(3, 2.4), { person: 'ก', at, bomOf: NOBOMF });
    ok('สองใบรวมพอดีเพดาน (3 + 2.4) ผ่าน · ลงคู่ครบสี่รายการ ยอดรวมที่ทดแทน = เพดาน',
       okPair.entries.length === 4 && okPair.shortRecs.length === 2
       && round5(okPair.entries.filter(e => e.kind === 'receive').reduce((t, e) => t + e.qty, 0)) === CAP,
       JSON.stringify(okPair.entries.map(e => `${e.kind}:${e.qty}`)));
    ok('เรื่องของ PO อื่นในชุดเดียวกันใช้เพดานของตัวเอง ไม่ถูกรวมข้าม PO',
       offsetShorts(ov, [{ row: shA, qty: CAP, cap: CAP, tag: 'PC RETURN' },
                         { row: { ...shB, po: 'TM9999H001' }, qty: CAP, cap: CAP, tag: 'PC RETURN' }],
                    { person: 'ก', at, bomOf: NOBOMF }).entries.length === 4);
    ok('แบบ 2 (ไม่ส่ง cap) สองใบของ PO เดียวกันยังไม่ถูกบังคับเพดาน ผลเท่าเดิม',
       offsetShorts(ov, [{ row: shA, qty: 9 }, { row: shB, qty: 9 }], { person: 'ก', at, bomOf: NOBOMF }).entries.length === 4);
  }

  ok('จอ: rtCap หักยอดที่กรอกไว้ในแถวอื่นของ PO + รหัสเดียวกัน · ส่งเพดานของ PO (rtCapPo) เข้าชั้นตรรกะ ไม่ใช่เพดานที่หักแล้ว',
     /const rtOtherPick = s => round5\(rtList\.value\.reduce\(/.test(appOver)
     && /Math\.min\(remainOf\(s\), Math\.max\(0, round5\(left - rtOtherPick\(s\)\)\)\)/.test(appOver)
     && /const left = rt\.mode === 3 \? \(rtCapIdx\.value\.get\(s\.id\) \|\| \{\}\)\.left : null;/.test(appOver)
     && /rtOtherPick\(big\) > 0 \? `แถวอื่นของ PO นี้ใส่ไว้/.test(appOver));

  ok('จอ: rtCap หักยอดที่ทดแทนไปแล้วผ่าน pcCapLeft (ไม่เทียบเพดานดิบ) · ตารางโชว์ "ทดแทนไปแล้ว"',
     /done: pairedInQty\(entries\.value, s\), left: pcCapLeft\(entries\.value, s, \(rtPcOf\(s\) \|\| \{\}\)\.cap\)/.test(appOver)
     && /const rtDone = s => \(rtCapIdx\.value\.get\(s\.id\) \|\| \{\}\)\.done \|\| 0;/.test(appOver)
     && /const left = rt\.mode === 3 \? \(rtCapIdx\.value\.get\(s\.id\) \|\| \{\}\)\.left : null;/.test(appOver)
     && !/Math\.min\(remainOf\(s\), pc\.cap\)/.test(appOver)
     && /rtDone,/.test(appOver)
     && htmlOver.includes('ทดแทนไปแล้ว {{ mrpNum(rtDone(x)) }}'));
}

console.log('\n=== SPL. แยกปุ่ม ยกเลิกแล้ว / ไม่ติดตามแล้ว (เจ้าของสั่ง 28 พ.ย. 2026) ===');
{
  const E = 'TUE-H';
  const base = { kind: 'short', entity: E, voided: true, qty: 5, unit: 'PCE' };
  const c1 = { ...base, id: 'C1', po: 'P1', code: 'A1', void_reason: CANCEL_MARK + ' — ของไม่มาแล้ว', void_at: '2026-11-20T01:00:00.000Z' };
  const k1 = { ...base, id: 'K1', po: 'P2', code: 'A1', void_reason: SKIP_MARK + ' — ขาดเศษนิดเดียว', void_at: '2026-11-21T01:00:00.000Z' };
  // คู่เดียวกันหยุดสองรอบ: รอบเก่ายกเลิก รอบใหม่ไม่ติดตาม → อยู่ปุ่มไม่ติดตามแล้วปุ่มเดียว (รอบล่าสุด)
  const oldC = { ...base, id: 'C0', po: 'P3', code: 'A1', void_reason: CANCEL_MARK + ' — รอบแรก', void_at: '2026-11-10T01:00:00.000Z' };
  const newK = { ...base, id: 'K3', po: 'P3', code: 'A1', void_reason: SKIP_MARK + ' — รอบสอง', void_at: '2026-11-22T01:00:00.000Z' };
  const all = [c1, k1, oldC, newK];
  // แยกปุ่มแบบเดียวกับจอ (fsStopHit): x.mark === ปุ่มที่เลือก · ไม่ส่ง = รายการเต็มของตัวนับ
  const ids = o => stoppedShorts(all, { entity: E }).filter(x => !o.mark || x.mark === o.mark).map(x => x.s.id).join();
  ok('แยกด้วย mark: cancel = เฉพาะยกเลิก · skip = เฉพาะไม่ติดตาม · ไม่ส่ง = ทั้งหมดเหมือนเดิม',
     ids({ mark: 'cancel' }) === 'C1' && ids({ mark: 'skip' }) === 'K3,K1' && ids({}) === 'K3,K1,C1', [ids({ mark: 'cancel' }), ids({ mark: 'skip' }), ids({})].join(' | '));
  ok('หยุดสองรอบ: รอบเก่า (ยกเลิก) ไม่โผล่ในปุ่มยกเลิกแล้ว — กรองหลังเลือกรอบล่าสุด', !ids({ mark: 'cancel' }).includes('C0'));
  ok('stopCounts นับแยกสองปุ่ม · รวมกัน = ตัวนับเดิม',
     JSON.stringify(stopCounts(stoppedShorts(all, { entity: E }))) === JSON.stringify({ cancel: 1, skip: 2 })
     && JSON.stringify(stopCounts(undefined)) === JSON.stringify({ cancel: 0, skip: 0 }));
  ok('isStopSeg: เฉพาะ cancel / skip', isStopSeg('cancel') && isStopSeg('skip') && !isStopSeg('stop') && !isStopSeg('done') && !isStopSeg('open'));
  ok('ป้ายปุ่มบอกสถานะ (ยกเลิกแล้ว · ไม่ติดตามแล้ว) ไม่ซ้ำชื่อปุ่มกดในแถว',
     ['short', 'over'].every(k => FOLLOW_SEG[k].slice(3).map(x => x.label).join() === 'ยกเลิกแล้ว,ไม่ติดตามแล้ว'));
  const appSp = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: รายการของปุ่มที่กดกรองด้วย mark ก่อนค้น · ทั้ง short และ over',
     appSp.includes('filterPick(fsStopped.value.filter(x => x.mark === fsSeg.value)')
     && appSp.includes('filterPick(foStopped.value.filter(x => x.mark === foSeg.value)')
     && appSp.includes('...stopCounts(foStopped.value)'));
}

console.log('\n=== LVS. ยกเลิกรายการที่ Log แล้วเรื่อง over / short ถอยตาม (เจ้าของเลือกแบบ ก · 2 ธ.ค. 2026) ===');
{
  const E = 'TUE-H', at = '2026-12-02T03:00:00.000Z';
  const ov = { ...makeFollow({ kind: 'over', entity: E, code: 'A1', po: 'TM526AH197', part_no: 'PN-A', qty: 20 }), id: 'OVL' };
  // แบบ 1 คืน Delta ครบ แล้วยกเลิกส่งคืนที่ Log → กลับไปรอคืนเต็มยอด (เคสจริง TM526AH197)
  const r1 = returnOver(ov, { qty: 20, person: 'ก', at });
  const back1 = storiesOfVoid([r1.entry], [r1.rec], { by: 'ข', at });
  ok('แบบ 1: ยกเลิกส่งคืนที่ Log → เรื่อง over กลับไปค้างเต็มยอด · ตัดเลขที่ที่ผูกออก · จดร่องรอยว่าใครถอย',
     back1.length === 1 && statusOf(back1[0]) === 'open' && remainOf(back1[0]) === 20 && back1[0].return_entry_id === ''
     && !back1[0].done_at && back1[0].note.includes('ยกเลิกรายการที่ผูกไว้ 20') && back1[0].note.includes('โดย ข'),
     JSON.stringify(back1[0]));
  ok('ไม่แก้เรื่องเดิมในมือ (คืนสำเนาใหม่)', r1.rec.done_qty === 20 && r1.rec.return_entry_id === r1.entry.id);
  // คืนสองรอบ ยกเลิกรอบเดียว → เหลือคืนแล้วเท่ารอบที่ยังอยู่
  const a = returnOver(ov, { qty: 8, person: 'ก', at }), b = returnOver(a.rec, { qty: 12, person: 'ก', at });
  const back2 = storiesOfVoid([a.entry], [b.rec], { by: 'ข', at })[0];
  ok('คืนสองรอบ (8 + 12) ยกเลิกรอบแรก → คืนแล้ว 12 · ค้าง 8 · เลขที่ของรอบหลังยังผูกอยู่',
     back2.done_qty === 12 && statusOf(back2) === 'partial' && remainOf(back2) === 8 && back2.return_entry_id === b.entry.id,
     JSON.stringify(back2));
  // short กด "มาแล้ว" แล้วยกเลิกรับเข้าที่ Log
  const sh = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'TM9272H001', part_no: 'PN-B', qty: 10 }), id: 'SHL' };
  const ar = arriveShort(sh, { bom: NOBOM, qty: 10, person: 'ก', date: '2026-12-01', at: '2026-12-01T03:00:00.000Z', now: at });
  const back3 = storiesOfVoid([ar.entry], [ar.rec], { by: 'ข', at })[0];
  ok('short "มาแล้ว": ยกเลิกรับเข้าที่ Log → เรื่อง short กลับไปรอของ', statusOf(back3) === 'open' && remainOf(back3) === 10 && back3.receive_entry_id === '');
  // แบบ 2: ยกเลิกใบส่งคืน → คู่รับเข้าถูกยกเลิกตาม (pairTwins) → ทั้ง over และ short ถอย
  const off = offsetShorts(ov, [{ row: sh, qty: 4 }], { person: 'ก', at, bomOf: NOBOMF });
  const back4 = storiesOfVoid(off.entries, [off.overRec, ...off.shortRecs], { by: 'ข', at });
  ok('แบบ 2: ยกเลิกคู่ทดแทน (ส่งคืน + รับเข้า) → over ค้างกลับ 20 · short ค้างกลับ 10',
     back4.length === 2 && remainOf(back4.find(f => f.kind === 'over')) === 20 && remainOf(back4.find(f => f.kind === 'short')) === 10,
     JSON.stringify(back4.map(f => [f.kind, f.done_qty])));
  ok('A3: เรื่องของนิติบุคคลอื่นที่เลขที่ตรงกันไม่ถูกแตะ', storiesOfVoid([{ ...r1.entry, entity: 'OTHER' }], [r1.rec]).length === 0);
  ok('เรื่องที่ยกเลิกไปแล้ว · รายการที่ไม่ได้ผูกกับเรื่องไหน · ว่าง = ไม่แตะ',
     storiesOfVoid([r1.entry], [{ ...r1.rec, voided: true }]).length === 0
     && storiesOfVoid([{ id: 'zzz', entity: E, qty: 1 }], [r1.rec]).length === 0 && storiesOfVoid(null, null).length === 0);
  const vr = reopenOver(r1.rec, [r1.entry], { by: 'ข', at });
  ok('เอากลับที่หน้า over ยังทำงานเหมือนเดิม (ใช้ตัวถอยตัวเดียวกัน)', statusOf(vr.rec) === 'open' && vr.voids.length === 1);
  ok('จอ: กล่องยกเลิกคิดเรื่องที่จะถอยจากใบที่กด + ใบที่ยกเลิกตาม · ตอนกดบันทึกเรื่องผ่าน fsPut',
     /const voidStories = computed\(\(\) => \{/.test(appOver) && appOver.includes('storiesOfVoid([src, ...voidTwins.value, ...voidPairs.value], shorts.value)')
     && /const st = storiesOfVoid\(all, shorts\.value, \{ by \}\);\s*for \(const s of st\) await fsPut\(s\);/.test(appOver));
  ok('จอ: กล่องยกเลิกโชว์ยอดก่อน → หลัง ของแต่ละเรื่อง · ไม่บอกให้ไปกด "เอากลับ" แทนแล้ว',
     htmlOver.includes('<div class="msg warn" v-if="voidStories.length"') && htmlOver.includes('{{ mrpNum(x.before.done_qty) }} → {{ mrpNum(x.after.done_qty) }}')
     && !htmlOver.includes('ถ้าต้องการเปิดเรื่อง over / short กลับมาด้วย'));
}

console.log('\n=== คืนของ → หน้ายอดคงคลัง → ปุ่มกลับ (#227) ===');
{
  const ov = makeFollow(base({ kind: 'over', part_no: '2870627900', qty: 5 }));
  ok('returnBackProblem: เรื่องยังค้าง นิติบุคคลตรง = เปิดกลับได้', returnBackProblem(ov, E) === '');
  ok('returnBackProblem: คืนไปบางส่วน = ยังเปิดได้', returnBackProblem({ ...ov, done_qty: 2 }, E) === '');
  ok('returnBackProblem: ไม่เจอเรื่อง', returnBackProblem(undefined, E) === 'ไม่เจอเรื่องนี้แล้ว');
  const done = returnBackProblem({ ...ov, done_qty: 5 }, E);
  ok('returnBackProblem: คืนครบแล้ว → บอกปุ่มกรอง "คืนแล้ว"', done.includes('คืนครบแล้ว') && done.includes('"คืนแล้ว"'), done);
  const cx = returnBackProblem(cancelOver(ov, { by: 'หัวหน้า', why: 'ยอดน้อยมาก' }), E);
  ok('returnBackProblem: ยกเลิกเรื่อง (ยังค้าง > 0) → ไม่เปิด · บอกปุ่มกรอง "ยกเลิกแล้ว" (ผู้ตรวจ #227 ข้อ 1)',
     cx.includes('ยกเลิก') && cx.includes('"ยกเลิกแล้ว"'), cx);
  const sk = returnBackProblem({ ...ov, voided: true, void_reason: SKIP_MARK }, E);
  ok('returnBackProblem: ไม่ติดตาม → ไม่เปิด · บอกปุ่มกรอง "ไม่ติดตามแล้ว"', sk.includes('"ไม่ติดตามแล้ว"'), sk);
  const ent = returnBackProblem(ov, 'TUE-A');
  ok('returnBackProblem: หัวจอสลับนิติบุคคลไปแล้ว → ไม่เปิด · บอกให้สลับกลับ (ผู้ตรวจ #227 ข้อ 2 · A3)',
     ent.includes(E) && ent.includes('เปลี่ยนนิติบุคคล'), ent);

  const appR = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlR = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok('กล่องคืนของ: "คงคลังตอนนี้" เป็นปุ่ม → rtGoStock',
     /<button type="button" class="rt-go" data-rtgo @click="rtGoStock">/.test(htmlR));
  ok('หน้ายอดคงคลัง: ปุ่มกลับไปกล่องคืนของ ขึ้นเมื่อมาจากกล่อง',
     /<button v-if="rtBack" [^>]*@click="rtBackGo" data-rtback>← กลับไปกล่องคืนของ<\/button>/.test(htmlR));
  ok('rtGoStock: จำกล่อง + ตัวกรองเดิม ก่อนย้ายแท็บ · ไปราย P/N ค้นรหัส ติ๊กยอดศูนย์ + PO ที่ปิดแล้ว',
     /function rtGoStock\(\) \{[\s\S]{0,300}rtBack\.value = \{ tab: tab\.value, rt: \{ \.\.\.rt, pick: \{ \.\.\.rt\.pick \} \},[\s\S]{0,220}rt\.row = null;[\s\S]{0,60}tab\.value = 'bal';\s*balView\.value = 'pn';[^\n]*\n\s*balZero\.value = true; bpClosed\.value = true; balQ\.value = String\(row\.code\);/.test(appR));
  ok('rtBackGo: คืนตัวกรอง · อ่านเรื่องล่าสุดตาม id · ผ่าน returnBackProblem ก่อนเปิดกล่อง',
     /function rtBackGo\(\) \{[\s\S]{0,160}balQ\.value = b\.q; balZero\.value = b\.zero; bpClosed\.value = b\.closed; balView\.value = b\.view;\s*tab\.value = b\.tab;[\s\S]{0,400}const row = shorts\.value\.find\(s => s\.id === b\.rt\.row\.id\);\s*const why = returnBackProblem\(row, entity\.value\);\s*if \(why\) \{ flash\(why, true\); return; \}\s*Object\.assign\(rt, b\.rt, \{ row, busy: false \}\);/.test(appR));
  ok('ไป-กลับคงคลัง: จำปุ่มกลับไป MRP + แถวที่ปักหมุด แล้วคืนหลังย้ายแท็บกลับ (ผู้ตรวจ #227 รอบ 2 ข้อ 4)',
     /view: balView\.value,\s*mrp: mrpBack\.value, pin: followPin\.value \};/.test(appR)
     && /tab\.value = b\.tab;\s*mrpBack\.value = b\.mrp; followPin\.value = b\.pin;/.test(appR));
  ok('ออกจากหน้ายอดคงคลังแล้วปุ่มกลับหาย', appR.includes("watch(tab, k => { if (k !== 'bal') rtBack.value = null; });"));
}

console.log('\n=== FSB. "เอากลับ" ยกเลิกล้างเศษที่ทำหลังใบที่ถูกยกเลิกด้วย (เจ้าของสั่ง 5 ธ.ค. 2026) ===');
{
  const { fracSweep, poStockOf } = await import('../v2/core/balance.js');
  const E = 'TUE-H', one = () => 1;
  const mkE = o => makeEntry({ entity: E, person: 'ก', material_code: 'A1', ...o });
  const R = mkE({ kind: 'receive', qty: 450, lot: 'L', doc_ref: 'POS', at: '2026-12-01T03:00:00.000Z' });
  const I = mkE({ kind: 'issue', qty: 437.10025, doc_ref: 'POS', at: '2026-12-02T03:00:00.000Z' });
  const ov = { ...makeFollow({ kind: 'over', entity: E, code: 'A1', po: 'POS', part_no: 'PN-A', qty: 12.89975 }), id: 'OVF' };
  const r1 = returnOver(ov, { qty: 12, person: 'ก', at: '2026-12-03T03:00:00.000Z' });
  const fr = fracSweep([R, I, r1.entry], E, 'POS', ['A1'], one, { person: 'ก', at: '2026-12-04T03:00:00.000Z' });
  const book = [R, I, r1.entry, ...fr];
  const back = reopenOver(r1.rec, book, { by: 'ข', follows: [r1.rec] });
  const after = book.map(e => [...back.voids, ...back.fracs].find(v => v.id === e.id) || e);
  ok('over เอากลับ: ยกเลิกใบคืน + ล้างเศษที่ทำหลังใบนั้น · ยอด PO กลับเป็นยอดดิบ 12.89975 · ร่องรอยบอกว่าใครยกเลิก',
     fr.length === 1 && back.voids.length === 1 && back.fracs.length === 1 && back.fracs[0].id === fr[0].id && back.fracs[0].voided
     && poStockOf(after, E, 'POS').get('A1').bal === 12.89975 && /เอาเรื่อง over กลับ/.test(back.fracs[0].void_reason || ''),
     JSON.stringify(back.fracs[0] || null));
  const none = reopenOver(r1.rec, [R, I, r1.entry], { by: 'ข', follows: [r1.rec] });
  ok('ไม่มีล้างเศษหลังใบนั้น = fracs ว่าง', Array.isArray(none.fracs) && none.fracs.length === 0);
  // short กด "มาแล้ว" 0.9 → เศษ → ล้าง → เอากลับ
  const sh = { ...makeFollow({ kind: 'short', type: 'ขาด', entity: E, code: 'A1', po: 'POQ', part_no: 'PN-B', qty: 2 }), id: 'SHF' };
  const R3 = mkE({ kind: 'receive', qty: 9, lot: 'L', doc_ref: 'POQ', at: '2026-12-01T03:00:00.000Z' });
  const I3 = mkE({ kind: 'issue', qty: 10, doc_ref: 'POQ', at: '2026-12-02T03:00:00.000Z' });
  const ar = arriveShort(sh, { bom: NOBOM, qty: 1.4, person: 'ก', date: '2026-12-03', at: '2026-12-03T03:00:00.000Z', now: '2026-12-03T03:00:00.000Z' });
  const fr3 = fracSweep([R3, I3, ar.entry], E, 'POQ', ['A1'], one, { person: 'ก', at: '2026-12-04T03:00:00.000Z' });
  const b3 = reopenShort(ar.rec, [R3, I3, ar.entry, ...fr3], { by: 'ข', follows: [ar.rec] });
  ok('short เอากลับ: ยกเลิกรับเข้า "มาแล้ว" + ล้างเศษที่ทำหลังใบนั้น',
     fr3.length === 1 && b3.voids.length === 1 && b3.fracs.length === 1 && b3.fracs[0].id === fr3[0].id,
     JSON.stringify({ fr3: fr3.length, v: b3.voids.length, f: (b3.fracs || []).length }));
  ok('จอ: fsReopen / foReopen บันทึกล้างเศษที่ยกเลิกตาม · กล่องยืนยันบอกก่อนกด · ข้อความเด้งบอกจำนวน',
     /const \{ rec, voids, fracs, overRecs \} = reopenShort\(/.test(appOver) && /const \{ rec, voids, fracs, shortRecs \} = reopenOver\(/.test(appOver)
     && (appOver.match(/await db\.put\('entries', \[\.\.\.voids, \.\.\.fracs\]\);/g) || []).length === 2
     && (appOver.match(/\+ fracMsg\(fracs\)/g) || []).length === 2
     && (appOver.match(/ยกเลิกล้างเศษที่คู่กัน \$\{fracs\.length\} รายการ/g) || []).length === 2
     && appOver.includes('const neg = negAfterVoids(entries.value, [...voids, ...fracs]);'));
}

console.log('\n=== PBB. ชี้ป้าย ได้มาบางส่วน / คืนไปบางส่วน = bubble บอกว่าเรื่องไหน (เจ้าของขอ 6 ธ.ค. 2026) ===');
{
  const { partialList } = await import('../v2/master/follow.js');
  const E = 'TUE-H';
  const mk = (kind, po, code, qty, done_qty, extra = {}) => ({ ...makeFollow({ kind, type: 'ขาด', entity: E, po, code, part_no: 'PN', qty }),
    id: `${kind}-${po}-${code}`, done_qty, ...extra });
  const rows = [
    mk('short', 'PO-B', 'C2', 10, 4), mk('short', 'PO-A', 'C9', 5, 2), mk('short', 'PO-A', 'C1', 8, 3),
    mk('short', 'PO-C', 'C1', 6, 0), mk('short', 'PO-D', 'C1', 6, 6, { done: true }),            // ค้างเต็ม · ปิดแล้ว = ไม่ใช่บางส่วน
    mk('short', 'PO-E', 'C1', 6, 2, { voided: true }), mk('short', 'PO-F', 'C1', 6, 2, { entity: 'OTHER' }),
    mk('over', 'PO-G', 'C1', 12, 5)
  ];
  const sl = partialList(rows, { kind: 'short', entity: E }), ol = partialList(rows, { kind: 'over', entity: E });
  ok('partialList: เฉพาะเรื่องบางส่วน · ไม่เอาค้างเต็ม / ปิดแล้ว / ยกเลิก / นิติบุคคลอื่น / คนละชนิด · เรียงตาม PO แล้วรหัส',
     sl.map(s => s.po + ':' + s.code).join(' ') === 'PO-A:C1 PO-A:C9 PO-B:C2' && ol.length === 1 && ol[0].po === 'PO-G',
     sl.map(s => s.po + ':' + s.code).join(' '));
  ok('จำนวนแถวใน bubble = เลขบนป้าย (followCounts.partial) เสมอ',
     sl.length === followCounts(rows, { kind: 'short', entity: E }).partial && ol.length === followCounts(rows, { kind: 'over', entity: E }).partial);
  ok('ว่าง / ไม่ส่งอะไร = []', partialList(null).length === 0 && partialList([], { kind: 'short', entity: E }).length === 0);
  ok('จอ: fsPartial / foPartial เรียก partialList ด้วย kind + entity ชุดเดียวกับ fsCounts / foCounts',
     appOver.includes("const fsPartial = computed(() => partialList(shorts.value, { kind: 'short', entity: entity.value }));")
     && appOver.includes("const foPartial = computed(() => partialList(shorts.value, { kind: 'over', entity: entity.value }));")
     && /fsPartial, foPartial,/.test(appOver));
  ok('จอ: ป้ายทั้งสองหน้าห่อด้วย bubble (ชี้เมาส์ / Tab) · หลักฐาน ตั้งไว้ · มาแล้ว (คืนแล้ว) · ยังค้าง ทุกแถว',
     htmlOver.includes('<div v-if="fsCounts.partial" class="unk-wrap part-wrap" tabindex="0"><span class="tag warn">ได้มาบางส่วน {{ fsCounts.partial }}</span>')
     && htmlOver.includes('<div v-if="foCounts.partial" class="unk-wrap part-wrap" tabindex="0"><span class="tag warn">คืนไปบางส่วน {{ foCounts.partial }}</span>')
     && htmlOver.includes('<tr v-for="s in fsPartial" :key="s.id">') && htmlOver.includes('<tr v-for="s in foPartial" :key="s.id">')
     && htmlOver.includes('<th class="r">ยอดที่มาแล้ว</th><th class="r">ยอดที่ยังค้าง</th></tr></thead>')
     && htmlOver.includes('<th class="r">ยอดที่คืนแล้ว</th><th class="r">ยอดที่ยังค้าง</th></tr></thead>')
     && (htmlOver.match(/<td class="mono r"><b>\{\{ mrpNum\(remainOf\(s\)\) \}\}<\/b>/g) || []).length === 2);
}

console.log('\n=== DRV. คืนหลายเรื่อง: ตัดสินด้วยหลักฐาน รับมา − ตามสูตร เทียบคืนรวม · มีปุ่มเอากลับ (เจ้าของถาม 6 ธ.ค. 2026) ===');
{
  const E = 'TUE-H', PO = 'TM9269H790', at = '2026-12-02T03:00:00.000Z';
  const rcv = (id, po, code, qty) => ({ id, kind: 'receive', entity: E, doc_ref: po, material_code: code, qty });
  const sb = (id, po, code, qty) => ({ id, kind: 'sendback', entity: E, doc_ref: po, material_code: code, qty });
  const st = (po, code, qty, created_at, ids) => ({ ...makeFollow({ kind: 'over', entity: E, po, code, qty, part_no: 'PN1' }),
    id: `O-${po}-${code}-${created_at}`, created_at, date: created_at.slice(0, 10), return_entry_id: ids, done: true, done_qty: qty });
  const headerOf = () => ({ pn: 'PN1', order: 10, since: '' });
  const usage = { W1: 1.40004, W2: 1 };
  const calc = entries => {
    const m = new Map(overAll(entries, E, { headerOf, usageOf: (pn, code) => usage[code], min: -Infinity }).map(r => [r.po + '|' + r.code, r]));
    return (po, code) => m.get(po + '|' + String(code).toUpperCase()) || null;
  };
  // ของจริงหน้าจอเจ้าของ: เรื่องแรกคืนบางส่วน 9.1596 แล้วตั้งเรื่องใหม่ให้ส่วนที่เหลือ 6.84 · รวม = ที่เกินจริง 15.9996
  const ent1 = [rcv('R1', PO, 'W1', 30), sb('S1', PO, 'W1', 9.1596), sb('S2', PO, 'W1', 6.84)];
  const fol1 = [st(PO, 'W1', 6.84, '2026-12-04T03:00:00.000Z', 'S2'), st(PO, 'W1', 15.9996, '2026-12-02T03:00:00.000Z', 'S1')];
  const g1 = doubleReturns(fol1, ent1, { entity: E, calcOf: calc(ent1) })[0];
  ok('คืนบางส่วนแล้วตั้งเรื่องใหม่ให้ส่วนที่เหลือ = ไม่เกิน (ok) · หลักฐาน รับมา 30 − ตามสูตร 14.0004 = เกินจริง 15.9996 · คืนรวม 15.9996',
     g1.verdict === 'ok' && g1.recv === 30 && g1.bom_qty === 14.0004 && g1.excess === 15.9996 && g1.sentBack === 15.9996
     && g1.extra === 0 && g1.suspect === '', JSON.stringify(g1 && { v: g1.verdict, e: g1.excess, s: g1.sentBack, x: g1.extra }));
  ok('เรื่องในคู่เรียงตามเวลาตั้ง (เก่าก่อน)', g1.rows.map(x => x.row.qty).join(',') === '15.9996,6.84');

  // คืนซ้ำจริง: เกินจริง 10 แต่กดคืนสองเรื่อง ๆ ละ 10
  const ent2 = [rcv('R2', PO, 'W2', 20), sb('S3', PO, 'W2', 10), sb('S4', PO, 'W2', 10)];
  const fol2 = [st(PO, 'W2', 10, '2026-11-10T03:00:00.000Z', 'S3'), st(PO, 'W2', 10, '2026-12-02T03:00:00.000Z', 'S4')];
  const g2 = doubleReturns(fol2, ent2, { entity: E, calcOf: calc(ent2) })[0];
  ok('คืนรวมเกินยอดที่เกินจริง = over · ยอดที่คืนเกินไป = คืนรวม − เกินจริง · ชี้เรื่องล่าสุดที่ยอดคืนเท่ากับส่วนที่เกินพอดี',
     g2.verdict === 'over' && g2.excess === 10 && g2.sentBack === 20 && g2.extra === 10 && g2.suspect === fol2[1].id,
     JSON.stringify(g2 && { v: g2.verdict, x: g2.extra, s: g2.suspect }));
  const ent3 = [rcv('R3', PO, 'W2', 20), sb('S5', PO, 'W2', 7), sb('S6', PO, 'W2', 6)];
  const g3 = doubleReturns([st(PO, 'W2', 7, '2026-11-10T03:00:00.000Z', 'S5'), st(PO, 'W2', 6, '2026-12-02T03:00:00.000Z', 'S6')], ent3,
    { entity: E, calcOf: calc(ent3) })[0];
  ok('คืนเกิน 3 แต่ไม่มีเรื่องไหนคืน 3 พอดี = over แต่ไม่ชี้เรื่อง (ให้คนเลือก)', g3.verdict === 'over' && g3.extra === 3 && g3.suspect === '');

  ok('คิดยอดเกินไม่ได้ (ไม่รู้ P/N) = unknown + เหตุผล · ไม่ส่ง calcOf = unknown (พฤติกรรมเดิม)',
     doubleReturns(fol2, ent2, { entity: E, calcOf: () => ({ why: 'ยังไม่รู้ P/N ของใบนี้' }) })[0].verdict === 'unknown'
     && doubleReturns(fol2, ent2, { entity: E, calcOf: () => ({ why: 'ยังไม่รู้ P/N ของใบนี้' }) })[0].why === 'ยังไม่รู้ P/N ของใบนี้'
     && doubleReturns(fol2, ent2, { entity: E })[0].verdict === 'unknown' && doubleReturns(fol2, ent2, { entity: E })[0].excess === null);

  const appN = appOver.replace(/\r\n/g, '\n'), htmlN = htmlOver.replace(/\r\n/g, '\n');
  ok('จอ: ส่งแถว overAll (foCalcRows) เป็นหลักฐาน · การ์ดขึ้นเฉพาะคู่ที่ไม่ใช่ ok · คู่ ok ดูได้ด้วยปุ่ม',
     appN.includes("calcOf: (po, code) => foCalcRows.value.get(po + '|' + String(code).toUpperCase()) || null }));")
     && appN.includes("const foDoubleBad = computed(() => foDouble.value.filter(g => g.verdict !== 'ok'));")
     && htmlN.includes('<div class="card" v-if="foDoubleBad.length">') && htmlN.includes('@click="foDoubleOkShow = !foDoubleOkShow"'));
  ok('จอ: หลักฐานครบ รับมา · ตามสูตร · เกินจริง · คืนไปรวม · คืนเกินไป + ปุ่มเอากลับรายเรื่อง (ใช้ foReopen ตัวเดิม)',
     htmlN.includes('<th class="r">ยอดที่รับมา</th><th class="r">ยอดตามสูตร</th><th class="r">ยอดที่เกินจริง</th><th class="r">ยอดที่คืนไปรวม</th><th class="r">ยอดที่คืนเกินไป</th>')
     && htmlN.includes('@click="foReopen(x.row)">เอากลับ</button>') && htmlN.includes(`v-if="g.verdict !== 'ok' && foFixOf(x, g) !== 'trim'"`));
}

console.log('\n=== GFX. ตรวจ · แก้ · กลับที่เดิม — หน้าต่างตรวจคืนซ้ำ + แถบกลับไปที่เดิม (เจ้าของสั่ง 6 ธ.ค. 2026) ===');
{
  const { pairMoves, doubleFixStep } = await import('../v2/master/follow.js');
  const E = 'TUE-H', PO = 'TM9270H001';
  const mv = (id, kind, at, qty, extra = {}) => ({ id, kind, entity: E, doc_ref: PO, material_code: 'c1', qty, at, ...extra });
  const ents = [mv('S2', 'sendback', '2026-12-03T03:00:00.000Z', 100), mv('R1', 'receive', '2026-08-20T03:00:00.000Z', 1200),
    mv('S1', 'sendback', '2026-11-20T03:00:00.000Z', 100), mv('S0', 'sendback', '2026-11-21T03:00:00.000Z', 5, { voided: true }),
    mv('S9', 'sendback', '2026-11-22T03:00:00.000Z', 7, { entity: 'OTHER' }), mv('R9', 'receive', '2026-08-21T03:00:00.000Z', 9, { doc_ref: 'PO-X' }),
    mv('I1', 'issue', '2026-09-01T03:00:00.000Z', 50)];
  const st1 = { ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 100, part_no: 'PN' }), id: 'O1', return_entry_id: 'S1' };
  const st2 = { ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 100, part_no: 'PN' }), id: 'O2', return_entry_id: 'S2' };
  const m = pairMoves(ents, [st1, st2, { ...st1, id: 'OV', voided: true, return_entry_id: 'S2' }], { entity: E, po: PO, code: 'C1' });
  ok('pairMoves: รับเข้า + ส่งคืนของคู่นี้เท่านั้น · ไม่เอาที่ยกเลิก / นิติบุคคลอื่น / PO อื่น / จ่ายออก · เรียงตามวันที่ · รหัสตัวเล็กใหญ่ไม่สน',
     m.map(x => x.e.id).join(',') === 'R1,S1,S2', m.map(x => x.e.id).join(','));
  ok('pairMoves: ส่งคืนบอกเรื่องที่ผูก (ไม่เอาเรื่องที่ยกเลิก) · รับเข้าไม่มีเรื่อง',
     m[0].story === null && m[1].story.id === 'O1' && m[2].story.id === 'O2');
  ok('pairMoves: ไม่มีนิติบุคคล = [] (A3)', pairMoves(ents, [st1], { entity: '', po: PO, code: 'C1' }).length === 0);

  ok('doubleFixStep: ยังคืนเกิน = return', doubleFixStep({ bad: true, open: [st1], over: -100 }) === 'return');
  ok('doubleFixStep: ไม่เกินแล้ว แต่มีเรื่องเปิดค้างที่ไม่มีของให้คืน = cancel', doubleFixStep({ bad: false, open: [st2], over: 0 }) === 'cancel');
  ok('doubleFixStep: เรื่องเปิดที่ยังมีของเกินให้คืนจริง = done (เรื่องนั้นถูกต้อง)', doubleFixStep({ bad: false, open: [st2], over: 50 }) === 'done');
  ok('doubleFixStep: คิดยอดเกินไม่ได้ ไม่สั่งยกเลิกเรื่อง · ไม่มีเรื่องค้าง = done',
     doubleFixStep({ bad: false, open: [st2], over: null }) === 'done' && doubleFixStep({}) === 'done');
  // เอากลับไปเรื่องเดียวแล้วคู่หลุดกล่องคืนซ้ำ (เหลือเรื่องที่คืนเรื่องเดียว) แต่ over ยังติดลบ = ยังคืนออกไปเกินของที่เกินจริง
  // ห้ามขึ้น "เรียบร้อย ✓" และห้ามซ่อนปุ่มแก้ ไม่งั้นของที่เหลือไม่ขึ้นที่ไหนอีก (ผู้ตรวจ #235 รอบ 1 ข้อ 1)
  ok('doubleFixStep: หลุดกล่องคืนซ้ำแล้ว (bad=false) แต่ over ยังติดลบ = return ไม่ใช่ cancel / done',
     doubleFixStep({ bad: false, open: [st2], over: -10 }) === 'return'
     && doubleFixStep({ bad: false, open: [], over: -10 }) === 'return'
     && doubleFixStep({ bad: false, open: [st2], over: -0.000001 }) === 'cancel');

  const appN = appOver.replace(/\r\n/g, '\n'), htmlN = htmlOver.replace(/\r\n/g, '\n');
  ok('จอ: ปุ่ม "ตรวจ · แก้" ในกล่องคืนซ้ำเปิดหน้าต่างตรวจ · หน้าต่างใช้ pairMoves + doubleFixStep',
     htmlN.includes('@click="chkOpen(g)">ตรวจ · แก้ ›</button>') && htmlN.includes('<div class="modal" v-if="chk.open" @click.self="chk.open=false">')
     && appN.includes('pairMoves(entries.value, shorts.value, { entity: entity.value, po: chk.po, code: chk.code })')
     && appN.includes('const chkStep = computed(() => doubleFixStep({'));
  ok('จอ: แก้ในหน้าต่างเดียวกัน — เอากลับ (foReopen) ตอนขั้น return · ยกเลิกเรื่อง (foVoid) ตอนขั้น cancel · ช่องผู้บันทึกในหน้าต่าง',
     htmlN.includes(`<template v-if="m.story && (chkStep === 'return' || !chkCalc || chkCalc.why)">`) && htmlN.includes('@click="foReopen(m.story)">เอากลับ</button>')
     && htmlN.includes('@click="foVoid(s)">ยกเลิกเรื่อง</button>') && (htmlN.match(/v-model\.trim="fsBy"/g) || []).length >= 5);
  ok('จอ: ไปการ์ด PO ผ่าน trailGo (จำแท็บ ตัวกรอง ตำแหน่งจอ หน้าต่างตรวจ) · แถบกลับไปที่เดิมเรียก trailBack แล้วเปิดหน้าต่างตรวจคืน',
     /function chkGoCard\(\) \{[\s\S]{0,120}trailGo\(/.test(appN) && /y: window\.scrollY,\s*chk: chk\.open/.test(appN)
     && /window\.scrollTo\(0, s\.y\); if \(s\.chk\) Object\.assign\(chk, \{ open: true, \.\.\.s\.chk \}\)/.test(appN)
     && htmlN.includes('<div v-if="trail.length" class="trail-bar noprint">') && htmlN.includes('@click="trailBack">‹ กลับไปที่เดิม</button>'));
  // watch(tab) ล้าง mrpBack / followPin ตอนออกจากแท็บ short / over — trailGo ต้องเก็บไว้ และ trailBack ต้องคืนหลังย้ายแท็บ
  // ไม่งั้นกลับมาแล้วปุ่ม "กลับไป MRP" หาย และแถวที่ปักหมุดหลุด sliceKeep (ทางเดิม rtGoStock / rtBackGo ทำไว้แล้ว · ผู้ตรวจ #227 รอบ 2 ข้อ 4 · #235 รอบ 1 ข้อ 2)
  ok('จอ: trailGo เก็บปุ่ม "กลับไป MRP" + แถวที่ปักหมุด · trailBack คืนทั้งคู่หลังตั้ง tab (watch(tab) จะไม่ล้าง)',
     /trail\.value = \[\.\.\.trail\.value,[\s\S]{0,400}mrp: mrpBack\.value, pin: followPin\.value \} \}\];/.test(appN)
     && /tab\.value = s\.tab;[\s\S]{0,220}mrpBack\.value = s\.mrp; followPin\.value = s\.pin;/.test(appN));
}

console.log('\n=== GFX2. ใบส่งคืนที่เรื่องถูกยกเลิกไปแล้ว — เห็นในหน้าต่างตรวจ + ยกเลิกใบตรง ๆ (ผู้ตรวจ #234 ข้อ ก · ข) ===');
{
  const { pairMoves } = await import('../v2/master/follow.js');
  const E = 'TUE-H', PO = 'TM9270H002';
  const mv = (id, kind, qty) => ({ id, kind, entity: E, doc_ref: PO, material_code: 'C1', qty, at: '2026-11-0' + id.slice(-1) + 'T03:00:00.000Z' });
  const ents = [mv('R1', 'receive', 20), mv('S1', 'sendback', 8), mv('S2', 'sendback', 5), mv('S3', 'sendback', 4)];
  const A = { ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 10, part_no: 'PN' }), id: 'OA', return_entry_id: 'S1', voided: true };
  const B = { ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 5, part_no: 'PN' }), id: 'OB', return_entry_id: 'S2' };
  const m = pairMoves(ents, [A, B], { entity: E, po: PO, code: 'C1' });
  ok('pairMoves: ใบส่งคืนของเรื่องที่ถูกยกเลิก = gone (ไม่ใช่ story) · ผูกเรื่องที่ยังอยู่ = story · ไม่ผูกอะไรเลย = ทั้งคู่ null',
     m[1].story === null && m[1].gone.id === 'OA' && m[2].story.id === 'OB' && m[2].gone === null && m[3].story === null && m[3].gone === null
     && m[0].gone === null);
  const appN = appOver.replace(/\r\n/g, '\n'), htmlN = htmlOver.replace(/\r\n/g, '\n');
  ok('จอ: ใบที่ไม่มีเรื่องให้เอากลับ มีปุ่ม "ยกเลิกใบนี้" → กล่องยกเลิกตัวเดียวกับ Log (askVoid) แล้วเปิดหน้าต่างตรวจคืน',
     htmlN.includes(`<template v-else-if="m.kind === 'sendback' && (chkStep === 'return' || !chkCalc || chkCalc.why)">`)
     && htmlN.includes(`<button v-else class="btn" @click="chkVoid(m.e)">ยกเลิกใบนี้</button>`)
     && /function chkVoid\(e\) \{[\s\S]{0,160}askVoid\(\{ \.\.\.e, kindLabel: 'ส่งคืน Delta' \}\)/.test(appN)
     && appN.includes('watch(() => voidBox.row, r => { if (!r && chkResume.value) {'));
  ok('จอ: กล่องคืนซ้ำบอกยอดใบส่งคืนที่ไม่อยู่ในเรื่องที่โชว์ (คืนไปรวม − ผลรวมของเรื่อง)',
     htmlN.includes(`v-if="g.sentBack != null && g.sentBack - g.total > 0.00001"`));
  ok('จอ: .r ชิดขวาได้ทุกตาราง (bubble #233 · กล่องคืนซ้ำ #234)', htmlN.includes('th.r,td.r{text-align:right}'));
}

console.log('\n=== GFX3. เรื่องเดียวแต่คืนเกินยอดที่เกินจริง ก็ขึ้นกล่อง · คำบนจอ "รายการ" แทน "คู่" (เจ้าของสั่ง 6 ธ.ค. 2026) ===');
{
  const E = 'TUE-H', PO = 'TM9270H003';
  const rcv = qty => ({ id: 'R-' + qty, kind: 'receive', entity: E, doc_ref: PO, material_code: 'C1', qty });
  const sb = (id, qty) => ({ id, kind: 'sendback', entity: E, doc_ref: PO, material_code: 'C1', qty });
  const st = (id, qty, ids) => ({ ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty, part_no: 'PN1' }), id, return_entry_id: ids });
  const calc = entries => {
    const m = new Map(overAll(entries, E, { headerOf: () => ({ pn: 'PN1', order: 10, since: '' }), usageOf: () => 10, min: -Infinity })
      .map(r => [r.po + '|' + r.code, r]));
    return (po, code) => m.get(po + '|' + String(code).toUpperCase()) || null;
  };
  // คีย์รับเข้า 160 → ตั้งเรื่องเกิน 60 → คืน 60 → แก้รับเข้าเหลือ 150 (เกินจริง 50) = คืนเกินไป 10 · มีเรื่องเดียว
  const ent1 = [rcv(150), sb('S1', 60)];
  const g1 = doubleReturns([st('O1', 60, 'S1')], ent1, { entity: E, calcOf: calc(ent1) });
  ok('เรื่องเดียวแต่คืนไปรวมเกินยอดที่เกินจริง = ขึ้น (over · คืนเกินไป 10 · ชี้เรื่องไม่ได้เพราะยอดคืนไม่เท่า 10)',
     g1.length === 1 && g1[0].verdict === 'over' && g1[0].extra === 10 && g1[0].rows.length === 1, JSON.stringify(g1.map(g => [g.verdict, g.extra])));
  const ent2 = [rcv(150), sb('S2', 50)];
  ok('เรื่องเดียวที่คืนไม่เกิน = ไม่ขึ้น (ไม่มีอะไรต้องทำ · ไม่ไปอยู่ใต้ปุ่ม "ดูอีก")',
     doubleReturns([st('O2', 50, 'S2')], ent2, { entity: E, calcOf: calc(ent2) }).length === 0);
  ok('เรื่องเดียวที่คิดยอดเกินไม่ได้ = ไม่ขึ้น (พฤติกรรมเดิม)',
     doubleReturns([st('O2', 50, 'S2')], ent2, { entity: E, calcOf: () => ({ why: 'ยังไม่รู้ P/N ของใบนี้' }) }).length === 0
     && doubleReturns([st('O2', 50, 'S2')], ent2, { entity: E }).length === 0);
  const htmlN = htmlOver.replace(/\r\n/g, '\n');
  ok('จอ: หัวกล่อง / ปุ่มดูอีก นับเป็น "รายการ" ไม่ใช่ "คู่"',
     htmlN.includes('<h2>ตรวจ: คืนของเกินยอดที่เกินจริง — {{ foDoubleBad.length }} รายการ</h2>')
     && htmlN.includes('อีก {{ foDoubleOk.length }} รายการที่คืนหลายเรื่อง') && !/foDouble(Bad|Ok)\.length \}\} คู่/.test(htmlN));

  /* สายที่ระบบคิดยอดเกินไม่ได้ (ไม่รู้ P/N · ไม่รู้จำนวนสั่ง · ไม่มีรหัสนี้ในสูตร) — over เป็น null
   * ตัวกัน `over < -0.00001` ของรอบ 1 ใช้ไม่ได้เลย: เอากลับเรื่องแรกแล้วเหลือเรื่องเดียว verdict ยัง unknown
   * → คู่หลุดจากกล่องคืนซ้ำ (bad=false) → chkStep = done ทั้งที่ใบส่งคืนใบที่สองยังอยู่ในสมุด
   * ขั้นสุดท้ายจึงห้ามขึ้น "เรียบร้อย ✓" และปุ่มแก้ต้องไม่หาย (ผู้ตรวจ #235 รอบ 2 ข้อ 1) */
  const entU = [rcv(150), sb('U1', 60), sb('U2', 60)];
  const noCalc = () => ({ why: 'ยังไม่รู้จำนวนสั่งของใบนี้' });
  const gU = doubleReturns([st('OU1', 60, 'U1'), st('OU2', 60, 'U2')], entU, { entity: E, calcOf: noCalc });
  const gU2 = doubleReturns([{ ...st('OU1', 60, 'U1'), voided: true }, st('OU2', 60, 'U2')],
    entU.map(e => (e.id === 'U1' ? { ...e, voided: true } : e)), { entity: E, calcOf: noCalc });
  ok('คิดยอดเกินไม่ได้: สองเรื่องขึ้นกล่อง (unknown) · เอากลับเรื่องแรกแล้วคู่หลุดจากกล่อง ทั้งที่ใบที่สองยังอยู่',
     gU.length === 1 && gU[0].verdict === 'unknown' && gU[0].rows.length === 2 && gU2.length === 0,
     JSON.stringify([gU.length, gU[0] && gU[0].verdict, gU2.length]));
  ok('จอ: ขั้นสุดท้ายแยกสองกรณี — คิดยอดเกินไม่ได้ ห้ามขึ้นเขียว · "ไม่มีเรื่องค้าง" พูดเฉพาะตอนไม่มีเรื่องค้างจริง',
     htmlN.includes('<template v-else-if="!chkCalc || chkCalc.why">')
     && htmlN.includes('<b>ต้องทำ: ระบบคิดยอดเกินไม่ได้')
     && htmlN.includes('<b>เรียบร้อย ✓</b> — ยอดที่คืนไปรวมไม่เกินยอดที่เกินจริงแล้ว<span v-if="!chkOpenRows.length"> ไม่มีเรื่องค้าง</span>'));
  ok('จอ: ปุ่ม เอากลับ / ยกเลิกใบนี้ ไม่หายตอนคิดยอดเกินไม่ได้ (ไม่งั้นค้างในหน้าต่างที่บอกให้แก้ แต่ไม่มีปุ่มให้กด)',
     htmlN.includes(`<template v-if="m.story && (chkStep === 'return' || !chkCalc || chkCalc.why)">`)
     && htmlN.includes(`<template v-else-if="m.kind === 'sendback' && (chkStep === 'return' || !chkCalc || chkCalc.why)">`)
     // คิดยอดไม่ได้ = chkFixOf ได้ '' → ปุ่มเอากลับ / ยกเลิกใบนี้ (ลดยอดคืนต้องรู้ยอดที่คืนเกิน)
     && /const chkFixOf = x => \(chkKnown\.value \? doubleFixOf\(\{[\s\S]{0,200}\}\) : ''\);/.test(appOver));

  /* ── over ติดลบมีสองความหมาย: คืนออกไปเกินของที่เกินจริง · รับมายังไม่ถึงยอดตามสูตร (ผู้ตรวจ #235 รอบ 3 ข้อ 1)
   * ความหมายที่สองไม่เกี่ยวกับการคืนเลย เกิดได้แม้ไม่มีใบส่งคืนเหลือสักใบ
   * ถ้าตัดสินขั้นด้วย over ดิบ หน้าต่างจะสั่ง "ยกเลิกใบส่งคืนที่ซ้ำ" ทั้งที่ไม่มีแถวส่งคืนให้กด = ทางตัน
   * ยอดที่คืนเกินไปจริงจึงไม่มีทางเกินยอดที่คืนออกไปจริง = min(คืนไปรวม, −over) — ใช้ทั้งตัดสินขั้นและโชว์บนจอ */
  const { doubleFixStep: dfs, overReturned } = await import('../v2/master/follow.js');
  const stO = st('OZ', 60, '');
  ok('doubleFixStep: ไม่มีใบส่งคืนเหลือแล้ว (คืนไปรวม 0) แต่ over ติดลบเพราะรับมายังไม่ถึงสูตร = cancel ไม่ใช่ return',
     dfs({ bad: false, open: [stO], over: -50, sentBack: 0 }) === 'cancel', dfs({ bad: false, open: [stO], over: -50, sentBack: 0 }));
  ok('doubleFixStep: เคสเดียวกันแต่ไม่มีเรื่องเปิดค้าง = done (ไม่มีอะไรให้ทำในหน้าต่างนี้)',
     dfs({ bad: false, open: [], over: -50, sentBack: 0 }) === 'done', dfs({ bad: false, open: [], over: -50, sentBack: 0 }));
  ok('doubleFixStep: ยังมีใบส่งคืนในสมุด (คืนไปรวม 60) + over ติดลบ = return เหมือนเดิม',
     dfs({ bad: false, open: [stO], over: -110, sentBack: 60 }) === 'return');
  ok('overReturned: ตัดเพดานด้วยยอดที่คืนไปรวม — คืนไป 60 · over -110 → 60 ไม่ใช่ 110',
     overReturned({ sentBack: 60, over: -110 }) === 60, overReturned({ sentBack: 60, over: -110 }));
  ok('overReturned: คืนไปรวม 0 → 0 · over ไม่ติดลบ → 0 · คิดยอดไม่ได้ (over null) → 0 · ไม่รู้ยอดคืน → ใช้ −over',
     overReturned({ sentBack: 0, over: -50 }) === 0 && overReturned({ sentBack: 60, over: 5 }) === 0
     && overReturned({}) === 0 && overReturned({ sentBack: null, over: -110 }) === 110
     && overReturned({ sentBack: 200, over: -50 }) === 50);
  // เคสที่หัว PR ยกเป็นตัวอย่างเอง: "จำนวนสั่งเปลี่ยนหลังคืน" — รับมา 150 · คืนไป 60 · แล้วจำนวนสั่งเพิ่มเป็น 20 ชิ้น (ตามสูตร 200)
  const calc20 = entries => {
    const m = new Map(overAll(entries, E, { headerOf: () => ({ pn: 'PN1', order: 20, since: '' }), usageOf: () => 10, min: -Infinity })
      .map(r => [r.po + '|' + r.code, r]));
    return (po, code) => m.get(po + '|' + String(code).toUpperCase()) || null;
  };
  const entD = [rcv(150), sb('D1', 60)], stD = st('OD', 60, 'D1');
  const cD0 = calc20(entD)(PO, 'C1'), gD0 = doubleReturns([stD], entD, { entity: E, calcOf: calc20(entD) });
  ok('ทางตัน (ก่อนแก้): ตั้งต้นอยู่ขั้น return และยอดที่คืนเกินไปที่ควรโชว์ = 60 (เท่าที่คืนไปจริง) ไม่ใช่ 110',
     gD0.length === 1 && dfs({ bad: true, open: [], over: cD0.over, sentBack: cD0.sentBack }) === 'return'
     && overReturned({ sentBack: cD0.sentBack, over: cD0.over }) === 60, JSON.stringify([cD0.over, cD0.sentBack]));
  const entD2 = [rcv(150), { ...sb('D1', 60), voided: true }], stD2 = { ...stD, return_entry_id: '' };
  const cD1 = calc20(entD2)(PO, 'C1'), gD1 = doubleReturns([stD2], entD2, { entity: E, calcOf: calc20(entD2) });
  ok('ทางตัน (หลังกด เอากลับ ตามที่หน้าต่างสั่ง): ไม่มีแถวส่งคืนเหลือ → ขั้นต้องเป็น cancel ไม่ใช่ return · ยอดที่คืนเกินไปโชว์ 0',
     gD1.length === 0 && cD1.sentBack === 0 && cD1.over === -50
     && dfs({ bad: false, open: [stD2], over: cD1.over, sentBack: cD1.sentBack }) === 'cancel'
     && overReturned({ sentBack: cD1.sentBack, over: cD1.over }) === 0,
     JSON.stringify([gD1.length, cD1.over, cD1.sentBack, dfs({ bad: false, open: [stD2], over: cD1.over, sentBack: cD1.sentBack })]));
  const appN3 = appOver.replace(/\r\n/g, '\n');
  ok('จอ: chkStep ส่งยอดที่คืนไปรวมเข้า doubleFixStep · ช่อง "ยอดที่คืนเกินไป" ใช้ค่าที่ตัดเพดานแล้ว (chkOver) ไม่ใช่ -chkCalc.over',
     /const chkStep = computed\(\(\) => doubleFixStep\(\{[\s\S]{0,320}sentBack:/.test(appN3)
     && appN3.includes('const chkOver = computed(') && appN3.includes('overReturned({ sentBack:')
     && htmlN.includes('{{ chkOver > 0 ? mrpNum(chkOver) : \'0\' }}') && !/mrpNum\(-chkCalc\.over\)/.test(htmlN));

  /* ── "จบจริง" ไม่ใช่ "ขั้น = done" — คิดยอดเกินไม่ได้ก็ได้ขั้น done แต่ห้ามขึ้นเขียวทั้งกล่องและแถบขั้น
   * รอบ 2 แก้ข้อความแล้ว แต่ :class="chkStep" ยังติด .chk-todo.done (กล่องเขียว) และ ③ ยังเขียว (ผู้ตรวจ #235 รอบ 3 ข้อ 2) */
  ok('จอ: chkOk = จบจริง (ขั้น done + คิดยอดได้) และใช้ตัวเดียวกันทั้งสีกล่องกับแถบขั้น ② / ③',
     /const chkOk = computed\(\(\) => chkStep\.value === 'done' && !!chkCalc\.value && !chkCalc\.value\.why\)/.test(appN3)
     && /\bchkOk\b/.test(appN3.split('\n').find(l => l.includes('foDoubleOkShow, chk,')) || '')
     && htmlN.includes('<div class="chk-todo" :class="{done: chkOk}">')
     && htmlN.includes('<span :class="{on: !chkOk}">② แก้</span>')
     && htmlN.includes('<span :class="{on: chkOk, ok: chkOk}">③ เรียบร้อย</span>')
     && !/:class="chkStep"/.test(htmlN));
}

console.log('\n=== DCAP. การ์ดคืนซ้ำ: ยอดที่คืนเกินไป ไม่เกินยอดที่คืนไปจริง — เลขเดียวกับหน้าต่างตรวจ (เจ้าของสั่ง 6 ธ.ค. 2026 หลัง #235) ===');
{
  const { overReturned } = await import('../v2/master/follow.js');
  const E = 'TUE-H', PO = 'TM9270H003';
  const rcv = qty => ({ id: 'R-' + qty, kind: 'receive', entity: E, doc_ref: PO, material_code: 'C1', qty });
  const sb = (id, qty) => ({ id, kind: 'sendback', entity: E, doc_ref: PO, material_code: 'C1', qty });
  const st = (id, qty, ids) => ({ ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty, part_no: 'PN1' }), id, return_entry_id: ids });
  const calc = (entries, order) => {
    const m = new Map(overAll(entries, E, { headerOf: () => ({ pn: 'PN1', order, since: '' }), usageOf: () => 10, min: -Infinity })
      .map(r => [r.po + '|' + r.code, r]));
    return (po, code) => m.get(po + '|' + String(code).toUpperCase()) || null;
  };
  // รับ 150 · คืน 60 · แล้วจำนวนสั่งเพิ่มเป็น 20 ชิ้น (สูตร 200) → over −110 แต่คืนออกไปจริงแค่ 60
  const ent = [rcv(150), sb('S1', 60)], c = calc(ent, 20)(PO, 'C1');
  const g = doubleReturns([st('O1', 60, 'S1')], ent, { entity: E, calcOf: calc(ent, 20) });
  ok('รับยังไม่ถึงสูตร: การ์ดขึ้นคืนเกินไป 60 (= ที่คืนไปจริง) ไม่ใช่ 110 · ชี้เรื่องที่คืน 60 ได้ · เท่ากับหน้าต่างตรวจ (overReturned)',
     g.length === 1 && g[0].verdict === 'over' && g[0].extra === 60 && g[0].suspect === 'O1'
     && g[0].extra === overReturned({ sentBack: c.sentBack, over: c.over }), JSON.stringify(g.map(x => [x.verdict, x.extra, x.suspect])));
  // เคสปกติ (รับเกินสูตร) เลขไม่เปลี่ยน: รับ 150 · สูตร 100 · สองเรื่องคืน 60 + 60 → over −70 → 70
  const ent2 = [rcv(150), sb('S1', 60), sb('S2', 60)];
  const g2 = doubleReturns([st('O1', 60, 'S1'), st('O2', 60, 'S2')], ent2, { entity: E, calcOf: calc(ent2, 10) });
  ok('รับเกินสูตร: เลขเดิม (คืน 120 · เกินจริง 50 → คืนเกินไป 70)', g2.length === 1 && g2[0].extra === 70 && g2[0].verdict === 'over',
     JSON.stringify(g2.map(x => [x.verdict, x.extra])));
}

console.log('\n=== TRIM. คืนเกินในใบเดียว — ลดยอดคืนให้เท่ายอดที่เกินจริง ไม่ใช่เอากลับทั้งใบ (เจ้าของแจ้ง 6 ธ.ค. 2026) ===');
{
  const { trimReturn, doubleFixOf, returnedOf, reopenOver, cancelOver, overPending } = await import('../v2/master/follow.js');
  const E = 'TUE-H', PO = 'TM9270H003';
  const rcv = qty => ({ id: 'R-' + qty, kind: 'receive', entity: E, doc_ref: PO, material_code: 'C1', qty, lot: 'L1', at: '2026-11-01T03:00:00.000Z' });
  const sb = (id, qty) => ({ id, kind: 'sendback', entity: E, doc_ref: PO, material_code: 'C1', part_no: 'PN1', qty, lot: 'L1',
                             person: 'KYAW', reason_code: 'over', note: '', at: '2026-11-15T03:00:00.000Z' });
  const st = (id, qty, ids) => ({ ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty, part_no: 'PN1' }), id,
                                  return_entry_id: ids, done_qty: qty, done: true });
  const calc = entries => overAll(entries, E, { headerOf: () => ({ pn: 'PN1', order: 10, since: '' }), usageOf: () => 10, min: -Infinity })
    .find(r => r.po === PO && r.code === 'C1');
  const pend = (entries, follows) => overPending(overAll(entries, E, { headerOf: () => ({ pn: 'PN1', order: 10, since: '' }), usageOf: () => 10 }), follows);

  // รับ 150 · สูตร 100 · เกินจริง 50 · คืนไปใบเดียว 60 (คืนเกิน 10)
  const S1 = sb('S1', 60), O1 = st('O1', 60, 'S1'), ents = [rcv(150), S1];
  ok('doubleFixOf: คืนไปมากกว่าที่คืนเกิน = trim · คืนไปไม่เกิน = reopen · ไม่ได้คืนเกิน / คิดไม่ได้ = ""',
     doubleFixOf({ returned: 60, extra: 10 }) === 'trim' && doubleFixOf({ returned: 10, extra: 10 }) === 'reopen'
     && doubleFixOf({ returned: 60, extra: 70 }) === 'reopen' && doubleFixOf({ returned: 60, extra: 0 }) === ''
     && doubleFixOf({ returned: 60, extra: null }) === '' && returnedOf(O1, ents) === 60);

  // ทางเดิม: เอากลับทั้งใบ + ยกเลิกเรื่อง → ของเกินจริง 50 ค้างในคลัง ไม่มีเรื่อง และ "ต้องตั้งเรื่อง" ไม่ขึ้น (ตัวอาการที่เจ้าของเจอ)
  const ro = reopenOver(O1, ents, { by: 'TP' });
  const ents2 = ents.map(e => ro.voids.find(v => v.id === e.id) || e);
  const cx = cancelOver(ro.rec, { by: 'TP', why: 'คืนเกินยอดที่เกินจริง' });
  ok('อาการเดิม: เอากลับ + ยกเลิกเรื่อง = ยอดเกิน 50 ค้างในคลัง และไม่ขึ้นให้ตั้งเรื่องใหม่',
     calc(ents2).over === 50 && pend(ents2, [cx]).length === 0, JSON.stringify([calc(ents2).over, pend(ents2, [cx]).length]));

  // ทางใหม่: ลดยอดคืน 10 → ใบเดิมยกเลิก (ไม่ลบ) · ใบใหม่ 50 วันที่ / คน / ล็อตเดิม · เรื่องยังปิด ยอด 50 · ยอดเกินเหลือ 0
  const tr = trimReturn(O1, ents, { cut: 10, by: 'TP', device: 'D1' });
  const ents3 = [...ents.map(e => tr.voids.find(v => v.id === e.id) || e), tr.entry];
  ok('trimReturn: ใบเดิมยกเลิกพร้อมเหตุผล · ใบใหม่ 50 วันที่ คน ล็อต PO เดิม · เรื่องปิดที่ 50 ผูกใบใหม่',
     tr.voids.length === 1 && tr.voids[0].voided && tr.voids[0].void_by === 'TP' && /60 → 50/.test(tr.voids[0].void_reason)
     && tr.entry.kind === 'sendback' && tr.entry.qty === 50 && tr.entry.at === S1.at && tr.entry.person === 'KYAW'
     && tr.entry.lot === 'L1' && tr.entry.doc_ref === PO && tr.entry.entity === E && !tr.entry.voided
     && tr.rec.qty === 50 && tr.rec.done_qty === 50 && statusOf(tr.rec) === 'done' && tr.rec.return_entry_id === tr.entry.id
     && /แก้ยอดคืน 60 → 50/.test(tr.rec.note), JSON.stringify([tr.entry.qty, tr.rec.qty, tr.rec.note]));
  ok('trimReturn: หลังแก้ ยอดที่คืนไปรวม = ยอดที่เกินจริง (over 0) · ไม่ขึ้นให้ตั้งเรื่อง · ไม่ขึ้นกล่องคืนเกิน',
     calc(ents3).over === 0 && calc(ents3).sentBack === 50 && pend(ents3, [tr.rec]).length === 0
     && doubleReturns([tr.rec], ents3, { entity: E, calcOf: () => calc(ents3) }).length === 0);
  ok('trimReturn: ใบส่งคืนที่ไม่มีเรื่อง แก้ได้ (rec = null)', (() => {
    const r = trimReturn(sb('S9', 30), [sb('S9', 30)], { cut: 5, by: 'TP' });
    return r.rec === null && r.entry.qty === 25 && r.voids.length === 1; })());
  ok('trimReturn: กันผิดทาง — ไม่ใส่ชื่อ · ลดเท่าหรือเกินยอดที่คืน (ให้ใช้เอากลับ) · ยอด 0 · ใบคู่ทดแทน short',
     [() => trimReturn(O1, ents, { cut: 10 }), () => trimReturn(O1, ents, { cut: 60, by: 'TP' }),
      () => trimReturn(O1, ents, { cut: 0, by: 'TP' }),
      () => trimReturn(O1, [...ents, { id: 'S1P', kind: 'receive', entity: E, doc_ref: 'X', material_code: 'C1', qty: 60 }], { cut: 10, by: 'TP' })]
       .every(f => { try { f(); return false; } catch { return true; } }));
  const appN4 = appOver.replace(/\r\n/g, '\n'), htmlN4 = htmlOver.replace(/\r\n/g, '\n');
  ok('จอ: หน้าต่างตรวจมีปุ่ม ลดยอดคืน (chkTrim) ทั้งแถวเรื่องและใบไม่มีเรื่อง · การ์ดซ่อนเอากลับของเรื่องที่ต้องลดยอด',
     htmlN4.includes(`@click="chkTrim(m.story)">ลดยอดคืนเหลือ {{ mrpNum(chkKeepOf(m.story)) }}</button>`)
     && htmlN4.includes(`@click="chkTrim(m.e)">ลดยอดคืนเหลือ {{ mrpNum(chkKeepOf(m.e)) }}</button>`)
     && /async function chkTrim\(x\) \{[\s\S]{0,300}trimReturn\(plain\(x\), entries\.value, \{ cut, by: fsBy\.value/.test(appN4)
     && /chkFixOf, chkKeepOf, chkTrim, chkTrimRow, foFixOf/.test(appN4));

  /* เรื่องที่คืนบางส่วนหลายใบ ต่างวัน ต่างล็อต (ผู้ตรวจ #237 ข้อ 1 → เจ้าของสั่ง 7 ธ.ค. 2026)
   * ลดยอดคืนจากใบล่าสุดย้อนขึ้นไป ใบที่ไม่แตะคงล็อต / วันที่ของตัวเอง · ห้ามยุบเป็นใบเดียว (L2 ติดลบ 30 ที่ lotsOf ซ่อนไว้) */
  const { trimBlockOf } = await import('../v2/master/follow.js');
  const { lotsOf } = await import('../v2/core/lots.js');
  const rcvL = (id, lot, qty, at) => ({ id, kind: 'receive', entity: E, doc_ref: PO, material_code: 'C1', qty, lot, at });
  const sbL = (id, lot, qty, at) => ({ ...sb(id, qty), lot, at });
  const M1 = sbL('M1', 'L1', 40, '2026-11-01T03:00:00.000Z'), M2 = sbL('M2', 'L2', 20, '2026-11-20T03:00:00.000Z');
  const entsM = [rcvL('RL1', 'L1', 130, '2026-10-01T03:00:00.000Z'), rcvL('RL2', 'L2', 20, '2026-10-05T03:00:00.000Z'), M1, M2];
  const OM = st('OM', 60, 'M1 M2');
  // ตัดสินแบบเดียวกับจอเป๊ะ (chkFixOf / foFixOf) — ยอดที่คืนไป + เหตุที่ลดไม่ได้จาก trimBlockOf ตัวเดียวกับที่ trimReturn ใช้
  const fixOf = (x, bk, extra) => doubleFixOf({ returned: x.kind === 'over' ? returnedOf(x, bk) : round5(Number(x.qty) || 0),
                                                extra, blocked: trimBlockOf(x, bk) });
  ok('คืนหลายใบ: ไม่ถูกกั้นแล้ว · doubleFixOf ได้ trim (ปุ่มลดยอดคืนขึ้น) · คืนไม่เกินที่คืนเกิน = reopen',
     trimBlockOf(OM, entsM) === '' && returnedOf(OM, entsM) === 60 && fixOf(OM, entsM, 10) === 'trim'
     && fixOf(OM, entsM, 60) === 'reopen' && fixOf(OM, entsM, 0) === '',
     JSON.stringify([trimBlockOf(OM, entsM), fixOf(OM, entsM, 10)]));
  const lotSum = es => round5(lotsOf(es, E, 'C1').reduce((t, l) => t + l.qty, 0));
  const lotTxt = es => JSON.stringify(lotsOf(es, E, 'C1').map(l => [l.lot, l.qty]).sort());
  const apply = (bk, r) => [...bk.map(e => r.voids.find(v => v.id === e.id) || e), ...(r.entry ? [r.entry] : [])];
  // หัก 10 < ใบล่าสุด 20 → ใบ M2 เหลือ 10 (L2 · 20 พ.ย.) · ใบ M1 40 (L1 · 1 พ.ย.) ไม่แตะ
  const t10 = trimReturn(OM, entsM, { cut: 10, by: 'TP' }), e10 = apply(entsM, t10);
  ok('คืนหลายใบ หัก 10: ยกเลิกแค่ใบล่าสุด ลงใหม่ 10 ล็อต L2 วันที่ 20 พ.ย. · ใบ 1 พ.ย. ไม่แตะ · เรื่องปิดที่ 50 ผูกสองใบ',
     t10.voids.map(v => v.id).join() === 'M2' && t10.entry.qty === 10 && t10.entry.lot === 'L2' && t10.entry.at === M2.at
     && t10.kept.map(e => e.id).join() === 'M1' && t10.rec.qty === 50 && t10.rec.done_qty === 50 && statusOf(t10.rec) === 'done'
     && t10.rec.return_entry_id === 'M1 ' + t10.entry.id && returnedOf(t10.rec, e10) === 50
     && lotTxt(e10) === '[["L1",90],["L2",10]]' && lotSum(e10) === 100,
     JSON.stringify([t10.voids.map(v => v.id), t10.entry && t10.entry.qty, t10.rec.return_entry_id, lotTxt(e10)]));
  // หัก 20 = ใบล่าสุดพอดี → ยกเลิกใบนั้นทั้งใบ ไม่มีใบใหม่
  const t20 = trimReturn(OM, entsM, { cut: 20, by: 'TP' }), e20 = apply(entsM, t20);
  ok('คืนหลายใบ หัก 20 (เท่าใบล่าสุด): ยกเลิกใบล่าสุดทั้งใบ ไม่ลงใบใหม่ · เรื่องปิดที่ 40 ผูกใบ 1 พ.ย.',
     t20.entry === null && t20.voids.map(v => v.id).join() === 'M2' && t20.rec.qty === 40 && t20.rec.return_entry_id === 'M1'
     && returnedOf(t20.rec, e20) === 40 && lotTxt(e20) === '[["L1",90],["L2",20]]',
     JSON.stringify([t20.entry, t20.rec.return_entry_id, lotTxt(e20)]));
  // หัก 30 > ใบล่าสุด → ยกเลิกใบล่าสุดทั้งใบ แล้วหักต่อที่ใบ 1 พ.ย. เหลือ 30 (ล็อต L1 · วันที่ 1 พ.ย.)
  const t30 = trimReturn(OM, entsM, { cut: 30, by: 'TP' }), e30 = apply(entsM, t30);
  ok('คืนหลายใบ หัก 30: ยกเลิกใบล่าสุดทั้งใบ + ใบก่อนหน้าเหลือ 30 ล็อต L1 วันที่ 1 พ.ย. · ไม่มีล็อตติดลบ',
     t30.voids.map(v => v.id).join() === 'M2,M1' && t30.entry.qty === 30 && t30.entry.lot === 'L1' && t30.entry.at === M1.at
     && t30.kept.length === 0 && t30.rec.qty === 30 && t30.rec.return_entry_id === t30.entry.id
     && lotTxt(e30) === '[["L1",100],["L2",20]]' && lotSum(e30) === 120,
     JSON.stringify([t30.voids.map(v => v.id), t30.entry && [t30.entry.qty, t30.entry.lot], lotTxt(e30)]));
  ok('คืนหลายใบ: หลังลดยอดคืน ยอดเกินเหลือ 0 · ไม่ขึ้นให้ตั้งเรื่อง · ไม่ขึ้นกล่องคืนเกิน',
     calc(e10).over === 0 && calc(e10).sentBack === 50 && pend(e10, [t10.rec]).length === 0
     && doubleReturns([t10.rec], e10, { entity: E, calcOf: () => calc(e10) }).length === 0,
     JSON.stringify([calc(e10).over, calc(e10).sentBack]));
  ok('จอ: confirm บอกใบที่ไม่แตะ · ไม่มีใบใหม่ไม่บันทึก null ลงสมุด',
     appN4.includes("+ (kept.length ? `\\n• ใบส่งคืนอื่น (${kept.map(e => e.qty).join(', ')}) ไม่แตะ` : '')")
     && appN4.includes("await db.put('entries', [...voids, ...(entry ? [entry] : [])]);")
     && appN4.includes('if (entry) entries.value.push(entry);'));

  // ผู้ตรวจ #238 ข้อสังเกต 1: หักเกินใบล่าสุดไปแค่ขั้นเดียว (0.00001) — เศษขั้นสุดท้ายต้องไม่หลุด
  // เดิม: เรื่องบอก 1.99999 แต่สมุดยังนับ 2 · คงคลังกลับมา 1 ไม่ใช่ 1.00001
  const E1 = sbL('E1', 'L1', 2, '2026-11-01T03:00:00.000Z'), E2 = sbL('E2', 'L2', 1, '2026-11-20T03:00:00.000Z');
  const entsE = [rcvL('RE1', 'L1', 5, '2026-10-01T03:00:00.000Z'), rcvL('RE2', 'L2', 5, '2026-10-05T03:00:00.000Z'), E1, E2];
  const OE = st('OE', 3, 'E1 E2');
  const te = trimReturn(OE, entsE, { cut: 1.00001, by: 'TP' }), ee = apply(entsE, te);
  ok('หักเกินใบล่าสุดไปขั้นเดียว (0.00001): ใบ 1 พ.ย. เหลือ 1.99999 · เรื่องกับสมุดตรงกัน · คงคลังกลับมาครบ 1.00001',
     te.voids.map(v => v.id).join() === 'E2,E1' && te.entry && te.entry.qty === 1.99999 && te.entry.lot === 'L1'
     && te.rec.qty === 1.99999 && returnedOf(te.rec, ee) === 1.99999 && lotSum(ee) === round5(10 - 1.99999),
     JSON.stringify([te.voids.map(v => v.id), te.entry && te.entry.qty, te.rec.qty, returnedOf(te.rec, ee), lotSum(ee)]));
  // ฝั่งกลับกัน: ใบล่าสุดมากกว่ายอดหักแค่ขั้นเดียว → ใบใหม่ 0.00001 ไม่ใช่ยกเลิกทั้งใบแล้วหักเกิน
  const tf = trimReturn(OE, entsE, { cut: 0.99999, by: 'TP' }), ef = apply(entsE, tf);
  ok('ใบล่าสุดมากกว่ายอดหักขั้นเดียว: ลงใบใหม่ 0.00001 · ใบ 1 พ.ย. ไม่แตะ · เรื่องกับสมุดตรงกัน',
     tf.voids.map(v => v.id).join() === 'E2' && tf.entry && tf.entry.qty === 0.00001 && tf.kept.map(e => e.id).join() === 'E1'
     && tf.rec.qty === 2.00001 && returnedOf(tf.rec, ef) === 2.00001,
     JSON.stringify([tf.voids.map(v => v.id), tf.entry && tf.entry.qty, tf.rec.qty, returnedOf(tf.rec, ef)]));

  // ผู้ตรวจ #238 ข้อสังเกต 2: ปุ่มลดยอดคืนขึ้นแถวเดียว = ใบที่ถูกหักก่อน (ใบล่าสุด) · แถวใบอื่นของเรื่องเดียวกันเว้นว่าง
  const { trimFirstOf } = await import('../v2/master/follow.js');
  ok('trimFirstOf: เรื่องคืนสองใบ = ใบล่าสุด (M2) · ใบเดียว = ใบนั้น · ไม่มีใบเหลือ = ""',
     trimFirstOf(OM, entsM) === 'M2' && trimFirstOf(O1, ents) === 'S1' && trimFirstOf(OM, []) === ''
     && trimFirstOf(OM, entsM) === t10.voids[0].id,
     JSON.stringify([trimFirstOf(OM, entsM), trimFirstOf(O1, ents)]));
  ok('จอ: ปุ่มลดยอดคืนของเรื่องขึ้นเฉพาะแถวที่ chkTrimRow · ไม่ตกไปเป็นเอากลับที่แถวอื่น',
     htmlN4.includes(`<template v-if="chkFixOf(m.story) === 'trim'"><button v-if="chkTrimRow(m)" class="btn primary"`)
     && appN4.includes('const chkTrimRow = m => trimFirstOf(plain(m.story), entries.value) === m.e.id;'));

  /* ผู้ตรวจ #237 รอบ 2 ข้อ 1: ใบส่งคืนที่มีล้างเศษผูกอยู่ — trimReturn ทำไม่ได้ (ยกเลิกใบเดิมแล้วเศษเพี้ยน)
   * ปุ่มต้องไม่โชว์ ทั้งแถวเรื่องและแถวใบที่ไม่ผูกเรื่อง ไม่ใช่โชว์แล้วกดแดง · เอากลับ / ยกเลิกใบนี้ ยกเลิกล้างเศษให้ด้วยอยู่แล้ว */
  const frac = { id: 'F1', kind: 'adjust', reason_code: 'frac', entity: E, doc_ref: PO, material_code: 'C1',
                 qty: -0.0003, at: '2026-11-16T03:00:00.000Z' };
  const entsF = [...ents, frac];
  ok('ล้างเศษ: trimBlockOf บอกเหตุ · ปุ่มลดยอดคืนไม่ขึ้นทั้งแถวเรื่องและใบไม่ผูกเรื่อง (เอากลับ / ยกเลิกใบนี้ กลับมา)',
     /ล้างเศษ/.test(trimBlockOf(O1, entsF)) && /ล้างเศษ/.test(trimBlockOf(S1, entsF))
     && fixOf(O1, entsF, 10) === 'reopen' && fixOf(S1, entsF, 10) === 'reopen'
     && fixOf(O1, ents, 10) === 'trim' && fixOf(S1, ents, 10) === 'trim',
     JSON.stringify([trimBlockOf(O1, entsF), fixOf(O1, entsF, 10), fixOf(S1, entsF, 10)]));

  // ค่าคงที่ของคู่จอ/ตัวทำงาน: จอโชว์ ลดยอดคืน = กดได้จริง · จอไม่โชว์ = trimReturn ปฏิเสธ (ตัวกั้นชุดเดียวกัน ไม่มีทางตัน)
  const twin = { id: 'S1P', kind: 'receive', entity: E, doc_ref: 'X', material_code: 'C1', qty: 60 };
  const pairCase = [[O1, ents], [S1, ents], [OM, entsM], [M1, entsM], [O1, entsF], [S1, entsF],
                    [st('OZ', 60, 'S1'), [{ ...S1, voided: true }]], [O1, [...ents, twin]], [S1, [...ents, twin]]];
  ok('คู่จอ/ตัวทำงาน: ทุกเคสที่ doubleFixOf ได้ trim แล้ว trimReturn ต้องไม่โยน · ได้ reopen แล้วต้องโยน',
     pairCase.every(([x, bk]) => {
       let threw = false;
       try { trimReturn(x, bk, { cut: 10, by: 'TP' }); } catch { threw = true; }
       return fixOf(x, bk, 10) === 'trim' ? !threw : threw;
     }), JSON.stringify(pairCase.map(([x, bk]) => [x.id, fixOf(x, bk, 10)])));
  ok('จอ: หน้าต่างตรวจกับการ์ดส่งเหตุที่ลดยอดคืนไม่ได้ (trimBlockOf) เข้า doubleFixOf ทั้งสองที่',
     /const chkFixOf = x => \(chkKnown\.value \? doubleFixOf\(\{[\s\S]{0,120}blocked: trimBlockOf\(x, entries\.value\) \}\) : ''\);/.test(appN4)
     && /const foFixOf = \(x, g\) => doubleFixOf\(\{[\s\S]{0,160}blocked: trimBlockOf\(x\.row, entries\.value\) \}\)/.test(appN4));
}

/* ── ไทม์ไลน์ทั้งเรื่อง (ปุ่ม ? ในปุ่มกรอง ยกเลิกแล้ว / ไม่ติดตามแล้ว · เจ้าของขอ 8 ธ.ค. 2026) ── */
{
  const { storyLog, SOURCE_LABEL } = await import('../v2/master/follow.js');
  const E = 'NSE', PO = 'TM9270H900', C = '3220700001';
  const t = n => `2026-12-07T0${n}:00:00.000Z`;
  const rcv = (id, qty, at, more = {}) => ({ id, kind: 'receive', entity: E, doc_ref: PO, material_code: C, qty, person: 'สมชาย',
                                              at, created_at: at, note: '', voided: false, void_at: '', void_by: '', void_reason: '', ...more });
  const story = (id, more = {}) => ({ id, kind: 'over', entity: E, po: PO, code: C, qty: 1822, done_qty: 0, done: false, source: 'auto',
                                      created_at: t(3), created_by: 'TP', voided: false, void_at: '', void_by: '', void_reason: '', ...more });
  const ents = [rcv('R1', 3040, t(1)),
                rcv('R2', 1822, t(2), { voided: true, void_at: t(5), void_by: 'kyaw', void_reason: 'คีย์รับเข้าซ้ำ' })];
  const s1 = story('S1', { voided: true, void_at: t(4), void_by: 'kyaw', void_reason: 'ยกเลิกเรื่อง — 2time' });
  const log = storyLog([s1], ents, { kind: 'over', entity: E, po: PO, code: C, bom: 3040 });
  ok('ไทม์ไลน์ over: รับ 3,040 → รับ 1,822 → ตั้งเรื่อง → ยกเลิกเรื่อง → ยกเลิกรับเข้า เรียงตามเวลา',
     JSON.stringify(log.map(r => r.act)) === JSON.stringify(['recv', 'recv', 'set', 'cancel', 'void-recv']), JSON.stringify(log.map(r => r.act)));
  ok('ไทม์ไลน์ over: รับเข้ารวม / ยอดเกินหลังแต่ละแถว = 3040/0 · 4862/1822 ×3 · 3040/0 (แถวสุดท้ายตรงกับยอดตอนนี้)',
     JSON.stringify(log.map(r => [r.net, r.diff])) === JSON.stringify([[3040, 0], [4862, 1822], [4862, 1822], [4862, 1822], [3040, 0]])
     && log.every(r => r.bom === 3040), JSON.stringify(log.map(r => [r.net, r.bom, r.diff])));
  ok('ไทม์ไลน์ over: แถวหยุดมีเหตุผลไม่มีคำนำหน้าปุ่ม + คน + ยอดค้าง · แถวยกเลิกรับเข้ามีเหตุผล + คนยกเลิก · แถวตั้งเรื่องบอกที่มา',
     log[3].why === '2time' && log[3].by === 'kyaw' && log[3].qty === 1822 && log[3].sid === 'S1'
     && log[4].why === 'คีย์รับเข้าซ้ำ' && log[4].by === 'kyaw' && log[4].qty === 1822 && log[4].sid === ''
     && log[2].note === SOURCE_LABEL.auto && log[2].by === 'TP' && log[0].by === 'สมชาย', JSON.stringify(log));

  // A3 + คู่อื่น + ชนิดอื่น ไม่ปน · ส่งคืนหักรับเข้ารวม · bom ไม่รู้ = left null
  const noise = [rcv('X1', 99, t(1), { entity: 'OTHER' }), rcv('X2', 99, t(1), { material_code: 'ZZZ' }),
                 rcv('X3', 99, t(1), { doc_ref: 'TM000' }), rcv('X4', 99, t(1), { kind: 'issue' }),
                 rcv('B1', 100, t(6), { kind: 'sendback' })];
  const log2 = storyLog([s1, { ...s1, id: 'S9', entity: 'OTHER' }], [...ents, ...noise], { kind: 'over', entity: E, po: PO, code: C.toLowerCase() });
  ok('ไทม์ไลน์: นิติบุคคลอื่น · รหัสอื่น · PO อื่น · จ่ายออก ไม่ปน (A3) · ส่งคืนหักรับเข้ารวม · ไม่รู้ BOM = ยอดเกิน null',
     log2.length === 6 && log2[5].act === 'back' && log2[5].net === 2940 && log2.every(r => r.diff === null && r.bom === null)
     && !log2.some(r => r.sid === 'S9'), JSON.stringify(log2.map(r => [r.act, r.net])));
  ok('ไทม์ไลน์: ไม่มีนิติบุคคล / ชนิดอื่น = ว่าง',
     storyLog([s1], ents, { kind: 'over', entity: '', po: PO, code: C }).length === 0
     && storyLog([s1], ents, { kind: 'buy', entity: E, po: PO, code: C }).length === 0);

  // เรียงด้วย created_at ไม่ใช่ at — ใบรับเข้าคีย์ย้อนวัน (at เก่า) แต่คีย์หลังยกเลิกเรื่อง ต้องอยู่หลังแถวยกเลิก
  const late = rcv('R3', 10, '2026-12-01T00:00:00.000Z', { created_at: t(7) });
  const log3 = storyLog([s1], [...ents, late], { kind: 'over', entity: E, po: PO, code: C, bom: 3040 });
  ok('ไทม์ไลน์: เรียงตามเวลาที่คีย์จริง (created_at) ไม่ใช่วันที่ของที่เลือกย้อนได้ (at)',
     log3[log3.length - 1].act === 'recv' && log3[log3.length - 1].qty === 10, JSON.stringify(log3.map(r => r.act)));

  // short: ไม่ติดตาม (ตั้งแล้วยกเลิกในก้าวเดียว) ไม่มีแถวตั้งเรื่องซ้ำ · กลับมาติดตาม = restart · ปิดเรื่อง · ยอดขาดไม่ต่ำกว่า 0
  const sh = (id, more) => ({ ...story(id, more), kind: 'short', qty: 40 });
  const k1 = sh('K1', { created_at: t(2), voided: true, void_at: t(2), void_by: 'TP', void_reason: 'ไม่ติดตาม — ยอดน้อย' });
  const k2 = sh('K2', { created_at: t(3), done: true, done_qty: 40, done_at: t(4), done_by: 'TP' });
  const log4 = storyLog([k2, k1], [rcv('R1', 60, t(1)), rcv('R5', 50, t(4))], { kind: 'short', entity: E, po: PO, code: C, bom: 100 });
  ok('ไทม์ไลน์ short: ไม่ติดตามไม่มีแถวตั้งเรื่อง · ตั้งใหม่หลังหยุด = กลับมาติดตาม · ปิดเรื่อง · ขาด 40 → เกิน 10 (diff มีเครื่องหมาย)',
     JSON.stringify(log4.map(r => r.act)) === JSON.stringify(['recv', 'skip', 'restart', 'recv', 'done'])
     && log4[1].why === SKIP_WHY && JSON.stringify(log4.map(r => r.diff)) === JSON.stringify([-40, -40, -40, 10, 10]),
     JSON.stringify(log4.map(r => [r.act, r.diff, r.why])));

  // จอ: ปุ่ม ? ทั้ง short และ over · หน้าต่างใช้ storyLog · บรรทัด "ตอนหยุด" ตัวเล็กใต้ยอดเกินเอาออก (เจ้าของ: ตัวเล็กอ่านไม่ได้)
  const appL = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlL = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ปุ่ม ? ในปุ่มกรองหยุดของ short และ over · หน้าต่างอ่านจาก storyLog · ไม่มี "ตอนหยุด" ใต้ยอดเกินแล้ว',
     htmlL.includes(`@click="slogOpen('short', x.s)" data-slog`) && htmlL.includes(`@click="slogOpen('over', x.s)" data-slog`)
     && /const slogRows = computed\(\(\) => \(slog\.open && slog\.s \? storyLog\(shorts\.value, entries\.value,/.test(appL)
     && /v-for="\(r, i\) in slogRows"/.test(htmlL) && !htmlL.includes('ตอนหยุด {{'));

  // ผู้ตรวจ #243 ข้อ 2: ยอดตาม BOM ของ short ในหน้าต่าง — ใช้ที่แช่ไว้ในเรื่องก่อน (ตรงกับแถว) · ไม่มีค่อยใช้สด
  const { storyBom } = await import('../v2/master/follow.js');
  ok('storyBom: short ใช้ bom_qty ของเรื่องก่อน · ไม่มีค่อยใช้สด',
     storyBom({ bom_qty: 100 }, 120) === 100 && storyBom({ bom_qty: '' }, 120) === 120
     && storyBom({}, null) === null && storyBom({ bom_qty: 0 }, 120) === 0 && storyBom(null, 7) === 7);
  ok('จอ: slogBom ของ short ส่งผ่าน storyBom · over ใช้ยอดสดตรง ๆ',
     /return storyBom\(slog\.s, r && !r\.why \? r\.need : null\);/.test(appL)
     && /if \(slog\.kind === 'over'\) \{ const r = foCalcRows\.value\.get\(po \+ '\|' \+ code\); return r && !r\.why && r\.bom_qty != null \? r\.bom_qty : null; \}/.test(appL));
  // เจ้าของ 9 ธ.ค. 2026: over ไม่มีคำว่าขาด — ต่ำกว่าสูตร = ไม่เกิน (ยกเลิกรับเข้าไม่ทำให้เกิด short)
  ok('จอ: ไทม์ไลน์ over หัวคอลัมน์ ยอดเกิน · ต่ำกว่าสูตรขึ้น ไม่เกิน ก่อนถึงแถวขาด · short ยังเป็น เกิน / ขาด',
     htmlL.includes("{{ slog.kind === 'over' ? 'ยอดเกิน' : 'เกิน / ขาด' }}")
     && /เกิน <b>\{\{ mrpNum\(r\.diff\) \}\}<\/b><\/template>\s*<span v-else-if="slog\.kind === 'over'" class="slog-note">ไม่เกิน<\/span>\s*<span v-else-if="r\.diff < 0"/.test(htmlL));
}

/* ── ยอดเกินลดลงหลังตั้งเรื่อง (เจ้าของสั่ง 8 ธ.ค. 2026) ── ตั้งเรื่องแล้วยกเลิกรับเข้า → เกินจริงน้อยกว่ายอดค้าง */
{
  const { overDrops, overDropCauses, overDropFix, dropToOf, DROP_NEW_NOTE, stopMarkOf, stopWhy, overPending, restartOver,
          storyLog, overAll, stoppedOvers } = await import('../v2/master/follow.js');
  const E = 'NSE', PO = 'TM9270H900', C = '3220700001';
  const t = n => `2026-12-07T0${n}:00:00.000Z`;
  const rcv = (id, qty, at, more = {}) => ({ id, kind: 'receive', entity: E, doc_ref: PO, material_code: C, qty, person: 'สมชาย',
                                              at, created_at: at, note: '', voided: false, void_at: '', void_by: '', void_reason: '', ...more });
  const story = (id, more = {}) => ({ id, kind: 'over', entity: E, po: PO, code: C, part_no: 'PN1', unit: 'ดวง', qty: 1822, done_qty: 0, done: false,
                                      source: 'auto', bom_qty: 3040, order_qty: 100, recv_qty: 4862, note: '', return_entry_id: '',
                                      created_at: t(3), created_by: 'TP', voided: false, void_at: '', void_by: '', void_reason: '', ...more });
  const ents = [rcv('R1', 3040, t(1)), rcv('R2', 1822, t(2), { voided: true, void_at: t(5), void_by: 'kyaw', void_reason: 'คีย์รับเข้าซ้ำ' })];
  const calc = over => ({ po: PO, code: C, pn: 'PN1', order: 100, recv: 3040, sentBack: 0, bom_qty: 3040, over, why: '' });
  const S = story('S1');
  const at = over => () => calc(over);

  ok('จับได้: ค้าง 1822 · เกินจริง 0 → ลดเหลือ 0', JSON.stringify(overDrops([S], at(0), { entity: E }).get('S1')) === JSON.stringify({ remain: 1822, real: 0, to: 0 }));
  ok('เกินจริงติดลบ (ขาด) → ลดเหลือ 0 · real เก็บค่าติดลบไว้', JSON.stringify(overDrops([S], at(-40), { entity: E }).get('S1')) === JSON.stringify({ remain: 1822, real: -40, to: 0 }));
  const P = story('S2', { qty: 150, done_qty: 30 });
  ok('คืนไปบางส่วนแล้ว: ค้าง 120 · เกินจริง 70 (หักที่คืนแล้ว) → ลดเหลือ 70', JSON.stringify(overDrops([P], at(70), { entity: E }).get('S2')) === JSON.stringify({ remain: 120, real: 70, to: 70 }));
  ok('ไม่จับ: เกินจริงเท่า / มากกว่ายอดค้าง · ต่างแค่เศษ · คิดไม่ได้ (null · why)',
     overDrops([S], at(1822), { entity: E }).size === 0 && overDrops([S], at(2000), { entity: E }).size === 0
     && overDrops([S], at(1821.9999), { entity: E }).size === 0
     && overDrops([S], () => null, { entity: E }).size === 0 && overDrops([S], () => ({ ...calc(0), why: 'x' }), { entity: E }).size === 0);
  ok('ไม่จับ: นิติบุคคลอื่น (A3) · ไม่มีนิติบุคคล · เรื่องยกเลิกแล้ว · คืนครบแล้ว · short',
     overDrops([S], at(0), { entity: 'OTHER' }).size === 0 && overDrops([S], at(0), { entity: '' }).size === 0
     && overDrops([{ ...S, voided: true }], at(0), { entity: E }).size === 0 && overDrops([{ ...S, done: true }], at(0), { entity: E }).size === 0
     && overDrops([{ ...S, kind: 'short' }], at(0), { entity: E }).size === 0);
  ok('ไม่จับ: คู่เดียวกันมีเรื่องเปิดสองเรื่อง (แบ่งยอดไม่ได้ — การ์ดเรื่องซ้ำจัดการก่อน)',
     overDrops([S, story('S3', { qty: 5 })], at(0), { entity: E }).size === 0);

  const cz = overDropCauses(S, [...ents, rcv('R3', 10, t(6)), rcv('R4', 5, t(1), { kind: 'sendback' }), rcv('R5', 7, t(7), { kind: 'sendback' })],
                            { ...calc(0), bom_qty: 3000 });
  ok('เหตุ: ยกเลิกรับเข้าหลังตั้งเรื่อง (คน + เหตุผล) · รับเข้าหลังตั้งเรื่อง · ส่งคืนที่ไม่ใช่ของเรื่องนี้ · BOM เปลี่ยน — ก่อนตั้งเรื่องไม่นับ',
     JSON.stringify(cz.map(c => [c.act, c.qty])) === JSON.stringify([['void-recv', 1822], ['recv', 10], ['back', 7], ['bom', 3000]])
     && cz[0].by === 'kyaw' && cz[0].why === 'คีย์รับเข้าซ้ำ' && cz[3].from === 3040, JSON.stringify(cz));
  ok('เหตุ: ส่งคืนที่ผูกกับเรื่องนี้เอง (return_entry_id) ไม่ใช่เหตุ',
     overDropCauses({ ...S, return_entry_id: 'X OWN' }, [rcv('OWN', 9, t(8), { kind: 'sendback' })], null).length === 0);

  const z = overDropFix(S, calc(0), ents, { by: 'มาลัย', date: '2026-12-08', follows: [S] });
  ok('ปิดเรื่อง (เกินจริง 0): เรื่องเดิมยกเลิกแบบ "ยกเลิกเรื่อง" · เหตุผลบอกจาก X เหลือ N + ใบที่ยกเลิก · ไม่ตั้งเรื่องใหม่',
     z.fresh === null && z.old.voided && stopMarkOf(z.old) === 'cancel' && z.old.void_by === 'มาลัย'
     && stopWhy(z.old) === 'ยอดเกินลดลงจาก 1822 เหลือ 0 · ยกเลิกรับเข้า 1822 (คีย์รับเข้าซ้ำ)' && dropToOf(z.old) === 0
     && z.old.qty === 1822, stopWhy(z.old));
  const y = overDropFix(P, calc(70), [], { by: 'มาลัย', date: '2026-12-08', at: '2026-12-08T03:00:00.000Z', follows: [P] });
  ok('ลดยอด (เกินจริง 70): เรื่องใหม่ 70 คู่เดิม นิติบุคคลเดิม ป้าย "ตั้งใหม่ตามยอดจริง" · BOM / รับเข้าตอนนี้ · เดิมจำ N = 70',
     y.fresh && y.fresh.qty === 70 && y.fresh.done_qty === 0 && y.fresh.entity === E && y.fresh.po === PO && y.fresh.code === C
     && y.fresh.note === DROP_NEW_NOTE && y.fresh.source === 'auto' && y.fresh.bom_qty === 3040 && y.fresh.recv_qty === 3040
     && y.fresh.created_by === 'มาลัย' && y.fresh.date === '2026-12-08' && dropToOf(y.old) === 70
     && stopWhy(y.old) === 'ยอดเกินลดลงจาก 120 เหลือ 70', JSON.stringify(y.fresh));
  const y2 = overDropFix(P, calc(70), [], { by: 'มาลัย', date: '2026-12-08', follows: [P] });
  ok('เรื่องใหม่ตั้งหลังเวลายกเลิกเรื่องเดิมเสมอ (ไม่ใช่มิลลิวินาทีเดียวกัน) → เรื่องเดิมไม่ค้างในปุ่มกรอง "ยกเลิกแล้ว"',
     y2.fresh.created_at > y2.old.void_at && stoppedOvers([y2.old, y2.fresh], { entity: E }).length === 0
     && stoppedOvers([z.old], { entity: E }).length === 1, y2.fresh.created_at + ' ' + y2.old.void_at);
  let e1 = '', e2 = '';
  try { overDropFix(S, calc(0), ents, { by: '' }); } catch (e) { e1 = e.message; }
  try { overDropFix(S, calc(1822), ents, { by: 'มาลัย' }); } catch (e) { e2 = e.message; }
  ok('ไม่มีชื่อคนกด / ยอดไม่ได้ลดแล้ว = ไม่ทำ', /ผู้บันทึก/.test(e1) && /ไม่ต้องแก้/.test(e2), e1 + ' | ' + e2);

  // เพดาน "ไม่ขึ้นอีก" ของเรื่องที่ปิดด้วยปุ่มนี้ = N ไม่ใช่ยอดค้างเดิม — ไม่งั้นของเกินก้อนใหม่ (< 1822) หายเงียบ
  const row = over => ({ po: PO, code: C, over });
  ok('ปิดตอนเกินจริง 0 แล้วรับเกินมาใหม่ 50 → ขึ้น "ต้องตั้งเรื่อง" (เพดาน = 0 ไม่ใช่ 1822) · เกิน 0 ไม่ขึ้น',
     overPending([row(50)], [z.old]).length === 1 && overPending([row(0)], [z.old]).length === 0);
  ok('ยกเลิกเรื่องธรรมดายังใช้ยอดค้างเป็นเพดานเหมือนเดิม',
     overPending([row(50)], [{ ...S, voided: true, void_at: t(6), void_by: 'x', void_reason: 'ยกเลิกเรื่อง — ของเสียหายแล้ว' }]).length === 0);
  let e3 = '';
  try { restartOver(z.old, { by: 'TP' }); } catch (e) { e3 = e.message; }
  ok('กลับมาติดตามเรื่องที่ปิดตอนเกินจริง 0 = ไม่ได้ บอกว่าเกินใหม่จะขึ้นเอง', /ต้องตั้งเรื่อง/.test(e3), e3);
  ok('กลับมาติดตามเรื่องที่ลดยอดไว้ (เช่น บันทึกเรื่องใหม่ไม่สำเร็จ) = ได้ยอด N ไม่ใช่ยอดเก่า',
     restartOver(y.old, { by: 'TP', follows: [y.old] }).qty === 70);
  // ผู้ตรวจ #244 รอบ 2: กล่องยืนยันต้องบอกยอดเดียวกับที่ restartOver ตั้งจริง (เดิมบอก remainOf = ยอดเก่า)
  {
    const { stopRemainOf } = await import('../v2/master/follow.js');
    const appR = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    const foR = appR.slice(appR.indexOf('async function foRestart('), appR.indexOf('const rec = restartOver(', appR.indexOf('async function foRestart(')));
    ok('กล่องยืนยันกลับมาติดตาม over บอกยอดเดียวกับที่ตั้งจริง (stopRemainOf) · เรื่องที่ลดยอด = 70 ไม่ใช่ 120',
       stopRemainOf(y.old) === 70 && stopRemainOf(y.old) === restartOver(y.old, { by: 'TP', follows: [y.old] }).qty
       && foR.includes('ยอด ${stopRemainOf(row)}') && !foR.includes('ยอด ${remainOf(row)}') && foR.includes("'ยอดที่เกินจริงตอนลดยอด'"),
       JSON.stringify({ s: stopRemainOf(y.old), r: remainOf(y.old) }));
  }

  // ไทม์ไลน์: เรื่องใหม่บอกว่าตั้งใหม่ตามยอดจริง
  const lg = storyLog([z.old, { ...y.fresh, po: PO, code: C }], ents, { kind: 'over', entity: E, po: PO, code: C, bom: 3040 });
  ok('ไทม์ไลน์: เรื่องที่ตั้งจากปุ่มลดยอดขึ้นที่มา "ตั้งใหม่ตามยอดจริง"', lg.some(r => r.act === 'set' && r.note === DROP_NEW_NOTE) && !lg.some(r => r.act === 'restart'), JSON.stringify(lg.map(r => [r.act, r.note])));

  // overAll withVoided: คู่ที่ยกเลิกรับเข้าหมดก็มีแถว (รับ 0 · เกินติดลบ) · คิดไม่ได้ไม่ขึ้น · ไม่ส่ง = เหมือนเดิม
  const head = po => (po === PO ? { pn: 'PN1', order: 100 } : null);
  const use = () => 30.4;
  const gone = [rcv('G1', 500, t(1), { voided: true, void_at: t(2), void_by: 'x', void_reason: 'คีย์ผิด PO' }),
                rcv('G2', 9, t(1), { doc_ref: 'TM000', voided: true, void_at: t(2), void_by: 'x', void_reason: 'y' })];
  const wv = overAll(gone, E, { headerOf: head, usageOf: use, min: -Infinity, withVoided: true });
  ok('overAll withVoided: ยกเลิกรับเข้าหมด = แถวรับ 0 เกิน −3040 · PO ที่คิดไม่ได้ไม่ขึ้น · ไม่ส่ง withVoided = ไม่มีแถว (เหมือนเดิม)',
     wv.length === 1 && wv[0].recv === 0 && wv[0].over === -3040
     && overAll(gone, E, { headerOf: head, usageOf: use, min: -Infinity }).length === 0, JSON.stringify(wv));

  // จอ: ต่อสายครบ
  const appD = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlD = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: foCalc0 ส่ง withVoided · ตัวจับใช้ overDrops · กล่องคืนบล็อกด้วย returnOverProblem ทุกแบบ · บันทึกเรื่องเดิมก่อนเรื่องใหม่',
     /min: -Infinity, withVoided: true \}/.test(appD)
     && /const foDrops = computed\(\(\) => overDrops\(shorts\.value, foCalcRowOf, \{ entity: entity\.value \}\)\);/.test(appD)
     && /return returnOverProblem\(rtQty\.value, foRealOf\(rt\.row\)\);/.test(appD)
     && /await fsPut\(old\);[^\n]*\n\s*if \(fresh\) await fsPut\(fresh\);/.test(appD)
     && !/returnOverWarn\(\{[^}]*over:/.test(appD));
  ok('จอ: ช่องยอดที่เกินจริงตอนนี้ · ป้าย + ? · ปุ่มแก้ในแถว · ปุ่มกรอง · กล่องคืนมีปุ่มแก้ · หน้าต่างยืนยัน',
     htmlD.includes('<th class="r">ยอดที่เกินจริงตอนนี้</th>') && htmlD.includes('data-foreal') && htmlD.includes('<span v-if="foDrops.get(r.s.id)" class="tag bad">ยอดเกินลดลง</span>')
     && htmlD.includes('@click="dfxOpen(r.s)" data-dfx') && htmlD.includes('data-fodrop') && htmlD.includes('@click="dfxOpen(rt.row, true)"')
     && htmlD.includes('data-dfx-box') && htmlD.includes('@click="dfxSave" data-dfx-ok'));
}

console.log('\n=== NEGX. รับยังไม่ถึงสูตร: เกินจริงขึ้น 0 + ขาด N · คำเตือนแยก คืนไปเกินแล้ว / รับยังไม่ถึงสูตร (เจ้าของสั่ง 6 ธ.ค. 2026 · ข้อสังเกตผู้ตรวจ #236) ===');
{
  const { excessOf } = await import('../v2/master/follow.js');
  ok('excessOf: รับ 150 · สูตร 200 → เกินจริง 0 · ขาด 50 · รับ 150 · สูตร 100 → 50 · 0 · คิดไม่ได้ = null',
     JSON.stringify(excessOf({ recv: 150, bom_qty: 200 })) === '{"excess":0,"lack":50}'
     && JSON.stringify(excessOf({ recv: 150, bom_qty: 100 })) === '{"excess":50,"lack":0}'
     && excessOf(null).excess === null && excessOf({ why: 'x' }).lack === null
     && excessOf({ recv: 0.3, bom_qty: 0.1 }).excess === 0.2);
  const E = 'TUE-H', PO = 'TM9270H003';
  const ent = [{ id: 'R1', kind: 'receive', entity: E, doc_ref: PO, material_code: 'C1', qty: 150 },
               { id: 'S1', kind: 'sendback', entity: E, doc_ref: PO, material_code: 'C1', qty: 60 }];
  const c = overAll(ent, E, { headerOf: () => ({ pn: 'PN1', order: 20, since: '' }), usageOf: () => 10, min: -Infinity })[0];
  const g = doubleReturns([{ ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 60, part_no: 'PN1' }), id: 'O1', return_entry_id: 'S1' }],
                         ent, { entity: E, calcOf: () => c })[0];
  ok('การ์ด: เกินจริง 0 · ขาด 50 · คืนไปรวม 60 · คืนเกินไป 60 → คืนไปรวม − เกินจริง = คืนเกินไป ลบกันลงตัว',
     g.excess === 0 && g.lack === 50 && g.sentBack === 60 && g.extra === 60 && g.sentBack - g.excess === g.extra, JSON.stringify(g && [g.excess, g.lack, g.extra]));
  // คำเตือนคืนของเกินยอดเกินจริงถูกแทนด้วยการบล็อก (returnOverProblem · ยอดเกินลดลง 8 ธ.ค. 2026) — ข้อความแยกสองส่วนเหลือที่ยกเลิกเรื่อง
  ok('คำเตือนยกเลิกเรื่อง: คืนไปไม่ถึงยอดติดลบ → แยก · ไม่ได้คืนเลย → รับยังไม่ถึงสูตรอย่างเดียว · คืนไปมาก → คืนไปเกินแล้วอย่างเดียว', (() => {
    const ov = { ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 10, part_no: 'PN1' }) };
    return !cancelOverWarn(ov, -110, 60).includes('110') && cancelOverWarn(ov, -50, 0).includes('0 (รับยังไม่ถึงสูตรอีก 50)')
      && cancelOverWarn(ov, -10, 60).includes('0 (คืนไปเกินแล้ว 10)'); })());
  ok('คำเตือนยกเลิกเรื่อง: ใช้ข้อความเดียวกัน', (() => {
    const ov = { ...makeFollow({ kind: 'over', entity: E, po: PO, code: 'C1', qty: 10, part_no: 'PN1' }) };
    return cancelOverWarn(ov, -110, 60).includes('เกินจริง 0 (คืนไปเกินแล้ว 60 · รับยังไม่ถึงสูตรอีก 50)'); })());
  const appN5 = appOver.replace(/\r\n/g, '\n'), htmlN5 = htmlOver.replace(/\r\n/g, '\n');
  ok('จอ: การ์ดกับหน้าต่างตรวจโชว์เกินจริงไม่ติดลบ + "รับยังไม่ครบสูตร ขาด" · คำเตือนส่งยอดคืน (foBackOf) ทั้งสองทาง',
     htmlN5.includes('<div v-if="g.lack > 0" class="hint" style="font-size:12px">รับยังไม่ครบสูตร ขาด {{ mrpNum(g.lack) }}</div>')
     && htmlN5.includes('{{ mrpNum(chkEx.excess) }}') && !htmlN5.includes('chkCalc.recv - chkCalc.bom_qty')
     && appN5.includes('cancelOverWarn(row, foCalcOf(row.po, row.code), foBackOf(row.po, row.code))'));
}

console.log('\n=== DROPSPLIT. ช่องยอดที่เกินจริงตอนนี้: ติดลบแยก คืนเกินไป / รับยังไม่ครบสูตร (แบบเดียวกับ #242) ===');
{
  const { overSplit } = await import('../v2/master/follow.js');
  ok('overSplit: รับ 10 · คืน 16 · สูตร 14 (over −20) → คืนเกินไป 16 · ขาด 4 (ไม่ใช่ขาด 20)',
     JSON.stringify(overSplit({ over: -20, sentBack: 16 })) === '{"back":16,"lack":4}');
  ok('overSplit: ไม่ได้คืนเลย → ขาดอย่างเดียว · คืนไปมากกว่าที่ติดลบ → คืนเกินไปอย่างเดียว',
     JSON.stringify(overSplit({ over: -50, sentBack: 0 })) === '{"back":0,"lack":50}'
     && JSON.stringify(overSplit({ over: -10, sentBack: 60 })) === '{"back":10,"lack":0}');
  ok('overSplit: เกิน / พอดี / คิดไม่ได้ = 0 ทั้งคู่',
     [overSplit({ over: 5, sentBack: 1 }), overSplit({ over: 0, sentBack: 0 }), overSplit(null), overSplit({ over: null })]
       .every(x => x.back === 0 && x.lack === 0));
  ok('overSplit: ผลรวมสองก้อน = −over ทุกครั้ง (สุ่ม 500)', (() => {
    for (let i = 0; i < 500; i++) {
      const over = -Math.round(Math.random() * 10000) / 100, sentBack = Math.round(Math.random() * 10000) / 100;
      const x = overSplit({ over, sentBack });
      if (x.back < 0 || x.lack < 0 || x.back > sentBack + 1e-9 || Math.abs(x.back + x.lack + over) > 1e-4) return false;
    }
    return true; })());
  const appS = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlS = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ช่องยอดที่เกินจริงตอนนี้ใช้ foSplitOf (overSplit) · ไม่มี "ขาด" ทั้งก้อนแล้ว',
     /const foSplitOf = s => \{ const c = foCalcRowOf\(s\.po, s\.code\); return overSplit\(c && !c\.why \? c : null\); \};/.test(appS)
     && htmlS.includes('คืนเกินไป {{ mrpNum(foSplitOf(r.s).back) }}') && !htmlS.includes('รับยังไม่ครบสูตร ขาด {{ mrpNum(foSplitOf(r.s).lack) }}')
     && !htmlS.includes('ขาด {{ mrpNum(-foRealOf(r.s)) }}'));
}

console.log('\n=== SHORTDROP-A. เพดาน "ไม่ขึ้นอีก" / กลับมาติดตาม อ่านยอดที่ลดของ short (ยอดขาดลดลงจาก X เหลือ N) ===');
{
  const { DROP_WHY, DROP_WHY_SHORT, dropToOf, stopRemainOf, shortPending, shortSettledBy } = await import('../v2/master/follow.js');
  // เลขสมมติทั้งหมด (F3)
  const E = 'E1', PO = 'TM0000X001', C = '9990000001';
  const t = n => `2026-12-09T0${n}:00:00.000Z`;
  const story = (id, more = {}) => ({ id, kind: 'short', type: 'ขาด', entity: E, po: PO, code: C, part_no: 'PN-X', unit: 'PC', qty: 500, done_qty: 0,
                                      done: false, source: 'delta', eta: '', bom_qty: 1000, order_qty: 10, recv_qty: 500, note: '', receive_entry_id: '',
                                      created_at: t(1), created_by: 'TP', voided: false, void_at: '', void_by: '', void_reason: '', ...more });
  /* ใบ 1 shortover (เกณฑ์ 5.6): cancelShort / cancelOver ปฏิเสธเหตุผลที่คนพิมพ์ขึ้นต้นด้วยคำนำหน้าลดยอดแล้ว
   * ชุดนี้ทดสอบ "ตัวอ่าน" (dropToOf / stopRemainOf / เพดาน) จึงสร้างแถวที่บันทึกไว้แล้วตรง ๆ ด้วย voidFollow
   * รูป void_reason เดียวกับที่ cancelStop เขียน (CANCEL_MARK — เหตุผล) — แถวแบบนี้ยังมีในข้อมูลเดิม / มาจากตัวลดยอดของระบบ */
  const stored = (row, why, by = 'TP') => voidFollow(row, { by, reason: `${CANCEL_MARK} — ${why}` });
  const drop = (row, x, n, at) => ({ ...stored(row, `${DROP_WHY_SHORT} ${x} เหลือ ${n} · รับเข้าตามไฟล์ Kit List แล้ว`, 'มาลัย'),
                                     ...(at ? { void_at: at, updated_at: at } : {}) });
  const pend = (short, follows) => shortPending([{ po: PO, code: C, short }], follows).length;

  // 19 · 33 — เขียนด้วย cancelShort แล้วอ่านกลับ (ไปกลับ) · over เดิมไม่เปลี่ยน
  const d420 = drop(story('S1'), 500, 420, t(2));
  ok('19/33 ไปกลับ: เหตุผล "ยอดขาดลดลงจาก 500 เหลือ 420" → dropToOf = 420 · stopRemainOf = 420 (ไม่ใช่ยอดค้าง 500)',
     stopMarkOf(d420) === 'cancel' && stopWhy(d420).startsWith('ยอดขาดลดลงจาก 500 เหลือ 420') && dropToOf(d420) === 420
     && stopRemainOf(d420) === 420 && remainOf(d420) === 500, stopWhy(d420));
  ok('19/33 คำนำหน้า short ต่างจาก over · over ยังอ่านได้เหมือนเดิม · ยกเลิกธรรมดา / ไม่ติดตาม = null ใช้ยอดค้าง',
     DROP_WHY_SHORT === 'ยอดขาดลดลงจาก' && DROP_WHY === 'ยอดเกินลดลงจาก'
     && dropToOf({ ...story('O1', { kind: 'over' }), voided: true, void_reason: `${CANCEL_MARK} — ${DROP_WHY} 120 เหลือ 70` }) === 70
     && dropToOf(cancelShort(story('S9'), { by: 'TP', why: 'ของเสียหายแล้ว' })) === null
     && dropToOf({ ...story('S8'), voided: true, void_reason: `${SKIP_MARK} — ${DROP_WHY_SHORT} 500 เหลือ 0` }) === null
     && stopRemainOf(cancelShort(story('S9'), { by: 'TP', why: 'ของเสียหายแล้ว' })) === 500);

  // 20 · 22 — ลดเหลือ 0 แล้วขาดขึ้นมาใหม่ ต้องกลับมาขึ้น (บั๊กเพดาน X ของเจ้าของ)
  const d0 = drop(story('S2'), 500, 0, t(2));
  ok('20 ลดเหลือ 0 แล้วขาดใหม่ 30 → ขึ้นที่ "ต้องตั้งเรื่อง" (shortPending) ทันที ไม่ติดเพดาน 500',
     pend(30, [d0]) === 1 && pend(0.0004, [d0]) === 0, JSON.stringify(shortPending([{ po: PO, code: C, short: 30 }], [d0])));
  ok('20 เทียบ: ยกเลิกเรื่องธรรมดายังใช้ยอดค้าง 500 เป็นเพดานเหมือนเดิม',
     pend(30, [cancelShort(story('S3'), { by: 'TP', why: 'ของเสียหายแล้ว' })]) === 0);
  const by0 = shortSettledBy([d0]);
  ok('22 ลดเหลือ 0 · ขาดตอนนี้ 0 → จบเพราะยกเลิกเรื่อง (how cancel · id เรื่องเดิม) · ขาด 30 → ไม่จบ',
     JSON.stringify(by0(PO, C, 0)) === JSON.stringify({ how: 'cancel', id: 'S2' }) && by0(PO, C, 30) === null);

  // 21 — ลดเหลือ N > 0 + เรื่องใหม่ (ตั้งหลังเวลายกเลิก) → เพดานเรื่องเดิมหมดอายุ · ยกเลิกเรื่องใหม่ = เพดานของเรื่องใหม่
  const fresh = story('S4', { qty: 420, created_at: '2026-12-09T02:00:00.001Z', note: 'ตั้งใหม่ตามยอดจริง' });
  ok('21 เรื่องใหม่เปิดอยู่ → stopGate ของเรื่องเดิมไม่กัน (shortSettledBy = null ทุกยอด) · การ์ดไม่ขึ้นซ้ำเพราะมีเรื่องเปิด',
     shortSettledBy([d420, fresh])(PO, C, 420) === null && shortSettledBy([d420, fresh])(PO, C, 10) === null && pend(420, [d420, fresh]) === 0);
  const freshOff = { ...cancelShort(fresh, { by: 'TP', why: 'ไม่ตามแล้วของพอ' }), void_at: t(5), updated_at: t(5) };
  ok('21 ยกเลิกเรื่องใหม่ภายหลัง → เพดาน = ยอดค้างของเรื่องใหม่ 420 (ขาด 400 ไม่ขึ้น · 430 ขึ้น)',
     pend(400, [d420, freshOff]) === 0 && pend(430, [d420, freshOff]) === 1);
  ok('21 เทียบ: ลดเหลือ 420 ไม่มีเรื่องใหม่ (บันทึกเรื่องใหม่ไม่สำเร็จ) → เพดาน 420 ไม่ใช่ 500',
     pend(430, [d420]) === 1 && pend(420, [d420]) === 0);

  // 23 — กลับมาติดตาม
  let e0 = '';
  try { restartShort(d0, { by: 'TP', follows: [d0] }); } catch (e) { e0 = e.message; }
  ok('23 กลับมาติดตามเรื่องที่ลดยอด = ได้ยอด N (420) ไม่ใช่ยอดค้างเดิม 500',
     restartShort(d420, { by: 'TP', follows: [d420] }).qty === 420);
  ok('23 มาแล้วบางส่วน: ตั้ง 500 มาแล้ว 100 ลดจาก 400 เหลือ 320 → กลับมาติดตามได้ 320',
     restartShort(drop(story('S5', { done_qty: 100, receive_entry_id: 'R-X' }), 400, 320, t(2)), { by: 'TP' }).qty === 320);
  ok('23 ลดเหลือ 0 → กลับมาติดตามไม่ได้ · บอกทางด้วยปุ่มที่มีบนจอ "ต้องตั้งเรื่อง"', /ต้องตั้งเรื่อง/.test(e0) && /ขาดจริงเหลือ 0/.test(e0), e0);
  ok('23 ยกเลิกเรื่องธรรมดายังได้ยอดค้างเหมือนเดิม',
     restartShort(cancelShort(story('S6', { done_qty: 100 }), { by: 'TP', why: 'ของเสียหายแล้ว' }), { by: 'TP' }).qty === 400);

  // 24 · 25 — จอต่อสาย
  const appA = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlA = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const fsR = appA.slice(appA.indexOf('async function fsRestart('), appA.indexOf('const rec = restartShort(', appA.indexOf('async function fsRestart(')));
  ok('24 กล่องยืนยันกลับมาติดตาม short บอกยอดเดียวกับที่ตั้งจริง (stopRemainOf) + "ยอดที่ขาดจริงตอนลดยอด"',
     fsR.includes('ยอด ${stopRemainOf(row)}') && !fsR.includes('ยอด ${remainOf(row)}') && fsR.includes("'ยอดที่ขาดจริงตอนลดยอด'"));
  ok('25 ปุ่ม "กลับมาติดตาม" ของ short ซ่อนเมื่อลดเหลือ 0',
     /<button v-if="dropToOf\(x\.s\) !== 0" class="btn" :disabled="starting\.has\('fsrestart\|' \+ x\.s\.id\)" @click="fsRestart\(x\.s\)">กลับมาติดตาม<\/button>/.test(htmlA));

  // ผลตรวจ codex ข้อ 1 — คำนำหน้าต้องตรงชนิดเรื่อง (คนพิมพ์มือ "ยอดขาดลดลงจาก…" บน over ไม่ใช่การลดยอด)
  const ostory = (id, more = {}) => story(id, { kind: 'over', type: '', ...more });
  ok('codex1 "ยอดขาดลดลงจาก" บนเรื่อง over = ยกเลิกธรรมดา (null · เพดาน = ยอดค้าง) · "ยอดเกินลดลงจาก" บน short = null เหมือนกัน',
     dropToOf(stored(ostory('O2'), `${DROP_WHY_SHORT} 500 เหลือ 0 พิมพ์เอง`)) === null
     && stopRemainOf(stored(ostory('O2'), `${DROP_WHY_SHORT} 500 เหลือ 0 พิมพ์เอง`)) === 500
     && dropToOf(stored(story('S10'), `${DROP_WHY} 500 เหลือ 0 พิมพ์เอง`)) === null
     && stopRemainOf(stored(story('S10'), `${DROP_WHY} 500 เหลือ 0 พิมพ์เอง`)) === 500
     && dropToOf(stored(ostory('O3'), `${DROP_WHY} 500 เหลือ 70 พิมพ์เอง`)) === 70);
  ok('codex1 คำนำหน้าผิดชนิดไม่ถือเป็นการลดยอด: ลดเหลือ 0 ผิดชนิด → ขาด 30 ไม่ขึ้น (เพดาน 500 ของยกเลิกธรรมดา) · กลับมาติดตามได้ยอดค้าง',
     pend(30, [stored(story('S11'), `${DROP_WHY} 500 เหลือ 0 พิมพ์เอง`)]) === 0
     && restartShort(stored(story('S12'), `${DROP_WHY} 500 เหลือ 0 พิมพ์เอง`), { by: 'TP' }).qty === 500);

  // ผลตรวจ codex ข้อ 4 — เลขมีจุลภาค (คนพิมพ์มือ) ต้องไม่อ่านได้ 1 · ตัวเขียนของระบบไม่ใส่จุลภาค
  const big = story('S13', { qty: 1500 });
  ok('codex4 "ยอดขาดลดลงจาก 1,500 เหลือ 1,200" → 1200 ไม่ใช่ 1 · เลขไม่มีจุลภาค / ทศนิยมอ่านเหมือนเดิม',
     dropToOf(drop(big, '1,500', '1,200')) === 1200 && stopRemainOf(drop(big, '1,500', '1,200')) === 1200
     && dropToOf(drop(big, 1500, 1200)) === 1200 && dropToOf(drop(big, 1500, 12.5)) === 12.5
     && dropToOf(stored(ostory('O4', { qty: 1500 }), `${DROP_WHY} 1,500 เหลือ 1,200 พิมพ์เอง`)) === 1200);
  {
    const { overDropFix } = await import('../v2/master/follow.js');
    const oc = { po: PO, code: C, pn: 'PN-X', order: 10, recv: 2200, sentBack: 0, bom_qty: 1000, over: 1200, why: '' };
    const og = ostory('O5', { qty: 1500, source: 'auto', recv_qty: 2500, return_entry_id: '' });
    const fx = overDropFix(og, oc, [], { by: 'มาลัย', date: '2026-12-09', follows: [og] });
    ok('codex4 ตัวเขียนเหตุผลลดยอด (overDropFix) ไม่ใส่จุลภาค: ยอด 1200 → "เหลือ 1200" · อ่านกลับได้ 1200',
       stopWhy(fx.old).startsWith('ยอดเกินลดลงจาก 1500 เหลือ 1200') && !/\d,\d/.test(stopWhy(fx.old)) && dropToOf(fx.old) === 1200,
       stopWhy(fx.old));
  }

  // ผลตรวจ codex ข้อ 5 — ตาราง "ยกเลิกแล้ว" ขึ้นยอดขาดเดียวกับกล่องยืนยันกลับมาติดตาม (stopRemainOf)
  const part = drop(story('S14', { done_qty: 100, receive_entry_id: 'R-X' }), 400, 320, t(2));
  ok('codex5 ตั้ง 500 มาแล้ว 100 ลดจาก 400 เหลือ 320 → หลักฐาน ขาด 320 = ยอดกลับมาติดตาม · รับเข้า = BOM − ขาด = 680 (บวกลบลง)',
     JSON.stringify(stopEvidence(part)) === JSON.stringify({ bom: 1000, recv: 680, short: 320 })
     && stopEvidence(part).short === restartShort(part, { by: 'TP' }).qty, JSON.stringify(stopEvidence(part)));
  ok('codex5 ยกเลิกธรรมดา / ไม่ติดตาม (แม้เหตุผลหน้าตาเหมือนลดยอด) ยังใช้ยอดค้างเหมือนเดิม (มาแล้ว 100 → ขาด 400 · รับเข้า 600) · ลดเหลือ 0 → ขาด 0 รับเข้า 1000',
     JSON.stringify(stopEvidence(cancelShort(story('S15', { done_qty: 100 }), { by: 'TP', why: 'ของเสียหายแล้ว' }))) === JSON.stringify({ bom: 1000, recv: 600, short: 400 })
     && JSON.stringify(stopEvidence({ ...story('S16', { done_qty: 100 }), voided: true, void_reason: `${SKIP_MARK} — ${DROP_WHY_SHORT} 400 เหลือ 0` })) === JSON.stringify({ bom: 1000, recv: 600, short: 400 })
     && JSON.stringify(stopEvidence(d0)) === JSON.stringify({ bom: 1000, recv: 1000, short: 0 }));
}

console.log('\n=== H3. เพดาน BOM ของปุ่ม "มาแล้ว" (เจ้าของเคาะ 9 ธ.ค. 2026 "ทุกอย่างต้องเป็นไปตามไฟล์") ===');
{
  /* เลขทั้งหมดสมมติ — PO-T1 สั่ง 10 ชิ้น · สูตร PN-T1: A1 ชิ้นละ 1 (ต้องใช้ 10) · B1 ชิ้นละ 0.5 (5) · D1 ชิ้นละ 0.06 (0.6)
   * PO-T2 สั่ง 4 ชิ้น ยังไม่เคยรับเลย · PO-NB ไม่มีสูตร */
  const EH = 'TUE-H', EU = 'TUE-U', at = '2026-12-09T03:00:00.000Z', day = '2026-12-09';
  const heads = { 'PO-T1': { pn: 'PN-T1', order: 10, since: '2026-01-01' },
                  'PO-T2': { pn: 'PN-T1', order: 4, since: '2026-01-01' },
                  'PO-NB': { pn: 'PN-NONE', order: 5, since: '2026-01-01' } };
  const opt = { headerOf: po => heads[po] || null,
                bomRowsOf: pn => pn === 'PN-T1' ? [{ code: 'A1', usage: 1 }, { code: 'B1', usage: 0.5 }, { code: 'D1', usage: 0.06 }] : [] };
  const mv = (kind, code, qty, x = {}) => ({ id: 'M' + Math.random().toString(36).slice(2, 8), entity: EH, kind,
                                             material_code: code, qty, doc_ref: 'PO-T1', voided: false, ...x });
  const led = [mv('receive', 'A1', 6), mv('sendback', 'A1', 2), mv('receive', 'B1', 5),
               mv('receive', 'D1', 0.1), mv('receive', 'D1', 0.2),
               mv('receive', 'A1', 50, { voided: true }), mv('receive', 'A1', 100, { entity: EU })];
  const left = (code, po = 'PO-T1', entries = led, ent = EH) => bomLeftOf(entries, ent, po, code, opt);

  // ── bomLeftOf: สูตรเดียวกับ shortAll ──
  const calc = shortAll(led, EH, { ...opt, all: true }).filter(r => r.po === 'PO-T1');
  ok('bomLeftOf เท่ากับ short ของ shortAll ทุกรหัสของ PO ที่รับแล้ว',
     calc.length === 3 && calc.every(r => left(r.code).left === r.short), JSON.stringify(calc.map(r => [r.code, r.short, left(r.code).left])));
  ok('หักส่งคืน Delta (รับ 6 − คืน 2 = 4 → ยังขาด 6) · ไม่ส่งคืน = ขาด 4',
     left('A1').left === 6 && left('A1', 'PO-T1', led.filter(e => e.kind !== 'sendback')).left === 4);
  ok('ใบที่ยกเลิกไม่นับ · นิติบุคคลอื่นไม่นับ (A3)', left('A1').left === 6 && left('A1', 'PO-T1', led, EU).left === 0);
  ok('รับเกินสูตร = 0 ไม่ติดลบ', left('B1', 'PO-T1', [...led, mv('receive', 'B1', 7)]).left === 0);
  ok('ทศนิยม: สูตร 0.6 − รับ 0.1 + 0.2 = 0.3 พอดี (A2)', left('D1').left === 0.3, String(left('D1').left));
  throws('ไม่ส่งนิติบุคคล = โยน (A3)', () => bomLeftOf(led, '', 'PO-T1', 'A1', opt), 'A3');
  // ── คิดได้แม้ PO ยังไม่เคยรับ (ต่างจาก shortAll ข้อเดียว) ──
  ok('PO ที่ยังไม่เคยรับ: shortAll ไม่มีแถว แต่ bomLeftOf ได้ยอดตามสูตรเต็ม (4 × 1 = 4)',
     !shortAll(led, EH, { ...opt, all: true }).some(r => r.po === 'PO-T2') && left('A1', 'PO-T2').left === 4);
  ok('คิดไม่ได้ = left null พร้อมเหตุ: ไม่รู้จัก PO · ไม่มีสูตร · รหัสไม่อยู่ในสูตร',
     left('A1', 'PO-XX').left === null && left('A1', 'PO-XX').why.includes('ยังไม่รู้จัก PO')
     && left('A1', 'PO-NB').left === null && left('A1', 'PO-NB').why.includes('ไม่มีสูตร')
     && left('Z9').left === null && left('Z9').why.includes('ไม่มีรหัสนี้ในสูตร'));

  // ── arriveShort ต้องได้ bom ──
  const sh = (x = {}) => makeFollow({ kind: 'short', type: 'ขาด', entity: EH, po: 'PO-T1', code: 'A1', part_no: 'PN-T1',
                                      unit: 'PCE', qty: 10, source: 'auto', ...x });
  const go = (row, x) => arriveShort(row, { person: 'ก', date: day, at, ...x });
  // ยอดใบรับเข้าที่ได้ · โยน = ข้อความ (ให้เทสตกเป็นข้อ ไม่ใช่ทั้งไฟล์ล้ม)
  const qtyOf = (row, x) => { try { return go(row, x).entry.qty; } catch (e) { return 'โยน: ' + e.message; } };
  throws('ไม่ส่ง bom = โยน (กันคนเรียกใหม่ลืมเพดาน)', () => go(sh(), { qty: 1 }), 'BOM');

  // ── auto: ตั้งเรื่องจากการ์ด 10 → ของมากับไฟล์ Kit List 6 → กด "มาแล้ว" ได้ไม่เกิน 4 ──
  const card = shortAll([mv('receive', 'B1', 5)], EH, { ...opt, all: true }).find(r => r.code === 'A1');
  const auto = fromShortRow(card, { entity: EH, unit: 'PCE', date: day });
  const viaFile = [mv('receive', 'B1', 5), mv('receive', 'A1', 6)];
  const bomNow = left('A1', 'PO-T1', viaFile);
  ok('ตั้งเรื่องจากการ์ดได้ 10 · หลังรับผ่านไฟล์ 6 BOM ยังขาด 4', auto.qty === 10 && auto.source === 'auto' && bomNow.left === 4);
  throws('ใส่ 5 = โยน บอกยอดสูงสุดและเหตุ', () => go(auto, { qty: 5, bom: bomNow }), 'รับได้ไม่เกิน 4 PCE');
  {
    let msg = '';
    try { go(auto, { qty: 5, bom: bomNow }); } catch (e) { msg = e.message; }
    ok('ข้อความบอกทั้งยอดที่ BOM ยังขาดและยอดค้างของเรื่อง', msg.includes('ยังขาดอีก 4') && msg.includes('ค้าง 10'), msg);
  }
  const got4 = go(auto, { qty: 4, bom: bomNow });
  ok('ใส่ 4 = ผ่าน ได้ใบรับเข้า 4 · เรื่องค้าง 6', got4.entry.qty === 4 && got4.entry.kind === 'receive' && remainOf(got4.rec) === 6);
  throws('เว้นช่อง (ปิดทั้งใบ) แต่ BOM เหลือน้อยกว่ายอดค้าง = โยน ไม่ปิดบางส่วนเงียบ ๆ', () => go(auto, { bom: bomNow }), 'ไม่เกิน 4');
  const full = left('A1', 'PO-T1', [...viaFile, got4.entry]);
  throws('cap = 0 = โยน และบอกให้กด "ยกเลิกเรื่อง"', () => go(got4.rec, { qty: 1, bom: full }), 'ยกเลิกเรื่อง');
  ok('เว้นช่อง + BOM เหลือมากกว่ายอดค้าง = ปิดทั้งใบตามเดิม', qtyOf(sh({ qty: 3 }), { bom: bomNow }) === 3);
  throws('BOM ยังพอ แต่ใส่เกินยอดค้างของเรื่อง = โยน (ไม่เกินค่าต่ำกว่าของสองยอด)', () => go(sh({ qty: 3 }), { qty: 4, bom: bomNow }), 'รับได้ไม่เกิน 3');
  throws('เรื่องที่ยกเลิกแล้ว = บอกว่ายกเลิก ไม่ใช่ข้อความเพดาน', () => go({ ...sh(), voided: true }, { qty: 1, bom: bomNow }), 'ถูกยกเลิก');

  // ── G3: ชื่อที่ข้อความอ้างต้องมีบนจอจริง และไม่ชี้ "เพิ่มเรื่องเอง" ──
  {
    const htmlH = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
    const appH = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    const msgs = [() => go(auto, { qty: 5, bom: bomNow }), () => go(auto, { bom: bomNow }), () => go(got4.rec, { qty: 1, bom: full })]
      .map(f => { try { f(); return ''; } catch (e) { return e.message; } });
    const named = msgs.flatMap(m => [...m.matchAll(/"([^"]+)"/g)].map(x => x[1]));
    const ghost = named.filter(n => !htmlH.includes('>' + n + '<') && !htmlH.includes('<th>' + n) && !appH.includes("label: '" + n + "'"));
    ok('ข้อความเพดานทั้งสามแบบอ้างแต่ปุ่ม/หัวคอลัมน์/แท็บที่มีจริง (G3) · ไม่ชี้ "เพิ่มเรื่องเอง"',
       msgs.every(Boolean) && named.length >= 4 && ghost.length === 0 && msgs.every(m => !m.includes('เพิ่มเรื่องเอง')),
       'ไม่มีบนจอ: ' + ghost.join(' · ') + '  ← ' + msgs.join(' | '));
  }

  // ── เรื่องไม่บอกจำนวน (qty 0 · แถวเก่า) ──
  const z = { ...sh({ type: 'รอส่ง', source: 'file' }), qty: 0 };
  throws('qty 0 + คิด BOM ได้ = ไม่เกินยอดที่ BOM ยังขาด', () => go(z, { qty: 5, bom: bomNow }), 'รับได้ไม่เกิน 4');
  ok('qty 0 + คิด BOM ได้ + ใส่ 4 = ผ่าน', qtyOf(z, { qty: 4, bom: bomNow }) === 4);
  throws('qty 0 + เว้นช่อง = ยังโยนให้ใส่ยอดที่มาเหมือนเดิม', () => go(z, { bom: bomNow }), 'ใส่ยอดที่มา');
  /* ⚠️ ล็อกพฤติกรรมที่เจ้าของเลื่อนไว้ (Q2 · 9 ธ.ค. 2026 "ปล่อยไปก่อน") — คิด BOM ไม่ได้ = ไม่เพิ่มการบล็อก
   *    ถ้าเทสนี้แดงเพราะมีคนเปลี่ยนเป็นบล็อก ต้องได้คำสั่งเจ้าของก่อน */
  const zNb = { ...z, po: 'PO-NB' };
  const nbBom = bomLeftOf(led, EH, 'PO-NB', 'A1', opt);
  ok('Q2 เลื่อนไว้: qty 0 + คิด BOM ไม่ได้ = ไม่มีเพดาน (คงพฤติกรรมเดิม)',
     nbBom.left === null && qtyOf(zNb, { qty: 999, bom: nbBom }) === 999 && arriveCap(zNb, nbBom).cap === null,
     String(qtyOf(zNb, { qty: 999, bom: nbBom })));

  // ── manual เก่า ──
  const man = sh({ source: 'manual' });
  throws('manual + คิด BOM ได้ = ไม่เกิน min(ค้าง, BOM)', () => go(man, { qty: 5, bom: bomNow }), 'รับได้ไม่เกิน 4');
  ok('manual + คิด BOM ได้ + ใส่ 4 = ผ่าน', qtyOf(man, { qty: 4, bom: bomNow }) === 4);
  const manNb = { ...man, po: 'PO-NB' };
  ok('Q2 เลื่อนไว้: manual + คิด BOM ไม่ได้ = เพดานเดิมคือยอดค้างของเรื่อง (ใส่ 10 ผ่าน)',
     qtyOf(manNb, { qty: 10, bom: nbBom }) === 10 && arriveCap(manNb, nbBom).cap === 10,
     String(qtyOf(manNb, { qty: 10, bom: nbBom })));
  throws('Q2 เลื่อนไว้: manual + คิด BOM ไม่ได้ + เกินยอดค้าง = โยนตามเดิม (closeFollow)', () => go(manNb, { qty: 11, bom: nbBom }), 'ไม่เกินยอดที่ค้าง');

  // ── Q1: เรื่องจากใบแจ้งของ Delta ใช้เพดาน BOM ด้วย ──
  const dl = sh({ source: 'delta' });
  throws('delta + คิด BOM ได้ = ไม่เกิน min(ยอดในใบแจ้ง, BOM) — กันรับซ้ำของที่มากับไฟล์ Kit List', () => go(dl, { qty: 5, bom: bomNow }), 'รับได้ไม่เกิน 4');
  ok('delta + ใส่ 4 = ผ่าน', qtyOf(dl, { qty: 4, bom: bomNow }) === 4);

  // ── ทศนิยม (A2) ──
  const dBom = left('D1');
  const dRow = sh({ code: 'D1', qty: 0.5 });
  ok('BOM เหลือ 0.3 จากเศษ 0.1 + 0.2 · ใส่ 0.3 ผ่าน · ใส่ 0.1 + 0.2 ดิบ ๆ ก็ผ่าน (ปัดก่อนเทียบ)',
     qtyOf(dRow, { qty: 0.3, bom: dBom }) === 0.3 && qtyOf(dRow, { qty: 0.1 + 0.2, bom: dBom }) === 0.3);
  throws('ใส่ 0.30001 = เกิน โยน', () => go(dRow, { qty: 0.30001, bom: dBom }), 'รับได้ไม่เกิน 0.3');

  // ── arriveCap ตารางกติกา ──
  ok('arriveCap: บอกจำนวน+BOM ได้ = min · ไม่บอก+BOM ได้ = left · บอก+BOM ไม่ได้ = ยอดค้าง · ไม่บอก+BOM ไม่ได้ = null',
     arriveCap(sh(), { left: 4 }).cap === 4 && arriveCap(sh({ qty: 2 }), { left: 4 }).cap === 2
     && arriveCap(z, { left: 4 }).cap === 4 && arriveCap(sh(), { left: null }).cap === 10 && arriveCap(z, { left: null }).cap === null);
  throws('arriveCap ไม่ส่ง bom = โยน', () => arriveCap(sh()), 'BOM');

  // ── ต่อสาย: fsClose อ่านเรื่อง + สมุดจากฐานข้อมูลตอนกด แล้วส่ง bom เข้า arriveShort (codex ข้อ 3) ──
  {
    const appW = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    const i = appW.indexOf('async function fsClose(');
    const body = i < 0 ? '' : appW.slice(i, appW.indexOf('catch (err)', i));
    ok('fsClose อ่าน shorts + entries จาก IndexedDB ตอนกด แล้วใช้แถวล่าสุด (freshFollow) ไม่ใช่แถวในหน่วยความจำ',
       /const \[one, dbEntries\] = await Promise\.all\(\[db\.get\('shorts', row\.id\), db\.all\('entries'\)\]\);/.test(body)   // แถวเดียวด้วย id (codex รอบ 2 ข้อ 8)
       && /const cur = freshFollow\(normKeysAll\(dbShorts\), plain\(row\)\), book = normKeysAll\(dbEntries\);/.test(body)
       && /arriveShort\(cur, \{[\s\S]*?bom: bomNowOf\(book, cur\)\s*\}\)/.test(body), body.slice(0, 300));
    ok('fsClose ล็อกราย PO + รหัส (กดสองเรื่องของคู่เดียวกันซ้อนในแท็บเดียวไม่ได้) และอ่านฐานข้อมูลภายในล็อก',
       /const pairLock = 'fsbom\|' \+ row\.entity \+ '\|' \+ row\.po \+ '\|' \+ normCode\(row\.code\);/.test(body)
       && body.indexOf('startOnce(starting, pairLock') >= 0 && body.indexOf('startOnce(starting, pairLock') < body.indexOf("db.get('shorts'"));
    ok('bomNowOf ใช้ bomLeftOf กับ poIdx + bomIdx.rowsOf ตัวเดียวกับ shortAll · ทุกที่ใน app.js ที่เรียก arriveShort( ผ่าน fsClose ที่เดียว',
       /const bomNowOf = \(book, s\) => s\.entity \? bomLeftOf\(book, s\.entity, s\.po, s\.code,\s*\{ headerOf: poIdx\.value, bomRowsOf: bomIdx\.value\.rowsOf \}\)/.test(appW)
       && (appW.match(/arriveShort\(/g) || []).length === 1 && body.includes('arriveShort('));
    ok('แท็บอื่นแจ้งเปลี่ยน = โหลด shorts ใหม่ด้วย (จอไม่โชว์ยอดค้างเก่า) · เฉพาะเมื่อแจ้งว่า shorts (codex รอบ 2 ข้อ 8)',
       /db\.onChange\(async \(msg\) => \{[\s\S]{0,1200}if \(msg && msg\.what === 'shorts'\) shorts\.value = normKeysAll\(await db\.all\('shorts'\)\);/.test(appW));
  }
  {
    // freshFollow: แถวในฐานชนะแถวในหน่วยความจำ · ไม่มีในฐาน = ใช้แถวที่ส่งมา
    const mem = sh({ id: 'FX1' }), stored = { ...mem, done_qty: 10, done: true };
    ok('freshFollow: ใช้แถวล่าสุดจากฐาน · ไม่เจอ = แถวเดิม', freshFollow([stored], mem) === stored && freshFollow([], mem) === mem);
    // แท็บค้าง: เรื่องค้าง 3 แท็บแรกรับครบแล้ว แท็บสองกดด้วยแถวเก่า → ใช้แถวจากฐาน = ไม่มียอดค้าง รับซ้ำไม่ได้
    const old3 = sh({ id: 'FX2', qty: 3 }), done3 = go(old3, { bom: { left: 10 } }).rec;
    throws('แท็บค้าง: แถวจากฐาน (รับครบแล้ว) → รับซ้ำไม่ได้', () => go(freshFollow([done3], old3), { qty: 3, bom: { left: 7 } }), 'ปิดไปแล้ว');
  }
}

console.log('\n=== H3b. เพดาน BOM — ทดแทน short · นิติบุคคลจากเลข PO · หน่วย · ปัดเศษ (codex ข้อ 4–7 · เจ้าของเลือก 9 ธ.ค. 2026) ===');
{
  // เลขทั้งหมดสมมติ · TM0001H901 = เลข PO รูปแบบที่บอกนิติบุคคล TUE-H (ตัวอักษรตำแหน่งที่ 7) แต่เป็นเลขแต่งขึ้น
  const at = '2026-12-09T03:00:00.000Z', day = '2026-12-09';
  const st = x => makeFollow({ kind: 'short', type: 'ขาด', entity: 'TUE-H', po: 'PO-T1', code: 'A1', part_no: 'PN-T1',
                               qty: 10, source: 'auto', ...x });
  const go = (row, x) => arriveShort(row, { person: 'ก', date: day, at, ...x });
  const qtyOf = (row, x) => { try { return go(row, x).entry.qty; } catch (e) { return 'โยน: ' + e.message; } };
  const htmlB = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const appB = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const onScreen = n => htmlB.includes('>' + n + '<') || htmlB.includes('<th>' + n) || appB.includes("label: '" + n + "'")
                        || FOLLOW_SEG.short.some(x => x.label === n);
  const ghostsOf = msg => [...msg.matchAll(/"([^"]+)"/g)].map(m => m[1]).filter(n => !onScreen(n));

  // ── ข้อ 5: นิติบุคคลของเรื่องต้องตรงกับเลข PO ──
  const wrongEnt = st({ po: 'TM0001H901', entity: 'TUE-U' });
  const msg5 = poEntityProblem(wrongEnt);
  ok('poEntityProblem: เลข PO บอก TUE-H แต่เรื่องผูก TUE-U = ข้อความบอกเหตุ · ตรงกัน / เลข PO ไม่เข้ารูปแบบ / ยังไม่มีนิติบุคคล = ว่าง',
     msg5.includes('TUE-H') && msg5.includes('TUE-U') && msg5.includes('A3')
     && poEntityProblem(st({ po: 'TM0001H901' })) === '' && poEntityProblem(st()) === '' && poEntityProblem({ ...wrongEnt, entity: '' }) === '', msg5);
  ok('ข้อความนิติบุคคลไม่ตรงอ้างแต่ปุ่ม/แท็บที่มีจริง (G3)', ghostsOf(msg5).length === 0 && /"([^"]+)"/.test(msg5), 'ไม่มีบนจอ: ' + ghostsOf(msg5).join(' · '));
  throws('มาแล้ว: นิติบุคคลไม่ตรงเลข PO = บล็อก (แม้คิด BOM ไม่ได้)', () => go(wrongEnt, { qty: 1, bom: NOBOM }), 'ดูจากเลข PO');
  const ledH = [{ id: 'X1', entity: 'TUE-H', kind: 'receive', material_code: 'A1', qty: 10, doc_ref: 'TM0001H901', voided: false }];
  const optH = { headerOf: po => po === 'TM0001H901' ? { pn: 'PN-T1', order: 10, since: '2026-01-01' } : null,
                 bomRowsOf: pn => pn === 'PN-T1' ? [{ code: 'A1', usage: 1, unit: 'PCE' }] : [] };
  const crossB = bomLeftOf(ledH, 'TUE-U', 'TM0001H901', 'A1', optH);
  ok('bomLeftOf: สมุด TUE-U กับ PO ของ TUE-H = ไม่ใช้หัว PO/สูตรของอีกบริษัท (left null + owner)',
     crossB.left === null && crossB.owner === 'TUE-H' && bomLeftOf(ledH, 'TUE-H', 'TM0001H901', 'A1', optH).left === 0, JSON.stringify(crossB));

  // ── ข้อ 6: หน่วย ──
  const optU = { headerOf: po => po === 'PO-T1' ? { pn: 'PN-T1', order: 10, since: '2026-01-01' } : null,
                 bomRowsOf: pn => pn === 'PN-T1' ? [{ code: 'A1', usage: 1, unit: 'kgm' }, { code: 'B1', usage: 1, unit: '' }] : [] };
  const bU = bomLeftOf([], 'TUE-H', 'PO-T1', 'A1', optU);
  ok('bomLeftOf คืนหน่วยของบรรทัด BOM (ตัวใหญ่) · สูตรไม่บอกหน่วย = ว่าง', bU.unit === 'KGM' && bU.left === 10
     && bomLeftOf([], 'TUE-H', 'PO-T1', 'B1', optU).unit === '', JSON.stringify(bU));
  throws('เรื่องหน่วย GRM แต่ BOM เป็น KGM = บล็อก บอกทั้งสองหน่วย', () => go(st({ unit: 'GRM' }), { qty: 1, bom: bU }), 'หน่วยของเรื่องนี้ (GRM) ไม่ตรงกับหน่วยใน BOM');
  ok('ข้อความหน่วยไม่ตรงอ้างแต่แท็บที่มีจริง (G3)', ghostsOf(bomUnitProblem(st({ unit: 'GRM' }), bU)).length === 0);
  ok('หน่วยตรงกันไม่สนตัวเล็กตัวใหญ่ (kgm = KGM) = ผ่าน', qtyOf(st({ unit: 'kgm' }), { qty: 2, bom: bU }) === 2);
  throws('เรื่องไม่มีหน่วย (ใบแจ้งของ Delta) = ใช้หน่วยของ BOM ในข้อความ', () => go(st({ unit: '', source: 'delta' }), { qty: 5, bom: { ...bU, left: 4 } }), 'รับได้ไม่เกิน 4 KGM');
  throws('BOM ไม่มีหน่วย = ไม่เทียบหน่วย ใช้หน่วยของเรื่องในข้อความ', () => go(st({ unit: 'PCE' }), { qty: 5, bom: { left: 4, unit: '' } }), 'รับได้ไม่เกิน 4 PCE');

  // ── ข้อ 7: เทียบเพดานกับยอดที่จะลงสมุดจริง ──
  const r7 = { ...st({ qty: 1 }), done_qty: 0.00001 };
  // กรอก 0.000035 → ปัดเดี่ยว ๆ ได้ 0.00003 (ไม่เกินเพดาน) แต่ closeFollow บวกยอดสะสมก่อนปัด ยอดที่ลงสมุดจริง = 0.00004
  throws('ขอบการปัด: ยอดที่ลงสมุดจริง 0.00004 เกินเพดาน 0.00003 = โยน (A2)', () => go(r7, { qty: 0.000035, bom: { left: 0.00003 } }), 'รับได้ไม่เกิน 0.00003');
  ok('ขอบการปัด: ยอดที่ลงสมุดจริงไม่เกินเพดาน = ผ่าน และใบรับเข้าเท่าเพดาน', qtyOf(r7, { qty: 0.000025, bom: { left: 0.00003 } }) === 0.00003);

  // ── ข้อ 4: ทดแทน short จากหน้า over ใช้เพดาน BOM ของ PO ปลายทาง ──
  const ov = makeFollow({ kind: 'over', entity: 'TUE-H', po: 'PO-OV', part_no: 'PN-T1', code: 'A1', qty: 20 });
  const s1 = st({ id: 'SX1' }), s2 = st({ id: 'SX2', qty: 3 }), other = st({ id: 'SX3', po: 'PO-T2' });
  const asked = [];
  const bomOf = left => s => { asked.push(s.po); return { left: s.po === 'PO-T2' ? 50 : left, unit: 'PCE', why: '' }; };
  throws('ไม่ส่ง bomOf = โยน (กันคนเรียกใหม่ลืมเพดาน)', () => offsetShorts(ov, [{ row: s1, qty: 1 }], { person: 'ก', at }), 'bomOf');
  throws('ทดแทนเกินที่ BOM ของ PO ปลายทางยังขาด = โยน', () => offsetShorts(ov, [{ row: s1, qty: 5 }], { person: 'ก', at, bomOf: bomOf(4) }), 'รับได้ไม่เกิน 4 PCE');
  const ok4 = offsetShorts(ov, [{ row: s1, qty: 4 }], { person: 'ก', at, bomOf: bomOf(4) });
  const rc4 = ok4.entries.find(e => e.kind === 'receive');
  ok('ทดแทนไม่เกินที่ BOM ยังขาด = ผ่าน · รับเข้าฝั่ง PO ปลายทาง 4 · ถาม BOM ของ PO ปลายทาง (ไม่ใช่ PO ของ over)',
     rc4.qty === 4 && rc4.doc_ref === 'PO-T1' && asked.includes('PO-T1') && !asked.includes('PO-OV'));
  throws('สองเรื่องของ PO + รหัสเดียวกันรวมกันเกิน (3 + 2 > 4) = โยน แม้ทีละแถวไม่เกิน',
         () => offsetShorts(ov, [{ row: s1, qty: 3 }, { row: s2, qty: 2 }], { person: 'ก', at, bomOf: bomOf(4) }), 'รวมทุกเรื่องของ PO นี้');
  ok('คนละ PO ปลายทาง = เพดานแยกกัน', offsetShorts(ov, [{ row: s1, qty: 4 }, { row: other, qty: 6 }], { person: 'ก', at, bomOf: bomOf(4) }).entries.length === 4);
  throws('PO ปลายทางครบ BOM แล้ว = โยน บอกให้เว้นช่องแถวนั้น', () => offsetShorts(ov, [{ row: s1, qty: 1 }], { person: 'ก', at, bomOf: bomOf(0) }), 'ครบตาม BOM');
  ok('Q2 เลื่อนไว้: คิด BOM ไม่ได้ = คงพฤติกรรมเดิม (ทดแทนได้เต็มยอดค้าง 10)',
     offsetShorts(ov, [{ row: s1, qty: 10 }], { person: 'ก', at, bomOf: () => ({ left: null, why: 'ไม่มีสูตร' }) }).entries.length === 2);
  throws('ทดแทน: หน่วยไม่ตรงกับ BOM = โยน', () => offsetShorts(ov, [{ row: st({ unit: 'GRM' }), qty: 1 }], { person: 'ก', at, bomOf: () => ({ left: 9, unit: 'KGM' }) }), 'ไม่ตรงกับหน่วยใน BOM');
  const ovU = makeFollow({ kind: 'over', entity: 'TUE-U', po: 'PO-OV', part_no: 'PN-T1', code: 'A1', qty: 20 });
  throws('ทดแทน: เรื่อง short ผูกนิติบุคคลไม่ตรงเลข PO = โยน (A3)', () => offsetShorts(ovU, [{ row: wrongEnt, qty: 1 }], { person: 'ก', at, bomOf: NOBOMF }), 'ดูจากเลข PO');
}

console.log('\n=== H3c. codex รอบ 2 ข้อ 3 · 4 · 6 · 7 · 8 (เจ้าของเลือก 9 ธ.ค. 2026) ===');
{
  // เลขทั้งหมดสมมติ · TM0001H901 / TM0001U001 = เลข PO รูปแบบที่บอกนิติบุคคล (TUE-H / TUE-U) แต่เป็นเลขแต่งขึ้น
  const at = '2026-12-09T03:00:00.000Z', day = '2026-12-09';
  const st = x => makeFollow({ kind: 'short', type: 'ขาด', entity: 'TUE-H', po: 'PO-T1', code: 'A1', part_no: 'PN-T1',
                               qty: 10, source: 'auto', ...x });
  const go = (row, x) => arriveShort(row, { person: 'ก', date: day, at, ...x });
  const qtyOf = (row, x) => { try { return go(row, x).entry.qty; } catch (e) { return 'โยน: ' + e.message; } };
  const offOf = (over, picks, bomOf) => { try { return offsetShorts(over, picks, { person: 'ก', at, bomOf }).entries.length; }
                                          catch (e) { return 'โยน: ' + e.message; } };
  const htmlC = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const appC = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const onScreen = n => htmlC.includes('>' + n + '<') || htmlC.includes('<th>' + n) || appC.includes("label: '" + n + "'")
                        || FOLLOW_SEG.short.some(x => x.label === n) || FOLLOW_SEG.over.some(x => x.label === n);
  const ghostsOf = msg => [...msg.matchAll(/"([^"]+)"/g)].map(m => m[1]).filter(n => !onScreen(n));
  const why = 'ผูกนิติบุคคลผิด ต้องตั้งเรื่องใหม่ที่บริษัทที่ถูก';

  // ── ข้อ 3: ต้นทาง over ต้องตรงกับเลข PO ด้วย (A3) ──
  const ovBad = makeFollow({ kind: 'over', entity: 'TUE-H', po: 'TM0001U001', part_no: 'PN-T1', code: 'A1', qty: 20 });
  const ovGood = makeFollow({ kind: 'over', entity: 'TUE-U', po: 'TM0001U001', part_no: 'PN-T1', code: 'A1', qty: 20 });
  const sH = st({ id: 'SC1' }), sU = st({ id: 'SC2', entity: 'TUE-U' });
  const r3 = offOf(ovBad, [{ row: sH, qty: 1 }], NOBOMF);
  ok('ทดแทน: over ผูก TUE-H แต่เลข PO บอก TUE-U = โยน ไม่ลงสมุดทั้งคู่ (A3)',
     typeof r3 === 'string' && r3.includes('ดูจากเลข PO') && r3.includes('TUE-U') && r3.includes('over รอคืน'), String(r3));
  ok('ทดแทน: over ตรงกับเลข PO (ตัวคุม) = ผ่าน ลงสมุดคู่ส่งคืน + รับเข้า', offOf(ovGood, [{ row: sU, qty: 1 }], NOBOMF) === 2);
  const msg3 = poEntityProblem(ovBad);
  ok('ข้อความ over ผิดนิติบุคคลชี้แท็บ "over รอคืน" และอ้างแต่ปุ่ม/แท็บที่มีจริง (G3) · เรื่อง short ยังชี้ "short รอส่ง"',
     msg3.includes('"over รอคืน"') && ghostsOf(msg3).length === 0
     && poEntityProblem(st({ po: 'TM0001H901', entity: 'TUE-U' })).includes('"short รอส่ง"'), 'ไม่มีบนจอ: ' + ghostsOf(msg3).join(' · '));

  // ── ข้อ 4: ตรวจหน่วยทุกแถวของ PO + รหัสเดียวกัน ไม่ใช่แค่แถวแรก ──
  const ovH = makeFollow({ kind: 'over', entity: 'TUE-H', po: 'PO-OV', part_no: 'PN-T1', code: 'A1', qty: 20 });
  const kg = () => ({ left: 9, unit: 'KGM', why: '' });
  const r4 = offOf(ovH, [{ row: st({ id: 'SU1', unit: 'KGM' }), qty: 1 }, { row: st({ id: 'SU2', unit: 'GRM' }), qty: 1 }], kg);
  ok('ทดแทน: แถวแรก KGM ผ่าน แถวที่สองของ PO + รหัสเดียวกันเป็น GRM = โยน (ไม่ใช่ลงสมุดทั้งสองแถว)',
     typeof r4 === 'string' && r4.includes('หน่วยของเรื่องนี้ (GRM)'), String(r4));
  ok('ทดแทน: สองแถวหน่วยตรงกันทั้งคู่ (ตัวคุม) = ผ่าน',
     offOf(ovH, [{ row: st({ id: 'SU1', unit: 'KGM' }), qty: 1 }, { row: st({ id: 'SU2', unit: 'kgm' }), qty: 1 }], kg) === 4);

  // ── ข้อ 6: ยกเลิกเรื่องที่ผูกผิดนิติบุคคลแล้ว แถว "ต้องตั้งเรื่อง" ของนิติบุคคลที่ถูกต้องต้องขึ้น ──
  const wrongS = st({ id: 'SW1', po: 'TM0001H901', entity: 'TUE-U', qty: 3 });
  const gone = cancelShort(wrongS, { by: 'ก', why });
  const calcH = [{ po: 'TM0001H901', code: 'A1', short: 3 }];
  ok('ไม่ส่ง entity = พฤติกรรมเดิม (นับทุกเรื่อง) — เรื่อง TUE-U ที่ยกเลิกไปกันแถวไว้',
     shortPending(calcH, [gone]).length === 0);
  ok('ส่ง entity TUE-H = เรื่องที่ยกเลิกของ TUE-U ไม่กันแถวของ TUE-H — กด "ต้องตั้งเรื่อง" ตั้งใหม่ได้',
     shortPending(calcH, [gone], { entity: 'TUE-H' }).length === 1);
  ok('เรื่องที่ยกเลิกของ TUE-H เอง ยังกันแถวเหมือนเดิม (ยอดไม่เกินที่ค้างตอนยกเลิก)',
     shortPending(calcH, [cancelShort({ ...wrongS, entity: 'TUE-H' }, { by: 'ก', why })], { entity: 'TUE-H' }).length === 0);
  ok('เรื่องที่เปิดค้างของอีกนิติบุคคลไม่กัน · ของ TUE-H เอง / ยังไม่มีนิติบุคคล ยังกัน',
     shortPending(calcH, [wrongS], { entity: 'TUE-H' }).length === 1
     && shortPending(calcH, [{ ...wrongS, entity: 'TUE-H' }], { entity: 'TUE-H' }).length === 0
     && shortPending(calcH, [{ ...wrongS, entity: '' }], { entity: 'TUE-H' }).length === 0);
  const wrongO = makeFollow({ kind: 'over', entity: 'TUE-U', po: 'TM0001H901', part_no: 'PN-T1', code: 'A1', qty: 2 });
  const goneO = cancelOver(wrongO, { by: 'ก', why });
  const calcO = [{ po: 'TM0001H901', code: 'A1', over: 2 }];
  ok('over แบบเดียวกัน: ไม่ส่ง entity กันไว้ · ส่ง entity TUE-H = แถวขึ้น',
     overPending(calcO, [goneO]).length === 0 && overPending(calcO, [goneO], { entity: 'TUE-H' }).length === 1);
  ok('app.js: ปุ่ม "ต้องตั้งเรื่อง" ของ short / over ส่งนิติบุคคลบนจอเข้า shortPending / overPending',
     /shortPending\(fsCalc\.value\.filter\([^)]*\), shorts\.value, \{ entity: entity\.value \}\)/.test(appC)
     && /overPending\(foCalc\.value\.filter\(r => !r\.why\), shorts\.value, \{ entity: entity\.value \}\)/.test(appC));

  // ── ข้อ 7: ด่านแรกเทียบยอดที่จะลงสมุดจริง ไม่ปฏิเสธยอดที่พอดีเพดานหลังปัด ──
  const r7 = { ...st({ qty: 1 }), done_qty: 0.00003 };
  // สะสม 0.00003 กรอก 0.000525 → ลงสมุดจริง 0.00052 (round5(0.000555 ทศนิยมลอยตัว) − 0.00003) · ปัดเดี่ยว ๆ ได้ 0.00053
  ok('ขอบการปัด: กรอก 0.000525 ลงสมุดจริง 0.00052 = พอดีเพดาน 0.00052 → รับได้ (A2)',
     qtyOf(r7, { qty: 0.000525, bom: { left: 0.00052 } }) === 0.00052, String(qtyOf(r7, { qty: 0.000525, bom: { left: 0.00052 } })));
  throws('ขอบการปัด: ลงสมุดจริง 0.00054 เกินเพดาน 0.00052 = ยังโยน', () => go(r7, { qty: 0.00054, bom: { left: 0.00052 } }), 'รับได้ไม่เกิน 0.00052');
  // ทางเต็ม: ยอดค้างในเรื่อง = เพดาน BOM = 0.00052 พอดี — ต้องผ่านทั้ง capGate และด่านยอดค้างของ closeFollow
  const r7f = { ...st({ qty: 0.00055 }), done_qty: 0.00003 };
  const full7 = (() => { try { return go(r7f, { qty: 0.000525, bom: { left: 0.00052 } }); } catch (e) { return 'โยน: ' + e.message; } })();
  ok('ทางเต็ม: ค้าง 0.00052 = เพดาน 0.00052 · กรอก 0.000525 → ใบรับเข้า 0.00052 และเรื่องปิดครบ (capGate + closeFollow)',
     typeof full7 === 'object' && full7.entry.qty === 0.00052 && full7.rec.done === true && full7.rec.done_qty === 0.00055, String(full7));
  ok('closeFollow เดี่ยว ๆ: ค้าง 0.00052 กรอก 0.000525 (บวกจริง 0.00052) = ปิดได้ไม่โยน',
     (() => { try { return closeFollow(r7f, { qty: 0.000525, by: 'ก', at }).done === true; } catch (e) { return false; } })());
  throws('ทางเต็ม: กรอก 0.00054 (บวกจริง 0.00054) เกินทั้งยอดค้างและเพดาน = ยังโยน', () => go(r7f, { qty: 0.00054, bom: { left: 0.00052 } }), 'ไม่เกิน');
  throws('closeFollow เดี่ยว ๆ: กรอก 0.00054 เกินยอดค้าง 0.00052 = ยังโยน', () => closeFollow(r7f, { qty: 0.00054, by: 'ก', at }), 'ปิดได้ไม่เกินยอดที่ค้างอยู่ (0.00052)');

  // ── ข้อ 8: อ่านน้อยลง ──
  const i = appC.indexOf('async function fsClose(');
  const body = i < 0 ? '' : appC.slice(i, appC.indexOf('catch (err)', i));
  ok('fsClose อ่านเรื่องแถวเดียวด้วย id (กุญแจหลัก) · ไม่เจอค่อยอ่านทั้งตาราง · สมุดยังอ่านทั้งตาราง (index by_code ตกแถวรหัสเก่าที่เป็นตัวเลข)',
     /const \[one, dbEntries\] = await Promise\.all\(\[db\.get\('shorts', row\.id\), db\.all\('entries'\)\]\);/.test(body)
     && /const dbShorts = one \? \[one\] : await db\.all\('shorts'\);/.test(body), body.slice(0, 300));
  const dbSrc = fs.readFileSync(new URL('../v2/core/db.js', import.meta.url), 'utf8');
  ok('db.get อ่านด้วยกุญแจหลัก · index ของ entries ยังเหมือนเดิม (ไม่ต้องย้ายโครงสร้างฐาน E2)',
     /export async function get\(store, key\)[\s\S]{0,200}objectStore\(store\)\.get\(key\)/.test(dbSrc)
     && /entries:\s+\{ keyPath: 'id', indexes: \[\['by_code', 'material_code'\], \['by_at', 'at'\]\] \}/.test(dbSrc));
  ok('แท็บอื่นแจ้งเปลี่ยน: โหลด shorts เฉพาะเมื่อแจ้งว่า shorts · ตารางอื่นโหลดทุกครั้งเหมือนเดิม',
     /db\.onChange\(async \(msg\) => \{[\s\S]{0,300}entries\.value = normKeysAll\(await db\.all\('entries'\)\);[\s\S]{0,900}if \(msg && msg\.what === 'shorts'\) shorts\.value = normKeysAll\(await db\.all\('shorts'\)\);/.test(appC)
     && !/db\.onChange\([\s\S]{0,1400}\n\s+shorts\.value = normKeysAll/.test(appC));
  // ทางที่ลงสมุดแล้วบันทึกเรื่องต่อ ต้องแจ้ง 'shorts' ไม่งั้นแท็บอื่นไม่โหลดเรื่องใหม่
  const stale = [...appC.matchAll(/db\.announce\('entries'\);?[^\n]*\n((?:[^\n]*\n){0,3})/g)]
    .filter(m => /fsPut\(|db\.put\('shorts'/.test(m[1])).map(m => m[0].trim().slice(0, 80));
  ok("ไม่มีที่ไหนแจ้ง 'entries' แล้วบันทึกเรื่องในสามบรรทัดถัดไป · มาแล้ว / ทดแทน แจ้ง 'shorts'",
     stale.length === 0 && body.includes("db.announce('shorts')")
     && /db\.put\('entries', add\); entries\.value\.push\(\.\.\.add\); db\.announce\('shorts'\);/.test(appC), stale.join(' | '));
}

console.log('\n=== ใบ 3: คนกดยกเลิกใบรับเข้าไม่ได้ (เจ้าของสั่ง 8 ธ.ค. 2026 · 9 ธ.ค. นำเข้าผิดไม่ต้องมีทางแก้) ===');
{
  const sh = [
    { id: 'S1', kind: 'short', entity: 'E1', qty: 10, done_qty: 3, receive_entry_id: 'r-arrive r-other' },
    { id: 'S2', kind: 'short', entity: 'E1', qty: 10, done_qty: 3, receive_entry_id: 'r-dead', voided: true },
    { id: 'S3', kind: 'short', entity: 'E1', qty: 5, done_qty: 5, done: true, receive_entry_id: 'r-closed' },
    { id: 'O1', kind: 'over', entity: 'E1', receive_entry_id: 'r-over', return_entry_id: 'b-1' }
  ];
  const pair = pairIdOf('b-1');
  const fileMsg = userVoidBlock({ id: 'r-file', kind: 'receive' }, sh);
  ok('ใบรับเข้าจากไฟล์: บล็อก · บอกว่ายอดเป็นไปตามไฟล์', /^ใบรับเข้ายกเลิกไม่ได้ — /.test(fileMsg) && /เป็นไปตามไฟล์/.test(fileMsg), fileMsg);
  // ข้อความตามสถานะของเรื่อง (codex ใบ 3 ข้อ 2–3 · เจ้าของเลือก 13 ธ.ค. 2026)
  const closed = userVoidBlock({ id: 'r-closed', kind: 'receive' }, sh);
  ok('ใบจาก "มาแล้ว" ของเรื่องที่ปิดแล้ว: บอกทาง "เอากลับ" ที่หน้า short รอส่ง ปุ่ม "ปิดแล้ว" · บอกว่าย้อนทุกรอบ',
     /มาแล้ว/.test(closed) && /เอากลับ/.test(closed) && /short รอส่ง/.test(closed) && /"ปิดแล้ว"/.test(closed) && /ย้อนทุกรอบ/.test(closed), closed);
  const open = userVoidBlock({ id: 'r-arrive', kind: 'receive' }, sh);
  ok('ใบจาก "มาแล้ว" ของเรื่องที่ยังรอของ (รับบางส่วน): ไม่ชี้ไปปุ่ม "ปิดแล้ว" ที่ยังไม่มี · บอกว่าย้อนได้เมื่อเรื่องปิด',
     /ย้อนได้เมื่อเรื่องปิดแล้ว/.test(open) && /ย้อนทุกรอบ/.test(open) && !/"ปิดแล้ว"/.test(open), open);
  const dead = userVoidBlock({ id: 'r-dead', kind: 'receive' }, sh);
  ok('ใบจาก "มาแล้ว" ของเรื่องที่ยกเลิกไปแล้ว: บอกที่มาถูก (ไม่ขึ้นว่าเป็นใบจากไฟล์) · ยกเลิกไม่ได้',
     /มาแล้ว/.test(dead) && /ยกเลิกไปแล้ว — ยกเลิกใบนี้ไม่ได้/.test(dead) && dead !== fileMsg, dead);
  ok('เลขใบเดียวกันอยู่ทั้งเรื่องที่ยกเลิกและเรื่องที่ยังอยู่ → ใช้เรื่องที่ยังอยู่',
     /ย้อนได้เมื่อเรื่องปิดแล้ว/.test(userVoidBlock({ id: 'r-x', kind: 'receive' },
       [{ id: 'A', kind: 'short', voided: true, receive_entry_id: 'r-x' }, { id: 'B', kind: 'short', qty: 5, done_qty: 1, receive_entry_id: 'r-x' }])));
  ok('คู่ทดแทน (เลขที่ลงท้าย PAIR_SUFFIX): บอกให้ยกเลิกที่แถวส่งคืน Delta · เช็กก่อนเรื่อง short แม้จะอยู่ใน receive_entry_id ด้วย',
     /ส่งคืน Delta/.test(userVoidBlock({ id: pair, kind: 'receive' }, [{ id: 'S9', kind: 'short', receive_entry_id: pair }])));
  ok('เรื่อง over ไม่นับเป็นที่มา → ข้อความแบบใบจากไฟล์', userVoidBlock({ id: 'r-over', kind: 'receive' }, sh) === fileMsg);
  ok('ชนิดอื่นยกเลิกได้ตามเดิม (คืน "") · ไม่มีรายการ / ไม่ส่งเรื่องมา ไม่ error',
     ['issue', 'sendback', 'scrap', 'return', 'adjust', 'open'].every(k => userVoidBlock({ id: 'x', kind: k }, sh) === '')
     && userVoidBlock(null, sh) === '' && /เป็นไปตามไฟล์/.test(userVoidBlock({ id: 'r', kind: 'receive' })));
  ok('ไม่อ่าน note — ใบไฟล์ที่ note เขียนเหมือนใบ "มาแล้ว" ก็ยังได้ข้อความแบบใบจากไฟล์',
     userVoidBlock({ id: 'r-file', kind: 'receive', note: 'รับจากเรื่อง short (กด "มาแล้ว")' }, sh) === fileMsg);

  const appV = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlV = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const ask = appV.slice(appV.indexOf('function askVoid(r)'), appV.indexOf('const voidAfterAdjust'));
  ok('askVoid: เช็ก voidBlockOf ก่อนเปิดกล่อง (บล็อก = แจ้งแล้วจบ ไม่ตั้ง voidBox.row)',
     /const why = voidBlockOf\(r\);\s*if \(why\) \{ flash\(why, true\); return; \}\s*voidBox\.row = r;/.test(ask));
  const dv = appV.slice(appV.indexOf('async function doVoid()'), appV.indexOf('// ── ยอดคงคลัง และการ์ด'));
  ok('doVoid: เช็กซ้ำจากสมุดก่อน voidBundle (เครื่องที่จอค้างกล่องไว้จากรุ่นก่อน)',
     dv.indexOf('voidBlockOf(src)') > 0 && dv.indexOf('voidBlockOf(src)') < dv.indexOf('voidBundle(src'));
  ok('voidBlockOf = userVoidBlock กับเรื่องทั้งหมด · ส่งออกให้หน้าจอใช้เป็น title',
     /const voidBlockOf = r => userVoidBlock\(r, shorts\.value\);/.test(appV) && /askVoid, voidBlockOf, doVoid/.test(appV));
  // ปุ่มยกเลิกบนจอของแถวรับเข้าหายครบสามที่ (Log · การ์ดรายรหัส · ราย P/N) — ราย P/N กับ Log มีเทสของตัวเองใน v2-mrp / v2-core
  const card = htmlV.slice(htmlV.indexOf('<tbody><tr v-for="r in cardShown"'), htmlV.indexOf('</tr></tbody>', htmlV.indexOf('<tbody><tr v-for="r in cardShown"')));
  ok('การ์ดรายรหัส: แถวรับเข้าขึ้น "—" (title = voidBlockOf) · ปุ่มยกเลิกเป็น v-else',
     /<span v-if="r\.kind === 'receive'"[^>]*:title="voidBlockOf\(r\)"[^>]*>—<\/span>\s*<button v-else class="btn void-soft"[^>]*\s*@click="askVoid\(r\)">ยกเลิก/.test(card));
  const askAt = [...htmlV.matchAll(/askVoid\(/g)].length;
  ok('ไม่มีปุ่ม askVoid ใหม่โผล่ (Log · การ์ดรายรหัส · ราย P/N = 3 ใน html)', askAt === 3, String(askAt));
  // แถม (ผู้ตรวจ #247 รอบ 6 ข้อ 1): บรรทัดที่ไฟล์บอกยอดปัดแล้วเป็นศูนย์ ไม่มีปุ่มที่กดแล้วไม่เกิดอะไร
  ok('หน้ารับเข้า + รับเข้ารวม: บรรทัด zeroQty ขึ้นข้อความ ก่อนปุ่ม / ยอด',
     /<span v-else-if="l\.zeroQty" class="hint">ไฟล์บอกยอดเล็กจนปัดเป็น 0[^<]*<\/span>\s*<button v-else-if="Number\(l\.issued\) > 0"/.test(htmlV)
     && /<span v-else-if="l\.zeroQty" class="hint">ไฟล์บอกยอดเล็กจนปัดเป็น 0[^<]*<\/span>\s*<b v-else>\{\{ l\.qty \}\}<\/b>/.test(htmlV));
}

console.log('\n=== ใบ 1 shortover: ลดยอดเรื่อง short + ด่านเหตุผลที่คนพิมพ์ + ขาด/เกินเป็นเศษถือ 0 + restartShort ใช้ stopRemainOf ===');
{
  const { shortDrops, shortDropFix, overDrops, overDropFix, overDropCauses, dropToOf, stopRemainOf, DROP_WHY, DROP_WHY_SHORT, DROP_NEW_NOTE,
          shortSettledBy } = await import('../v2/master/follow.js');
  const { entityOfPo } = await import('../v2/master/entities.js');
  // เลขสมมติทั้งหมด (F3) · นิติบุคคลต้องตรงกับที่เลข PO บอก (poEntityProblem ของปุ่ม "มาแล้ว")
  const PO = 'TM0000X001', C = '9990000001', E = entityOfPo(PO);
  const t = n => `2026-12-14T0${n}:00:00.000Z`;
  const story = (id, more = {}) => ({ id, kind: 'short', type: 'ขาด', entity: E, po: PO, code: C, part_no: 'PN-X', unit: 'PCE', qty: 500, done_qty: 0,
                                      done: false, source: 'auto', eta: '2026-12-20', bom_qty: 1000, order_qty: 10, recv_qty: 500, note: '',
                                      receive_entry_id: '', created_at: t(1), created_by: 'สมชาย', voided: false, void_at: '', void_by: '', void_reason: '', ...more });
  const calc = (short, more = {}) => ({ po: PO, pn: 'PN-X', code: C, order: 10, need: 1000, have: round5(1000 - short), short, tiny: false, why: '', ...more });
  const at = (short, more) => () => calc(short, more);
  const BY = { by: 'สมหญิง', date: '2026-12-14' };
  const S = story('S1');

  // เดิม 1–5 · 4.6 — ตัวจับ
  ok('shortDrops: ค้าง 500 ขาดจริง 420 → { remain 500, real 420, to 420 }',
     JSON.stringify(shortDrops([S], at(420), { entity: E }).get('S1')) === JSON.stringify({ remain: 500, real: 420, to: 420 }));
  ok('shortDrops: ขาดจริง ≥ ค้าง / เท่ากันในเกณฑ์ปัด / null / why / qty 0 → ไม่จับ',
     shortDrops([S], at(500), { entity: E }).size === 0 && shortDrops([S], at(600), { entity: E }).size === 0
     && shortDrops([S], at(499.9996), { entity: E }).size === 0
     && shortDrops([S], () => null, { entity: E }).size === 0 && shortDrops([S], at(0, { why: 'ไม่มีสูตร' }), { entity: E }).size === 0
     && shortDrops([story('S0', { type: 'รอส่ง', qty: 0 })], at(0), { entity: E }).size === 0);
  ok('4.6 เศษ: PCE ค้าง 5 ขาดจริง 0.3 รับมาแล้ว (tiny) → to 0 (ปิดเรื่อง)',
     JSON.stringify(shortDrops([story('S1', { qty: 5 })], at(0.3, { tiny: true }), { entity: E }).get('S1')) === JSON.stringify({ remain: 5, real: 0.3, to: 0 }));
  ok('4.6 ขาดจริง 0.3 แต่ยังไม่เคยรับ (have 0 · ไม่ใช่เศษ) → ลดเหลือ 0.3 ตามจริง',
     JSON.stringify(shortDrops([story('S1', { qty: 5 })], at(0.3, { need: 0.3, have: 0 }), { entity: E }).get('S1')) === JSON.stringify({ remain: 5, real: 0.3, to: 0.3 }));
  ok('4.6 ค้าง 0.3 ขาดจริง 0.3 แต่เป็นเศษ → จับ (เศษ = ต่างเสมอ) to 0',
     JSON.stringify(shortDrops([story('S1', { qty: 0.3 })], at(0.3, { tiny: true }), { entity: E }).get('S1')) === JSON.stringify({ remain: 0.3, real: 0.3, to: 0 }));
  {
    // tiny มาจาก shortAll จริง (have > 0 เท่านั้น) — ไม่ใช่เกณฑ์ 0.0005 (A2)
    const rcv = (id, code, qty) => ({ id, entity: E, kind: 'receive', material_code: code, doc_ref: PO, qty, created_at: t(2), at: t(2), person: 'สมชาย', voided: false });
    const head = () => ({ pn: 'PN-X', order: 1, since: '' });
    const rowsOf = (usage) => () => [{ code: C, usage }, { code: '9990000009', usage: 1 }];
    const tol = () => fracTolOf('PCE');
    const r1 = shortAll([rcv('R1', C, 5), rcv('R9', '9990000009', 1)], E, { headerOf: head, bomRowsOf: rowsOf(5.3), all: true, tolOf: tol }).find(r => r.code === C);
    const r0 = shortAll([rcv('R9', '9990000009', 1)], E, { headerOf: head, bomRowsOf: rowsOf(0.3), all: true, tolOf: tol }).find(r => r.code === C);
    const s5 = story('S1', { qty: 5 });
    ok('4.6 ต่อกับ shortAll(all: true): รับแล้ว 5 ขาด 0.3 → to 0 · ยังไม่รับเลย ขาด 0.3 → to 0.3',
       r1.tiny === true && shortDrops([s5], () => r1, { entity: E }).get('S1').to === 0
       && r0.tiny === false && shortDrops([s5], () => r0, { entity: E }).get('S1').to === 0.3, JSON.stringify([r1, r0]));
  }

  // 5.2 — over เศษ < OVER_MIN = 0
  const O = { ...story('O1', { kind: 'over', type: '', qty: 5, return_entry_id: '' }) };
  const ocalc = over => () => ({ po: PO, code: C, pn: 'PN-X', order: 10, recv: 1000 + over, sentBack: 0, bom_qty: 1000, over, why: '' });
  ok('5.2 overDrops: เกินจริง 0.3 (ต่ำกว่า OVER_MIN) → to 0 · real คง 0.3 · เกินจริง 1 → to 1',
     OVER_MIN === 1 && JSON.stringify(overDrops([O], ocalc(0.3), { entity: E }).get('O1')) === JSON.stringify({ remain: 5, real: 0.3, to: 0 })
     && JSON.stringify(overDrops([O], ocalc(1), { entity: E }).get('O1')) === JSON.stringify({ remain: 5, real: 1, to: 1 }));
  ok('5.2 overDropFix เกินจริง 0.3 → ปิดเรื่อง ไม่ตั้งเรื่องใหม่ · เหตุผล "เหลือ 0"',
     (() => { const r = overDropFix(O, ocalc(0.3)(), [], { ...BY, follows: [O] }); return r.fresh === null && dropToOf(r.old) === 0; })());

  // เดิม 6–8 · 5.9
  throws('entity ว่าง → โยนข้อความเดิมของ cancelStop (บอกทางปุ่ม "เป็นของ")', () => shortDropFix({ ...S, entity: '' }, calc(420), [], BY), 'เป็นของ');
  ok('สองเรื่องเปิดคู่เดียวกัน → ไม่จับ', shortDrops([S, story('S2', { qty: 80 })], at(0), { entity: E }).size === 0);
  ok('สองนิติบุคคล PO+รหัสเดียวกัน → จับเฉพาะที่ส่ง (A3)',
     (() => { const m = shortDrops([S, story('SX', { entity: 'TUE-Y' })], at(420), { entity: E }); return m.size === 1 && m.has('S1'); })()
     && shortDrops([S], at(420), { entity: 'TUE-Y' }).size === 0 && shortDrops([S], at(420), { entity: '' }).size === 0);
  {
    const tab1 = shortDropFix(S, calc(420), [], { ...BY, follows: [S] });
    let got = null, msg = '';
    try { got = shortDropFix(S, calc(420), [], { ...BY, follows: [tab1.old, tab1.fresh] }); } catch (e) { msg = e.message; }
    let got2 = null, msg2 = '';
    try { got2 = shortDropFix(S, calc(420), [], { ...BY, follows: [S, tab1.fresh] }); } catch (e) { msg2 = e.message; }
    ok('สองแท็บ: ส่งข้อมูลล่าสุดที่แท็บแรกลดไปแล้ว → โยน ไม่คืน old (ทั้งเรื่องนี้ยกเลิกแล้ว และมีเรื่องใหม่เปิดอยู่)',
       got === null && got2 === null && /อีกแท็บ/.test(msg) && /เรื่องซ้ำที่ค้างอยู่/.test(msg2), msg + ' | ' + msg2);
  }

  // เดิม 9–12 · 5.5
  const fx = shortDropFix(S, calc(420), [], { ...BY, at: '2026-12-01T00:00:00.000Z', follows: [S] });
  ok('9–10 เรื่องเดิมยกเลิก (ไม่ลบ) · ปุ่มกรอง "ยกเลิกแล้ว" · เหตุผลขึ้นต้น "ยอดขาดลดลงจาก 500 เหลือ 420"',
     fx.old.voided === true && fx.old.id === 'S1' && stopMarkOf(fx.old) === 'cancel' && stopWhy(fx.old).startsWith('ยอดขาดลดลงจาก 500 เหลือ 420')
     && fx.old.void_by === 'สมหญิง', stopWhy(fx.old));
  const f = fx.fresh;
  ok('11 เรื่องใหม่ครบช่องจากเรื่องเดิม · qty N · done 0 · note DROP_NEW_NOTE · แช่ order/need/have จาก calc',
     f.kind === 'short' && f.type === 'ขาด' && f.entity === E && f.source === 'auto' && f.code === C && f.po === PO && f.part_no === 'PN-X'
     && f.unit === 'PCE' && f.eta === '2026-12-20' && f.qty === 420 && f.done_qty === 0 && f.note === DROP_NEW_NOTE && f.id !== 'S1'
     && f.order_qty === 10 && f.bom_qty === 1000 && f.recv_qty === 580 && f.created_by === 'สมหญิง' && f.receive_entry_id === '', JSON.stringify(f));
  ok('11 created_at ของเรื่องใหม่ > void_at ของเรื่องเดิม แม้ส่ง at ย้อนหลัง (D5)', f.created_at > fx.old.void_at, f.created_at + ' / ' + fx.old.void_at);
  const z = shortDropFix(S, calc(0), [], { ...BY, follows: [S] });
  ok('12 ขาดจริง 0 → ปิดเรื่องอย่างเดียว fresh = null · "เหลือ 0"', z.fresh === null && dropToOf(z.old) === 0 && z.drop.to === 0);
  const zt = shortDropFix(story('S1', { qty: 5 }), calc(0.3, { tiny: true }), [], { ...BY, follows: null });
  ok('5.2 short เศษ → ปิดเรื่อง (fresh null · ลดเหลือ 0)', zt.fresh === null && stopWhy(zt.old).startsWith('ยอดขาดลดลงจาก 5 เหลือ 0'), stopWhy(zt.old));

  // เดิม 13 · A1 · H1
  {
    const led = [{ id: 'R1', entity: E, kind: 'receive', material_code: C, doc_ref: PO, qty: 580, created_at: t(2), at: t(2), person: 'สมชาย', voided: false }];
    const before = JSON.stringify(led), bal0 = balanceOf(led, E, C);
    shortDropFix(S, calc(420), led, { ...BY, follows: [S] });
    const src = fs.readFileSync(new URL('../v2/master/follow.js', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('export function shortDropFix('), src.indexOf('\n}\n', src.indexOf('export function shortDropFix(')));
    ok('13 คลังไม่เปลี่ยน: สมุดก่อน/หลังเหมือนเดิมทุกตัว · ยอดคงเหลือเท่าเดิม · ซอร์สไม่เรียก arriveShort( / makeEntry(',
       JSON.stringify(led) === before && led.length === 1 && balanceOf(led, E, C) === bal0 && body.length > 100
       && !body.includes('arriveShort(') && !body.includes('makeEntry('));
  }

  // เดิม 14–15
  throws('14 ไม่ใส่ชื่อผู้บันทึก → โยน', () => shortDropFix(S, calc(420), [], { by: '' }), 'ผู้บันทึก');
  throws('15 ขาดจริงไม่น้อยกว่ายอดค้างแล้ว → โยน "ไม่ต้องแก้"', () => shortDropFix(S, calc(500), [], BY), 'ไม่ต้องแก้');
  throws('ใช้กับเรื่อง over ไม่ได้', () => shortDropFix(O, calc(0), [], BY), 'short');

  // เดิม 17–18
  {
    const part = story('S1', { done_qty: 100, receive_entry_id: 'R-OWN' });
    const p = shortDropFix(part, calc(320), [], { ...BY, follows: [part] });
    ok('17 มาแล้วบางส่วน 500/100 + ไฟล์รับ 80 → ลดจาก 400 เหลือ 320 · เรื่องเดิมคง done_qty / receive_entry_id · เรื่องใหม่ done 0',
       stopWhy(p.old).startsWith('ยอดขาดลดลงจาก 400 เหลือ 320') && p.fresh.qty === 320 && p.fresh.done_qty === 0
       && p.old.done_qty === 100 && p.old.receive_entry_id === 'R-OWN', stopWhy(p.old));
    ok('18 เคสเจ้าของ 500 · ไฟล์รับ 80 → เรื่องใหม่ 420 · ป้าย "ต่าง" ของเรื่องใหม่หาย (shortChecker same)',
       shortChecker([calc(420)])(fx.fresh).same === true && shortChecker([calc(320)])(p.fresh).same === true);
  }

  // 5.7 · เดิม 19 33
  ok('5.7 dropToOf(old) = N · stopRemainOf = N (ไปกลับ เขียน → อ่าน)', dropToOf(fx.old) === 420 && stopRemainOf(fx.old) === 420 && dropToOf(z.old) === 0);

  // 6.5 · เดิม 20–22
  {
    const pend = (short, follows) => shortPending([{ po: PO, code: C, short }], follows).length;
    ok('6.5/20 ลดเหลือ 0 แล้วขาดใหม่ 30 → ขึ้นที่ "ต้องตั้งเรื่อง" ทันที', pend(30, [z.old]) === 1);
    ok('6.5/21 เรื่องใหม่เปิดอยู่ → stopGate ของเรื่องเดิมไม่กัน', shortSettledBy([fx.old, fx.fresh])(PO, C, 420) === null && shortSettledBy([fx.old, fx.fresh])(PO, C, 10) === null);
    const off = { ...cancelShort(fx.fresh, { by: 'สมชาย', why: 'ของพอแล้วไม่ตาม' }), void_at: '2026-12-31T00:00:00.000Z' };
    ok('6.5/21 ยกเลิกเรื่องใหม่ภายหลัง → เพดาน = ยอดค้างของเรื่องใหม่ (420)', pend(420, [fx.old, off]) === 0 && pend(430, [fx.old, off]) === 1);
    ok('6.5/22 ลดเหลือ 0 · ขาดตอนนี้ 0 → จบเพราะยกเลิกเรื่อง (id เรื่องเดิม)',
       JSON.stringify(shortSettledBy([z.old])(PO, C, 0)) === JSON.stringify({ how: 'cancel', id: 'S1' }));
  }

  // เดิม 23 · Tess #246 ข้อ 1
  {
    let e0 = '';
    try { restartShort(z.old, { by: 'สมชาย' }); } catch (e) { e0 = e.message; }
    ok('23 กลับมาติดตามเรื่องที่ลดยอด N > 0 = ได้ N · N = 0 → โยนข้อความเดิม', restartShort(fx.old, { by: 'สมชาย' }).qty === 420 && /ขาดจริงเหลือ 0/.test(e0), e0);
    const odd = voidFollow(story('S7', { done_qty: 500 }), { by: 'สมชาย', reason: `${CANCEL_MARK} — ${DROP_WHY_SHORT} 500 เหลือ 30` });
    let r = null, e1 = '';
    try { r = restartShort(odd, { by: 'สมชาย' }); } catch (e) { e1 = e.message; }
    ok('Tess 1: เรื่องยกเลิกที่ remainOf = 0 แต่ stopRemainOf = 30 → ไม่โยน ได้ 30 (ก่อนแก้โยน "ไม่มียอดค้าง")',
       remainOf(odd) === 0 && stopRemainOf(odd) === 30 && r && r.qty === 30, e1);
  }

  // 5.6 — ด่านเหตุผลที่คนพิมพ์
  ok('5.6 stopWhyProblem: ขึ้นต้นคำนำหน้าลดยอด (ทั้งขาด / เกิน · มีช่องว่างนำ) = ไม่ผ่าน · บอกทางปุ่ม "ลดยอดเรื่อง…"',
     stopWhyProblem('ยอดขาดลดลงจาก 500 เหลือ 0 พิมพ์เอง') !== '' && stopWhyProblem('  ยอดเกินลดลงจาก 120 เหลือ 70') !== ''
     && /ลดยอดเรื่อง/.test(stopWhyProblem('ยอดขาดลดลงจาก 500 เหลือ 0 พิมพ์เอง')));
  ok('5.6 เหตุผลอื่นที่มีคำคล้ายกันยังผ่าน · กฎรูปเดิมยังอยู่',
     stopWhyProblem('ยอดลดลงจากการคืน') === '' && stopWhyProblem('ของเสียหายแล้ว') === '' && stopWhyProblem('-') !== '');
  throws('5.6 cancelShort ด้วยเหตุผล "ยอดขาดลดลงจาก…" → โยน', () => cancelShort(S, { by: 'สมชาย', why: 'ยอดขาดลดลงจาก 500 เหลือ 0 พิมพ์เอง' }), 'ระบบใช้จดการลดยอดเอง');
  throws('5.6 cancelOver ด้วยเหตุผล "ยอดเกินลดลงจาก…" → โยน', () => cancelOver(O, { by: 'สมชาย', why: ' ยอดเกินลดลงจาก 5 เหลือ 0 พิมพ์เอง' }), 'ระบบใช้จดการลดยอดเอง');
  throws('5.6 ส่ง sys: true ใน opts ไม่ข้ามด่าน (flag ไม่หลุดเป็นตัวเลือกที่ export)',
         () => cancelOver(O, { by: 'สมชาย', why: 'ยอดเกินลดลงจาก 5 เหลือ 0 พิมพ์เอง', sys: true }), 'ระบบใช้จดการลดยอดเอง');
  throws('5.6 ส่ง sys: true ใน opts ของ cancelShort ก็ไม่ข้าม',
         () => cancelShort(S, { by: 'สมชาย', why: 'ยอดขาดลดลงจาก 500 เหลือ 0', sys: true }), 'ระบบใช้จดการลดยอดเอง');
  ok('5.6 ตัวลดยอดของระบบ (overDropFix / shortDropFix) ผ่านด่าน', stopWhy(fx.old).startsWith(DROP_WHY_SHORT)
     && stopWhy(overDropFix(O, ocalc(2)(), [], { ...BY, follows: [O] }).old).startsWith(DROP_WHY + ' 5 เหลือ 2'));

  // 5.8 · เดิม 35–36 — ตารางสาเหตุฝั่ง short
  {
    const e = (id, kind, qty, made, more = {}) => ({ id, entity: E, kind, material_code: C, doc_ref: PO, qty, created_at: made, at: made, person: 'สมชาย', voided: false, ...more });
    const row = story('S1', { receive_entry_id: 'R-OWN' });
    const oldStory = story('S0', { voided: true, void_at: t(0), void_reason: `${CANCEL_MARK} — ของเสียหายแล้ว`, receive_entry_id: 'R-OLD' });
    const ents = [e('R-OWN', 'receive', 50, t(2)), e('R-OLD', 'receive', 20, t(2)), e('R-FILE', 'receive', 80, t(3)),
                  e('B-1', 'sendback', 7, t(3)), e('R-V', 'receive', 9, t(0), { voided: true, void_at: t(4), void_by: 'ระบบ', void_reason: 'เอาเรื่อง short กลับ' }),
                  { ...e('R-E', 'receive', 5, t(3)), entity: 'TUE-Y' }];
    const cz = overDropCauses(row, ents, calc(420), { follows: [oldStory, row] });
    ok('5.8 short: ตัดรับเข้าของปุ่ม "มาแล้ว" ทุกเรื่องของคู่ (รวมที่ยกเลิก) · รับจากไฟล์ขึ้น · sendback ไม่ขึ้น · ยกเลิกรับเข้าขึ้น · คนละนิติบุคคลไม่ขึ้น',
       JSON.stringify(cz.map(c => c.act + ':' + c.qty)) === JSON.stringify(['recv:80', 'void-recv:9']), JSON.stringify(cz));
    ok('5.8 ไม่ส่ง follows = ตัดแค่ของ row (ของเรื่องที่ยกเลิกแล้วโผล่)',
       overDropCauses(row, ents, null).map(c => c.act + ':' + c.qty).join(',') === 'recv:20,recv:80,void-recv:9');
    ok('5.8 short เทียบ BOM ด้วย calc.need', JSON.stringify(overDropCauses(row, [], calc(420, { need: 1200 }))) === JSON.stringify([{ at: '', act: 'bom', qty: 1200, by: '', why: '', from: 1000 }]));
    const w = shortDropFix(row, calc(420), ents, { ...BY, follows: [oldStory, row] });
    ok('5.8 เหตุผลที่ระบบเขียนมีสาเหตุต่อท้าย · ไม่มีสาเหตุ = ตารางว่าง ปุ่มไม่พัง',
       stopWhy(w.old) === 'ยอดขาดลดลงจาก 500 เหลือ 420 · รับเข้า 80 · ยกเลิกรับเข้า 9 (เอาเรื่อง short กลับ)'
       && overDropCauses(S, [], null).length === 0 && stopWhy(fx.old) === 'ยอดขาดลดลงจาก 500 เหลือ 420', stopWhy(w.old));
    const ov = { ...O, return_entry_id: 'B-OWN' };
    const oents = [...ents, e('B-OWN', 'sendback', 3, t(3))];
    ok('5.8 over: ผลเท่าเดิม (นับ sendback ที่ไม่ใช่ของเรื่อง · ไม่ตัดรับเข้า) · ส่ง follows ก็ไม่เปลี่ยน',
       overDropCauses(ov, oents, null).map(c => c.act + ':' + c.qty).join(',') === 'recv:50,recv:20,recv:80,back:7,void-recv:9'
       && JSON.stringify(overDropCauses(ov, oents, null)) === JSON.stringify(overDropCauses(ov, oents, null, { follows: [oldStory, row] })));
  }

  // 3.5 — ปุ่มกรอง "ยกเลิกแล้ว" หลังลดยอด (4 สถานะ × short / over)
  {
    const codes = ['9990000011', '9990000012', '9990000013', '9990000014'];
    const sh = codes.map((c, i) => story('SS' + i, { code: c }));
    const s0 = shortDropFix(sh[0], calc(420, { code: codes[0] }), [], { ...BY, follows: [sh[0]] });
    const s1 = shortDropFix(sh[1], calc(420, { code: codes[1] }), [], { ...BY, follows: [sh[1]] });
    const s2 = shortDropFix(sh[2], calc(420, { code: codes[2] }), [], { ...BY, follows: [sh[2]] });
    const s3 = shortDropFix(sh[3], calc(0, { code: codes[3] }), [], { ...BY, follows: [sh[3]] });
    const sAll = [s0.old, s0.fresh, s1.old, closeFollow(s1.fresh, { by: 'สมชาย' }), s2.old, s3.old];
    const sList = stoppedShorts(sAll, { entity: E }).map(x => x.s.id);
    ok('3.5 short: ลด N>0 เรื่องใหม่เปิด/ปิดแล้ว = ไม่โผล่ · เรื่องใหม่ยังไม่ถูกเขียน = โผล่ (กู้ได้) · ลดเหลือ 0 = โผล่ · นับตรงกัน',
       sList.length === 2 && sList.includes('SS2') && sList.includes('SS3')
       && JSON.stringify(stopCounts(stoppedShorts(sAll, { entity: E }))) === JSON.stringify({ cancel: 2, skip: 0 }), JSON.stringify(sList));
    const ov = codes.map((c, i) => ({ ...O, id: 'OO' + i, code: c, qty: 500 }));
    const oc = (over, c) => ({ po: PO, code: c, pn: 'PN-X', order: 10, recv: 1000 + over, sentBack: 0, bom_qty: 1000, over, why: '' });
    const o0 = overDropFix(ov[0], oc(70, codes[0]), [], { ...BY, follows: [ov[0]] });
    const o1 = overDropFix(ov[1], oc(70, codes[1]), [], { ...BY, follows: [ov[1]] });
    const o2 = overDropFix(ov[2], oc(70, codes[2]), [], { ...BY, follows: [ov[2]] });
    const o3 = overDropFix(ov[3], oc(0.3, codes[3]), [], { ...BY, follows: [ov[3]] });
    const oAll = [o0.old, o0.fresh, o1.old, closeFollow(o1.fresh, { by: 'สมชาย' }), o2.old, o3.old];
    const oList = stoppedOvers(oAll, { entity: E }).map(x => x.s.id);
    ok('3.5 over: กติกาเดียวกัน (เศษ 0.3 = ลดเหลือ 0 โผล่)',
       o3.fresh === null && oList.length === 2 && oList.includes('OO2') && oList.includes('OO3')
       && JSON.stringify(stopCounts(stoppedOvers(oAll, { entity: E }))) === JSON.stringify({ cancel: 2, skip: 0 }), JSON.stringify(oList));
  }

  // 4.6 เชื่อมกับปุ่ม "มาแล้ว" — เพดานของเรื่องใหม่ = N
  {
    const ar = arriveShort(fx.fresh, { qty: 420, person: 'สมชาย', date: '2026-12-15', bom: { left: null } });
    ok('4.6 เรื่องใหม่ยอด 420 → "มาแล้ว" 420 ผ่าน · ปิดเรื่อง', ar.rec.done_qty === 420 && statusOf(ar.rec) === 'done' && ar.entry.qty === 420);
    throws('4.6 "มาแล้ว" 421 (เกินยอดเรื่องใหม่) → โยน', () => arriveShort(fx.fresh, { qty: 421, person: 'สมชาย', date: '2026-12-15', bom: { left: null } }));
  }

  // codex 16 ธ.ค. 2026 ข้อ 1 — ยกเลิกจากฉบับล่าสุดใน follows ไม่ใช่สำเนาเก่าที่จอถือไว้
  {
    const staleS = story('S1');
    const liveS = { ...staleS, done_qty: 100, receive_entry_id: 'R-ARR', updated_at: t(5) };
    const a = shortDropFix(staleS, calc(320), [], { ...BY, follows: [liveS] });
    ok('codex1 short: จอถือ done 0 · ฐานล่าสุดมาแล้ว 100 → เรื่องเดิมคง done_qty 100 + receive_entry_id · ลดจาก 400 (ยอดค้างล่าสุด)',
       a.old.done_qty === 100 && a.old.receive_entry_id === 'R-ARR' && stopWhy(a.old).startsWith('ยอดขาดลดลงจาก 400 เหลือ 320') && a.fresh.qty === 320,
       JSON.stringify({ d: a.old.done_qty, r: a.old.receive_entry_id, w: stopWhy(a.old) }));
    const staleO = { ...O, id: 'O9', qty: 500, done_qty: 0, return_entry_id: '' };
    const liveO = { ...staleO, done_qty: 100, return_entry_id: 'B-RET', updated_at: t(5) };
    const b = overDropFix(staleO, ocalc(70)(), [], { ...BY, follows: [liveO] });
    ok('codex1 over: จอถือ done 0 · ฐานล่าสุดคืนแล้ว 100 → เรื่องเดิมคง done_qty 100 + return_entry_id · ลดจาก 400',
       b.old.done_qty === 100 && b.old.return_entry_id === 'B-RET' && stopWhy(b.old).startsWith('ยอดเกินลดลงจาก 400 เหลือ 70'),
       JSON.stringify({ d: b.old.done_qty, r: b.old.return_entry_id, w: stopWhy(b.old) }));
    const plainS = shortDropFix(staleS, calc(420), [], { ...BY, follows: null });
    ok('codex1 ไม่ส่ง follows = ยกเลิก row ตามเดิม', plainS.old.done_qty === 0 && plainS.old.id === 'S1');
    // ด่านกดซ้อนของ over (เดิมมีแค่ short) — ข้อความเดิมของ over ไม่เปลี่ยน
    const tab1 = overDropFix(staleO, ocalc(70)(), [], { ...BY, follows: [staleO] });
    let m1 = '', m2 = '';
    try { overDropFix(staleO, ocalc(70)(), [], { ...BY, follows: [tab1.old, tab1.fresh] }); } catch (e) { m1 = e.message; }
    try { overDropFix(staleO, ocalc(70)(), [], { ...BY, follows: [staleO, tab1.fresh] }); } catch (e) { m2 = e.message; }
    ok('codex1 over สองแท็บ: เรื่องนี้ยกเลิกไปแล้ว / มีเรื่อง over เปิดอื่น → โยน บอกทาง', /อีกแท็บ/.test(m1) && /เรื่องซ้ำที่ค้างอยู่/.test(m2), m1 + ' | ' + m2);
  }

  // codex 16 ธ.ค. 2026 ข้อ 5 — หน้าต่างลดยอด over: ช่อง "ยอดที่เกินจริงตอนนี้" = ยอดจริง (ตรงกับสูตรใต้ช่อง) · เศษบอกว่าถือ 0
  {
    const htmlX = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    ok('codex5 จอ: ช่องยอดที่เกินจริงแสดง real (ติดลบขึ้น 0) · เศษต่ำกว่า OVER_MIN มีบรรทัด "ต่ำกว่า … ถือว่าไม่เกิน" · หัวหน้าต่างใช้ to เหมือนเดิม',
       htmlX.includes('<span class="hint">ยอดที่เกินจริงตอนนี้</span><b class="mono">{{ mrpNum(Math.max(0, dfxDrop.real)) }}')
       && htmlX.includes('<span v-if="dfxDrop.real !== dfxDrop.to && dfxDrop.real > 0" class="hint" data-dfx-tiny>ต่ำกว่า {{ OVER_MIN }} ถือว่าไม่เกิน</span>')
       && htmlX.includes("<h2>{{ dfxDrop && dfxDrop.to > 0 ? 'ลดยอดเรื่องให้เท่ายอดที่เกินจริง' : 'ปิดเรื่อง · ไม่เกินแล้ว' }}</h2>"));
  }

  // เพิ่ม — shortDiffExplainer กับเรื่องจากปุ่มลดยอด
  {
    const later = [calc(300)];
    const lines = shortDiffExplainer(later, [fx.fresh], null)(fx.fresh);
    const asDelta = shortDiffExplainer(later, [{ ...fx.fresh, note: 'หมายเหตุจากไฟล์' }], null)({ ...fx.fresh, note: 'หมายเหตุจากไฟล์' });
    ok('shortDiffExplainer: เรื่องจากปุ่มลดยอดที่ต่างภายหลัง ไม่ขึ้นเหตุ "MAT\'L FOLLOWING" · อธิบายจากยอดที่แช่ไว้ตอนลด',
       lines.length > 0 && !lines.some(l => l.includes("MAT'L FOLLOWING")) && lines.some(l => l.includes('580 → 700'))
       && asDelta.some(l => l.includes("MAT'L FOLLOWING")), JSON.stringify(lines));
  }
}

console.log(`\n${fail === 0 ? '>>> ผ่านทั้งหมด' : '>>> มีข้อที่ไม่ผ่าน'} (${pass} ผ่าน · ${fail} ตก)`);
process.exit(fail === 0 ? 0 : 1);
