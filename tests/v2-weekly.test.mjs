/**
 * เทสรับเข้ารวมรายสัปดาห์ — รันด้วย node
 *   node tests/v2-weekly.test.mjs
 *
 * หมวด A สำคัญที่สุด — เอกสารใบเดียวมีของสองนิติบุคคลปนกันได้
 * ถ้าตั้งนิติบุคคลทั้งใบ ยอดจะข้ามโรงงานกันโดยไม่มีอะไรเตือน
 */
import { entityOfPo, bomExpect, pctDiff, summarize, readyLines, checkWeekly, chemPlan, seenBefore }
  from '../v2/master/weekly.js';
import { kitDocTag, fileNote, kitApplyDoc, kitSaveCheck, toggleLineArrived, kitLineOpen } from '../v2/master/po-kit.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ผ่าน  ' + name); }
  else { fail++; console.log('  ตก    ' + name + (extra ? '  → ' + extra : '')); }
};

console.log('=== A. เดานิติบุคคลจากเลข PO ===');
ok('TM5266H177 เป็นของ TUE-H', entityOfPo('TM5266H177') === 'TUE-H', entityOfPo('TM5266H177'));
ok('TM4267U025 เป็นของ TUE-U', entityOfPo('TM4267U025') === 'TUE-U');
ok('ตัวอักษรอื่นก็ได้', entityOfPo('TM1234A999') === 'TUE-A');
ok('พิมพ์เล็กก็อ่านได้', entityOfPo('tm5266h177') === 'TUE-H');
ok('เว้นวรรคหน้าหลังไม่กวน', entityOfPo('  TM5266H177 ') === 'TUE-H');
// เดาไม่ได้ต้องตอบว่าง ไม่ใช่เดามั่ว — เดามั่วแปลว่ายอดไปโผล่ผิดโรงงาน
ok('รูปแบบอื่นตอบว่าง ไม่ใช่เดามั่ว',
   entityOfPo('PO-9001') === '' && entityOfPo('') === '' && entityOfPo(null) === '');

console.log('\n=== B. เทียบกับสูตร ===');
const bom = [
  { pn: 'TM5267H332', code: '4020204800', usage: 0.0006 },
  { pn: 'TM5267H332', code: '4090006500', usage: 0.002 }
];
ok('คิดยอดตามสูตรจากยอดสั่ง',
   bomExpect(bom, 'TM5267H332', '4020204800', 1000) === 0.6,
   String(bomExpect(bom, 'TM5267H332', '4020204800', 1000)));
ok('ไม่มีในสูตรตอบ null', bomExpect(bom, 'TM5267H332', '9999999999', 1000) === null);
ok('ไม่รู้ยอดสั่งก็ตอบ null', bomExpect(bom, 'TM5267H332', '4020204800', null) === null);

ok('ต่างจากสูตรกี่เปอร์เซ็นต์ — ใช้ยอดที่จ่ายมาจริงเป็นตัวตั้ง',
   pctDiff({ s41: 0.66, req: 0.6 }, 0.6) === 10, String(pctDiff({ s41: 0.66, req: 0.6 }, 0.6)));
ok('ไม่มียอดที่จ่ายมาจริง ใช้ยอดตามสูตรในเอกสารแทน',
   pctDiff({ s41: null, req: 0.54 }, 0.6) === -10, String(pctDiff({ s41: null, req: 0.54 }, 0.6)));
ok('ไม่มีอะไรให้เทียบก็ตอบ null',
   pctDiff({ s41: null, req: null }, 0.6) === null && pctDiff({ s41: 1 }, null) === null);
ok('สูตรเป็นศูนย์ไม่ทำให้หารด้วยศูนย์', pctDiff({ s41: 1 }, 0) === null);

console.log('\n=== C. รวมยอดรายรหัสเทียบกับแถว Total ในเอกสาร ===');
const lines = [
  { code: '4020204800', po: 'TM5266H177', s41: 0.539, qty: 0.539 },
  { code: '4020204800', po: 'TM5266H178', s41: 0.231, qty: 0.231 },
  { code: '4090006500', po: 'TM4267U025', s41: 1.5, qty: 1.5 }
];
const sum = summarize(lines, { '4020204800': 0.77 });
const flux = sum.find(x => x.code === '4020204800');
ok('รวมยอดหลาย PO ของรหัสเดียวกัน', flux.s41 === 0.77 && flux.n === 2, JSON.stringify(flux));
ok('ตรงกับเอกสารแล้วติดธงว่าตรง', flux.match === true);
// ต้องแยก "ยังไม่ได้กรอก" ออกจาก "ไม่ตรง" ให้ชัด
ok('รหัสที่ยังไม่ได้กรอกยอดรวม ไม่ใช่ว่าไม่ตรง',
   sum.find(x => x.code === '4090006500').match === null);
ok('กรอกยอดรวมผิดแล้วจับได้',
   summarize(lines, { '4020204800': 0.8 }).find(x => x.code === '4020204800').match === false);
// ทศนิยมลอยตัวต้องไม่ทำให้ยอดที่ตรงกันกลายเป็นไม่ตรง
ok('บวกทศนิยมแล้วยังเทียบได้ ไม่โดนเศษลอยตัวเล่นงาน',
   summarize([{ code: 'X', po: 'p', s41: 0.1, qty: 0 }, { code: 'X', po: 'p', s41: 0.2, qty: 0 }],
             { X: 0.3 })[0].match === true);

console.log('\n=== D. บรรทัดที่พร้อมบันทึก ===');
ok('ต้องมีครบทั้งรหัส PO และจำนวน',
   readyLines([{ code: 'A', po: 'p', qty: 1 }, { code: 'A', po: '', qty: 1 },
               { code: '', po: 'p', qty: 1 }, { code: 'A', po: 'p', qty: 0 }]).length === 1);

console.log('\n=== E. ตรวจทั้งใบก่อนบันทึก ===');
const chk = checkWeekly([
  { code: '4020204800', po: 'TM5266H177', s41: 0.539, qty: 0.539, lot: 'L1' },
  { code: '4020204800', po: 'TM5266H178', s41: 0.231, qty: 0.231, lot: '' },
  { code: '9999999999', po: 'TM4267U025', s41: 1.5, qty: 1.5, lot: 'L2' }
], { totals: { '4020204800': 0.9 },
     materials: [{ material_code: '4020204800' }],
     entity: 'TUE-H' });

ok('บอกรหัสที่ยอดรวมไม่ตรง', chk.mismatch.length === 1 && chk.mismatch[0].code === '4020204800');
ok('บอกรหัสที่ยังไม่มีในทะเบียน',
   chk.unknown.length === 1 && chk.unknown[0] === '9999999999', JSON.stringify(chk.unknown));
ok('บอกจำนวนบรรทัดที่ยังไม่ใส่ล็อต', chk.noLot === 1, String(chk.noLot));
ok('บอกรหัสที่ยังไม่ได้กรอกยอดรวม', chk.noTotal === 1, String(chk.noTotal));
// ข้อสำคัญที่สุด — เอกสารใบเดียวมีสองนิติบุคคล
ok('จับได้ว่ามีบรรทัดของนิติบุคคลอื่นปนมา',
   chk.otherEntities.length === 1 && chk.otherEntities[0] === 'TUE-U',
   JSON.stringify(chk.otherEntities));
ok('ไล่รายชื่อนิติบุคคลทั้งใบได้',
   chk.entities.join(',') === 'TUE-H,TUE-U', chk.entities.join(','));
ok('ทุกอย่างเรียบร้อยก็ไม่มีอะไรค้าง',
   checkWeekly([{ code: 'A', po: 'TM5266H177', s41: 1, qty: 1, lot: 'L' }],
               { totals: { A: 1 }, materials: [{ material_code: 'A' }], entity: 'TUE-H' })
     .mismatch.length === 0);
ok('ใบเปล่าไม่พัง', checkWeekly([]).ready.length === 0);


console.log('\n=== F. นำเข้าไฟล์ Kit List กลุ่มจ่ายรวมตรง ๆ (เจ้าของ 22 ก.ย. 2026) ===');
// เดิมพนักงานต้องคีย์ทั้งใบเอง ทั้งที่ไฟล์มีทุกช่องอยู่แล้ว
// ⚠️ แถวที่ Delta ตัดจากยอด over ต้องไม่ปนมากับรายการรับเข้า ไม่งั้นของก้อนเดียวเข้าคลังสองรอบ
const parsed = {
  location: '0014',
  rows: [
    { code: 9000000001, po: 'TM9269H001', pn: 'PN9001', orderQty: 1000, req: 0.5,  issue: 0.5,  desc: 'GLUE', fromOver: false },
    { code: 9000000001, po: 'TM9269H002', pn: 'PN9002', orderQty: 500,  req: 0.25, issue: 0.25, desc: 'GLUE', fromOver: false },
    { code: 9000000002, po: 'TM9269H003', pn: 'PN9003', orderQty: 200,  req: 0.1,  issue: 0.1,  desc: 'INK',  fromOver: true }
  ],
  blocks: [
    { sheet: 'H', code: '9000000001', docTotal: 0.5 },
    { sheet: 'U', code: '9000000001', docTotal: 0.25 },
    { sheet: 'H', code: '9000000002', docTotal: null },
    { sheet: 'H', code: '(ปนกัน)',   docTotal: 9 }
  ]
};
const plan = chemPlan(parsed, { date: '2026-09-22' });
ok('ของที่มาจริงกับของที่ตัดจากยอด over แยกคนละรายการ',
   plan.receive.length === 2 && plan.fromOver.length === 1,
   plan.receive.length + ' / ' + plan.fromOver.length);
ok('ยอดรับจริงตั้งไว้ให้เท่ากับที่ Delta จ่ายมา แก้ทับเป็นยอดนับจริงได้',
   plan.receive[0].qty === 0.5 && plan.receive[0].s41 === 0.5);
ok('เลขล็อตตั้งเป็นวันที่รับเข้า เพราะเอกสารไม่มีเลขล็อตมาให้เลย',
   plan.receive.every(l => l.lot === '2026-09-22'));
ok('รหัสอ่านเป็นข้อความเสมอ ไม่ใช่ตัวเลข', plan.receive.every(l => typeof l.code === 'string'));
// ยอดรวมรายรหัสเคยต้องคีย์มือทีละรหัส ทั้งที่เอกสารพิมพ์มาให้แล้ว
ok('ยอดรวมรายรหัสมาจากแถว Total ในเอกสาร และบวกข้ามชีตให้ด้วย',
   plan.totals['9000000001'] === 0.75, JSON.stringify(plan.totals));
ok('รหัสที่เอกสารไม่ได้พิมพ์ยอดรวมมา ต้องไม่ถูกเดาให้', !('9000000002' in plan.totals));
ok('บล็อกที่รหัสปนกัน ไม่ถูกนับเป็นยอดของรหัสไหน', !('(ปนกัน)' in plan.totals));
// ⚠️ ห้ามเอารหัส location ไปเติมเป็นเลขที่เอกสาร — ทุกไฟล์เป็นเลขเดียวกันหมด
ok('ส่งรหัส location ต่อให้หน้าจอ ไม่ใช่ในชื่อเลขที่เอกสาร',
   plan.location === '0014' && !('docNo' in plan), JSON.stringify(Object.keys(plan)));
const csum = summarize(plan.receive, plan.totals);
ok('บวกยอดเองแล้วตรงกับที่เอกสารพิมพ์มา',
   csum.find(x => x.code === '9000000001').match === true, JSON.stringify(csum));
ok('ไฟล์เปล่าไม่พัง',
   chemPlan({}, {}).receive.length === 0 && chemPlan({}).fromOver.length === 0);

// ⚠️ บล็อกที่มีแถว Return ปน ยอด Total ของเอกสารรวมแถวพวกนั้นไว้ด้วย
// แต่รายการรับเข้าตัดออกแล้ว ถ้าเติมยอดให้จะขึ้นเตือน "ไม่ตรง" ทั้งที่ไม่มีใครผิด (ผู้ตรวจ #97)
const mixPlan = chemPlan({
  rows: [
    { code: '9000000004', po: 'TM9269H005', issue: 1, fromOver: false },
    { code: '9000000004', po: 'TM9269H006', issue: 2, fromOver: true }
  ],
  blocks: [{ sheet: 'H', code: '9000000004', docTotal: 3, overLines: 1 }]
}, { date: '2026-09-22' });
ok('บล็อกที่มีแถว over ปน ไม่ถูกเติมยอดรวมให้ — ปล่อยเป็นยังไม่กรอก',
   !('9000000004' in mixPlan.totals), JSON.stringify(mixPlan.totals));
ok('ยอดที่ไม่ได้เติม ต้องขึ้นว่ายังไม่กรอก ไม่ใช่ว่าไม่ตรง',
   summarize(mixPlan.receive, mixPlan.totals)[0].match === null);
// ผู้ตรวจ #239 รอบ 2 ข้อสังเกต 2 — ช่อง Total เป็นตัวหนังสือแล้ว คีย์ยอดที่หัก Return เองไม่ได้
// จอต้องบอกว่า "ไม่เทียบ" ไม่ใช่ "ไฟล์ไม่มี Total" เพราะไฟล์มี แต่ระบบตั้งใจไม่ใช้
ok('chemPlan ส่งรายชื่อรหัสที่บล็อกมีแถว Return ปนออกมา (mixed)',
   Array.isArray(mixPlan.mixed) && mixPlan.mixed.includes('9000000004'), JSON.stringify(mixPlan.mixed));
ok('รหัสที่ไม่มีแถว Return ปน ไม่อยู่ใน mixed', Array.isArray(plan.mixed) && !plan.mixed.includes('9000000001'));
{
  const fs = await import('node:fs');
  const h = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const i = h.indexOf('wkMixed.includes(x.code)');
  ok('จอรับเข้ารวมรายรอบ: รหัสใน wkMixed ขึ้น "ไม่เทียบ (มีแถว Return)" ก่อนถึง "ไฟล์ไม่มี Total"',
     i > 0 && h.indexOf('ไม่เทียบ (มีแถว Return)', i) > i && h.indexOf('ไฟล์ไม่มี Total', i) > i);
}

console.log('\n=== G. กันนำไฟล์เดิมเข้าซ้ำรอบ (เจ้าของ 22 ก.ย. 2026) ===');
// ใบเดียวมีได้สามร้อยบรรทัด กดยืนยันซ้ำครั้งเดียว ยอดเข้าคลังสองเท่าทั้งใบ
const book = [
  { entity: 'TUE-H', kind: 'receive', doc_ref: 'TM9269H001', material_code: 9000000001, voided: false },
  { entity: 'TUE-H', kind: 'receive', doc_ref: 'TM9269H002', material_code: 9000000001, voided: true },
  { entity: 'TUE-H', kind: 'issue',   doc_ref: 'TM9269H003', material_code: 9000000001, voided: false },
  { entity: 'TUE-U', kind: 'receive', doc_ref: 'TM9269H004', material_code: 9000000001, voided: false }
];
const seen = seenBefore([
  { entity: 'TUE-H', po: 'TM9269H001', code: '9000000001' },   // เคยรับไปแล้วจริง
  { entity: 'TUE-H', po: 'TM9269H002', code: '9000000001' },   // รายการเดิมถูกยกเลิกไปแล้ว
  { entity: 'TUE-H', po: 'TM9269H003', code: '9000000001' },   // เคยจ่ายออก ไม่ใช่รับเข้า
  { entity: 'TUE-H', po: 'TM9269H004', code: '9000000001' },   // คนละนิติบุคคล
  { entity: 'TUE-H', po: 'TM9269H009', code: '9000000001' }
], book);
ok('จับบรรทัดที่ PO+รหัสเดิมเคยรับเข้าไปแล้วได้',
   seen.length === 1 && seen[0].po === 'TM9269H001', JSON.stringify(seen.map(l => l.po)));
ok('รายการที่ถูกยกเลิกไปแล้ว ไม่นับว่าเคยรับ', !seen.some(l => l.po === 'TM9269H002'));
ok('ทิศทางอื่นไม่นับ — จ่ายออกไม่ใช่รับเข้า', !seen.some(l => l.po === 'TM9269H003'));
ok('คนละนิติบุคคลไม่นับ แม้ PO กับรหัสตรงกัน', !seen.some(l => l.po === 'TM9269H004'));
ok('รหัสที่เก็บเป็นตัวเลขในสมุด เทียบกับข้อความบนจอได้',
   seenBefore([{ entity: 'TUE-H', po: 'TM9269H001', code: 9000000001 }], book).length === 1);
ok('สมุดเปล่าไม่พัง', seenBefore([{ entity: 'A', po: 'B', code: 'C' }]).length === 0);

console.log('\n=== ไฟล์ Packing — รับจริงเติมจาก Req Qty (เจ้าของเคาะ 24 ก.ย. 2026) ===');
const pp = chemPlan({ rows: [
  { po: 'TM9269H001', code: '3220130200', req: 2.35, issue: null, packing: true, fromOver: false },
  { po: 'TM9269H001', code: '3220130201', req: 4, issue: 3, packing: false, fromOver: false }
], blocks: [] }, { date: '2026-09-24' });
ok('Packing — รับจริง = Req Qty ตามไฟล์เป๊ะ (มีทศนิยม)', pp.receive[0].qty === 2.35 && pp.receive[0].s41 === null);
ok('Chem — รับจริงยังเป็นยอด 541 เหมือนเดิม', pp.receive[1].qty === 3);
ok('ล็อตยังเป็นวันที่รับเข้า', pp.receive.every(l => l.lot === '2026-09-24'));

console.log('\n=== DUP. รับเข้ารวม: ไฟล์เดิมเข้าซ้ำ = ตัดออก ไม่มีกล่องให้กดผ่าน (เจ้าของสั่ง 8 ธ.ค. 2026) ===');
{
  // ข้อมูลสมมติ — PO-T* · รหัส C-00* · นิติบุคคล E-H / E-U · ชื่อไฟล์ Chem Jan-02.xlsx
  const F = 'Chem Jan-02.xlsx';
  const parsedT = { rows: [
    { po: 'PO-T1', code: 'C-001', issue: 2, req: 2, date: '', fromOver: false },            // เอกสารไม่มีวันที่ → วันที่จากชื่อไฟล์
    { po: 'PO-T2', code: 'C-001', issue: 3, req: 3, date: '2026-01-05', fromOver: false },  // วันที่ในเอกสาร
    { po: 'PO-T3', code: 'C-002', issue: null, req: 1.5, packing: true, date: '', fromOver: false },
    { po: 'PO-T4', code: 'C-003', issue: 4, req: 4, date: '', fromOver: false }
  ], blocks: [] };
  const pt = chemPlan(parsedT, { date: '2026-02-01', kind: 'chem', fileDate: '2026-01-02' });
  ok('ป้ายรายบรรทัด: วันที่จากเอกสาร ไม่มีค่อยใช้วันที่จากชื่อไฟล์ — ไม่ใช่วันที่รับเข้าบนหัวจอ',
     pt.receive[0].tag === 'เอกสาร Chem 2026-01-02' && pt.receive[1].tag === 'เอกสาร Chem 2026-01-05'
     && pt.receive.every(l => !l.tag.includes('2026-02-01')) && pt.receive.every(l => l.lot === '2026-02-01'),
     pt.receive.map(l => l.tag).join(' | '));
  ok('ยอดไฟล์ (fileQty) = 541 · Packing = Req Qty', pt.receive[0].fileQty === 2 && pt.receive[2].fileQty === 1.5);
  ok('ไม่ส่งแบบไฟล์ = ไม่มีป้าย (บันทึกไม่ได้)', chemPlan(parsedT, { date: '2026-02-01' }).receive.every(l => l.tag === ''));
  ok('ป้าย Packing', chemPlan(parsedT, { kind: 'packing', fileDate: '2026-01-02' }).receive[0].tag === 'เอกสาร Packing 2026-01-02');

  const tag1 = pt.receive[0].tag;
  const R = o => ({ kind: 'receive', entity: 'E-H', doc_ref: 'PO-T1', material_code: 'C-001', qty: 2, voided: false, ...o });
  const book = [
    R({ note: 'รับรวมรายรอบ · ' + fileNote(F, tag1) }),                                 // PO-T1 รับจากเอกสารนี้แล้ว
    R({ doc_ref: 'PO-T2', qty: 3, note: 'รับรวมรายรอบ · ' + fileNote('Chem Jan-01.xlsx', kitDocTag('chem', '2026-01-01')) }), // เอกสารอื่น
    R({ doc_ref: 'PO-T4', material_code: 'C-003', qty: 4, note: 'รับรวมรายรอบ' })       // รับก่อนมีป้าย (legacy)
  ];
  const lines = pt.receive.map(l => ({ ...l, entity: 'E-H' }));
  const st = kitApplyDoc(lines, book, { entity: 'E-H' });
  const chk = checkWeekly(lines, { entity: 'E-H' });
  ok('sameDoc: บรรทัดที่รับจากเอกสารนี้แล้ว ล็อก และไม่อยู่ในพร้อมบันทึก · legacy ก็ไม่อยู่ (ตั้งเป็นยังไม่มา)',
     st.locked === 1 && lines[0].locked && !chk.ready.includes(lines[0]) && chk.ready.length === 2
     && !chk.ready.includes(lines[3]), JSON.stringify(st));
  ok('readyLines ไม่เอาบรรทัดล็อก แม้มียอดค้างอยู่', readyLines([{ code: 'A', po: 'p', qty: 1, locked: true }]).length === 0);
  // legacy ต้องกดทีละบรรทัด — ไม่มีทางรับทั้งชุดในทีเดียว (เจ้าของสั่ง 9 ธ.ค. 2026 · codex ใบ 2 ข้อ 4)
  ok('legacy (รับก่อนมีป้าย) ตั้งเป็นยังไม่มา ไม่อยู่ในชุดที่บันทึก', lines[3].legacy && lines[3].qty === null
     && seenBefore(chk.ready, book).length === 0);
  // เจ้าของเปลี่ยนกฎ 12 ธ.ค. 2026: legacy บล็อก รับจากไฟล์ไม่ได้ ไปเคลียร์ที่เรื่อง short
  ok('บรรทัด legacy กดไม่ได้ · ยัดยอดเองแล้วด่านบันทึกไม่ผ่าน · กล่องเตือนเดิมยังจับได้ (ชั้นสำรอง) · เอกสารอื่นไม่เตือน',
     toggleLineArrived(lines[3]) === false && lines[3].qty === null
     && (() => { lines[3].qty = 4; const r = checkWeekly(lines, { entity: 'E-H' }).ready, sn = seenBefore(r, book);
                 const g = kitSaveCheck(r, book, { entity: 'E-H' }); lines[3].qty = null;
                 return r.includes(lines[3]) && !g.ok && /short รอส่ง/.test(g.error) && sn.length === 1 && sn[0].po === 'PO-T4'; })());
  ok('seenBefore: บรรทัดมีป้าย ที่มีทั้งใบไม่มีป้ายและใบป้ายเดียวกัน = ไม่เตือน (รับจากเอกสารนี้แล้ว)',
     seenBefore([{ ...lines[0], locked: false }], [...book, R({ note: '' })]).length === 0
     && seenBefore([{ ...lines[0] }], [R({ note: '' })]).length === 1);
  ok('ด่านตอนบันทึกผ่านเมื่อไม่มีบรรทัดซ้ำเอกสารเดิม', kitSaveCheck(chk.ready, book, { entity: 'E-H' }).ok);
  const again = kitSaveCheck([{ ...lines[0], qty: 2 }], book, { entity: 'E-H' });
  ok('บรรทัดเอกสารเดิมหลุดมาถึงด่าน = ไม่ผ่าน ไม่มีกล่องให้กดผ่าน', !again.ok && /ไม่บันทึกซ้ำ/.test(again.error), again.error);
  const noTag = kitSaveCheck(chemPlan(parsedT, { date: '2026-02-01' }).receive.map(l => ({ ...l, entity: 'E-H' })), [], {});
  ok('บรรทัดไม่มีป้าย (เพิ่มบรรทัดเอง · ทางเก่า) = ไม่ผ่าน', !noTag.ok);
  // เอกสารเดียวกันนับรวมทุกนิติบุคคล — บังคับทั้งใบเป็น E-U ต้องไม่ได้ยอดกลับ (codex ใบ 2 ข้อ 3)
  const other = pt.receive.map(l => ({ ...l, entity: 'E-U' }));
  const ost = kitApplyDoc(other, book, { entity: 'E-U' });
  ok('รับใน E-H แล้วบังคับทั้งใบเป็น E-U → บรรทัดนั้นยังล็อก · บอกว่ารับไปใน E-H',
     ost.locked === 1 && other[0].locked && other[0].qty === null && ost.others.join() === 'E-H', JSON.stringify(ost));
  ok('A3: ใบไม่มีป้ายของ E-H ไม่ทำให้บรรทัด E-U เป็น legacy', !other[3].legacy && other[3].qty === 4);

  // codex ใบ 2 รอบ 2 ข้อ 1 — ไฟล์ Chem มียอด 0.000004 (ปัดเป็นศูนย์) กับ 1 → บรรทัดยอด 1 ต้องบันทึกได้
  const zp = chemPlan({ rows: [
    { po: 'PO-T5', code: 'C-004', issue: 0.000004, req: 0.000004, date: '', fromOver: false },
    { po: 'PO-T6', code: 'C-005', issue: 1, req: 1, date: '', fromOver: false }], blocks: [] },
    { date: '2026-02-01', kind: 'chem', fileDate: '2026-01-02' }).receive.map(l => ({ ...l, entity: 'E-H' }));
  kitApplyDoc(zp, [], { entity: 'E-H' });
  const zc = checkWeekly(zp, { entity: 'E-H' });
  ok('ยอดปัดเป็นศูนย์: ไม่อยู่ในชุดพร้อมบันทึก · บรรทัดยอด 1 ผ่านด่าน ไม่ถูกบล็อกทั้งชุด',
     zp[0].qty === null && zc.ready.length === 1 && zc.ready[0] === zp[1] && kitSaveCheck(zc.ready, [], { entity: 'E-H' }).ok);
  ok('readyLines ไม่นับยอดที่ปัดห้าตำแหน่งแล้วเป็นศูนย์ (makeEntry จะเก็บเป็น 0)',
     readyLines([{ code: 'A', po: 'p', qty: 0.000004 }, { code: 'A', po: 'p', qty: 0.00001 }]).length === 1);

  // codex ใบ 2 รอบ 2 ข้อ 2 — E-H รับแบบไม่มีป้าย 6 · E-U รับจากเอกสารเดียวกัน 4 · ไฟล์ 10
  const tagX = kitDocTag('chem', '2026-01-02');
  const mixB = [R({ doc_ref: 'PO-T7', qty: 6, note: 'รับรวมรายรอบ' }),
                R({ doc_ref: 'PO-T7', qty: 4, entity: 'E-U', note: 'รับรวมรายรอบ · ' + fileNote(F, tagX) })];
  const ml = [{ po: 'PO-T7', code: 'C-001', qty: 10, fileQty: 10, tag: tagX, entity: 'E-H', lot: '2026-02-01' }];
  const mst = kitApplyDoc(ml, mixB, { entity: 'E-H' });
  ok('legacy ของ E-H ไม่หายเพราะ E-U รับจากเอกสารนี้แล้ว — ตั้งเป็นยังไม่มา ไม่อยู่ในชุดบันทึก',
     ml[0].legacy && ml[0].qty === null && mst.legacy === 1 && mst.others.join() === 'E-U'
     && checkWeekly(ml, { entity: 'E-H' }).ready.length === 0, JSON.stringify(ml[0]));

  // codex ใบ 2 รอบ 3 ข้อ A + B — ไฟล์ Chem ยอด 0.0000049 (ปัดครั้งเดียว = 0) ไม่นับเป็น "ไฟล์บอกไม่ครบ"
  const zq = chemPlan({ rows: [
    { po: 'PO-T8', code: 'C-006', issue: 0.0000049, req: 0.0000049, date: '', fromOver: false },
    { po: 'PO-T9', code: 'C-007', issue: 2, req: 2, date: '', fromOver: false }], blocks: [] },
    { date: '2026-02-01', kind: 'chem', fileDate: '2026-01-02' }).receive.map(l => ({ ...l, entity: 'E-H' }));
  const zst = kitApplyDoc(zq, [], { entity: 'E-H' });
  const zready = new Set(checkWeekly(zq, { entity: 'E-H' }).ready);
  const zskip = zq.filter(l => !zready.has(l) && kitLineOpen(l) && !l.legacy);    // เหมือน wkSkip ใน app.js
  ok('ยอด 0.0000049: ไม่มีอะไรให้รับ · ไม่นับเป็นไฟล์บอกไม่ครบ (ไม่มีกล่องยืนยันเพิ่ม) · บรรทัดยอด 2 พร้อมบันทึก',
     zq[0].qty === null && zq[0].zeroQty && zst.zero === 1 && zskip.length === 0 && zready.size === 1 && zready.has(zq[1]));

  // codex ใบ 2 รอบ 3 ข้อ C — E-U รับครบจากเอกสารนี้แล้ว · E-H มีใบไม่มีป้าย → ล็อกชนะ legacy
  const lkB = [R({ doc_ref: 'PO-T7', qty: 6, note: 'รับรวมรายรอบ' }),
               R({ doc_ref: 'PO-T7', qty: 10, entity: 'E-U', note: 'รับรวมรายรอบ · ' + fileNote(F, tagX) })];
  const lkl = [{ po: 'PO-T7', code: 'C-001', qty: 10, fileQty: 10, tag: tagX, entity: 'E-H', lot: '2026-02-01' }];
  const lks = kitApplyDoc(lkl, lkB, { entity: 'E-H' });
  ok('บรรทัดล็อกไม่ถูกนับเป็น legacy — สรุปไม่บอกให้กดทีละบรรทัด',
     lkl[0].locked && !lkl[0].legacy && lks.locked === 1 && lks.legacy === 0, JSON.stringify(lks));
}


// codex ตรวจการแก้ #247 ข้อ 3 — seenBefore ตัวใหม่ (ไม่วนสมุดซ้อน) ต้องให้ผลเหมือนตัวเดิมทุกกรณี
// รวมป้ายนอกรูปแบบที่บังเอิญตรงกับหมายเหตุของใบไม่มีป้าย · ข้อมูลสมมติทั้งหมด
{
  const { isDocTagged, hasDocTag } = await import('../v2/master/po-kit.js');
  const oldSeen = (lines, entries = []) => {
    const key = (e, p, c) => String(e || '') + '|' + String(p || '') + '|' + String(c || '');
    const seen = new Set(), bare = new Set(), tagged = new Set();
    for (const e of entries) {
      if (e.voided || e.kind !== 'receive') continue;
      const k = key(e.entity, e.doc_ref, e.material_code);
      seen.add(k);
      if (!isDocTagged(e.note)) bare.add(k); else tagged.add(k);
    }
    const sameDoc = l => tagged.has(key(l.entity, l.po, l.code)) && entries.some(e => !e.voided && e.kind === 'receive'
      && key(e.entity, e.doc_ref, e.material_code) === key(l.entity, l.po, l.code) && hasDocTag(e.note, l.tag));
    return lines.filter(l => l.tag ? bare.has(key(l.entity, l.po, l.code)) && !sameDoc(l) : seen.has(key(l.entity, l.po, l.code)));
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const TAGS = ['เอกสาร Mat 2026-01-02', 'เอกสาร Chem 2026-01-03', 'ป้ายนอกรูปแบบ', ''];
  const NOTES = ['', 'ไฟล์ A.xlsx · เอกสาร Mat 2026-01-02', 'ไฟล์ B.xlsx · เอกสาร Chem 2026-01-03', 'ป้ายนอกรูปแบบ', 'x · ป้ายนอกรูปแบบ', 'อื่น ๆ'];
  let diff = 0;
  for (let i = 0; i < 3000; i++) {
    const book = Array.from({ length: Math.floor(Math.random() * 8) }, () => ({
      entity: pick(['E-H', 'E-U']), doc_ref: pick(['PO-T1', 'PO-T2']), material_code: pick(['C-001', 'C-002']),
      kind: pick(['receive', 'receive', 'issue']), voided: Math.random() < 0.1, note: pick(NOTES) }));
    const lines = Array.from({ length: 4 }, () => ({
      entity: pick(['E-H', 'E-U']), po: pick(['PO-T1', 'PO-T2']), code: pick(['C-001', 'C-002']), tag: pick(TAGS) }));
    if (JSON.stringify(seenBefore(lines, book)) !== JSON.stringify(oldSeen(lines, book))) diff++;
  }
  ok('seenBefore: สุ่ม 3,000 ชุด ผลเหมือนตัวเดิมทุกชุด (รวมป้ายนอกรูปแบบ)', diff === 0, 'ต่าง ' + diff);
}

console.log(`\n${fail === 0 ? '>>> ผ่านทั้งหมด' : '>>> มีข้อที่ไม่ผ่าน'} (${pass} ผ่าน · ${fail} ตก)`);
process.exit(fail === 0 ? 0 : 1);
