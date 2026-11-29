import fs from 'node:fs';
/**
 * เทส BOM ของ v2 — รันด้วย node
 *   node tests/v2-bom.test.mjs
 *
 * ข้อที่สำคัญที่สุดคือหมวด B — การนำเข้าต้องแทนที่ทั้ง P/N ไม่ใช่ผสมกัน
 * เพราะ Delta กำลังทยอยใส่ pack mat เข้ามาทีละ REV ถ้าผสมกันยอดจะเบิ้ลเงียบ ๆ
 */
import { makeBomRows, byPn, pnSummary, pnsMissingPackMat, unknownCodes,
         importPlan, registryPlan, bomId, activeBomRowsOf, reqmtOf, manualBomPlan, manualRowsOf,
         bomVerId, writeVersions, writeVersion, versionsOfPn, latestBomRows, latestRowPerCode,
         makeManualRow } from '../v2/master/bom.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ผ่าน  ' + name); }
  else { fail++; console.log('  ตก    ' + name + (extra ? '  → ' + extra : '')); }
};

/** เอกสารจำลองที่ผ่านตัวอ่านมาแล้ว */
const doc = (pn, rev, valid, lines, extra = {}) => ({
  ok: true, pn, rev, valid, fileName: pn + '.html',
  lines: lines.map(l => ({ n: 1, altPct: null, uomConfirmed: true, uomWhy: '',
                           rawQpa: l.usage, rawUom: l.unit, ...l })),
  dropped: { parents: [], inhouse: [], badUom: [] }, unconfirmed: [], alt0: [], ...extra
});

const OLD = doc('2870627900', '002', '2022-08-10', [
  { code: '3220130200', desc: 'TAPE PLE 6mm #1350F-1 YEL', usage: 0.12, unit: 'MTR' },
  { code: '4010600100', desc: 'WIRE CU 0.5 2UEW MW-75C', usage: 0.002, unit: 'KGM' }
]);
const NEW = doc('2870627900', '003', '2026-06-26', [
  { code: '3220130200', desc: 'TAPE PLE 6mm #1350F-1 YEL', usage: 0.15, unit: 'MTR' },
  { code: '4010600100', desc: 'WIRE CU 0.5 2UEW MW-75C', usage: 0.002, unit: 'KGM' },
  { code: '3512142900', desc: 'CARTON PAPER 495*295*205', usage: 0.00625, unit: 'PCE',
    uomConfirmed: false, uomWhy: 'เชื่อว่าเป็นต่อ 1,000 ชิ้น' }
], { unconfirmed: [{ code: '3512142900' }] });

console.log('=== A. แปลงเป็นแถวที่เก็บได้ ===');
const rowsOld = makeBomRows(OLD);
ok('ได้ครบทุกบรรทัด', rowsOld.length === 2);
ok('id ผูก P/N กับรหัสเข้าด้วยกัน', rowsOld[0].id === bomId('2870627900', '3220130200'),
   rowsOld[0].id);
ok('เก็บ REV กับวันที่มีผลไว้ด้วย',
   rowsOld[0].rev === '002' && rowsOld[0].valid_from === '2022-08-10');
ok('เอกสารที่อ่านไม่ได้คืนแถวว่าง', makeBomRows({ ok: false }).length === 0);

console.log('\n=== B. นำเข้า REV ใหม่ = เพิ่มเป็นรุ่นตามวันที่มีผล ไม่ผสมกับรุ่นเดิม (BOM หลายรุ่น 29 พ.ย. 2026) ===');
const plan = importPlan([NEW], rowsOld);
ok('บอกว่าจะเข้ามากี่บรรทัด', plan.perPn[0].incoming === 3, String(plan.perPn[0].incoming));
ok('วันที่มีผลต่างจากรุ่นเดิม = รุ่นใหม่ ไม่แทนของเดิม (replacing 0)', plan.perPn[0].replacing === 0, String(plan.perPn[0].replacing));
ok('ไฟล์วันที่มีผลเดียวกับรุ่นเดิม = แทนรุ่นนั้น บอกว่ากี่บรรทัด', importPlan([OLD], rowsOld).perPn[0].replacing === 2);
ok('รู้ว่าไม่ใช่ P/N ใหม่', plan.perPn[0].isNew === false);
ok('P/N ที่ไม่เคยมีถูกบอกว่าใหม่',
   importPlan([NEW], []).perPn[0].isNew === true);

// จำลองการนำเข้าจริง (app.js applyBom → writeVersions)
const wNew = writeVersions(rowsOld, makeBomRows(NEW), { now: '2026-11-29T00:00:00.000Z' });
const merged = [...rowsOld, ...wNew.rows, ...wNew.removed];
const vsB = versionsOfPn(merged, NEW.pn);
ok('เก็บเป็นสองรุ่น — รุ่นเดิม 2 บรรทัด · รุ่น REV ใหม่ 3 บรรทัด · ไม่ติดธงลบของเดิม',
   vsB.length === 2 && vsB[0].rows.length === 2 && vsB[1].rows.length === 3 && vsB[1].from === '2026-06-26' && wNew.removed.length === 0,
   JSON.stringify(vsB.map(v => [v.from, v.rows.length])));
ok('รุ่นล่าสุดไม่มีบรรทัดของ REV เก่าปน · ยอดของรหัสเดิมเป็นค่าใหม่',
   latestBomRows(merged).length === 3 && latestBomRows(merged).find(r => r.code === '3220130200').usage === 0.15);
ok('PO ก่อนวันที่มีผลยังได้สูตรเดิม · หลังจากนั้นได้สูตรใหม่',
   activeBomRowsOf(merged, NEW.pn, '2026-01-01').length === 2 && activeBomRowsOf(merged, NEW.pn, '2026-07-01').length === 3);
ok('ไม่มี id ซ้ำกัน', new Set(merged.map(r => r.id)).size === merged.length);
const wAgain = writeVersions(merged, makeBomRows({ ...NEW, lines: NEW.lines.slice(0, 2) }), { now: '2026-11-30T00:00:00.000Z' });
ok('นำเข้าไฟล์วันที่มีผลเดิมซ้ำ = แทนรุ่นนั้นทั้งรุ่น — บรรทัดที่ไม่มีในไฟล์ใหม่ติดธงลบ (ไม่ผสม) · รุ่นอื่นไม่โดน',
   wAgain.rows.length === 2 && wAgain.removed.length === 1 && wAgain.removed[0].deleted === true
   && wAgain.removed.every(r => r.valid_from === '2026-06-26'), JSON.stringify(wAgain.removed.map(r => r.id)));

console.log('\n=== C. ลากไฟล์เดิมเข้าซ้ำในรอบเดียว ===');
const dup = importPlan([NEW, NEW], []);
ok('เตือนว่ามี P/N ซ้ำในชุดที่ลากมา',
   dup.dupInBatch.length === 1 && dup.dupInBatch[0] === '2870627900',
   JSON.stringify(dup.dupInBatch));
ok('ไฟล์ที่อ่านไม่ได้ถูกแยกออกมา',
   importPlan([{ ok: false, error: 'พัง' }], []).failed.length === 1);

console.log('\n=== D. สรุปราย P/N ===');
const s = pnSummary(merged);
ok('รวมเป็น P/N เดียว', s.length === 1);
ok('นับบรรทัดถูก', s[0].lines === 3);
ok('นับ pack mat ได้จากคำอธิบาย', s[0].pack === 1, String(s[0].pack));
ok('นับบรรทัดที่หน่วยยังไม่ยืนยัน', s[0].unconfirmed === 1, String(s[0].unconfirmed));

console.log('\n=== E. P/N ที่ยังไม่มี pack mat — รายการที่ต้องขอ BOM ใหม่ ===');
const miss = pnsMissingPackMat(rowsOld);
ok('REV เก่าที่ไม่มีแพ็กกิ้งถูกจับ', miss.length === 1 && miss[0].pn === '2870627900',
   JSON.stringify(miss.map(m => m.pn)));
ok('REV ใหม่ที่มีแพ็กกิ้งแล้วไม่ถูกจับ', pnsMissingPackMat(merged).length === 0);

console.log('\n=== F. รหัสใน BOM ที่ยังไม่มีในทะเบียน ===');
const mats = [{ material_code: '3220130200' }, { material_code: '4010600100' }];
const unk = unknownCodes(merged, mats);
ok('เจอรหัสที่ขาด', unk.length === 1 && unk[0].code === '3512142900',
   JSON.stringify(unk.map(u => u.code)));
ok('บอกด้วยว่าใช้ใน P/N ไหน', unk[0].pns.includes('2870627900'));
ok('ไม่มีรหัสขาดเมื่อทะเบียนครบ',
   unknownCodes(merged, [...mats, { material_code: '3512142900' }]).length === 0);

console.log('\n=== G. รูปที่หน้าคีย์ใช้ ===');
const m = byPn(merged);
ok('จัดกลุ่มตาม P/N ได้', m.size === 1 && m.get('2870627900').size === 3);
ok('หาสูตรรายรหัสได้', m.get('2870627900').get('3512142900').usage === 0.00625);

console.log('\n=== H. ตั้งทะเบียนจาก BOM ===');
// ของจริงมีทั้งชื่อที่ SAP ตัดคนละที่ หน่วยไม่ตรงกัน และของทำเองที่อาจหลุดมา
const wild = makeBomRows(doc('2800404400', '006', '2022-09-15', [
  { code: '3220130200', desc: 'TAPE PLE 6mm #1350F-1 YEL', usage: 0.2, unit: 'MTR' },
  { code: '4020204800', desc: 'FLUX NON-CLEAN A83 ALPHA', usage: 0.01, unit: 'KGM' },
  { code: '2831524600', desc: 'BOBBIN+WIRE ASSY 28004044', usage: 1, unit: 'PCE' }
]));
const wild2 = makeBomRows(doc('2870599900', '004', '2023-01-01', [
  { code: '4020204800', desc: 'FLUX NON-CLEAN A83', usage: 0.02, unit: 'GRM' }
]));
const rPlan = registryPlan([...wild, ...wild2], [{ material_code: '3220130200',
  description: 'TAPE PLE 6mm #1350F-1 YEL', unit: 'MTR' }]);

ok('รหัสที่มีในทะเบียนแล้วไม่ถูกเสนอซ้ำ', !rPlan.rows.some(r => r.code === '3220130200'));
ok('ของทำเอง (ขึ้นต้น 28) ไม่ถูกเสนอ — กับดักเดียวกับ issue #26',
   !rPlan.rows.some(r => r.code === '2831524600'), JSON.stringify(rPlan.rows.map(r => r.code)));
ok('แต่บอกว่าข้ามอะไรไปบ้าง ไม่ใช่หายเงียบ',
   rPlan.inHouseSkipped.length === 1 && rPlan.inHouseSkipped[0] === '2831524600');
ok('เหลือของซื้อจริงตัวเดียว', rPlan.total === 1, String(rPlan.total));

const flux = rPlan.rows[0];
ok('ยกชื่อกับหน่วยจาก BOM มาให้', flux.desc === 'FLUX NON-CLEAN A83 ALPHA');
ok('เดาหมวดให้จากชื่อ', flux.category === 'CHEMICAL', flux.category);
ok('บอกว่ามาจาก P/N ไหนบ้าง', flux.pns.length === 2 && flux.nPn === 2);
ok('ชื่อไม่ตรงกันข้าม P/N ถูกติดธง และเก็บตัวอื่นไว้ให้เลือก',
   flux.descVaries && flux.otherDescs.includes('FLUX NON-CLEAN A83'));
// หน่วยไม่ตรงกันร้ายแรงกว่าชื่อไม่ตรง เพราะตัวเลขในสูตรจะคนละมาตราส่วน
ok('หน่วยไม่ตรงกันถูกติดธงและสรุปนับให้', flux.unitVaries && rPlan.unitVaries === 1,
   JSON.stringify(flux.units));

const dupPlan = registryPlan(wild2, [{ material_code: '9999999999',
  description: 'flux non-clean a83', unit: 'KGM' }]);
ok('ชื่อซ้ำกับรหัสที่มีอยู่แล้วถูกเตือน (เทียบแบบไม่สนตัวพิมพ์)',
   dupPlan.rows[0].dupDesc.includes('9999999999') && dupPlan.dupDesc === 1,
   JSON.stringify(dupPlan.rows[0].dupDesc));

const noU = registryPlan(makeBomRows(doc('2800000000', '001', '2024-01-01', [
  { code: '4090006500', desc: 'SOLDER BAR SN97/AG3', usage: 1, unit: '' }
])), []);
ok('ไม่มีหน่วยก็ยังเสนอได้ แต่ติดธงไว้', noU.rows[0].noUnit && noU.noUnit === 1);
ok('ไม่มีอะไรให้เพิ่มก็ตอบศูนย์ ไม่ใช่พัง', registryPlan([], []).total === 0);

console.log('\n=== สูตรที่หน้ารับเข้ากับหน้าจ่ายออกใช้กาง (issue #78) ===');
// เดิมหน้ารับเข้าไม่ตัดบรรทัดที่ลบแล้ว แต่หน้าจ่ายออกตัด — สองหน้ากางไม่เท่ากัน · เลขสมมติ
const bomAll = [
  { pn: '5267', code: '3220130200', usage: 1, deleted: false },
  { pn: '5267', code: '4090050100', usage: 2, deleted: true },     // ลบแล้ว (ติดธง แถวยังอยู่)
  { pn: 5267,   code: '5301000100', usage: 3 },                    // P/N เป็นตัวเลข · ไม่มีธง deleted
  { pn: '9999', code: '3220130200', usage: 4, deleted: false }
];
const got5267 = activeBomRowsOf(bomAll, '5267').map(r => r.code);
ok('ได้เฉพาะบรรทัดของ P/N นั้น ไม่ปนของ P/N อื่นที่ใช้รหัสเดียวกัน',
   activeBomRowsOf(bomAll, '5267').every(r => String(r.pn) === '5267') && !activeBomRowsOf(bomAll, '5267').some(r => r.usage === 4));
ok('ตัดบรรทัดที่ลบแล้วออก', !got5267.includes('4090050100'), got5267.join(','));
ok('P/N ที่เป็นตัวเลขกับข้อความเทียบเท่ากัน', got5267.includes('5301000100') && activeBomRowsOf(bomAll, 5267).length === 2,
   got5267.join(','));
ok('ไม่มีสูตรหรือยังไม่ได้โหลด ก็ไม่พัง', activeBomRowsOf([], '5267').length === 0 && activeBomRowsOf(null, '5267').length === 0);

// เจ้าของ 16 ก.ย. 2026: Kit List ไม่ใช่ตัวกำหนดยอดตามสูตร — มีในสูตรเมื่อไหร่ ต้องขึ้นทุกแถวทั้งสองหน้า
const rq = [{ pn: 'PN-A', code: 'C-TAPE7', usage: 0.07 }, { pn: 'PN-A', code: 'C-TAPE4', usage: 0.1 }];
ok('ยอดตามสูตร = ต่อชิ้น × จำนวนสั่ง', reqmtOf(rq, 'C-TAPE7', 3) === 0.21, String(reqmtOf(rq, 'C-TAPE7', 3)));
ok('ปัดห้าตำแหน่ง ไม่ใช่ 0.30000000000000004 (A2)', reqmtOf(rq, 'C-TAPE4', 3) === 0.3, String(reqmtOf(rq, 'C-TAPE4', 3)));
ok('รหัสที่ไม่มีในสูตร = ไม่มียอดตามสูตร ไม่ใช่ศูนย์', reqmtOf(rq, 'C-ไม่มี', 3) === null);
ok('ยังไม่ใส่จำนวนสั่ง = ว่าง ไม่ใช่ศูนย์',
   reqmtOf(rq, 'C-TAPE4', null) === null && reqmtOf(rq, 'C-TAPE4', 0) === null && reqmtOf(rq, 'C-TAPE4', '') === null);
ok('จำนวนสั่งที่มาเป็นข้อความก็คิดได้ (ช่องกรอกคืนข้อความ)', reqmtOf(rq, 'C-TAPE4', '3') === 0.3);
ok('รหัสที่เป็นตัวเลขเทียบเท่าข้อความ', reqmtOf([{ pn: 'P', code: 5301000100, usage: 2 }], '5301000100', 2) === 4);
ok('สูตรว่างหรือยังไม่ได้โหลด ก็ไม่พัง', reqmtOf([], 'C-TAPE4', 3) === null && reqmtOf(null, 'C-TAPE4', 3) === null);

console.log('\n=== ตั้ง BOM ทั้งใบจาก hard copy (เจ้าของสั่ง 10 ต.ค. 2026) ===');
{
  const mats = [{ material_code: '9100000101', description: 'TAPE', unit: 'MTR' },
                { material_code: '9100000102', description: 'BOBBIN', unit: 'PCE' }];
  const NOW = '2026-10-10T03:00:00.000Z';
  const P = (inp, ex = []) => manualBomPlan(inp, ex, { materials: mats, now: NOW });
  const a = P({ pn: '9900000001', rev: 'C', valid_from: '2026-10-10', by: 'สมชาย',
                lines: [{ code: '9100000101', qty: 0.12 }, { code: '', qty: null }, { code: '9100000102', qty: 1 }] });
  ok('ยอดต่อชิ้น — ได้แถวครบ เติมชื่อ/หน่วยจากทะเบียน · แถวว่างข้าม', a.ok && a.rows.length === 2
     && a.rows[0].desc === 'TAPE' && a.rows[0].unit === 'MTR' && a.rows[0].usage === 0.12 && a.isNew, JSON.stringify(a.errors));
  ok('แถวที่ได้ — id/pn/rev/วันที่มีผล · ติดธงแก้มือ (source ขึ้นต้น มือ) · ยืนยันหน่วยแล้ว',
     a.rows[0].id === bomVerId('9900000001', '2026-10-10', '9100000101') && a.rows[0].rev === 'C' && a.rows[0].valid_from === '2026-10-10'
     && a.rows[0].source.startsWith('มือ') && a.rows[0].uomConfirmed === true && manualRowsOf(a.rows, ['9900000001']).length === 2);
  const t = P({ pn: 'PN-T', mode: 'total', order: 500, lines: [{ code: '9100000101', qty: 60 }, { code: '9100000102', qty: 500 }] });
  ok('ยอดรวมทั้งใบ ÷ จำนวนสั่ง = ต่อชิ้น', t.ok && t.rows[0].usage === 0.12 && t.rows[1].usage === 1, JSON.stringify(t.rows.map(r => r.usage)));
  ok('ยอดรวมแต่ไม่ใส่จำนวนสั่ง = บอกให้ใส่', !P({ pn: 'PN-T', mode: 'total', lines: [{ code: '9100000101', qty: 60 }] }).ok);
  const d = P({ pn: 'PN-D', lines: [{ code: '9100000101', qty: 0.1 }, { code: '9100000101', qty: 0.05 }] });
  ok('รหัสเดียวกันหลายแถว — รวมยอด นับจำนวนบรรทัด', d.ok && d.rows.length === 1 && d.rows[0].usage === 0.15 && d.rows[0].lines === 2);
  const bad = P({ pn: '', lines: [{ code: '9100000101', qty: 0 }, { code: '2800000001', qty: 1 }, { code: '', qty: 3 },
                                  { code: '9999', qty: 1 }] });
  ok('ข้อผิดบอกเป็นรายแถว — ไม่มี P/N · ยอดศูนย์ · ของทำเอง 28 · ไม่มีรหัส · ไม่มีหน่วย',
     !bad.ok && bad.errors.some(e => e.i === -1) && bad.errors.some(e => e.i === 0) && bad.errors.some(e => e.i === 1 && /28/.test(e.why))
     && bad.errors.some(e => e.i === 2) && bad.errors.some(e => e.i === 3 && /หน่วย/.test(e.why)), JSON.stringify(bad.errors));
  const w = P({ pn: 'PN-W', lines: [{ code: '9999', qty: 1, unit: 'pce' }] });
  ok('รหัสที่ไม่มีในทะเบียน — เตือน ไม่บล็อก · หน่วยเป็นตัวใหญ่', w.ok && w.warns.length === 1 && w.rows[0].unit === 'PCE');
  ok('รหัสนอกทะเบียน คีย์ซ้ำหน่วยไม่ตรงกัน = ผิด', !P({ pn: 'X', lines: [{ code: '9999', qty: 1, unit: 'PCE' }, { code: '9999', qty: 1, unit: 'KGM' }] }).ok);   // รหัสนอกทะเบียน — ในทะเบียนหน่วยมาจากทะเบียนเสมอ ชนกันไม่ได้
  const old = [
    { id: bomId('PN-R', '9100000101'), pn: 'PN-R', code: '9100000101', usage: 0.1, unit: 'MTR' },
    { id: bomId('PN-R', '9100000102'), pn: 'PN-R', code: '9100000102', usage: 1, unit: 'PCE' },
    { id: bomId('PN-R', '9100000103'), pn: 'PN-R', code: '9100000103', usage: 2, unit: 'PCE' },
    { id: bomId('PN-R', '9100000104'), pn: 'PN-R', code: '9100000104', usage: 5, unit: 'PCE', deleted: true },
    { id: bomId('PN-X', '9100000101'), pn: 'PN-X', code: '9100000101', usage: 9, unit: 'MTR' }];
  const r = P({ pn: 'PN-R', lines: [{ code: '9100000101', qty: 0.12 }, { code: '9100000102', qty: 1 }, { code: '9100000105', qty: 3, unit: 'PCE' }] }, old);
  ok('P/N ที่มีอยู่ วันที่มีผลใหม่ = เพิ่มเป็นรุ่นใหม่ เทียบกับรุ่นที่ใช้อยู่: เปลี่ยนยอด 1 · เท่าเดิม 1 · เพิ่ม 1 · ตัดออก 1',
     r.ok && !r.isNew && r.replacing === 0 && r.removed.length === 0 && r.from === '2026-10-10' && r.to === '' && r.basis === ''
     && r.diff.changed.length === 1 && r.diff.changed[0].from === 0.1 && r.diff.changed[0].to === 0.12
     && r.diff.same === 1 && r.diff.added.join() === '9100000105' && r.diff.removed.join() === '9100000103', JSON.stringify(r.diff));
  const oldSame = old.map(x => ({ ...x, valid_from: '2026-10-10' }));
  const rs = P({ pn: 'PN-R', kind: 'fix', valid_from: '2026-10-10', lines: [{ code: '9100000101', qty: 0.12 }, { code: '9100000102', qty: 1 }, { code: '9100000105', qty: 3, unit: 'PCE' }] }, oldSame);
  ok('แก้ไขรุ่นนี้ = แทนรุ่นวันเดียวกัน · บรรทัดที่ตัดออก = ติดธง deleted ไม่ลบทิ้ง (B1) · ที่ลบไปแล้วไม่นับซ้ำ · P/N อื่นไม่โดน',
     rs.ok && rs.kind === 'fix' && rs.replacing === 3 && rs.removed.length === 3 && rs.removed.every(x => x.deleted === true && x.pn === 'PN-R' && x.imported_at === NOW)
     && rs.removed.some(x => x.id === bomId('PN-R', '9100000103')), JSON.stringify(rs.removed.map(x => x.id)));
  const later = [...old, { id: bomVerId('PN-R', '2026-12-01', '9100000101'), pn: 'PN-R', code: '9100000101', usage: 1, unit: 'MTR', valid_from: '2026-12-01' }];
  const rb = P({ pn: 'PN-R', valid_from: '2026-09-01', lines: [{ code: '9100000101', qty: 0.12 }] }, later);
  ok('ย้อนวันที่ใส่รุ่นเก่า (แก้ PO ที่โดนสูตรใหม่ไปแล้ว) — บอกช่วงที่มีผล "ถึงก่อน" รุ่นถัดไป', rb.from === '2026-09-01' && rb.to === '2026-12-01', JSON.stringify([rb.from, rb.to]));
  ok('วันที่มีผลไม่ใส่ = วันนี้ · ใส่ผิดรูป = ผิด', P({ pn: 'Q', lines: [{ code: '9100000101', qty: 1 }] }).rows[0].valid_from === '2026-10-10'
     && !P({ pn: 'Q', valid_from: '10/10/2026', lines: [{ code: '9100000101', qty: 1 }] }).ok);
  ok('ไม่มีบรรทัดเลย = ผิด', !P({ pn: 'Q', lines: [{ code: '', qty: null }] }).ok);
}

console.log('\n=== hard copy — ชื่อ/หน่วยจากทะเบียน · ข้อสังเกตผู้ตรวจ #127 ===');
{
  const mats = [{ material_code: '9100000101', description: 'TAPE', unit: 'MTR' }];
  const P = (inp, o = {}) => manualBomPlan(inp, [], { materials: mats, now: '2026-10-09T20:00:00.000Z', ...o });
  const a = P({ pn: 'Q', lines: [{ code: '9100000101', qty: 1, desc: 'พิมพ์ผิด', unit: 'KGM' }] });
  ok('รหัสที่มีในทะเบียน — ชื่อกับหน่วยมาจากทะเบียนเสมอ ไม่ใช่ที่คีย์ (พนักงานคีย์แค่รหัสกับจำนวน)',
     a.ok && a.rows[0].desc === 'TAPE' && a.rows[0].unit === 'MTR');
  const b = P({ pn: 'Q', lines: [{ code: '9999', qty: 2, unit: 'pce' }] });
  ok('รหัสที่ไม่มีในทะเบียน — ใช้หน่วยที่คีย์เอง + เตือน', b.ok && b.rows[0].unit === 'PCE' && b.warns.length === 1);
  const c = P({ pn: 'Q', lines: [{ code: '9999', qty: 2 }] });
  ok('ไม่มีในทะเบียนและไม่ได้คีย์หน่วย = ผิด และไม่โผล่ซ้ำในกล่องเตือน (ข้อ ช) · ข้อความบอกทางออก (ข้อ ซ)',
     !c.ok && c.warns.length === 0 && /ใส่หน่วย/.test(c.errors[0].why));
  ok('ไม่มีรหัสแต่มียอด — ข้อความบอกทางออก (ข้อ ซ)', /ลบแถว/.test(P({ pn: 'Q', lines: [{ code: '', qty: 3 }] }).errors[0].why));
  const t = P({ pn: 'Q', mode: 'total', order: 3, lines: [{ code: '9100000101', qty: 1 }, { code: '', qty: null }] });
  ok('ยอดต่อชิ้นรายแถวคืนมาให้จอโชว์ — ค่าเดียวกับที่บันทึก (ข้อ ง)', t.lineUsage[0] === t.rows[0].usage && t.lineUsage[1] === null);
  ok('วันที่ว่าง = วันนี้ตามเวลาไทยที่ส่งมา ไม่ใช่วันที่ UTC (ข้อ จ — 03:00 น. ไทย = 20:00Z เมื่อวาน)',
     P({ pn: 'Q', lines: [{ code: '9100000101', qty: 1 }] }, { today: '2026-10-10' }).rows[0].valid_from === '2026-10-10');
  const fut = P({ pn: 'Q', valid_from: '2026-10-11', lines: [{ code: '9100000101', qty: 1 }] }, { today: '2026-10-10' });
  ok('วันที่มีผลเป็นวันอนาคต = ผิด บันทึกไม่ได้ · วันนี้/ย้อนหลังได้ (เจ้าของสั่ง 27 พ.ย. 2026)',
     !fut.ok && /ยังไม่ถึง/.test(fut.errors[0].why)
     && P({ pn: 'Q', valid_from: '2026-10-10', lines: [{ code: '9100000101', qty: 1 }] }, { today: '2026-10-10' }).ok
     && P({ pn: 'Q', valid_from: '2026-01-02', lines: [{ code: '9100000101', qty: 1 }] }, { today: '2026-10-10' }).ok);
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ช่องชื่อไม่ให้พิมพ์ · ป้าย P/N ใหม่ (ข้อ ฉ) · ต่อชิ้นมาจาก plan ไม่คิดซ้ำในเทมเพลต (ข้อ ง)',
     !html.includes('v-model.trim="l.desc"') && html.includes('P/N ใหม่ — ยังไม่มีสูตรในเครื่อง')
     && html.includes('nbPlan.lineUsage[i]') && !html.includes('l.qty / nb.order'));
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  // registryPlan ย้ายไปป้อน bomCodeRows (ผู้ตรวจ #219 รอบ 1 ข้อ 2) — ยังไม่นับบรรทัดที่ลบแล้วเหมือนเดิม
  // เพราะ latestRowPerCode เดินผ่าน bomVersions ที่ตัด deleted ให้อยู่แล้ว (เทสหมวด W3 คุมไว้ด้วยการรันจริง)
  ok('ตัวเลขสรุปหน้า BOM ไม่นับบรรทัดที่ลบแล้ว (ข้อ ค)',
     /pnSummary\(bomLive\.value\)/.test(app) && /pnsMissingPackMat\(bomLive\.value\)/.test(app)
     && /registryPlan\(bomCodeRows\.value/.test(app)
     && latestRowPerCode([{ id: 'X|a', pn: 'X', code: 'a', usage: 1, valid_from: '2026-01-01', deleted: true }]).length === 0);
}

console.log('\n=== hard copy — ข้อสังเกตผู้ตรวจ #127 รอบ 2 ===');
{
  const mats = [{ material_code: '9100000101', description: 'TAPE', unit: 'MTR' }];
  const P = (inp, ex = []) => manualBomPlan(inp, ex, { materials: mats, now: '2026-10-10T03:00:00.000Z' });
  ok('ยอดรวมแต่ยังไม่ใส่จำนวนสั่ง — ต่อชิ้นเป็น null (จอโชว์ —) ไม่ใช่ 0 (ข้อ 1)',
     P({ pn: 'Q', mode: 'total', lines: [{ code: '9100000101', qty: 5 }] }).lineUsage[0] === null);
  const h = P({ pn: 'Q', lines: [{ code: '2800000001', qty: 1 }] });
  ok('ของทำเอง 28 — ติดชนิด inhouse ให้จอแยกป้ายได้ (ข้อ 2)', h.errors.some(e => e.i === 0 && e.kind === 'inhouse'));
  const old = [{ id: 'PN|abc1', pn: 'PN', code: 'abc1', usage: 1, unit: 'PCE', valid_from: '2026-10-10' }];   // รุ่นวันเดียวกัน (วันที่ว่าง = วันนี้)
  const r = P({ pn: 'PN', lines: [{ code: 'ABC1', qty: 2, unit: 'PCE' }] }, old);
  ok('แถวเดิมที่ id ต่าง (ตัวพิมพ์เล็กในฐาน) ถูกติดธงลบ — ไม่เหลือสองแถว active ของรหัสเดียวกัน (ข้อ 6)',
     r.rows.length === 1 && r.removed.length === 1 && r.removed[0].id === 'PN|abc1' && r.diff.removed.length === 0
     && r.diff.changed.length === 1, JSON.stringify({ rows: r.rows.map(x => x.id), removed: r.removed.map(x => x.id), diff: r.diff }));
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('เลือกจากตัวเลือกได้เฉพาะของแถวนั้น (ข้อ 3) · ลบแถวแล้วปิดตัวเลือก (ข้อ 4) · รายการ P/N ไม่นับที่ลบหมดแล้ว (ข้อ 5)',
     app.includes('nbSug.i === i && nbSugList.value.length') && html.includes('@click="nbRemove(i)"')
     && /bomPnCodes = computed\(\(\) => \[\.\.\.new Set\(bomLive\.value/.test(app));
}

console.log('\n=== hard copy — เปลี่ยนรหัสของแถว ชื่อ/หน่วยเดิมต้องไม่ติดไปด้วย (ผู้ตรวจ #127 รอบ 3) ===');
{
  // ดึงตัวฟังก์ชันจริงจาก app.js มารัน — ผูกกับพฤติกรรม ไม่ใช่ข้อความในซอร์ส
  const src = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const bodyOf = (name) => {
    const at = src.indexOf(`function ${name}(`);
    if (at < 0) throw new Error(`หาไม่เจอใน app.js: ${name}`);
    let depth = 0;
    for (let j = src.indexOf('{', at); j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) return src.slice(at, j + 1);
    }
    throw new Error(`ปิดวงเล็บไม่ครบ: ${name}`);
  };
  const nbTypingOf = (nb, nbSug) => new Function('nb', 'nbSug', `${bodyOf('nbTyping')}\nreturn nbTyping;`)(nb, nbSug);

  const mats = [{ material_code: '9100000101', description: 'TAPE 6MM', unit: 'MTR' }];
  const P = (lines) => manualBomPlan({ pn: 'Q', lines }, [], { materials: mats, now: '2026-10-10T03:00:00.000Z', today: '2026-10-10' });

  // เส้นทางของจริง: กด "คีย์ทั้งใบใหม่" → แถวโหลดมาพร้อมชื่อ/หน่วยจากสูตรเดิม → พนักงานพิมพ์รหัสใหม่ทับ
  const nb = { lines: [{ code: '9100000101', desc: 'TAPE 6MM', qty: 1, unit: 'MTR', note: '' }] };
  const nbSug = { i: -1, k: 4 };
  nb.lines[0].code = '7777777777';          // รหัสใหม่ที่ยังไม่มีในทะเบียน
  nbTypingOf(nb, nbSug)(0);                 // @input ของช่องรหัสแถวนั้น
  ok('พิมพ์รหัสทับ → ล้างชื่อ/หน่วยของแถวนั้น และตัวเลือกย้ายมาแถวนี้',
     nb.lines[0].desc === '' && nb.lines[0].unit === '' && nbSug.i === 0 && nbSug.k === 0, JSON.stringify(nb.lines[0]));
  const after = P(nb.lines);
  ok('รหัสนอกทะเบียนที่พิมพ์ทับ = ด่าน "ไม่มีหน่วย" ทำงาน ไม่ใช่บันทึกด้วยหน่วยของรหัสเดิมเงียบ ๆ',
     !after.ok && after.errors.some(e => e.i === 0 && /ไม่มีหน่วย/.test(e.why)), JSON.stringify({ ok: after.ok, rows: after.rows, errors: after.errors }));

  // แถวที่โหลดมาแล้วไม่แตะช่องรหัส ต้องเก็บชื่อ/หน่วยเดิมไว้ (รหัสนอกทะเบียนที่บันทึกไว้แล้วห้ามเสียหน่วย)
  const keep = P([{ code: '7777777777', desc: 'ของเดิม', qty: 2, unit: 'PCE', note: '' }]);
  ok('ไม่แตะช่องรหัส = ชื่อ/หน่วยเดิมของแถวยังอยู่ (nbTyping ไม่ถูกเรียก)',
     keep.ok && keep.rows[0].desc === 'ของเดิม' && keep.rows[0].unit === 'PCE', JSON.stringify(keep.rows));

  // พิมพ์ทับด้วยรหัสที่มีในทะเบียน — ชื่อ/หน่วยมาจากทะเบียนเสมอ การล้างจึงไม่ทำให้เสียอะไร
  const nb2 = { lines: [{ code: '7777777777', desc: 'ของเดิม', qty: 1, unit: 'PCE', note: '' }] };
  nb2.lines[0].code = '9100000101';
  nbTypingOf(nb2, { i: -1, k: 0 })(0);
  const good = P(nb2.lines);
  ok('พิมพ์ทับด้วยรหัสในทะเบียน = ได้ชื่อ/หน่วยของรหัสใหม่',
     good.ok && good.rows[0].desc === 'TAPE 6MM' && good.rows[0].unit === 'MTR', JSON.stringify(good.rows));

  let threw = false;
  try { nbTypingOf({ lines: [] }, { i: -1, k: 0 })(3); } catch { threw = true; }
  ok('แถวนั้นถูกลบไปแล้วระหว่างพิมพ์ = ไม่ระเบิด', !threw);
}

console.log('\n=== hard copy — ปุ่ม 🔍 เลือกรหัสใหม่ หน่วยเดิมต้องไม่ติดไปด้วย (ผู้ตรวจ #127 รอบ 4) ===');
{
  // ดึง choosePick + nbFill ตัวจริงจาก app.js มารัน แล้วส่งผลต่อเข้า manualBomPlan (วิธีเดียวกับรอบ 3)
  const src = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const bodyOf = (name) => {
    const at = src.indexOf(`function ${name}(`);
    if (at < 0) throw new Error(`หาไม่เจอใน app.js: ${name}`);
    let depth = 0;
    for (let j = src.indexOf('{', at); j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) return src.slice(at, j + 1);
    }
    throw new Error(`ปิดวงเล็บไม่ครบ: ${name}`);
  };
  // ทะเบียน: 01 มีหน่วย · 09 มีอยู่แต่หน่วยว่าง (income-bom ใส่ unit:'' ให้หน่วยที่แปลงไม่ได้) · 11 มีหน่วย
  const mats = [
    { material_code: '9100000101', description: 'TAPE 6MM', unit: 'MTR' },
    { material_code: '9100000109', description: 'SOLVENT X', unit: '' },
    { material_code: '9100000111', description: 'BOX', unit: 'PCE' },
  ];
  const matOf = code => mats.find(m => String(m.material_code).trim().toUpperCase() === String(code || '').trim().toUpperCase());
  const nbFill = new Function('matOf', `${bodyOf('nbFill')}\nreturn nbFill;`)(matOf);
  const P = (lines) => manualBomPlan({ pn: 'Q', lines }, [], { materials: mats, now: '2026-10-10T03:00:00.000Z', today: '2026-10-10' });
  // สิ่งที่ choosePick ต้องมีรอบตัว — แถว nb เท่านั้นที่เทสนี้สนใจ ทางอื่นใส่ของหลอกไว้ให้ไม่ระเบิด
  const pickOf = (nb) => {
    const pick = { value: null };
    const noop = () => {};
    const fn = new Function('pick', 'mk', 'onMkCode', 'bomEdit', 'onBomCode', 'nb', 'nbFill',
      'outLines', 'fillOutLine', 'inLines', 'fillInLine', 'fillLine',
      `${bodyOf('choosePick')}\nreturn choosePick;`)(
      pick, {}, noop, { value: {} }, noop, nb, nbFill,
      { value: [] }, noop, { value: [] }, noop, noop);
    return { pick, choosePick: fn };
  };

  // A) แถวมีรหัสที่ทะเบียนบอกหน่วย MTR → กด 🔍 → เลือกรหัสที่ทะเบียนยังไม่มีหน่วย
  const nbA = { lines: [{ code: '9100000101', desc: 'TAPE 6MM', qty: 3, unit: 'MTR', note: '' }] };
  const A = pickOf(nbA);
  A.pick.value = nbA.lines[0];
  A.choosePick({ material_code: '9100000109' });
  ok('🔍 เลือกรหัสที่ทะเบียนไม่มีหน่วย → หน่วยของรหัสเดิมไม่ค้าง (ชื่อมาจากทะเบียน)',
     nbA.lines[0].code === '9100000109' && nbA.lines[0].unit === '' && nbA.lines[0].desc === 'SOLVENT X',
     JSON.stringify(nbA.lines[0]));
  const rA = P(nbA.lines);
  ok('A) ด่าน "ไม่มีหน่วย" ทำงาน ไม่ใช่บันทึกด้วยหน่วย MTR ของรหัสเดิมเงียบ ๆ',
     !rA.ok && rA.errors.some(e => e.i === 0 && /ไม่มีหน่วย/.test(e.why)),
     JSON.stringify({ ok: rA.ok, rows: rA.rows, errors: rA.errors }));

  // B) แถวเป็นรหัสนอกทะเบียนที่พนักงานคีย์หน่วยเอง → 🔍 → เลือกรหัสที่ทะเบียนไม่มีหน่วย
  const nbB = { lines: [{ code: '7777777777', desc: '', qty: 2, unit: 'KGM', note: '' }] };
  const B = pickOf(nbB);
  B.pick.value = nbB.lines[0];
  B.choosePick({ material_code: '9100000109' });
  const rB = P(nbB.lines);
  ok('B) หน่วยที่พนักงานคีย์ให้รหัสเดิม ไม่ติดไปกับรหัสที่เลือกใหม่',
     nbB.lines[0].unit === '' && !rB.ok && rB.errors.some(e => e.i === 0 && /ไม่มีหน่วย/.test(e.why)),
     JSON.stringify({ line: nbB.lines[0], ok: rB.ok, errors: rB.errors }));

  // C) เส้นทางปกติ — เลือกรหัสที่ทะเบียนมีหน่วย ต้องยังได้ชื่อ/หน่วยของรหัสใหม่ครบ
  const nbC = { lines: [{ code: '9100000101', desc: 'TAPE 6MM', qty: 4, unit: 'MTR', note: '' }] };
  const C = pickOf(nbC);
  C.pick.value = nbC.lines[0];
  C.choosePick({ material_code: '9100000111' });
  const rC = P(nbC.lines);
  ok('C) เลือกรหัสที่ทะเบียนมีหน่วย = ได้ชื่อ/หน่วยของรหัสใหม่ บันทึกได้ตามปกติ',
     rC.ok && rC.rows[0].code === '9100000111' && rC.rows[0].desc === 'BOX' && rC.rows[0].unit === 'PCE',
     JSON.stringify(rC.rows));

  // แถวที่โหลดมาจากสูตรเดิมแล้วไม่กด 🔍 ต้องไม่เสียหน่วย — ห้ามย้ายการล้างไปไว้ใน nbFill
  const keepLine = { code: '7777777777', desc: 'ของเดิม', qty: 2, unit: 'PCE', note: '' };
  nbFill(keepLine);
  ok('nbFill เองยังไม่ล้าง — แถวเดิมที่เป็นรหัสนอกทะเบียน (nbLoadCurrent เรียก forEach(nbFill)) ไม่เสียหน่วย',
     keepLine.desc === 'ของเดิม' && keepLine.unit === 'PCE', JSON.stringify(keepLine));
}

console.log('\n=== BOM hard copy — รหัสพิมพ์ค้างครึ่งเดียว (เจ้าของสั่ง 19 ต.ค. 2026) ===');
{
  const mats = [{ material_code: '9100000101', description: 'TAPE', unit: 'MTR' }];
  const P = (lines) => manualBomPlan({ pn: 'Q', lines }, [], { materials: mats, now: '2026-10-19T03:00:00.000Z', today: '2026-10-19' });
  const a = P([{ code: '0910', qty: 1 }]);
  ok('ไม่มีในทะเบียน + ไม่มีหน่วย = บอกให้พิมพ์รหัสให้ครบ (ไม่ชวนใส่หน่วยอย่างเดียว)',
     !a.ok && /พิมพ์รหัสให้ครบ/.test(a.errors[0].why) && /ไม่มีหน่วย/.test(a.errors[0].why), a.errors[0] && a.errors[0].why);
  const b = P([{ code: '0910', qty: '' }]);
  ok('ไม่มีในทะเบียน + ไม่มียอด = บอกด้วยว่ารหัสไม่มีในทะเบียน', !b.ok && /ไม่มีในทะเบียน/.test(b.errors[0].why));
  const c = P([{ code: '9100000101', qty: '' }]);
  ok('มีในทะเบียน + ไม่มียอด = ข้อความเดิม ไม่พูดเรื่องทะเบียน', !c.ok && !/ไม่มีในทะเบียน/.test(c.errors[0].why));
}

console.log('\n=== V. BOM หลายรุ่น — PO ใช้สูตรตามวันที่ของ PO (เจ้าของเลือก 28 พ.ย. 2026) ===');
{
  const { bomVersions, versionAt, bomVerId, isVersionedRow, bomIndex } = await import('../v2/master/bom.js');
  const { poHeader, poHeaderIndex } = await import('../v2/master/po-kit.js');
  const { shortAll, overAll } = await import('../v2/master/follow.js');
  const { mrpRows, stockPnRows } = await import('../v2/master/mrp.js');
  const { poStocks } = await import('../v2/core/balance.js');
  const A = '9100000701', B = '9100000702', C = '9100000703', EN = 'TUE-H';
  const leg = (code, usage, vf) => ({ id: bomId('PN-V', code), pn: 'PN-V', code, usage, valid_from: vf });
  const ver = (code, usage, vf, x = {}) => ({ id: bomVerId('PN-V', vf, code), pn: 'PN-V', code, usage, valid_from: vf, ...x });
  // รุ่นเดิม (แถวแบบเดิม · valid_from คนละวันเพราะเคยแก้ทีละบรรทัด) + รุ่นใหม่ 20 พ.ย. ที่เพิ่มรหัส C
  const rows = [leg(A, 2, '2026-08-01'), leg(B, 0.5, '2026-09-15'),
                ver(A, 2, '2026-11-20'), ver(B, 0.5, '2026-11-20'), ver(C, 1, '2026-11-20'),
                ver('9100000799', 9, '2026-11-20', { deleted: true })];

  ok('แยกแถวแบบเดิมกับแถวรุ่นใหม่จาก id', !isVersionedRow(rows[0]) && isVersionedRow(rows[2]));
  const vs = bomVersions(rows).get('PN-V');
  ok('แถวแบบเดิมรวมเป็นรุ่นเดียว (ไม่แยกตาม valid_from ของแต่ละแถว) · วันที่มีผล = valid_from ล่าสุดในก้อน',
     vs.length === 2 && vs[0].from === '2026-09-15' && vs[0].rows.length === 2 && vs[1].from === '2026-11-20',
     JSON.stringify(vs.map(v => [v.from, v.rows.length])));
  ok('ตัดแถวที่ลบแล้วออกจากรุ่น', vs[1].rows.length === 3);
  ok('versionAt: วันที่อยู่ในช่วงรุ่นไหนได้รุ่นนั้น · ตรงวันพอดีได้รุ่นใหม่',
     versionAt(vs, '2026-11-19') === vs[0] && versionAt(vs, '2026-11-20') === vs[1]);
  ok('versionAt: เก่ากว่ารุ่นแรก = รุ่นแรก (ไม่ใช่ไม่มีสูตร) · ไม่รู้วันที่ = รุ่นล่าสุด',
     versionAt(vs, '2025-01-01') === vs[0] && versionAt(vs, '') === vs[1] && versionAt([], '2026-01-01') === null);
  ok('activeBomRowsOf ตามวันที่ = bomIndex.rowsOf ตามวันที่',
     ['', '2026-01-01', '2026-11-19', '2026-11-20'].every(d =>
       JSON.stringify(activeBomRowsOf(rows, 'PN-V', d)) === JSON.stringify(bomIndex(rows).rowsOf('PN-V', d))));
  const ix = bomIndex(rows);
  ok('usageOf ตามวันที่: รหัสที่เพิ่มในรุ่นใหม่ ไม่มีในสูตรของ PO เก่า',
     ix.usageOf('PN-V', C, '2026-11-10') === null && ix.usageOf('PN-V', C, '2026-11-21') === 1 && ix.usageOf('PN-V', C) === 1);

  // แถวแบบเดิมเท่านั้น (ข้อมูลทุกเครื่องตอนนี้) = รุ่นเดียว = พฤติกรรมเดิมไม่ว่าวันไหน
  const onlyLeg = rows.slice(0, 2);
  ok('มีแต่แถวแบบเดิม = ทุกวันที่ได้บรรทัดชุดเดิมครบ (เท่ากับก่อนมีหลายรุ่น)',
     ['', '2020-01-01', '2026-08-02', '2099-01-01'].every(d => activeBomRowsOf(onlyLeg, 'PN-V', d).length === 2));

  // รุ่นเดิมกับรุ่นใหม่วันเดียวกัน = รุ่นเดียว · รหัสซ้ำใช้แถวรุ่นใหม่
  const same = [leg(A, 2, '2026-11-20'), ver(A, 3, '2026-11-20'), ver(C, 1, '2026-11-20')];
  const sv = bomVersions(same).get('PN-V');
  ok('แบบเดิมกับรุ่นใหม่วันเดียวกัน = รุ่นเดียว · รหัสซ้ำไม่เบิ้ล ใช้แถวรุ่นใหม่',
     sv.length === 1 && sv[0].rows.length === 2 && sv[0].rows.find(r => r.code === A).usage === 3);

  // วันที่ของ PO = วันแรกที่โผล่ในไฟล์ PO — ใบที่ทยอยส่งข้ามวันแก้สูตรต้องไม่พลิกไปใช้สูตรใหม่
  const poList = [
    { po: 'PO-OLD', pn: 'PN-V', qty: 10, date: '2026-11-10' }, { po: 'PO-OLD', pn: 'PN-V', qty: 10, date: '2026-11-25' },
    { po: 'PO-NEW', pn: 'PN-V', qty: 10, date: '2026-11-22' }];
  const look = poHeaderIndex(poList);
  ok('หัวใบ: date = วันล่าสุด (เหมือนเดิม) · since = วันแรกที่โผล่',
     look('PO-OLD').date === '2026-11-25' && look('PO-OLD').since === '2026-11-10' && look('PO-NEW').since === '2026-11-22');
  ok('poHeader กับ poHeaderIndex ให้ since เท่ากัน',
     ['PO-OLD', 'PO-NEW', 'ไม่มี'].every(p => JSON.stringify(poHeader(poList, p)) === JSON.stringify(look(p))));

  let n = 0;
  const mk = (kind, po, code, qty) => ({ id: 'V' + (++n), entity: EN, kind, doc_ref: po, material_code: code, qty, voided: false });
  const ents = [mk('receive', 'PO-OLD', A, 20), mk('receive', 'PO-OLD', B, 5),
                mk('receive', 'PO-NEW', A, 20), mk('receive', 'PO-NEW', B, 5)];
  // ── รหัสที่ไม่ได้อยู่ทุกรุ่น ตัดสินจากของที่ PO รับมาจริง (เจ้าของสั่ง 29 พ.ย. 2026) ──
  const sh = shortAll(ents, EN, { headerOf: look, bomRowsOf: ix.rowsOf });
  ok('ของขาด: รหัสใหม่ที่ยังไม่มีใบไหนรับ = ไม่ขึ้นขาดทั้ง PO เก่าและ PO ใหม่ (ไม่ให้ขึ้นเรื่องที่ต้องมาเคลียร์)',
     sh.length === 0, JSON.stringify(sh));
  const got = [...ents, mk('receive', 'PO-OLD', C, 4), mk('receive', 'PO-NEW', C, 10)];
  const sh2 = shortAll(got, EN, { headerOf: look, bomRowsOf: ix.rowsOf });
  ok('ของขาด: ใบที่รับรหัสใหม่มาแล้ว = อยู่ในสูตรของใบนั้น · PO เก่ารับมา 4 จาก 10 (ต่อชิ้นยืมจากรุ่นใหม่) = ขาด 6',
     sh2.length === 1 && sh2[0].po === 'PO-OLD' && sh2[0].code === C && sh2[0].short === 6, JSON.stringify(sh2));

  const ov = overAll(got, EN, { headerOf: look, usageOf: ix.usageOf, min: -Infinity });
  const ovOld = ov.find(r => r.po === 'PO-OLD' && r.code === C) || {};
  ok('ของเกิน: รหัสใหม่ที่ PO เก่ารับมา คิดยอดตามสูตรได้ (ไม่ขึ้น "ไม่มีรหัสนี้ในสูตร")',
     ovOld.why === '' && ovOld.bom_qty === 10 && ovOld.over === -6, JSON.stringify(ovOld));

  const mr = mrpRows(ents, EN, { poList, bomRowsOf: ix.rowsOf, today: '2026-11-28' });
  ok('แท็บ MRP: ยังไม่มีใบไหนรับรหัสใหม่ = ไม่มีบรรทัดรหัสใหม่ ไม่ขึ้นขาดทั้งสองใบ',
     mr.every(r => !r.lines.some(l => l.code === C) && r.nShort === 0), JSON.stringify(mr.map(r => r.lines)));
  const mr2 = mrpRows(got, EN, { poList, bomRowsOf: ix.rowsOf, today: '2026-11-28' });
  const m2 = po => mr2.find(r => r.po === po).lines.find(l => l.code === C) || {};
  ok('แท็บ MRP: ใบที่รับรหัสใหม่มาแล้ว = บรรทัดในสูตร ไม่ใช่ Over นอกสูตร (PO เก่าขาด · PO ใหม่ครบ)',
     m2('PO-OLD').state === 'short' && m2('PO-OLD').need === 10 && m2('PO-NEW').state === 'ok', JSON.stringify([m2('PO-OLD'), m2('PO-NEW')]));

  const sp = stockPnRows(poStocks(got, EN), { headerOf: look, bomRowsOf: ix.rowsOf }).find(r => r.pn === 'PN-V');
  const lc = sp.lines.find(l => l.code === C), la = sp.lines.find(l => l.code === A);
  ok('หน้าสต็อกราย P/N: รหัสใหม่คิดยอดตาม BOM ทุกใบที่รับมาแล้ว (เพดานจ่ายตาม BOM ใช้ได้กับ PO เก่าด้วย)',
     lc && lc.byPo.length === 2 && lc.byPo.every(b => b.need === 10) && lc.need === 20, JSON.stringify(lc));
  ok('หน้าสต็อกราย P/N: รหัสที่อยู่ทุกรุ่น คิดยอดตาม BOM ครบทุกใบ',
     la.byPo.length === 2 && la.need === 40 && la.usage === 2, JSON.stringify(la));
  const sp0 = stockPnRows(poStocks(ents, EN), { headerOf: look, bomRowsOf: ix.rowsOf }).find(r => r.pn === 'PN-V');
  ok('หน้าสต็อกราย P/N: ยังไม่มีใบไหนรับรหัสใหม่ = ไม่มีบรรทัดรหัสใหม่',
     !sp0.lines.some(l => l.code === C), JSON.stringify(sp0.lines.map(l => l.code)));

  // รหัสที่ถูกถอดออกในรุ่นใหม่ — ใช้กฎเดียวกัน
  const rm = bomIndex([leg(A, 2, '2026-09-15'), leg(B, 0.5, '2026-09-15'), ver(A, 2, '2026-11-20')]);
  const shRm = shortAll(ents.filter(e => !(e.doc_ref === 'PO-OLD' && e.material_code === B)), EN, { headerOf: look, bomRowsOf: rm.rowsOf });
  ok('รหัสที่ถูกถอดออก: PO เก่าที่ยังไม่ได้รับ = ไม่ขึ้นขาด', shRm.length === 0, JSON.stringify(shRm));
  const ovRm = overAll(ents, EN, { headerOf: look, usageOf: rm.usageOf, min: -Infinity }).find(r => r.po === 'PO-NEW' && r.code === B) || {};
  ok('รหัสที่ถูกถอดออก: PO ใหม่ที่ Delta ยังส่งมา = คิดตามสูตรเดิม ไม่ใช่นอกสูตร (ต่อชิ้นยืมจากรุ่นเดิม)',
     ovRm.why === '' && ovRm.bom_qty === 5 && ovRm.over === 0, JSON.stringify(ovRm));

  // รหัสที่อยู่ทุกรุ่นแต่ยอดต่อชิ้นเปลี่ยน — ยังใช้วันที่ตัดสิน ไม่ดูของที่รับ
  const ch = bomIndex([leg(A, 2, '2026-09-15'), ver(A, 3, '2026-11-20')]);
  ok('ยอดต่อชิ้นเปลี่ยน (รหัสอยู่ทุกรุ่น) = ตามวันที่ของ PO เสมอ',
     ch.usageOf('PN-V', A, '2026-11-10', () => false) === 2 && ch.usageOf('PN-V', A, '2026-11-22', () => true) === 3);
  ok('มีรุ่นเดียว = ของที่รับไม่มีผล (ทุกบรรทัดอยู่ครบ เท่ากับพฤติกรรมเดิม)',
     bomIndex(onlyLeg).rowsOf('PN-V', '2026-11-10', () => false).length === 2);
}

console.log('\n=== V-perf. ตัวเลือกรุ่นที่ template เรียกทุกรอบวาดจอ ต้องถามดัชนี (ผู้ตรวจ #216) ===');
{
  const { bomIndex, bomVerId } = await import('../v2/master/bom.js');
  const { bomExpect } = await import('../v2/master/weekly.js');
  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const A = '9100000701', B = '9100000702', C = '9100000703';
  const leg = (code, usage, vf) => ({ id: bomId('PN-V', code), pn: 'PN-V', code, usage, valid_from: vf });
  const ver = (code, usage, vf, x = {}) => ({ id: bomVerId('PN-V', vf, code), pn: 'PN-V', code, usage, valid_from: vf, ...x });

  // ⚠️ poSince ถูกเรียกจาก template หน้ารับเข้ารวมรายสัปดาห์ทุกแถวทุกรอบวาดจอ (3 ครั้งต่อแถว)
  //    poHeader กรองแล้วเรียงทั้งรายการ PO ทุกครั้ง — วัด 28 พ.ย. 2026: 0.1 ms → 120 ms ต่อรอบ
  ok('poSince ถาม poIdx (ดัชนีทำครั้งเดียว) ไม่ใช่ poHeader ที่กรองทั้งรายการ PO ทุกครั้ง',
     /const poSince = po => \(poIdx\.value\(po\) \|\| \{\}\)\.since \|\| ''/.test(app)
     && !/const poSince = [^\n]*poHeader\(/.test(app));
  ok('wkBomOf ถาม bomIdx.rowsOf ไม่ใช่ activeBomRowsOf ที่กรองทั้งตาราง BOM ทุกครั้ง',
     /const wkBomOf = l => bomExpect\(bomIdx\.value\.rowsOf\(l\.pn, poSince\(l\.po\)\), l\.pn, l\.code, l\.orderQty\)/.test(app)
     && !/const wkBomOf = [^\n]*activeBomRowsOf\(/.test(app));

  // สลับไปใช้ดัชนีแล้วเลขบนจอต้องเท่าเดิมทุกเคส (รวมรหัสนอกสูตร · ไม่รู้จำนวนสั่ง · P/N ไม่มีสูตร)
  const rows = [leg(A, 2, '2026-09-15'), leg(B, 0.5, '2026-09-15'),
                ver(A, 2, '2026-11-20'), ver(B, 0.5, '2026-11-20'), ver(C, 1, '2026-11-20'),
                ver('9100000799', 9, '2026-11-20', { deleted: true })];
  const ixp = bomIndex(rows);
  const cases = [];
  for (const pn of ['PN-V', 'PN-ไม่มี', '']) for (const code of [A, B, C, '9999999999'])
    for (const d of ['', '2026-11-10', '2026-11-20', '2099-01-01']) for (const q of [null, 0, 10, 7.5]) cases.push([pn, code, d, q]);
  const diff = cases.filter(([pn, code, d, q]) =>
    bomExpect(ixp.rowsOf(pn, d), pn, code, q) !== bomExpect(activeBomRowsOf(rows, pn, d), pn, code, q));
  ok(`ยอดตามสูตรของหน้ารับเข้ารวมรายสัปดาห์: ถามดัชนี = ถามแบบกรองทั้งตาราง (${cases.length} เคส)`,
     diff.length === 0, JSON.stringify(diff.slice(0, 3)));
}

console.log('\n=== W. บันทึกสูตรเป็นรุ่น (BOM หลายรุ่น ใบ 2/2 · 29 พ.ย. 2026) ===');
{
  const { incomePlan } = await import('../v2/master/income-bom.js');
  const L = (code, usage, vf, x = {}) => ({ id: bomId('PN-W', code), pn: 'PN-W', code, usage, unit: 'PCE', valid_from: vf, source: 'SAP x', ...x });
  // ก้อนแบบเดิม: แก้ทีละบรรทัดมาก่อน วันที่ไม่ตรงกัน → รุ่นเดียว วันที่ = 2026-09-15
  const base = [L('A', 1, '2026-08-01'), L('B', 2, '2026-09-15', { source: 'มือ · x' })];

  const e1 = makeManualRow({ id: base[0].id, pn: 'PN-W', code: 'A', usage: 5, from: '2026-09-15', by: 'ส' }, base);
  ok('แก้บรรทัดเดิมในรุ่นแบบเดิม = id เดิม · valid_from เดิม (ไม่เลื่อนวันที่ของทั้งรุ่น · ผู้ตรวจ #216 รอบ 3 ข้อ 4)',
     e1.id === base[0].id && e1.valid_from === '2026-08-01' && e1.usage === 5, JSON.stringify(e1));
  const e2 = makeManualRow({ pn: 'PN-W', code: 'C', usage: 3, unit: 'PCE', from: '2026-09-15', by: 'ส' }, base);
  const withC = [...base, e2];
  // id เป็นแถวแบบเดิม (bomId) ไม่ใช่ bomVerId — เพราะวันที่ของก้อนแบบเดิมไม่นิ่ง ดู W5
  ok('เพิ่มบรรทัดลงรุ่นแบบเดิม = เข้าไปอยู่ในก้อนนั้น ไม่เกิดรุ่นใหม่',
     e2.id === bomId('PN-W', 'C') && e2.valid_from === '2026-09-15'
     && versionsOfPn(withC, 'PN-W').length === 1 && versionsOfPn(withC, 'PN-W')[0].rows.length === 3,
     JSON.stringify({ id: e2.id, valid_from: e2.valid_from }));
  const e3 = makeManualRow({ pn: 'PN-W', code: 'A', usage: 9, from: '2026-09-15', by: 'ส' }, base);
  ok('เพิ่มรหัสที่มีอยู่แล้วในรุ่น = แก้แถวเดิม ไม่เกิดสองแถว', e3.id === base[0].id);

  // รุ่นใหม่วันอื่น — ไม่แตะรุ่นเดิม
  const w = writeVersion(base, 'PN-W', '2026-11-20', [{ pn: 'PN-W', code: 'A', usage: 1, unit: 'PCE' }, { pn: 'PN-W', code: 'D', usage: 4, unit: 'PCE' }], { now: 'T' });
  const all = [...base, ...w.rows, ...w.removed];
  ok('บันทึกรุ่นวันอื่น = ไม่ติดธงลบอะไร · มีสองรุ่น', w.removed.length === 0 && w.replacing === 0 && versionsOfPn(all, 'PN-W').length === 2);
  // รุ่นวันเดียวกับก้อนแบบเดิม = แทนก้อนนั้น (แถวแบบเดิมติดธงลบ ไม่ค้างปน)
  const ws = writeVersion(base, 'PN-W', '2026-09-15', [{ pn: 'PN-W', code: 'A', usage: 2, unit: 'PCE' }], { now: 'T' });
  const allS = [...base.filter(r => !ws.removed.some(x => x.id === r.id)), ...ws.rows, ...ws.removed];
  ok('รุ่นวันเดียวกับก้อนแบบเดิม = แทนทั้งก้อน · เหลือรุ่นเดียว 1 บรรทัด',
     ws.replacing === 2 && ws.removed.length === 2 && versionsOfPn(allS, 'PN-W').length === 1 && versionsOfPn(allS, 'PN-W')[0].rows.length === 1);
  ok('versionsOfPn บอกช่วง — to ของรุ่นแรก = วันที่รุ่นถัดไป · รุ่นล่าสุด to ว่าง',
     versionsOfPn(all, 'PN-W')[0].to === '2026-11-20' && versionsOfPn(all, 'PN-W')[1].to === '');
  const s = pnSummary(all.filter(r => !r.deleted));
  ok('สรุปราย P/N นับเฉพาะรุ่นล่าสุด + บอกจำนวนรุ่น', s.length === 1 && s[0].lines === 2 && s[0].nVer === 2 && s[0].valid_from === '2026-11-20', JSON.stringify(s));
  ok('บรรทัดแก้มือ — นำเข้ารุ่นวันอื่นไม่เตือน · วันเดียวกันเตือน',
     manualRowsOf(base, [{ pn: 'PN-W', from: '2026-11-20' }]).length === 0 && manualRowsOf(base, [{ pn: 'PN-W', from: '2026-09-15' }]).length === 1);

  const ip = incomePlan([{ pn: 'PN-W', sheet: 's', date: '2026-11-25', lines: [{}], rejected: [], sumOff: [] },
                        { pn: 'PN-W2', sheet: 's', date: '', lines: [{}], rejected: [], sumOff: [] }], all, { today: '2026-11-29' });
  ok('ใบเบิก: วันที่ในใบต่างจากรุ่นที่มี = รุ่นใหม่ · P/N ไม่เคยมี = ใหม่',
     ip[0].replacing === 0 && ip[0].isNew === false && ip[1].isNew === true, JSON.stringify(ip));

  // หลักฐานบนการ์ดสูตร (record-ui-evidence)
  const { versionDiff, posOfVersions, versionSaved } = await import('../v2/master/bom.js');
  const vsW = versionsOfPn([...base, ...w.rows], 'PN-W');
  const df = versionDiff(vsW[0], vsW[1]);
  ok('เทียบรุ่นก่อน: รหัสที่เพิ่ม · ยอดเดิมของรหัสที่เปลี่ยน · รหัสที่ตัดออก',
     df.rows.get('D').added === true && !df.rows.has('A') && df.removed.map(r => r.code).join() === 'B', JSON.stringify([[...df.rows], df.removed.map(r => r.code)]));
  const vsC = versionsOfPn([...base, ...writeVersion(base, 'PN-W', '2026-11-20', [{ pn: 'PN-W', code: 'A', usage: 1.5, unit: 'PCE' }], { now: 'T' }).rows], 'PN-W');
  ok('ยอดต่อชิ้นเปลี่ยน = from ยอดเดิม', versionDiff(vsC[0], vsC[1]).rows.get('A').from === 1);
  ok('รุ่นแรก (ไม่มีรุ่นก่อน) = ไม่มีป้ายอะไร', versionDiff(null, vsW[0]).rows.size === 0 && versionDiff(null, vsW[0]).removed.length === 0);
  const pv = posOfVersions(vsW, [{ po: 'P3', since: '2026-11-25' }, { po: 'P1', since: '2026-08-01' }, { po: 'P2', since: '' }, { po: 'P0', since: '2025-01-01' }]);
  ok('PO ไหนใช้รุ่นไหน — กติกาเดียวกับ versionAt (เก่ากว่ารุ่นแรก = รุ่นแรก · ไม่รู้วันที่ = รุ่นล่าสุด)',
     pv.get('2026-09-15').map(p => p.po).join() === 'P0,P1' && pv.get('2026-11-20').map(p => p.po).join() === 'P2,P3',
     JSON.stringify([...pv]));
  ok('รุ่นบันทึกเมื่อไหร่ จากไหน = แถวที่บันทึกล่าสุดในรุ่น',
     versionSaved({ rows: [{ imported_at: '2026-11-01T01:00:00Z', source: 'SAP a' }, { imported_at: '2026-11-20T01:00:00Z', source: 'มือ · x' }] }).source === 'มือ · x'
     && versionSaved(null).at === '');

  const app = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: นำเข้า SAP / ใบเบิกบันทึกเป็นรุ่น (writeVersions) ไม่ลบแถวทิ้ง (db.del) อีก',
     (app.match(/writeVersions\(bom\.value/g) || []).length === 2 && !/db\.del\('bom'/.test(app));
  // แยก "แก้ไขที่ผิด" กับ "Rev ใหม่" (เจ้าของสั่ง 29 พ.ย. 2026)
  const mats2 = [{ material_code: 'A', description: 'a', unit: 'PCE' }, { material_code: 'B', description: 'b', unit: 'PCE' }];
  const MP = (inp, ex) => manualBomPlan(inp, ex, { materials: mats2, now: '2026-11-29T03:00:00.000Z', today: '2026-11-29' });
  const vAll = [...base, ...w.rows];   // รุ่นแบบเดิม 2026-09-15 + รุ่น 2026-11-20
  const revSame = MP({ pn: 'PN-W', valid_from: '2026-11-20', lines: [{ code: 'A', qty: 1 }] }, vAll);
  ok('Rev ใหม่ ลงวันที่ตรงกับรุ่นที่มีอยู่ = บันทึกไม่ได้ (กันกดผิดปุ่มแล้วไปแทนรุ่นเดิม)',
     !revSame.ok && revSame.errors.some(e => e.kind === 'samedate'), JSON.stringify(revSame.errors));
  const revNew = MP({ pn: 'PN-W', valid_from: '2026-11-25', lines: [{ code: 'A', qty: 1 }] }, vAll);
  ok('Rev ใหม่ วันที่ใหม่ = รุ่นใหม่ ไม่แทนอะไร', revNew.ok && revNew.replacing === 0 && revNew.removed.length === 0 && revNew.from === '2026-11-25');
  const fix = MP({ pn: 'PN-W', kind: 'fix', valid_from: '2026-11-20', lines: [{ code: 'A', qty: 2 }] }, vAll);
  ok('แก้ไขรุ่นนี้ = แทนรุ่นเดิมวันเดิม · บรรทัดที่ไม่มีในใบติดธงลบ · รุ่นอื่นไม่โดน',
     fix.ok && fix.from === '2026-11-20' && fix.replacing === 2 && fix.removed.length === 1 && fix.removed[0].code === 'D'
     && fix.diff.changed.length === 1 && fix.diff.removed.join() === 'D', JSON.stringify([fix.errors, fix.diff]));
  const undated = [L('A', 1, ''), L('B', 2, '')];
  const fixU = MP({ pn: 'PN-W', kind: 'fix', valid_from: '', lines: [{ code: 'A', qty: 3 }] }, undated);
  ok('แก้ไขรุ่นที่ไม่มีวันที่ = แก้รุ่นนั้น ไม่กลายเป็นรุ่นใหม่วันนี้',
     fixU.ok && fixU.from === '' && fixU.replacing === 2 && fixU.rows[0].valid_from === '', JSON.stringify([fixU.errors, fixU.from]));
  const future = [...base, ...writeVersion(base, 'PN-W', '2026-12-15', [{ pn: 'PN-W', code: 'A', usage: 1, unit: 'PCE' }], { now: 'T' }).rows];
  ok('แก้ไขรุ่นที่ไฟล์ SAP ลงวันที่ล่วงหน้า = แก้ได้ (ไม่ติดกฎห้ามวันอนาคต) · Rev ใหม่วันอนาคต = ยังห้ามเหมือนเดิม',
     MP({ pn: 'PN-W', kind: 'fix', valid_from: '2026-12-15', lines: [{ code: 'A', qty: 2 }] }, future).ok
     && !MP({ pn: 'PN-W', valid_from: '2026-12-20', lines: [{ code: 'A', qty: 2 }] }, future).ok);
  ok('แก้ไขรุ่นที่ไม่มีอยู่แล้ว (ถูกแทนจากเครื่องอื่น) = บันทึกไม่ได้ ไม่สร้างรุ่นใหม่เงียบ ๆ',
     !MP({ pn: 'PN-W', kind: 'fix', valid_from: '2026-10-01', lines: [{ code: 'A', qty: 2 }] }, vAll).ok);

  // ใบเบิกที่สูตรเหมือนรุ่นเดิม ไม่สร้างรุ่นใหม่ทุกสัปดาห์ (เจ้าของสั่ง 29 พ.ย. 2026)
  const { compareToVersion } = await import('../v2/master/bom.js');
  const cv = (lines, date = '2026-11-25') => compareToVersion(vAll, 'PN-W', date, lines);   // รุ่น 2026-11-20 = A 1 · D 4
  ok('ใบเบิก: รหัสครบเท่ากัน ยอดต่างไม่เกิน 2% (หารจำนวนสั่งแล้วเพี้ยน) = เหมือนรุ่นเดิม',
     cv([{ code: 'A', usage: 1.015 }, { code: 'd', usage: 3.95 }]).same === true);
  const cx = cv([{ code: 'A', usage: 1.03 }, { code: 'E', usage: 1 }]);
  ok('ใบเบิก: ยอดต่างเกิน 2% · มีรหัสเพิ่ม · มีรหัสหาย = ไม่เหมือน และนับให้ครบ',
     !cx.same && cx.changed === 1 && cx.added === 1 && cx.removed === 1 && cx.basis === '2026-11-20', JSON.stringify(cx));
  ok('ใบเบิก: เทียบกับรุ่นที่ใช้อยู่ ณ วันที่ในใบ (ใบเก่าเทียบกับรุ่นเก่า)',
     cv([{ code: 'A', usage: 1 }, { code: 'B', usage: 2 }], '2026-10-01').same === true);
  ok('ใบเบิก: P/N ที่ยังไม่มีสูตร = ไม่ใช่เหมือนเดิม (ต้องนำเข้า)', compareToVersion([], 'PN-X', '2026-11-25', [{ code: 'A', usage: 1 }]).same === false);
  const { incomePlan: ip2 } = await import('../v2/master/income-bom.js');
  const doc = lines => ({ pn: 'PN-W', sheet: 's', date: '2026-11-25', lines, rejected: [], sumOff: [] });
  const ipS = ip2([doc([{ code: 'A', usage: 1 }, { code: 'D', usage: 4 }])], vAll, { today: '2026-11-29' })[0];
  const ipD = ip2([doc([{ code: 'A', usage: 2 }, { code: 'D', usage: 4 }])], vAll, { today: '2026-11-29' })[0];
  ok('แผนนำเข้าใบเบิก: บอก same + จำนวนที่ต่าง', ipS.same === true && ipD.same === false && ipD.diff.changed === 1 && ipD.diff.added === 0,
     JSON.stringify([ipS, ipD]));
  const appI = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: ใบที่เหมือนรุ่นเดิมไม่ติ๊กให้ (ติ๊กเองได้)', /incPick\[d\.pn\] = !d\.lines\.some\([^\n]*\) && !sameOf\.get\(d\.pn\);/.test(appI));

  const htmlW = fs.readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: ตารางนำเข้าใบเบิกมีป้าย "เหมือนรุ่นเดิม" · ที่ต่างบอกจำนวนเพิ่ม/เปลี่ยนยอด/ตัดออก',
     /v-else-if="p\.same" class="tag">เหมือนรุ่นเดิม/.test(htmlW) && /'เพิ่ม ' \+ p\.diff\.added/.test(htmlW));
  ok('จอ: การ์ดสูตรมีสองปุ่ม "แก้ไขรุ่นนี้" กับ "Rev ใหม่" · ฟอร์มแก้ไขล็อก P/N กับวันที่มีผล',
     /@click="openFixBom"[^>]*>[\s\S]{0,120}แก้ไขรุ่นนี้<\/button>/.test(htmlW) && />Rev ใหม่<\/button>/.test(htmlW)
     && /v-model="nb\.valid_from"[^>]*:disabled="nb\.kind === 'fix'"/.test(htmlW) && /data-nb-pn :disabled="nb\.kind === 'fix'"/.test(htmlW)
     && !/คีย์ทั้งใบใหม่<\/button>/.test(htmlW));
  ok('จอ: รายชื่อ PO ของรุ่นอยู่ในบับเบิลตอนชี้ปุ่มรุ่น ไม่ใช่ในกล่อง (เจ้าของ 29 พ.ย. 2026 — ยาวเกิน ไม่มีใครอ่าน)',
     /:title="bomPosTip\(v\)"/.test(htmlW) && !/PO ของ P\/N นี้ที่ใช้รุ่นนี้/.test(htmlW));
  ok('จอ: การ์ดสูตรไม่มีปุ่ม แก้ / ลบ / + เพิ่มบรรทัด รายบรรทัดแล้ว — แก้สูตรมีทางเดียว (เจ้าของ 29 พ.ย. 2026)',
     !/startBomRow|saveBomRow|deleteBomRow|bomEdit/.test(app) && !/startBomRow|deleteBomRow|bomEdit/.test(htmlW));
}

console.log('\n=== W2. การ์ดสูตรต้องเปิดรุ่นล่าสุด แม้มีรุ่นที่ไม่มีวันที่ (ผู้ตรวจ #219 รอบ 1 ข้อ 1) ===');
{
  // ใบเบิกที่อ่านวันที่ไม่เจอตั้ง valid_from: '' (income-bom.js) — '' จึงเป็นวันที่มีผลจริงของรุ่นได้
  // ถ้า app.js ใช้ '' เป็นสัญลักษณ์ "รุ่นล่าสุด" ค่าเริ่มต้นจะไปเปิดรุ่นเก่าสุดให้พนักงานแก้โดยไม่มีอะไรฟ้อง
  const src = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const cut = (from, to) => {
    const a = src.indexOf(from);
    if (a < 0) throw new Error('หาไม่เจอใน app.js: ' + from);
    const b = src.indexOf(to, a);
    if (b < 0) throw new Error('หาปลายไม่เจอใน app.js: ' + to);
    return src.slice(a, b + to.length);
  };
  const block = cut('const bomVer = ref(', '|| bomVers.value[bomVers.value.length - 1] || null);')
    + '\n' + cut('function openBomPn(pn)', '}');
  const mkRef = v => ({ value: v });
  const mkComputed = fn => ({ get value() { return fn(); } });
  const harness = rows => new Function('ref', 'computed', 'versionsOfPn', 'bom', 'bomPn', 'bomEdit',
    `${block}\nreturn { bomVer, bomVers, bomVerSel, openBomPn };`)(
    mkRef, mkComputed, versionsOfPn, mkRef(rows), mkRef(''), mkRef(null));

  const R = (code, usage, vf, id) => ({ id, pn: 'PN-E', code, desc: code, unit: 'PCE', usage, valid_from: vf, source: 'SAP x' });
  const rowsE = [
    R('A', 1, '', bomId('PN-E', 'A')),                              // รุ่นไม่มีวันที่ (ใบเบิกที่ไม่มีวันที่)
    R('B', 2, '', bomId('PN-E', 'B')),
    R('A', 1, '2026-11-29', bomVerId('PN-E', '2026-11-29', 'A')),   // รุ่นที่สอง ลงวันที่
    R('C', 3, '2026-11-29', bomVerId('PN-E', '2026-11-29', 'C'))
  ];
  const vsE = versionsOfPn(rowsE, 'PN-E');
  ok('ตั้งต้น: มีสองรุ่น รุ่นแรกวันที่ว่าง', vsE.length === 2 && vsE[0].from === '' && vsE[1].from === '2026-11-29',
     JSON.stringify(vsE.map(v => v.from)));

  const h = harness(rowsE);
  h.openBomPn('PN-E');
  ok('เปิดการ์ดแล้วได้รุ่นล่าสุด ไม่ใช่รุ่นที่ไม่มีวันที่',
     h.bomVerSel.value && h.bomVerSel.value.from === '2026-11-29',
     JSON.stringify(h.bomVerSel.value && h.bomVerSel.value.from));
  ok('บรรทัดที่จะโดนแก้ (startBomRow ส่ง from นี้เข้า makeManualRow) = ของรุ่นล่าสุด',
     h.bomVerSel.value.rows.map(r => r.code).sort().join() === 'A,C',
     JSON.stringify(h.bomVerSel.value.rows.map(r => r.code)));

  h.bomVer.value = '';   // กดปุ่มรุ่น "(ไม่มีวันที่)" — ยังเลือกดูได้ตามปกติ
  ok('กดเลือกรุ่นที่ไม่มีวันที่ = ได้รุ่นนั้นจริง', h.bomVerSel.value.from === ''
     && h.bomVerSel.value.rows.map(r => r.code).sort().join() === 'A,B');
  h.bomVer.value = '2026-11-29';
  ok('กดกลับไปรุ่นลงวันที่ = ได้รุ่นนั้น', h.bomVerSel.value.from === '2026-11-29');

  const hOne = harness([R('A', 1, '', bomId('PN-E', 'A'))]);
  hOne.openBomPn('PN-E');
  ok('มีรุ่นเดียวและไม่มีวันที่ = เปิดรุ่นนั้น ไม่ใช่ null', hOne.bomVerSel.value && hOne.bomVerSel.value.from === '');
  const hNone = harness([]);
  hNone.openBomPn('PN-ไม่มี');
  ok('P/N ที่ยังไม่มีสูตร = null ไม่ระเบิด', hNone.bomVerSel.value === null);
}

console.log('\n=== W3. หน้าตั้งทะเบียน / รหัสที่ยังไม่มีในทะเบียน — หนึ่งแถวต่อ (P/N, รหัส) เอาของรุ่นใหม่สุด (ผู้ตรวจ #219 รอบ 1 ข้อ 2) ===');
{
  // รหัสเดียวกันอยู่สองรุ่น หน่วยคนละมาตราส่วน (G ของ REV เก่า vs KG ของ REV ใหม่)
  // + รหัสที่มีแต่ในรุ่นเก่า ซึ่งยังต้องมีทะเบียน เพราะ PO ยุคนั้นยังต้องรับของรหัสนั้น
  const U = (code, desc, unit, usage, vf, id) => ({ id, pn: 'PN-U', code, desc, unit, usage, valid_from: vf, source: 'SAP x' });
  const rowsU = [
    U('3100000001', 'GLUE A', 'G', 1, '2026-01-01', bomId('PN-U', '3100000001')),
    U('3100000009', 'TAPE OLD ONLY', 'PCE', 1, '2026-01-01', bomId('PN-U', '3100000009')),
    U('3100000001', 'GLUE A EPOXY', 'KG', 0.5, '2026-11-29', bomVerId('PN-U', '2026-11-29', '3100000001'))
  ];
  const cr = latestRowPerCode(rowsU);
  ok('ครบทุกรหัสเหมือนนับทุกแถว — รหัสที่มีแต่ในรุ่นเก่าไม่หาย',
     cr.map(r => r.code).sort().join() === '3100000001,3100000009', JSON.stringify(cr.map(r => r.code)));
  ok('รหัสที่อยู่หลายรุ่น = แถวเดียว และเป็นของรุ่นใหม่สุด',
     cr.filter(r => r.code === '3100000001').length === 1
     && cr.find(r => r.code === '3100000001').unit === 'KG'
     && cr.find(r => r.code === '3100000001').desc === 'GLUE A EPOXY', JSON.stringify(cr));
  ok('แถวที่ติดธงลบไม่นับ',
     latestRowPerCode([...rowsU, U('3100000077', 'X', 'PCE', 1, '2026-11-29', bomVerId('PN-U', '2026-11-29', '3100000077'))
       ].map(r => r.code === '3100000077' ? { ...r, deleted: true } : r)).every(r => r.code !== '3100000077'));

  const rp = registryPlan(cr, []);
  const g = rp.rows.find(r => r.code === '3100000001');
  ok('ตั้งทะเบียน: เติมหน่วยของรุ่นใหม่สุด ไม่ใช่ของ REV ที่เลิกใช้ (ตัวเลขคนละมาตราส่วน)',
     g.unit === 'KG' && g.unitVaries === false && rp.unitVaries === 0, JSON.stringify(g));
  ok('ตั้งทะเบียน: นับ P/N ครั้งเดียว ไม่โชว์ P/N เดิมซ้ำ', g.nPn === 1 && g.pns.join() === 'PN-U', JSON.stringify(g.pns));
  ok('ตั้งทะเบียน: รหัสที่มีแต่ในรุ่นเก่ายังถูกเสนอ', rp.rows.some(r => r.code === '3100000009') && rp.total === 2);

  const uk = unknownCodes(cr, []);
  const gu = uk.find(r => r.code === '3100000001');
  ok('กล่องรหัสที่ยังไม่มีในทะเบียน: ชื่อ/หน่วยของรุ่นใหม่สุด · P/N ไม่ซ้ำ · ครบทุกรหัส',
     gu.unit === 'KG' && gu.desc === 'GLUE A EPOXY' && gu.pns.join() === 'PN-U' && uk.length === 2, JSON.stringify(uk));

  // นับทุกแถวดิบ = อาการที่ผู้ตรวจทัก (เก็บไว้เป็นหลักฐานว่าตัวช่วยนี้แก้อะไร)
  const raw = registryPlan(rowsU, []).rows.find(r => r.code === '3100000001');
  ok('ยืนยันว่าถ้าป้อนแถวดิบจะได้หน่วยผิดและนับซ้ำ (เหตุที่ต้องมี latestRowPerCode)',
     raw.unit === 'G' && raw.nPn === 2 && raw.unitVaries === true, JSON.stringify(raw));

  const appW3 = fs.readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: หน้าตั้งทะเบียนกับกล่องรหัสที่ยังไม่มีในทะเบียน ป้อนตัวนี้ ไม่ใช่แถวดิบ',
     /const bomCodeRows = computed\(\(\) => latestRowPerCode\(bom\.value\)\);/.test(appW3)
     && /unknownCodes\(bomCodeRows\.value, materials\.value\)/.test(appW3)
     && /registryPlan\(bomCodeRows\.value, materials\.value\)/.test(appW3));
}

console.log('\n=== W4. "+ เพิ่มบรรทัด" ในรุ่นที่ไม่มีวันที่ ต้องลงรุ่นนั้น ไม่งอกรุ่นใหม่ (ผู้ตรวจ #219 รอบ 2 ข้อ 1) ===');
{
  const { bomIndex } = await import('../v2/master/bom.js');
  // ใบเบิกที่อ่านวันที่ไม่เจอตั้ง valid_from: '' → รุ่นที่ไม่มีวันที่มีอยู่จริงในเครื่องพนักงาน
  // startBomRow ส่ง from = bomVerSel.from ซึ่งเป็น '' ได้ · '' เป็น falsy จึงเคยตกไปใช้วันนี้
  const N = (code, usage) => ({ id: bomId('PN-N', code), pn: 'PN-N', code, desc: code, unit: 'PCE', usage, valid_from: '', source: 'ใบเบิก x' });
  const baseN = [N('A', 1), N('B', 2)];
  ok('ตั้งต้น: รุ่นเดียว วันที่ว่าง', versionsOfPn(baseN, 'PN-N').length === 1 && versionsOfPn(baseN, 'PN-N')[0].from === '');

  const nr = makeManualRow({ pn: 'PN-N', code: 'C', usage: 3, unit: 'PCE', from: '', by: 'ส' }, baseN);
  const afterN = [...baseN, nr];
  const vsN = versionsOfPn(afterN, 'PN-N');
  // baseN เป็นก้อนแบบเดิมล้วน → แถวที่เพิ่มเข้าก้อนต้องเป็นแถวแบบเดิม (bomId) ดู W5
  ok('เพิ่มบรรทัดลงรุ่นที่ไม่มีวันที่ = แถวใหม่ valid_from ว่างเหมือนรุ่นนั้น ไม่ใช่วันนี้',
     nr.valid_from === '' && nr.id === bomId('PN-N', 'C'), JSON.stringify({ id: nr.id, valid_from: nr.valid_from }));
  ok('ยังมีรุ่นเดียว ไม่งอกรุ่นใหม่ลงวันที่วันนี้',
     vsN.length === 1 && vsN[0].from === '', JSON.stringify(vsN.map(v => v.from)));
  ok('รุ่นนั้นมีรหัสใหม่รวมกับของเดิมครบ',
     vsN[0].rows.map(r => r.code).sort().join() === 'A,B,C', JSON.stringify(vsN[0].rows.map(r => r.code)));
  // อาการจริงที่พนักงานเจอ: PO ที่เข้ามาหลังจากนั้นต้องยังได้ยอดตามสูตรของทุกรหัส
  const ixN = bomIndex(afterN);
  ok('PO วันนี้ยังได้สูตรครบทั้งใบ (เดิมเหลือบรรทัดเดียว usageOf ของรหัสอื่นเป็น null)',
     ixN.rowsOf('PN-N', '2026-11-29').map(r => r.code).sort().join() === 'A,B,C'
     && ixN.usageOf('PN-N', 'A', '2026-11-29') === 1 && ixN.usageOf('PN-N', 'B', '2026-11-29') === 2
     && ixN.usageOf('PN-N', 'C', '2026-11-29') === 3,
     JSON.stringify(ixN.rowsOf('PN-N', '2026-11-29').map(r => r.code)));

  // ไม่ส่ง from มาเลย (ทางเรียกอื่น เช่น เทส v2-follow) ต้องยังได้วันนี้เหมือนเดิม
  const today = new Date().toISOString().slice(0, 10);
  const noFrom = makeManualRow({ pn: 'PN-N2', code: 'A1', usage: 2, by: 'ส' }, []);
  ok('ไม่ส่ง from = ลงรุ่นวันนี้เหมือนเดิม',
     noFrom.valid_from === today && noFrom.id === bomVerId('PN-N2', today, 'A1'), JSON.stringify({ id: noFrom.id, valid_from: noFrom.valid_from }));
  ok('ส่ง from undefined = ลงรุ่นวันนี้เหมือนเดิม',
     makeManualRow({ pn: 'PN-N2', code: 'A1', usage: 2, from: undefined, by: 'ส' }, []).valid_from === today);

  // แก้แถวเดิมในรุ่นที่ไม่มีวันที่ ต้องไม่เลื่อนวันที่ (ผู้ตรวจ #216 รอบ 3 ข้อ 4)
  const ed = makeManualRow({ id: baseN[0].id, pn: 'PN-N', code: 'A', usage: 7, from: '', by: 'ส' }, baseN);
  ok('แก้แถวเดิมในรุ่นที่ไม่มีวันที่ = id เดิม · valid_from ยังว่าง', ed.id === baseN[0].id && ed.valid_from === '' && ed.usage === 7);
  // เพิ่มรหัสที่รุ่นนั้นมีอยู่แล้ว = แก้แถวเดิม ไม่เกิดสองแถวของรหัสเดียวกัน (ยอดจะเบิ้ล)
  const dup = makeManualRow({ pn: 'PN-N', code: 'B', usage: 9, from: '', by: 'ส' }, baseN);
  ok('เพิ่มรหัสที่รุ่นนั้นมีอยู่แล้ว = แถวเดิม ไม่เกิดรหัสซ้ำในรุ่น', dup.id === baseN[1].id && dup.valid_from === '');

  const srcW4 = fs.readFileSync(new URL('../v2/master/bom.js', import.meta.url), 'utf8');
  ok('bom.js ไม่กลับไปใช้ input.from || … ที่ทำให้รุ่นไม่มีวันที่ตกไปเป็นวันนี้',
     /const from = input\.from == null \? now\.slice\(0, 10\) : String\(input\.from\);/.test(srcW4)
     && !/const from = String\(input\.from \|\| ''\) \|\| now\.slice/.test(srcW4));
}

console.log('\n=== W5. เพิ่มบรรทัดลงก้อนแบบเดิม แล้วกดลบบรรทัดอื่น ต้องไม่แตกรุ่น (ผู้ตรวจ #219 รอบ 3 ข้อ 1) ===');
{
  const { bomIndex, sameDateRows, isVersionedRow } = await import('../v2/master/bom.js');
  /* วันที่ของก้อนแบบเดิมคือ valid_from ล่าสุดในก้อน (bomVersions) ซึ่งขยับได้เมื่อลบแถว
   * ถ้าแถวที่เพิ่งเพิ่มเป็นแถวรุ่นใหม่ที่ตอกวันที่ไว้ มันจะแยกตัวเป็นรุ่นใหม่สุดที่มีบรรทัดเดียว
   * ก้อนแบบเดิมที่ valid_from ไม่ตรงกันมีจริงในเครื่องพนักงาน — makeManualRow ก่อนใบนี้ตั้งเป็นวันที่กดวันนั้น */
  const M = (code, usage, vf) => ({ id: bomId('PN-M', code), pn: 'PN-M', code, desc: code, unit: 'PCE', usage, valid_from: vf, source: 'SAP x' });
  const baseM = [M('A', 1, '2026-08-01'), M('B', 2, '2026-09-15'), M('D', 4, '2026-08-01')];
  ok('ตั้งต้น: ก้อนแบบเดิมวันที่ไม่ตรงกัน = รุ่นเดียว วันที่ = ตัวใหม่สุดในก้อน',
     versionsOfPn(baseM, 'PN-M').length === 1 && versionsOfPn(baseM, 'PN-M')[0].from === '2026-09-15');

  const addE = makeManualRow({ pn: 'PN-M', code: 'E', usage: 5, unit: 'PCE', from: '2026-09-15', by: 'ส' }, baseM);
  ok('แถวที่เพิ่มเข้าก้อนแบบเดิม = แถวแบบเดิม (bomId) ไม่ใช่แถวรุ่นใหม่ที่ตอกวันที่',
     addE.id === bomId('PN-M', 'E') && !isVersionedRow(addE) && addE.valid_from === '2026-09-15',
     JSON.stringify({ id: addE.id, valid_from: addE.valid_from }));
  const afterAdd = [...baseM, addE];
  ok('เพิ่มแล้วยังรุ่นเดียว ครบทุกรหัส',
     versionsOfPn(afterAdd, 'PN-M').length === 1
     && versionsOfPn(afterAdd, 'PN-M')[0].rows.map(r => r.code).sort().join() === 'A,B,D,E',
     JSON.stringify(versionsOfPn(afterAdd, 'PN-M').map(v => v.from)));

  // กดลบแถวที่ถือวันที่ใหม่สุดของก้อน (B) — เดิมก้อนถอยไป 2026-08-01 แล้ว E แยกตัวเป็นรุ่นใหม่บรรทัดเดียว
  const afterDel = afterAdd.map(r => r.id === bomId('PN-M', 'B') ? { ...r, deleted: true } : r);
  ok('ลบแถวที่ถือวันที่ใหม่สุด = ยังรุ่นเดียว ไม่แตกเป็นสองรุ่น',
     versionsOfPn(afterDel, 'PN-M').length === 1 && versionsOfPn(afterDel, 'PN-M')[0].from === '2026-09-15',
     JSON.stringify(versionsOfPn(afterDel, 'PN-M').map(v => ({ from: v.from, codes: v.rows.map(r => r.code) }))));
  const ixM = bomIndex(afterDel);
  ok('ลบ 1 บรรทัด หายแค่บรรทัดนั้น — PO ใหม่ยังได้สูตรครบ (เดิมเหลือแค่บรรทัดที่เพิ่งเพิ่ม)',
     ixM.rowsOf('PN-M', '2026-11-29').map(r => r.code).sort().join() === 'A,D,E'
     && ixM.usageOf('PN-M', 'A', '2026-11-29') === 1 && ixM.usageOf('PN-M', 'D', '2026-11-29') === 4
     && ixM.usageOf('PN-M', 'E', '2026-11-29') === 5,
     JSON.stringify(ixM.rowsOf('PN-M', '2026-11-29').map(r => r.code)));

  // ลบทีละแถวทุกลำดับที่เป็นไปได้ — ทุกก้าวต้องหายแค่บรรทัดที่ลบ และต้องมีรุ่นเดียวตลอด
  const codes = ['A', 'B', 'D', 'E'];
  const bad = [];
  for (const first of codes) for (const second of codes) {
    if (first === second) continue;
    let rows = afterAdd, want = new Set(['A', 'B', 'D', 'E']);
    for (const c of [first, second]) {
      rows = rows.map(r => r.id === bomId('PN-M', c) ? { ...r, deleted: true } : r);
      want.delete(c);
      const vs = versionsOfPn(rows, 'PN-M');
      const got = bomIndex(rows).rowsOf('PN-M', '2026-11-29').map(r => r.code).sort().join();
      if (vs.length !== 1 || got !== [...want].sort().join()) bad.push({ seq: [first, second], after: c, vs: vs.length, got });
    }
  }
  ok(`ลบสองบรรทัดทุกลำดับ (${codes.length * (codes.length - 1)} ลำดับ) = รุ่นเดียวตลอด · หายแค่บรรทัดที่ลบ`,
     bad.length === 0, JSON.stringify(bad.slice(0, 3)));

  // รุ่นที่เป็นแถวรุ่นใหม่ล้วน และ P/N ที่ยังไม่มีสูตร = ยังตอก bomVerId เหมือนเดิม
  const verOnly = [{ id: bomVerId('PN-M2', '2026-11-20', 'A'), pn: 'PN-M2', code: 'A', usage: 1, unit: 'PCE', valid_from: '2026-11-20', source: 'SAP x' }];
  const addV = makeManualRow({ pn: 'PN-M2', code: 'Z', usage: 2, unit: 'PCE', from: '2026-11-20', by: 'ส' }, verOnly);
  ok('รุ่นที่เป็นแถวรุ่นใหม่ล้วน = แถวที่เพิ่มยังเป็น bomVerId ของรุ่นนั้น',
     addV.id === bomVerId('PN-M2', '2026-11-20', 'Z') && versionsOfPn([...verOnly, addV], 'PN-M2').length === 1, addV.id);
  const addFresh = makeManualRow({ pn: 'PN-M3', code: 'Z', usage: 2, unit: 'PCE', from: '2026-11-20', by: 'ส' }, verOnly);
  ok('P/N ที่ยังไม่มีสูตรเลย = แถวใหม่เป็น bomVerId ของวันที่ที่ส่งมา',
     addFresh.id === bomVerId('PN-M3', '2026-11-20', 'Z') && addFresh.valid_from === '2026-11-20', addFresh.id);
  // เพิ่มเข้าก้อนแบบเดิมของรุ่นวันอื่น (ไม่ใช่วันที่ของก้อน) = รุ่นใหม่ ไม่ใช่เข้าก้อน
  const addOther = makeManualRow({ pn: 'PN-M', code: 'F', usage: 6, unit: 'PCE', from: '2026-11-20', by: 'ส' }, baseM);
  ok('เพิ่มลงรุ่นวันอื่นที่ยังไม่มี = แถวรุ่นใหม่ ไม่ปนเข้าก้อนแบบเดิม',
     addOther.id === bomVerId('PN-M', '2026-11-20', 'F') && versionsOfPn([...baseM, addOther], 'PN-M').length === 2, addOther.id);

  // นำเข้าไฟล์ที่วันที่ตรงกับก้อน ยังต้องเจอแถวที่เพิ่มด้วยมือและแทนทั้งรุ่น
  ok('นำเข้ารุ่นวันเดียวกับก้อน = ยังนับแถวที่เพิ่มด้วยมือเข้าไปในของที่จะถูกแทน',
     sameDateRows(afterAdd, 'PN-M', '2026-09-15').map(r => r.code).sort().join() === 'A,B,D,E',
     JSON.stringify(sameDateRows(afterAdd, 'PN-M', '2026-09-15').map(r => r.code)));
  ok('แถวที่เพิ่มด้วยมือยังเตือนก่อนนำเข้าไฟล์ทับ (เทียบจาก source ไม่ใช่รูปของ id)',
     manualRowsOf(afterAdd, [{ pn: 'PN-M', from: '2026-09-15' }]).map(r => r.code).join() === 'E',
     JSON.stringify(manualRowsOf(afterAdd, [{ pn: 'PN-M', from: '2026-09-15' }]).map(r => r.code)));

  const srcW5 = fs.readFileSync(new URL('../v2/master/bom.js', import.meta.url), 'utf8');
  ok('bom.js ไม่กลับไปตอก bomVerId ให้ทุกแถวใหม่ของ makeManualRow',
     /intoLegacy \? bomId\(pn, code\) : bomVerId\(pn, from, code\)/.test(srcW5));
}

console.log('\n=== W6. คีย์ hard copy / นำเข้าไฟล์ "ย้อนวันที่" แล้วกดลบบรรทัด ต้องไม่สลับรุ่น (ผู้ตรวจ #219 รอบ 4 ข้อ 1) ===');
{
  const { bomIndex, sameDateRows, legacyFroms } = await import('../v2/master/bom.js');
  const NOW = '2026-11-29T03:00:00.000Z', TODAY = '2026-11-29';
  /* วันที่ของก้อนแบบเดิม = valid_from ใหม่สุดในก้อน ซึ่งเคยคิดจาก "แถวที่ยังไม่ลบ" จึงถอยหลังได้เมื่อกดลบ
   * พอก้อนถอยต่ำกว่ารุ่นที่ลงวันที่ย้อนหลังไว้ รุ่นย้อนหลังนั้นเลื่อนขึ้นมาเป็นรุ่นใหม่สุด
   * → PO ใหม่ได้สูตรของรุ่นย้อนหลัง · รหัสของสูตรเดิมหลุดทั้งที่ไม่ได้ลบ · บรรทัดที่เพิ่งลบยังอยู่ */
  const mergeById = (rows, recs) => { const m = new Map(recs.map(r => [r.id, r])); return [...rows.filter(r => !m.has(r.id)), ...recs]; };
  const del = (rows, id) => rows.map(r => (r.id === id ? { ...r, deleted: true, imported_at: NOW } : r));
  const L = (code, usage, vf) => ({ id: bomId('PN-R', code), pn: 'PN-R', code, desc: code, unit: 'PCE', usage,
                                    valid_from: vf, source: 'SAP x', deleted: false });
  // ก้อนแบบเดิมที่ valid_from ไม่ตรงกัน (แก้ทีละบรรทัดมาก่อน) — B ถือวันที่ใหม่สุดของก้อน
  const base = [L('A', 1, '2026-08-01'), L('B', 2, '2026-11-20')];
  ok('ตั้งต้น: ก้อนแบบเดิม = รุ่นเดียว วันที่ = ตัวใหม่สุดในก้อน',
     versionsOfPn(base, 'PN-R').length === 1 && versionsOfPn(base, 'PN-R')[0].from === '2026-11-20');

  // ── ทาง 1: คีย์ hard copy ย้อนวันที่ให้อยู่ "ระหว่าง" วันที่เก่าสุดกับใหม่สุดของก้อน (วิธีกู้ที่หัว PR แนะนำ)
  const hc = manualBomPlan({ pn: 'PN-R', mode: 'unit', valid_from: '2026-09-15', by: 'ส',
                             lines: [{ code: 'B', qty: 2, unit: 'PCE' }] }, base,
                           { materials: [{ material_code: 'B', description: 'B', unit: 'PCE' }], now: NOW, today: TODAY });
  ok('hard copy ย้อนวันที่ = ลงเป็นรุ่นใหม่ ไม่ทับก้อน', hc.ok && hc.replacing === 0, JSON.stringify(hc.errors));
  const afterHc = mergeById(base, [...hc.rows, ...hc.removed]);
  ok('หลัง hard copy: PO ใหม่ยังได้สูตรของก้อนครบ (ก้อนยังเป็นรุ่นใหม่สุด)',
     bomIndex(afterHc).rowsOf('PN-R', TODAY).map(r => r.code).sort().join() === 'A,B',
     JSON.stringify(versionsOfPn(afterHc, 'PN-R').map(v => ({ from: v.from, codes: v.rows.map(r => r.code) }))));

  // แล้วกด "ลบ" บรรทัด B ของก้อน (แถวที่ถือวันที่ใหม่สุด) — ของจริงที่พนักงานทำต่อ
  const delHc = del(afterHc, bomId('PN-R', 'B'));
  const ixHc = bomIndex(delHc);
  ok('ลบ B แล้ว A ต้องไม่หลุดจากสูตรของ PO ใหม่ (เดิมสูตรกลายเป็นรุ่นย้อนหลัง = เหลือ B)',
     ixHc.rowsOf('PN-R', TODAY).map(r => r.code).sort().join() === 'A' && ixHc.usageOf('PN-R', 'A', TODAY) === 1,
     JSON.stringify(versionsOfPn(delHc, 'PN-R').map(v => ({ from: v.from, codes: v.rows.map(r => r.code) }))));
  ok('บรรทัดที่เพิ่งลบ ต้องไม่อยู่ในสูตรของ PO ใหม่', ixHc.usageOf('PN-R', 'B', TODAY) === null,
     String(ixHc.usageOf('PN-R', 'B', TODAY)));
  ok('วันที่ของก้อนนิ่ง ไม่ถอยหลังเมื่อลบแถวที่ถือวันที่นั้น',
     legacyFroms(delHc).get('PN-R') === '2026-11-20', String(legacyFroms(delHc).get('PN-R')));

  // ── ทาง 2: นำเข้าไฟล์ (SAP / ใบเบิก) ย้อนวันที่ แล้วกดลบ — ทางเดียวกันแต่ผ่าน writeVersions
  const wv = writeVersions(base, [{ pn: 'PN-R', code: 'B', usage: 2, unit: 'PCE', valid_from: '2026-09-15', source: 'SAP y' }],
                           { today: TODAY, now: NOW });
  const delWv = del(mergeById(base, [...wv.rows, ...wv.removed]), bomId('PN-R', 'B'));
  const ixWv = bomIndex(delWv);
  ok('นำเข้าไฟล์ย้อนวันที่ แล้วลบบรรทัดในก้อน = สูตรของ PO ใหม่ยังเป็นของก้อน',
     ixWv.rowsOf('PN-R', TODAY).map(r => r.code).sort().join() === 'A' && ixWv.usageOf('PN-R', 'B', TODAY) === null,
     JSON.stringify(versionsOfPn(delWv, 'PN-R').map(v => ({ from: v.from, codes: v.rows.map(r => r.code) }))));

  // ── นำเข้าไฟล์วันเดียวกับก้อนหลังลบบรรทัด ต้องยังเจอก้อน (ไม่งั้นลงเป็นรุ่นใหม่ซ้อน = สองแถว active ของรหัสเดียวกัน)
  const delOnly = del(base, bomId('PN-R', 'B'));
  ok('หลังลบบรรทัด: นำเข้ารุ่นวันเดียวกับก้อนยังเจอก้อน (sameDateRows ใช้กฎเดียวกัน)',
     sameDateRows(delOnly, 'PN-R', '2026-11-20').map(r => r.code).join() === 'A',
     JSON.stringify(sameDateRows(delOnly, 'PN-R', '2026-11-20').map(r => r.code)));
  ok('นำเข้ารุ่นวันเดียวกับก้อนหลังลบ = แทนก้อน ไม่เกิดสองแถว active ของรหัสเดียวกัน',
     (() => {
       const w2 = writeVersion(delOnly, 'PN-R', '2026-11-20', [{ pn: 'PN-R', code: 'A', usage: 3, unit: 'PCE' }], { now: NOW });
       const after = mergeById(delOnly, [...w2.rows, ...w2.removed]);
       const vs = versionsOfPn(after, 'PN-R');
       return w2.replacing === 1 && vs.length === 1 && vs[0].rows.map(r => r.code).join() === 'A'
              && bomIndex(after).usageOf('PN-R', 'A', TODAY) === 3;
     })());

  // ── ลบทุกลำดับบนก้อน 3 บรรทัด + รุ่นย้อนหลัง — ทุกก้าวต้องหายแค่บรรทัดที่ลบ
  const K = (code, usage, vf) => ({ id: bomId('PN-R2', code), pn: 'PN-R2', code, desc: code, unit: 'PCE', usage,
                                    valid_from: vf, source: 'SAP x', deleted: false });
  const b2 = [K('A', 1, '2026-08-01'), K('B', 2, '2026-09-10'), K('C', 3, '2026-11-20')];
  const back = writeVersions(b2, [{ pn: 'PN-R2', code: 'B', usage: 2, unit: 'PCE', valid_from: '2026-10-05', source: 'SAP y' }],
                             { today: TODAY, now: NOW });
  const b2all = mergeById(b2, [...back.rows, ...back.removed]);
  const bad6 = [];
  for (const first of ['A', 'B', 'C']) for (const second of ['A', 'B', 'C']) {
    if (first === second) continue;
    let rows = b2all; const want = new Set(['A', 'B', 'C']);
    for (const c of [first, second]) {
      rows = del(rows, bomId('PN-R2', c));
      want.delete(c);
      const got = bomIndex(rows).rowsOf('PN-R2', TODAY).map(r => r.code).sort().join();
      if (got !== [...want].sort().join()) bad6.push({ seq: [first, second], after: c, got });
    }
  }
  ok('ก้อน 3 บรรทัด + รุ่นย้อนหลัง · ลบสองบรรทัดทุกลำดับ = หายแค่บรรทัดที่ลบ',
     bad6.length === 0, JSON.stringify(bad6.slice(0, 3)));

  const srcW6 = fs.readFileSync(new URL('../v2/master/bom.js', import.meta.url), 'utf8');
  ok('bom.js ไม่กลับไปคิดวันที่ของก้อนจากแถวที่ยังไม่ลบ (bomVersions กับ sameDateRows ใช้ legacyFroms ทั้งคู่)',
     /const legacyAt = legacyFroms\(rows\);/.test(srcW6) && /const from = legacyAt\.get\(pn\) \|\| '';/.test(srcW6)
     && /const legacyFrom = legacyFroms\(mine\)\.get\(p\) \|\| '';/.test(srcW6)
     && !/live\.filter\(r => !isVersionedRow\(r\)\)/.test(srcW6));
}

console.log(`\n${fail === 0 ? '>>> ผ่านทั้งหมด' : '>>> มีข้อที่ไม่ผ่าน'} (${pass} ผ่าน · ${fail} ตก)`);
process.exit(fail === 0 ? 0 : 1);
