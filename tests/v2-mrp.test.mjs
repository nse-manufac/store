/**
 * เทสแท็บ MRP ราย PO — ตรรกะล้วน ไม่ต้องเปิดเบราว์เซอร์
 *   node tests/v2-mrp.test.mjs
 *
 * เลข PO · รหัสวัตถุดิบ · จำนวน ในไฟล์นี้ **สมมติขึ้นทั้งหมด** (repo นี้เป็น public)
 */
import { readFileSync } from 'node:fs';
import { mrpRows, mrpMatch, mrpKeep, mrpLineLabel, mrpNum, mrpNoPoIssues, fillPoDate, MRP_FILTERS, MRP_SEG, MRP_FRESH_DAYS,
         mrpOrder, planShipList, planMap, planWeek, lotWeek,
         weekKeyOf, weekNumOf, parseWeekInput, setPoWeek, poWeekMap, stockPnRows, stockPnFocus, pnLineShown, openPoKeep, bpDiffLabel } from '../v2/master/mrp.js';
import { makeFollow, closeFollow, skipShort, cancelShort, shortAll, shortPending, OVER_MIN,
         skipOver, cancelOver, overAll, overPending, fromOverRow,
         shortSettled, overSettled, stoppedShorts, sliceKeep } from '../v2/master/follow.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ผ่าน  ' + name); }
  else { fail++; console.log('  ตก    ' + name + (extra ? '  → ' + extra : '')); }
};
const throws = (name, fn, want = '') => {
  try { fn(); ok(name, false, 'ไม่ได้โยน error'); }
  catch (e) { ok(name, !want || String(e.message).includes(want), e.message); }
};

const EN = 'TUE-H', TODAY = '2026-11-12';
const A = '9100000961', B = '9100000962', X = '9100000969';
const BOM = { 'PN-A': [{ code: A, usage: 2 }, { code: B, usage: 0.5 }] };
const bomRowsOf = pn => BOM[pn] || [];
const poList = [
  { po: 'TM0001H961', pn: 'PN-A', qty: 10, date: '2026-11-01' },   // ครบ
  { po: 'TM0001H962', pn: 'PN-A', qty: 10, date: '2026-11-02' },   // short B
  { po: 'TM0001H963', pn: 'PN-A', qty: 10, date: '2026-11-03' },   // over A + นอกสูตร
  { po: 'TM0001H964', pn: 'PN-A', qty: 10, date: '2026-11-04' },   // ยังไม่รับ · ใบใหม่
  { po: 'TM0001H965', pn: 'PN-A', qty: 10, date: '2026-01-05' },   // ยังไม่รับ · ใบเก่า
  { po: 'TM0001H966', pn: 'PN-Z', qty: 10, date: '2026-11-06' },   // ไม่มีสูตร
  { po: 'TM0001H967', pn: 'PN-A', qty: 10, date: '2026-11-07' },   // จบ
];
let n = 0;
const mk = (kind, po, code, qty, extra = {}) => ({ id: 'E' + (++n), entity: EN, kind, doc_ref: po, material_code: code, qty, voided: false, ...extra });
const ents = [
  mk('receive', 'TM0001H961', A, 20), mk('receive', 'TM0001H961', B, 5), mk('issue', 'TM0001H961', A, 8),
  mk('receive', 'TM0001H962', A, 20), mk('receive', 'TM0001H962', B, 4),
  mk('receive', 'TM0001H963', A, 23), mk('receive', 'TM0001H963', B, 5), mk('receive', 'TM0001H963', X, 3),
  mk('receive', 'TM0001H966', A, 7),
  mk('receive', 'TM0001H967', A, 20), mk('receive', 'TM0001H967', B, 5), mk('issue', 'TM0001H967', A, 20), mk('issue', 'TM0001H967', B, 5),
  mk('receive', 'TM0001H961', A, 999, { entity: 'TUE-U' }),        // นิติบุคคลอื่น
  mk('receive', 'TM0001H961', B, 999, { voided: true }),            // ยกเลิกแล้ว
];
const run = (o = {}) => mrpRows(o.ents || ents, EN, { poList, bomRowsOf, follows: o.follows || [], today: TODAY, ...o.opt });
const rows = run();
const at = po => rows.find(r => r.po === po);
const line = (po, code, rs = rows) => rs.find(r => r.po === po).lines.find(l => l.code === code);

console.log('=== M1. สถานะต่อใบ ===');
ok('รับครบทุกรหัส = ครบ (ok)', at('TM0001H961').state === 'ok' && at('TM0001H961').nShort === 0 && at('TM0001H961').nOver === 0);
ok('ต้องใช้ = ต่อชิ้น × จำนวนสั่ง', line('TM0001H961', A).need === 20 && line('TM0001H961', B).need === 5);
ok('รับแล้ว ไม่หักยอดจ่าย (เจ้าของเคาะ) — จ่ายไป 8 ยังรับแล้ว 20', line('TM0001H961', A).have === 20 && line('TM0001H961', A).issued === 8);
ok('รับไม่ครบ = Short 1 รายการ · ส่วนต่างติดลบ', at('TM0001H962').state === 'short' && at('TM0001H962').nShort === 1
   && line('TM0001H962', B).diff === -1 && line('TM0001H962', B).state === 'short');
ok('รับเกินตั้งแต่ OVER_MIN = Over · รหัสนอกสูตรนับเป็น Over ด้วย (เจ้าของเคาะ)',
   at('TM0001H963').state === 'over' && at('TM0001H963').nOver === 2
   && line('TM0001H963', A).state === 'over' && line('TM0001H963', X).state === 'extra' && line('TM0001H963', X).need === null,
   JSON.stringify(at('TM0001H963').lines));
ok('รหัสนอกสูตรอยู่ท้ายตาราง', at('TM0001H963').lines[at('TM0001H963').lines.length - 1].code === X);
const tiny = run({ ents: [mk('receive', 'TM0001H961', A, 20 + OVER_MIN / 2), mk('receive', 'TM0001H961', B, 5)] });
ok('เกินไม่ถึงเกณฑ์การ์ด over = ครบ (เกณฑ์เดียวกับการ์ด — เจ้าของเคาะ)', tiny.find(r => r.po === 'TM0001H961').state === 'ok');
// เจ้าของเคาะ 22 พ.ย. 2026: ขาดต่ำกว่าเกณฑ์เศษของหน่วย = ครบ (เกณฑ์เดียวกับการ์ด short)
const fracEnts = [mk('receive', 'TM0001H961', A, 19.4), mk('receive', 'TM0001H961', B, 4.9995)];
const fracTol = c => ({ [A]: 1, [B]: 0.001 })[c] || 0;
const frc = run({ ents: fracEnts, opt: { tolOf: fracTol } }).find(r => r.po === 'TM0001H961');
ok('ขาดต่ำกว่าเกณฑ์เศษ (ชิ้นขาด 0.6 · กิโลขาด 0.0005) = ครบ · ส่วนต่างยังโชว์ตามจริง',
   frc.state === 'ok' && frc.nShort === 0 && line('TM0001H961', A, [frc]).state === 'ok' && line('TM0001H961', A, [frc]).diff === -0.6,
   JSON.stringify(frc.lines));
ok('ยังไม่ได้รับรหัสนั้นเลย แม้ยอดตามสูตรไม่ถึงเกณฑ์ = ยัง Short (ผู้ตรวจ #182 รอบ 2)',
   run({ ents: [mk('receive', 'TM0001H961', A, 20)], opt: { tolOf: () => 10 } }).find(r => r.po === 'TM0001H961').lines.find(l => l.code === B).state === 'short');
ok('ไม่ส่ง tolOf = Short เหมือนเดิม', run({ ents: fracEnts }).find(r => r.po === 'TM0001H961').nShort === 2);
ok('ขาดเต็มหน่วยยังเป็น Short แม้ส่ง tolOf', run({ ents: [mk('receive', 'TM0001H961', A, 19), mk('receive', 'TM0001H961', B, 5)], opt: { tolOf: fracTol } })
   .find(r => r.po === 'TM0001H961').nShort === 1);
ok('ต่อสายเกณฑ์เศษเข้า mrpRows', /weeks: poWeekMap\(poWeeks\.value\), tolOf: fracTolAt/.test(readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8')));
ok('ใบนิติบุคคลอื่น / รายการที่ยกเลิก ไม่นับ (A3 · B)', line('TM0001H961', A).have === 20 && line('TM0001H961', B).have === 5);
throws('ไม่ระบุนิติบุคคล = โยน (A3)', () => mrpRows(ents, '', { poList, bomRowsOf }), 'A3');

console.log('=== M2. ใบไหนขึ้น ===');
ok('ใบที่ยังไม่รับของเลย แต่ใหม่ (ใน ' + MRP_FRESH_DAYS + ' วัน) = ขึ้น · Short ทุกรหัส · none',
   at('TM0001H964') && at('TM0001H964').none && at('TM0001H964').nShort === 2);
ok('ไม่มี plan: ใบเก่ากว่า ' + MRP_FRESH_DAYS + ' วัน = จบ (ซ่อนที่จอ — เจ้าของเคาะ 13 พ.ย. 2026)', at('TM0001H965') && at('TM0001H965').done === true);
ok('กฎวันของ MRP = 90 วัน (เจ้าของเคาะ 13 พ.ย. 2026)', MRP_FRESH_DAYS === 90);
const edge = d => mrpRows(ents, EN, { poList: [{ po: 'TM0001H950', pn: 'PN-A', qty: 1, date: d }], bomRowsOf, today: TODAY })[0].done;
ok('ขอบ 90 วันพอดี: วันที่ 90 ย้อนหลังยังไม่จบ · วันที่ 91 จบ', edge('2026-08-14') === false && edge('2026-08-13') === true);
ok('ใบไม่มีสูตร = คิดไม่ได้ · เหตุตรงกับ shortWhyOf · โชว์รหัสที่รับมา',
   at('TM0001H966').state === 'na' && at('TM0001H966').why.startsWith('ไม่มีสูตรของ PN-Z')
   && at('TM0001H966').lines.length === 1 && at('TM0001H966').lines[0].have === 7);
const unknown = run({ ents: [...ents, mk('receive', 'TM0001H999', A, 4)] }).find(r => r.po === 'TM0001H999');
ok('มีรับเข้าแต่ยังไม่ได้นำเข้าไฟล์ PO = ขึ้นแบบคิดไม่ได้ ไม่หายเงียบ', unknown && unknown.state === 'na' && unknown.why.startsWith('ยังไม่รู้จัก PO'));
ok('ไม่มี WK (ยังไม่ได้ดึง plan) = เรียงวันที่ PO ใหม่ไปเก่า · ไม่มีวันที่ไปท้าย',
   rows.map(r => r.date || '').join() === [...rows.map(r => r.date || '')].sort((x, y) => (!x) - (!y) || y.localeCompare(x)).join(), rows.map(r => r.date).join());

const withNoDate = mrpRows(ents, EN, { poList: [...poList, { po: 'TM0001H968', pn: 'PN-A', qty: 10, date: '' }], bomRowsOf, today: TODAY });
const nd = withNoDate.find(r => r.po === 'TM0001H968');
ok('ใบในไฟล์ PO ที่ไม่มีวันที่ และยังไม่รับ = ขึ้นพร้อม noDate ไม่หายเงียบ (ผู้ตรวจ #156 ข้อ 3)', nd && nd.noDate && nd.none, JSON.stringify(nd));
ok('ใบที่มีวันที่ ไม่ติด noDate', at('TM0001H961').noDate === false);
ok('ใบที่ไม่อยู่ในไฟล์ PO (คิดไม่ได้) ไม่ติด noDate — ไม่มีแถวให้เติมวันที่', unknown.noDate === false);
const pl = [{ po: 'TM0001H968', date: '' }, { po: 'TM0001H968', date: '' }, { po: 'TM0001H961', date: '2026-11-01' }];
const filled = fillPoDate(pl, 'TM0001H968', '2026-11-10');
ok('เติมวันที่: แก้ทุกแถวของใบนั้นที่ยังว่าง · ติด dirty ให้ซิงค์', filled.length === 2 && pl[0].date === '2026-11-10' && pl[1].dirty === true);
ok('เติมวันที่: ใบที่มีวันที่อยู่แล้วไม่แตะ', fillPoDate(pl, 'TM0001H961', '2026-11-11').length === 0 && pl[2].date === '2026-11-01');
throws('เติมวันที่: วันที่ไม่มีจริง = โยน พร้อมบอกรูปแบบ', () => fillPoDate(pl, 'TM0001H968', '2026-02-30'), '2026-11-12');
throws('เติมวันที่: ว่าง = โยน', () => fillPoDate(pl, 'TM0001H968', ''), 'วันที่ไม่ถูกต้อง');
const zeroBom = { 'PN-A': [{ code: A, usage: 2 }, { code: B, usage: 0.5 }, { code: X, usage: 0 }] };
const zr = mrpRows(ents, EN, { poList, bomRowsOf: pn => zeroBom[pn] || [], today: TODAY }).find(r => r.po === 'TM0001H963');
const zl = zr.lines.find(l => l.code === X);
ok('รหัสที่อยู่ในสูตรแต่ใช้ 0 แล้วรับเข้ามา = Over แต่ป้าย "BOM ใช้ 0" ไม่ใช่ "ไม่อยู่ใน BOM" (ผู้ตรวจ #156 ข้อ 4)',
   zl.state === 'zero' && zl.need === 0 && zr.nOver === 2 && mrpLineLabel(zl)[0] === 'BOM ใช้ 0 · Over 3', JSON.stringify(zl));
ok('นับจ่ายออกที่ไม่ใส่ PO เฉพาะนิติบุคคลนี้ · ไม่นับที่ยกเลิก (ผู้ตรวจ #156 ข้อ 1)',
   mrpNoPoIssues([mk('issue', '', A, 1), mk('issue', ' ', A, 1), mk('issue', '', A, 1, { voided: true }),
                  mk('issue', '', A, 1, { entity: 'TUE-U' }), mk('issue', 'TM0001H961', A, 1), mk('receive', '', A, 1)], EN) === 2);
ok('ไม่ระบุนิติบุคคล = 0 ไม่ใช่นับข้ามนิติบุคคล', mrpNoPoIssues([mk('issue', '', A, 1)], '') === 0);

console.log('=== M3. จบแล้ว ===');
ok('ไม่มี plan: ใบใน ' + MRP_FRESH_DAYS + ' วันไม่จบ แม้รับครบจ่ายครบ (ยอดจ่ายไม่ใช้ตัดสินจบแล้ว — เจ้าของเคาะ 13 พ.ย. 2026)',
   rows.filter(r => r.po !== 'TM0001H965').every(r => r.done === false) && at('TM0001H967').state === 'ok');
const back = run({ ents: [...ents, mk('sendback', 'TM0001H963', A, 3), mk('sendback', 'TM0001H963', X, 3)] }).find(r => r.po === 'TM0001H963');
ok('ส่งคืน Delta หักจากรับแล้ว · รหัสนอกสูตรที่คืนหมดแล้วไม่ขึ้น', back.state === 'ok' && !back.lines.some(l => l.code === X), JSON.stringify(back.lines));
ok('คืนของ (return) หักจากยอดจ่าย', line('TM0001H967', A, run({ ents: [...ents, mk('return', 'TM0001H967', A, 3)] })).issued === 17);

console.log('=== M4. ยอดขาดจบเรื่องแล้ว — กฎเดียวกับการ์ด "ยังรับไม่ครบตาม BOM" ===');
const calc = shortAll(ents, EN, { headerOf: po => { const p = poList.find(x => x.po === po); return p ? { pn: p.pn, order: p.qty } : null; }, bomRowsOf, all: true });
const calcB = calc.find(r => r.po === 'TM0001H962' && r.code === B);
const skipped = skipShort(calcB, { entity: EN, person: 'ก', why: 'ยอดน้อย' });
const r962 = fl => run({ follows: fl }).find(r => r.po === 'TM0001H962');
ok('ไม่ติดตาม = skip นับว่าครบ · การ์ดก็ไม่ขึ้น', r962([skipped]).state === 'ok' && r962([skipped]).nSkip === 1
   && shortPending([calcB], [skipped]).length === 0);
const cancelled = cancelShort(makeFollow({ kind: 'short', type: 'ขาด', source: 'delta', entity: EN, po: 'TM0001H962', code: B, qty: 1 }), { by: 'ก', why: 'ยอดน้อย' });
ok('ยกเลิกเรื่อง = skip เหมือนไม่ติดตาม', r962([cancelled]).nSkip === 1);
const closedSame = closeFollow(makeFollow({ kind: 'short', type: 'ขาด', source: 'delta', entity: EN, po: 'TM0001H962', code: B, qty: 1 }), { by: 'ก' });
const closedOdd = closeFollow(makeFollow({ kind: 'short', type: 'ขาด', source: 'delta', entity: EN, po: 'TM0001H962', code: B, qty: 3 }), { by: 'ก' });
ok('ปิดเรื่องด้วยยอดเท่าที่ขาด = skip', r962([closedSame]).nSkip === 1);
ok('ปิดเรื่องด้วยยอดไม่ตรง = ยัง Short — ตรงกับการ์ด', r962([closedOdd]).nShort === 1 && shortPending([calcB], [closedOdd]).length === 1);
ok('เรื่องของนิติบุคคลอื่น = ไม่นับ (A3)', r962([{ ...skipped, entity: 'TUE-U' }]).nShort === 1);
ok('เรื่องที่ยังไม่มีเจ้าของ = นับให้ (sameEntity แบบการ์ด short)', r962([{ ...skipped, entity: '' }]).nSkip === 1);

console.log('=== M4b. ยอดเกินจบเรื่องแล้ว — กฎเดียวกับการ์ด over (เจ้าของสั่ง 14 พ.ย. 2026) ===');
const ocalc = overAll(ents, EN, { headerOf: po => { const p = poList.find(x => x.po === po); return p ? { pn: p.pn, order: p.qty } : null; },
                                  usageOf: (pn, code) => { const b = (BOM[pn] || []).find(x => x.code === code); return b ? b.usage : null; } });
const oA = ocalc.find(r => r.po === 'TM0001H963' && r.code === A);
const oSkipped = skipOver(oA, { entity: EN, person: 'ก', why: 'ยอดน้อย' });
const r963 = (fl, more = []) => run({ ents: [...ents, ...more], follows: fl }).find(r => r.po === 'TM0001H963');
ok('ไม่ติดตาม Over = oskip ไม่นับเป็น Over · การ์ด over ก็ไม่ขึ้น',
   line('TM0001H963', A, run({ follows: [oSkipped] })).state === 'oskip' && r963([oSkipped]).nOver === 1
   && overPending([oA], [oSkipped]).length === 0, JSON.stringify(r963([oSkipped]).lines));
ok('ป้าย: เกิน N · จบเรื่องแล้ว (สีเทา)', mrpLineLabel(line('TM0001H963', A, run({ follows: [oSkipped] })))[0] === 'เกิน 3 · จบเรื่องแล้ว'
   && mrpLineLabel(line('TM0001H963', A, run({ follows: [oSkipped] })))[1] === 'mute');
ok('นับรวมใน "จบเรื่องแล้ว N รายการ"', r963([oSkipped]).nSkip === 1);
const oCancel = cancelOver(fromOverRow(oA, { entity: EN, person: 'ก' }), { by: 'ก', why: 'ยอดน้อย' });
ok('ยกเลิกเรื่อง Over = oskip เหมือนไม่ติดตาม', r963([oCancel]).lines.find(l => l.code === A).state === 'oskip');
ok('รับเกินเพิ่มหลังหยุดตาม = กลับมาเป็น Over (ตรงกับการ์ด)',
   r963([oSkipped], [mk('receive', 'TM0001H963', A, 2)]).lines.find(l => l.code === A).state === 'over');
ok('เรื่องของนิติบุคคลอื่น = ไม่นับ (A3)', r963([{ ...oSkipped, entity: 'TUE-U' }]).lines.find(l => l.code === A).state === 'over');
const xFollow = cancelOver(makeFollow({ kind: 'over', type: 'เกิน', source: 'manual', entity: EN, po: 'TM0001H963', part_no: 'PN-A', code: X, qty: 3 }), { by: 'ก', why: 'ยอดน้อย' });
ok('รหัสนอกสูตรที่หยุดตามแล้ว = oskip ไม่นับเป็น Over', r963([oSkipped, xFollow]).lines.find(l => l.code === X).state === 'oskip',
   JSON.stringify(r963([oSkipped, xFollow]).lines));
ok('ทุกรหัสที่เกินจบเรื่องแล้ว = ใบนี้ครบ (ป้ายเขียว)', r963([oSkipped, xFollow]).nOver === 0 && r963([oSkipped, xFollow]).state === 'ok'
   && r963([oSkipped, xFollow]).nSkip === 2);

console.log('=== M4c. ป้าย "จบเรื่องแล้ว" รู้ว่าจบเพราะเรื่องไหน — กดไปแถวนั้นในแท็บ short / over (เจ้าของสั่ง 15 พ.ย. 2026) ===');
const via962 = fl => r962(fl).lines.find(l => l.code === B).via;
ok('ไม่ติดตาม = via ชี้เรื่องที่หยุดไว้ (การ์ดยกเลิก)', JSON.stringify(via962([skipped])) === JSON.stringify({ how: 'skip', id: skipped.id }));
ok('ยกเลิกเรื่อง = via ชี้เรื่องที่ยกเลิก', JSON.stringify(via962([cancelled])) === JSON.stringify({ how: 'cancel', id: cancelled.id }));
ok('ปิดเรื่องตรงยอด = via done ชี้เรื่องที่ปิด', JSON.stringify(via962([closedSame])) === JSON.stringify({ how: 'done', id: closedSame.id }));
const sOld = { ...skipped, id: 'F-OLD', void_at: '2026-11-01T01:00:00.000Z' }, sNew = { ...skipped, id: 'F-NEW', void_at: '2026-11-10T01:00:00.000Z' };
const closedEarly = { ...closedSame, created_at: '2026-11-05T01:00:00.000Z' };
ok('ปิดตรงยอดไว้ก่อน แล้วมาหยุดทีหลัง = ชี้การ์ดยกเลิก', JSON.stringify(via962([closedEarly, sNew])) === JSON.stringify({ how: 'skip', id: 'F-NEW' }));
ok('หยุดไว้ก่อน แล้วมีเรื่องตั้งทีหลังและปิดตรงยอด = ชี้เรื่องที่ปิด (เพดานหยุดหมดอายุ — กฎ stopGate เดิม)',
   JSON.stringify(via962([sOld, closedEarly])) === JSON.stringify({ how: 'done', id: closedSame.id }));
ok('หยุดไว้หลายรอบ = ชี้รอบล่าสุด ตรงกับแถวที่การ์ดยกเลิกแสดง (stoppedShorts)',
   via962([sOld, sNew]).id === 'F-NEW' && stoppedShorts([sOld, sNew], { entity: EN })[0].s.id === 'F-NEW');
ok('Short / ครบ = ไม่มี via (ป้ายกดไม่ได้)', via962([]) === null && line('TM0001H961', A).via === null
   && line('TM0001H963', A).via === null);
ok('ไม่ติดตาม Over = via ชี้เรื่อง over ที่หยุดไว้', line('TM0001H963', A, run({ follows: [oSkipped] })).via.id === oSkipped.id);
ok('รหัสนอกสูตรที่หยุดตามแล้ว = via ชี้เรื่องนั้น', r963([oSkipped, xFollow]).lines.find(l => l.code === X).via.id === xFollow.id);
ok('shortSettled / overSettled ยังคืน true / false เหมือนเดิม',
   shortSettled([skipped])('TM0001H962', B, 1) === true && shortSettled([])('TM0001H962', B, 1) === false
   && overSettled([oSkipped])('TM0001H963', A, 3) === true && overSettled([oSkipped])('TM0001H963', A, 9) === false);

console.log('=== M4d. แถวที่กดไปหา / กลับมา ขึ้นเสมอ (เจ้าของสั่ง 15 พ.ย. 2026) ===');
const many = Array.from({ length: 305 }, (_, i) => ({ s: { id: 'F' + i } }));
const keep = id => x => x.s.id === id;
ok('sliceKeep: แถวที่ pin อยู่เลยเพดาน = ต่อท้าย ขึ้นแถวเดียว', (() => { const o = sliceKeep(many, 300, keep('F303'));
   return o.length === 301 && o[300].s.id === 'F303' && o[299].s.id === 'F299'; })());
ok('sliceKeep: แถวที่ pin อยู่ในเพดานแล้ว = ไม่ซ้ำ ไม่เพิ่ม', sliceKeep(many, 300, keep('F5')).length === 300);
ok('sliceKeep: ไม่มี pin / pin ไม่มีในรายการ = ตัดตามเดิม',
   sliceKeep(many, 300, null).length === 300 && sliceKeep(many, 300, keep('X')).length === 300 && sliceKeep(null, 300, null).length === 0);
const allPo = [{ po: 'P1' }, { po: 'P2' }, { po: 'P3' }];
ok('mrpKeep: ใบ pin ขึ้นแม้หลุดตัวกรอง · ลำดับตามรายการเต็ม', mrpKeep(allPo, [allPo[2]], 'P1').map(r => r.po).join() === 'P1,P3');
ok('mrpKeep: ไม่มี pin = ตามตัวกรองเดิม · ใบ pin ผ่านตัวกรองอยู่แล้ว = ไม่ซ้ำ',
   mrpKeep(allPo, [allPo[1]], '').map(r => r.po).join() === 'P2' && mrpKeep(allPo, [allPo[1]], 'P2').map(r => r.po).join() === 'P2');

console.log('=== M5. ตัวกรอง · ค้นหา ===');
ok('ตัวกรอง Short / Over / ครบ / คิดไม่ได้', MRP_FILTERS.short(at('TM0001H962')) && MRP_FILTERS.over(at('TM0001H963'))
   && MRP_FILTERS.ok(at('TM0001H961')) && MRP_FILTERS.na(at('TM0001H966')) && !MRP_FILTERS.ok(at('TM0001H962')));
ok('ค้นด้วยเลข PO · P/N · รหัสวัตถุดิบ ได้', mrpMatch(at('TM0001H962'), 'h962') && mrpMatch(at('TM0001H962'), 'pn-a')
   && mrpMatch(at('TM0001H963'), X) && !mrpMatch(at('TM0001H961'), X));

ok('ป้ายรายรหัส: ครบ · Short X · Over X · นอกสูตร · จบเรื่องแล้ว',
   mrpLineLabel(line('TM0001H961', A))[0] === 'ครบ' && mrpLineLabel(line('TM0001H962', B)).join() === 'Short 1,bad'
   && mrpLineLabel(line('TM0001H963', A)).join() === 'Over 3,warn' && mrpLineLabel(line('TM0001H963', X))[0] === 'ไม่อยู่ใน BOM · Over 3'
   && mrpLineLabel(line('TM0001H962', B, run({ follows: [skipped] })))[0] === 'ขาด 1 · จบเรื่องแล้ว');
ok('ตัวเลข: คั่นหลักพัน · ทศนิยมไม่เกินสี่ · ไม่มีค่า = —', mrpNum(1234.56789) === '1,234.5679' && mrpNum(null) === '—' && mrpNum(0.0011) === '0.0011');
ok('ตัวเลข: ศูนย์ติดลบจากการปัด ไม่ขึ้น "-0" (เจ้าของแจ้ง 28 พ.ย. 2026)', mrpNum(-0) === '0' && mrpNum(-266.6 + 516 - 249.4) === '0'
   && mrpNum(-0.000001) === '0' && mrpNum(-0.5) === '-0.5'
   // ติดลบจิ๋วที่ผ่าน round5 แต่จัดรูปแล้วเหลือ 0 (ผู้ตรวจ #212 ข้อสังเกต 1)
   && [-0.00001, -0.00002, -0.00003, -0.00004].every(x => mrpNum(x) === '0') && mrpNum(-0.00005) === '-0.0001');
{
  // กล่องลอยทุกอันเลื่อนลงได้ — กล่องแก้รายการจ่ายสูงเกินจอแล้วปุ่มบันทึกตกขอบ กดไม่ได้ (เจ้าของแจ้ง 28 พ.ย. 2026)
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: .modal เลื่อนได้ (overflow-y:auto) เมื่อกล่องสูงเกินจอ', /\.modal\{[^}]*overflow-y:auto[^}]*\}/.test(html));
}
ok('ปุ่มตัวกรองบนจอมีครบทุกตัวกรอง', MRP_SEG.every(s => MRP_FILTERS[s.k]) && MRP_SEG.length === Object.keys(MRP_FILTERS).length);

console.log('=== M7. ดึงสถานะส่งของจาก plan (เจ้าของสั่ง 13 พ.ย. 2026) ===');
const pOrd = (id, poNo, pn, orderQty, week, extra = {}) => ({ id, poNo, pn, orderQty, week, voided: false, ...extra });
const pRec = (orderId, process, qty, extra = {}) => ({ id: 'R' + (++n), orderId, process, qty, voided: false, ...extra });
const ship = planShipList([
  pOrd('o1', 'TM0001H961', 'PN-A', 10, 'WK44'),
  pOrd('o2', 'TM0001H962', 'PN-A', 10, 'WK45'), pOrd('o3', 'TM0001H962', 'PN-B', 5, 'WK45'),
  pOrd('o4', ' tm0001h965 ', 'PN-A', 10, 'WK9'),
  pOrd('o5', 'TM0001H967', 'PN-A', 10, 'WK46', { voided: true }),
  pOrd('o6', 'TM0001H964', 'PN-A', 10, 'WK46', { voided: 'TRUE' }),
], [
  pRec('o1', 'shipping', 6), pRec('o1', 'shipping', 4),
  pRec('o2', 'shipping', 12), pRec('o3', 'shipping', 4),
  pRec('o4', 'inspection', 10), pRec('o4', 'shipping', 9, { voided: true }),
]);
const sp = po => ship.find(x => x.po.trim().toUpperCase() === po);
ok('ส่งแล้ว = ผลรวมขั้น shipping · ส่งครบ = เหลือ 0', sp('TM0001H961').shipped === 10 && sp('TM0001H961').left === 0);
ok('PO เดียวหลาย P/N: ส่งเกินแถวหนึ่งไม่ไปหักอีกแถว — เหลือ 1 (wipBalance ของ plan ครอบไม่ให้ติดลบ)',
   sp('TM0001H962').left === 1 && sp('TM0001H962').qty === 15, JSON.stringify(sp('TM0001H962')));
ok('ไม่นับขั้นอื่น และไม่นับยอดส่งที่ยกเลิก', sp('TM0001H965').shipped === 0 && sp('TM0001H965').left === 10);
ok('ใบที่ยกเลิกใน plan ไม่นับ (voided true หรือข้อความ TRUE)', !sp('TM0001H967') && !sp('TM0001H964'));
ok('WK มาจาก plan', sp('TM0001H962').week === 'WK45');
ok('WK ของ plan เป็นชื่อชีตยาว — ตัดเหลือ WKnn · เก็บของเดิมไว้ดู (ข้อมูลจริงหน้าตาแบบนี้ 13 พ.ย. 2026)',
   planWeek('Plan WK 31  1-4.6. 26') === 'WK31' && planWeek('WK 25  6-9.4.26') === 'WK25' && planWeek('wk09') === 'WK9'
   && planWeek('45') === '45' && planWeek('') === '' && planWeek(null) === '');
const longWk = planShipList([pOrd('x1', 'TM0001H980', 'PN-A', 5, 'Plan WK 31  1-4.6. 26')], [])[0];
ok('planShipList ใช้ WK ที่ตัดแล้ว + weekRaw', longWk.week === 'WK31' && longWk.weekRaw === 'Plan WK 31  1-4.6. 26');
ok('ชื่อชีตต่างแบบ ("Plan WK 31…" กับ "WK 9…") เรียงตามเลขสัปดาห์ ไม่ใช่ตามตัวอักษร (ใหม่สุดก่อน)',
   [{ week: planWeek('WK 9  1-3.3.26'), po: 'B' }, { week: planWeek('Plan WK 31  1-4.6. 26'), po: 'A' }].sort(mrpOrder)[0].po === 'A');

const PL = planMap(ship);
const pr = mrpRows([...ents, mk('receive', 'TM0001H965', A, 3)], EN, { poList, bomRowsOf, plan: PL });
const pat = po => pr.find(r => r.po === po);
ok('plan บอกว่าส่งครบ = จบ (done) ไม่ว่าจะจ่ายของครบหรือยัง (เจ้าของเคาะ 13 พ.ย. 2026)', pat('TM0001H961') && pat('TM0001H961').done === true);
ok('plan บอกว่ายังส่งไม่หมด = ขึ้น ไม่จบ พร้อม WK', pat('TM0001H962') && pat('TM0001H962').week === 'WK45' && !pat('TM0001H962').notInPlan
   && pat('TM0001H962').done === false);
ok('ไม่มีใน plan = ไม่จบ แม้รับครบจ่ายครบ', pat('TM0001H967') && pat('TM0001H967').notInPlan && pat('TM0001H967').done === false);
const shipNa = mrpRows([...ents, mk('receive', 'TM0001H999', A, 4)], EN,
  { poList, bomRowsOf, plan: planMap([{ po: 'TM0001H999', week: 'WK1', qty: 1, shipped: 1, left: 0 }]) }).find(r => r.po === 'TM0001H999');
ok('ใบคิดไม่ได้ที่ plan บอกว่าส่งครบ = จบด้วย', shipNa && shipNa.state === 'na' && shipNa.done === true);
ok('มี plan แล้วไม่ใช้กฎ ' + MRP_FRESH_DAYS + ' วัน — ใบเก่าที่ยังส่งไม่หมดขึ้น · จับคู่ PO ไม่สนช่องว่าง/ตัวพิมพ์',
   pat('TM0001H965') && pat('TM0001H965').week === 'WK9');
ok('ไม่มีใน plan แต่รับแล้ว = ขึ้นพร้อม notInPlan ไม่หายเงียบ', pat('TM0001H963') && pat('TM0001H963').notInPlan && pat('TM0001H963').week === '');
ok('ไม่มีใน plan และยังไม่รับ = ไม่ขึ้น', !pat('TM0001H964'));
ok('ไม่มี plan = ไม่ติด notInPlan สักแถว', rows.every(r => r.notInPlan === false));
ok('มี plan ไม่ต้องส่ง today', Array.isArray(mrpRows(ents, EN, { poList, bomRowsOf, plan: PL })));
ok('planMap ของที่ไม่ใช่รายการ = null (ใช้กฎ 90 วัน)', planMap(null) === null && planMap(undefined) === null);

const old = mrpRows([...ents, mk('receive', 'TM0001H965', A, 3), mk('receive', 'TM0001H999', A, 4)], EN, { poList, bomRowsOf, today: TODAY });
ok('ไม่มี plan: ใบเก่ากว่า ' + MRP_FRESH_DAYS + ' วัน จบแม้รับแล้ว (เจ้าของเคาะ)', old.find(r => r.po === 'TM0001H965')?.done === true);
ok('ไม่มี plan: ใบไม่มีวันที่ / ไม่อยู่ในไฟล์ PO ไม่จบ (รู้อายุไม่ได้)', old.find(r => r.po === 'TM0001H999')?.done === false);
ok('ไม่มี plan: ใบที่ไม่อยู่ในไฟล์ PO (รู้อายุไม่ได้) ยังขึ้นแบบคิดไม่ได้', old.find(r => r.po === 'TM0001H999')?.state === 'na');
throws('ไม่มี plan และไม่ส่ง today = โยน ไม่ตัดใบทิ้งเงียบ (ผู้ตรวจ #156 รอบ 4 ข้อ 1)', () => mrpRows(ents, EN, { poList, bomRowsOf }), 'today');

const R = (week, date, po, pn) => ({ week, date, po, pn });
const sorted = [R('', '2026-11-01', 'P1', 'A'), R('WK46', '2026-11-05', 'P2', 'A'), R('WK45', '2026-11-09', 'P3', 'A'),
                R('WK45', '2026-11-02', 'P4', 'A'), R('WK45', '2026-11-02', 'P4', '0'), R('WK45', '', 'P0', 'A')].sort(mrpOrder);
const sameDay = [R('WK45', '2026-11-02', 'P5', 'A'), R('WK45', '2026-11-02', 'P4', 'A')].sort(mrpOrder);
ok('ใบใหม่สุดก่อน: WK ใหม่ไปเก่า → วันที่ใหม่ไปเก่า → เลข PO → P/N · ไม่มี WK (หรือรู้ปีไม่ได้) / ไม่มีวันที่ไปท้าย (เจ้าของสั่ง 14 พ.ย. 2026)',
   sorted.map(r => r.po + r.pn).join() === 'P2A,P3A,P40,P4A,P1A,P0A' && sameDay.map(r => r.po).join() === 'P4,P5', sorted.map(r => r.po + r.pn).join());
const CAT = { '9100000971': 'PACKING', '9100000972': 'CORE', '9100000973': 'WIRE', '9100000974': 'CORE', '9100000975': '', '9100000976': 'TAPE' };
const catBom = { 'PN-C': ['9100000971', '9100000972', '9100000973', '9100000974', '9100000975'].map(code => ({ code, usage: 1 })) };
const cr = mrpRows([mk('receive', 'TM0001H970', '9100000973', 1), mk('receive', 'TM0001H970', '9100000976', 2)], EN,
  { poList: [{ po: 'TM0001H970', pn: 'PN-C', qty: 1, date: TODAY }], bomRowsOf: pn => catBom[pn] || [], today: TODAY,
    catOf: c => CAT[c] || '' })[0];
ok('รหัสในใบเรียงตามหมวด (CORE → WIRE → … → PACKING) แล้วตามรหัส · ไม่มีหมวดไปท้าย · นอกสูตรยังอยู่ท้ายสุด (เจ้าของเคาะ)',
   cr.lines.map(l => l.code.slice(-2)).join() === '72,74,73,71,75,76', cr.lines.map(l => l.code.slice(-2)).join());
ok('ต่อสายหมวดเข้า mrpRows', /plan: planMap\(planShip\.list\), catOf,/.test(readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8')));
console.log('=== M8. WK จากล็อต · ใบที่ plan ไม่รู้จัก (เจ้าของเคาะ 14 พ.ย. 2026) ===');
ok('lotWeek อ่าน W45 · W-45 · WK 45 · wk09 · ไม่รับวันที่ / เลขผู้ขาย / เกิน 53',
   lotWeek('W45') === 45 && lotWeek('W-45') === 45 && lotWeek('WK 45') === 45 && lotWeek('wk09') === 9 && lotWeek('WK45') === 45
   && lotWeek('2026-11-01') === null && lotWeek('A12') === null && lotWeek('W54') === null && lotWeek('') === null && lotWeek(null) === null);
const lotEnts = [...ents,
  mk('receive', 'TM0001H963', A, 1, { lot: 'W46' }), mk('receive', 'TM0001H963', B, 1, { lot: 'W-45' }),
  mk('receive', 'TM0001H963', A, 1, { lot: 'WK 45' }), mk('receive', 'TM0001H963', B, 1, { lot: '2026-11-01' }),
  mk('receive', 'TM0001H962', A, 1, { lot: 'W30' }),
  mk('receive', 'TM0001H961', A, 1, { lot: 'W50', voided: true }), mk('receive', 'TM0001H961', A, 1, { lot: 'W51', entity: 'TUE-U' })];
const lr = mrpRows(lotEnts, EN, { poList, bomRowsOf, plan: PL, today: TODAY });
const lat = po => lr.find(r => r.po === po);
ok('plan ไม่มีใบนี้ = WK จากล็อตที่เจอบ่อยสุด (WK45 ×2 ชนะ WK46 ×1) · บอกที่มา',
   lat('TM0001H963').week === 'WK45' && lat('TM0001H963').weekFrom === 'lot' && /ล็อต/.test(lat('TM0001H963').weekRaw), JSON.stringify(lat('TM0001H963')));
ok('plan มี WK = ใช้ของ plan ไม่สนล็อต', lat('TM0001H962').week === 'WK45' && lat('TM0001H962').weekFrom === 'plan');
ok('ล็อตที่ยกเลิก / ของนิติบุคคลอื่น ไม่นับ (B · A3)', lat('TM0001H961').weekFrom === 'plan'
   && mrpRows(lotEnts, EN, { poList, bomRowsOf, today: TODAY }).find(r => r.po === 'TM0001H961').week === '');
const tie = mrpRows([...ents, mk('receive', 'TM0001H966', A, 1, { lot: 'W12' }), mk('receive', 'TM0001H966', A, 1, { lot: 'W9' })], EN, { poList, bomRowsOf, today: TODAY });
ok('WK จากล็อตเจอเท่ากัน = เลขน้อยกว่า', tie.find(r => r.po === 'TM0001H966').week === 'WK9');
ok('ไม่มีล็อตแบบ WK = ไม่มี WK (ไปท้ายตาราง)', lr.find(r => r.po === 'TM0001H967').week === '' && lr.find(r => r.po === 'TM0001H967').weekFrom === '');
const oldNip = mrpRows([...ents, mk('receive', 'TM0001H965', A, 3)], EN,
  { poList, bomRowsOf, plan: planMap([{ po: 'TM0001H962', week: 'WK1', qty: 1, shipped: 0, left: 1 }]), today: TODAY });
ok('ไม่มีใน plan + วันที่ PO เก่ากว่า ' + MRP_FRESH_DAYS + ' วัน = จบ (plan บอกไม่ได้ ใช้กฎวัน — เจ้าของเคาะ)',
   oldNip.find(r => r.po === 'TM0001H965')?.notInPlan === true && oldNip.find(r => r.po === 'TM0001H965').done === true);
ok('ไม่มีใน plan + ใบใหม่ = ไม่จบ', oldNip.find(r => r.po === 'TM0001H967')?.done === false);
console.log('=== M9. ข้ามปี · WK ที่พิมพ์เอง (เจ้าของสั่ง 15 พ.ย. 2026) ===');
ok('weekKeyOf: ปีที่ใกล้วันที่ PO ที่สุด — WK52 ปลายปี · WK1 ของปีถัดไปเมื่อ PO ลงวันที่ปลายธันวาคม',
   weekKeyOf(52, '2026-12-24') === '2026-12-21' && weekKeyOf(1, '2026-12-30') === '2027-01-04' && weekKeyOf(1, '2027-01-02') === '2027-01-04'
   && weekKeyOf(52, '2027-01-05') === '2026-12-21' && weekKeyOf(45, '2026-11-11') === '2026-11-02' && weekKeyOf(0, '2026-11-11') === '' && weekKeyOf(45, '') === '');
ok('ข้ามปี: WK1 ของปีใหม่ขึ้นเหนือ WK52 ของปีก่อน (ใบใหม่สุดก่อน)',
   [R('WK52', '2026-12-22', 'OLD', 'A'), R('WK1', '2026-12-29', 'NEW', 'A'), R('WK51', '2026-12-15', 'OLDER', 'A')].sort(mrpOrder).map(r => r.po).join() === 'NEW,OLD,OLDER');
const yearPlan = planMap([{ po: 'TM0001H961', week: 'WK52', qty: 10, shipped: 0, left: 10 }, { po: 'TM0001H962', week: 'WK1', qty: 10, shipped: 0, left: 10 }]);
const yearPos = poList.map(p => p.po === 'TM0001H961' ? { ...p, date: '2026-12-21' } : p.po === 'TM0001H962' ? { ...p, date: '2026-12-30' } : p);
const yr = mrpRows(ents, EN, { poList: yearPos, bomRowsOf, plan: yearPlan, today: '2026-12-31' });
ok('mrpRows: weekKey ติดปีให้ · WK1 (PO 30 ธ.ค.) อยู่เหนือ WK52 (PO 21 ธ.ค.)', yr[0].po === 'TM0001H962' && yr[0].weekKey === '2027-01-04'
   && yr.find(r => r.po === 'TM0001H961').weekKey === '2026-12-21', yr.map(r => r.po + ':' + r.weekKey).join());
ok('weekKeyOf ahead (WK จากล็อต): วันจันทร์ล่าสุดที่ไม่เกินวันอ้างอิง + ahead · ล็อต W10 รับ พ.ย. = ปีนี้ ไม่ใช่ปีหน้า (รีวิว #160)',
   weekKeyOf(10, '2026-11-10', { ahead: 12 }) === '2026-03-02' && weekKeyOf(52, '2027-01-05', { ahead: 12 }) === '2026-12-21'
   && weekKeyOf(1, '2027-01-05', { ahead: 12 }) === '2027-01-04' && weekKeyOf(53, '2026-11-10', { ahead: 12 }) === '2026-12-28'
   && weekKeyOf(52, '2026-11-10', { ahead: 12 }) === '2026-12-21');
const lotY = (po, lot, at) => ({ ...mk('receive', po, A, 1, { lot }), at });
const ly = mrpRows([lotY('TM0001H963', 'W45', '2026-11-10T09:00:00'), lotY('TM0001H966', 'W10', '2026-11-10T09:00:00')], EN,
                   { poList: poList.map(p => ({ ...p, date: '2026-11-10' })), bomRowsOf, plan: null, today: '2026-11-14' });
const lyo = ly.filter(r => r.weekFrom === 'lot').map(r => r.week + ':' + r.weekKey).join();
ok('mrpRows: ล็อต W10 รับเข้า พ.ย. อยู่ใต้ล็อต W45 (ของเก่าไม่เด้งขึ้นหัวตาราง · รีวิว #160)', lyo === 'WK45:2026-11-02,WK10:2026-03-02', lyo);
const ly2 = mrpRows([lotY('TM0001H963', 'W52', '2027-01-05T09:00:00'), lotY('TM0001H966', 'W01', '2027-01-05T09:00:00')], EN,
                    { poList: poList.map(p => ({ ...p, date: '' })), bomRowsOf, plan: null, today: '2027-01-06' });
const ly2o = ly2.filter(r => r.weekFrom === 'lot').map(r => r.week + ':' + r.weekKey).join();
ok('mrpRows: ข้ามปีจากล็อต — W01 รับ 5 ม.ค. อยู่เหนือ W52 ของปีก่อน (อิงวันรับเข้าครั้งแรก)', ly2o === 'WK1:2027-01-04,WK52:2026-12-21', ly2o);
ok('weekNumOf: WK45 · 45 → 45 · ว่าง / เกิน 53 → 0', weekNumOf('WK45') === 45 && weekNumOf('45') === 45 && weekNumOf('') === 0 && weekNumOf('WK60') === 0);

ok('parseWeekInput: 45 · WK45 · wk 45 · W-07 → เลข · ว่าง → ลบ · 0 / 54 / ตัวอักษร → ไม่ถูกต้อง',
   parseWeekInput('45') === 45 && parseWeekInput('WK45') === 45 && parseWeekInput('wk 45') === 45 && parseWeekInput('W-07') === 7
   && parseWeekInput('') === '' && parseWeekInput('0') === null && parseWeekInput('54') === null && parseWeekInput('abc') === null);
const wk = [];
const w1 = setPoWeek(wk, ' tm0001h963 ', 'WK44', { by: 'ก', now: 'T1' });
ok('setPoWeek: สร้างแถวใหม่ · กุญแจ = WK|PO ตัวพิมพ์ใหญ่ · ติด dirty', wk.length === 1 && w1.id === 'WK|TM0001H963' && w1.week === 44 && w1.dirty === true && w1.deleted === false);
w1.dirty = false;
ok('setPoWeek: ค่าเดิม = ไม่เปลี่ยน (null)', setPoWeek(wk, 'TM0001H963', '44') === null && w1.dirty === false);
ok('setPoWeek: แก้เลข = แถวเดิม ติด dirty', setPoWeek(wk, 'TM0001H963', '45') === w1 && w1.week === 45 && w1.dirty === true && wk.length === 1);
ok('setPoWeek: เว้นว่าง = ลบ (deleted ไม่ใช่ลบทิ้ง — ซิงค์ได้)', setPoWeek(wk, 'TM0001H963', '') === w1 && w1.deleted === true && wk.length === 1);
ok('setPoWeek: ลบซ้ำ = ไม่เปลี่ยน', setPoWeek(wk, 'TM0001H963', '') === null);
throws('setPoWeek: เลขไม่ถูกต้อง = โยนพร้อมบอกวิธีพิมพ์', () => setPoWeek(wk, 'TM0001H963', '99'), 'WK45');
ok('poWeekMap: ข้ามแถวที่ลบ (true หรือข้อความ TRUE จากชีต)', poWeekMap([...wk, { po: 'X1', week: '12', deleted: 'TRUE' }, { po: 'x2', week: 7 }]).size === 1
   && poWeekMap([{ po: 'x2', week: 7 }]).get('X2') === 7);
const mw = poWeekMap([{ po: 'TM0001H963', week: 40 }, { po: 'TM0001H962', week: 30 }, { po: 'TM0001H967', week: 41 }]);
const mr = mrpRows([...ents, mk('receive', 'TM0001H967', A, 1, { lot: 'W20' })], EN, { poList, bomRowsOf, plan: PL, today: TODAY, weeks: mw });
const mat = po => mr.find(r => r.po === po);
ok('WK พิมพ์เองใช้เมื่อ plan ไม่มี WK · weekFrom = manual', mat('TM0001H963').week === 'WK40' && mat('TM0001H963').weekFrom === 'manual');
ok('plan มี WK = ใช้ของ plan ไม่สน WK พิมพ์เอง', mat('TM0001H962').week === 'WK45' && mat('TM0001H962').weekFrom === 'plan');
ok('WK พิมพ์เองชนะ WK จากล็อต (คนพิมพ์ตั้งใจ · ล็อตเป็นการเดา)', mat('TM0001H967').week === 'WK41' && mat('TM0001H967').weekFrom === 'manual');
ok('ค้นด้วย WK ได้', !!pat('TM0001H962') && mrpMatch(pat('TM0001H962'), 'wk45') && !mrpMatch(pat('TM0001H962'), 'wk46'));

console.log('=== M6. หน้าจอ ===');
const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
ok('มีแท็บ MRP ในงานประจำวัน', /\{ k: 'mrp',\s+label: 'MRP' \}/.test(app));
ok('ต่อสายด้วย mrpRows + posVisible (ใบที่นิติบุคคลนี้มองเห็น) + todayLocal', /mrpRows\(entries\.value, entity\.value, \{[^}]*poList: posVisible\.value/.test(app) && /today: todayLocal\(\)/.test(app));
ok('จอมีปุ่มกางทั้งหมด + พับทั้งหมด + ติ๊กแสดง PO ที่จบแล้ว', html.includes('กางทั้งหมด') && html.includes('พับทั้งหมด') && html.includes('v-model="mrpDone"'));
ok('แท็บอื่นไม่ต้องคิด MRP — watch อ่าน mrpShown เฉพาะตอนอยู่แท็บ mrp (ผู้ตรวจ #156 ข้อ 2)', /watch\(\(\) => tab\.value === 'mrp' &&/.test(app));
ok('จอขึ้นเหตุเต็มของใบที่คิดไม่ได้ ไม่ตัดครึ่งหลัง (ผู้ตรวจ #156 ข้อ 5)', !html.includes("r.why.split(' — ')[0]"));
ok('ตัวคิดพัง = จอบอก ไม่ว่างเงียบ (ผู้ตรวจ #156 ข้อ 6)', html.includes('mrpErr') && /mrpErr/.test(app));
ok('ช่องเติมวันที่ + ป้ายจ่ายไม่ใส่ PO อยู่บนจอ', html.includes('mrpSetDate(') && html.includes('mrpNoPo'));
// ตรวจเฉพาะบล็อกแท็บ MRP — ใบอื่นใส่ @click.stop ให้ <td> ของแท็บอื่นได้ ไม่ทำให้เทสนี้แดง (ผู้ตรวจ #156 รอบ 3 ข้อ 2)
// บล็อก = จาก <template v-else-if="tab==='mrp'"> ถึง <template v-else… ถัดไปที่ย่อหน้าเท่ากัน (แท็บถัดไป)
const mrpStart = html.indexOf(`<template v-else-if="tab==='mrp'">`);
const mrpIndent = mrpStart < 0 ? '' : html.slice(html.lastIndexOf('\n', mrpStart) + 1, mrpStart);
const mrpEndAt = mrpStart < 0 ? -1 : html.indexOf('\n' + mrpIndent + '<template v-else', mrpStart + 1);
const mrpHtml = mrpStart < 0 ? '' : html.slice(mrpStart, mrpEndAt < 0 ? undefined : mrpEndAt);
ok('ตัดบล็อกแท็บ MRP ออกมาตรวจได้ (ไม่งั้นเทสข้อถัดไปไม่มีความหมาย)',
   mrpStart >= 0 && mrpEndAt > mrpStart && mrpHtml.includes('mrpSetDate(') && !mrpHtml.includes(`tab==='misc'`));
ok('กันคลิกเฉพาะช่องเลือกวันที่ — คลิกช่องวันที่ของแถวอื่นยังกางแถวได้ (ผู้ตรวจ #156 รอบ 2 ข้อ 4)',
   !/<td[^>]*@click\.stop/.test(mrpHtml) && /<input type="date"[^>]*@click\.stop/.test(mrpHtml));
ok('ไม่มีแถวไหนเปลี่ยน = ไม่ขึ้นว่าเติมวันที่แล้ว (ผู้ตรวจ #156 รอบ 2 ข้อ 5)', /if \(!changed\.length\) return;/.test(app));
ok('คอลัมน์เรียง WK → วันที่ → PO → P/N (เจ้าของสั่ง 13 พ.ย. 2026)',
   /<th style="width:28px"><\/th><th>WK<\/th><th>วันที่ PO<\/th><th>PO<\/th><th>P\/N<\/th>/.test(mrpHtml));
ok('ต่อสาย plan เข้า mrpRows', /plan: planMap\(planShip\.list\)/.test(app));
ok('ดึงผ่าน Apps Script ฝั่งคลัง (planShip) ไม่ต้องตั้ง URL / token ของ plan ทีละเครื่อง (เจ้าของเลือกแบบ ข)',
   /await api\('planShip'\)/.test(app) && /planShipList\(d\.orders, d\.records\)/.test(app) && !/plan_link|planLink/.test(app + html));
ok('จอบอกเสมอว่าตัดใบจบด้วย plan หรือกฎ 90 วัน', mrpHtml.includes('ใช้ข้อมูลส่งของจาก plan') && mrpHtml.includes('ยังไม่ได้ดึงจาก plan'));
ok('ป้ายไม่มีใน plan อยู่บนจอ', mrpHtml.includes('r.notInPlan'));
ok('ช่องพิมพ์ WK ขึ้นเฉพาะใบที่ไม่มี WK หรือพิมพ์เอง · ต่อสาย mrpSetWeek · ส่ง weeks เข้า mrpRows (เจ้าของสั่ง 15 พ.ย. 2026)',
   /v-if="r\.weekFrom === '' \|\| r\.weekFrom === 'manual'"/.test(mrpHtml) && mrpHtml.includes('mrpSetWeek(r.po, $event.target.value)')
   && /weeks: poWeekMap\(poWeeks\.value\)/.test(app));
ok('จอคอม: ตาราง MRP + ตาราง BOM ข้างในตัวใหญ่ขึ้น · มือถือไม่ขยาย (เจ้าของขอ 14 พ.ย. 2026)', /@media \(min-width:761px\)\{\s*table\.mrp,table\.mrp table\.mrp-bom\{font-size:\d+px\}/.test(html));
{ // ⚠️ กฎ 22px ต้องอยู่หลังกฎ 19px (selector เดียวกัน · @media ไม่เพิ่ม specificity) — ผู้ตรวจ #158 รอบ 1 ข้อ 1
  const at19 = html.indexOf('tr.mrp-po.open > td.mono{font-size:19px'), at22 = html.indexOf('tr.mrp-po.open > td.mono{font-size:22px}');
  ok('จอคอม: หัวใบที่กาง 22px ชนะ 19px จริง (อยู่ล่างกว่า)', at19 >= 0 && at22 > at19, at19 + ' / ' + at22);
}
ok('ช่องสถานะของแถว PO เลื่อนด้วย position:relative ห่างจาก PO Qty. (เจ้าของขอ 14 พ.ย. 2026)', /\.mrp \.mrp-stin\{position:relative;left:\d+px/.test(html) && (mrpHtml.match(/class="mrp-stin"/g) || []).length === 2);
ok('จอทำ WK จากล็อตเป็นตัวจาง + ชี้เมาส์บอกที่มา', html.includes(`:class="{ 'mrp-wklot': r.weekFrom === 'lot' }" :title="r.weekRaw"`) && /td\.mrp-wklot\{color:/.test(html));
ok('ตาราง BOM ไม่มีคอลัมน์จ่ายแล้ว — ปิดใบดูจาก plan แทน (เจ้าของขอ 13 พ.ย. 2026)',
   /<th class="r">รับแล้ว<\/th><th class="mrp-gap"><span>สถานะ<\/span><\/th><\/tr>/.test(mrpHtml) && !mrpHtml.includes('mrpNum(l.issued)'));
ok('ป้ายสถานะเลื่อนด้วย position:relative ไม่ใช่ padding/width — คอลัมน์อื่นต้องไม่เลื่อนตาม (เจ้าของทัก 13 พ.ย. 2026)',
   // ป้าย "จบเรื่องแล้ว" เป็น <button> — ต้องเลื่อนด้วยกฎเดียวกับ <span> ไม่งั้นป้ายในคอลัมน์ไม่อยู่แนวเดียวกัน (รีวิว #165 ข้อ 1)
   /\.mrp-bom \.mrp-gap > span,\.mrp-bom \.mrp-gap > button\{position:relative;left:/.test(html) && !/\.mrp-gap\{[^}]*width/.test(html));
ok('ใบที่กางมีแถวเว้นที่ว่างทั้งบนและล่าง แยกจากใบข้าง ๆ (เจ้าของขอ 13 พ.ย. 2026)',
   (mrpHtml.match(/<tr v-if="mrpOpen\[r\.po\]" class="mrp-space"/g) || []).length === 2 && /tr\.mrp-space > td\{height:/.test(html));
ok('ใบที่กาง: WK · วันที่ · PO · P/N · PO Qty. ตัวใหญ่ตัวหนา (เจ้าของขอ 13 พ.ย. 2026)', /tr\.mrp-po\.open > td\.mono\{font-size:\d+px;font-weight:700/.test(html));
ok('PO ที่กางอยู่ติดคลาส open + แถวรายละเอียดมีคลาสของตัวเอง ให้ CSS แยกให้เห็นชัด',
   mrpHtml.includes(':class="{ open: mrpOpen[r.po] }"') && mrpHtml.includes('class="mrp-det"') && /tr\.mrp-po\.open > td\{/.test(html));

{
  // ผู้ตรวจ #177 รอบ 2: ใบที่พับไว้ในหน้า short / over ไม่มีแถวใน DOM — กดป้ายจาก MRP แล้วต้องกางใบนั้นก่อนหาแถว
  const appF = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const go = appF.slice(appF.indexOf('function mrpGoSettled('), appF.indexOf('async function foRestart('));
  ok('จอ: ป้ายจบเรื่องแล้วกางใบเป้าหมายทั้ง short (fsFold) และ over (foFold) ก่อนสลับแท็บ',
     /if \(over\) foFold\[po\] = false; else fsFold\[po\] = false;/.test(go)
     && go.indexOf('foFold[po] = false') < go.indexOf("tab.value = over ? 'fover' : 'fshort'"));
}
ok('จอ: ป้ายที่มี via เป็นปุ่มเรียก mrpGoSettled · ตาราง short / ยกเลิก short / ยกเลิก over ติด data-fid ให้หาแถวเจอ',
   mrpHtml.includes('@click="mrpGoSettled(l, r.po)"')
   // หน้า short / over จัดกลุ่มราย PO (21 พ.ย. 2026): แถวเรื่องทุกปุ่มกรอง (รอของ · ปิดแล้ว · ยกเลิก) ติด data-fid
   && (html.match(/<tr v-for="r in g\.items" :key="r\.s\.id" class="fol-it" :data-fid="r\.s\.id">/g) || []).length === 4
   && (html.match(/<tr v-for="x in g\.items" :key="x\.s\.id" class="fol-it" :data-fid="x\.s\.id">/g) || []).length === 2);

ok('จอ: ปุ่มกลับไป MRP ขึ้นเฉพาะตอนอยู่แท็บ short / over · แถวรหัสใน MRP ติด data-mrp-line ให้กลับมาถึงแถวเดิม',
   html.includes(`v-if="mrpBack && (tab === 'fshort' || tab === 'fover')"`) && html.includes('@click="mrpGoBack"')
   && mrpHtml.includes(`:data-mrp-line="r.po + '|' + l.code"`)
   && /mrpBack\.value = \{ po, code: l\.code \}/.test(readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8')));

ok('จอ: กดไป / กลับ ตั้ง pin ให้แถวขึ้นเสมอ · ตาราง short ใช้ sliceKeep · ตาราง MRP ใช้ mrpKeep · เปลี่ยนตัวกรองแล้วล้าง pin',
   ((a) => a.includes('followPin.value = v.id;') && a.includes('if (b) mrpPin.value = b.po;')
     && a.includes('sliceKeep(fsAll.value, SHOW_MAX, r => r.s.id === followPin.value)')
     && a.includes('mrpKeep(mrpAll.value,') && a.includes('หาแถวของเรื่องนี้ไม่เจอ — เรื่องนี้อาจยังไม่มีเจ้าของ') && a.includes("watch([mrpQ, mrpFilter, mrpDone], () => { mrpPin.value = ''; });"))
   (readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8')));

console.log('\n=== ยอดคงคลังราย PO (เจ้าของสั่ง 18 พ.ย. 2026) ===');
{
  const { makeEntry, voidEntry } = await import('../v2/core/ledger.js');
  const { poStocks, poMoves, poStockOf } = await import('../v2/core/balance.js');
  const { poHeaderIndex } = await import('../v2/master/po-kit.js');
  const mk = (kind, code, qty, po, x = {}) => makeEntry({ entity: EN, person: 'สมชาย', kind, material_code: code, qty, doc_ref: po,
    ...(kind === 'receive' ? { lot: 'L1' } : {}), ...(kind === 'sendback' ? { reason_code: 'over' } : {}), ...x });
  const P1 = 'TM0001H961', P2 = 'TM0001H962';
  const es = [mk('receive', A, 20, P1, { at: '2026-11-02T01:00:00.000Z' }), mk('issue', A, 15, P1, { at: '2026-11-03T01:00:00.000Z' }),
              mk('sendback', A, 2, P1, { at: '2026-11-04T01:00:00.000Z' }), mk('issue', B, 3, P1),
              mk('receive', X, 4, P1), voidEntry(mk('issue', A, 99, P1), { by: 'ก', reason: 'คีย์ผิด' }),
              mk('receive', A, 7, P2), mk('issue', A, 7, P2), mk('issue', A, 5, ''),
              makeEntry({ entity: 'OTHER', person: 'ข', kind: 'issue', material_code: A, qty: 50, doc_ref: P1 })];
  const st = poStocks(es, EN);
  ok('ยอดราย PO = poStockOf ทุกใบทุกรหัส (หน้าจ่ายออกกับหน้ายอดคงคลังห้ามคนละเลข)',
     [...st].every(([po, m]) => [...m].every(([c, r]) => JSON.stringify(r) === JSON.stringify(poStockOf(es, EN, po).get(c)))) && st.size === 2);
  const head = poHeaderIndex(poList);
  const [r1] = stockPnRows(st, { headerOf: head, bomRowsOf });
  ok('P/N เดียวรวมทุก PO ของมัน · PO เรียงวันที่เก่าก่อน · วันที่เก่าสุด',
     r1.pn === 'PN-A' && r1.pos.map(p => p.po).join() === [P1, P2].join() && r1.oldest === '2026-11-01');
  ok('วัตถุดิบ: รหัสตาม BOM ก่อน แล้วรหัสนอก BOM', r1.lines.map(l => l.code + (l.inBom ? '' : '*')).join() === [A, B, X + '*'].join());
  const la = r1.lines[0];
  ok('ยอดของ P/N = ผลรวมยอดราย PO · ไม่นับที่ยกเลิก / นิติบุคคลอื่น / ไม่ใส่ PO (A3)',
     la.bal === 3 && la.issued === 22 && la.recv === 27 && r1.lines[1].bal === -3 && r1.nNeg === 1 && r1.nLeft === 3, JSON.stringify(la));
  ok('กางวัตถุดิบ: ยอดแยกราย PO ตรงกับ poStockOf ทุกใบ',
     la.byPo.map(p => p.po + ':' + p.bal).join() === `${P1}:3,${P2}:0` && la.byPo.every(p => p.bal === poStockOf(es, EN, p.po).get(A).bal));
  ok('แยกราย PO มี PO qty. จากไฟล์ PO', la.byPo[0].order === 10);
  {
    // ยอดตามสูตร (เจ้าของสั่ง 22 พ.ย. 2026 — ให้เห็นว่าจ่ายถูกจ่ายผิด) · A ใช้ 2 · B ใช้ 0.5 · ทั้งสองใบสั่ง 10
    const lb = r1.lines[1], lx = r1.lines[2];
    ok('ตาม BOM ราย PO = ใช้ต่อชิ้น × PO qty. · จ่ายเทียบ BOM = จ่ายออก − ตาม BOM',
       la.byPo.map(p => p.po + ':' + p.need + ':' + p.issueDiff).join() === `${P1}:20:-5,${P2}:20:-13`, JSON.stringify(la.byPo));
    ok('ตาม BOM ของวัตถุดิบ = รวมทุก PO ที่นับ · จ่ายเทียบ BOM จากยอดรวม', la.usage === 2 && la.need === 40 && la.issueDiff === -18);
    ok('รหัสในสูตรขึ้นครบทุก PO แม้ใบนั้นยังไม่เคลื่อนไหว (ยอด 0 · ค้างจ่ายเต็มสูตร) · ยอดคงเหลือไม่เปลี่ยน',
       lb.byPo.map(p => p.po + ':' + p.issued + ':' + p.need + ':' + p.bal).join() === `${P1}:3:5:-3,${P2}:0:5:0`
       && lb.need === 10 && lb.issueDiff === -7 && lb.bal === -3, JSON.stringify(lb.byPo));
    ok('รหัสนอกสูตร: ตาม BOM = null (ไม่เดาเป็น 0)', lx.usage === null && lx.need === null && lx.issueDiff === null && lx.byPo[0].need === null);
    const hd2 = po => (po === P2 ? { pn: 'PN-A', date: '2026-11-02', order: 0 } : head(po));
    const [r3] = stockPnRows(st, { headerOf: hd2, bomRowsOf });
    ok('ใบที่ไม่รู้ PO qty.: ตาม BOM ของใบ = null และยอดรวมเป็น null ด้วย (ห้ามรวมแค่บางใบ)',
       r3.lines[0].byPo[1].need === null && r3.lines[0].byPo[0].need === 20 && r3.lines[0].need === null && r3.lines[0].issueDiff === null);
    const [r4] = stockPnRows(st, { headerOf: head, bomRowsOf: () => [{ code: A, usage: 0 }, { code: A, usage: 3 }] });
    ok('สูตรมีรหัสซ้ำ: ใช้บรรทัดแรกที่ใช้ > 0 แบบ mrpRows', r4.lines[0].usage === 3 && r4.lines[0].byPo[0].need === 30);
    ok('ป้ายจ่ายเทียบ BOM: เกิน · ยังจ่ายไม่ครบ = ไม่มีป้าย (เจ้าของสั่ง 27 พ.ย. 2026) · ครบ (เศษหลักที่ 5 นับว่าครบ) · null',
       [bpDiffLabel(2.5), bpDiffLabel(-7), bpDiffLabel(0), bpDiffLabel(0.00001), bpDiffLabel(null)].map(x => x.join(':')).join()
       === 'จ่ายเกิน 2.5:bad,:,ครบ:ok,ครบ:ok,—:');
    const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
    ok('จอ: คอลัมน์ ตาม BOM / จ่ายเทียบ BOM ทั้งแถววัตถุดิบและแถวราย PO',
       html.includes('{{ mrpNum(l.need) }}') && html.includes('{{ mrpNum(p.need) }}')
       && html.includes('bpDiffLabel(l.issueDiff)[0]') && html.includes('bpDiffLabel(p.issueDiff)[0]'));
    ok('จอ: ป้ายขึ้นเฉพาะครบ / จ่ายเกิน · ยังจ่ายไม่ครบ = ช่องว่าง ไม่ใช่ "—" · ไม่รู้ยอดตาม BOM = "—"',
       html.includes('<span v-if="bpDiffLabel(l.issueDiff)[1]" class="tag"')
       && html.includes('<span v-else-if="bpDiffLabel(p.issueDiff)[1]" class="tag"')   // แถว PO: จ่ายเกินเป็นปุ่มกดแก้ (28 พ.ย. 2026) ที่เหลือเป็นป้ายเหมือนเดิม
       && ['l', 'p'].every(v => html.includes(`<span v-else-if="${v}.issueDiff == null" class="hint">—</span>`)));
    ok('จอ: ป้าย "จ่ายเกิน" ของแถว PO กดแล้วเปิดกล่องแก้ (bpFixOpen) ไม่พับ/กางแถว',
       /<button v-if="bpDiffLabel\(p\.issueDiff\)\[1\] === 'bad'" class="tag bad bp-frac"[^>]*@click\.stop="bpFixOpen\(r\.pn, p\.po, l\.code\)"/.test(html));
    ok('จอ: ปุ่ม "แก้ไข" ต่อจากปุ่มจ่าย ทุกแถวที่มีรายการจ่าย · แดงเฉพาะแถวจ่ายเกิน / คงเหลือติดลบ · เปิดกล่องเดียวกัน (เจ้าของสั่ง 28 พ.ย. 2026)',
       /\.btn\.danger\{background:var\(--bad\)/.test(html)
       && /<button v-if="p\.issued > 0" class="btn" :class="\{ danger: bpDiffLabel\(p\.issueDiff\)\[1\] === 'bad' \|\| p\.bal < 0 \}"[^>]*@click\.stop="bpFixOpen\(r\.pn, p\.po, l\.code\)">แก้ไข<\/button>/.test(html));
    ok('จอ: หัวกล่องแก้ใช้เกณฑ์ "เกิน" ตัวเดียวกับสีปุ่ม (bpDiffLabel) · แถวที่เพิ่มไม่ได้บอกว่าเพิ่มไม่ได้ ไม่ขึ้นเพดานเท่ายอดเดิม (ผู้ตรวจ #212)',
       /bpFixRow && \(bpDiffLabel\(bpFixRow\.issueDiff\)\[1\] === 'bad' \|\| bpFixRow\.bal < 0\) \? 'แก้รายการจ่ายที่เกิน'/.test(html)
       && /v-if="bpFixChk && bpFixChk\.maxUp > bpFixChk\.old">· คีย์น้อยไปใส่เพิ่มได้ไม่เกิน/.test(html) && html.includes('· เพิ่มไม่ได้ — ')
       && !html.includes('ลดได้อย่างเดียว') && !html.includes('ปุ่มแก้ไขสีแดง ขึ้นเฉพาะแถว'));
    ok('จอ: ไม่มีคอลัมน์ส่งคืน Delta แล้ว — ยอดส่งคืนขึ้นเป็นตัวสีเหลืองใต้ยอดจ่ายออก (ของออกจากคลัง · เจ้าของสั่ง 22 พ.ย. 2026)',
       html.includes('{{ mrpNum(l.issued) }}<div v-if="l.sendback" class="bp-sb">') && html.includes('{{ mrpNum(p.issued) }}<div v-if="p.sendback" class="bp-sb">')
       && !html.includes('l.sendback ? mrpNum(l.sendback)') && !html.includes('p.sendback ? mrpNum(p.sendback)'));
    ok('จอ: บรรทัดส่งคืน Delta ในรายการเคลื่อนไหวเป็นสีเหลือง (เจ้าของสั่ง 22 พ.ย. 2026)',
       html.includes(`<td :style="m.e.kind === 'sendback' ? 'color:var(--warn);font-weight:600' : ''">{{ m.label }}</td>`)
       && html.includes(`m.e.kind === 'sendback' ? 'color:var(--warn);font-weight:600'`));
  }
  {
    const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8'), html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
    ok('ยอดติดลบราย PO กดแล้วเปิดกล่องแก้ · ไม่มีทางพาไปแท็บ Log แล้ว (แก้จากกล่องได้ครบ · เจ้าของสั่ง 28 พ.ย. 2026)',
       html.includes('v-if="p.bal < 0" class="bp-lnk" :data-bpfix-bal="bpKey(p.po, l.code)" @click.stop="bpFixOpen(r.pn, p.po, l.code)"')
       && !/bpGoLog|bpGoBack|bpBack/.test(app + html) && !html.includes('ดูทุกรายการใน Log'));
  }
  {
    // จ่ายผิดใบ: ใบหนึ่งติดลบ อีกใบบวกหายกันพอดี — ยอดรวม 0 แต่ห้ามหายจากจอ และต้องขึ้นป้าย "จ่ายเกินรับ"
    const es2 = [mk('receive', A, 20, P1), mk('issue', A, 25, P1), mk('receive', A, 20, P2), mk('issue', A, 15, P2)];
    const [r2] = stockPnRows(poStocks(es2, EN), { headerOf: head, bomRowsOf }), l2 = r2.lines[0];
    ok('จ่ายผิดใบ: ยอดรวม 0 แต่ใบหนึ่งติดลบ → ไม่ถูกซ่อน และนับเป็น "จ่ายเกินรับ"',
       l2.bal === 0 && l2.byPo.map(p => p.bal).join() === '-5,5' && l2.live && l2.neg
       && !r2.empty && r2.nLeft === 1 && r2.nNeg === 1,
       JSON.stringify({ bal: l2.bal, live: l2.live, neg: l2.neg, nLeft: r2.nLeft, nNeg: r2.nNeg, empty: r2.empty }));
    const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
    ok('จอ: ตัวกรองบรรทัดวัตถุดิบกับช่องค้นหาใช้ l.live (ไม่ใช่ยอดรวม) จะได้ไม่ซ่อนใบที่ติดลบ',
       // ตัวกรองบรรทัดย้ายเข้า bpLinesOf ใน app.js (ค้นรหัสแล้วโชว์แค่บรรทัดนั้น · 28 พ.ย. 2026) — ยังต้องใช้ x.live เหมือนเดิม
       // 1 ธ.ค. 2026: ย้ายต่อเข้า pnLineShown (ติ๊กยอดศูนย์) — ตัวนั้นยังเช็ก l.live ก่อนเสมอ (เทสหัวข้อ "ติ๊กแสดงรายการที่ยอดเป็นศูนย์ด้วย")
       html.includes('v-for="l in bpLinesOf(r)"')
       && readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').includes('r.lines.filter(x => bpFull[r.pn] || pnLineShown(x, { zero: balZero.value }))')
       && readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').includes('r.lines.some(l => shown(l) && l.code.includes(q))'));
  }
  {
    /* รหัสนอกสูตรที่เคลื่อนไหวหลายใบ ต้องรวมครบทุกใบ (ผู้ตรวจ #184 รอบ 1)
     * เดิมลูปรหัสนอกสูตรเช็ก lines.has(code) ทั้งที่ตัวมันเองใส่รหัสนั้นเข้า lines → ใบที่ 2 ขึ้นไปหายทั้งก้อน */
    const es4 = [mk('receive', A, 20, P1), mk('issue', A, 10, P1),
                 mk('receive', X, 4, P1), mk('issue', X, 1, P1),
                 mk('receive', X, 9, P2), mk('issue', X, 2, P2)];
    const st4 = poStocks(es4, EN);
    const lx4 = stockPnRows(st4, { headerOf: head, bomRowsOf })[0].lines.find(l => l.code === X);
    ok('รหัสนอกสูตรที่เคลื่อนไหวสองใบ: กางได้ครบสองใบ และยอดรวม = ผลรวมทั้งสองใบ',
       lx4.byPo.map(p => p.po).join() === [P1, P2].join()
       && lx4.recv === 13 && lx4.issued === 3 && lx4.bal === 10
       && lx4.byPo.every(p => JSON.stringify(poStockOf(es4, EN, p.po).get(X)) ===
                              /* ลำดับ key ต้องตรงกับที่ poStockOf คืน: recv, sendback, issued, frac, bal */
                              JSON.stringify({ recv: p.recv, sendback: p.sendback, issued: p.issued, frac: p.frac, bal: p.bal })),
       JSON.stringify({ recv: lx4.recv, issued: lx4.issued, bal: lx4.bal, byPo: lx4.byPo.map(p => p.po + ':' + p.bal) }));
    // กลุ่ม "ไม่รู้ P/N" ไม่มีรหัสในสูตรเลย (bomRowsOf ไม่ถูกเรียก) ทุกรหัสจึงเดินผ่านลูปนี้ → โดนหนักสุด
    const N1 = 'TM0009001', N2 = 'TM0009002';
    const es5 = [mk('receive', A, 100, N1), mk('issue', A, 40, N1), mk('sendback', A, 1, N1),
                 mk('receive', A, 60, N2), mk('issue', A, 10, N2)];
    const r5 = stockPnRows(poStocks(es5, EN), { headerOf: head, bomRowsOf }).find(g => g.pn === '');
    ok('กลุ่มไม่รู้ P/N: รหัสเดียวกันสองใบ ยอดรวมครบทั้งสองใบ (ไม่ใช่เหลือใบแรกใบเดียว)',
       r5.lines.length === 1 && r5.lines[0].recv === 160 && r5.lines[0].issued === 50
       && r5.lines[0].sendback === 1 && r5.lines[0].bal === 109 && r5.lines[0].byPo.length === 2,
       JSON.stringify(r5.lines));
  }
  {
    /* ใบที่แท็บ MRP ไม่มีแถวให้เลย ไม่ใช่ "ใบที่ปิดแล้ว" แต่คือใบที่ MRP ตัดสินไม่ได้ — ห้ามซ่อน (B4 · ผู้ตรวจ #175 รอบ 2)
     * มีแต่รายการจ่ายออก จึงไม่อยู่ใน started · มี plan แต่ไม่มีใบนี้ใน plan → mrpRows ไม่สร้างแถว */
    const BAD = 'TM0001H888', P4 = 'TM0001H964';   // BAD = พิมพ์เลข PO ผิด (ไม่อยู่ในไฟล์ PO) · P4 = อยู่ในไฟล์ PO แต่ยังไม่เคยรับเข้า
    const es3 = [mk('issue', A, 5, BAD), mk('issue', A, 5, P4), mk('receive', A, 1, 'TM0001H961'), mk('receive', A, 1, 'TM0001H967')];
    const PL3 = planMap([{ po: 'TM0001H961', week: 'WK1', qty: 10, shipped: 0, left: 10 },
                         { po: 'TM0001H967', week: 'WK1', qty: 10, shipped: 10, left: 0 }]);   // ส่งครบ = จบ (จอซ่อน)
    const app0 = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    const rs3 = mrpRows(es3, EN, { poList, bomRowsOf, plan: PL3, today: TODAY });
    ok('ใบที่มีแต่จ่ายออก (เลข PO ผิด / จ่ายก่อนรับ) แท็บ MRP ไม่มีแถวให้',
       !rs3.some(r => r.po === BAD || r.po === P4), rs3.map(r => r.po).join());
    const keep = openPoKeep(rs3);
    ok('ตัวกรอง "ยังไม่ปิด" ปล่อยใบที่ MRP ไม่มีแถวให้ผ่าน (ปิดแล้ว ≠ ตัดสินไม่ได้)',
       keep(BAD) && keep(P4) && keep('TM0001H961') && !keep('TM0001H967'));
    const got = stockPnRows(poStocks(es3, EN), { headerOf: head, bomRowsOf, keepPo: keep });
    const poBal = pn => (got.find(r => r.pn === pn)?.lines.find(l => l.code === A)?.byPo || []).map(p => p.po + ':' + p.bal).join();
    ok('ยอดติดลบของใบที่พิมพ์เลข PO ผิด ยังเห็นในมุมมองเริ่มต้น', poBal('') === BAD + ':-5', poBal(''));
    ok('ยอดติดลบของใบที่คีย์จ่ายก่อนรับ (ไม่มีใน plan) ยังเห็น · ใบที่ plan บอกว่าส่งครบยังถูกซ่อนตามเดิม',
       poBal('PN-A') === 'TM0001H961:1,' + P4 + ':-5', poBal('PN-A'));
    ok('ต่อสายตัวกรองเข้าหน้ายอดคงคลัง (openPoKeep ไม่ใช่ Set ของใบที่ยังไม่ปิด)',
       app0.includes('mrpErr.value ? null : openPoKeep(mrpAll.value)') && app0.includes('keepPo: bpClosed.value ? null : bpOpenPos.value'));
  }
  {
    /* กดแถวแล้ว "กาง" ได้จริงไหม — ของที่เทสแบบอ่านซอร์สจับไม่ได้ (ผู้ตรวจ #175 รอบ 3 ข้อ 1)
     * เดิมตัวเก็บสถานะเป็น ref() แล้วเทมเพลตส่งตัวมันเข้า flip() · Vue แกะ ref ให้ก่อนส่งเข้าฟังก์ชันเสมอ
     * (proxyRefs — กับดักเดียวกับ CLAUDE.md §8.1) ฟังก์ชันจึงได้อ็อบเจกต์ธรรมดา แล้ว r.value เป็น undefined
     * → TypeError เงียบ ๆ ทั้งสี่ชั้น เพราะ vue.global.prod.js ไม่เตือนอะไร
     * ที่นี่จึงเอา @click จริงจากเทมเพลต มาคอมไพล์ด้วย Vue ตัวจริงแล้ว "กด" — ไม่ต้องเปิดเบราว์เซอร์ */
    const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
    const Vue = new Function(readFileSync(new URL('../v2/lib/vue.global.prod.js', import.meta.url), 'utf8') + '\nreturn Vue;')();
    globalThis.Vue = Vue;   // โค้ดที่ compile() สร้างอ้าง Vue ตัวโกลบอล เหมือนตอนรันในเบราว์เซอร์
    const { ref, reactive, computed, proxyRefs, compile } = Vue;
    const srcLine = k => {
      const i = app.indexOf(k);
      if (i < 0) throw new Error('หาไม่เจอใน app.js: ' + k);
      return app.slice(app.lastIndexOf('\n', i) + 1, app.indexOf('\n', i));
    };
    const make = new Function('ref', 'reactive',
      [srcLine('bpOpen = '), srcLine('const bpKey = '), srcLine('const flip = ')].join('\n')
      + '\nreturn { bpOpen, bpCode, bpLine, bpFull, bpKey, flip };');
    // ctx = สิ่งที่เทมเพลตเห็นจริง (ค่าที่ setup() คืน ถูก proxyRefs แกะ ref ให้ก่อนเสมอ)
    const ctx = proxyRefs({ ...make(ref, reactive), r: { pn: 'PN-A' }, l: { code: 'AC01' }, p: { po: P1 } });
    const press = ex => { compile(`<button @click="${ex}"></button>`)(ctx).props.onClick(); };
    const shown = computed(() => [ctx.bpOpen['PN-A'], ctx.bpCode[ctx.bpKey('PN-A', 'AC01')],
                                  ctx.bpLine[ctx.bpKey(P1, 'AC01')], ctx.bpFull['PN-A']].map(v => !!v).join());
    const clicks = [...html.matchAll(/@click(?:\.stop)?="(flip\([^"]*\))"/g)].map(m => m[1]);
    ok('เทมเพลตมีจุดกดกางครบสี่ชั้น (P/N · วัตถุดิบ · ราย PO · แสดงทุกรายการตาม BOM)',
       clicks.length === 4 && new Set(clicks).size === 4, clicks.join(' · '));
    const before = shown.value;   // ต้องอ่านก่อนกด ให้ computed ติด cache — ตัวเก็บที่ไม่ reactive จะไม่แจ้งให้วาดใหม่
    let err = '';
    try { clicks.forEach(press); } catch (e) { err = String(e.message); }
    ok('กดแถวแล้วกางได้จริงทั้งสี่ชั้น และจอรู้ว่าค่าเปลี่ยน (เทมเพลตแกะ ref ให้ก่อนส่งเข้า flip)',
       before === 'false,false,false,false' && !err && shown.value === 'true,true,true,true', err || before + ' → ' + shown.value);
    let err2 = '';
    try { clicks.forEach(press); } catch (e) { err2 = String(e.message); }
    ok('กดซ้ำพับกลับได้', !err2 && shown.value === 'false,false,false,false', err2 || shown.value);
  }
  ok('นับเฉพาะ PO ที่ส่ง keepPo (ใบที่ยังไม่ปิด)', stockPnRows(st, { headerOf: head, bomRowsOf, keepPo: po => po === P2 })[0].lines[0].bal === 0);
  ok('ทุกรหัสเหลือ 0 = ของหมดแล้ว (จอซ่อนไว้)', stockPnRows(st, { headerOf: head, bomRowsOf, keepPo: po => po === P2 })[0].empty && !r1.empty);
  ok('รหัสใน BOM ที่ยังไม่เคยรับ ขึ้นเป็น 0', stockPnRows(new Map([[P1, new Map()]]), { headerOf: head, bomRowsOf })[0].lines.length === 2);
  ok('PO ที่ยังไม่นำเข้าไฟล์ (ไม่รู้ P/N) รวมไว้ท้ายสุด',
     stockPnRows(new Map([['TM9', new Map()], [P1, new Map()]]), { headerOf: head, bomRowsOf }).map(r => r.pn).join() === 'PN-A,');
  const mv = poMoves(es, EN, P1, A);
  ok('รายการเคลื่อนไหวของรหัสใน PO: เรียงเก่าไปใหม่ · คงเหลือสะสมจบที่ยอดของใบ',
     mv.map(m => m.qty).join() === '20,-15,-2' && mv[mv.length - 1].run === la.byPo[0].bal, JSON.stringify(mv.map(m => [m.qty, m.run])));
  throws('poStocks ลืมส่ง entity ไม่ได้ (A3)', () => poStocks(es, ''), 'นิติบุคคล');
  throws('poMoves ลืมส่ง entity ไม่ได้ (A3)', () => poMoves(es, '', P1, A), 'นิติบุคคล');
}

console.log('\n=== ช่องกางไม่ดันตารางล้นขวา (เจ้าของแจ้ง 22 พ.ย. 2026) ===');
{
  // "PO ที่นับ" ของ P/N ที่มีหลายใบเป็นบรรทัดเดียวยาว — ถ้าห้ามขึ้นบรรทัดใหม่ (สืบจาก .mrp td) ตารางทั้งก้อนล้นจอ ตัวเลขหลุดขวา
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  ok('จอ: .mrp-in ให้ข้อความขึ้นบรรทัดใหม่ได้ (white-space:normal)', /\.mrp-in\{[^}]*white-space:normal/.test(html));
  ok('จอ: บรรทัด "PO ที่นับ" ยังอยู่ใน .mrp-in', /<div class="mrp-in">\s*<div class="hint">PO ที่นับ:/.test(html));
}

console.log('\n=== จ่ายออกทีละ PO จากหน้ายอดคงคลัง (เจ้าของสั่ง 25 พ.ย. 2026) ===');
{
  const { poIssueCheck } = await import('../v2/master/mrp.js');
  // ตาม BOM 3 · รับ 2.604 · ยังไม่จ่าย → จ่ายได้สูงสุด = คงเหลือ 2.604 (น้อยกว่าที่ BOM ยังให้จ่าย)
  const p = { need: 3, recv: 2.604, sendback: 0, issued: 0, bal: 2.604 };
  const a = poIssueCheck(p, 2.604);
  ok('จ่ายเท่าคงเหลือพอดี = ผ่าน · จ่ายได้สูงสุด = min(ตาม BOM − จ่ายแล้ว, คงเหลือ PO)', a.ok && a.max === 2.604 && a.bomLeft === 3);
  ok('เกินคงเหลือของ PO นี้ (ของที่รับเข้ามา) = ไม่ผ่าน · ไม่เผื่อเศษ', !poIssueCheck(p, 2.605).ok && poIssueCheck(p, 2.605).overRecv);
  // ตาม BOM 10 · จ่ายไปแล้ว 8 · ยังมีของ 5 → จ่ายสะสมเกิน BOM ถ้าครั้งนี้เกิน 2
  const q = { need: 10, recv: 13, sendback: 0, issued: 8, bal: 5 };
  ok('จ่ายสะสมเกิน BOM = ไม่ผ่าน แม้ยังมีของ', poIssueCheck(q, 2).ok && !poIssueCheck(q, 2.5).ok && poIssueCheck(q, 2.5).overBom
     && !poIssueCheck(q, 2.5).overRecv && poIssueCheck(q, 0).max === 2);
  ok('จ่ายเกิน BOM ไปแล้ว: จ่ายได้สูงสุด 0 · จ่ายเพิ่มไม่ได้', poIssueCheck({ need: 5, issued: 6, bal: 3 }, 1).max === 0
     && !poIssueCheck({ need: 5, issued: 6, bal: 3 }, 1).ok);
  ok('ไม่รู้ยอดตาม BOM (นอกสูตร / ไม่รู้ PO qty.) = ใช้แค่คงเหลือ PO', poIssueCheck({ need: null, issued: 0, bal: 40 }, 40).ok
     && poIssueCheck({ need: null, issued: 0, bal: 40 }, 0).bomLeft === null && !poIssueCheck({ need: null, issued: 0, bal: 40 }, 41).ok);
  ok('0 · ว่าง · ติดลบ = ยังจ่ายไม่ได้', [0, null, '', -1].every(x => !poIssueCheck(p, x).ok));
  ok('คงเหลือติดลบ: จ่ายได้สูงสุด 0', poIssueCheck({ need: 10, issued: 12, bal: -2 }, 0).max === 0);

  // จอ: ปุ่มจ่ายอยู่ท้ายแถว PO ใต้วัตถุดิบ · กดแล้วไม่พับแถว · ปุ่มบันทึกปิดเมื่อไม่ผ่าน · ไม่มีทางลัดไปหน้าจ่ายออก (#178)
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: ปุ่ม "จ่าย" ท้ายแถว PO เรียก bpIssOpen(r.pn, p.po, l.code) แบบ @click.stop',
     /@click\.stop="bpIssOpen\(r\.pn, p\.po, l\.code\)">จ่าย<\/button>/.test(html));
  ok('จอ: ปุ่มบันทึกปิดเมื่อไม่ผ่านกฎ / ไม่มีชื่อผู้จ่าย / ไม่มีชื่อผู้เบิก / ไม่มีวันที่',
     /@click="bpIssSave"\s*:disabled="!bpIssChk \|\| !bpIssChk\.ok \|\| !bpIss\.person \|\| !bpIss\.requester \|\| !bpIss\.date \|\| bpIss\.busy"/.test(html));
  ok('จอ: มีช่องชื่อผู้เบิก ต่อจากชื่อผู้จ่าย (เจ้าของขอ 28 พ.ย. 2026)',
     /ชื่อผู้จ่าย<input v-model\.trim="bpIss\.person"><\/label>\s*<label class="f grow">ชื่อผู้เบิก<input v-model\.trim="bpIss\.requester"/.test(html));
  ok('app.js: เปิดกล่องตั้งวันที่เป็นวันนี้ · บันทึกเช็กกฎซ้ำก่อนเขียน · อ้าง PO ของปุ่มที่กด',
     /bpIssOpen\(pn, po, code\) \{\s*Object\.assign\(bpIss, \{ open: true, pn, po, code, date: todayLocal\(\)/.test(app)
     && /if \(bpIss\.busy \|\| !c \|\| !c\.ok \|\| !bpIss\.person \|\| !bpIss\.requester \|\| !bpIss\.date \|\| futureBlocked\(bpIss\.date\)\) return;/.test(app)
     && /postPoIssue\(\{ po: bpIss\.po, code: bpIss\.code, pn: bpIss\.pn,/.test(app) && /doc_kind: 'po', doc_ref: p\.po, part_no: pn,/.test(app));
  ok('app.js: ผู้เบิกลงหมายเหตุเป็น "ผู้เบิก: ชื่อ" (ไม่เพิ่มช่องใหม่ ไม่ต้องแก้ Apps Script) · เปิดกล่องใหม่ล้างชื่อผู้เบิก',
     /'ผู้เบิก: ' \+ requester/.test(app) && /requester: bpIss\.requester/.test(app) && /date: todayLocal\(\), requester: '', qty: null/.test(app));
  ok('ไม่มีทางลัดพาไปหน้าจ่ายออก (goIssue) กลับมา', !/goIssue/.test(app));
  ok('จอ: กล่องแก้โชว์จ่ายสะสม · แถวแดงกับป้ายเกิน BOM / เกินรับเข้า / ซ้ำกับรายการไหน (poOverRows · เจ้าของสั่ง 28 พ.ย. 2026)',
     /<tr v-for="x in bpFixRows"/.test(html) && html.includes('<th class="r">จ่ายสะสม</th>')
     && html.includes('เกิน BOM {{ mrpNum(x.overBom) }}') && html.includes('เกินรับเข้า {{ mrpNum(x.overRecv) }}')
     && html.includes('ซ้ำกับรายการ {{ localDate(x.dupOf.at) }}') && /poOverRows\(bpFixList\.value, bpFixRow\.value/.test(app));
  // ผู้ตรวจ #206 รอบ 1: แก้แถวเก่าแล้วล้างเศษ ต้องไม่ลงวันเก่ากว่าใบจ่ายใบล่าสุด — ยกเลิกใบใหม่ทีหลังยอด PO ยังตรง (ยอดจริง ไม่ใช่รูปโค้ด)
  const { makeEntry, voidEntry } = await import('../v2/core/ledger.js');
  const { poStockOf, fracSweep, fracTwins } = await import('../v2/core/balance.js');
  const run = (pickAt) => {
    const mk = (kind, qty, at) => makeEntry({ entity: 'E', kind, material_code: 'C1', qty, doc_kind: 'po', doc_ref: 'PO-1', person: 'ก',
                                              at, ...(kind === 'receive' ? { lot: 'L1' } : {}) });
    const A = mk('issue', 60, '2026-11-02T01:00:00.000Z'), B = mk('issue', 40.5, '2026-11-05T01:00:00.000Z');
    let book = [mk('receive', 100, '2026-11-01T01:00:00.000Z'), A, B];
    // ทางเดียวกับ bpFixSave: ยกเลิก A (+ ล้างเศษคู่) → ใบแทน 59 ณ วันของ A → ล้างเศษ
    const gone = [voidEntry(A, { by: 'ข', reason: 'แก้' }), ...fracTwins(book, A).map(t => voidEntry(t, { by: 'ข', reason: 'แก้' }))];
    book = book.map(e => gone.find(g => g.id === e.id) || e).concat(mk('issue', 59, A.at));
    const crumbs = fracSweep(book, 'E', 'PO-1', ['C1'], () => 1, { person: 'ข', at: pickAt(book, A.at) });
    book = book.concat(crumbs);
    const afterFix = poStockOf(book, 'E', 'PO-1').get('C1').bal;
    // วันหลังมีคนยกเลิกใบ B จากหน้า Log (doVoid ยกเลิกล้างเศษที่ผูกคู่ไปด้วย)
    const gone2 = [voidEntry(B, { by: 'ค', reason: 'ผิด' }), ...fracTwins(book, B).map(t => voidEntry(t, { by: 'ค', reason: 'ผิด' }))];
    book = book.map(e => gone2.find(g => g.id === e.id) || e);
    return { crumbs, afterFix, afterVoidB: poStockOf(book, 'E', 'PO-1').get('C1').bal };
  };
  const good = run((book, srcAt) => srcAt);   // แบบ bpFixSave: ส่งวันของใบที่แก้ตรง ๆ ให้ fracSweep ยกพื้นเวลาเอง (#202)
  ok('แก้แถวเก่า: ล้างเศษลงวันของใบจ่ายใบล่าสุด (5 พ.ย.) ไม่ใช่วันใบเก่า · ยกเลิกใบใหม่ทีหลัง ยอด PO = 41 ตรง (ผู้ตรวจ #206)',
     good.crumbs.length === 1 && good.crumbs[0].at === '2026-11-05T01:00:00.000Z' && good.afterFix === 0 && good.afterVoidB === 41,
     JSON.stringify(good));
  //   (บน main ก่อนมี #202 ส่งวันใบเก่าตรง ๆ แล้วข้อบนแดง ได้ 40.5 — ตอนนั้นจึงมี fixSweepAt แยก · เอาออกแล้วเพราะซ้ำกับพื้นใน fracSweep)
  ok('replaceIssue: ล้างเศษหลังใส่ใบแทนแล้ว ส่งวันของใบที่แก้ให้ fracSweep · ไม่มี fixSweepAt ซ้ำอีกชั้น',
     /entries\.value\.push\(\.\.\.add\);[\s\S]{0,500}crumbs = fracSweep\(entries\.value, entity\.value, po, \[src\.material_code\], fracTolAt,\s*\{ person: by, device: device\.value, at: src\.at, part_no: src\.part_no \}\)/.test(app)
     && !/fixSweepAt/.test(app));
}

console.log('\n=== แก้รายการจ่ายเกิน BOM จากหน้ายอดคงคลัง (เจ้าของสั่ง 28 พ.ย. 2026) ===');
{
  const { poFixCheck } = await import('../v2/master/mrp.js');
  // เศษ: ตาม BOM 0.0212 · จ่ายไป 0.0216 ครั้งเดียว → แนะนำ 0.0212 แล้วพอดี BOM
  const crumb = { need: 0.0212, issued: 0.0216 };
  const a = poFixCheck(crumb, 0.0216, 0.0212);
  ok('เศษเกิน: แนะนำจำนวนที่ทำให้พอดี BOM · แก้แล้วเกิน 0', a.ok && a.suggest === 0.0212 && a.after === 0.0212 && a.afterDiff === 0);
  // คีย์ซ้ำ: ตาม BOM 100 · จ่าย 100 สองครั้ง → แนะนำ 0 (รายการนี้ไม่ควรมี) · ใส่ 0 = ยกเลิกอย่างเดียว
  const dup = { need: 100, issued: 200 };
  ok('คีย์ซ้ำ: แนะนำ 0 · ใส่ 0 ได้ (ยกเลิกอย่างเดียว)', poFixCheck(dup, 100, 0).ok && poFixCheck(dup, 100, 0).suggest === 0
     && poFixCheck(dup, 100, 0).afterDiff === 0);
  // เพิ่มได้ถ้าไม่เกิน BOM / คงเหลือ PO (ปุ่มแก้ไขทุกแถว · เจ้าของสั่ง 28 พ.ย. 2026)
  const low = { need: 1000, issued: 600, bal: 300 };   // คีย์ 300 ทั้งที่ควร 400 · BOM ยังให้อีก 400 · ของยังมี 300
  ok('คีย์น้อยไป: เพิ่มได้ไม่เกิน เดิม + min(ที่ BOM ยังให้, คงเหลือ PO)', poFixCheck(low, 300, 400).ok && poFixCheck(low, 300, 400).up
     && poFixCheck(low, 300, 0).maxUp === 600 && poFixCheck(low, 300, 600).ok && !poFixCheck(low, 300, 600.001).ok
     && poFixCheck(low, 300, 600.001).overUp && poFixCheck({ need: 400, issued: 380, bal: 500 }, 80, 0).maxUp === 100
     && poFixCheck({ need: null, issued: 5, bal: 2 }, 5, 0).maxUp === 7);
  ok('ไม่เกินอะไร: ปุ่มแนะนำไม่มีความหมาย (suggest = เดิม) · คีย์มากไปลดได้ตามปกติ',
     poFixCheck(low, 300, 0).suggest === 300 && poFixCheck(low, 300, 250).ok && !poFixCheck(low, 300, 250).up);
  ok('เท่าเดิม / เพิ่มเกิน / ติดลบ / ว่าง ไม่ผ่าน',
     !poFixCheck(dup, 100, 100).ok && poFixCheck(dup, 100, 100).same && !poFixCheck(dup, 100, 150).ok && poFixCheck(dup, 100, 150).overUp
     && !poFixCheck(dup, 100, -1).ok && [null, '', 'x'].every(x => !poFixCheck(dup, 100, x).ok && poFixCheck(dup, 100, x).qty === null));
  // เกินหลายรายการ: ลดรายการเดียวแล้วยังเกิน → บันทึกได้ จอบอกยอดที่ยังเกิน
  const many = { need: 10, issued: 16 };
  ok('ลดแล้วยังเกิน BOM อยู่ = บันทึกได้ · afterDiff บอกยอดที่ยังเกิน · แนะนำไม่ต่ำกว่า 0',
     poFixCheck(many, 3, 0).ok && poFixCheck(many, 3, 0).afterDiff === 3 && poFixCheck(many, 3, 0).suggest === 0);
  ok('ไม่รู้ยอดตาม BOM: ลดได้ · ไม่มีคำแนะนำ', poFixCheck({ need: null, issued: 5 }, 5, 2).ok
     && poFixCheck({ need: null, issued: 5 }, 5, 2).suggest === null && poFixCheck({ need: null, issued: 5 }, 5, 2).afterDiff === null);
  // จ่ายเกินรับเข้า (คงเหลือ PO ติดลบ) — กล่องเดียวกัน (เจ้าของสั่ง 28 พ.ย. 2026)
  const neg = { need: 1000, issued: 900, bal: -100 };   // รับ 800 จ่าย 900 · ยังไม่เกิน BOM
  ok('คงเหลือติดลบ: แนะนำจำนวนที่ทำให้คงเหลือ = 0 · balAfter บอกคงเหลือหลังแก้',
     poFixCheck(neg, 300, 200).ok && poFixCheck(neg, 300, 0).suggest === 200 && poFixCheck(neg, 300, 200).balAfter === 0
     && poFixCheck(neg, 300, 250).balAfter === -50);
  ok('เกินทั้ง BOM และรับเข้า: แนะนำตัวที่ต้องลดมากกว่า (หายทั้งสองข้อ)',
     poFixCheck({ need: 500, issued: 600, bal: -30 }, 300, 0).suggest === 200
     && poFixCheck({ need: 500, issued: 530, bal: -80 }, 300, 0).suggest === 220);
  ok('ไม่รู้ยอดตาม BOM แต่คงเหลือติดลบ: ยังแนะนำได้จากคงเหลือ', poFixCheck({ need: null, issued: 50, bal: -10 }, 20, 0).suggest === 10);
  // รายการไหนทำให้เกิน (เจ้าของสั่ง 28 พ.ย. 2026)
  const { poOverRows } = await import('../v2/master/mrp.js');
  const E = (qty, at) => ({ qty, at });
  const cr = poOverRows([E(3, '2026-11-12T02:00Z'), E(3.0004, '2026-11-14T02:00Z')], { need: 6, issued: 6.0004, bal: 0.4996 });
  ok('เศษ: รายการที่สองทำให้เกิน BOM 0.0004 · รายการแรกไม่เกิน · จ่ายสะสมถูก',
     cr[0].overBom === 0 && cr[1].overBom === 0.0004 && cr[1].cum === 6.0004 && cr.every(r => r.overRecv === 0 && !r.dupOf));
  const du = poOverRows([E(300, '2026-11-12T02:00Z'), E(300, '2026-11-12T02:00Z')], { need: 500, issued: 600, bal: 100 });
  ok('คีย์ซ้ำ: รายการที่สองเกิน BOM 100 และชี้ว่าซ้ำกับรายการแรก (วันเดียวกัน จำนวนเท่ากัน)',
     du[1].overBom === 100 && du[1].dupOf === du[0].e && du[0].dupOf === null);
  const ng = poOverRows([E(500, '2026-11-12T02:00Z'), E(400, '2026-11-15T02:00Z')], { need: 1000, issued: 900, bal: -100 });
  ok('จ่ายเกินรับเข้า: เพดาน = คงเหลือ + จ่ายแล้ว (800) · รายการที่สองเกินรับเข้า 100 · ไม่เกิน BOM',
     ng[0].overRecv === 0 && ng[1].overRecv === 100 && ng.every(r => r.overBom === 0));
  ok('ไม่รู้ยอดตาม BOM: ไม่ชี้เกิน BOM · วันต่างกันไม่นับว่าซ้ำ',
     poOverRows([E(5, '2026-11-01T02:00Z'), E(5, '2026-11-02T02:00Z')], { need: null, issued: 10, bal: 0 }).every(r => r.overBom === 0 && !r.dupOf));
}

console.log('\n=== จ่ายออกจากหน้ายอดคงคลังรายรหัส — เลือก PO ในกล่อง (เจ้าของสั่ง 28 พ.ย. 2026) ===');
{
  const { codePoRows, poIssueCheck } = await import('../v2/master/mrp.js');
  const S = (recv, issued, sendback = 0) => ({ recv, sendback, issued, bal: Math.round((recv - sendback - issued) * 1e5) / 1e5 });
  const stocks = new Map([
    ['PO-NEW', new Map([['CH1', S(50, 10)]])],
    ['PO-OLD', new Map([['CH1', S(40, 15)], ['CH2', S(5, 0)]])],
    ['PO-NEG', new Map([['CH1', S(10, 12)]])],
    ['PO-ZERO', new Map([['CH1', S(8, 8)]])],
    ['PO-NOHEAD', new Map([['CH1', S(3, 0)]])],
  ]);
  const head = { 'PO-NEW': { date: '2026-11-20', pn: 'PN-B' }, 'PO-OLD': { date: '2026-10-01', pn: 'PN-A' },
                 'PO-NEG': { date: '2026-09-01', pn: 'PN-C' }, 'PO-ZERO': { date: '2026-08-01', pn: 'PN-D' } };
  const rows = codePoRows(stocks, 'CH1', po => head[po] || null);
  ok('เฉพาะใบที่ยังมีของ (คงเหลือ > 0) · ใบติดลบ / ศูนย์ไม่ขึ้น', rows.map(r => r.po).join() === 'PO-OLD,PO-NEW,PO-NOHEAD', rows.map(r => r.po).join());
  ok('เรียง PO Date เก่าก่อน · ไม่รู้วันที่ไว้ท้าย · มี P/N ของใบ', rows[0].date === '2026-10-01' && rows[0].pn === 'PN-A'
     && rows[2].date === '' && rows[2].pn === '');
  ok('ยอดของใบมาจาก stocks ตรง ๆ (รับ · จ่าย · คงเหลือ)', rows[0].recv === 40 && rows[0].issued === 15 && rows[0].bal === 25);
  ok('รหัสว่าง / ไม่มีใบไหนมีของ = []', codePoRows(stocks, '', () => null).length === 0 && codePoRows(stocks, 'XX', () => null).length === 0);
  // จัดกลุ่ม P/N → PO (เจ้าของสั่ง 28 พ.ย. 2026)
  const { codePnGroups } = await import('../v2/master/mrp.js');
  const gs = codePnGroups([
    { po: 'P3', date: '2026-11-01', pn: 'PN-B', bal: 1 }, { po: 'P1', date: '2026-09-01', pn: 'PN-A', bal: 2.5 },
    { po: 'P2', date: '2026-10-01', pn: 'PN-B', bal: 0.25 }, { po: 'P4', date: '2026-08-01', pn: '', bal: 3 },
    { po: 'P5', date: '2026-11-15', pn: 'PN-A', bal: 0.5 }]);
  ok('จัดเป็นกลุ่ม P/N · เรียงตาม PO ใบเก่าสุดของกลุ่ม · ไม่รู้ P/N ไว้ท้าย', gs.map(g => g.pn).join() === 'PN-A,PN-B,', gs.map(g => g.pn).join());
  ok('กลุ่มมีคงเหลือรวม · PO Date เก่าสุด · ใบในกลุ่มคงลำดับเดิม',
     gs[0].bal === 3 && gs[0].date === '2026-09-01' && gs[0].pos.map(p => p.po).join() === 'P1,P5'
     && gs[1].bal === 1.25 && gs[1].date === '2026-10-01' && gs[1].pos.map(p => p.po).join() === 'P3,P2');
  ok('ไม่มีใบ = []', codePnGroups([]).length === 0 && codePnGroups(null).length === 0);
  // เลิกข้อยกเว้นหน้ารายรหัส (เจ้าของสั่ง 3 ธ.ค. 2026 — Delta ตรวจแล้วไม่ยอม) — ตัวคิดที่ไม่บล็อก / แบ่งไปตัด PO อื่น ถูกเอาออก
  const mrpMod = await import('../v2/master/mrp.js');
  ok('ไม่มีตัวคิดของข้อยกเว้นหน้ารายรหัสแล้ว (codeIssueCheck · codeFixCheck · fifoSplit · codeReturnHold)',
     ['codeIssueCheck', 'codeFixCheck', 'fifoSplit', 'codeReturnHold'].every(n => mrpMod[n] === undefined));
  ok('codePoRows all: รวมใบที่ของหมด / ติดลบด้วย', codePoRows(stocks, 'CH1', po => head[po] || null, { all: true }).map(r => r.po).join()
     === 'PO-ZERO,PO-NEG,PO-OLD,PO-NEW,PO-NOHEAD');
  // poLineOf = แถว byPo ตัวเดียวกับหน้าราย P/N → poIssueCheck / poFixCheck ให้ผลเท่ากับปุ่มในหน้าราย P/N
  const { poLineOf, stockPnRows: sprL, poIssueCheck: picL, poFixCheck: pfcL } = mrpMod;
  const SL = (recv, issued) => ({ recv, sendback: 0, issued, bal: Math.round((recv - issued) * 1e5) / 1e5 });
  const stL = new Map([['PL1', new Map([['CHX', SL(1, 0.3)], ['OUTB', SL(2, 0)]])], ['PL2', new Map([['CHX', SL(0.5, 0)]])]]);
  const hdL = po => ({ PL1: { pn: 'PN-L', order: 10, date: '2026-11-01' }, PL2: { pn: 'PN-M', order: 4, date: '2026-11-02' } })[po] || null;
  const bomL = pn => (pn === 'PN-L' ? [{ code: 'CHX', usage: 0.05 }] : pn === 'PN-M' ? [{ code: 'CHX', usage: 0.1 }] : []);
  const rowsL = sprL(stL, { headerOf: hdL, bomRowsOf: bomL });
  const l1 = poLineOf(rowsL, 'PL1', 'CHX'), l2 = poLineOf(rowsL, 'PL2', 'CHX'), lo = poLineOf(rowsL, 'PL1', 'OUTB');
  ok('poLineOf: หาแถว PO × รหัส ข้าม P/N ได้ · need / issued / bal ตรงกับหน้าราย P/N',
     l1 && l1.need === 0.5 && l1.issued === 0.3 && l1.bal === 0.7 && l2 && l2.need === 0.4 && l2.bal === 0.5
     && l1 === rowsL.find(r => r.pn === 'PN-L').lines.find(x => x.code === 'CHX').byPo[0]);
  ok('poLineOf: ไม่เจอ / ว่าง = null', poLineOf(rowsL, 'PL9', 'CHX') === null && poLineOf(rowsL, 'PL1', 'NOPE') === null
     && poLineOf(rowsL, '', 'CHX') === null && poLineOf(null, 'PL1', 'CHX') === null);
  ok('เคมีจ่ายเกิน BOM ไม่ได้แล้ว (เจ้าของเลือกบล็อกเคมีด้วย) · จ่ายได้สูงสุด = BOM ที่เหลือ',
     !picL(l1, 0.3).ok && picL(l1, 0.3).overBom && picL(l1, 0.3).max === 0.2 && picL(l1, 0.2).ok);
  ok('จ่ายเกินคงเหลือ PO ไม่ได้ · รหัสนอกสูตร (ไม่รู้ BOM) เพดาน = คงเหลือ PO',
     !picL(l2, 0.45).ok && picL(l2, 0.45).overBom && lo.need === null && picL(lo, 2).ok && !picL(lo, 2.1).ok && picL(lo, 2.1).overRecv);
  ok('แก้รายการจ่ายบนการ์ด: เพิ่มเกิน BOM ไม่ได้ · ลดได้ · ไม่มี PO ให้เทียบ = ลดได้แต่เพิ่มไม่ได้',
     !pfcL(l1, 0.3, 0.6).ok && pfcL(l1, 0.3, 0.6).overUp && pfcL(l1, 0.3, 0.5).ok && pfcL(l1, 0.3, 0.1).ok
     && pfcL({ need: null, issued: 3, bal: 0 }, 3, 2).ok && !pfcL({ need: null, issued: 3, bal: 0 }, 3, 4).ok);
}

{
  // จอ: ปุ่มจ่ายท้ายแถวรหัส → กล่องเลือก PO · บันทึกผ่าน postPoIssue ตัวเดียวกับหน้าราย P/N (เจ้าของสั่ง 28 พ.ย. 2026)
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('จอ: แถวรหัสมีปุ่ม "จ่าย" เปิด ciIssOpen(r.code) ก่อนปุ่มการ์ด',
     /:data-ciiss="r\.code" @click="ciIssOpen\(r\.code\)">จ่าย<\/button>\s*<button class="btn"[^>]*@click="openCard\(r\.code\)">การ์ด<\/button>/.test(html));
  ok('จอ: กล่องเลือก P/N → PO (กาง P/N แบบหน้าราย P/N) · ปุ่มบันทึกปิดเมื่อยังไม่เลือก / ไม่ผ่านกฎ / ไม่มีชื่อ / ไม่มีวันที่',
     /<template v-for="g in ciIssGroups"/.test(html) && /@click="ciFold\[g\.pn\] = !ciFold\[g\.pn\]"/.test(html) && /<tr v-for="p in g\.pos"/.test(html)
     && html.includes("{{ g.pn || 'ไม่รู้ P/N' }}") && /codePnGroups\(ciIssPos\.value\)/.test(app)
     && /@click="ciIssSave"\s*:disabled="!ciIssChk \|\| !ciIssChk\.ok \|\| !ciIss\.person \|\| !ciIss\.requester \|\| !ciIss\.date \|\| ciIss\.busy"/.test(html));
  ok('app.js: PO มาจาก codePoRows(poStocks(...), { all }) · ตัวเลข = poIssueCheck ของแถว byPo (poLineOf · stockPnRows ทุกใบ) · บันทึกใบเดียวผ่าน postPoIssue (เจ้าของสั่ง 3 ธ.ค. 2026)',
     /codePoRows\(ciStocks\.value, ciIss\.code, poIdx\.value, \{ all: ciIss\.all \}\)/.test(app) && /poStocks\(entries\.value, entity\.value\)/.test(app)
     && /stockPnRows\(ciIss\.open \? ciStocks\.value : poStocks\(entries\.value, entity\.value\), \{ headerOf: poIdx\.value, bomRowsOf: bomIdx\.value\.rowsOf, catOf \}\)/.test(app)
     && /const ciIssChk = computed\(\(\) => \(ciIssLine\.value \? poIssueCheck\(ciIssLine\.value, ciIss\.qty\) : null\)\);/.test(app)
     && /bookBalances\.value\.get\(ciIss\.code\)/.test(app)
     && /if \(ciIss\.busy \|\| !c \|\| !c\.ok \|\| !r \|\| !ciIss\.person \|\| !ciIss\.requester \|\| !ciIss\.date \|\| futureBlocked\(ciIss\.date\)\) return;/.test(app)
     // บันทึกแล้วกล่องไม่ปิด จ่ายต่อ PO อื่นได้ — ล้างแค่ PO กับจำนวน (เจ้าของสั่ง 28 พ.ย. 2026)
     && /ciIss\.done\.push\([^)]*\);\s*Object\.assign\(ciIss, \{ po: '', qty: null \}\);/.test(app)
     && !/async function ciIssSave\(\)[\s\S]{0,900}ciIss\.open = false/.test(app) && html.includes('data-ciiss-done')
     && /await postPoIssue\(\{ po: r\.po, code: ciIss\.code, pn: r\.pn, date: ciIss\.date, person: ciIss\.person, requester: ciIss\.requester, qty: c\.qty \}\);/.test(app)
     && !/fifoSplit|ciIssSplit|ciIssShort|ciIssLive/.test(app + html));
  ok('จอ: เกิน BOM / เกินคงเหลือ PO = ข้อความแดงบอกเพดาน (ปุ่มบันทึกปิดเพราะ ok = false) · รายการ PO มีจ่ายได้อีกตาม BOM · ยังโชว์คงคลังรวม · ติ๊กดูใบที่ของหมดได้',
     html.includes('data-ciiss-overbom') && html.includes('data-ciiss-overrecv') && html.includes('data-ciiss-rule')
     && html.includes(':data-ciiss-bomleft="p.po"') && /const ciBomLeft = po => \{ const l = ciLineOf\(po\); return l && l\.need != null \? round5\(l\.need - l\.issued\) : null; \};/.test(app)
     && html.includes('data-ciiss-total>{{ mrpNum(ciIssTotal) }}') && html.includes('v-model="ciIss.all"')
     && !html.includes('ตามที่ประมาณ') && !html.includes('ciIssChk.overTotal'));
  ok('จอ: กล่องจ่ายไม่มีของคืน Delta แล้ว — ไม่มียอดต้องเก็บไว้คืน · คอลัมน์เกิน BOM รอคืน · คำเตือนกินของคืน (เจ้าของสั่ง 28 พ.ย. 2026)',
     !/codeReturnHold|ciIssHold|ciHoldOf/.test(app + html) && !html.includes('data-ciiss-hold') && !html.includes('เกิน BOM รอคืน')
     && !html.includes('holdShort'));
}

console.log('\n=== ยอดคงคลังราย P/N — ค้นรหัสแล้วกางเฉพาะบรรทัดนั้น (เจ้าของขอ 28 พ.ย. 2026) ===');
{
  const L = (code, live = true) => ({ code, live });
  const rows = [
    { pn: 'TM5267H332', lines: [L('3199360100'), L('3199360101'), L('1010022000')] },
    { pn: 'TM5267H401', lines: [L('3199360100'), L('1040050200')] },
    { pn: 'TM5267H500', lines: [L('3199360100', false), L('1040050200')] },
    { pn: '', lines: [L('ab-77'), L('1010022000')] }
  ];
  const f = stockPnFocus(rows, ' 3199360100 ');
  ok('รหัสเต็มตัว → กาง 2 P/N ที่ยังมีของรหัสนั้น', f.exact.map(x => x.pn).join() === 'TM5267H332,TM5267H401', JSON.stringify(f.exact));
  ok('P/N ที่รหัสนั้นไม่มีของแล้ว ไม่ถูกกาง และไม่ถูกตัดบรรทัด', !f.hits.has('TM5267H500'));
  ok('บรรทัดที่เหลือในแถวที่เจอ = รหัสที่ค้นอย่างเดียว', [...f.hits.get('TM5267H332')].join() === '3199360100');
  const p = stockPnFocus(rows, '3199360');
  ok('พิมพ์ไม่ครบ → ตัดบรรทัดให้ แต่ไม่กางให้', p.exact.length === 0 && p.hits.get('TM5267H332').size === 2);
  const n = stockPnFocus(rows, 'TM5267H401');
  ok('ค้นด้วยเลข P/N (ไม่ใช่รหัส) → ไม่ตัดบรรทัด ไม่กาง', n.hits.size === 0 && n.exact.length === 0);
  ok('รหัสที่มีตัวอักษร พิมพ์เล็ก/ใหญ่ก็เจอ · P/N ว่างก็กางได้',
     stockPnFocus(rows, 'AB-77').exact[0].pn === '' && stockPnFocus(rows, 'ab-77').exact.length === 1);
  ok('คำค้นว่าง = ไม่ทำอะไร', stockPnFocus(rows, '').hits.size === 0 && stockPnFocus(rows, null).exact.length === 0);
  ok('ไม่มีแถวก็ไม่พัง', stockPnFocus(undefined, 'X').hits.size === 0);
}

{
  // watch ที่กางให้ต้องดูแค่ balQ — ถ้าเอา bpFocus มาเป็นตัวที่ watch จะลาก bpAll มาคิดทุกครั้งที่บันทึก (ผู้ตรวจ #208 รอบ 3 · G2)
  const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('app.js: watch ที่กาง P/N ตามคำค้นดูแค่ balQ ไม่ลาก bpFocus / bpAll ทุกครั้งที่บันทึก',
     app.includes('watch([balQ, balZero, bpClosed], () => {') && !/watch\(\s*\(\)\s*=>[^,]*bpFocus/.test(app));
}
console.log('\n=== หน้ายอดคงคลังรายรหัส: เคมี + TERMINAL + SOLDER (เจ้าของสั่ง 28 พ.ย. 2026) ===');
{
  const { isPoolItem } = await import('../v2/master/mrp.js');
  ok('หน้ารายรหัส: หมวด CHEMICAL ทุกตัว · ชื่อมี TERMINAL / SOLDER ไม่ว่าหมวดไหน',
     isPoolItem('CHEMICAL', 'THINNER') && isPoolItem('METAL PART', 'TERMINAL PIN 1.0') && isPoolItem('WIRE', 'SOLDER WIRE SN99.3')
     && isPoolItem('METAL PART', 'TERMINALS BRASS') && isPoolItem('chemical', ''));
  ok('หน้ารายรหัส: ตัวเลข / สัญลักษณ์ติดหน้าคำก็นับ (0.3TERMINAL · 1SOLDER · SN-SOLDER) · ตัวอักษรอังกฤษติดหน้าไม่นับ (เจ้าของสั่ง 28 พ.ย. 2026)',
     isPoolItem('METAL PART', 'STRIP 0.3TERMINAL') && isPoolItem('OTHER', '1SOLDER BAR') && isPoolItem('OTHER', 'SN-SOLDER')
     && !isPoolItem('OTHER', 'XTERMINAL') && !isPoolItem('OTHER', 'RESOLDERED'));
  ok('หน้ารายรหัส: หมวด TUBE · TAPE ขึ้นด้วย (ตามหมวดในทะเบียนเท่านั้น · เจ้าของสั่ง 28 พ.ย. 2026)',
     isPoolItem('TUBE', 'TUBE PTFE 0.71') && isPoolItem('tape', 'TAPE PLE 3mm') && isPoolItem('TAPE', '')
     && !isPoolItem('INSULATOR', 'MYLAR TAPE 10mm') && !isPoolItem('OTHER', 'HEAT SHRINK TUBE'));
  ok('หน้ารายรหัส: METAL PART ตัวอื่น / หมวดอื่นไม่ขึ้น',
     !isPoolItem('METAL PART', 'STRIP CU 0.3') && !isPoolItem('METAL PART', 'CLIP') && !isPoolItem('WIRE', 'WIRE 0.35 UEW')
     && !isPoolItem('OTHER', 'XTERMINAL') && !isPoolItem('', ''));
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('หน้ารายรหัสกรองด้วย isPoolItem (เคมี · TERMINAL · SOLDER · TUBE · TAPE) แทนเคมี + METAL PART',
     /isPoolItem\(r\.category, r\.desc\)/.test(app) && !/r\.category === 'METAL PART'/.test(app) && html.includes('เฉพาะเคมี · TERMINAL · SOLDER · TUBE · TAPE'));
}

console.log('\n=== รายการหน้ารายรหัสกลับมาขึ้นหน้าราย P/N และเรื่อง short / over (เจ้าของสั่ง 3 ธ.ค. 2026 — ยกเลิกของ 28 พ.ย.) ===');
{
  const { stockPnRows: spr } = await import('../v2/master/mrp.js');
  const S2 = (recv, issued) => ({ recv, sendback: 0, issued, bal: recv - issued });
  const st2 = new Map([['PO1', new Map([['CORE1', S2(10, 4)], ['CHEM1', S2(1, 0.4)], ['XTRA', S2(3, 0)]])]]);
  const head2 = () => ({ pn: 'PN1', order: 5, date: '2026-11-01' });
  const bom2 = () => [{ code: 'CORE1', usage: 2 }, { code: 'CHEM1', usage: 0.1 }];
  const skip = c => c === 'CHEM1';
  const a2 = spr(st2, { headerOf: head2, bomRowsOf: bom2 })[0], b2 = spr(st2, { headerOf: head2, bomRowsOf: bom2, skip })[0];
  ok('stockPnRows skip: รหัสที่ skip ไม่ขึ้นทั้งในสูตรและนอกสูตร · รหัสอื่นยอดเท่าเดิม',
     a2.lines.some(l => l.code === 'CHEM1') && !b2.lines.some(l => l.code === 'CHEM1')
     && b2.lines.find(l => l.code === 'CORE1').bal === 6 && b2.lines.some(l => l.code === 'XTRA') && b2.nLeft === a2.nLeft - 1);
  ok('stockPnRows skip: P/N ที่เหลือแต่รายการที่ skip = ว่าง (ซ่อนทั้ง P/N)',
     spr(new Map([['PO1', new Map([['CHEM1', S2(1, 0)]])]]), { headerOf: head2, bomRowsOf: () => [{ code: 'CHEM1', usage: 0.1 }], skip })[0].empty);
  const app = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  // skip / pool ยังเป็นตัวเลือกของ stockPnRows / planMatFollow / mrpRows (เทสข้างบน · ข้างล่าง) แต่แอปเลิกส่งแล้ว — Delta ไม่ยอมให้ยกเว้น
  const appN = app.replace(/\r\n/g, '\n');
  ok('app.js: isPoolCode ใช้แค่เลือกหน้าตาการ์ด (cardPool) — ไม่กรองหน้าราย P/N · short / over · MRP · นำเข้า Mat Follow up · ฟอร์มคีย์เรื่องเอง',
     /const isPoolCode = c => \{ const m = matOf\(c\); return !!m && isPoolItem\(m\.category, m\.description\); \};/.test(appN)
     && appN.split('\n').filter(x => x.includes('isPoolCode')).length === 2
     && /const cardPool = computed\(\(\) => !!cardCode\.value && isPoolCode\(normCode\(cardCode\.value\)\)\);/.test(appN)
     && !/skip: isPoolCode|pool: isPoolCode|poolRows|shortsShown/.test(appN));
  ok('app.js: หน้า short / over อ่านเรื่องทุกรหัส (ตาราง · คิดได้ · หยุดติดตาม · ซ้ำ · ตัวเลขปุ่ม · หน้าแรก · ไม่มีนิติบุคคล)',
     ["openFollow(shorts.value, { kind: 'short', entity: entity.value }));", "orphanFollow(shorts.value, { kind: 'short' }));",
      "(r.st === 'done') === fsShowDone.value)));", "(r.st === 'done') === foShowDone.value)));",
      'all: true, tolOf: fracTolAt });', 'usageOf: bomUsageOf, min: -Infinity, withVoided: true });',
      'stoppedShorts(shorts.value, { entity: entity.value }));', 'stoppedOvers(shorts.value, { entity: entity.value }));',
      "...followCounts(shorts.value, { kind: 'short'", "...followCounts(shorts.value, { kind: 'over'",
      'const foDouble = computed(() => doubleReturns(shorts.value, entries.value, { entity: entity.value,',
      'planMatFollow(rows, shorts.value, { by: fsBy.value, now: new Date().toISOString() });',
      'keepPo: bpClosed.value ? null : bpOpenPos.value });'].every(x => appN.includes(x)));

  /* ⚠️ ซ่อนแถวจากไฟล์อย่างเดียวไม่พอ — planMatFollow คิด gone จาก "เรื่องที่ยังเปิดอยู่ แต่ไม่มีในไฟล์รอบนี้"
   * ถ้าเราถอดแถวออกเองแล้วไม่กรอง gone ด้วย เรื่องเก่าของรหัสกลุ่มนี้จะโผล่ในกล่องเหลือง
   * ว่า Delta ไม่แจ้งมาแล้วทุกรอบที่นำเข้าไฟล์ และคนคีย์ตามไปดูไม่ได้เพราะถูกซ่อนไปแล้ว (ผู้ตรวจ #215 ข้อ 1) */
  const { planMatFollow } = await import('../v2/master/matfollow.js');
  const EP = 'TUE-P', PP = 'TM9000P001', PQ = 'TM9000P002', PR = 'TM9000P003';
  const fRow = { entity: EP, kind: 'short', po: PP, code: 'CORE9', part_no: 'PN-P', qty: 2,
                 date: '2026-11-20', note: '', order: 10, actual: 8, sheet: 'P-M5', line: 3 };
  const fPool = { ...fRow, po: PQ, code: 'CHEM9' };          // แถวของกลุ่มนี้ที่ปนมาในไฟล์
  const openIn = c => makeFollow({ kind: 'short', entity: EP, code: c, po: PR, type: 'ขาด', qty: 5 });
  const oPool = openIn('CHEM9'), oCore = openIn('CORE9');
  const poolCode = c => String(c).toUpperCase().startsWith('CHEM');
  const raw = planMatFollow([fRow, fPool], [oPool, oCore], {});
  const hid = planMatFollow([fRow, fPool], [oPool, oCore], { skip: poolCode });
  ok('ไม่ส่ง skip = เหมือนเดิมทุกอย่าง (เรื่องเก่าทั้งสองใบขึ้นว่าหายจากไฟล์ · แถวในไฟล์สร้างครบ)',
     raw.gone.map(g => g.cur.code).sort().join() === 'CHEM9,CORE9' && raw.create.length === 2,
     JSON.stringify({ gone: raw.gone.map(g => g.cur.code), create: raw.create.length }));
  ok('ส่ง skip: เรื่องเก่าของรหัสกลุ่มนี้ไม่โผล่ในกล่อง "ยังเปิดอยู่ แต่ไม่มีในไฟล์รอบนี้" · รหัสอื่นยังโผล่เหมือนเดิม',
     hid.gone.length === 1 && hid.gone[0].cur.code === 'CORE9' && hid.gone[0].cur.id === oCore.id,
     JSON.stringify(hid.gone.map(g => g.cur.code)));
  ok('ส่ง skip: แถวของกลุ่มนี้ในไฟล์ไม่ตั้งเรื่องใหม่ · แถวรหัสอื่นยังตั้งตามปกติ',
     hid.create.length === 1 && hid.create[0].rec.code === 'CORE9' && hid.create[0].rec.po === PP,
     JSON.stringify(hid.create.map(c => c.rec.code)));
  // เรื่องที่สร้างใหม่มี id กับ created_at ที่สุ่ม/ตามเวลาจริง — ตรึง now แล้วลบ id ก่อนเทียบ
  const AT = '2026-11-28T03:00:00.000Z';
  const shape = o => JSON.stringify(planMatFollow([fRow, fPool], [oPool, oCore], { now: AT, ...o }),
                                    (k, v) => (k === 'id' ? '' : v));
  ok('ส่ง skip ที่ไม่ตรงรหัสไหนเลย = ผลเท่ากับไม่ส่ง skip (ไม่มี regression กับหมวดอื่น)',
     shape({ skip: () => false }) === shape({}) && shape({ skip: null }) === shape({}));
}

console.log('\n=== M-pool. แท็บ MRP: รายการหน้ารายรหัสไม่นับ Short / Over (เจ้าของสั่ง 28 พ.ย. 2026) ===');
{
  // B = รายการหน้ารายรหัส (เช่นเคมี) · X = นอกสูตร และเป็นรายการหน้ารายรหัสด้วย
  const pr = run({ opt: { pool: c => c === B || c === X } });
  const pat = po => pr.find(r => r.po === po);
  ok('ใบที่ขาดเฉพาะรายการหน้ารายรหัส = ครบ (ไม่ค้างในกลุ่ม Short) · บรรทัดยังอยู่ ยอดยังโชว์',
     pat('TM0001H962').state === 'ok' && pat('TM0001H962').nShort === 0
     && line('TM0001H962', B, pr).state === 'pool' && line('TM0001H962', B, pr).diff === -1 && line('TM0001H962', B, pr).have === 4);
  ok('รหัสนอกสูตรที่เป็นรายการหน้ารายรหัส ไม่นับ Over · รหัสอื่นนับเหมือนเดิม (A เกิน = Over)',
     line('TM0001H963', X, pr).state === 'pool' && pat('TM0001H963').nOver === 1 && line('TM0001H963', A, pr).state === 'over');
  ok('ไม่ส่ง pool = เหมือนเดิมทุกใบ', run().map(r => r.state).join() === rows.map(r => r.state).join());
  ok('บรรทัด pool ไม่มีป้ายสถานะ (ช่องว่าง · ประหยัดที่จอ)', mrpLineLabel({ state: 'pool', diff: -1 })[0] === '');
  const appP = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('app.js: แท็บ MRP เลิกส่ง pool แล้ว — รายการหน้ารายรหัสนับ Short / Over เหมือนรายการอื่น (เจ้าของสั่ง 3 ธ.ค. 2026)',
     !/pool: isPoolCode/.test(appP) && /tolOf: fracTolAt \}\), err: '' \};/.test(appP));
}

console.log('\n=== C-fix. แก้รายการจ่ายจากการ์ด — รหัสหน้ารายรหัส (เจ้าของสั่ง 29 พ.ย. 2026) ===');
{
  const appF = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlF = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok('การ์ด: ปุ่มแก้ไขขึ้นเฉพาะแถวจ่ายออกของรหัสหน้ารายรหัส (cardPool = isPoolCode)',
     htmlF.includes(`v-if="cardPool && r.kind === 'issue'"`) && htmlF.includes('@click="cdFixOpen(r)"')
     && /const cardPool = computed\(\(\) => !!cardCode\.value && isPoolCode\(normCode\(cardCode\.value\)\)\);/.test(appF));
  ok('การ์ด: บันทึกผ่าน replaceIssue ตัวเดียวกับหน้าราย P/N · ด่าน ok / ชื่อผู้แก้ / เหตุผล / ต้องเป็นรหัสกลุ่มนี้',
     /async function cdFixSave\(\) \{\s*const c = cdFixChk\.value, src = cdFixSrc\.value, by = cdFix\.by\.trim\(\);\s*if \(cdFix\.busy \|\| !c \|\| !c\.ok \|\| !src \|\| !by \|\| cdFixWhy\.value \|\| !cardPool\.value\) return;[\s\S]{0,60}try \{ await replaceIssue\(src, c\.qty, by, cdFix\.reason\.trim\(\)\);/.test(appF)
     && /cdFixSrc = computed\(\(\) => \(cdFix\.open \? entries\.value\.find\(e => e\.id === cdFix\.id && e\.entity === entity\.value && e\.kind === 'issue' && alive\(e\)\)/.test(appF));
  // กดบันทึกรัว ๆ ระหว่างรอ db.put → replaceIssue วิ่งสองรอบ ยกเลิกใบเดิมครั้งเดียวแต่สร้างใบแทนสองใบ = ตัดของสองเท่าเงียบ ๆ (ผู้ตรวจ #217 รอบ 3)
  ok('การ์ด: กดบันทึกการแก้ซ้ำระหว่างรอเขียนลงเครื่องไม่ได้ (busy เหมือน ciIssSave) · คืนค่าใน finally · ปุ่มเทาด้วย',
     /const cdFix = reactive\(\{[^}]*busy: false[^}]*\}\);/.test(appF)
     && /if \(cdFix\.busy \|\|[^\n]*\) return;\s*cdFix\.busy = true;/.test(appF)
     && /finally \{ cdFix\.busy = false; \}/.test(appF)
     && htmlF.includes('|| cdFix.busy">บันทึกการแก้</button>'));
  ok('replaceIssue: รายการไม่ใส่ PO ไม่ล้างเศษ (ไม่มีเศษ PO ให้ล้าง)', /if \(po\) try \{\s*\/\/[^\n]*\n\s*crumbs = fracSweep\(/.test(appF));
  ok('กล่องแก้ในการ์ดใช้ poFixCheck ของแถว byPo (poLineOf) · ไม่มี PO = ลดได้อย่างเดียว (bal 0) · บอกเพดานเพิ่ม + ยอดหลังแก้ราย PO (เจ้าของสั่ง 3 ธ.ค. 2026)',
     /const cdFixLine = computed\(\(\) => \{\s*const e = cdFixSrc\.value;\s*return e \? poLineOf\(pnRowsAll\.value, e\.doc_ref, e\.material_code\) : null;\s*\}\);/.test(appF)
     && /poFixCheck\(cdFixLine\.value \|\| \{ need: null, issued: cdFixSrc\.value\.qty, bal: 0 \}, cdFixSrc\.value\.qty, cdFix\.qty\)/.test(appF)
     && htmlF.includes('data-cdfix-overup') && htmlF.includes('คงเหลือ PO นี้ {{ mrpNum(cdFixLine.bal) }} → <b>{{ mrpNum(cdFixChk.balAfter) }}</b>')
     && !htmlF.includes('cdFixChk.totalAfter')
     && htmlF.includes(':disabled="!cdFixChk || !cdFixChk.ok || !cdFix.by || !!cdFixWhy || cdFix.busy"'));
}

console.log('\n=== กันกดบันทึกซ้ำในหน้าราย P/N (29 พ.ย. 2026 · ต่อจากผู้ตรวจ #217) ===');
{
  const appB = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlB = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  for (const k of ['bpIss', 'bpFix']) {
    const save = k + 'Save';
    ok(`${save}: busy กันกดซ้ำ · ตั้งก่อน await · คืนใน finally · ปุ่มบันทึกเทาระหว่างรอ`,
       new RegExp(`const ${k} = reactive\\(\\{[^}]*busy: false[^}]*\\}\\);`).test(appB)
       && new RegExp(`async function ${save}\\(\\) \\{[\\s\\S]{0,400}?if \\(${k}\\.busy \\|\\| [^\\n]*\\) return;\\s*${k}\\.busy = true;\\s*try \\{[\\s\\S]{0,400}?finally \\{ ${k}\\.busy = false; \\}`).test(appB)
       && new RegExp(`@click="${save}"[^>]*\\|\\| ${k}\\.busy"`).test(htmlB));
  }
}

console.log('\n=== การ์ดรหัสหน้ารายรหัส: ซ่อนหมายเหตุ · ล็อต / ต้องใช้ / Short / Over กลับมา (เจ้าของสั่ง 3 ธ.ค. 2026) ===');
{
  const htmlC = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const mv = htmlC.slice(htmlC.indexOf("toggleFold('moves')"), htmlC.indexOf('รหัสนี้ยังไม่มีความเคลื่อนไหว'));
  const th = h => new RegExp(`<th v-if="!cardPool"[^>]*>${h}</th>`).test(mv);
  const thAll = h => new RegExp(`<th style="[^"]*"[^>]*>${h}</th>`).test(mv);
  ok('หัวคอลัมน์ ต้องใช้ · Short · Over · ล็อต ขึ้นทุกรหัส (รวมรหัสหน้ารายรหัส · Delta ไม่ยอมให้ยกเว้น) · หมายเหตุยังซ่อนเมื่อ cardPool',
     ['ต้องใช้', 'Short', 'Over', 'ล็อต'].every(thAll) && !['ต้องใช้', 'Short', 'Over', 'ล็อต'].some(th) && th('หมายเหตุ'));
  ok('ช่องในแถวขึ้นตามหัว (ต้องใช้ · short · over · ล็อต ทุกรหัส · หมายเหตุซ่อนเมื่อ cardPool)',
     /<td class="mono hint">\{\{ r\.need != null/.test(mv) && /<td class="mono"[^>]*>\{\{ r\.short != null/.test(mv) && /<td class="mono"[^>]*>\{\{ r\.over != null/.test(mv)
     && /<td class="mono"><a v-if="r\.lot"/.test(mv) && /<td v-if="!cardPool" class="hint">\{\{ noteCell\(r\) \}\}<\/td>/.test(mv));
  {
    // ไล่เงื่อนไขของหัวกับช่องตามลำดับจริง — ต้องตรงกันทีละตำแหน่ง ไม่ใช่แค่จำนวนเท่ากัน (ผู้ตรวจ #220 ข้อสังเกต 2)
    const plain = mv.replace(/<!--[\s\S]*?-->/g, '');
    const conds = tag => [...plain.matchAll(new RegExp('<' + tag + '(?=[ >])([^>]*)>', 'g'))]
      .map(m => (/v-if="(!?cardPool)"/.exec(m[1] || '') || [, ''])[1]);
    const th = conds('th'), td = conds('td');
    ok('หัวกับช่องซ่อน/โชว์ตรงกันทีละตำแหน่ง (ตารางไม่เลื่อน)',
       th.length > 10 && th.length === td.length && th.every((c, i) => c === td[i]));
  }
  ok('การ์ดรหัสหน้ารายรหัส: เข้า / ออก แยกสองช่อง (ยอดเข้า · ยอดออก) · ไม่มีช่องประเภท · รหัสอื่นยังช่องเดียว + ประเภท',
     /<th v-if="!cardPool"[^>]*>เข้า\/ออก<\/th>/.test(mv) && /<th v-if="!cardPool"[^>]*>ประเภท<\/th>/.test(mv)
     && /<th v-if="cardPool"[^>]*>ยอดเข้า<\/th><th v-if="cardPool"[^>]*>ยอดออก<\/th>/.test(mv)
     && /<td v-if="cardPool" class="mono"><template v-if="r\.moved >= 0"><b[^>]*>\{\{ r\.moved \}\}/.test(mv)
     && /<td v-if="cardPool" class="mono"><template v-if="r\.moved < 0"><b[^>]*>\{\{ -r\.moved \}\}/.test(mv)
     && (mv.match(/moveTagOf\(r\)\.tag/g) || []).length === 2);
  ok('การ์ด: ยกเลิกอยู่หน้าแก้ไขเสมอ (เรียงตรงกันทุกแถว) · สองปุ่มคนละสีผ่าน class (hover ยังทำงาน)',
     /class="btn void-soft"[\s\S]{0,60}askVoid\(r\)">ยกเลิก<\/button><button v-if="cardPool && r\.kind === 'issue'" class="btn edit-soft"/.test(mv));
  ok('ปุ่มสีอ่อนมี hover · ไม่มี background แบบ inline ทับ',
     /\.btn\.void-soft:hover,\.btn\.edit-soft:hover\{/.test(htmlC) && !/askVoid\(r\)[^\n]*background:/.test(mv) && !/style="[^"]*background:var\(--(badbg|soft)\)/.test(mv));
  {
    const { moveTagOf, requesterOf } = await import('../v2/master/mrp.js');
    const T = e => JSON.stringify(moveTagOf(e));
    ok('moveTagOf: รับเข้า / จ่ายออกธรรมดาไม่มีป้าย · ส่งคืน Delta · ยกยอดมา · ของเสีย มีป้ายชื่อชนิด',
       moveTagOf({ kind: 'receive' }) === null && moveTagOf({ kind: 'issue' }) === null
       && T({ kind: 'sendback', reason_code: 'over' }) === '{"tag":"ส่งคืน Delta","sub":""}'
       && T({ kind: 'open' }) === '{"tag":"ยกยอดมา","sub":""}' && moveTagOf({ kind: 'scrap' }).tag === 'ของเสีย');
    // แถว adjust ที่ makeEntry สร้างได้จริงมี counted_qty เสมอ จึงต้องเทียบกับของจริง ไม่ใช่ object ปลอมที่ไม่มีเลขนับ
    // (เทสเดิมยืนยัน state ที่สร้างไม่ได้ จึงเขียวทั้งที่บรรทัดเหตุผลวิ่งไม่ถึง — ผู้ตรวจ #220 รอบ 3 ข้อ 2)
    const { makeEntry } = await import('../v2/core/ledger.js');
    const adj = (reason_code, counted_qty = 28.634, note) => makeEntry({ entity: EN, kind: 'adjust', material_code: A,
      reason_code, counted_qty, book_qty: 10, person: 'ก', device: 'd1', at: TODAY + 'T01:00:00.000Z', note });
    ok('moveTagOf: แถวปรับยอดบอกเหตุผลที่เลือกไว้จริง ไม่ใช่ "นับได้ X" เหมือนกันหมด (ของจริงจาก makeEntry)',
       T(adj('count')) === '{"tag":"ปรับยอด","sub":"นับได้ไม่ตรงสมุด · นับได้ 28.634"}'
       && T(adj('keyerr')) === '{"tag":"ปรับยอด","sub":"คีย์ผิดแล้วเพิ่งรู้ · นับได้ 28.634"}'
       && T(adj('found')) === '{"tag":"ปรับยอด","sub":"เจอของที่ไม่เคยบันทึก · นับได้ 28.634"}',
       T(adj('keyerr')));
    // เหตุผล other บังคับให้เขียนคำอธิบายลง note (ledger.js) · การ์ดนี้ซ่อนช่องหมายเหตุ
    // ถ้าไม่ต่อ note ป้ายจะขึ้นว่า "ต้องเขียนเพิ่ม" แล้วไม่โชว์สิ่งที่เขียน — ผู้ตรวจ #220 รอบ 5
    ok('moveTagOf: แถวปรับยอดเหตุผล "อื่น ๆ" โชว์คำอธิบายที่เขียนไว้ด้วย · เหตุผลอื่นที่มีหมายเหตุก็ต่อให้เหมือน noteCell',
       T(adj('other', 3, 'ของตกร่องน้ำหลังอาคาร')) === '{"tag":"ปรับยอด","sub":"อื่น ๆ (ต้องเขียนเพิ่ม) · นับได้ 3 · ของตกร่องน้ำหลังอาคาร"}'
       && T(adj('count', 3, 'นับใหม่พร้อมหัวหน้ากะ')) === '{"tag":"ปรับยอด","sub":"นับได้ไม่ตรงสมุด · นับได้ 3 · นับใหม่พร้อมหัวหน้ากะ"}'
       && T(adj('count', 3)) === '{"tag":"ปรับยอด","sub":"นับได้ไม่ตรงสมุด · นับได้ 3"}',
       T(adj('other', 3, 'ของตกร่องน้ำหลังอาคาร')));
    ok('moveTagOf: ล้างเศษที่ระบบทำเองยังเป็น "ล้างเศษ" เฉย ๆ · นับได้ 0 ไม่หาย · เหตุผลที่ไม่รู้จักขึ้นรหัสดิบ',
       T(adj('frac', 0)) === '{"tag":"ล้างเศษ","sub":""}'
       && T(adj('count', 0)) === '{"tag":"ปรับยอด","sub":"นับได้ไม่ตรงสมุด · นับได้ 0"}'
       && T({ kind: 'adjust', reason_code: 'xyz' }) === '{"tag":"ปรับยอด","sub":"xyz"}');
    ok('requesterOf: อ่าน "ผู้เบิก: X" ต้นหมายเหตุ · ตัดหลัง · · ไม่มี = ว่าง',
       requesterOf({ note: 'ผู้เบิก: ซายหน่อง' }) === 'ซายหน่อง'
       && requesterOf({ note: 'ผู้เบิก: วาย หน่อง · แทนรายการ T1 ที่ยกเลิก (แก้โดย A)' }) === 'วาย หน่อง'
       && requesterOf({ note: 'จ่ายตาม kit · ผู้เบิก: X' }) === '' && requesterOf({ note: '' }) === '' && requesterOf(null) === '');
    ok('การ์ดรหัสหน้ารายรหัส: ผู้เบิก · ผู้จ่าย สองช่อง · รหัสอื่นยังเป็นช่อง "ผู้ทำ" เดิม',
       /<th v-if="cardPool"[^>]*>ผู้เบิก<\/th><th v-if="cardPool"[^>]*>ผู้จ่าย<\/th>/.test(mv)
       && /<th v-if="!cardPool"[^>]*>ผู้ทำ<\/th>/.test(mv));
    {
      /* ค่าที่ขึ้นในสองช่องนั้นเป็นของใคร — ดึงนิพจน์จาก template จริงมารันกับรายการที่ makeEntry สร้างตามแต่ละทาง
       * person ของแถวจ่ายมีสองความหมาย: saveOut = ผู้เบิก (ช่องบนจอชื่อ "ผู้เบิก" · ไม่มี "ผู้เบิก:" ในหมายเหตุ)
       * postPoIssues = ผู้จ่าย (มี "ผู้เบิก: X" คู่กันเสมอ) — ลงช่องผิดแปลว่าจอบอกว่าคนมาเบิกเป็นคนจ่าย (ผู้ตรวจ #220 รอบ 3 ข้อ 1) */
      const cells = [...mv.matchAll(/<td v-if="cardPool">\{\{ ([\s\S]+?) \}\}<\/td>/g)].map(m => m[1]);
      const fns = cells.map(src => new Function('r', 'requesterOf', 'return (' + src + ');'));
      const show = e => fns.map(f => f(e, requesterOf)).join(' | ');
      const iss = (person, note = '') => makeEntry({ entity: EN, kind: 'issue', material_code: A, qty: 3,
        doc_kind: 'po', doc_ref: 'TM0001H961', part_no: 'PN-A', person, note, device: 'd1', at: TODAY + 'T01:00:00.000Z' });
      ok('ช่องผู้เบิก / ผู้จ่าย: ดึงนิพจน์จาก template ได้สองช่อง', cells.length === 2, 'เจอ ' + cells.length);
      ok('แถวจ่ายจากหน้าจ่ายออกหลัก (ไม่มี "ผู้เบิก:" ในหมายเหตุ): ชื่อลงช่องผู้เบิก ไม่ใช่ผู้จ่าย',
         show(iss('สมหญิง')) === 'สมหญิง | —', show(iss('สมหญิง')));
      ok('แถวจ่ายจากกล่องจ่ายหน้ารายรหัส: ผู้เบิกจากหมายเหตุ · ผู้จ่าย = person',
         show(iss('สมชาย', 'ผู้เบิก: สมหญิง · แบ่งจาก PO อื่น')) === 'สมหญิง | สมชาย',
         show(iss('สมชาย', 'ผู้เบิก: สมหญิง · แบ่งจาก PO อื่น')));
      ok('แถวที่ไม่ใช่จ่ายออกไม่โชว์ชื่อทั้งสองช่อง (ไม่โชว์ผู้รับ — เจ้าของเลือก 29 พ.ย. 2026)',
         show(makeEntry({ entity: EN, kind: 'receive', material_code: A, qty: 5, lot: 'L1', doc_kind: 'po',
           doc_ref: 'TM0001H961', person: 'สมปอง', device: 'd1', at: TODAY + 'T01:00:00.000Z' })) === '— | —'
         && show(adj('count')) === '— | —');
    }
  }
  {
    const appC = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
    ok('moveTagOf · requesterOf ส่งออกให้หน้าจอใช้', /moveTagOf, requesterOf,\s*\n\s*voidBox/.test(appC.replace(/\r\n/g, '\n')) && /isPoolItem, moveTagOf, requesterOf[\w, ]*\} from '\.\/master\/mrp\.js'/.test(appC));
  }
  ok('กล่องล็อตที่ยังมีของขึ้นทุกรหัส (ล็อตในการ์ดกดตามรอยได้)', /<div class="card" v-if="cardLots\.length">/.test(htmlC));
  ok('P/N · เอกสาร ยังอยู่ทุกรหัส',
     /<th style="width:110px">P\/N<\/th>/.test(mv) && /<th style="width:110px">เอกสาร<\/th>/.test(mv));
}

console.log('\n=== ยอดติดลบในกล่องจ่ายหน้ารายรหัส → การ์ดเฉพาะ PO แดงทุกใบที่ทำให้ออกเกินรับ · ปุ่มกลับ (เจ้าของสั่ง 30 พ.ย. 2026) ===');
{
  const { overIssueIds } = await import('../v2/master/mrp.js');
  const { poMoves } = await import('../v2/core/balance.js');
  const mv = (...q) => { let run = 0; return q.map((x, i) => ({ e: { id: 'T' + i, kind: x < 0 ? 'issue' : 'receive' }, qty: x, run: (run += x) })); };
  ok('overIssueIds: ไม่เคยออกเกินรับ / ว่าง = []', overIssueIds(mv(5, -2, -3)).length === 0 && overIssueIds([]).length === 0 && overIssueIds(null).length === 0);
  ok('overIssueIds: จ่ายสองใบติดกันแล้วเกินรับทั้งคู่ = แดงทั้งสองใบ', overIssueIds(mv(5, -6, -2)).join() === 'T1,T2');
  ok('overIssueIds: จ่ายก่อนของเข้า → รับ → จ่ายซ้ำ = แดงสองใบจ่าย (ไม่รู้ใบไหนผิด)', overIssueIds(mv(-7, 7, -7)).join() === 'T0,T2');
  {
    const sb = [{ e: { id: 'R', kind: 'receive' }, qty: 100, run: 100 }, { e: { id: 'S', kind: 'sendback' }, qty: -150, run: -50 },
                { e: { id: 'I', kind: 'issue' }, qty: -10, run: -60 }, { e: { id: 'F', kind: 'adjust', reason_code: 'frac' }, qty: -0.5, run: -60.5 }];
    ok('overIssueIds: แถวส่งคืน Delta / ล้างเศษ ไม่แดงแม้ยอดติดลบ · แดงแค่แถวจ่ายออก (เจ้าของเคาะ 30 พ.ย. 2026)', overIssueIds(sb).join() === 'I');
    const k = (id, kind, qty, run) => ({ e: { id, kind }, qty, run });
    ok('overIssueIds: รับ 330 จ่าย 330 แล้วส่งคืน 300 → ใบจ่ายแดง (รับไว้จริง 30 · ส่งคืนทีหลังหักด้วย)',
       overIssueIds([k('R', 'receive', 330, 330), k('I', 'issue', -330, 0), k('S', 'sendback', -300, -300)]).join() === 'I');
    ok('overIssueIds: ส่งคืนทีหลังแต่ยังพอ → ไม่แดง · ส่งคืนก่อนจ่ายนับตามลำดับปกติ',
       overIssueIds([k('R', 'receive', 330, 330), k('I', 'issue', -30, 300), k('S', 'sendback', -300, 0)]).length === 0
       && overIssueIds([k('R', 'receive', 330, 330), k('S', 'sendback', -300, 30), k('I', 'issue', -40, -10)]).join() === 'I');
    ok('overIssueIds: เศษทศนิยมไม่หลุด (round5) · จ่ายพอดีไม่แดง',
       overIssueIds([k('R', 'receive', 0.3, 0.3), k('I', 'issue', -0.1, 0.2), k('S', 'sendback', -0.2, 0)]).length === 0);
  }
  ok('overIssueIds: ใบจ่ายที่ยังไม่เกินรับไม่แดง · รับเข้าที่ยอดยังติดลบไม่แดง', overIssueIds(mv(6.8, -2.498, -6.8)).join() === 'T2' && overIssueIds(mv(-5, 2, -1)).join() === 'T0,T2');
  const at = d => d + 'T03:00:00.000Z', E = 'E1', C = 'C1', PO = 'TM1';
  const es = [
    { id: 'R1', entity: E, kind: 'receive', material_code: C, doc_ref: PO, qty: 5000, at: at('2026-09-01'), voided: false },
    { id: 'I1', entity: E, kind: 'issue', material_code: C, doc_ref: PO, qty: 3000, at: at('2026-09-02'), voided: false },
    { id: 'I2', entity: E, kind: 'issue', material_code: C, doc_ref: PO, qty: 6000, at: at('2026-09-03'), voided: false },
    { id: 'I3', entity: E, kind: 'issue', material_code: C, doc_ref: PO, qty: 1000, at: at('2026-09-04'), voided: false },
    { id: 'X1', entity: E, kind: 'issue', material_code: C, doc_ref: 'TM2', qty: 9, at: at('2026-09-05'), voided: false },
    { id: 'V1', entity: E, kind: 'issue', material_code: C, doc_ref: PO, qty: 99, at: at('2026-09-02'), voided: true },
  ];
  const m = poMoves(es, E, PO, C);
  ok('overIssueIds + poMoves: รับ 5000 จ่าย 3000 · 6000 · 1000 → แดงใบ 6000 กับ 1000 (PO อื่น / ยกเลิกแล้วไม่นับ)',
     overIssueIds(m).join() === 'I2,I3' && m.map(x => x.run).join() === '5000,2000,-4000,-5000');

  const appN = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlN = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok('กล่องจ่าย: ยอดติดลบเป็นปุ่มลิงก์ → ciNegOpen · ยอดไม่ติดลบเป็นตัวหนาเหมือนเดิม',
     /<button v-if="p\.bal < 0" class="bp-lnk" :data-cineg="p\.po" @click\.stop="ciNegOpen\(p\.po\)"/.test(htmlN));
  ok('ciNegOpen: จำสภาพกล่อง (รหัส · ติ๊กแสดง PO หมด · P/N ที่กาง) · ตั้ง cardBack / cardPo หลัง openCard (openCard ล้างสองตัวนี้)',
     /const back = \{ code: ciIss\.code, all: ciIss\.all, fold: [^\n]*\};\s*ciIss\.open = false;\s*openCard\(back\.code\);[^\n]*\n\s*cardBack\.value = back;\s*cardPo\.value = po;/.test(appN));
  // พับไว้ครั้งเดียวจำลงเครื่องถาวร (toggleFold → db.setMeta) · .fold-shut = display:none แถวแดงจะสูง 0 กดแล้วเห็นแค่หัวข้อ (ผู้ตรวจ #224 ข้อ 1)
  ok('ciNegOpen: กางหัวข้อความเคลื่อนไหวที่พับค้างไว้ ก่อน nextTick ที่เลื่อนจอ (ไม่งั้นเลื่อนไปที่แถวที่ยังถูกซ่อน)',
     /cardPo\.value = po;[\s\S]{0,500}\n\s*if \(fold\.moves\) toggleFold\('moves'\);\s*\n\s*nextTick\(/.test(appN)
     && /<div class="scroll" :class="\{ 'fold-shut': fold\.moves \}">/.test(htmlN) && /\.fold-shut\{display:none\}/.test(htmlN));
  ok('cardBackGo: ปิดการ์ด แล้วเปิดกล่องจ่ายรหัสเดิม คืนติ๊ก + P/N ที่กาง',
     /function cardBackGo\(\) \{[\s\S]{0,200}closeCard\(\);[\s\S]{0,60}ciIssOpen\(b\.code\);\s*ciIss\.all = b\.all;[\s\S]{0,120}for \(const k of b\.fold\) ciFold\[k\] = true;/.test(appN));
  ok('openCard / closeCard ล้าง cardPo · cardBack (เปิดการ์ดจากทางอื่นไม่ค้างโหมด PO)',
     /function closeCard\(\) \{[^\n]*cardPo\.value = ''; cardBack\.value = null; \}/.test(appN) && /function openCard\(code\) \{[^\n]*cardPo\.value = ''; cardBack\.value = null; \}/.test(appN));
  ok('การ์ด: ปุ่มกลับไปกล่องจ่ายเมื่อมาจากกล่อง · ป้ายเฉพาะ PO + ปุ่มดูทุก PO · ตารางใช้ cardShown',
     /<button v-if="cardBack" class="btn primary" @click="cardBackGo" data-cardback>← กลับไปกล่องจ่าย<\/button>/.test(htmlN)
     && /<template v-if="cardPo"><span class="tag bad" data-cardpo>เฉพาะ PO \{\{ cardPo \}\}<\/span>\s*<button[^>]*@click="cardPo = ''">ดูทุก PO<\/button>/.test(htmlN)
     && /<tr v-for="r in cardShown" :key="r\.id"/.test(htmlN) && !/<tr v-for="r in card" /.test(htmlN));
  ok('การ์ดโหมด PO: คงเหลือเป็นคงเหลือ PO สะสม (หัวบอก) · ทุกแถวที่ทำให้ออกเกินรับไฮไลต์ + ป้ายจ่ายเกินรับ',
     /\{\{ cardPo \? 'คงเหลือ PO นี้' : 'คงเหลือ' \}\}/.test(htmlN) && /cardPoRun\.get\(String\(r\.id\)\)/.test(htmlN)
     && /:class="\{ 'neg-start': cardNegIds\.has\(r\.id\) \}"/.test(htmlN) && /v-if="cardNegIds\.has\(r\.id\)" class="tag bad"[^>]*>จ่ายเกินรับ</.test(htmlN)
     && /tr\.neg-start>td\{background:var\(--badbg\)\}/.test(htmlN));
  ok('การ์ด: กรองเฉพาะ PO แล้วไม่เหลือแถว ขึ้นข้อความบอก (ผูกกับ cardShown ไม่ใช่ card)',
     /<p v-if="!cardShown\.length" class="empty" data-cardempty>\{\{ cardPo && card\.length \? 'PO ' \+ cardPo \+ ' ไม่มีรายการของรหัสนี้แล้ว' : 'รหัสนี้ยังไม่มีความเคลื่อนไหว' \}\}<\/p>/.test(htmlN)
     && !/<p v-if="!card\.length" class="empty">/.test(htmlN));
  ok('cardPoMoves ใช้ poMoves (สูตรเดียวกับตัวเลขในกล่องจ่าย) · cardShown กรองตาม id ของ poMoves',
     /poMoves\(entries\.value, entity\.value, cardPo\.value, normCode\(cardCode\.value\)\)/.test(appN)
     && /card\.value\.filter\(r => cardPoRun\.value\.has\(String\(r\.id\)\)\)/.test(appN));
}

console.log('\n=== ซ่อนหน้าจ่ายออกวิธีเก่า (เจ้าของสั่ง 2 ธ.ค. 2026 · หนี้: ปิดใช้งานจริงทีหลัง) ===');
{
  const appH = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlH = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  ok('แท็บจ่ายออก (out) ติด hidden · แถบแท็บกรอง hidden ออก',
     /\{ k: 'out',\s+label: 'จ่ายออก', hidden: true \}/.test(appH)
     && /<button v-for="t in \(\(GROUPS\.find\(g => g\.k===openGroup\) \|\| \{\}\)\.tabs \|\| \[\]\)\.filter\(t => !t\.hidden\)"/.test(htmlH));
  ok('ไม่มีปุ่ม / ลิงก์ไหนพาไปแท็บ out แล้ว (หน้าแรก "คีย์จ่ายออก" ไปหน้ายอดคงคลัง)',
     /\{ k: 'out', label: 'คีย์จ่ายออก', tab: 'bal',/.test(appH)
     && !/tab:\s*'out'/.test(appH) && !/tab\.value = 'out'/.test(appH) && !/tab\s*=\s*'out'/.test(htmlH));
  ok('ตัวหน้าเดิมยังอยู่ (หนี้ — ยังไม่ปิดใช้งานจริง)', /<template v-else-if="tab==='out'">/.test(htmlH) && /async function saveOut\(/.test(appH));
}

console.log('\n=== ยอดคงคลังราย P/N — ติ๊กแสดงรายการที่ยอดเป็นศูนย์ด้วย (เจ้าของขอ 1 ธ.ค. 2026) ===');
{
  const L = (code, live, byPo) => ({ code, live, byPo });
  const left = L('1000000001', true, [{ po: 'P1', recv: 10, issued: 4, sendback: 0, frac: 0, bal: 6 }]);
  const used = L('1000000002', false, [{ po: 'P1', recv: 10, issued: 10, sendback: 0, frac: 0, bal: 0 }]);
  const back = L('1000000003', false, [{ po: 'P1', recv: 5, issued: 0, sendback: 5, frac: 0, bal: 0 }]);
  const bomOnly = L('1000000004', false, [{ po: 'P1', recv: 0, issued: 0, sendback: 0, frac: 0, bal: 0 }]);
  ok('ปกติ: ยังมีของขึ้น · ใช้หมดแล้วไม่ขึ้น', pnLineShown(left) && !pnLineShown(used));
  ok('ติ๊กยอดศูนย์: ใช้หมด / ส่งคืนหมด ขึ้น', pnLineShown(used, { zero: true }) && pnLineShown(back, { zero: true }));
  ok('ติ๊กยอดศูนย์: บรรทัดตาม BOM ที่ไม่เคยเคลื่อนไหว ไม่ขึ้น (ของปุ่มแสดงทุกรายการตาม BOM)', !pnLineShown(bomOnly, { zero: true }));
  ok('บรรทัดที่ไม่มี byPo ไม่พัง', !pnLineShown({ code: 'X', live: false }, { zero: true }));
  const rows = [{ pn: 'PN1', lines: [left, used, bomOnly] }];
  ok('ค้นรหัสที่ใช้หมดแล้ว: ปกติไม่เจอ · ติ๊กยอดศูนย์แล้วเจอและกางให้',
     stockPnFocus(rows, '1000000002').hits.size === 0
     && stockPnFocus(rows, '1000000002', { zero: true }).exact.map(x => x.pn).join() === 'PN1');
  ok('ติ๊กยอดศูนย์แล้วก็ยังไม่เจอบรรทัด BOM ที่ไม่เคยเคลื่อนไหว', stockPnFocus(rows, '1000000004', { zero: true }).hits.size === 0);
}
console.log('\n=== ยอดคงคลังราย P/N — ตัวหารของ "แสดงเฉพาะรหัสที่ค้น X จาก Y" (ผู้ตรวจ #225 รอบ 1 ข้อ 1) ===');
{
  /* ตัวตั้งคือบรรทัดที่โชว์จริง (bpLinesOf → pnLineShown ตามติ๊กยอดศูนย์)
   * ตัวหารเดิมเป็น r.nLeft ที่นับแค่บรรทัด live → ติ๊กยอดศูนย์แล้วได้ "2 จาก 1 รายการที่มีของ" */
  const L = (code, live, byPo) => ({ code, live, byPo });
  const left = L('1000000001', true, [{ po: 'P1', recv: 10, issued: 4, sendback: 0, frac: 0, bal: 6 }]);
  const used = L('1000000002', false, [{ po: 'P1', recv: 10, issued: 10, sendback: 0, frac: 0, bal: 0 }]);
  const row = { pn: 'PN1', lines: [left, used], nLeft: 1 };
  ok('nLeft ใช้เป็นตัวหารไม่ได้เมื่อติ๊กยอดศูนย์ — บรรทัดที่โชว์มากกว่า nLeft',
     row.lines.filter(l => pnLineShown(l, { zero: true })).length > row.nLeft);
  const html = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const hint = (html.split('\n').find(s => s.includes('แสดงเฉพาะรหัสที่ค้น')) || '').trim();
  ok('จอ: ตัวหารใช้ bpLineTotal(r) ไม่ใช่ r.nLeft', hint.includes('bpLineTotal(r)') && !hint.includes('nLeft'), hint);
  // 2 ธ.ค. 2026: กดปุ่ม "แสดงทุกรายการตาม BOM" ค้างไว้ ตัวหารก็รวมบรรทัดที่ของหมดด้วย → ไม่ใช้คำ "ที่มีของ" (ผู้ตรวจ #225 รอบ 2 ข้อ 1)
  ok('จอ: คำว่า "ที่มีของ" ขึ้นเฉพาะตอนไม่ได้ติ๊กยอดศูนย์ และไม่ได้กดแสดงทุกรายการตาม BOM (G1)',
     /balZero \|\| bpFull\[r\.pn\] \? 'รายการ' : 'รายการที่มีของ'/.test(hint), hint);
  const appT = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  ok('app.js: bpLineTotal นับจากชุดเดียวกับ bpLinesOf (bpLineBase) และส่งออกให้เทมเพลต',
     appT.includes('const bpLineTotal = r => bpLineBase(r).length')
     && appT.includes('const base = bpLineBase(r)') && /bpLinesOf, bpLineTotal/.test(appT));
}
console.log('\n=== ปุ่มยกเลิกในรายการเคลื่อนไหวราย PO หน้าราย P/N (เจ้าของสั่ง 3 ธ.ค. 2026) ===');
{
  const htmlV = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const t = htmlV.slice(htmlV.indexOf('<tbody><tr v-for="m in bpMoves[bpKey(p.po, l.code)] || []"'), htmlV.indexOf('<!-- ค้างเศษ = ปุ่มล้างอยู่ท้ายรายการเคลื่อนไหวของใบนั้น'));
  ok('แถวรับเข้า / จ่ายออก / ส่งคืน Delta มีปุ่มยกเลิก → askVoid ตัวเดียวกับหน้า Log (พก kindLabel ให้กล่องยืนยัน) · ล้างเศษไม่มีปุ่ม',
     /<button v-if="m\.e\.kind === 'receive' \|\| m\.e\.kind === 'issue' \|\| m\.e\.kind === 'sendback'" class="btn void-soft"[\s\S]{0,80}:data-bpvoid="m\.e\.id" @click\.stop="askVoid\(\{ \.\.\.m\.e, kindLabel: m\.label \}\)">ยกเลิก<\/button>/.test(t));
  const head = htmlV.match(/<th>ล็อต<\/th><th>ผู้ทำรายการ<\/th><th class="noprint"><\/th><\/tr><\/thead>/);
  ok('หัวตารางเพิ่มช่องปุ่ม (คอลัมน์ไม่เลื่อน) · แถวล้างเศษ colspan 8 ตาม', !!head && /<tr v-if="bpFrac\(p, l\.code\)" class="noprint"><td colspan="8"/.test(htmlV));
  ok('กล่องยืนยันยกเลิกอยู่นอกแท็บ (ใช้จากหน้ายอดคงคลังได้)', (() => {
    const i = htmlV.indexOf('<div class="modal" v-if="voidBox.row"'), j = htmlV.lastIndexOf('<template v-else-if="tab===', i);
    return i > 0 && htmlV.slice(j, i).includes('</template>');
  })());
}

console.log('\n=== แก้ยอดรายการรับเข้า (เจ้าของสั่ง 3 ธ.ค. 2026 — รับเข้าด้วยมือจะปิด คีย์ผิดต้องแก้เลขได้) ===');
{
  const { recvFixCheck } = await import('../v2/master/mrp.js');
  const { storiesOfRecvFix } = await import('../v2/master/follow.js');
  // ตาม BOM 382 คีย์รับ 3820 ยังไม่จ่าย → แก้เป็น 382 ได้
  const a = recvFixCheck({ recv: 3820, issued: 0, sendback: 0, bal: 3820, need: 382 }, 3820, 382);
  ok('recvFixCheck: คีย์รับ 3820 แทน 382 ยังไม่จ่าย → แก้ได้ · รับรวม 382 พอดี BOM · คงเหลือ 382',
     a.ok && a.recvAfter === 382 && a.overNeed === 0 && a.balAfter === 382 && !a.low);
  // จ่ายไปแล้ว 3820 → ลดรับไม่ได้จนกว่าจะแก้ใบจ่าย
  const b = recvFixCheck({ recv: 4202, issued: 4202, sendback: 0, bal: 0, need: 382 }, 3820, 0);
  ok('recvFixCheck: ลดจนคงเหลือ PO ติดลบ = บล็อก (low) · ลดได้ต่ำสุด = เดิม − คงเหลือ', !b.ok && b.low && b.balAfter === -3820 && b.minQty === 3820);
  const c = recvFixCheck({ recv: 500, issued: 300, sendback: 0, bal: 200, need: null }, 500, 300);
  ok('recvFixCheck: ลดพอดีเท่าที่จ่าย = ได้ (คงเหลือ 0) · ไม่รู้ BOM = overNeed null', c.ok && c.balAfter === 0 && c.overNeed === null && c.minQty === 300);
  const d = recvFixCheck({ recv: 382, issued: 0, sendback: 0, bal: 382, need: 382 }, 382, 400);
  ok('recvFixCheck: เพิ่มเกิน BOM ได้ ไม่บล็อก · บอกเกินเท่าไหร่', d.ok && d.overNeed === 18);
  const e = recvFixCheck({ recv: 10, issued: 15, sendback: 0, bal: -5, need: 10 }, 10, 9);
  ok('recvFixCheck: PO ติดลบอยู่แล้ว = ลดไม่ได้เลย (minQty = เดิม) · เพิ่มได้',
     !e.ok && e.low && e.minQty === 10 && recvFixCheck({ recv: 10, issued: 15, sendback: 0, bal: -5 }, 10, 15).ok);
  ok('recvFixCheck: เท่าเดิม / ติดลบ / ว่าง ไม่ผ่าน · 0 ผ่านถ้ายอดพอ',
     !recvFixCheck({ recv: 5, bal: 5 }, 5, 5).ok && recvFixCheck({ recv: 5, bal: 5 }, 5, 5).same
     && !recvFixCheck({ recv: 5, bal: 5 }, 5, -1).ok && !recvFixCheck({ recv: 5, bal: 5 }, 5, '').ok
     && recvFixCheck({ recv: 5, bal: 5 }, 5, 0).ok);
  ok('recvFixCheck: ทศนิยม round5', recvFixCheck({ recv: 0.3, bal: 0.3 }, 0.1, 0.2).recvAfter === 0.4);

  const sh = [
    { id: 'S1', kind: 'short', entity: 'E1', qty: 100, done_qty: 100, done: true, done_at: '2026-11-01T00:00:00Z', done_by: 'A', receive_entry_id: 'R1 R9', note: '' },
    { id: 'S2', kind: 'short', entity: 'E2', qty: 50, done_qty: 50, done: true, receive_entry_id: 'R1', note: '' },
    { id: 'S3', kind: 'short', entity: 'E1', qty: 50, done_qty: 50, done: true, receive_entry_id: 'R1', voided: true, note: '' },
  ];
  const oldE = { id: 'R1', entity: 'E1', qty: 60 };
  const up = storiesOfRecvFix(oldE, { id: 'R2', qty: 40 }, sh, { by: 'B', at: '2026-12-03T03:00:00Z' });
  ok('storiesOfRecvFix: ย้ายผูกใบแทน · ยอดที่มา −20 → ยังไม่ครบ (ล้างวันปิด) · นิติบุคคลอื่น / เรื่องที่ยกเลิกไม่แตะ · ร่องรอยต่อท้าย',
     up.length === 1 && up[0].id === 'S1' && up[0].receive_entry_id === 'R2 R9' && up[0].done_qty === 80 && !up[0].done
     && up[0].done_at === '' && /แก้ยอดรับเข้าที่ผูกไว้ 60 → 40/.test(up[0].note));
  const up2 = storiesOfRecvFix({ id: 'R1', entity: 'E1', qty: 60 }, { id: 'R2', qty: 70 }, sh, { by: 'B' });
  ok('storiesOfRecvFix: เพิ่มยอด → ยังครบ คงวันปิดเดิม', up2[0].done && up2[0].done_qty === 110 && up2[0].done_at === '2026-11-01T00:00:00Z');
  const gone = storiesOfRecvFix(oldE, null, sh, { by: 'B' });
  ok('storiesOfRecvFix: แก้เป็น 0 (ไม่มีใบแทน) = ถอยแบบยกเลิก (storiesOfVoid)', gone.length === 1 && gone[0].receive_entry_id === 'R9' && gone[0].done_qty === 40);
  ok('storiesOfRecvFix: ไม่มีเรื่องผูก = []', storiesOfRecvFix({ id: 'RX', entity: 'E1', qty: 1 }, { id: 'RY', qty: 2 }, sh).length === 0);

  const appR = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const htmlR = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const save = appR.slice(appR.indexOf('async function rvFixSave()'), appR.indexOf('const bpMoves = computed('));
  ok('rvFixSave: busy กันกดซ้ำ · ด่านครบ (ok · ไม่ใช่คู่ทดแทน · มีชื่อ · เหตุผลผ่าน) · ยกเลิกผ่าน voidBundle · ใบแทนพก วันที่ / PO / ล็อต / หมดอายุ / ผู้รับ เดิม',
     /if \(rvFix\.busy \|\| !c \|\| !c\.ok \|\| !src \|\| rvFixPair\.value \|\| !by \|\| rvFixWhy\.value\) return;\s*rvFix\.busy = true;/.test(save)
     && /voidBundle\(src, by,/.test(save) && /kind: 'receive'/.test(save)
     && /lot: src\.lot/.test(save) && /at: src\.at, person: src\.person/.test(save) && /expiry_date: src\.expiry_date/.test(save)
     && /finally \{ rvFix\.busy = false; \}/.test(save));
  ok('rvFixSave: เรื่อง short ย้ายผูกใบแทน (storiesOfRecvFix) · ล้างเศษใหม่ (fracSweep ส่งวันใบรับที่แก้ · ไม่มี fixSweepAt)',
     /const st = storiesOfRecvFix\(src, add, shorts\.value, \{ by \}\);/.test(save) && /for \(const s of st\) await fsPut\(s\);/.test(save)
     && /fracSweep\(entries\.value, entity\.value, po, \[src\.material_code\], fracTolAt,\s*\{ person: by, device: device\.value, at: src\.at, part_no: src\.part_no \}\)/.test(save));
  ok('rvFixSrc กรองนิติบุคคล + รับเข้าที่ยังนับอยู่ (A3)', /e\.id === rvFix\.id && e\.entity === entity\.value\s*&& e\.kind === 'receive' && alive\(e\)/.test(appR));
  // แก้ยอดรับเข้า: เจ้าของสั่งตัด 7 ธ.ค. 2026 — ยอดรับเข้ามาจากไฟล์เท่านั้น ไม่มีปุ่มเปิดกล่อง rvFix ที่ไหนบนจอ
  ok('รายการเคลื่อนไหวราย PO: แถวรับเข้าไม่มีปุ่มแก้ไข (ไม่มี rvFixOpen บนจอ · ยังยกเลิกได้) · แถวจ่ายออกมีปุ่มแก้ไข → กล่องแก้จ่ายเลือกใบนั้นให้',
     !/rvFixOpen\(/.test(htmlR) && !/:data-rvfix=/.test(htmlR)
     && /v-if="m\.e\.kind === 'receive' \|\| m\.e\.kind === 'issue' \|\| m\.e\.kind === 'sendback'" class="btn void-soft"/.test(htmlR)
     && /v-if="m\.e\.kind === 'issue'" class="btn edit-soft"[^>]*:data-bpfix-mv="m\.e\.id"\s*@click\.stop="bpFixOpen\(r\.pn, p\.po, l\.code\); bpFix\.id = m\.e\.id">แก้ไข</.test(htmlR));
  ok('กล่องแก้รับเข้า: ปุ่มบันทึกปิดเมื่อไม่ผ่าน / คู่ทดแทน / ไม่มีชื่อ / เหตุผลไม่ผ่าน / กำลังบันทึก · บอกรับน้อยกว่าที่จ่ายเมื่อบล็อก',
     /:disabled="!rvFixChk \|\| !rvFixChk\.ok \|\| rvFixPair \|\| !rvFix\.by \|\| !!rvFixWhy \|\| rvFix\.busy">บันทึกการแก้</.test(htmlR)
     && /v-else-if="rvFixChk && rvFixChk\.low"[^>]*data-rvfix-low>\s*รับน้อยกว่าที่จ่ายไปแล้ว/.test(htmlR));
}

console.log('=== หน้ายอดคงคลัง ราย P/N: กางทั้งหมด / พับทั้งหมด (เจ้าของสั่ง 5 ธ.ค. 2026) ===');
{
  const appF = readFileSync(new URL('../v2/app.js', import.meta.url), 'utf8');
  const htmlF = readFileSync(new URL('../v2/index.html', import.meta.url), 'utf8');
  const openAll = appF.slice(appF.indexOf('const bpOpenAll = () => {'), appF.indexOf('const bpCloseAll = () => {'));
  const closeAll = appF.slice(appF.indexOf('const bpCloseAll = () => {'), appF.indexOf('const bpDraw = drawing('));
  ok('กางทั้งหมด = กาง P/N ทุกแถวที่โชว์อยู่ (bpShown) ทีละ BP_OPEN_STEP แถวต่อเฟรม (ผู้ตรวจ #231 ข้อ 1)',
     /const pns = bpShown\.value\.map\(r => r\.pn\)\.filter\(pn => !bpOpen\[pn\]\), run = \+\+bpOpenRun;/.test(openAll)
     && /i < end; i\+\+\) \{ bpBulk\[pns\[i\]\] = true; bpOpen\[pns\[i\]\] = true; \}/.test(openAll)
     && /if \(i < pns\.length\) requestAnimationFrame\(\(\) => setTimeout\(step, 0\)\);/.test(openAll)
     && /if \(run !== bpOpenRun\) return;/.test(openAll));
  ok('พับทั้งหมด = หยุดรอบกางที่ค้าง · พับทุกชั้น P/N · รหัส · PO · ล้าง bpBulk · ล้าง bpAuto',
     /bpOpenRun\+\+;/.test(closeAll)
     && /for \(const o of \[bpOpen, bpCode, bpLine, bpBulk\]\) for \(const k of Object\.keys\(o\)\) o\[k\] = false;/.test(closeAll)
     && /bpAuto = \[\];/.test(closeAll));
  ok('แถวที่กางทั้งหมดกางให้ ไม่นับใน keep ของ bpDraw (วาดทีละก้อน) · แถวที่กางเองยังขึ้นทันที (ผู้ตรวจ #231 รอบ 2 ข้อ 1)',
     /const bpDraw = drawing\(bpShown, r => !!bpOpen\[r\.pn\] && !bpBulk\[r\.pn\]\);/.test(appF) && /const bpBulk = reactive\(\{\}\);/.test(appF));
  // ค้นรหัส → ล้างช่อง: พับคืนเฉพาะชั้นที่คำค้นกางให้เอง ไม่พับแถวที่กางไว้ก่อน (ผู้ตรวจ #231 รอบ 2 ข้อ 2)
  ok('เปลี่ยนคำค้นแล้วพับคืนเฉพาะชั้นที่คำค้นเก่ากางให้เอง (hadPn / hadCode)',
     /for \(const x of bpAuto\) \{ if \(!x\.hadPn\) bpOpen\[x\.pn\] = false; if \(!x\.hadCode\) bpCode\[bpKey\(x\.pn, x\.code\)\] = false; \}/.test(appF)
     && /bpAuto = bpFocus\.value\.exact\.map\(x => \(\{ \.\.\.x, hadPn: !!bpOpen\[x\.pn\], hadCode: !!bpCode\[bpKey\(x\.pn, x\.code\)\] \}\)\);/.test(appF));
  ok('ส่งสองตัวออกจาก setup()', /flip, bpOpenAll, bpCloseAll,/.test(appF));
  // ปุ่มต้องอยู่ "ข้างใน" <template v-else> ที่คู่กับ v-if="balView==='code'" ไม่ใช่แค่อยู่แถวเดียวกัน (ผู้ตรวจ #231 ข้อ 2)
  const vIf = htmlF.indexOf(`<span v-if="balView==='code'"`);
  const tOpen = htmlF.indexOf('<template v-else>', vIf);
  const tClose = htmlF.indexOf('</template>', tOpen);
  const bOpen = htmlF.indexOf('@click="bpOpenAll" data-bp-openall>กางทั้งหมด</button>');
  const bClose = htmlF.indexOf('@click="bpCloseAll" data-bp-closeall>พับทั้งหมด</button>');
  ok('ปุ่มกางทั้งหมด / พับทั้งหมด อยู่ข้างใน <template v-else> ของมุมมองราย P/N (ไม่ขึ้นตอนดูรายรหัส)',
     vIf > 0 && tOpen > vIf && tOpen - vIf < 400 && bOpen > tOpen && bOpen < tClose && bClose > tOpen && bClose < tClose
     && htmlF.indexOf('data-bp-openall') === htmlF.lastIndexOf('data-bp-openall')
     && htmlF.indexOf('data-bp-closeall') === htmlF.lastIndexOf('data-bp-closeall'));
}

console.log(`\n${fail === 0 ? '>>> ผ่านทั้งหมด' : '>>> มีข้อที่ไม่ผ่าน'} (${pass} ผ่าน · ${fail} ตก)`);
process.exit(fail === 0 ? 0 : 1);
