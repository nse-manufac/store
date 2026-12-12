/**
 * เทสตัวอ่าน PO และ Kit List — รันด้วย node
 *   node tests/v2-pokit.test.mjs
 *
 * ข้อมูลจำลองในนี้ปั้นให้เหมือนของจริงเฉพาะรูปทรงที่สำคัญ ไม่ได้ก๊อปไฟล์จริงมา
 * ไฟล์จริงของ Delta อยู่ใน repo intake ที่เป็นส่วนตัว และห้ามเอามาเป็นตัวอย่างใน repo นี้
 *
 * หมวด B กับ D สำคัญที่สุด — ทั้งคู่คือกรณี "บรรทัดซ้ำต้องรวมยอด"
 * ถ้าไม่รวม จะเห็นแค่บรรทัดสุดท้ายแล้วยอดขาดไปเงียบ ๆ โดยไม่มีอะไรฟ้อง
 */
import fs from 'node:fs';
import { toggleLineArrived, parsePoFile, pcReturnOfNote, pcReturnIndex, poNoteUpdates, parseKitList, parseKitChem, pickKitSheet, kitNameInfo, kitContentKind, kitFileCheck, kitEntityMismatch, kitsOfPo, kitLinesOfPo, kitPrefill, kitsToKeep, deltaSentOfPo, isChemKit, kitReceivePlan, kitReceiveByPo, kitPoSummary, setPoArrived, nextArrived, poHeader, importPlan,
         parseThaiDate, excelDate, receivedOutsideList, switchedPo, nextShownPo,
         poHistory, searchPos } from '../v2/master/po-kit.js';
import { atFrom } from '../v2/core/localtime.js';
import { makeSession, postCount } from '../v2/core/count.js';
import { kitDocTag, fileNote, hasDocTag, isDocTagged, docLineReceived, kitLineState, kitApplyDoc, kitSaveCheck, cardNote, kitLineOpen }
  from '../v2/master/po-kit.js';
import { makeEntry, setExpiry, round5 } from '../v2/core/ledger.js';
import { cardRows } from '../v2/core/balance.js';
import { toCardLines, textWidth, FIT_MAX } from '../v2/export/bincard.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ผ่าน  ' + name); }
  else { fail++; console.log('  ตก    ' + name + (extra ? '  → ' + extra : '')); }
};

console.log('=== A. วันที่ในสามรูปแบบที่เจอจริง ===');
ok('วันที่ไทย พ.ศ. แปลงเป็น ค.ศ.',
   parseThaiDate('รายการ subcontract ที่ 27 กรกฎาคม พ.ศ. 2569') === '2026-07-27',
   parseThaiDate('รายการ subcontract ที่ 27 กรกฎาคม พ.ศ. 2569'));
ok('เดือนแบบย่อก็อ่านได้',
   parseThaiDate('subcontract ที่ 3 ธ.ค. พ.ศ. 2569') === '2026-12-03',
   parseThaiDate('subcontract ที่ 3 ธ.ค. พ.ศ. 2569'));
// ฐานของ Excel คือ 30 ธ.ค. 1899 ไม่ใช่ 1 ม.ค. 1900 — พลาดตรงนี้วันที่จะเพี้ยนสองวัน
ok('วันที่แบบ serial ของ Excel', excelDate(46231) === '2026-07-28', excelDate(46231));
ok('ค่าที่ไม่ใช่วันที่ไม่ถูกเดามั่ว', excelDate(5) === '' && excelDate('abc') === '');
// ⚠️ เปิดไฟล์ด้วย cellDates:true เซลล์วันที่จะมาเป็น Date ไม่ใช่เลข serial
// เคยคืนค่าว่างเงียบ ๆ = วันที่ของทั้งไฟล์หายโดยไม่มีอะไรฟ้อง (เจอตอนลองไฟล์ 22-H จริง)
ok('เซลล์วันที่ที่มาเป็น Date ก็อ่านได้ ไม่ใช่เงียบ',
   excelDate(new Date(2026, 6, 22)) === '2026-07-22', excelDate(new Date(2026, 6, 22)));
ok('Date ที่ไม่ถูกต้องยังตอบว่าง', excelDate(new Date('ไม่ใช่วันที่')) === '');
// ⚠️ ของจริงไม่ได้มาตรงเที่ยงคืน — เซลล์ที่พิมพ์ว่า 29/7 คืนมาเป็น 28/7 เวลา 23:59:56
// เทสที่ใช้เที่ยงคืนพอดีจับข้อนี้ไม่ได้ ต้องใส่เศษเวลาถึงจะเห็นว่าทั้งไฟล์เลื่อนไปหนึ่งวัน
ok('Date ที่มีเศษเวลาไม่ทำให้วันเลื่อน',
   excelDate(new Date(2026, 6, 28, 23, 59, 56)) === '2026-07-29',
   excelDate(new Date(2026, 6, 28, 23, 59, 56)));
// อีกทิศ — เศษเวลาที่เกินเที่ยงคืนมานิดเดียวต้องไม่ถูกปัดขึ้นเป็นวันถัดไป
ok('Date ที่เกินเที่ยงคืนมาเล็กน้อยยังอยู่วันเดิม',
   excelDate(new Date(2026, 6, 29, 0, 0, 4)) === '2026-07-29',
   excelDate(new Date(2026, 6, 29, 0, 0, 4)));

console.log('\n=== B. PO รายวัน ===');
const poAoa = [
  ['รายการ subcontract ที่ 27 กรกฎาคม พ.ศ. 2569'],
  ['ลำดับ', 'ผู้รับเหมา', 'P/N', 'PO', '', 'จำนวน', '', '', '', 'core', '', 'หมายเหตุ'],
  [1, 'NSE', 2870627900, 'PO-9001', null, 1000, null, null, null, 'CORE-A', null,
   null, null, null, null, null, 'ด่วน'],
  [2, 'NSE', 2800404400, 'PO-9002', null, 500, null, null, null, '', null,
   '4037010105 Short 12.5 KGM ETA 29 July 2026'],
  [3, 'NSE', 2800404400, 'PO-9003', null, 250, null, null, null, '', null,
   '4037010105 ETA 29 July 2026']
];
const po = parsePoFile(poAoa);
ok('อ่าน PO ได้ครบทุกแถว', po.pos.length === 3, String(po.pos.length));
ok('วันที่จากหัวเรื่องติดไปทุกแถว', po.pos.every(p => p.date === '2026-07-27'));
ok('P/N ที่มาเป็นตัวเลขถูกแปลงเป็นข้อความ',
   po.pos[0].pn === '2870627900' && typeof po.pos[0].pn === 'string');
ok('จำนวนสั่งอ่านถูก', po.pos[0].qty === 1000);
ok('หมายเหตุอ่านจากคอลัมน์ท้ายสุด', po.pos[0].remark === 'ด่วน');
ok('id ผูกวันที่กับ PO เข้าด้วยกัน', po.pos[0].id === 'P2026-07-27-PO-9001', po.pos[0].id);

// เลิกแกะเรื่อง short จากคอลัมน์ L (เจ้าของสั่ง 7 พ.ย. 2026) — ซ้ำกับการ์ด "ยังรับไม่ครบตาม BOM" แล้วยอดผิด
ok('หมายเหตุคอลัมน์ L มีรหัส + Short / ETA = ไม่สร้างเรื่อง short (อ่านแค่ PO)',
   !('shorts' in po) && po.pos.length === 3 && po.pos[1].po === 'PO-9002', Object.keys(po).join());
{
  const appS = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlS = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: นำเข้าไฟล์ PO ไม่เขียนเรื่อง short · หน้าดูก่อนนำเข้าไม่นับ "ของขาด/รอส่ง" แล้ว',
     !appS.includes('freshShorts') && !htmlS.includes('freshShorts') && !appS.includes('ของขาด ${')
     && !htmlS.includes('ไม่ได้อยู่ในคอลัมน์หมายเหตุของไฟล์ PO')
     // ผู้ตรวจ #152: ตัวแปลง ETA ไม่มีใครใช้แล้ว · คอมเมนต์ฟอร์มเพิ่มเรื่องเองไม่บอกว่าไฟล์ PO เป็นทางเดียว
     && !fs.readFileSync(new URL('../v2/master/po-kit.js', import.meta.url), 'utf8').includes('parseEnDate')
     && !appS.includes('ของเดิมเกิดได้ทางเดียวคือแกะจากคอลัมน์ L'));
}

// ── คอลัมน์ L เก็บเป็นข้อความดิบ l_note (เจ้าของอนุญาต 27 พ.ย. 2026) — ใช้หา PC / MC RETURN ของคืนของแบบ 3 ──
{
  const aoa = [
    ['รายการ subcontract ที่ 27 กรกฎาคม พ.ศ. 2569'],
    [1, 'NSE', 2870627900, 'PO-1', null, 10, null, null, null, '', null, '4037010105 Short 5.4 KG PC RETURN'],
    [null, null, null, null, null, null, null, null, null, null, null, '4037010106 MC RETURN'],
    [2, 'NSE', 2800404400, 'PO-2', null, 5, null, null, null, '', null, '4037010105 ETA 2 JUNE 2026'],
    ['รายการ subcontract ที่ 28 กรกฎาคม พ.ศ. 2569'],
    [null, null, null, null, null, null, null, null, null, null, null, '4037010199 PC RETURN'],
    [1, 'NSE', 2800404400, 'PO-3', null, 5]
  ];
  const r = parsePoFile(aoa);
  ok('l_note: หมายเหตุของแถว PO + แถวถัดลงมาที่ไม่มีเลขลำดับ ต่อกันทีละบรรทัด',
     r.pos[0].l_note === '4037010105 Short 5.4 KG PC RETURN\n4037010106 MC RETURN' && r.pos[1].l_note === '4037010105 ETA 2 JUNE 2026',
     JSON.stringify(r.pos.map(p => p.l_note)));
  ok('l_note: หัววันใหม่ตัดช่วง — หมายเหตุก่อนแถว PO แรกของวันไม่ไปติด PO ของวันก่อน · ไม่มีหมายเหตุ = ว่าง',
     r.pos[1].l_note === '4037010105 ETA 2 JUNE 2026' && r.pos[2].l_note === '');
  const pc = pcReturnOfNote(r.pos[0].l_note, '4037010105'), mc = pcReturnOfNote(r.pos[0].l_note, '4037010106');
  ok('pcReturnOfNote: "Short 5.4 KG PC RETURN" → PC · ได้ไม่เกิน 5.4 · MC RETURN = แบบเดียวกัน ไม่มีเพดาน',
     pc && pc.kind === 'PC' && pc.cap === 5.4 && pc.text === '4037010105 Short 5.4 KG PC RETURN'
     && mc && mc.kind === 'MC' && mc.cap === null, JSON.stringify([pc, mc]));
  ok('pcReturnOfNote: รหัสต้องตรงทั้งคำ (ส่วนของเลขอื่นไม่นับ) · มีแต่ ETA = ไม่ใช่ PC return · ว่าง = null',
     pcReturnOfNote(r.pos[0].l_note, '403701010') === null && pcReturnOfNote(r.pos[1].l_note, '4037010105') === null
     && pcReturnOfNote('', '4037010105') === null && pcReturnOfNote(undefined, '4037010105') === null
     && pcReturnOfNote('4037010105 Short 1,250.5 PCE pc return', '4037010105').cap === 1250.5);
  const later = { ...r.pos[0], id: 'Plater', date: '2026-07-30', l_note: '4037010105 ETA 5 AUG 2026' };
  ok('pcReturnIndex: ใช้หมายเหตุของแถววันล่าสุดของ PO (กติกาเดียวกับ poHeaderIndex) · วันล่าสุดไม่มีแล้ว = ไม่ใช่แล้ว',
     pcReturnIndex(r.pos)('PO-1', '4037010105').cap === 5.4 && pcReturnIndex([...r.pos, later])('PO-1', '4037010105') === null
     && pcReturnIndex(r.pos)('PO-9', '4037010105') === null && pcReturnIndex([{ id: 'x', po: 'PO-1', date: '2026-07-27' }])('PO-1', '4037010105') === null);
  const old = { ...r.pos[0], l_note: undefined, qty: 999 };
  const upd = poNoteUpdates(r.pos, [old, { ...r.pos[1] }]);
  ok('poNoteUpdates: นำเข้าซ้ำ แถวเดิมที่หมายเหตุเปลี่ยนได้ l_note ใหม่ · ช่องอื่นของแถวเดิมไม่แตะ · หมายเหตุเท่าเดิม = ไม่ส่ง',
     upd.length === 1 && upd[0].id === old.id && upd[0].qty === 999 && upd[0].l_note === r.pos[0].l_note && old.l_note === undefined);
  const gs = fs.readFileSync(new URL('../v2/sync/apps-script.gs', import.meta.url), 'utf8');
  const posDef = gs.slice(gs.indexOf('  POs: {'), gs.indexOf('  Kits: {'));
  ok('Apps Script: ชีต POs มีคอลัมน์ l_note ต่อท้าย + เก็บเป็นข้อความ (ไม่งั้นซิงค์แล้วหมายเหตุหายเงียบ)',
     /cols: \[[^\]]*'updated_at','l_note'\]/.test(posDef) && /texts: \[[^\]]*'l_note'\]/.test(posDef), posDef);
}

console.log('\n=== C. Kit List รายวัน (22-H) ===');
const kitAoa = [
  ['MATERIAL ISSUE PO SUBCONTRACT', null, null, 46231, null, 'SUB-H'],
  [],
  [null, 'PO NO.', 'MODEL', 'CODE', 'DESCRIPTION', 'UNIT', '541 QTY'],
  [1, 'PO-9001', 2870627900, 3220130200, 'TAPE PLE 6mm', 'MTR', 150],
  [2, 'PO-9001', 2870627900, 4090050100, 'TUBE PTFE', 'PCE', 5.4],
  [null, null, null, 'Total', null, null, 155.4],
  [null, 'PO NO.', 'MODEL', 'CODE', 'DESCRIPTION', 'UNIT', '541 QTY'],
  // บรรทัดซ้ำของ PO+รหัสเดิม เพราะเป็นคนละขั้นตอนการผลิต — ต้องรวมยอด
  [3, 'PO-9001', 2870627900, 4090050100, 'TUBE PTFE', 'PCE', 5.4],
  [4, 'PO-9002', 2800404400, 3220130200, 'TAPE PLE 6mm', 'MTR', 80]
];
const kit = parseKitList(kitAoa);
ok('อ่านวันที่จากหัวเอกสารได้', kit.docDate === '2026-07-28', kit.docDate);
ok('อ่านกลุ่มได้', kit.group === 'SUB-H', kit.group);
ok('ข้ามหัวตารางที่พิมพ์ซ้ำทุกหน้า', kit.headers === 2, String(kit.headers));
ok('ข้ามแถวรวมย่อย', kit.subtotals === 1, String(kit.subtotals));
ok('เหลือสามรายการหลังรวมยอด', kit.rows.length === 3, String(kit.rows.length));
// ข้อสำคัญที่สุดของหมวดนี้
const tube = kit.rows.find(r => r.code === '4090050100');
ok('บรรทัดซ้ำถูกรวมยอด ไม่ใช่เอาบรรทัดสุดท้าย', tube.issue === 10.8, String(tube.issue));
ok('บอกได้ว่ารายการไหนถูกรวมมา', kit.merged.length === 1 && kit.merged[0].n === 2);
ok('รหัสที่มาเป็นตัวเลขกลายเป็นข้อความ', typeof tube.code === 'string');
ok('ติดธงว่าไม่ใช่กลุ่มจ่ายรวม', kit.rows.every(r => r.src === ''));

console.log('\n=== D. Kit List กลุ่มจ่ายรวม ===');
const head = ['ITEM', 'PO NO.', 'GROUP', 'MODEL', "ORDER Q'TY", 'MATERIAL',
              'DESCRIPTION', "REQ Q'TY", '541 QTY', 'REMARK'];
const chem = parseKitChem({ sheets: [
  { name: 'H', hidden: false, aoa: [
    ['Documet Issue Date', 46231],
    head,
    [1, 'PO-9001', 'H', 'TM5267H332', 1000, 4020204800, 'FLUX', 0.6, 0.539, ''],
    // ซ้ำ PO+รหัส ต้องรวมทั้ง req และ 541
    [2, 'PO-9001', 'H', 'TM5267H332', 1000, 4020204800, 'FLUX', 0.25, 0.231, ''],
    [null, null, null, null, null, null, null, null, 0.77, null],
    [1, 'PO-9002', 'H', 'TM5267H333', 500, 4090006500, 'SOLDER BAR', 2, 1.5, 'x'],
    [null, null, null, null, null, null, null, null, 1.5, null]
  ] },
  { name: 'U', hidden: false, aoa: [
    ['Documet Issue Date', 46232],
    head,
    [1, 'PO-9003', 'U', 'TM9', 100, 4020500500, 'INK', 1, 0.9, ''],
    // เลข Item กระโดดจาก 1 ไป 3 = บรรทัดหายตอน export
    [3, 'PO-9004', 'U', 'TM9', 100, 4020500500, 'INK', 1, 0.8, '']
  ] },
  { name: 'ซ่อนอยู่', hidden: true, aoa: [['อะไรก็ไม่รู้']] },
  { name: 'สรุป', hidden: false, aoa: [['ชีตนี้ไม่ใช่ Kit List']] }
] });

ok('ข้ามชีตซ่อน', chem.skipped.some(s => s.why === 'ชีตซ่อน'));
ok('ข้ามชีตที่ไม่มีหัวตาราง',
   chem.skipped.some(s => /ไม่พบหัวตาราง/.test(s.why)), JSON.stringify(chem.skipped));
ok('อ่านสองชีตที่เป็น Kit List จริง', chem.sheets.length === 2, String(chem.sheets.length));
ok('อ่านวันที่ที่สะกดตกตัว n ได้', chem.docDate === '2026-07-28', chem.docDate);
ok('แต่ละชีตเก็บวันที่ของตัวเอง',
   chem.sheets[1].date === '2026-07-29', chem.sheets[1].date);

const flux = chem.rows.find(r => r.code === '4020204800');
ok('บรรทัดซ้ำถูกรวมยอดทั้งสองคอลัมน์',
   flux.issue === 0.77 && flux.req === 0.85, flux.issue + ' / ' + flux.req);
ok('เก็บยอดสั่งกับ P/N มาด้วย เพื่อเทียบ BOM ได้',
   flux.orderQty === 1000 && flux.pn === 'TM5267H332');
ok('ติดธงว่าเป็นกลุ่มจ่ายรวม', chem.rows.every(r => r.src === 'chem'));

// ยอดรวมในเอกสารต้องตรงกับที่บวกเอง ไม่งั้นแปลว่าอ่านตกบรรทัด
ok('เทียบยอดรวมของแต่ละบล็อกกับเอกสารได้',
   chem.blocks.filter(b => b.match === true).length === 2,
   JSON.stringify(chem.blocks.map(b => b.code + ':' + b.match)));
// เลข Item ที่กระโดดคือสัญญาณว่าบรรทัดหายตอน export ต้องฟ้อง ไม่ใช่เงียบ
ok('จับเลข Item ที่กระโดดได้', chem.gaps.length === 1 && chem.gaps[0].missing[0] === 2,
   JSON.stringify(chem.gaps));
ok('ชีตที่รีเซ็ตเลข Item เมื่อขึ้นรหัสใหม่ ไม่ถูกฟ้องผิด ๆ',
   !chem.gaps.some(g => g.sheet === 'H'), JSON.stringify(chem.gaps.map(g => g.sheet)));

console.log('\n=== E. กลุ่มจ่ายรวมต้องไม่โผล่ในหน้าคีย์รับเข้าปกติ ===');
// กฎนี้ยกมาจาก v1 ทั้งดุ้น — ของกลุ่มนั้นไม่ได้มาพร้อม PO
// ถ้ากางขึ้นมา พนักงานจะคีย์ยอดที่ยังไม่ได้รับของจริง
const all = [...kit.rows, ...chem.rows];
const forPo = kitsOfPo(all, 'PO-9001');
ok('ได้เฉพาะของที่มาพร้อม PO', forPo.length === 2, String(forPo.length));
ok('ไม่มีของกลุ่มจ่ายรวมปนมา', !forPo.some(k => k.src === 'chem'),
   JSON.stringify(forPo.map(k => k.code + ':' + k.src)));
ok('PO ที่ไม่มีอะไรจ่ายมาก็ตอบรายการว่าง', kitsOfPo(all, 'ไม่มี PO นี้').length === 0);

console.log('\n=== F. แผนก่อนนำเข้า ===');
const plan = importPlan(kit.rows, {
  existing: [{ id: kit.rows[0].id }],
  materials: [{ material_code: '3220130200' }],
  poList: [{ po: 'PO-9001' }]
});
ok('นับของที่มีอยู่แล้วเป็นซ้ำ', plan.dup === 1 && plan.fresh.length === 2, JSON.stringify(plan.dup));
ok('บอกรหัสที่ยังไม่มีในทะเบียน',
   plan.codeNew.length === 1 && plan.codeNew[0] === '4090050100', JSON.stringify(plan.codeNew));
ok('บอก PO ที่ยังไม่มีในรายการ PO',
   plan.noPo.length === 1 && plan.noPo[0] === 'PO-9002', JSON.stringify(plan.noPo));
ok('รวมยอดที่ Delta จ่ายมาทั้งไฟล์', plan.totalIssue === 240.8, String(plan.totalIssue));
ok('ไฟล์เปล่าไม่พัง', importPlan([]).total === 0);

console.log('\n=== G. คีย์แค่ PO ต้องรู้ว่าเป็น P/N อะไร (issue #51) ===');
// หน้ารับเข้าของ v2 กางสูตรได้ก็ต่อเมื่อรู้ P/N — ถ้าไม่เติมให้จากไฟล์ PO รายวัน
// พนักงานที่คีย์แค่เลข PO จะไม่เห็นรายการอะไรเลย ทั้งที่ข้อมูลมีอยู่ในเครื่องแล้ว
const poRows = [
  { id: 'P2026-07-27-PO-9001', date: '2026-07-27', sub: 'TUE-TPP', pn: '5267', po: 'PO-9001', qty: 100 },
  { id: 'P2026-07-28-PO-9001', date: '2026-07-28', sub: 'TUE-TPP', pn: '5267', po: 'PO-9001', qty: 120 },
  { id: 'P2026-07-27-PO-9002', date: '2026-07-27', sub: 'TUE-TPP', pn: '5301', po: 'PO-9002', qty: 40 }
];
const h1 = poHeader(poRows, 'PO-9002');
ok('คีย์เลข PO แล้วได้ P/N · จำนวนสั่ง · วันที่',
   h1 && h1.pn === '5301' && h1.order === 40 && h1.date === '2026-07-27', JSON.stringify(h1));
// ของทยอยมา PO ใบเดิมจึงโผล่ได้หลายวัน — ต้องยึดวันล่าสุดที่ Delta ยืนยัน
ok('PO ที่โผล่หลายวัน ยึดแถวของวันล่าสุด',
   poHeader(poRows, 'PO-9001').date === '2026-07-28' && poHeader(poRows, 'PO-9001').order === 120,
   JSON.stringify(poHeader(poRows, 'PO-9001')));
ok('เว้นวรรคหน้าหลังเลข PO ก็ยังหาเจอ', poHeader(poRows, '  PO-9002  ').pn === '5301');
// ไม่พบ = ต้องคืน null ให้ผู้เรียกปล่อยช่องเดิมไว้ ห้ามเดา P/N ให้ (G3 — คีย์เองต่อได้)
ok('PO ที่ยังไม่ได้นำเข้า ตอบ null ไม่ใช่เดาค่า', poHeader(poRows, 'PO-ไม่มี') === null);
ok('ช่อง PO ว่างหรือยังไม่มีไฟล์ PO เลย ก็ไม่พัง',
   poHeader(poRows, '') === null && poHeader([], 'PO-9001') === null && poHeader(null, 'PO-9001') === null);

console.log('\n=== H. หน้ารับเข้ากับหน้าจ่ายออกต้องกางรายการชุดเดียวกัน (issue #78) ===');
// เจ้าของเจอ 15 ก.ย. 2026: PO เดียวกัน หน้ารับเข้ามีรหัสที่รับมานอก Kit List (#52 เติมให้) แต่หน้าจ่ายออกไม่มี
// พนักงานจึงเบิกของนั้นไม่ได้ · เลขในเทสเป็นเลขสมมติ
const recvOfPo = new Map([
  ['3220130200', { qty: 10, times: 1, ats: ['2026-09-01T02:00:00.000Z'] }],
  ['4090050100', { qty: 4, times: 1, ats: ['2026-09-02T02:00:00.000Z'] }],
  ['5301000100', { qty: 1.5, times: 2, ats: ['2026-09-02T02:00:00.000Z', '2026-09-03T02:00:00.000Z'] }]
]);
const extraRecv = receivedOutsideList(recvOfPo, ['3220130200', '9999999999']);
ok('เอาเฉพาะรหัสที่รับมาแต่ไม่อยู่ในรายการ ตามลำดับในสมุด',
   extraRecv.map(x => x.code).join(',') === '4090050100,5301000100', JSON.stringify(extraRecv.map(x => x.code)));
ok('พกยอดที่รับไปด้วย ให้หน้ารับเข้าโชว์ "รับแล้ว" ได้', extraRecv[0].recv.qty === 4);
ok('รหัสในรายการที่เป็นตัวเลข ต้องเทียบเท่ากับข้อความ',
   receivedOutsideList(recvOfPo, [3220130200, 4090050100, 5301000100]).length === 0);
ok('ยังไม่เคยรับ หรือไม่มีรายการ ก็ไม่พัง',
   receivedOutsideList(new Map(), ['x']).length === 0 && receivedOutsideList(null, null).length === 0
   && receivedOutsideList(recvOfPo, null).length === 3);

// สองหน้าต้องเรียกตัวเดียวกัน — ตรรกะอยู่ใน po-kit.js ส่วน app.js ต่อสายอย่างเดียว เทสจึงอ่านซอร์สมาเช็ก
const appSrc = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bodyOf = name => {
  const i = appSrc.indexOf('function ' + name + '(');
  if (i < 0) return '';
  let depth = 0, started = false;
  for (let j = i; j < appSrc.length; j++) {
    if (appSrc[j] === '{') { depth++; started = true; }
    else if (appSrc[j] === '}') { depth--; if (started && depth === 0) return appSrc.slice(i, j + 1); }
  }
  return '';
};
ok('หน้ารับเข้า (markReceived) ใช้ receivedOutsideList', bodyOf('markReceived').includes('receivedOutsideList('));
ok('หน้าจ่ายออกใช้ receivedOutsideList ผ่าน addReceivedToOut',
   bodyOf('addReceivedToOut').includes('receivedOutsideList(') && bodyOf('addReceivedToOut').includes('receivedOfDoc('));
ok('หน้าจ่ายออกเติมให้ทั้งสามทาง — มี Kit List · ไม่มีอะไรเลย · กางจากสูตร',
   (bodyOf('expandOut').match(/addReceivedToOut\(\)/g) || []).length === 3,
   String((bodyOf('expandOut').match(/addReceivedToOut\(\)/g) || []).length));
// เจ้าของเลือกให้ปล่อยยอดเบิกว่าง — ตั้งยอดให้แล้วของที่เคยเบิกไปบางส่วนจะถูกบันทึกซ้ำ
ok('แถวที่เติมในหน้าจ่ายออกต้องไม่ตั้งยอดเบิกให้', !/\.qty\s*=/.test(bodyOf('addReceivedToOut')));
// ผู้ตรวจรอบสามของ #79: คืนแค่จำนวนที่เพิ่งเติม กางซ้ำในใบเดิมได้ 0 ข้อความ "อีก N รายการ…" หายทั้งที่แถวยังอยู่บนจอ
ok('ข้อความบอกจำนวนแถวที่เติม นับแถวที่อยู่บนจอทั้งหมด ไม่ใช่แค่ที่เพิ่งเติมรอบนี้',
   bodyOf('addReceivedToOut').includes('l.fromRecv = true')
   && /return outLines\.value\.filter\(l => l\.fromRecv\)\.length/.test(bodyOf('addReceivedToOut'))
   && !/return extra\.length/.test(bodyOf('addReceivedToOut')));

// ผู้ตรวจของ #79 เจอเพิ่มอีกสามทางที่สองหน้ากางไม่เท่ากัน — เจ้าของสั่งแก้ในใบเดียวกัน
const htmlSrc = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
ok('ช่อง PO ของหน้าจ่ายออกเติม P/N จากไฟล์ PO ก่อนกาง (pickOutPo) เหมือนหน้ารับเข้า (pickPo)',
   /v-model\.trim="outH\.po"[^>]*@change="pickOutPo"/.test(htmlSrc)
   && /v-model\.trim="inH\.po"[^>]*@change="pickPo"/.test(htmlSrc));
ok('pickOutPo เติม P/N จากไฟล์ PO แล้วกางต่อ แต่ไม่เติมวันที่ (วันจ่ายออกคือวันที่เบิก)',
   bodyOf('pickOutPo').includes('poHeader(') && bodyOf('pickOutPo').includes('outH.pn')
   && bodyOf('pickOutPo').includes('expandOut()') && !bodyOf('pickOutPo').includes('outH.date'));
// เจ้าของ 16 พ.ย. 2026 กลับคำ 16 ก.ย.: หน้าจ่ายออกเติมจำนวนสั่งด้วย ให้เห็น "ยังต้องจ่าย" ของ PO
// (ที่เคยไม่เติมเพราะยอดเบิกถูกตั้งตามสูตรให้ทั้งใบ — ตอนนี้ไม่ตั้งแล้ว #78)
ok('ทั้งสองหน้าเติมจำนวนสั่งจากไฟล์ PO',
   /inH\.order = h\.order/.test(bodyOf('pickPo')) && /outH\.order = \(h && h\.order\) \|\| null/.test(bodyOf('pickOutPo')));
/* ผู้ตรวจรอบสองของ #81: เลิกเติมจำนวนสั่งแล้วไม่มีใครล้างค่าเดิมทิ้ง เลขของใบก่อนจึงค้างข้ามใบ
 * ไปคูณ usage ของ P/N ใบใหม่ แล้วช่อง "ตามสูตร" ขึ้นเลขผิดเงียบ ๆ ทั้งที่ P/N บนจอถูกต้อง
 * ต้องปิดทั้งสามทาง: คีย์ PO ใบใหม่ · กดปุ่ม "ล้าง" · บันทึกจบ
 * (16 พ.ย. 2026 กลับมาเติมแล้ว แต่ใบที่ไม่มีในไฟล์ PO ยังต้องได้ค่าว่าง — ห้ามเขียนแบบ if (h.order) ที่ค้างค่าเก่า)
 * ⚠️ ห้ามใช้ switchedPo เป็นเงื่อนไข — หลัง clearOut/saveOut ค่า outShownPo ว่าง switchedPo คืน false */
// เอาคอมเมนต์ออกก่อนตรวจ — ข้อนี้ตรวจว่าโค้ดทำอะไร ไม่ใช่ว่าคอมเมนต์เอ่ยถึงอะไร
const codeOf = name => bodyOf(name).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
ok('ขึ้นใบใหม่แล้วจำนวนสั่งของหน้าจ่ายออกต้องว่าง ไม่ใช่ค่าของใบเก่า',
   /outH\.order = \(h && h\.order\) \|\| null/.test(codeOf('pickOutPo'))
   && /outH\.order = null/.test(codeOf('clearOut'))
   && /outH\.order = outOrderOfPo\(\)/.test(codeOf('saveOut'))
   // บันทึกแล้วเลข PO ยังอยู่บนหัวจอ → ตั้งจำนวนสั่งจากใบนั้น ไม่ใช่ว่าง (ผู้ตรวจ #170 รอบ 2 ข้อ 1)
   && /const outOrderOfPo = \(\) => \(poHeader\(pos\.value, outH\.po\) \|\| \{\}\)\.order \|\| null/.test(appSrc)
   && !/switchedPo/.test(codeOf('pickOutPo')));
// เจ้าของสั่ง 17 พ.ย. 2026: กด "ล้าง" หน้าจ่ายออก = ปิดใบนั้น เลข PO กับ P/N ต้องว่างด้วย
// วันที่กับผู้เบิกค้างไว้ · ปุ่มบันทึกยังค้างเลข PO (#170) — ข้อนี้คุมไม่ให้สองปุ่มกลับมาเหมือนกัน
ok('ปุ่มล้างหน้าจ่ายออกล้างเลข PO · P/N · จำนวนสั่ง แต่ไม่ล้างวันที่/ผู้เบิก · ปุ่มบันทึกไม่ล้างเลข PO',
   /outH\.po = ''/.test(codeOf('clearOut')) && /outH\.pn = ''/.test(codeOf('clearOut'))
   && !/outH\.(date|person)\s*=/.test(codeOf('clearOut'))
   && !/outH\.po = ''/.test(codeOf('saveOut')));
ok('สองหน้ากางสูตรผ่านตัวกรองเดียวกัน (ตัดบรรทัดสูตรที่ลบแล้ว)',
   /const inBomRows = computed\(\(\) => inH\.pn \? activeBomRowsOf\(/.test(appSrc)
   && /const outBomRows = computed\(\(\) => outH\.pn \? activeBomRowsOf\(/.test(appSrc)
   && bodyOf('expandBom').includes('inBomRows.value') && bodyOf('expandOut').includes('outBomRows.value')
   && !/bom\.value\.filter/.test(bodyOf('expandBom') + bodyOf('expandOut')));
// เจ้าของ 16 ก.ย. 2026: Kit List ไม่ใช่ตัวกำหนดยอดตามสูตร — รหัสที่มีในสูตรต้องมียอดตามสูตรทุกแถว
ok('ยอดตามสูตรมาจากตัวเดียวกันทั้งสองหน้า ไม่คำนวณเองในหน้า',
   bodyOf('fillInLine').includes('reqmtOf(') && bodyOf('fillOutLine').includes('reqmtOf(')
   && !/Math\.round\([^)]*usage/.test(bodyOf('expandBom') + bodyOf('expandOut')));
// หน้ารับเข้าไม่มีช่องพิมพ์รหัสแล้ว (เจ้าของสั่งซ่อนทางคีย์เอง 7 ธ.ค. 2026) — เหลือเช็กฝั่งจ่ายออก
ok('แถวที่เติมเพราะเคยรับเข้ากับ PO นี้ และแถวที่พนักงานคีย์รหัสเอง ก็ได้ยอดตามสูตร',
   bodyOf('markReceived').includes('fillInLine(') && bodyOf('addReceivedToOut').includes('fillOutLine(')
   && /@change="fillOutLine\(l\)"/.test(htmlSrc)
   && bodyOf('choosePick').includes('fillInLine('));
ok('P/N ที่ไม่มีสูตร ยอดตามสูตรของบรรทัดที่ค้างบนจอต้องหายตาม ไม่ค้างเลขของ P/N ก่อนหน้า',
   /for \(const l of inLines\.value\) l\.reqmt = reqmtOf\(/.test(bodyOf('expandBom'))
   && /for \(const l of outLines\.value\) l\.reqmt = reqmtOf\(/.test(bodyOf('expandOut')));

// ผู้ตรวจรอบสองของ #79: รอบแรกล้างทุกครั้งที่แตะช่องหัว — คีย์บรรทัดเองแล้วค่อยเติม P/N บรรทัดหายหมด
// เจ้าของเลือก 15 ก.ย. 2026: ล้างเฉพาะตอนเลข PO เปลี่ยน
ok('เปลี่ยนจากเลขหนึ่งไปอีกเลขหนึ่ง = เปลี่ยนใบ', switchedPo('PO-A', 'PO-B'));
ok('เลข PO เดิม (แก้แค่ P/N หรือจำนวนสั่ง) ไม่ใช่เปลี่ยนใบ',
   !switchedPo('PO-A', 'PO-A') && !switchedPo('', '') && !switchedPo(undefined, null));
ok('เว้นวรรค หรือเลข PO ที่มาเป็นตัวเลข ไม่นับว่าเปลี่ยนใบ', !switchedPo(' 9001 ', 9001) && !switchedPo('9001', ' 9001'));
// ผู้ตรวจรอบสาม: คีย์บรรทัดเองก่อนใส่ PO (หรือกด "ไปเบิก" จากหน้าการ์ด) แล้วค่อยพิมพ์ PO บรรทัดหายหมด
// เจ้าของเลือก 16 ก.ย. 2026: ล้างเฉพาะเลขหนึ่ง → อีกเลขหนึ่ง
ok('จากช่องว่างเป็นมีเลข หรือลบเลขทิ้ง ไม่ใช่เปลี่ยนใบ — บรรทัดที่คีย์ก่อนใส่ PO ต้องอยู่',
   !switchedPo('', 'PO-A') && !switchedPo(null, 'PO-A') && !switchedPo('PO-A', '') && !switchedPo('PO-A', '  '));
ok('ลบเลข PO ทิ้งยังจำใบเดิมไว้ — ลบ A แล้วพิมพ์ B ยังนับว่าเปลี่ยนใบ ไม่ปล่อยบรรทัดของ A ค้างใต้หัว B',
   nextShownPo('PO-A', '') === 'PO-A' && switchedPo(nextShownPo('PO-A', ''), 'PO-B')
   && nextShownPo('', ' PO-B ') === 'PO-B' && nextShownPo('PO-A', 'PO-B') === 'PO-B' && nextShownPo(null, undefined) === '');
ok('สองหน้าล้างบรรทัดเฉพาะตอนเปลี่ยนใบ ไม่ใช่ทุกครั้งที่แตะช่องหัว',
   /switchedPo\(inShownPo, inH\.po\)/.test(bodyOf('expandBom'))
   && /switchedPo\(outShownPo, outH\.po\)/.test(bodyOf('expandOut'))
   && /if \(poSwitched\) inLines\.value = \[\]/.test(bodyOf('expandBom'))
   && /if \(poSwitched\) outLines\.value = \[\]/.test(bodyOf('expandOut'))
   && !/if \((inH|outH)\.po \|\| (inH|outH)\.pn\)/.test(appSrc));
ok('จำเลข PO ของรายการบนจอทุกครั้งที่กาง ก่อนแยกทาง — ไม่งั้นทางที่ return ก่อนจะไม่ได้จำ',
   /const poSwitched = switchedPo\(inShownPo, inH\.po\);\s*inShownPo = nextShownPo\(inShownPo, inH\.po\);/.test(bodyOf('expandBom'))
   && /const poSwitched = switchedPo\(outShownPo, outH\.po\);\s*outShownPo = nextShownPo\(outShownPo, outH\.po\);/.test(bodyOf('expandOut')));
// เจ้าของเลือก 15 ก.ย. 2026: ทางสูตรของหน้าจ่ายออกไม่ตั้งยอดเบิก — ช่อง PO เติม P/N กับจำนวนสั่งให้แล้ว
// ถ้ายังตั้งยอดตามสูตร แค่คีย์ PO ก็กดบันทึกทั้งใบได้ · ทาง Kit List ยังตั้งตามที่ Delta จ่ายมา (ยอดจากเอกสาร)
// เจ้าของเลือก 16 ก.ย. 2026: ใบที่มี Kit List ก็ปล่อยยอดเบิกว่างเหมือนทางสูตร
// ยอดที่ Delta จ่ายมาโชว์ในคอลัมน์ของมันเอง — เห็นไว้เทียบได้ แต่ไม่ถูกบันทึกถ้าไม่คีย์
// ⚠️ ต้องตัดเฉพาะเทมเพลตของหน้าจ่ายออกมาเช็ก — หน้ารับเข้ามีคอลัมน์ชื่อเดียวกันอยู่ก่อนแล้ว
//    เช็กทั้งไฟล์จะเขียวทั้งที่คอลัมน์ของหน้าจ่ายออกถูกลบไป (เจอตอนย้อนโค้ดทดสอบเทสเอง)
const outTpl = htmlSrc.slice(htmlSrc.indexOf("tab==='out'"));
ok('หน้าจ่ายออกไม่ตั้งยอดเบิกให้ทุกทาง · โชว์ยอดที่ Delta ส่งมาแทน (หัวคอลัมน์เปลี่ยนจาก "จ่ายมา" · เจ้าของสั่ง 16 พ.ย. 2026 ไม่ให้สับสนกับ "จ่ายแล้ว")',
   !/l\.qty\s*=/.test(bodyOf('expandOut')) && bodyOf('fillOutLine').includes('l.issued = outSentOf(l.code)')
   && outTpl.length > 500 && /<th[^>]*>Delta ส่งมา<\/th>/.test(outTpl) && /l\.issued == null/.test(outTpl));
// เจ้าของสั่ง 22 พ.ย. 2026: ลำดับ ตามสูตร · Delta ส่งมา · จ่ายแล้ว · ยังต้องจ่าย · ซ่อนคอลัมน์คงเหลือไว้ก่อน (ไม่ลบ) · จัดกลาง
{
  const tbl = outTpl.slice(outTpl.indexOf('<table class="out-tbl">'), outTpl.indexOf('</thead>'));
  const at = t => tbl.indexOf('>' + t + '</th>');
  ok('หน้าจ่ายออก: หัวคอลัมน์เรียง ตามสูตร → Delta ส่งมา → จ่ายแล้ว → ยังต้องจ่าย → จ่ายออก',
     tbl.length > 100 && at('ตามสูตร') > 0 && at('ตามสูตร') < at('Delta ส่งมา') && at('Delta ส่งมา') < at('จ่ายแล้ว')
     && at('จ่ายแล้ว') < at('ยังต้องจ่าย') && at('ยังต้องจ่าย') < at('จ่ายออก'));
  const body = outTpl.slice(outTpl.indexOf('<table class="out-tbl">'), outTpl.indexOf('</table>'));
  ok('หน้าจ่ายออก: คอลัมน์คงเหลือซ่อนไว้ (v-if="false" ทั้งหัวและช่อง) ไม่ได้ลบ',
     /<th[^>]*v-if="false"[^>]*>\{\{ outH\.po \? 'คงเหลือ PO' : 'คงเหลือ' \}\}<\/th>/.test(tbl)
     && /<td[^>]*v-if="false"[^>]*>\{\{ outBalOf\(l\) \}\}<\/td>/.test(body)
     && !/<th(?![^>]*v-if="false")[^>]*>[^<]*คงเหลือ/.test(tbl));
  ok('หน้าจ่ายออก: ตั้งแต่คอลัมน์หน่วยจัดกลาง', /table\.out-tbl th:nth-child\(n\+3\),table\.out-tbl td:nth-child\(n\+3\)\{text-align:center\}/.test(htmlSrc));
}
// ผู้ตรวจรอบสาม: บันทึกหรือกด "ล้าง" แล้วจอว่างแต่ยังจำ PO เดิม — คีย์บรรทัดต่อแล้วเปลี่ยน PO บรรทัดหาย
ok('บันทึกหรือกด "ล้าง" แล้วลืมเลข PO เดิม ทั้งสองหน้า',
   /inShownPo = ''/.test(bodyOf('saveIn')) && /outShownPo = ''/.test(bodyOf('saveOut'))
   && /inShownPo = ''/.test(bodyOf('clearIn')) && /outShownPo = ''/.test(bodyOf('clearOut'))
   && /@click="clearIn"/.test(htmlSrc) && /@click="clearOut"/.test(htmlSrc)
   && !/@click="(inLines|outLines)=\[\]/.test(htmlSrc));

/* ⚠️ ชื่อที่ import เข้า app.js ห้ามถูกประกาศซ้ำในไฟล์ — ตัวในไฟล์จะบังตัว import เงียบ ๆ
 *    เจอจริงตอนทำ #79: ตั้งชื่อตัวกรองสูตรว่า bomRowsOfPn ซึ่งซ้ำกับ computed ของหน้าแก้สูตร
 *    เทสอ่านซอร์สทุกข้อข้างบนเขียว แต่เปิดหน้าจ่ายออกแล้วพังด้วย "is not a function"
 *    ข้อนี้คุมทั้งไฟล์ ไม่ใช่แค่ชื่อเดียว */
const importedNames = [...appSrc.matchAll(/import\s*\{([^}]*)\}\s*from/g)]
  .flatMap(m => m[1].split(',').map(x => x.trim().split(/\s+as\s+/).pop()).filter(Boolean));
const shadowed = importedNames.filter(n => new RegExp('(?:const|let|var|function)\\s+' + n + '\\b').test(appSrc));
ok('ชื่อที่ import เข้า app.js ต้องไม่ถูกประกาศซ้ำในไฟล์', importedNames.length > 20 && shadowed.length === 0,
   'ซ้ำ: ' + shadowed.join(', ') + ' · อ่านชื่อได้ ' + importedNames.length);

console.log('\n=== I. ค้นเลข PO จากที่พิมพ์บางส่วน (เจ้าของ 16 ก.ย. 2026) ===');
// เลขสมมติ · เจ้าของสั่งว่ารายการต้องมี "ทุก PO ที่เคยมีประวัติในโปรแกรม"
// TM5269H0031 เป็นตัวล่อ — มี "H003" อยู่กลางเลขแต่ไม่ได้ลงท้าย และวันที่ใหม่กว่า
// ถ้าไม่ให้คะแนนท้ายเลขสูงกว่า ตัวล่อจะขึ้นก่อนใบที่พนักงานตั้งใจพิมพ์
// ⚠️ ตั้งแต่ 17 ก.ย. 2026 ประวัติ PO กรองตามนิติบุคคลแล้ว — เลขชุดนี้เดาได้เป็น TUE-H ทั้งหมด
// จึงต้องเรียกด้วย TUE-H ไม่ใช่ NSE ไม่งั้นทุกใบถูกกรองทิ้งและเคสในหมวดนี้ไม่ได้ทดสอบอะไรเลย
const hPos = [{ po: 'TM5269H001', pn: '2873100001', date: '2026-09-10' },
              { po: 'TM5269H0031', pn: '2873100031', date: '2026-09-16' }];
const hKits = [{ po: 'TM5269H002', pn: '2873100002', date: '2026-09-12', code: 'C1', src: 'kit' }];
const hEntries = [
  { entity: 'TUE-H', kind: 'receive', doc_ref: 'TM5269H003', part_no: '2873100003', at: '2026-09-14T02:00:00.000Z' },
  { entity: 'TUE-H', kind: 'issue', doc_ref: 'TM5269H001', at: '2026-09-15T02:00:00.000Z' },
  { entity: 'OTHER', kind: 'receive', doc_ref: 'TM9999X999', at: '2026-09-15T02:00:00.000Z' },
  { entity: 'TUE-H', kind: 'receive', doc_ref: 'TM5269H004', at: '2026-09-15T02:00:00.000Z', voided: true },
  // แถวที่ช่องนิติบุคคลว่าง — ด่านที่กันต้องเป็น "ยังไม่เลือกนิติบุคคล = ไม่แตะสมุด"
  // ไม่ใช่การเทียบค่าที่บังเอิญไม่ตรง (poHistory ตั้งค่าเริ่มต้น entity = '' แถวนี้จึงเท่ากันพอดีถ้าด่านหาย)
  { entity: '', kind: 'receive', doc_ref: 'TM5269H404', at: '2026-09-15T03:00:00.000Z' }
];
const hShorts = [{ entity: 'TUE-H', po: 'TM5269H005', part_no: '2873100005', date: '2026-09-13' },
                 // A3 — ของขาดเป็นของรายนิติบุคคลเหมือนสมุด ใบของบริษัทอื่นห้ามโผล่ในกล่องค้น
                 // ตั้งวันที่ให้ใหม่ที่สุดในชุดโดยตั้งใจ ถ้าด่านกรองหายไปวันหลัง ใบนี้จะเด้งขึ้นบนสุด
                 // ทำให้เคส "รวมทุกที่มา" (hist.length) และ "ใบที่ใช้ล่าสุดอยู่บนสุด" แดงตามไปด้วยอีกชั้น
                 { entity: 'OTHER', po: 'ZZ9999X999', part_no: '2873109999', date: '2026-09-20' }];
const hist = poHistory({ pos: hPos, kits: hKits, entries: hEntries, shorts: hShorts, entity: 'TUE-H' });
const hPoList = hist.map(r => r.po);
ok('รวมทุกที่มา — ไฟล์ PO · Kit List · ใบที่เคยคีย์ · ของขาด',
   ['TM5269H001', 'TM5269H002', 'TM5269H003', 'TM5269H005'].every(p => hPoList.includes(p))
   && hist.length === 5, hPoList.join(','));
ok('ใบเดียวกันจากหลายที่มา รวมเป็นแถวเดียว · ที่มาเป็นเอกสาร สถานะแยกช่อง (เจ้าของ 17 พ.ย. 2026)',
   hPoList.filter(p => p === 'TM5269H001').length === 1
   && hist.find(r => r.po === 'TM5269H001').from.join(',') === 'ไฟล์ PO'
   && hist.find(r => r.po === 'TM5269H001').status.join(',') === 'เคยจ่าย');
ok('เคยรับเข้าอย่างเดียว = อยู่ในรายการแต่ไม่มีป้าย "เคยจ่าย" (เจ้าของเลือก)',
   hist.find(r => r.po === 'TM5269H003').status.length === 0
   && hist.find(r => r.po === 'TM5269H003').from.length === 0);
ok('ของขาดอยู่ในช่องสถานะ ไม่ใช่ที่มา',
   hist.find(r => r.po === 'TM5269H005').status.join(',') === 'ของขาด'
   && hist.find(r => r.po === 'TM5269H005').from.length === 0);
ok('ไม่มีป้าย "เคยคีย์" เหลือแล้ว', !hist.some(r => [...r.from, ...r.status].includes('เคยคีย์')));
ok('ใบที่ใช้ล่าสุดอยู่บนสุด', hPoList[0] === 'TM5269H0031', hPoList.join(','));
ok('เก็บ P/N ไว้ให้ดูก่อนเลือก', hist.find(r => r.po === 'TM5269H003').pn === '2873100003');
// A3 — สมุดกับของขาดเป็นของรายนิติบุคคล ห้ามข้ามกัน
ok('ใบของนิติบุคคลอื่นไม่ปนเข้ามา (A3)', !hPoList.includes('TM9999X999'));
ok('ของขาดของนิติบุคคลอื่นไม่ปนเข้ามา (A3)', !hPoList.includes('ZZ9999X999'), hPoList.join(','));
ok('รายการที่ยกเลิกแล้วไม่นับ (B1)', !hPoList.includes('TM5269H004'));
ok('ใบที่ไม่ได้ระบุนิติบุคคลในสมุด ก็ไม่ขึ้นให้นิติบุคคลที่เลือกอยู่ (A3)', !hPoList.includes('TM5269H404'));
ok('ยังไม่ได้เลือกนิติบุคคล = เอาเฉพาะเอกสารกลาง ไม่แตะสมุด (A3)',
   poHistory({ pos: hPos, kits: hKits, entries: hEntries, shorts: hShorts }).map(r => r.po).join(',')
   === 'TM5269H0031,TM5269H002,TM5269H001');
// ผู้ตรวจ #82 รอบสาม: core/count.js เขียน session.id ลง doc_ref — เลขใบนับจึงโผล่เป็น "เลข PO" และได้วันที่ล่าสุด
// ผูกกับ makeSession/postCount ตัวจริง ไม่ปั้น object เอง เพื่อให้เทสยังจับได้ถ้าวันหลัง count.js เปลี่ยนรูปแบบ id
const cs = makeSession({ entity: 'NSE', name: 'นับปลายเดือน', person: 'สมชาย' });
const countEntries = postCount(cs, [{ code: '2873100001', kind: 'adjust', counted: 5, book: 7, delta: -2 }], {});
ok('เลขใบนับของไม่โผล่ในประวัติ PO',
   countEntries.length === 1 && countEntries[0].doc_ref === cs.id
   && poHistory({ entity: 'NSE', entries: countEntries }).length === 0,
   poHistory({ entity: 'NSE', entries: countEntries }).map(r => r.po).join(','));
// และต้องไม่ตัดรายการปกติทิ้งไปด้วย — ใบที่ doc_kind ว่างหรือเป็น 'po' ยังต้องอยู่
ok('รายการที่ doc_kind ว่างหรือเป็น po ยังนับเป็นประวัติเหมือนเดิม',
   poHistory({ entity: 'NSE', entries: [
     { entity: 'NSE', doc_kind: 'po', doc_ref: 'TM5269H008', at: '2026-09-15T02:00:00.000Z' },
     { entity: 'NSE', doc_ref: 'TM5269H009', at: '2026-09-15T02:00:00.000Z' },
     ...countEntries
   ] }).map(r => r.po).sort().join(',') === 'TM5269H008,TM5269H009');

ok('ไม่มีข้อมูลเลยก็ไม่พัง', poHistory().length === 0 && poHistory({ pos: null, kits: null }).length === 0);
ok('เลข PO ว่างไม่ถูกนับเป็นใบ', poHistory({ pos: [{ po: '   ' }, { po: null }] }).length === 0);
// ผู้ตรวจ #82 รอบสี่: สองพฤติกรรมนี้โค้ดตั้งใจทำ แต่ย้อนโค้ดออกแล้วเทสยังเขียว — ช่องว่างของเทส
// Kit List ใบเดียวแตกเป็นหลายบรรทัดเป็นเรื่องปกติของจริง ป้ายที่มาจึงต้องไม่ซ้ำ และวันที่ต้องเป็นวันล่าสุด
const dupRow = poHistory({ kits: [
  { po: 'TM-DUP-01', pn: 'PN-DUP', date: '2026-09-10', code: 'C1' },
  { po: 'TM-DUP-01', pn: 'PN-DUP', date: '2026-09-14', code: 'C2' },
  { po: 'TM-DUP-01', pn: 'PN-DUP', date: '2026-09-12', code: 'C3' }
] })[0];
ok('ใบเดียวที่มาจากที่มาเดียวกันหลายบรรทัด — ป้ายที่มาต้องไม่ซ้ำ',
   dupRow.from.join(',') === 'Kit List', dupRow.from.join(','));
ok('เก็บวันล่าสุดของใบนั้น ไม่ใช่วันแรกที่เจอ', dupRow.date === '2026-09-14', dupRow.date);

// ผู้ตรวจ #82 ทัก: at ของสมุดเป็น UTC — slice(0,10) เอาเองทำให้ใบที่คีย์กะเช้า (เข้างานตีห้า) กลายเป็นเมื่อวาน
// ⚠️ ต้องปักโซนเวลาไว้ที่ไทยชั่วคราว เพราะเครื่องที่รันเทสบน GitHub Actions อยู่โซน UTC พอดี
//    ซึ่งไม่มีส่วนต่างให้เลื่อน วิธีผิดจะดูเหมือนถูกและจับอาการไม่ได้เลย (เหมือนที่ v2-export ชี้ไว้)
const tzBefore = process.env.TZ;
process.env.TZ = 'Asia/Bangkok';
const dawnHist = poHistory({
  entity: 'NSE',
  entries: [
    // ตีห้าของวันที่ 17 ตามเวลาไทย = 2026-09-16T22:00Z
    { entity: 'NSE', doc_ref: 'TM5269H006', part_no: '2873100006',
      at: atFrom('2026-09-17', new Date(2026, 8, 17, 5, 0, 0)) },
    // เมื่อวานตอนเย็น — ใบนี้ต้องอยู่ล่างกว่า
    { entity: 'NSE', doc_ref: 'TM5269H007', part_no: '2873100007',
      at: atFrom('2026-09-16', new Date(2026, 8, 16, 20, 0, 0)) }
  ]
});
if (tzBefore === undefined) delete process.env.TZ; else process.env.TZ = tzBefore;
ok('ใบที่คีย์กะเช้าตีห้า ได้วันที่ตามเวลาไทย ไม่เลื่อนไปเมื่อวาน',
   dawnHist.find(r => r.po === 'TM5269H006').date === '2026-09-17',
   dawnHist.map(r => r.po + '=' + r.date).join(' · '));
ok('ใบที่เพิ่งคีย์เมื่อเช้าอยู่บนสุด ไม่ถูกใบเมื่อวานเย็นแซง',
   dawnHist.map(r => r.po).join(',') === 'TM5269H006,TM5269H007',
   dawnHist.map(r => r.po + '=' + r.date).join(' · '));

ok('พิมพ์ 4 ตัวท้าย เจอใบนั้นเป็นอันดับแรก แม้มีใบอื่นที่มีเลขชุดนี้อยู่กลางเลขและใหม่กว่า',
   searchPos(hist, 'H003')[0].po === 'TM5269H003', searchPos(hist, 'H003').map(r => r.po).join(','));
ok('พิมพ์เลขเต็มได้ใบนั้นตรง ๆ', searchPos(hist, 'tm5269h002')[0].po === 'TM5269H002');
ok('พิมพ์ต้นเลขก็เจอครบทุกใบ', searchPos(hist, 'TM5269').length === 5, String(searchPos(hist, 'TM5269').length));
ok('ค้นด้วย P/N ก็ได้', searchPos(hist, '2873100005')[0].po === 'TM5269H005');
ok('ไม่ได้พิมพ์อะไร = ได้ทั้งหมด เรียงใบล่าสุดก่อน', searchPos(hist, '')[0].po === 'TM5269H0031');
ok('ไม่เจอ = ว่าง ไม่ใช่ทั้งหมด', searchPos(hist, 'ZZZZ').length === 0);
ok('จำกัดจำนวนที่แสดงได้', searchPos(hist, '', { limit: 2 }).length === 2);
ok('รายการว่างหรือไม่ได้ส่งมา ก็ไม่พัง', searchPos([], 'x').length === 0 && searchPos(null, 'x').length === 0);
// ผู้ตรวจ #82 ทัก: คะแนนเสมอกันแล้วตัดสินด้วยอะไร ยังไม่มีเทสล็อกไว้ ใครมาแก้ลำดับทีหลังจะไม่มีอะไรเตือน
const tie = [{ po: 'AA-1234', date: '2026-09-10' }, { po: 'CC-1234', date: '2026-09-15' },
             { po: 'BB-1234', date: '2026-09-15' }];
ok('ลงท้ายเหมือนกันหลายใบ — ใบที่ใช้ล่าสุดขึ้นก่อน วันเดียวกันเรียงตามเลข',
   searchPos(tie, '1234').map(r => r.po).join(',') === 'BB-1234,CC-1234,AA-1234',
   searchPos(tie, '1234').map(r => r.po).join(','));

// ต่อสายบนจอ — ปุ่มค้นอยู่ข้างช่อง PO ทั้งสองหน้า และเลือกแล้วต้องเดินเส้นทางเดิมของหน้านั้น
ok('ปุ่มค้นเลข PO อยู่ทั้งหน้ารับเข้าและหน้าจ่ายออก',
   /@click="openPoPick\('in'\)"/.test(htmlSrc) && /@click="openPoPick\('out'\)"/.test(htmlSrc));
ok('กล่องค้นใช้ poPickResults และกดเลือกแล้วเรียก choosePo',
   /v-for="r in poPickResults"/.test(htmlSrc) && /@click="choosePo\(r\)"/.test(htmlSrc));
// เจ้าของ 17 พ.ย. 2026 ขอ "สองคอลัมน์บนจอ" — ตรวจเทมเพลตด้วย ไม่ใช่แค่ค่าที่ poHistory คืน (ผู้ตรวจ #174 ข้อ 1)
ok('ตารางค้น PO มีสองช่อง ที่มา กับ สถานะ',
   /<th[^>]*>ที่มา<\/th><th>สถานะ<\/th>/.test(htmlSrc)
   && /v-for="f in r\.from"/.test(htmlSrc) && /v-for="f in r\.status"/.test(htmlSrc));
ok('เลือกใบแล้วเดินเส้นทางเดิมของแต่ละหน้า (เติม P/N · กางรายการ)',
   bodyOf('choosePo').includes('pickPo()') && bodyOf('choosePo').includes('pickOutPo()'));
ok('รายการเลข PO มาจาก poHistory ที่ส่งนิติบุคคลที่เลือกอยู่ไปด้วย (A3)',
   /poHistory\(\{[\s\S]*entity: entity\.value/.test(appSrc));
// เจ้าของเลือก 17 ก.ย. 2026 หลังผู้ตรวจ #82 ทัก
ok('เปิดกล่องค้นแล้วเคอร์เซอร์อยู่ในช่องพิมพ์เลย ทั้งกล่องค้น PO และกล่องค้นรหัสวัตถุดิบ',
   bodyOf('openPoPick').includes('focusSoon(poPickInput)') && bodyOf('openPick').includes('focusSoon(pickInput)')
   && /ref="poPickInput"/.test(htmlSrc) && /ref="pickInput"/.test(htmlSrc)
   && /\.focus\(\)/.test(appSrc));
ok('ปุ่มค้นเลข PO ไม่กินจังหวะ Tab — กดจากช่อง PO ไป P/N ทีเดียวเหมือนเดิม',
   (htmlSrc.match(/tabindex="-1" title="ค้นจากเลขบางส่วน"/g) || []).length === 2,
   String((htmlSrc.match(/tabindex="-1" title="ค้นจากเลขบางส่วน"/g) || []).length));

console.log('\n=== J. รายการ PO บนหน้าข้อมูลตั้งต้น (เจ้าของ 17 ก.ย. 2026) ===');
// เดิมตัดเหลือ 40 แถวแรกและไม่มีช่องค้น · ของเมื่อวานหลุดจอตั้งแต่ PO เข้ามาวันละหลายสิบใบ
const manyPos = Array.from({ length: 120 }, (_, i) => ({
  id: 'P' + i, po: 'TM52' + String(i).padStart(4, '0'), pn: 'PN' + i,
  date: '2026-09-' + String((i % 28) + 1).padStart(2, '0')
}));
const allRows = searchPos(manyPos, '', { limit: Infinity });
ok('ไม่พิมพ์อะไร = ได้ครบทุกใบที่นำเข้ามา ไม่ถูกตัดที่ 40', allRows.length === 120, String(allRows.length));
ok('ใบล่าสุดอยู่บนสุด', allRows[0].date === '2026-09-28', allRows[0].date);
ok('พิมพ์บางส่วนแล้วเหลือเฉพาะใบที่ตรง', searchPos(manyPos, '0007', { limit: Infinity }).length === 1);
// 17 ก.ย. 2026 เปลี่ยนจาก pos.value เป็น posVisible.value (กรองนิติบุคคลก่อน) — ข้อห้ามเรื่องตัดแถวยังเหมือนเดิม
ok('หน้ารายการ PO ดึงข้อมูลผ่าน searchPos และไม่ตัดจำนวนแถวอีก',
   /const poRows = computed\(\(\) => searchPos\(\w+\.value, poQ\.value, \{ limit: Infinity \}\)\)/.test(appSrc)
   && !/slice\(0, 40\)/.test(appSrc) && /v-model\.trim="poQ"/.test(htmlSrc));
ok('ตารางมีคอลัมน์ลำดับเป็นคอลัมน์แรก และนับตามลำดับที่แสดงจริง',
   /<thead><tr><th[^>]*>ลำดับ<\/th>/.test(htmlSrc) && /v-for="\(p,i\) in poDraw"/.test(htmlSrc)
   && /\{\{ i \+ 1 \}\}/.test(htmlSrc));
// ⚠️ ตารางนี้แสดงครบทุกใบแล้ว ถ้าเทมเพลตไล่ kits ทั้งตารางในทุกแถว จะกลายเป็นงานคูณกันสองตาราง
ok('นับ Kit List ต่อ PO ไว้ล่วงหน้า ไม่ไล่ทั้งตารางในทุกแถว',
   /const kitCountByPo = computed/.test(appSrc) && /kitCountByPo\.get\(p\.po\)/.test(htmlSrc)
   && !/kits\.filter\(k => k\.po===p\.po/.test(htmlSrc) && !/kits\.some\(k => k\.po===p\.po/.test(htmlSrc));

console.log('\n=== K. แยกรายการ PO ตามนิติบุคคล (เจ้าของ 17 · 19 ก.ย. 2026) ===');
// เอกสารของ Delta ไม่มีช่องนิติบุคคลรายแถว — ดูจากรูปแบบเลขที่ PO อย่างเดียว
// ⚠️ ห้ามดูคอลัมน์ผู้รับเหมา (ช่อง sub) เจ้าของยืนยัน 19 ก.ย. 2026 ว่ากรอกมาไม่ตรงเป็นบางใบ
const eKnown = ['TUE-H', 'TUE-U'];
const ePos = [
  { id: 'e1', po: 'TM5269H001', pn: 'P1', date: '2026-09-10', sub: 'NSE' },  // sub โกหก ต้องไม่เชื่อ
  { id: 'e2', po: 'TM5269U002', pn: 'P2', date: '2026-09-11' },
  { id: 'e3', po: 'XX-999',     pn: 'P3', date: '2026-09-12' },              // เลขบอกไม่ได้
  { id: 'e4', po: 'TM5269A004', pn: 'P4', date: '2026-09-13' }               // TUE-A ยังไม่มีในทะเบียน
];
const eKits = [{ id: 'ek1', po: 'TM5269U002', pn: 'P2', date: '2026-09-11', code: 'C1', src: '' }];
const hH = poHistory({ pos: ePos, kits: eKits, entity: 'TUE-H', known: eKnown });
const hHPo = hH.map(r => r.po);
ok('ใบของนิติบุคคลอื่นไม่ขึ้นในประวัติ PO', !hHPo.includes('TM5269U002'), hHPo.join(','));
ok('ใบของนิติบุคคลที่เลือกอยู่ขึ้นปกติ', hHPo.includes('TM5269H001'));
ok('คอลัมน์ผู้รับเหมาในไฟล์ไม่มีผล — ใบที่ sub เขียนผิดยังอยู่กับเจ้าของตามเลข PO',
   hHPo.includes('TM5269H001')
   && !poHistory({ pos: ePos, kits: eKits, entity: 'NSE', known: ['NSE', 'TUE-H'] }).map(r => r.po).includes('TM5269H001'));
ok('ใบที่เลขบอกไม่ได้ ขึ้นทุกนิติบุคคล (เจ้าของเลือกให้เห็นไว้ ไม่ใช่ซ่อน)', hHPo.includes('XX-999'));
ok('ใบของรหัสที่ยังไม่มีในทะเบียน ขึ้นทุกนิติบุคคล — ไม่งั้นไม่เหลือใครที่เห็นมันเลย',
   hHPo.includes('TM5269A004'), hHPo.join(','));
ok('Kit List ของใบที่ไม่ใช่ของนิติบุคคลนี้ ก็ไม่ขึ้น', !hH.some(r => r.from.includes('Kit List')));
const hUPo = poHistory({ pos: ePos, kits: eKits, entity: 'TUE-U', known: eKnown }).map(r => r.po);
ok('สลับนิติบุคคลแล้วเห็นใบของตัวเอง',
   hUPo.includes('TM5269U002') && !hUPo.includes('TM5269H001'), hUPo.join(','));
ok('ยังไม่เลือกนิติบุคคล = เห็นทุกใบเหมือนเดิม (เอกสารกลาง)',
   poHistory({ pos: ePos, kits: eKits, known: eKnown }).length === 4);
ok('ไม่ส่งทะเบียนมา = กรองตามเลข PO เหมือนเดิม ไม่ใช่เปิดให้เห็นหมด',
   !poHistory({ pos: ePos, kits: eKits, entity: 'TUE-H' }).map(r => r.po).includes('TM5269U002'));

// อ่านซอร์ส — หน้าจอต้องกรองก่อนค้น และต้องบอกว่าซ่อนไปกี่ใบ ไม่ให้หายเงียบ
ok('หน้ารายการ PO กรองตามนิติบุคคลก่อนค้น',
   /searchPos\(posVisible\.value/.test(appSrc)
   && /pos\.value\.filter\(p => poVisibleTo\(poOwnerOfRow\(p\), entity\.value\)\)/.test(appSrc));
ok('หน้าจอดูจากเลข PO ไม่ใช่คอลัมน์ผู้รับเหมา',
   /poOwnerOf\(p && p\.po, \{ known: entCodes\.value \}\)/.test(appSrc));
ok('ส่งทะเบียนนิติบุคคลเข้าไปด้วย ไม่งั้นรหัสที่ยังไม่มีในทะเบียนจะโดนซ่อน',
   /known: entCodes\.value \}\)\);/.test(appSrc));
ok('บอกจำนวนใบที่ซ่อน และป้ายใบที่ตัดสินไม่ได้',
   /poHidden/.test(htmlSrc) && /เลข PO บอกไม่ได้/.test(htmlSrc));
ok('เตือนเรื่องรหัสที่ยังไม่มีในทะเบียน',
   htmlSrc.includes('v-if="poOffRegistry.length"') && /poOffRegistry = computed/.test(appSrc));
ok('ตัวนับหน้าแรกนับเฉพาะใบของนิติบุคคลที่เลือกอยู่',
   /posVisible\.value\.filter\(p => p\.date === homeToday\.value\)/.test(appSrc)
   && /poVisibleTo\(ownerOfPoNo\(k\.po\), entity\.value\)/.test(appSrc));


console.log('\n=== L. รอบที่ Delta ตัดจากยอด over แทนการส่งของ (เจ้าของ 22 ก.ย. 2026) ===');
// คอลัมน์ Material Document No. เขียนว่า Return = ของไม่ได้มาใหม่ ตัดจากยอดเกินที่ค้างอยู่ที่เรา
// ไฟล์จริงรอบ ก.ย. 2026 เป็นแถวแบบนี้เกินครึ่งใบ อ่านรวมไปกับของที่มาจริงเมื่อไหร่ ยอดเข้าคลังซ้ำทันที
const headR = ['ITEM', 'PO NO.', 'GROUP', 'MODEL', "ORDER Q'TY", 'MATERIAL',
               'DESCRIPTION', "REQ Q'TY", '541 QTY', 'MATERIAL DOCUMENT NO.', 'REMARK'];
const ret = parseKitChem({ sheets: [
  { name: 'H', hidden: false, aoa: [
    ['osc', 'Documet Issue Date   :'],          // ของจริงเว้นว่าง ไม่มีวันที่มาให้สักช่อง
    ['       Date   : ', 'Location  : 0014'],
    headR,
    [1, 'TM9269H001', 'H', 'PN9001', 1000, 9000000001, 'GLUE', 0.5, 0.5, '', ''],
    [2, 'TM9269H002', 'H', 'PN9002', 500, 9000000001, 'GLUE', 0.25, 0.25, '', ''],
    [null, null, null, null, null, null, null, null, 0.75, null, null],
    [3, 'TM9269H003', 'H', 'PN9003', 200, 9000000002, 'INK', 0.1, 0.1, 'Return ', '']
  ] },
  { name: 'U', hidden: false, aoa: [
    headR,
    [1, 'TM9269U001', 'U', 'PN9004', 100, 9000000003, 'TUBE', 1, 1, '', ''],
    [2, 'TM9269U001', 'U', 'PN9004', 100, 9000000003, 'TUBE', 2, 2, 'Return', '']
  ] }
] }, { fallbackDate: '2026-09-22' });

// ช่อง Location เป็นรหัสที่เก็บฝั่ง Delta ทุกไฟล์เลขเดียวกัน — ไม่ใช่เลขที่เอกสาร (เจ้าของ 22 ก.ย. 2026)
ok('อ่านรหัส location จากหัวเอกสารได้', ret.location === '0014', ret.location);
ok('ไฟล์ไม่มีวันที่ ใช้วันที่ที่ส่งเข้าไปแทน ไม่ใช่เดาเอง',
   ret.docDate === '' && ret.rows.every(r => r.date === '2026-09-22'),
   JSON.stringify(ret.docDate) + ' / ' + ret.rows[0].date);
ok('แยกแถวที่ตัดจากยอด over ออกจากของที่มาจริง',
   ret.rows.filter(r => r.fromOver).length === 2 && ret.rows.filter(r => !r.fromOver).length === 3,
   JSON.stringify(ret.rows.map(r => r.po + ':' + r.fromOver)));
ok('เว้นวรรคท้ายคำว่า Return ไม่ทำให้หลุด',
   ret.rows.find(r => r.po === 'TM9269H003').fromOver === true);
// ⚠️ PO เดียวรหัสเดียวมาได้ทั้งสองแบบในรอบเดียว ถ้าใช้กุญแจเดียวกันยอดจะบวกกันมั่ว
const both = ret.rows.filter(r => r.po === 'TM9269U001');
ok('PO+รหัสเดียวกันที่มาทั้งสองแบบ ต้องไม่ถูกรวมเป็นแถวเดียว',
   both.length === 2 && both.find(r => !r.fromOver).issue === 1
   && both.find(r => r.fromOver).issue === 2,
   JSON.stringify(both.map(r => r.issue + ':' + r.fromOver)));
ok('id ของสองแถวนั้นไม่ชนกัน', both[0].id !== both[1].id, both.map(r => r.id).join(' / '));
ok('ไฟล์เก่าที่ไม่มีคอลัมน์นั้น ทุกแถวยังเป็นของที่มาจริงเหมือนเดิม',
   chem.rows.length > 0 && chem.rows.every(r => r.fromOver === false));
// ⚠️ ป้ายที่มาต้องต่างกัน ไม่ใช่แค่ธง fromOver — ธงไม่ใช่คอลัมน์ที่ซิงค์
// เครื่องที่รับข้อมูลมาทางชีตจึงแยกสองอย่างนี้ได้จากป้ายที่มาเท่านั้น
ok('แถวที่ตัดจากยอด over ได้ป้ายที่มาเป็น chemover',
   ret.rows.filter(r => r.src === 'chemover').length === 2
   && ret.rows.filter(r => r.src === 'chem').length === 3,
   JSON.stringify(ret.rows.map(r => r.src)));
ok('ตัวช่วยกลางรู้จักทั้งสองป้าย',
   isChemKit({ src: 'chem' }) && isChemKit({ src: 'chemover' })
   && !isChemKit({ src: '' }) && !isChemKit(null));
ok('ทั้งสองป้ายต้องไม่โผล่ในหน้าคีย์รับเข้าปกติ',
   kitsOfPo([{ po: 'PO-9001', src: 'chem' }, { po: 'PO-9001', src: 'chemover' },
             { po: 'PO-9001', src: '' }], 'PO-9001').length === 1);
// ⚠️ ตัวนับ "Kit List N บรรทัด" บนหัวการ์ด ต้องนับชุดเดียวกับคอลัมน์ Kit List ในตารางเดียวกัน
// (kitCountByPo กรอง isChemKit อยู่แล้ว) ไม่งั้นหัวการ์ดเด้งขึ้นตามแถว chemover
// ทั้งที่ทุกแถวในตารางยังขึ้นว่า "ยังไม่มี" — ตัวเลขสองที่ขัดกันเอง
ok('ตัวนับ Kit List บนหัวการ์ดไม่นับแถวตระกูล chem',
   /kits\.value\.filter\(k => !isChemKit\(k\) && poVisibleTo\(ownerOfPoNo\(k\.po\), entity\.value\)\)/.test(appSrc));
// ⚠️ เก็บลงเครื่องไม่สำเร็จแล้วบอกผ่าน flash อย่างเดียว = เงียบสนิท — toast มีตัวเดียวและถูกทับ
// ด้วย "อ่านไฟล์แล้ว …" ที่บรรทัดล่าง (ไม่มี await คั่น) เหลือแต่ "เก็บไว้ 0 แถว" ซึ่งแยกไม่ออก
// จาก "นำไฟล์เดิมเข้าซ้ำ" แล้วแท็บ over รอคืนจะบอกว่า "ตรง" ทั้งที่ยังไม่ได้เทียบ (ผู้ตรวจ #101)
const wkFileSrc = bodyOf('onWkFile');
const iNoDocMsg = wkFileSrc.indexOf('parsed.noDocCol.length');
const iOverErr = wkFileSrc.indexOf('if (overErr) {');
ok('เก็บใบแจ้งตัดยอด over ไม่สำเร็จ ต้องค้างบนจอที่ wkMsg โทน bad ไม่ใช่ฝากไว้กับ toast',
   iOverErr > 0 && /if \(overErr\) \{\s*wkTone\.value = 'bad';\s*wkMsg\.value \+=/.test(wkFileSrc));
ok('catch ของการเก็บลงเครื่องไม่เรียก flash ตรง ๆ แต่จำข้อความไว้ก่อน',
   /catch \(err\) \{ overErr = err\.message; \}/.test(wkFileSrc));
ok('ข้อความนั้นต้องอยู่หลังบล็อก noDocCol โทน bad จึงไม่ถูกลดเป็น warn',
   iNoDocMsg > 0 && iOverErr > iNoDocMsg);
ok('toast ปิดท้ายต้องไม่ขึ้นเขียวว่ากดบันทึกได้เลย ทั้งที่เก็บไม่สำเร็จ',
   /flash\(overErr\s*\?/.test(wkFileSrc) && /!!overErr\)/.test(wkFileSrc));
// ⚠️ ไม่มีคอลัมน์ = แยกแถวที่ตัดจากยอด over ไม่ได้เลย ต้องบอก ไม่ใช่เงียบ (ผู้ตรวจ #97)
ok('บอกชื่อชีตที่ไม่มีคอลัมน์ Material Document No.',
   chem.noDocCol.join(',') === 'H,U', JSON.stringify(chem.noDocCol));
ok('ชีตที่มีคอลัมน์ครบ ไม่ถูกฟ้อง', ret.noDocCol.length === 0, JSON.stringify(ret.noDocCol));
ok('นับจำนวนแถวที่ตัดจากยอด over ไว้รายบล็อก',
   ret.blocks.some(b => b.overLines > 0), JSON.stringify(ret.blocks.map(b => b.code + ':' + b.overLines)));

// เลขที่เอกสารอาจอยู่เซลล์ถัดไป เพราะหัวเอกสารเป็นช่อง merge ที่ขยับได้
const locNext = parseKitChem({ sheets: [
  { name: 'H', hidden: false, aoa: [
    ['Location  :', '0021'],
    headR,
    [1, 'TM9269H001', 'H', 'PN9001', 100, 9000000001, 'GLUE', 1, 1, '', '']
  ] }
] });
ok('รหัส location อยู่เซลล์ถัดไปก็อ่านได้', locNext.location === '0021', locNext.location);


console.log('\n=== M. ไฟล์กลุ่มจ่ายรวมเหลือทางเดียว (เจ้าของ 22 ก.ย. 2026) ===');
// เคยมีสองทาง — นำเข้าที่หน้า PO / Kit List แล้วกดปุ่มดึง กับเลือกไฟล์ที่แท็บรับเข้ารวม
// สองทางตอบไม่เหมือนกันเรื่องแถวที่ Delta ตัดจากยอด over เจ้าของจึงสั่งปิดทางเดิม
ok('ไม่เหลือปุ่มดึงจาก Kit List ในโค้ดแล้ว',
   !/wkFromKit|chemDates|wkPickDate/.test(appSrc) && !/wkFromKit|chemDates/.test(htmlSrc));
ok('หน้า PO / Kit List ไม่รับไฟล์กลุ่มจ่ายรวม แล้วบอกทางไปแท็บที่ถูก',
   /p\.kind === 'chem'/.test(appSrc) && /impChem/.test(appSrc) && /impChem/.test(htmlSrc));
// ⚠️ ข้อนี้สำคัญที่สุดในหมวดนี้ — ลองกับไฟล์จริงแล้ว ถ้าไม่เดาชนิดนี้ให้
// ไฟล์กลุ่มจ่ายรวมจะตกไปเข้าตัวอ่าน Kit List (22-H) แล้ว "อ่านได้" หน้าตาปกติ
// โดยเอาเลขผู้ขายมาเป็นรหัสวัตถุดิบทุกแถว ยอดหลักหมื่นล้าน — พังเงียบสนิท
ok('ตัวคัดไฟล์ยังเดาชนิดกลุ่มจ่ายรวมอยู่ ห้ามลบทิ้ง',
   /parseKitChem\(chemBook\)/.test(appSrc) && /kind: 'chem'/.test(appSrc));
ok('ข้อความบนหน้านำเข้าบอกว่ารับสองแบบ ไม่ใช่สามแบบ',
   /รับสองแบบ/.test(htmlSrc) && !/รับได้ทั้งสามแบบ/.test(htmlSrc));
// ของเก่าที่เคยนำเข้าไว้ยังต้องไม่โผล่ในหน้าคีย์รับเข้าปกติเหมือนเดิม
ok('แถวกลุ่มจ่ายรวมที่เก็บไว้แล้ว ยังถูกกันออกจากหน้ารับเข้าปกติ',
   kitsOfPo([{ po: 'PO-9001', src: 'chem' }, { po: 'PO-9001', src: '' }], 'PO-9001').length === 1);


console.log('\n=== N. กางไฟล์ Kit List ทั้งใบลงหน้ารับเข้า (Delta สั่ง 23 ก.ย. 2026) ===');
// Delta เข้าตรวจแล้วสั่งให้เลิกคีย์มือ เปลี่ยนเป็นดึงจากไฟล์ — ไฟล์ใบเดียวมีหลาย PO
const kitRows = [
  { po: 'TM9269H001', pn: 'PN1', code: 9000000001, desc: 'GLUE', unit: 'KGM', issue: 1.5, date: '2026-09-23' },
  { po: 'TM9269H001', pn: 'PN1', code: 9000000002, desc: 'TUBE', unit: 'MTR', issue: 2,   date: '2026-09-23' },
  { po: 'TM9269H002', pn: 'PN2', code: 9000000001, desc: 'GLUE', unit: 'KGM', issue: 0.5, date: '2026-09-23' },
  { po: 'TM9269H003', pn: 'PN3', code: 9000000003, desc: 'INK',  unit: 'PCE', issue: null, date: '2026-09-23' }
];
const kp = kitReceivePlan(kitRows, { poList: [{ po: 'TM9269H001' }, { po: 'TM9269H002' }] });

ok('จัดกลุ่มตาม PO ให้', kp.groups.length === 3 && kp.groups[0].lines.length === 2,
   JSON.stringify(kp.groups.map(g => g.po + ':' + g.lines.length)));
ok('กางครบทุกบรรทัดของไฟล์', kp.lines.length === 4, String(kp.lines.length));
ok('เรียงตามลำดับที่อยู่ในไฟล์ ไม่สลับให้', kp.pos.join(',') === 'TM9269H001,TM9269H002,TM9269H003');
ok('เก็บ P/N ของแต่ละ PO ไว้ด้วย', kp.groups[0].pn === 'PN1' && kp.groups[2].pn === 'PN3');
// ยอดรับจริงตั้งจากไฟล์ แก้ทับได้ (เจ้าของเคาะ 23 ก.ย. 2026 หลัง Delta เข้าตรวจ)
ok('ตั้งยอดรับจริงให้เท่ากับที่ Delta จ่ายมา',
   kp.lines[0].qty === 1.5 && kp.lines[0].issued === 1.5);
ok('บรรทัดที่ไฟล์ไม่ได้บอกยอด ต้องว่าง ไม่ใช่ศูนย์',
   kp.lines[3].qty === null && kp.lines[3].issued === null);
// ⚠️ PO ที่ยังไม่มีในรายการ ต้องบอก ไม่ใช่ห้ามรับเข้า (A4)
ok('บอก PO ที่ยังไม่มีในรายการ PO ที่นำเข้าไว้',
   kp.noPo.join(',') === 'TM9269H003', JSON.stringify(kp.noPo));
ok('PO ที่มีในรายการแล้ว ไม่ถูกฟ้อง', kp.groups[0].inList === true && kp.groups[2].inList === false);
ok('รหัสอ่านเป็นข้อความเสมอ ไม่ใช่ตัวเลข', kp.lines.every(l => typeof l.code === 'string'));
ok('เอาวันที่ของไฟล์มาด้วย', kp.date === '2026-09-23');
// ทศนิยมลอยจากไฟล์เคยไปโผล่ในช่องรับจริง (ผู้ตรวจ #104)
const fp = kitReceivePlan([{ po: 'TM9269H001', code: 'A', issue: 0.1 + 0.2 }]);
ok('เศษทศนิยมลอยจากไฟล์ถูกปัดก่อนขึ้นจอ', fp.lines[0].qty === 0.3 && fp.lines[0].issued === 0.3,
   String(fp.lines[0].qty));
ok('ค่าว่างยังว่าง ไม่กลายเป็นศูนย์ตอนปัด',
   kitReceivePlan([{ po: 'TM9269H001', code: 'A', issue: null }]).lines[0].qty === null);
ok('ไฟล์เปล่าไม่พัง',
   kitReceivePlan([]).lines.length === 0 && kitReceivePlan(null).groups.length === 0
   && kitReceivePlan([{ po: '', code: '' }]).lines.length === 0);
// ต่อท่อจริงจากตัวอ่านไฟล์ 22-H ที่มีอยู่แล้ว ไม่ใช่รูปข้อมูลที่ประกอบเอง
const fromFile = kitReceivePlan(kit.rows, { poList: [] });
// พนักงานแจ้ง 25 ก.ย. 2026 — ไฟล์ของ Delta เรียงตามรหัส โปรแกรมเคยจัดกลุ่มตาม PO เลยไล่เทียบกับไฟล์ไม่ได้
const byCode = kitReceivePlan([
  { po: 'TM9269H002', code: 9000000001, issue: 1 },
  { po: 'TM9269H001', code: 9000000001, issue: 2 },
  { po: 'TM9269H002', code: 9000000002, issue: 3 },
  { po: 'TM9269H001', code: 9000000003, issue: 4 }
]);
ok('ตารางเรียงตามลำดับในไฟล์ (ตามรหัส) ไม่จัดกลุ่มตาม PO',
   byCode.lines.map(l => l.code.slice(-1) + '/' + l.po.slice(-1)).join(',') === '1/2,1/1,2/2,3/1',
   byCode.lines.map(l => l.code.slice(-1) + '/' + l.po.slice(-1)).join(','));
ok('รายใบยังจัดกลุ่มตาม PO ครบ และเป็นบรรทัดตัวเดียวกับในตาราง (แก้ที่เดียวเห็นทั้งสองที่)',
   byCode.groups.length === 2 && byCode.groups[0].lines.length === 2
   && byCode.groups[0].lines[0] === byCode.lines[0] && byCode.groups[0].lines[1] === byCode.lines[2]);
ok('ชิปรายใบเรียงตามเลข PO ไม่ใช่ตามลำดับที่เจอก่อน',
   kitPoSummary(byCode.lines).map(g => g.po).join(',') === 'TM9269H001,TM9269H002');
ok('ต่อจากตัวอ่านไฟล์ 22-H ได้ตรง ๆ',
   fromFile.lines.length === kit.rows.length && fromFile.groups.length === 2,
   fromFile.lines.length + ' / ' + fromFile.groups.length);


console.log('\n=== O. จับคู่นิติบุคคล + ยอดที่เคยรับ ของ PO ในไฟล์ (A3) ===');
// ⚠️ ไฟล์ใบเดียวมีสองโรงงานปนกัน · ถ้าถามสมุดด้วยตัวที่เลือกบนหัวจอตัวเดียว
// PO ของอีกโรงงานจะได้ยอด "รับแล้ว" เป็น 0 ทั้งที่เคยคีย์ไปแล้ว → คีย์ซ้ำ ยอดบานเงียบ ๆ
const mixRows = [
  { po: 'TM5266H177', pn: 'PN1', code: 9000000001, issue: 5 },
  { po: 'TM4267U025', pn: 'PN2', code: 9000000001, issue: 5 }
];
const mix = kitReceivePlan(mixRows, { poList: [] });
const book = [
  { entity: 'TUE-U', kind: 'receive', material_code: '9000000001', qty: 10,
    doc_ref: 'TM4267U025', at: '2026-09-22T08:00:00' },
  { entity: 'TUE-H', kind: 'receive', material_code: '9000000001', qty: 3,
    doc_ref: 'TM5266H177', at: '2026-09-22T09:00:00' },
  { entity: 'TUE-U', kind: 'receive', material_code: '9000000001', qty: 99, voided: true,
    doc_ref: 'TM4267U025', at: '2026-09-22T10:00:00' }
];
const mixBy = kitReceiveByPo(mix.groups, book, { current: 'TUE-H', known: ['TUE-H', 'TUE-U'] });

ok('อ่านนิติบุคคลจากเลขที่ PO รายใบ ไม่ใช่ของหัวจอ',
   mixBy.get('TM5266H177').entity === 'TUE-H' && mixBy.get('TM4267U025').entity === 'TUE-U',
   mixBy.get('TM4267U025').entity);
// ข้อที่พลาดแล้วยอดบาน — หัวจอเลือก TUE-H แต่ใบนี้เป็นของ TUE-U
const recvU = mixBy.get('TM4267U025').recv.get('9000000001');
const recvH = mixBy.get('TM5266H177').recv.get('9000000001');
ok('ยอดที่เคยรับของ PO อีกโรงงาน ต้องถามสมุดของโรงงานนั้น',
   !!recvU && recvU.qty === 10, JSON.stringify(recvU || null));
ok('ยอดของโรงงานที่เลือกอยู่ ต้องไม่ไปโผล่บนใบของอีกโรงงาน',
   !!recvH && recvH.qty === 3, JSON.stringify(recvH || null));
ok('รายการที่ยกเลิกแล้วไม่นับ', !!recvU && recvU.times === 1);
// ตัดสินไม่ได้ = ไม่เดาให้ใครสักคน ไม่งั้นเลขผิดโรงงานขึ้นจอ
const unk = kitReceiveByPo(kitReceivePlan([{ po: 'XX-1', code: 9000000001, issue: 1 }]).groups,
                           book, { current: '', known: ['TUE-H'] });
ok('PO ที่ตัดสินนิติบุคคลไม่ได้ คืนยอดว่าง ไม่พัง',
   unk.get('XX-1').entity === '' && unk.get('XX-1').recv.size === 0);
ok('ไม่มีสมุด/ไม่มีกลุ่ม ก็ไม่พัง', kitReceiveByPo().size === 0);


console.log('\n=== P. ของมาไม่ครบ — สลับทั้งใบ (เจ้าของ 23 ก.ย. 2026 "แล้วแต่รอบ ไม่แน่นอน") ===');
// ไฟล์จริง 238 บรรทัด 33 PO ถ้ารอบนั้นมาแค่สิบใบ ต้องไล่ล้างยอดร้อยกว่าช่อง = คีย์มือในอีกรูปหนึ่ง
const pl = [
  { po: 'TM9269H001', code: 'A', issued: 2, qty: 2 },
  { po: 'TM9269H001', code: 'B', issued: 3, qty: 3 },
  { po: 'TM9269H002', code: 'A', issued: 1, qty: null },
  { po: 'TM9269H003', code: 'C', issued: 5, qty: 5 },
  { po: 'TM9269H003', code: 'D', issued: 4, qty: null }
];
const sum0 = kitPoSummary(pl);
ok('สรุปรายใบ เรียงตามลำดับที่อยู่', sum0.map(g => g.po).join(',') === 'TM9269H001,TM9269H002,TM9269H003');
ok('บอกได้ว่าใบไหนมาครบ ใบไหนยังว่าง ใบไหนบางส่วน',
   sum0.map(g => g.state).join(',') === 'all,none,some', JSON.stringify(sum0.map(g => g.state)));
ok('นับบรรทัดที่มียอดกับทั้งหมดของแต่ละใบ', sum0[2].filled === 1 && sum0[2].lines === 2);

ok('ใบที่ยังไม่มา — ล้างยอดทั้งใบ', setPoArrived(pl, 'TM9269H001', false) === 2
   && pl[0].qty === null && pl[1].qty === null);
// ⚠️ ล้าง = ค่าว่าง ไม่ใช่ศูนย์ — ศูนย์คือ "มาแล้วแต่ได้ศูนย์" ซึ่งเป็นคนละเรื่อง
ok('ล้างแล้วเป็นค่าว่าง ไม่ใช่ศูนย์', pl[0].qty === null && pl[0].qty !== 0);
ok('ใบอื่นไม่ถูกแตะ', pl[3].qty === 5 && pl[2].qty === null);
ok('ใบที่มาแล้ว — เติมยอดตามไฟล์ทั้งใบ', setPoArrived(pl, 'TM9269H003', true) === 1 && pl[4].qty === 4);
ok('ยอดที่ไม่เปลี่ยนไม่นับว่าเปลี่ยน', setPoArrived(pl, 'TM9269H003', true) === 0);
ok('บรรทัดที่ไฟล์ไม่บอกยอด เติมแล้วยังว่าง ไม่กลายเป็นศูนย์',
   (() => { const x = [{ po: 'P', issued: null, qty: null }]; setPoArrived(x, 'P', true); return x[0].qty === null; })());
// ทางคีย์เอง — บรรทัดไม่มี PO ของตัวเอง ใช้ของหัวจอ
const hdr = [{ po: '', issued: 1, qty: 1 }, { po: '', issued: 2, qty: null }];
ok('ทางคีย์เองใช้เลข PO บนหัวจอ',
   kitPoSummary(hdr, { headerPo: 'TM9269H009' })[0].po === 'TM9269H009'
   && setPoArrived(hdr, 'TM9269H009', false, { headerPo: 'TM9269H009' }) === 1);
// รีวิว #105 — บรรทัดที่ไฟล์ไม่บอกยอด ปุ่มไม่แตะ ไม่นับ
const arrMix = [
  { po: 'TM9269H004', code: 'A', issued: 2, qty: 2 },
  { po: 'TM9269H004', code: 'B', issued: null, qty: null },   // ช่อง issue ว่าง
  { po: 'TM9269H004', code: 'C', issued: 0, qty: null },      // Delta จ่ายศูนย์
  { po: '', code: 'D', issued: null, qty: 7 }                  // ซื้อทดแทน (ไปรับของ) ใช้ PO หัวจอ
];
const arrSum = kitPoSummary(arrMix, { headerPo: 'TM9269H005' });
ok('บรรทัดที่ไฟล์ไม่บอกยอด ไม่ทำให้ใบขึ้น "บางส่วน" ตั้งแต่ยังไม่แตะ',
   arrSum.length === 1 && arrSum[0].state === 'all' && arrSum[0].lines === 1, JSON.stringify(arrSum));
ok('บรรทัดซื้อทดแทนไม่กลายเป็นชิปของตัวเอง', !arrSum.some(g => g.po === 'TM9269H005'));
setPoArrived(arrMix, 'TM9269H005', false, { headerPo: 'TM9269H005' });
setPoArrived(arrMix, 'TM9269H004', false, { headerPo: 'TM9269H005' });
ok('ล้างทั้งใบ ยอดที่คีย์เองในบรรทัดซื้อทดแทนยังอยู่', arrMix[3].qty === 7 && arrMix[0].qty === null);
ok('ใบที่ Delta จ่ายศูนย์ทั้งใบ ไม่มีชิปให้กดแล้วไม่เกิดอะไร',
   kitPoSummary([{ po: 'Z', issued: 0, qty: null }]).length === 0);
ok('กดชิป: ว่างทั้งใบ → เติม · ครบหรือบางส่วน → ล้าง',
   nextArrived({ state: 'none' }) === true && nextArrived({ state: 'all' }) === false
   && nextArrived({ state: 'some' }) === false && nextArrived(null) === false);
ok('ไม่มีอะไรเลยก็ไม่พัง',
   kitPoSummary([]).length === 0 && kitPoSummary(null).length === 0 && setPoArrived(null, 'X', true) === 0);

console.log('\n=== Q. ไฟล์ Kit List ที่มีชีตซ่อนอยู่หน้าชีตจริง (23-H · เจ้าของเจอ 24 ก.ย. 2026) ===');
// ชีตซ่อนของ Delta: หัวตารางมี PO No. + Material และคอลัมน์ที่สี่เป็นตัวเลข (จำนวนสั่ง)
const hiddenMat = [
  [null, null, null, null, null, null],
  ['G', 'PO No.', 'SB Part', 'PO Qty', 'PO Date', 'Material', 'Description', 'UOM', 'Req. Qty'],
  [1, 'TM9269H001', 2870627900, 1000, 46000, 3220130200, 'TAPE', 'PCE', 5]
];
const realSub = [
  ['MATERIAL  ISSUE PO SUBCONTRACT DATE', null, null, null, 46290, null, 'SUB-H'],
  ['Group', 'P / O NO. ', 'PART NO.', "CODE MAT'L ", 'DESCRIPTION', 'UNIT', 'ISSUE'],
  [1, 'TM9269H001', 2870627900, 3220130200, 'TAPE', 'PCE', 5],
  [null, null, null, '3220130200 Total', null, null, 5]
];
const book23 = [{ name: "Mat'l", hidden: true, aoa: hiddenMat }, { name: 'SUB-H', hidden: false, aoa: realSub }];
ok('เลือกชีตข้อมูลจริง ไม่ใช่ชีตแรก', pickKitSheet(book23).name === 'SUB-H');
ok('อ่านชีตที่เลือกได้รหัสวัตถุดิบจริง ไม่ใช่จำนวนสั่ง',
   (() => { const k = parseKitList(pickKitSheet(book23).aoa); return k.rows.length === 1 && k.rows[0].code === '3220130200'; })());
// ข้อนี้คือเหตุที่ต้องมีตัวเลือก — อ่านชีตแรกเฉย ๆ ได้ของหน้าตาปกติแต่ผิดทั้งใบ
ok('(เหตุผล) อ่านชีตแรกเฉย ๆ ได้รหัสมั่วจากคอลัมน์จำนวนสั่ง', parseKitList(hiddenMat).rows[0].code === '1000');
ok('ชีตซ่อนที่ติดธงถูก ไม่ทำให้ไฟล์ถูกมองเป็นกลุ่มจ่ายรวม', parseKitChem({ sheets: book23 }).rows.length === 0);
const withR = parseKitList([...realSub,
  [1, 'TM9269H002', 2870627900, ' 32201302r1 ', 'TAPE R', 'PCE', 3],
  [null, null, null, '32201302R1 Total', null, null, 3]]);
ok('รหัสที่มีตัวอักษรปน (เก็บเป็นข้อความ) ไม่หายเงียบ',
   withR.rows.length === 2 && withR.rows[1].code === '32201302R1' && withR.rows[1].issue === 3, JSON.stringify(withR.rows.map(r => r.code)));
ok('แต่ข้อความที่ไม่ได้ขึ้นต้นด้วยเลข (เลข PO ของไฟล์ PO) ไม่ถูกอ่านเป็นรหัส',
   parseKitList([[1, 'NSE', 2870627900, 'PO-9001', null, 1000], [2, 'NSE', 2870627900, 'TM9269H001', null, 5]]).rows.length === 0);
ok('ชีตเดียวแบบ 22-H ยังได้ชีตนั้น',
   pickKitSheet([{ name: 'SUB', hidden: false, aoa: realSub }]).name === 'SUB');
ok('ไม่มีหัวตาราง CODE เลย = ชีตแรกที่ไม่ซ่อน (ให้ตัวอ่าน PO ลองต่อ)',
   pickKitSheet([{ name: 'X', hidden: true, aoa: [] }, { name: 'Y', hidden: false, aoa: [['a']] }]).name === 'Y');
ok('ไม่มีอะไรเลยก็ไม่พัง', pickKitSheet([]) === null && pickKitSheet(null) === null);
ok('หน้ารับเข้ากับหน้า PO เลือกชีตด้วยตัวเดียวกัน ไม่อ่านชีตแรกเฉย ๆ',
   (() => { const src = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
            return (src.match(/parseKitList\(\(pickKitSheet\(/g) || []).length === 2
                && !/parseKitList\((aoa|first)\)/.test(src); })());

console.log('\n=== R. แบบไฟล์จากชื่อ + เช็กข้างในซ้ำ (เจ้าของเคาะ 24 ก.ย. 2026) ===');
const T = { today: '2026-09-24' };
const nm = f => { const x = kitNameInfo(f, T); return x.kind + '|' + x.date + '|' + x.entity; };
ok('ชื่อที่ Delta ตั้งมา — Chem', nm('Chemical- Sep-9.xlsx') === 'chem|2026-09-09|', nm('Chemical- Sep-9.xlsx'));
ok('ชื่อที่ Delta ตั้งมา — Packing', nm('Packing_Sep-23.xlsx') === 'packing|2026-09-23|', nm('Packing_Sep-23.xlsx'));
ok('Mat + นิติบุคคลท้ายชื่อ', nm('Mat Sep-23 H.xls') === 'mat|2026-09-23|H', nm('Mat Sep-23 H.xls'));
ok('ตัวพิมพ์เล็กใหญ่ / ตัวคั่นแบบอื่น / เดือนเต็ม', nm('mat_september-5-u.xlsx') === 'mat|2026-09-05|U'
   && nm('CHEM Sept 30.xlsx') === 'chem|2026-09-30|' && nm('packing-oct-1.xlsx') === 'packing|2026-10-01|',
   [nm('mat_september-5-u.xlsx'), nm('CHEM Sept 30.xlsx'), nm('packing-oct-1.xlsx')].join(' '));
ok('ไม่มีปีในชื่อ — ไฟล์ Dec ที่เปิดเดือน Jan เป็นปีก่อน',
   kitNameInfo('Mat Dec-30 H', { today: '2027-01-03' }).date === '2026-12-30');
ok('Mat ที่ไม่มีนิติบุคคลท้ายชื่อ ไม่ผ่าน', kitNameInfo('Mat Sep-23.xls', T).kind === '');
ok('ชื่อเดิมของ Delta (23-H) ไม่ผ่าน ต้องเปลี่ยนชื่อ', kitNameInfo('23-H.xlsx', T).kind === '');
// ⚠️ ใบแจ้งยอดขาด/เกินของ Delta ขึ้นต้นด้วย mat เหมือนกัน
ok("\"mat'l short\" ไม่ถูกมองเป็นไฟล์ Mat", kitNameInfo("mat'l short.xlsx", T).kind === '');
ok('เดือนที่ไม่มีจริง / วันที่ไม่มีจริง ไม่ผ่าน',
   kitNameInfo('Chem Sepxx-9', T).kind === '' && kitNameInfo('Packing Feb-30', T).kind === ''
   && kitNameInfo('Chem Sep-123', T).kind === '');

// หน้าตาข้างใน — ของปลอมจำลองโครงไฟล์ ไม่ใช่ค่าจริง
const chemSheet = [[null, 'Documet Issue Date   :'], [], [null, 'Work Order Material Kit List ( Tube, Chemical, Copper foil, Solder )'],
  ['Item', 'PO No.', 'V/N', 'Model', "Order Q'TY", 'Material', 'Description', 'Req Qty', '541 Qty', 'Material Document No.', 'Remark'],
  [1, 'TM9269H001', 'H', 2870627900, 100, 3220130200, 'GLUE', 1.5, 1.5, 'X1', '']];
const packSheet = [[null, null, null, null, '       Date   : ', 46288],
  ['Item', null, 'PO No.', 'V/N', 'Model', "Order Q'TY", 'Material', 'Description', 'Req Qty'],
  [1, null, 'TM9269H001', 7000, 2870627900, 100, 3220130200, 'CARTON', 2.35],
  [2, null, 'TM9269U002', 7000, 2870627900, 50, 3220130201, 'TRAY', 4]];
const one = (aoa, hidden = false) => [{ name: 'S', hidden, aoa }];
ok('ข้างใน — ชื่อเอกสาร Chem', kitContentKind(one(chemSheet)) === 'chem');
ok('ข้างใน — ชื่อเอกสาร Mat', kitContentKind(one(realSub)) === 'mat');
ok('ข้างใน — มี Material แต่ไม่มี 541 = Packing', kitContentKind(one(packSheet)) === 'packing');
ok('ข้างใน — ชีตซ่อนไม่นับ (โครง 23-H)', kitContentKind(book23) === 'mat');
ok('ข้างใน — ไม่ใช่ Kit List เลย', kitContentKind(one([['a', 'b']])) === '');

const chk = (f, s, want) => kitFileCheck(f, s, { ...T, want });
ok('ชื่อกับข้างในตรงกัน ผ่าน', chk('Mat Sep-23 H.xlsx', book23, ['mat']).ok === true);
ok('ชื่อไม่ตรงรูปแบบ — ปฏิเสธ พร้อมตัวอย่างชื่อที่ถูกทั้งสามแบบ',
   (() => { const r = chk('23-H.xlsx', book23, ['mat']); return !r.ok && /เปลี่ยนชื่อ/.test(r.error)
            && r.error.includes('Mat Sep-23 H') && r.error.includes('Packing Sep-23'); })());
ok('ชื่อบอก Mat แต่ข้างในเป็น Packing — ปฏิเสธ บอกให้ตรวจชื่อ',
   (() => { const r = chk('Mat Sep-23 H.xlsx', one(packSheet), ['mat']); return !r.ok && /ข้างในเป็นแบบ Packing/.test(r.error); })());
ok('ไฟล์ถูกแต่ผิดหน้า — บอกว่าต้องไปที่ไหน',
   (() => { const r = chk('Packing_Sep-23.xlsx', one(packSheet), ['mat']); return !r.ok && r.error.includes('แท็บรับเข้ารวมรายรอบ'); })());
ok('แท็บรับเข้ารวมรับทั้ง Chem และ Packing',
   chk('Chemical- Sep-9.xlsx', one(chemSheet), ['chem', 'packing']).ok && chk('Packing_Sep-23.xlsx', one(packSheet), ['chem', 'packing']).ok);

ok('นิติบุคคลในไฟล์ไม่ตรงกับท้ายชื่อ — นับบรรทัดให้เตือน',
   kitEntityMismatch([{ entity: 'TUE-H', entityFrom: 'guess' }, { entity: 'TUE-U', entityFrom: 'guess' },
                      { entity: 'TUE-S', entityFrom: 'unregistered' }, { entity: '' }], 'h').length === 2
   && kitEntityMismatch([{ entity: 'TUE-U', entityFrom: 'guess' }], '').length === 0);
// ผู้ตรวจ #109 ข้อ ค — PO ที่เดาไม่ออกได้นิติบุคคลบนหัวจอ ไม่ใช่ของ PO ห้ามนับว่า "ไม่ตรงตามเลข PO"
ok('บรรทัดที่นิติบุคคลมาจากหัวจอ (เดาจาก PO ไม่ออก) ไม่ถูกนับ',
   kitEntityMismatch([{ entity: 'TUE-U', entityFrom: 'current' }, { entity: 'TUE-U', entityFrom: 'forced' }], 'H').length === 0);

// Packing ผ่านตัวอ่านกลุ่มจ่ายรวม — แบบของไฟล์มาจาก kitFileCheck
const pk = parseKitChem({ sheets: one(packSheet) }, { fallbackDate: '2026-09-23', packing: true });
ok('Packing อ่านได้ทุกบรรทัด ติดป้าย packing · ยอดจ่ายว่าง (ไม่มีคอลัมน์ 541)',
   pk.rows.length === 2 && pk.rows.every(r => r.packing && r.issue === null) && pk.packing.join() === 'S');
ok('Packing ไม่ขึ้นเตือน "ไม่มีคอลัมน์ Material Document No." ทุกครั้ง', pk.noDocCol.length === 0);
ok('ไฟล์ Chem ไม่ติดป้าย packing',
   parseKitChem({ sheets: one(chemSheet) }).rows.every(r => r.packing === false));
// ผู้ตรวจ #109 ข้อ ก — ไฟล์ Chem ที่ชีตหนึ่งหลุดคอลัมน์ 541 ต้องเหมือนเดิม: ยอดว่าง (บันทึกไม่ได้) + เตือน
const chemNo541 = [chemSheet[0], chemSheet[1], chemSheet[2],
  ['Item', 'PO No.', 'V/N', 'Model', "Order Q'TY", 'Material', 'Description', 'Req Qty'],
  [1, 'TM9269U002', 'U', 2870627900, 50, 3220130201, 'GLUE', 9.9]];
const cn = parseKitChem({ sheets: [{ name: 'H', hidden: false, aoa: chemSheet },
                                    { name: 'U', hidden: false, aoa: chemNo541 }] });
ok('ไฟล์ Chem ที่ชีตหนึ่งไม่มีคอลัมน์ 541 — ไม่ติดป้าย packing · ยอดจ่ายว่าง · ขึ้นเตือนชีตนั้น',
   cn.rows.every(r => r.packing === false) && cn.rows.some(r => r.issue === null)
   && cn.packing.length === 0 && cn.noDocCol.includes('U'), JSON.stringify({ p: cn.packing, n: cn.noDocCol }));
ok('แท็บรับเข้ารวมบอกตัวอ่านว่าเป็น Packing จากผลของ kitFileCheck เท่านั้น',
   fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').includes("packing: chk.kind === 'packing'"));

// ผู้ตรวจ #107 ข้อ ข — บรรทัดที่อ่านรหัสไม่ได้ต้องนับให้เห็น
const skip = parseKitList([...realSub, [1, 'TM9269H003', 2870627900, 'R-1234567', 'X', 'PCE', 1]]);
ok('บรรทัดที่อ่านรหัสไม่ได้ถูกนับ ไม่หายเงียบ', skip.skipped === 1 && skip.rows.length === 1, String(skip.skipped));
ok('หัวตาราง / แถว Total / แถวว่าง ไม่ถูกนับเป็นบรรทัดที่ข้าม', parseKitList(realSub).skipped === 0);
ok('หน้ารับเข้ากับแท็บรับเข้ารวม ผ่านด่าน kitFileCheck ทั้งคู่',
   (() => { const src = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
            return /kitFileCheck\(file\.name, sheets, \{[^}]*want: \['mat'\]/.test(src)
                && /kitFileCheck\(file\.name, sheets, \{[^}]*want: \['chem', 'packing'\]/.test(src); })());

console.log('\n=== เก็บ Kit List จากการรับเข้า · ยอด Delta ส่งมาหน้าจ่ายออก (เจ้าของสั่ง 22 พ.ย. 2026) ===');
{
  const K = (id, po, code, issue, src = '') => ({ id, po, code, issue, src, pn: 'PN-1', desc: 'd', unit: 'PCE' });
  const kitsX = [K('K1-PO-9001-A', 'PO-9001', 'A', 10), K('K2-PO-9001-A', 'PO-9001', 'A', 5),
                 K('K1-PO-9001-B', 'PO-9001', 'B', 3), K('K9', 'PO-9001', 'C', 2, 'chem')];
  const lines = kitLinesOfPo(kitsX, 'PO-9001');
  ok('Kit List หลายไฟล์ของ PO เดียว: รหัสเดียวกันรวมเป็นบรรทัดเดียว ยอดบวกกัน · ไม่เอากลุ่มจ่ายรวม (chem)',
     lines.length === 2 && lines.find(l => l.code === 'A').issue === 15 && kitsX[0].issue === 10, JSON.stringify(lines));
  ok('กาง Kit List หน้ารับเข้า: รหัสที่เคยรับกับ PO นี้แล้วไม่ตั้งยอดให้ (กันรับซ้ำ) · ที่ยังไม่รับตั้งเท่ายอด Delta',
     kitPrefill({ code: 'A', issue: 15 }, new Map([['A', { qty: 15 }]])) === null
     && kitPrefill({ code: 'B', issue: 3 }, new Map([['A', { qty: 15 }]])) === 3 && kitPrefill({ code: 'B', issue: 3 }, null) === 3);
  const fileRows = [K('K3-PO-9001-A', 'PO-9001', 'A', 1), K('K1-PO-9001-B', 'PO-9001', 'B', 3), K('K3-PO-9002-A', 'PO-9002', 'A', 4)];
  const keep = kitsToKeep(fileRows, kitsX, ['PO-9001']);
  ok('เก็บ Kit List หลังบันทึกรับเข้า: เฉพาะ PO ที่บันทึกรอบนี้ · id ที่มีอยู่แล้วไม่เก็บซ้ำ',
     keep.length === 1 && keep[0].id === 'K3-PO-9001-A', JSON.stringify(keep.map(k => k.id)));
  const E = (o) => ({ kind: 'receive', entity: 'TUE-H', doc_ref: 'PO-9001', voided: false, ...o });
  const es = [E({ material_code: 'A', issued_qty: 4 }), E({ material_code: 'a', issued_qty: 6 }),
              E({ material_code: 'A', issued_qty: 99, voided: true }), E({ material_code: 'A', issued_qty: 99, entity: 'TUE-U' }),
              E({ material_code: 'A', issued_qty: 99, kind: 'issue' }), E({ material_code: 'D', issued_qty: '' }),
              E({ material_code: 'E', issued_qty: 7, doc_ref: 'PO-9002' }),
              E({ material_code: 'F', issued_qty: 2 }), E({ material_code: 'f ', issued_qty: 3 })];
  const sent = deltaSentOfPo({ kits: kitsX, entries: es, entity: 'TUE-H', po: 'PO-9001' });
  ok('Delta ส่งมา: Kit List ก่อน · รหัสที่ไม่มีแถว Kit List ใช้ยอดที่จดตอนรับเข้าบวกทุกรอบ · ไม่บวกสองทางซ้อน · ไม่นับรายการยกเลิก / นิติบุคคลอื่น / ไม่ใช่รับเข้า / PO อื่น',
     sent.get('A') === 15 && sent.get('B') === 3 && sent.get('F') === 5 && !sent.has('C') && !sent.has('D') && !sent.has('E') && sent.size === 3,
     JSON.stringify([...sent]));
  // ผู้ตรวจ #181: ทุกรอบรับเข้าจดยอดเต็มใบซ้ำ (ของมา 7 แล้ว 3 → จด 10 ทั้งสองรอบ) ต้องไม่ขึ้น 20
  const twice = deltaSentOfPo({ kits: [K('K1-PO-9003-A', 'PO-9003', 'A', 10)], entity: 'TUE-H', po: 'PO-9003',
    entries: [E({ doc_ref: 'PO-9003', material_code: 'A', issued_qty: 10 }), E({ doc_ref: 'PO-9003', material_code: 'A', issued_qty: 10 })] });
  ok('Delta ส่งมา: คีย์รับรหัสเดียวสองรอบ (จด 10 ซ้ำ) แต่ Kit List บอก 10 → ขึ้น 10 ไม่ใช่ 20',
     twice.get('A') === 10 && twice.size === 1, JSON.stringify([...twice]));
  let threw = false; try { deltaSentOfPo({ kits: kitsX, entries: es, entity: '', po: 'PO-9001' }); } catch (e) { threw = /นิติบุคคล/.test(e.message); }
  ok('deltaSentOfPo ลืมส่งนิติบุคคลไม่ได้ (A3)', threw);
  ok('จอ: บันทึกรับเข้าจากไฟล์แล้วเก็บ Kit List (try ของตัวเอง) · ล้างแล้วลืมไฟล์เดิม',
     /if \(inFile\.value\) try \{\s*const keep = kitsToKeep\(inKitRows, kits\.value, posted\.map\(e => e\.doc_ref\)\)/.test(bodyOf('saveIn'))
     && bodyOf('saveIn').indexOf('kitsToKeep(') > bodyOf('saveIn').indexOf("await db.put('entries', posted)")
     && /inKitRows = \[\]/.test(bodyOf('clearIn')));
  ok('จอ: สองหน้ากาง Kit List แบบรวมหลายไฟล์ · หน้ารับเข้าใช้ kitPrefill',
     /kitLinesOfPo\(kits\.value, inH\.po\)/.test(bodyOf('expandBom')) && /kitLinesOfPo\(kits\.value, outH\.po\)/.test(bodyOf('expandOut'))
     && /l\.qty = kitPrefill\(k, recv\)/.test(bodyOf('expandBom')) && !/l\.qty = k\.issue/.test(bodyOf('expandBom')));
}

// ── ซ่อนทางคีย์ยอดรับเข้าเอง (เจ้าของสั่ง 7 ธ.ค. 2026: "ไม่ให้มีอะไรที่คีย์ด้วยมือได้เลย") ──
{
  const ln = (o) => ({ po: 'P1', issued: 5, qty: 5, ...o });
  const a = ln(); toggleLineArrived(a);
  const b = ln({ qty: null }); toggleLineArrived(b);
  const c = ln({ issued: null, qty: null });
  ok('toggleLineArrived: มาแล้ว → ว่าง (ไม่ใช่ศูนย์) · ยังไม่มา → ยอดตามไฟล์ · ไฟล์ไม่บอกยอด สลับไม่ได้',
     a.qty === null && b.qty === 5 && toggleLineArrived(c) === false && c.qty === null && toggleLineArrived(null) === false);
  const sect = (tab) => { const i = htmlSrc.indexOf(`<template v-else-if="tab==='${tab}'">`);
                          return htmlSrc.slice(i, htmlSrc.indexOf('<template v-else-if', i + 10)); };
  const inT = sect('in'), wkT = sect('wk');
  const inRows = inT.slice(inT.indexOf('<tr v-for="(l,i) in inLines"'), inT.indexOf('</tr>', inT.indexOf('<tr v-for="(l,i) in inLines"')));
  const wkRows = wkT.slice(wkT.indexOf('<tr v-for="(l,i) in wkLines"'), wkT.indexOf('</tr>', wkT.indexOf('<tr v-for="(l,i) in wkLines"')));
  ok('หน้ารับเข้า: ไม่มีปุ่มเปิดทางคีย์เอง (inManual = true) · ไม่มีคำบอกให้ไปกด "คีย์เอง"',
     inT.length > 100 && !/inManual = true/.test(inT) && !inT.includes('"คีย์เอง (ไฟล์ยังไม่มา)"')
     && !/คีย์เอง \(ไฟล์ยังไม่มา\)/.test(appSrc.slice(appSrc.indexOf('async function saveIn'), appSrc.indexOf('async function saveIn') + 1500)));
  ok('หน้ารับเข้า: แถวไม่มีช่องพิมพ์รหัส / ยอด — รับจริงเป็นปุ่มสลับ toggleLineArrived',
     inRows.length > 100 && !/v-model(\.\w+)*="l\.(code|qty)"/.test(inRows) && inRows.includes('@click="toggleLineArrived(l)"'));
  ok('รับเข้ารวมรายรอบ: ไม่มีปุ่มเพิ่มบรรทัด · แถวไม่มีช่องพิมพ์รหัส PO P/N ยอด · Total ในไฟล์ไม่ใช่ช่องพิมพ์',
     wkT.length > 100 && !/wkAdd\(/.test(wkT) && wkRows.length > 100
     && !/v-model(\.\w+)*="l\.(code|po|pn|orderQty|req|s41|qty)"/.test(wkRows) && !/v-model="wkTotals/.test(wkT));
  const sw = appSrc.slice(appSrc.indexOf('async function saveWeekly'), appSrc.indexOf('async function saveWeekly') + 1200);
  ok('saveWeekly: ข้อความไม่บอกให้ไปกรอก (ช่องในแถวแก้ไม่ได้แล้ว · ผู้ตรวจ #239 ข้อ 1)',
     sw.length > 500 && !/กรอก/.test(sw.slice(0, sw.indexOf('INVARIANTS A4'))));
}

// ผู้ตรวจ #239 รอบ 2 ข้อสังเกต 1 — ไม่มีช่องรหัสให้ @change แล้ว ตั้งทะเบียนทีหลังแถวต้องรู้เอง
{
  const a = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const i = a.indexOf('watch(matIndex,');
  const body = i > 0 ? a.slice(i, a.indexOf('});', i)) : '';
  ok('ทะเบียนเปลี่ยน → แถวรับเข้า (fillLine) และรับเข้ารวมรายรอบ (wkFill) อัปเดตชื่อ/หน่วย/วันหมดอายุ',
     /inLines\.value\)\s*if \(matOf\(l\.code\)\)\s*fillLine\(l\)/.test(body)
     && /wkLines\.value\)\s*if \(matOf\(l\.code\)\)\s*wkFill\(l\)/.test(body));
}

// ── ใบ 2: กันนำไฟล์ Kit List เดิมเข้าซ้ำ + ชื่อไฟล์ลงหมายเหตุ (เจ้าของสั่ง 8 ธ.ค. 2026 "รับเข้าทุกอย่างต้องเป็นไปตามไฟล์") ──
// ข้อมูลสมมติทั้งหมด — PO-T* · รหัส C-00* · นิติบุคคล E-H / E-U · ชื่อไฟล์ Mat Jan-02 H.xlsx
console.log('\n=== DUP. กันนำไฟล์เดิมเข้าซ้ำ (ป้ายเอกสารในหมายเหตุ) ===');
{
  const F = 'Mat Jan-02 H.xlsx', TAG = kitDocTag('mat', '2026-01-02'), TAG2 = kitDocTag('mat', '2026-01-03');
  ok('ป้ายคงที่: kitDocTag ได้ข้อความเดิมทุกครั้ง · แยกชนิด Mat / Chem / Packing',
     TAG === 'เอกสาร Mat 2026-01-02' && kitDocTag('mat', '2026-01-02') === TAG
     && kitDocTag('chem', '2026-01-02') === 'เอกสาร Chem 2026-01-02' && kitDocTag('packing', '2026-01-02') === 'เอกสาร Packing 2026-01-02', TAG);
  let t1 = false, t2 = false; try { kitDocTag('xx', '2026-01-02'); } catch { t1 = true; } try { kitDocTag('mat', ''); } catch { t2 = true; }
  ok('ป้ายต้องมีชนิดที่รู้จักและวันที่เอกสาร — ไม่มีวันที่ = โยน (ป้ายว่างจะรวมทุกเอกสารเป็นอันเดียว)', t1 && t2);
  ok('ลำดับไฟล์ (seq) เพิ่มทีหลังได้ที่ kitDocTag ตัวเดียว — ป้ายต่างจากฉบับแรก และยังนับว่ามีป้าย',
     kitDocTag('mat', '2026-01-02', { seq: 2 }) === TAG + ' ฉบับ 2' && isDocTagged('x · ' + kitDocTag('mat', '2026-01-02', { seq: 2 }))
     && !hasDocTag(kitDocTag('mat', '2026-01-02', { seq: 2 }), TAG));
  ok('fileNote มีชื่อไฟล์เต็ม + ป้าย', fileNote(F, TAG) === 'ไฟล์ Mat Jan-02 H.xlsx · เอกสาร Mat 2026-01-02', fileNote(F, TAG));
  let t3 = false; try { fileNote(F, ''); } catch { t3 = true; }
  ok('fileNote ไม่มีป้าย = โยน (ใบรับเข้าจากไฟล์ต้องพกป้ายเสมอ)', t3);
  ok('ชื่อไฟล์ที่มี " · " ไม่แตกเป็นท่อนปลอม', fileNote('a · ' + TAG + '.xlsx', TAG2).split(' · ').filter(x => x === TAG).length === 0
     && hasDocTag(fileNote('a · b.xlsx', TAG), TAG));

  // ── นับเฉพาะเอกสารเดียวกัน ──
  const R = o => ({ kind: 'receive', entity: 'E-H', doc_ref: 'PO-T1', material_code: 'C-001', qty: 3, voided: false, note: fileNote(F, TAG), ...o });
  const base = makeEntry({ entity: 'E-H', kind: 'receive', material_code: 'C-001', qty: 0.1, lot: 'L1', doc_kind: 'po',
                           doc_ref: 'PO-T1', person: 'ทดสอบ', note: fileNote(F, TAG) });
  const withExp = setExpiry(makeEntry({ entity: 'E-H', kind: 'receive', material_code: 'C-001', qty: 0.2, lot: 'L1', doc_kind: 'po',
                                        doc_ref: 'PO-T1', person: 'ทดสอบ', note: fileNote(F, TAG) }),
                            { date: '2027-01-01', by: 'ทดสอบ', today: '2026-01-05' });
  const book = [R(), base, withExp,
    R({ qty: 5, voided: true }),                                   // ยกเลิกแล้ว
    R({ qty: 7, note: fileNote(F, TAG2) }),                        // เอกสารอื่น
    R({ qty: 13, note: 'ไฟล์ x · ' + TAG + '1' }),                  // วันที่ยาวกว่า
    R({ qty: 17, note: 'ดู ' + TAG + ' ด้วย' }),                    // ป้ายเป็นส่วนหนึ่งของข้อความอื่น
    R({ qty: 19, note: 'ไฟล์ x · ' + kitDocTag('mat', '2026-01-02', { seq: 2 }) }),
    R({ qty: 23, kind: 'issue' }), R({ qty: 29, doc_ref: 'PO-T2' })];
  const got = docLineReceived(book, { entity: 'E-H', po: 'PO-T1', code: 'C-001', tag: TAG });
  ok('นับเฉพาะเอกสารเดียวกัน: ยกเลิก / ป้ายอื่น / วันที่ยาวกว่า / ป้ายปนในข้อความ / ฉบับอื่น / จ่ายออก / PO อื่น ไม่นับ · ต่อท้าย "เติมวันหมดอายุ" ยังนับ · ปัด round5 (A2)',
     got === 3.3 && /เติมวันหมดอายุ/.test(withExp.note), String(got) + ' · ' + withExp.note);
  let t4 = false; try { docLineReceived(book, { entity: '', po: 'PO-T1', code: 'C-001', tag: TAG }); } catch (e) { t4 = /A3/.test(e.message); }
  ok('docLineReceived ลืมส่งนิติบุคคลไม่ได้ (A3)', t4);
  ok('รหัสในสมุดเป็นตัวเลข เทียบกับข้อความบนจอได้',
     docLineReceived([R({ material_code: 9001, qty: 2 })], { entity: 'E-H', po: 'PO-T1', code: '9001', tag: TAG }) === 2);

  // ── จำลองหน้ารับเข้า: กางไฟล์ → kitApplyDoc → บันทึก (เหมือน saveIn) ──
  const rows = [
    { po: 'PO-T1', code: 'C-001', issue: 10 }, { po: 'PO-T1', code: 'C-002', issue: 4 },
    { po: 'PO-T2', code: 'C-001', issue: 6 },  { po: 'PO-T3', code: 'C-003', issue: 2.5 }];
  const open = (entries, o = {}) => {
    const p = kitReceivePlan(o.rows || rows);
    for (const l of p.lines) l.entity = 'E-H';
    const st = kitApplyDoc(p.lines, entries, { tag: o.tag || TAG, entity: 'E-H' });
    return { lines: p.lines, st };
  };
  const save = (entries, lines) => {
    const ready = lines.filter(l => round5(Number(l.qty) || 0) > 0);      // เหมือน inReady
    const gate = kitSaveCheck(ready, entries, { entity: 'E-H' });
    if (!gate.ok) return gate;
    entries.push(...ready.map(l => makeEntry({ entity: l.entity, kind: 'receive', material_code: l.code, qty: Number(l.qty),
      lot: 'L1', doc_kind: 'po', doc_ref: l.po, person: 'ทดสอบ', issued_qty: l.issued, note: fileNote(F, l.tag) })));
    return gate;
  };

  // ทยอยรับ (ข้อสำคัญของเจ้าของ: ของมาเป็นรอบ ไม่แน่นอน)
  const book2 = [];
  const a = open(book2);
  ok('เปิดไฟล์ครั้งแรก: ไม่มีบรรทัดล็อก ทุกบรรทัดเติมยอดตามไฟล์ · พกป้ายเอกสาร',
     a.st.locked === 0 && a.lines.every(l => !l.locked && l.qty === l.issued && l.tag === TAG));
  setPoArrived(a.lines, 'PO-T2', false); setPoArrived(a.lines, 'PO-T3', false);
  ok('รอบแรกมาแค่ PO-T1 — บันทึกผ่าน', save(book2, a.lines).ok && book2.length === 2);
  const b = open(book2);
  const bT1 = b.lines.filter(l => l.po === 'PO-T1'), bRest = b.lines.filter(l => l.po !== 'PO-T1');
  ok('เปิดไฟล์เดิมใหม่: PO-T1 ล็อก (ไม่มียอด) · PO-T2 PO-T3 ยังรับได้ตามไฟล์',
     b.st.locked === 2 && bT1.every(l => l.locked && l.qty === null) && bRest.every(l => !l.locked && l.qty === l.issued));
  ok('ชิป PO ไม่มีใบที่ล็อก', kitPoSummary(b.lines).map(g => g.po).join(',') === 'PO-T2,PO-T3');
  ok('สลับ / ชิป ไม่แตะบรรทัดล็อก — toggleLineArrived คืน false · setPoArrived ข้าม',
     toggleLineArrived(bT1[0]) === false && bT1[0].qty === null && setPoArrived(b.lines, 'PO-T1', true) === 0
     && bT1.every(l => l.qty === null));
  setPoArrived(b.lines, 'PO-T3', false);
  ok('สลับ PO-T3 กลับเป็นมาแล้วได้ · รอบสอง PO-T2 บันทึกผ่าน',
     toggleLineArrived(bRest.find(l => l.po === 'PO-T3')) === true && bRest.find(l => l.po === 'PO-T3').qty === 2.5
     && (setPoArrived(b.lines, 'PO-T3', false), save(book2, b.lines).ok) && book2.length === 3);
  const c = open(book2);
  ok('รอบสาม: เหลือ PO-T3 ใบเดียวที่รับได้', c.lines.filter(l => !l.locked).map(l => l.po).join(',') === 'PO-T3'
     && save(book2, c.lines).ok && book2.length === 4);
  const d = open(book2);
  ok('ไฟล์เดิมซ้ำทั้งใบ: ทุกบรรทัดล็อก · ไม่มีชิป · พร้อมบันทึก 0',
     d.st.locked === 4 && d.lines.every(l => l.locked) && kitPoSummary(d.lines).length === 0
     && d.lines.filter(l => Number(l.qty) > 0).length === 0);
  for (const l of d.lines) l.qty = l.issued;      // หลุดมาทางไหนก็ตาม ชั้นตรรกะต้องไม่ยอม
  const dg = kitSaveCheck(d.lines, book2, { entity: 'E-H' });
  ok('ยัดยอดกลับเข้าบรรทัดล็อก แล้วกดบันทึก = ด่านไม่ผ่าน · ข้อความบอกทางออก (G3)',
     !dg.ok && /ไม่บันทึกซ้ำ/.test(dg.error) && /ล้าง/.test(dg.error), dg.error);

  // เอกสารแก้ยอดขึ้น (วันเดียวกัน)
  const book3 = [R({ qty: 6 })];
  const e = open(book3, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  ok('รับไป 6 จากเอกสารวันเดียวกัน ไฟล์ใหม่บอก 10 → เติม 4 ไม่ล็อก',
     e.st.partial === 1 && e.lines[0].qty === 4 && e.lines[0].docLeft === 4 && !e.lines[0].locked && e.lines[0].issued === 10);
  ok('ชิปเติมแค่ 4 ไม่ใช่ 10', (setPoArrived(e.lines, 'PO-T1', false), setPoArrived(e.lines, 'PO-T1', true), e.lines[0].qty === 4));
  e.lines[0].qty = 5;
  ok('ยอด 5 เกินที่เหลือ 4 → ด่านไม่ผ่าน · ยอด 4 ผ่าน',
     !kitSaveCheck(e.lines, book3, { entity: 'E-H' }).ok && (e.lines[0].qty = 4, kitSaveCheck(e.lines, book3, { entity: 'E-H' }).ok));

  // ทศนิยม (A2)
  const fr = open([R({ qty: 0.1 }), R({ qty: 0.2 })], { rows: [{ po: 'PO-T1', code: 'C-001', issue: 0.6 }] });
  ok('ทศนิยม: ไฟล์ 0.6 รับไป 0.1+0.2 → เหลือ 0.3 พอดี (ไม่ใช่ 0.30000000000000004)',
     fr.lines[0].qty === 0.3 && kitSaveCheck(fr.lines, [R({ qty: 0.1 }), R({ qty: 0.2 })], { entity: 'E-H' }).ok, String(fr.lines[0].qty));

  // เอกสารอื่น PO เดิม
  const f = open([R({ qty: 10, note: fileNote('Mat Jan-03 H.xlsx', TAG2) })], { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  ok('เคยรับ PO+รหัสนี้จากเอกสารอื่น → เติมเต็ม ไม่ล็อก ไม่ขึ้นป้ายเคยรับ',
     f.lines[0].qty === 10 && !f.lines[0].locked && !f.lines[0].legacy && f.st.legacy === 0);

  // ของเก่าไม่มีป้าย (รับก่อนใบนี้ · "มาแล้ว" · คู่ทดแทน)
  const old = [R({ qty: 10, note: '' }), R({ qty: 1, doc_ref: 'PO-T9', note: 'ของ short มาแล้ว' })];
  const g = open(old, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  ok('มีรับเข้า PO+รหัสนี้ที่ไม่มีป้าย → ตั้งเป็น "ยังไม่มา" + ป้ายเตือน · ไม่ล็อก',
     g.lines[0].qty === null && g.lines[0].legacy && !g.lines[0].locked && g.st.legacy === 1);
  ok('ของเก่าไม่มีป้าย — กดสลับเป็นรับได้ และบันทึกผ่าน',
     toggleLineArrived(g.lines[0]) === true && g.lines[0].qty === 10 && kitSaveCheck(g.lines, old, { entity: 'E-H' }).ok);
  // ชิป PO / "มาครบทุก PO" ต้องข้ามบรรทัด legacy — กดทีละบรรทัดเท่านั้น (เจ้าของสั่ง 9 ธ.ค. 2026 · codex ใบ 2 ข้อ 4)
  const g2 = open(old, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }, { po: 'PO-T1', code: 'C-002', issue: 4 }] });
  const [lg, ok2] = g2.lines;
  ok('legacy: ชิปไม่นับตอนยังไม่กด · "มาครบทุก PO" (setPoArrived ทั้งใบ) ไม่เติม · กดรายบรรทัดได้',
     lg.legacy && !ok2.legacy && kitPoSummary(g2.lines).length === 1 && kitPoSummary(g2.lines)[0].lines === 1
     && (setPoArrived(g2.lines, 'PO-T1', true), lg.qty === null && ok2.qty === 4)
     && toggleLineArrived(lg) === true && lg.qty === 10, JSON.stringify(g2.lines.map(l => l.qty)));
  // ผู้ตรวจ #247 ข้อ 1 (เจ้าของสั่งแก้ 12 ธ.ค. 2026): legacy ที่กดไว้แล้ว ชิปต้องนับ และ "ยังไม่มา" ต้องล้างด้วย
  ok('legacy ที่กดไว้: ชิปนับเป็นบรรทัดที่มียอด (2/2 = all) · "ยังไม่มา" ล้างทั้งสองบรรทัด',
     kitPoSummary(g2.lines)[0].lines === 2 && kitPoSummary(g2.lines)[0].state === 'all'
     && (setPoArrived(g2.lines, 'PO-T1', false), lg.qty === null && ok2.qty === null)
     && kitPoSummary(g2.lines)[0].lines === 1 && kitPoSummary(g2.lines)[0].state === 'none', JSON.stringify(g2.lines.map(l => l.qty)));
  // ผู้ตรวจ #247 รอบ 3 ข้อ 1 (เจ้าของสั่งแก้ 12 ธ.ค. 2026): ทิศของชิปตัดสินจากบรรทัดที่มาจากไฟล์อย่างเดียว
  ok('legacy กดไว้บรรทัดเดียว (บรรทัดจากไฟล์ว่าง) → ชิปขึ้นบางส่วน แต่กดชิปแล้ว "เติม" ไม่ใช่ล้าง · legacy ที่กดไว้คงอยู่',
     (toggleLineArrived(lg), lg.qty === 10 && ok2.qty === null)
     && kitPoSummary(g2.lines)[0].state === 'some' && nextArrived(kitPoSummary(g2.lines)[0]) === true
     && (setPoArrived(g2.lines, 'PO-T1', nextArrived(kitPoSummary(g2.lines)[0])), lg.qty === 10 && ok2.qty === 4)
     && kitPoSummary(g2.lines)[0].state === 'all', JSON.stringify(g2.lines.map(l => l.qty)));
  ok('ครบแล้วกดชิปอีกครั้ง → ล้างทั้งใบ รวม legacy',
     nextArrived(kitPoSummary(g2.lines)[0]) === false
     && (setPoArrived(g2.lines, 'PO-T1', false), lg.qty === null && ok2.qty === null), JSON.stringify(g2.lines.map(l => l.qty)));
  ok('บรรทัดจากไฟล์กดไว้บางส่วน → กดชิปยังล้างเหมือนเดิม',
     (() => { const x = [{ po: 'P', issued: 2, qty: 2 }, { po: 'P', issued: 3, qty: null }]; return nextArrived(kitPoSummary(x)[0]) === false; })());
  ok('ใบที่มีแต่ legacy กดไว้ → มีชิป (1/1) กดแล้วล้าง · ไม่ค้างยอด',
     (() => { const x = [{ po: 'P', issued: 5, qty: 5, legacy: true }, { po: 'P', issued: 3, qty: null, legacy: true }];
       const s = kitPoSummary(x); return s.length === 1 && s[0].lines === 1 && s[0].state === 'all' && nextArrived(s[0]) === false
         && setPoArrived(x, 'P', false) === 1 && x[0].qty === null && kitPoSummary(x).length === 0; })());
  ok('ล้างแล้วกด "มาแล้ว" อีกรอบ → ยังไม่เติม legacy (ฝั่งเติมข้ามเหมือนเดิม)',
     (setPoArrived(g2.lines, 'PO-T1', true), lg.qty === null && ok2.qty === 4));
  const g3 = open([...old, R({ qty: 4 })], { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  ok('เคยรับจากเอกสารนี้แล้วบางส่วน = ไม่ใช่ legacy แม้มีใบไม่มีป้ายด้วย', !g3.lines[0].legacy && g3.lines[0].qty === 6);

  // เอกสารเดียวกันนับรวมทุกนิติบุคคล (เจ้าของสั่ง 9 ธ.ค. 2026 · codex ใบ 2 ข้อ 3) — ใช้กันซ้ำเท่านั้น ไม่ปนยอดคงคลัง (A3)
  const ue = [R({ qty: 6, entity: 'E-U' })];
  const h = open(ue, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  ok('รับจากเอกสารนี้ในนิติบุคคลอื่นแล้ว 6 → บรรทัดของ E-H เหลือรับได้ 4 · บอกว่ารับไปใน E-U',
     h.lines[0].qty === 4 && h.lines[0].docDone === 6 && h.lines[0].docOthers.join() === 'E-U' && h.st.others.join() === 'E-U'
     && docLineReceived(ue, { entity: 'E-H', po: 'PO-T1', code: 'C-001', tag: TAG }) === 6, JSON.stringify(h.lines[0]));
  const ue2 = [R({ qty: 10 })];
  const hx = open(ue2, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  hx.lines[0].entity = 'E-U';                                     // เปลี่ยนนิติบุคคลของบรรทัด (บังคับทั้งใบ)
  kitApplyDoc(hx.lines, ue2, { entity: 'E-U' });
  hx.lines[0].qty = 10;
  const hg = kitSaveCheck(hx.lines, ue2, { entity: 'E-U' });
  ok('รับครบใน E-H แล้วเปลี่ยนบรรทัดเป็น E-U → ยังล็อก ไม่เติมยอดกลับ · ด่านบันทึกไม่ผ่าน และบอกว่ารับไปแล้วใน E-H',
     hx.lines[0].locked && !hg.ok && /ใน E-H/.test(hg.error), hg.error);
  ok('A3: ใบของ E-U ไม่ถูกนับเป็นใบไม่มีป้าย (legacy) ของ E-H และไม่แตะนิติบุคคลของบรรทัด',
     !h.lines[0].legacy && h.lines[0].entity === 'E-H');
  // codex ใบ 2 รอบ 2 ข้อ 2 — E-U รับจากเอกสารนี้แล้ว 4 · E-H มีใบไม่มีป้าย 6 → บรรทัด E-H ยังเป็น legacy ไม่เติมยอดให้
  const mix = [R({ qty: 4, entity: 'E-U' }), R({ qty: 6, note: 'ของ short มาแล้ว' })];
  const hm = open(mix, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  const ms = kitLineState(mix, { entity: 'E-H', po: 'PO-T1', code: 'C-001', tag: TAG, fileQty: 10 });
  ok('legacy ดูเฉพาะนิติบุคคลตัวเอง: E-U มีป้าย · E-H มีใบไม่มีป้าย → E-H เป็น legacy · ไม่เติมยอด · ชิป PO ไม่นับ',
     hm.lines[0].legacy && hm.lines[0].qty === null && hm.st.legacy === 1 && hm.lines[0].docLeft === 6
     && hm.lines[0].docOthers.join() === 'E-U' && ms.legacy && ms.done === 4 && kitPoSummary(hm.lines).length === 0,
     JSON.stringify(ms));
  ok('legacy ข้ามนิติบุคคล: กดทีละบรรทัดได้ยอดที่เหลือจากทุกนิติบุคคล (6) ไม่ใช่ยอดเต็มไฟล์',
     toggleLineArrived(hm.lines[0]) === true && hm.lines[0].qty === 6 && save(mix, hm.lines).ok);
  ok('E-U ฝั่งที่มีป้ายเอง ไม่เป็น legacy เพราะใบไม่มีป้ายของ E-H',
     !kitLineState(mix, { entity: 'E-U', po: 'PO-T1', code: 'C-001', tag: TAG, fileQty: 10 }).legacy);
  const st = kitLineState([R({ qty: 4 })], { entity: 'E-H', po: 'PO-T1', code: 'C-001', tag: TAG, fileQty: 3 });
  ok('kitLineState: รับเกินยอดไฟล์ไปแล้ว left = 0 ไม่ติดลบ', st.left === 0 && st.done === 4 && !st.legacy, JSON.stringify(st));

  // ด่านตอนบันทึก — คิดจากสมุดล่าสุด
  const book4 = [];
  const k = open(book4, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  book4.push(R({ qty: 10, device: 'อีกเครื่อง' }));     // อีกเครื่องบันทึกไฟล์เดียวกัน แล้วเพิ่งซิงค์มา
  const kg = kitSaveCheck(k.lines, book4, { entity: 'E-H' });
  ok('ระหว่างเปิดไฟล์กับกดบันทึก มีใบป้ายเดียวกันเข้าสมุด → ไม่ผ่าน (ไม่มีกล่องให้กดผ่าน)', !kg.ok && /PO-T1/.test(kg.error), kg.error);
  const manual = { po: 'PO-T1', code: 'C-009', issued: 5, qty: 5, entity: 'E-H' };   // ทางคีย์เองที่ซ่อนอยู่
  const mg = kitSaveCheck([manual], [], { entity: 'E-H' });
  ok('บรรทัดไม่มีป้ายเอกสาร → ไม่ผ่าน · ข้อความบอกทางออก', !mg.ok && /Kit List/.test(mg.error) && /✕|ล้าง/.test(mg.error), mg.error);
  const twin = open([], { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] }).lines[0];
  ok('สองบรรทัดคีย์เดียวกันรวมกันเกินยอดไฟล์ → ไม่ผ่าน',
     !kitSaveCheck([twin, { ...twin, qty: 1 }], [], { entity: 'E-H' }).ok);
  let t5 = false; try { kitSaveCheck([{ ...twin, entity: '' }], [], { entity: '' }); } catch (err) { t5 = /A3/.test(err.message); }
  ok('ด่านตอนบันทึกไม่รู้นิติบุคคล = โยน (A3)', t5);
  ok('ไม่มีบรรทัดพร้อมบันทึก = ผ่าน (ไม่มีอะไรจะเขียน)', kitSaveCheck([], [], {}).ok && kitSaveCheck(null, null).ok);

  // Bin Card — ชื่อไฟล์ขึ้นในช่อง Remark แบบย่อ ให้พอดีช่อง (codex ใบ 2 ข้อ 8 · writeCard ไม่ถูกแตะ)
  const card = toCardLines(cardRows([base], 'E-H', 'C-001'));
  ok('Bin Card: remark มีชื่อไฟล์ (ตัดคำว่า "ไฟล์" และนามสกุล) ไม่มีป้ายซ้ำซ้อน · ใน note ของสมุดยังมีป้ายครบ',
     card.length === 1 && card[0].remark === 'ล็อต L1 · Mat Jan-02 H' && !card[0].remark.includes(TAG)
     && !card[0].remark.includes('.xlsx') && hasDocTag(base.note, TAG), card[0] && card[0].remark);
  const chemNote = ['รับรวมรายรอบ', fileNote('Chemical Jan-9.xlsx', kitDocTag('chem', '2026-01-09'))].join(' · ');
  const chemCard = toCardLines([{ kind: 'receive', lot: '2026-01-09', at: '2026-01-09T08:00:00+07:00', note: chemNote, moved: 1, balance: 1 }]);
  ok('Bin Card: remark ของใบรับเข้ารวมรายรอบพอดีช่อง (ไม่เกิน FIT_MAX) — ข้อความเต็มเกิน',
     textWidth(chemCard[0].remark) <= FIT_MAX && textWidth('ล็อต 2026-01-09 · ' + chemNote) > FIT_MAX,
     textWidth(chemCard[0].remark).toFixed(1) + ' · ' + chemCard[0].remark);
  ok('cardNote: หมายเหตุที่ไม่มีป้าย คืนตัวเดิมทุกตัวอักษร', cardNote('ของ short มาแล้ว ·  x.xlsx') === 'ของ short มาแล้ว ·  x.xlsx'
     && cardNote(null) === '' && cardNote('ไฟล์ a.xlsx · ' + TAG + ' · เติมวันหมดอายุ 2026-01-05 โดย ก') === 'a · เติมวันหมดอายุ 2026-01-05 โดย ก');
  // codex ใบ 2 รอบ 2 ข้อ 3 — กรณียาวสุด: ล็อตวันที่ + รับรวมรายรอบ + ชื่อไฟล์ยาว (ชื่อตั้งต่อท้ายได้ไม่จำกัด)
  const cardOf = (lot, note) => toCardLines([{ kind: 'receive', lot, at: '2026-09-30T08:00:00+07:00', note, moved: 1, balance: 1 }])[0].remark;
  const worst = [
    cardOf('2026-09-30', ['รับรวมรายรอบ', fileNote('Chemical- September-30 rev2 final copy (1).xlsx', kitDocTag('chem', '2026-09-30'))].join(' · ')),
    cardOf('2026-09-30', ['รับรวมรายรอบ', fileNote('Packing_September-30 MMMMMMMMMMMMMMMMMMMM.xlsx', kitDocTag('packing', '2026-09-30'))].join(' · ')),
    cardOf('2026-09-30', fileNote('Mat September-30 H WWWWWWWWWWWWWWWWWWWWWWWWWWWWWW.xlsx', kitDocTag('mat', '2026-09-30')))];
  ok('Bin Card กรณียาวสุด: remark ไม่เกิน FIT_MAX ทุกแบบไฟล์ · ตัดท้ายต่อ "…" · ล็อตกับ "รับรวมรายรอบ" อยู่ครบ',
     worst.every(x => textWidth(x) <= FIT_MAX && x.endsWith('…')) && worst[0].startsWith('ล็อต 2026-09-30 · รับรวมรายรอบ · Chemical')
     && worst[2].startsWith('ล็อต 2026-09-30 · Mat September-30 H'), worst.map(x => textWidth(x).toFixed(1) + ' ' + x).join(' | '));
  const dec9 = cardOf('2026-12-09', ['รับรวมรายรอบ', fileNote('Chemical Dec-09.xlsx', kitDocTag('chem', '2026-12-09'))].join(' · '));
  ok('Bin Card: ชื่อไฟล์ปกติ (Chemical Dec-09) ขึ้นเต็ม ไม่ถูกตัด · หมายเหตุที่ไม่มีป้ายไม่ถูกตัด',
     dec9 === 'ล็อต 2026-12-09 · รับรวมรายรอบ · Chemical Dec-09' && textWidth(dec9) <= FIT_MAX
     && cardOf('L1', 'x'.repeat(200)) === 'ล็อต L1 · ' + 'x'.repeat(200), dec9);

  // ปัดเศษ (codex ใบ 2 ข้อ 7) — ยอดไฟล์ละเอียดเกินห้าตำแหน่ง ต้องปัดก่อนหักยอดสะสม
  const tiny = [{ po: 'PO-T1', code: 'C-001', issue: 0.000565 }];
  const book5 = [];
  const t1o = open(book5, { rows: tiny });
  const r1 = save(book5, t1o.lines);
  const t2o = open(book5, { rows: tiny });
  t2o.lines[0].qty = 0.00001;
  ok('ยอดไฟล์ 0.000565: รอบแรกบันทึกยอดที่ปัดแล้ว · เปิดซ้ำล็อก ไม่เหลือเศษ 0.00001 · ด่านไม่ยอมเศษนั้น',
     r1.ok && book5.length === 1 && book5[0].qty === t1o.lines[0].qty && t2o.lines[0].locked
     && !kitSaveCheck(t2o.lines, book5, { entity: 'E-H' }).ok, JSON.stringify([book5[0].qty, t2o.lines[0].docLeft]));

  // codex ใบ 2 รอบ 2 ข้อ 1 — ยอดไฟล์ที่ปัดแล้วเป็นศูนย์ ต้องไม่ทำให้ทั้งชุดบันทึกไม่ได้
  const zr = [{ po: 'PO-T1', code: 'C-001', issue: 0.000004 }, { po: 'PO-T2', code: 'C-002', issue: 1 }];
  const book7 = [];
  const z = open(book7, { rows: zr });
  const zs = save(book7, z.lines);
  ok('ยอดไฟล์ 0.000004 (ปัดเป็นศูนย์) = ไม่มีอะไรให้รับ · บรรทัดยอด 1 บันทึกได้ ไม่ถูกบล็อกทั้งชุด',
     z.lines[0].qty === null && !z.lines[0].locked && zs.ok && book7.length === 1 && book7[0].doc_ref === 'PO-T2'
     && kitPoSummary(z.lines).map(g => g.po).join() === 'PO-T2', JSON.stringify(zs));
  const z2 = open([], { rows: zr });
  ok('ด่านบันทึก: บรรทัดยอดปัดเป็นศูนย์ข้ามไป ไม่นับเป็น "ไม่ได้กางจากไฟล์"',
     kitSaveCheck([{ ...z2.lines[0], qty: 0.000004 }, z2.lines[1]], [], { entity: 'E-H' }).ok
     && !kitSaveCheck([{ ...z2.lines[0], qty: 0.5 }], [], { entity: 'E-H' }).ok
     && !/Kit List/.test(kitSaveCheck([{ ...z2.lines[0], qty: 0.5 }], [], { entity: 'E-H' }).error));
  ok('inReady ไม่นับยอดที่ปัดแล้วเป็นศูนย์ (เหมือน readyLines)',
     /const inReady = computed\(\(\) => inLines\.value\.filter\(l => l\.code && round5\(Number\(l\.qty\) \|\| 0\) > 0\)\)/.test(appSrc));

  // codex ใบ 2 รอบ 3 ข้อ A — ปัดครั้งเดียวจากยอดไฟล์ดิบ: 0.0000049 ต้องเป็นศูนย์ (เดิม n6 → 0.000005 → round5 → 0.00001)
  const dr = [{ po: 'PO-T1', code: 'C-001', issue: 0.0000049 }, { po: 'PO-T2', code: 'C-002', issue: 2.5 },
              { po: 'PO-T3', code: 'C-003', issue: 0.0000051 }];
  ok('kitReceivePlan เก็บยอดไฟล์ดิบไว้ที่ fileQty (ไม่ผ่าน n6)', kitReceivePlan(dr).lines[0].fileQty === 0.0000049);
  const book8 = [];
  const dz = open(book8, { rows: dr });
  const ds = save(book8, dz.lines);
  ok('ยอดไฟล์ 0.0000049 = ไม่มีอะไรให้รับ · 2.5 กับ 0.0000051 (ปัดได้ 0.00001) บันทึกตามยอดที่ปัดครั้งเดียว',
     dz.lines[0].qty === null && dz.lines[0].zeroQty && dz.st.zero === 1 && ds.ok
     && book8.map(e => e.doc_ref + ':' + e.qty).join() === 'PO-T2:2.5,PO-T3:0.00001', book8.map(e => e.doc_ref + ':' + e.qty).join());
  ok('onInFile ส่งยอดไฟล์ดิบต่อให้ kitApplyDoc (l.fileQty = x.fileQty)', /l\.fileQty = x\.fileQty;/.test(bodyOf('onInFile')));
  // codex ใบ 2 รอบ 3 ข้อ B — บรรทัดยอดปัดศูนย์ไม่ใช่ "ยังไม่ได้รับ" / "ไฟล์บอกไม่ครบ"
  ok('kitLineOpen: ยอดปัดศูนย์และบรรทัดล็อก = ไม่มีของให้รับ · บรรทัดปกติ = ยังรับได้',
     !kitLineOpen(dz.lines[0]) && kitLineOpen(dz.lines[1]) && !kitLineOpen({ locked: true }) && !kitLineOpen(null));
  const si3 = bodyOf('saveIn');
  ok('saveIn: หลังบันทึกนับบรรทัดค้างด้วย kitLineOpen — เหลือแต่ยอดปัดศูนย์ = จบไฟล์ ไม่ขึ้น "ยังไม่ได้รับ"',
     /if \(!inLines\.value\.some\(kitLineOpen\)\)/.test(si3) && /inLines\.value\.filter\(kitLineOpen\)\.length/.test(si3)
     && !dz.lines.filter(l => !book8.some(e => e.doc_ref === l.po)).some(kitLineOpen));
  // codex ใบ 2 รอบ 3 ข้อ C — E-U รับครบแล้ว + E-H มีใบไม่มีป้าย → ล็อกชนะ ไม่นับ ไม่ประกาศเป็น legacy
  const lk = [R({ qty: 10, entity: 'E-U' }), R({ qty: 3, note: 'ของ short มาแล้ว' })];
  const hk = open(lk, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  ok('รับครบในนิติบุคคลอื่น + มีใบไม่มีป้ายของตัวเอง → ล็อกอย่างเดียว ไม่เป็น legacy · สรุปไม่นับ legacy',
     hk.lines[0].locked && !hk.lines[0].legacy && hk.st.locked === 1 && hk.st.legacy === 0
     && !kitLineState(lk, { entity: 'E-H', po: 'PO-T1', code: 'C-001', tag: TAG, fileQty: 10 }).legacy, JSON.stringify(hk.st));

  // codex ใบ 2 รอบ 2 ข้อ 4 — เปลี่ยนนิติบุคคลแล้วข้อความสรุปต้องคิดใหม่ ไม่ค้างของนิติบุคคลเดิม
  const wEnt = (appSrc.match(/watch\(\(\) => wkH\.entity, \(\) => \{[\s\S]*?\n    \}\);/) || [''])[0];
  ok('รับเข้ารวม: watch นิติบุคคลเอาผลของ kitApplyDoc มาเขียนท่อนสรุปใน wkMsg ใหม่ · ตอนเปิดไฟล์ใช้ wkDocNote ตัวเดียวกัน',
     /wkDocNote\(kitApplyDoc\(wkLines\.value, entries\.value/.test(wEnt) && /wkMsg\.value = wkDocAt\.head \+ fresh/.test(wEnt)
     && /wkDocAt\.note = wkDocNote\(doc\)/.test(bodyOf('onWkFile')) && /wkMsg\.value = wkDocAt\.head \+ wkDocAt\.note/.test(bodyOf('onWkFile'))
     && !/เอกสารนี้เคยรับเข้าใน/.test(bodyOf('onWkFile')), wEnt.slice(0, 120));

  // ต่อสาย — app.js ต่อสายอย่างเดียว กฎอยู่ใน po-kit.js
  const si = bodyOf('saveIn'), sw2 = bodyOf('saveWeekly'), oi = bodyOf('onInFile'), ow = bodyOf('onWkFile');
  ok('saveIn: เรียก kitSaveCheck( ก่อน makeEntry( · note ลงด้วย fileNote(',
     si.indexOf('kitSaveCheck(') > 0 && si.indexOf('kitSaveCheck(') < si.indexOf('makeEntry(') && /note: fileNote\(inFile\.value, l\.tag\)/.test(si));
  ok('saveWeekly: เรียก kitSaveCheck( ก่อน makeEntry( · note ต่อท้ายด้วย fileNote(',
     sw2.indexOf('kitSaveCheck(') > 0 && sw2.indexOf('kitSaveCheck(') < sw2.indexOf('makeEntry(')
     && /note: \['รับรวมรายรอบ', l\.remark, fileNote\(wkFile\.value, l\.tag\)\]/.test(sw2));
  ok('onInFile: ป้ายใช้วันที่ในเอกสาร ไม่มีค่อยใช้วันที่จากชื่อไฟล์ — ไม่ใช่วันที่บนหัวจอ',
     /kitDocTag\('mat', kit\.docDate \|\| chk\.date\)/.test(oi) && /kitApplyDoc\(inLines\.value, entries\.value/.test(oi)
     && !/kitDocTag\([^)]*inH\.date/.test(oi));
  ok('onWkFile: chemPlan ได้ kind + วันที่จากชื่อไฟล์ · ตัวอ่านไม่ตกไปใช้ wkH.date',
     /chemPlan\(parsed, \{ date: wkH\.date, kind: chk\.kind, fileDate: chk\.date \}\)/.test(ow)
     && /fallbackDate: chk\.date,/.test(ow) && !/fallbackDate: chk\.date \|\| wkH\.date/.test(ow) && /kitApplyDoc\(wkLines\.value/.test(ow));
  const inT2 = htmlSrc.slice(htmlSrc.indexOf('<tr v-for="(l,i) in inLines"'), htmlSrc.indexOf('</tr>', htmlSrc.indexOf('<tr v-for="(l,i) in inLines"')));
  const wkT2 = htmlSrc.slice(htmlSrc.indexOf('<tr v-for="(l,i) in wkLines"'), htmlSrc.indexOf('</tr>', htmlSrc.indexOf('<tr v-for="(l,i) in wkLines"')));
  ok('จอ: บรรทัดล็อกขึ้นป้าย "รับครบตามไฟล์นี้แล้ว" แทนปุ่ม (ทั้งสองหน้า) · บรรทัด legacy มีป้ายเตือน · รับเข้ารวม legacy กดทีละบรรทัด',
     /<span v-if="l\.locked"[^>]*>รับครบตามไฟล์นี้แล้ว<\/span>\s*<button v-else-if=/.test(inT2) && /l\.legacy/.test(inT2)
     && /<span v-if="l\.locked"[^>]*>รับครบตามไฟล์นี้แล้ว<\/span>/.test(wkT2)
     && /<button v-else-if="l\.legacy"((?!<\/button>)[\s\S])*@click="toggleLineArrived\(l\)"/.test(wkT2));
  ok('รับเข้ารวม: "เติมรับจริง = ยอดที่ส่งมา" ข้ามบรรทัดล็อก ยอดปัดศูนย์ และ legacy · wkSkip ไม่นับ legacy / ยอดปัดศูนย์',
     /if \(!kitLineOpen\(l\) \|\| l\.legacy\) continue;/.test(bodyOf('wkUseIssued'))
     && /kitLineOpen\(l\) && !l\.legacy/.test(appSrc.slice(appSrc.indexOf('const wkSkip'), appSrc.indexOf('const wkSkip') + 300)));

  // กดบันทึกซ้อนในเครื่องเดียว (codex ใบ 2 ข้อ 1) — ธงกำลังบันทึก · ปุ่มปิด · ด่านอยู่หลังตั้งธง · ปลดหลังใบเข้าสมุดบนจอ
  const flagOk = (src, flag, gate) => src.indexOf('if (' + flag + '.value) return;') > 0
    && src.indexOf('if (' + flag + '.value) return;') < src.indexOf(flag + '.value = true')
    && src.indexOf(flag + '.value = true') < src.indexOf(gate) && src.indexOf(gate) < src.indexOf('makeEntry(')
    && src.indexOf('entries.value.push(...posted)') < src.indexOf('finally { ' + flag + '.value = false; }')
    && !/await/.test(src.slice(0, src.indexOf(flag + '.value = true')));
  ok('saveIn: กดซ้อนไม่ได้ — ตั้ง inSaving ก่อนด่าน kitSaveCheck · ไม่มี await ก่อนตั้งธง · ปลดใน finally หลัง entries.value.push',
     flagOk(si, 'inSaving', 'const gate = kitSaveCheck('));   // gate0 ก่อนกล่องยืนยัน (ผู้ตรวจ #247 ข้อ 6) อยู่ก่อนธงได้ ตัวที่กันกดซ้อนคือ gate หลังธง
  ok('saveWeekly: กดซ้อนไม่ได้ — ตั้ง wkSaving แล้วตรวจด่านซ้ำ (gate2) ก่อน makeEntry · ปลดใน finally',
     flagOk(sw2, 'wkSaving', 'const gate2 = kitSaveCheck('));
  ok('ปุ่มบันทึกปิดระหว่างบันทึก ทั้งสองหน้า',
     /@click="saveIn" :disabled="!inReady\.length \|\| inSaving"/.test(htmlSrc) && /@click="saveWeekly" :disabled="!wkCheck\.ready\.length \|\| wkSaving"/.test(htmlSrc));
  // ใบชุดแรกเข้าสมุดบนจอแล้ว คำสั่งถัดไปต้องถูกบล็อก (ด่านเห็นใบที่เพิ่งบันทึก)
  const book6 = [];
  const s1 = open(book6, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });
  const s2 = open(book6, { rows: [{ po: 'PO-T1', code: 'C-001', issue: 10 }] });   // จอเดิมที่ยังไม่รีเฟรช
  ok('กดบันทึกสองครั้งจากจอเดียวกัน: ครั้งแรกผ่าน ครั้งที่สองด่านเห็นใบแรกแล้วไม่ผ่าน',
     save(book6, s1.lines).ok && !save(book6, s2.lines).ok && book6.length === 1);
}


// ผู้ตรวจ #247 ข้อ 6 · 7 (เจ้าของสั่งแก้ 12 ธ.ค. 2026) — ลำดับด่านของ saveIn และปุ่ม "ล้าง" ของรับเข้ารวม
{
  const a = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const h = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const i = a.indexOf('async function saveIn');
  const body = i > 0 ? a.slice(i, a.indexOf('finally { inSaving.value = false; }', i)) : '';
  const g0 = body.indexOf('kitSaveCheck('), cf = body.indexOf('confirm(');
  ok('saveIn: ตรวจด่านรับเข้าตามไฟล์ก่อนกล่องยืนยันข้ามนิติบุคคล · และตรวจซ้ำหลังตั้งธง',
     g0 > 0 && cf > 0 && g0 < cf && body.indexOf('kitSaveCheck(', body.indexOf('inSaving.value = true')) > cf);
  ok('ปุ่ม "ล้าง" ของรับเข้ารวมใช้ wkClear ตัวเดียวกับหลังบันทึก และ wkClear ล้างชื่อไฟล์',
     /@click="wkClear">ล้าง</.test(h) && /function wkClear\(\) \{\s*\n[^\n]*wkFile\.value = ''/.test(a)
     && /wkClear\(\);\s*\} catch/.test(a));
}

// codex ตรวจการแก้ #247 — ช่องว่างในรายการต้องข้ามได้เหมือนก่อนแก้ข้อ 1
{
  let threw = false;
  try { kitPoSummary([null, undefined]); setPoArrived([null, undefined], 'PO-T1', false); setPoArrived([null], 'PO-T1', true); }
  catch { threw = true; }
  ok('kitPoSummary / setPoArrived: รายการมี null ปน → ข้าม ไม่ error', !threw);
}

console.log(`\n${fail === 0 ? '>>> ผ่านทั้งหมด' : '>>> มีข้อที่ไม่ผ่าน'} (${pass} ผ่าน · ${fail} ตก)`);
process.exit(fail === 0 ? 0 : 1);
