/**
 * ออก Bin Card เป็น Excel ตามฟอร์มเดิม
 *
 * ── ทำไมต้องลอกมาทั้งดุ้น ────────────────────────────────────────
 * สไตล์ทุกช่องถอดมาจากไฟล์ Wire.xlsx ของจริง (เส้นตาราง ฟอนต์ Tahoma สีหัวตาราง
 * merged cell ความกว้างคอลัมน์ การตั้งค่าหน้ากระดาษ) ไฟล์ที่ออกไปมีคนรับต่อ
 * ถ้าหน้าตาเปลี่ยนแม้แต่นิดเดียวเขาจะรู้สึกทันทีว่าโปรแกรมเปลี่ยน
 * ตอนนี้จึงยกมาจาก v1 แบบไม่แก้ตรรกะเลยสักบรรทัด
 *
 * ⚠️ ห้ามแก้ค่าใน BINCARD_TPL โดยไม่มีไฟล์ต้นฉบับเทียบ
 * ตัวเลขในนี้ไม่ได้เดา แต่ถอดมาจากไฟล์จริงทีละช่อง
 *
 * ExcelJS ไม่ได้ import เข้ามาที่นี่ แต่รับเข้ามาเป็นพารามิเตอร์
 * เพราะไลบรารีตัวนี้หนัก 900 KB จะโหลดตอนกดออกไฟล์เท่านั้น ไม่ใช่ตอนเปิดโปรแกรม
 */
import { localDate, localTime } from '../core/localtime.js';
import { KINDS, isKnownKind, isFracAdj } from '../core/ledger.js';
import { cardNote, isDocTagged } from '../master/po-kit.js';

export const BINCARD_TPL = {"style":{"B2":{"f":["Tahoma",24.0,1]},"C2":{"f":["Tahoma",24.0,1]},"D2":{"f":["Tahoma",24.0,1]},"B8":{"a":["center","",0]},"C8":{"a":["center","",0]},"D8":{"a":["center","",0]},"E8":{"a":["center","",0]},"F8":{"a":["center","",0]},"G8":{"a":["center","",0]},"H8":{"a":["center","",0]},"I8":{"a":["center","",0]},"J8":{"a":["center","",0]},"K8":{"a":["center","",0]},"L8":{"a":["center","",0]},"M8":{"a":["center","",0]},"N8":{"a":["center","",0]},"O8":{"a":["center","",0]},"P8":{"a":["center","",0]},"B9":{"f":["Tahoma",11.0,1],"b":"t-tt","a":["center","center",0],"fill":"FF00B0F0"},"C9":{"f":["Tahoma",8.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"D9":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"E9":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","",0],"fill":"FF00B0F0"},"F9":{"b":"--tt"},"G9":{"b":"--tt"},"H9":{"b":"-ttt"},"I9":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","",0],"fill":"FF00B0F0"},"J9":{"b":"--tt"},"K9":{"b":"-ttt"},"L9":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"M9":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"N9":{"f":["Tahoma",9.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"O9":{"f":["Tahoma",9.0,1],"b":"tttt","a":["center","center",1],"fill":"FF00B0F0"},"P9":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"B10":{"b":"t--t"},"C10":{"b":"tt-t"},"D10":{"b":"tt-t"},"E10":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"F10":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"G10":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"H10":{"f":["Tahoma",11.0,1],"b":"ttt-","a":["center","center",0],"fill":"FF00B0F0"},"I10":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"J10":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"K10":{"f":["Tahoma",11.0,1],"b":"tttt","a":["center","center",0],"fill":"FF00B0F0"},"L10":{"b":"tt-t"},"M10":{"b":"tt-t"},"N10":{"b":"tt-t"},"O10":{"b":"tt-t"},"P10":{"b":"tt-t"},"B11":{"b":"t--t","a":["center","",0]},"C11":{"b":"t--t","a":["center","",0]},"D11":{"b":"tttt","a":["center","",0]},"E11":{"b":"-ttt","a":["center","",0]},"F11":{"b":"tttt","a":["center","",0]},"G11":{"b":"tttt","a":["center","",0]},"H11":{"b":"tttt","a":["center","",0]},"I11":{"b":"tttt","a":["center","",0]},"J11":{"b":"tttt","a":["center","",0]},"K11":{"b":"tttt","a":["center","",0]},"L11":{"b":"tttt","a":["center","",0]},"M11":{"b":"-t-t","a":["center","",0]},"N11":{"b":"tt-t","a":["center","",0]},"O11":{"b":"tt-t","a":["center","",0]},"P11":{"b":"tt-t","a":["left","",0]},"B12":{"b":"tttt","a":["center","",0]},"D12":{"b":"tttt","a":["center","",0]},"E12":{"b":"-t-t","a":["center","",0]},"F12":{"b":"tt-t","a":["center","",0]},"G12":{"b":"tt-t","a":["center","",0]},"H12":{"b":"tt-t","a":["center","",0]},"I12":{"b":"tt-t","a":["center","",0]},"J12":{"b":"tt-t","a":["center","",0]},"K12":{"b":"tt-t","a":["center","",0]},"L12":{"b":"tttt","a":["center","",0]},"M12":{"b":"-t-t","a":["center","",0]},"N12":{"b":"tt-t","a":["center","",0]},"O12":{"b":"tttt","a":["center","",0]},"P12":{"b":"tttt","a":["left","",0]},"B13":{"b":"tttt","a":["center","",0]},"C13":{"b":"tttt","a":["center","",0]},"D13":{"b":"tt-t","a":["center","",0]},"E13":{"b":"tttt","a":["center","",0]},"F13":{"b":"tttt","a":["center","",0]},"G13":{"b":"tttt","a":["center","",0]},"H13":{"b":"tttt","a":["center","",0]},"I13":{"b":"tttt","a":["center","",0]},"J13":{"b":"tttt","a":["center","",0]},"K13":{"b":"tttt","a":["center","",0]},"L13":{"b":"tttt","a":["center","",0]},"M13":{"b":"-t-t","a":["center","",0]},"N13":{"b":"tt-t","a":["center","",0]},"O13":{"b":"tttt","a":["center","",0]},"P13":{"b":"tttt","a":["left","",0]},"B14":{"b":"tttt","a":["center","",0]},"C14":{"b":"tttt","a":["center","",0]},"D14":{"b":"tttt","a":["center","",0]},"E14":{"b":"tttt","a":["center","",0]},"F14":{"b":"tttt","a":["center","",0]},"G14":{"b":"tttt","a":["center","",0]},"H14":{"b":"tttt","a":["center","",0]},"I14":{"b":"tttt","a":["center","",0]},"J14":{"b":"tttt","a":["center","",0]},"K14":{"b":"tttt","a":["center","",0]},"L14":{"b":"tttt","a":["center","",0]},"M14":{"b":"-t-t","a":["center","",0]},"N14":{"b":"tt-t","a":["center","",0]},"O14":{"b":"tttt","a":["center","",0]},"P14":{"b":"tttt","a":["left","",0]},"B15":{"b":"tttt","a":["center","",0]},"C15":{"b":"tttt","a":["center","",0]},"D15":{"b":"tttt","a":["center","",0]},"E15":{"b":"tttt","a":["center","",0]},"F15":{"b":"tttt","a":["center","",0]},"G15":{"b":"tttt","a":["center","",0]},"H15":{"b":"tttt","a":["center","",0]},"I15":{"b":"tttt","a":["center","",0]},"J15":{"b":"tttt","a":["center","",0]},"K15":{"b":"tttt","a":["center","",0]},"L15":{"b":"tttt","a":["center","",0]},"M15":{"b":"-t-t","a":["center","",0]},"N15":{"b":"tt-t","a":["center","",0]},"O15":{"b":"tttt","a":["center","",0]},"P15":{"b":"tttt","a":["left","",0]},"B16":{"b":"tttt","a":["center","",0]},"C16":{"b":"tttt","a":["center","",0]},"D16":{"b":"tttt","a":["center","",0]},"E16":{"b":"tttt","a":["center","",0]},"F16":{"b":"tttt","a":["center","",0]},"G16":{"b":"tttt","a":["center","",0]},"H16":{"b":"tttt","a":["center","",0]},"I16":{"b":"tttt","a":["center","",0]},"J16":{"b":"tttt","a":["center","",0]},"K16":{"b":"tttt","a":["center","",0]},"L16":{"b":"tttt","a":["center","",0]},"M16":{"b":"-t-t","a":["center","",0]},"N16":{"b":"tt-t","a":["center","",0]},"O16":{"b":"tttt","a":["center","",0]},"P16":{"b":"tttt","a":["left","",0]},"B17":{"b":"tttt","a":["center","",0]},"C17":{"b":"tttt","a":["center","",0]},"D17":{"b":"tttt","a":["center","",0]},"E17":{"b":"tttt","a":["center","",0]},"F17":{"b":"tttt","a":["center","",0]},"G17":{"b":"tttt","a":["center","",0]},"H17":{"b":"tttt","a":["center","",0]},"I17":{"b":"tttt","a":["center","",0]},"J17":{"b":"tttt","a":["center","",0]},"K17":{"b":"tttt","a":["center","",0]},"L17":{"b":"tttt","a":["center","",0]},"M17":{"b":"-t-t","a":["center","",0]},"N17":{"b":"tt-t","a":["center","",0]},"O17":{"b":"tttt","a":["center","",0]},"P17":{"b":"tttt","a":["left","",0]},"B18":{"b":"tttt","a":["center","",0]},"C18":{"b":"tttt","a":["center","",0]},"D18":{"b":"tttt","a":["center","",0]},"E18":{"b":"tttt","a":["center","",0]},"F18":{"b":"tttt","a":["center","",0]},"G18":{"b":"tttt","a":["center","",0]},"H18":{"b":"tttt","a":["center","",0]},"I18":{"b":"tttt","a":["center","",0]},"J18":{"b":"tttt","a":["center","",0]},"K18":{"b":"tttt","a":["center","",0]},"L18":{"b":"tttt","a":["center","",0]},"M18":{"b":"-t-t","a":["center","",0]},"N18":{"b":"tt-t","a":["center","",0]},"O18":{"b":"tttt","a":["center","",0]},"P18":{"b":"tttt","a":["left","",0]},"B19":{"b":"tttt","a":["center","",0]},"C19":{"b":"tttt","a":["center","",0]},"D19":{"b":"tttt","a":["center","",0]},"E19":{"b":"tttt","a":["center","",0]},"F19":{"b":"tttt","a":["center","",0]},"G19":{"b":"tttt","a":["center","",0]},"H19":{"b":"tttt","a":["center","",0]},"I19":{"b":"tttt","a":["center","",0]},"J19":{"b":"tttt","a":["center","",0]},"K19":{"b":"tttt","a":["center","",0]},"L19":{"b":"tttt","a":["center","",0]},"M19":{"b":"-t-t","a":["center","",0]},"N19":{"b":"tttt","a":["center","",0]},"O19":{"b":"tttt","a":["center","",0]},"P19":{"b":"tttt","a":["left","",0]},"B20":{"b":"tttt","a":["center","",0]},"C20":{"b":"tttt","a":["center","",0]},"D20":{"b":"tttt","a":["center","",0]},"E20":{"b":"tttt","a":["center","",0]},"F20":{"b":"tttt","a":["center","",0]},"G20":{"b":"tttt","a":["center","",0]},"H20":{"b":"tttt","a":["center","",0]},"I20":{"b":"tttt","a":["center","",0]},"J20":{"b":"tttt","a":["center","",0]},"K20":{"b":"tttt","a":["center","",0]},"L20":{"b":"tttt","a":["center","",0]},"M20":{"b":"-t-t","a":["center","",0]},"N20":{"b":"tttt","a":["center","",0]},"O20":{"b":"tttt","a":["center","",0]},"P20":{"b":"tttt","a":["left","",0]},"B21":{"b":"tttt","a":["center","",0]},"C21":{"b":"tttt","a":["center","",0]},"D21":{"b":"tttt","a":["center","",0]},"E21":{"b":"tttt","a":["center","",0]},"F21":{"b":"tttt","a":["center","",0]},"G21":{"b":"tttt","a":["center","",0]},"H21":{"b":"tttt","a":["center","",0]},"I21":{"b":"tttt","a":["center","",0]},"J21":{"b":"tttt","a":["center","",0]},"K21":{"b":"tttt","a":["center","",0]},"L21":{"b":"tttt","a":["center","",0]},"M21":{"b":"-t-t","a":["center","",0]},"N21":{"b":"tttt","a":["center","",0]},"O21":{"b":"tttt","a":["center","",0]},"P21":{"b":"tttt","a":["left","",0]},"B22":{"b":"tttt","a":["center","",0]},"C22":{"b":"tttt","a":["center","",0]},"D22":{"b":"tttt","a":["center","",0]},"E22":{"b":"tttt","a":["center","",0]},"F22":{"b":"tttt","a":["center","",0]},"G22":{"b":"tttt","a":["center","",0]},"H22":{"b":"tttt","a":["center","",0]},"I22":{"b":"tttt","a":["center","",0]},"J22":{"b":"tttt","a":["center","",0]},"K22":{"b":"tttt","a":["center","",0]},"L22":{"b":"tttt","a":["center","",0]},"M22":{"b":"-t-t","a":["center","",0]},"N22":{"b":"tttt","a":["center","",0]},"O22":{"b":"tttt","a":["center","",0]},"P22":{"b":"tttt","a":["left","",0]},"B23":{"b":"tttt","a":["center","",0]},"C23":{"b":"tttt","a":["center","",0]},"D23":{"b":"tttt","a":["center","",0]},"E23":{"b":"tttt","a":["center","",0]},"F23":{"b":"tttt","a":["center","",0]},"G23":{"b":"tttt","a":["center","",0]},"H23":{"b":"tttt","a":["center","",0]},"I23":{"b":"tttt","a":["center","",0]},"J23":{"b":"tttt","a":["center","",0]},"K23":{"b":"tttt","a":["center","",0]},"L23":{"b":"tttt","a":["center","",0]},"M23":{"b":"-t-t","a":["center","",0]},"N23":{"b":"tttt","a":["center","",0]},"O23":{"b":"tttt","a":["center","",0]},"P23":{"b":"tttt","a":["left","",0]},"B24":{"b":"tttt","a":["center","",0]},"C24":{"b":"tttt","a":["center","",0]},"D24":{"b":"tttt","a":["center","",0]},"E24":{"b":"tttt","a":["center","",0]},"F24":{"b":"tttt","a":["center","",0]},"G24":{"b":"tttt","a":["center","",0]},"H24":{"b":"tttt","a":["center","",0]},"I24":{"b":"tttt","a":["center","",0]},"J24":{"b":"tttt","a":["center","",0]},"K24":{"b":"tttt","a":["center","",0]},"L24":{"b":"tttt","a":["center","",0]},"M24":{"b":"-t-t","a":["center","",0]},"N24":{"b":"tttt","a":["center","",0]},"O24":{"b":"tttt","a":["center","",0]},"P24":{"b":"tttt","a":["left","",0]},"B25":{"b":"tttt","a":["center","",0]},"C25":{"b":"tttt","a":["center","",0]},"D25":{"b":"tttt","a":["center","",0]},"E25":{"b":"tttt","a":["center","",0]},"F25":{"b":"tttt","a":["center","",0]},"G25":{"b":"tttt","a":["center","",0]},"H25":{"b":"tttt","a":["center","",0]},"I25":{"b":"tttt","a":["center","",0]},"J25":{"b":"tttt","a":["center","",0]},"K25":{"b":"tttt","a":["center","",0]},"L25":{"b":"tttt","a":["center","",0]},"M25":{"b":"-t-t","a":["center","",0]},"N25":{"b":"tttt","a":["center","",0]},"O25":{"b":"tttt","a":["center","",0]},"P25":{"b":"tttt","a":["left","",0]},"B26":{"b":"tttt","a":["center","",0]},"C26":{"b":"tttt","a":["center","",0]},"D26":{"b":"tttt","a":["center","",0]},"E26":{"b":"tttt","a":["center","",0]},"F26":{"b":"tttt","a":["center","",0]},"G26":{"b":"tttt","a":["center","",0]},"H26":{"b":"tttt","a":["center","",0]},"I26":{"b":"tttt","a":["center","",0]},"J26":{"b":"tttt","a":["center","",0]},"K26":{"b":"tttt","a":["center","",0]},"L26":{"b":"tttt","a":["center","",0]},"M26":{"b":"-t-t","a":["center","",0]},"N26":{"b":"tttt","a":["center","",0]},"O26":{"b":"tttt","a":["center","",0]},"P26":{"b":"tttt","a":["left","",0]},"B27":{"b":"tttt","a":["center","",0]},"C27":{"b":"tttt","a":["center","",0]},"D27":{"b":"tttt","a":["center","",0]},"E27":{"b":"tttt","a":["center","",0]},"F27":{"b":"tttt","a":["center","",0]},"G27":{"b":"tttt","a":["center","",0]},"H27":{"b":"tttt","a":["center","",0]},"I27":{"b":"tttt","a":["center","",0]},"J27":{"b":"tttt","a":["center","",0]},"K27":{"b":"tttt","a":["center","",0]},"L27":{"b":"tttt","a":["center","",0]},"M27":{"b":"-t-t","a":["center","",0]},"N27":{"b":"tttt","a":["center","",0]},"O27":{"b":"tttt","a":["center","",0]},"P27":{"b":"tttt","a":["left","",0]},"B28":{"b":"tttt","a":["center","",0]},"C28":{"b":"tttt","a":["center","",0]},"D28":{"b":"tttt","a":["center","",0]},"E28":{"b":"tttt","a":["center","",0]},"F28":{"b":"tttt","a":["center","",0]},"G28":{"b":"tttt","a":["center","",0]},"H28":{"b":"tttt","a":["center","",0]},"I28":{"b":"tttt","a":["center","",0]},"J28":{"b":"tttt","a":["center","",0]},"K28":{"b":"tttt","a":["center","",0]},"L28":{"b":"tttt","a":["center","",0]},"M28":{"b":"-t-t","a":["center","",0]},"N28":{"b":"tttt","a":["center","",0]},"O28":{"b":"tttt","a":["center","",0]},"P28":{"b":"tttt","a":["left","",0]}},"widths":{"A":7.38,"B":5.5,"C":13.75,"D":11.5,"E":9.12,"L":7.12,"M":11.88,"N":12.5,"O":12.62,"P":39.38,"Q":7.62},"heights":{"2":30.0},"merges":["B9:B10","C9:C10","D9:D10","E9:H9","I9:K9","L9:L10","M9:M10","N9:N10","O9:O10","P9:P10"],"page":{"orientation":"landscape","paper":9,"scale":71,"margins":[0.25,0.25,0.75,0.75],"printArea":"A1:Q32","zoom":70},"labels":{"B2":"Bin Card ","P2":"No. Doc…..................................","B4p":"Material code ….....","B5p":"Description…..","B6p":"Store Location…..","B7p":"Subcontract Name….","nums":{"B8":1,"C8":2,"E8":3,"F8":4,"G8":5,"H8":6,"I8":7,"J8":8,"K8":9,"L8":10,"M8":11,"N8":12,"O8":13,"P8":14},"head":{"B9":"No","C9":"Ref Doc No./SB PO DET","D9":"P/N","E9":"Receive mat'l","I9":"Issue Mat'l","L9":"Units","M9":"Balance","N9":"ผู้เบิก/ผู้รับ","O9":"วันหมดอายุ Raw Material","P9":"Remark","E10":"Date","F10":"Time ","G10":"Q'ty /PO","H10":"Units","I10":"Date","J10":"Time ","K10":"Q'ty"}},"firstRow":11,"lastRow":28,"totalRow":29};

/** ใส่สไตล์จาก template ลงในชีต ExcelJS
 *  dataRows = จำนวนแถวข้อมูลที่จะใช้จริง (ขั้นต่ำ 18 เท่าฟอร์มเดิม แต่ยาวกว่านั้นได้ไม่จำกัด
 *  — แถวเกิน 28 ไม่มีสไตล์ต้นฉบับให้ใช้ จึงลอกสไตล์ของแถว 28 ซึ่งเป็นแถวข้อมูล "กลาง" ทั่วไปมาซ้ำ) */
export function applyTpl(ws, dataRows = 18){
  const T = BINCARD_TPL;
  const lastData = 10 + dataRows;     // แถวข้อมูลแถวสุดท้าย (แถวแรกคือ 11)
  const totalRow = lastData + 1;
  const cloneStyle = (c, d) => {
    const [fn, fs, fb] = d.f || ['Tahoma', 11, 0];
    c.font = { name:fn, size:fs, bold:!!fb };
    if (d.b) {
      const map = { t:{ style:'thin' }, '-':undefined };
      c.border = { left:map[d.b[0]], right:map[d.b[1]], top:map[d.b[2]], bottom:map[d.b[3]] };
    }
    if (d.a) c.alignment = { horizontal:d.a[0] || undefined, vertical:d.a[1] || undefined, wrapText:!!d.a[2] };
    if (d.fill) c.fill = { type:'pattern', pattern:'solid', fgColor:{ argb:d.fill } };
  };
  for (const [addr, d] of Object.entries(T.style)) cloneStyle(ws.getCell(addr), d);
  // แถวข้อมูลที่ยาวเกินฟอร์มเดิม (เกินแถว 28) — ลอกสไตล์แถว 28 มาซ้ำให้ทุกแถวถัดไป
  if (lastData > T.lastRow) {
    for (let r = T.lastRow + 1; r <= lastData; r++)
      for (const col of 'BCDEFGHIJKLMNOP') {
        const src = T.style[col + T.lastRow];
        if (src) cloneStyle(ws.getCell(col + r), src);
      }
  }
  // ช่องที่ไม่มีสไตล์พิเศษ ก็ยังต้องเป็น Tahoma 11 ให้เหมือนต้นฉบับ
  for (let r = 1; r <= totalRow + 3; r++)
    for (const col of 'ABCDEFGHIJKLMNOPQ') {
      const c = ws.getCell(col + r);
      if (!c.font) c.font = { name:'Tahoma', size:11 };
    }
  for (const [col, w] of Object.entries(T.widths)) ws.getColumn(col).width = w;
  for (const [r, h] of Object.entries(T.heights)) ws.getRow(+r).height = h;
  for (const m of T.merges) ws.mergeCells(m);
  ws.pageSetup = {
    orientation:T.page.orientation, paperSize:T.page.paper, scale:T.page.scale,
    margins:{ left:T.page.margins[0], right:T.page.margins[1], top:T.page.margins[2],
              bottom:T.page.margins[3], header:0.3, footer:0.3 },
    printArea:`A1:Q${totalRow + 3}` };
  ws.views = [{ zoomScale:T.page.zoom }];
  const L = T.labels;
  ws.getCell('B2').value = L.B2;
  ws.getCell('P2').value = L.P2;
  for (const [a, v] of Object.entries(L.nums)) ws.getCell(a).value = v;
  for (const [a, v] of Object.entries(L.head)) ws.getCell(a).value = v;
}

/** สร้าง Bin Card 1 ใบเป็นชีตเดียว — รายการเรียงต่อเนื่องยาวไปเรื่อย ๆ ไม่ตัดหน้า 18 บรรทัดอีกต่อไป
 *  (การ์ดสั้นก็ยังได้ตารางเปล่าขั้นต่ำ 18 แถวเท่าฟอร์มเดิม ไม่ให้หน้าตาห้วนกว่าเดิม) */
export function writeCard(ws, info, rows){
  const R = Math.max(rows.length, BINCARD_TPL.lastRow - BINCARD_TPL.firstRow + 1);
  applyTpl(ws, R);
  const dots = (label, val, n) => label + String(val ?? '') + '.'.repeat(Math.max(4, n));
  ws.getCell('B4').value = dots(BINCARD_TPL.labels.B4p, info.code, 30);
  ws.getCell('B5').value = dots(BINCARD_TPL.labels.B5p, info.description, 20);
  ws.getCell('B6').value = dots(BINCARD_TPL.labels.B6p, info.store, 30);
  ws.getCell('B7').value = dots(BINCARD_TPL.labels.B7p, info.entity, 30);

  let r = BINCARD_TPL.firstRow;
  let sumIn = 0, sumOut = 0;
  for (const x of rows) {
    ws.getCell('B' + r).value = x.no;
    ws.getCell('C' + r).value = x.doc_ref || '';
    ws.getCell('D' + r).value = x.part_no || '';
    if (x.direction === 'IN') {
      ws.getCell('E' + r).value = x.date;
      ws.getCell('F' + r).value = x.time;
      ws.getCell('G' + r).value = x.qty;
      ws.getCell('H' + r).value = info.unit;
      sumIn += +x.qty || 0;
    } else {
      ws.getCell('I' + r).value = x.date;
      ws.getCell('J' + r).value = x.time;
      ws.getCell('K' + r).value = x.qty;
      sumOut += +x.qty || 0;
    }
    ws.getCell('L' + r).value = info.unit;
    ws.getCell('M' + r).value = x.bal;
    ws.getCell('N' + r).value = x.person || '';
    ws.getCell('O' + r).value = x.expiry_date || '';
    ws.getCell('P' + r).value = x.remark || '';
    r++;
  }
  // แถวรวม: นับเฉพาะคอลัมน์จำนวน — ต้นฉบับเดิมรวมคอลัมน์ Time มาด้วยซึ่งไม่มีความหมาย
  const t = BINCARD_TPL.firstRow + R;
  ws.getCell('G' + t).value = Math.round(sumIn  * 1e5) / 1e5;
  ws.getCell('K' + t).value = Math.round(sumOut * 1e5) / 1e5;
}

/**
 * แปลงบรรทัดในสมุด v2 ให้เป็นรูปแบบที่ writeCard เข้าใจ
 *
 * ── จุดที่ v2 ต่างจาก v1 ────────────────────────────────────────
 * v1 มีแค่ IN กับ OUT ส่วน v2 มีแปดชนิด ฟอร์มมีแค่สองฝั่ง จึงต้องเลือกฝั่งจากผลที่มีต่อยอด
 * ชนิดที่ไม่ใช่รับเข้า/จ่ายออกจะถูกเขียนกำกับไว้ในช่อง Remark ด้วย
 * เพราะคนอ่านการ์ดต้องแยกออกว่า "ของเสีย 5" ไม่ใช่ "จ่ายออก 5"
 * ถ้าปล่อยให้ทั้งสองอย่างหน้าตาเหมือนกัน ตัวเลขในฟอร์มจะโกหกโดยที่ไม่มีใครรู้
 *
 * rows = ผลจาก cardRows() ซึ่งมี moved (มีเครื่องหมาย) และ balance (ยอดสะสม) มาให้แล้ว
 */
/** ตัดท้าย s จนข้อความทั้งช่อง (head · s) กว้างไม่เกิน FIT_MAX แล้วต่อ "…" — พอดีอยู่แล้วคืนตัวเดิม */
function fitTail(head, s) {
  const w = t => textWidth([...head, t].join(' · '));
  if (w(s) <= FIT_MAX) return s;
  let t = s;
  while (t && w(t + '…') > FIT_MAX) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

export function toCardLines(rows, unit = '') {
  let no = 0;
  return rows.map(r => {
    const known = isKnownKind(r.kind);
    const label = (KINDS[r.kind] || {}).label || r.kind;
    const extra = [];
    // ชนิดที่โปรแกรมรุ่นนี้ไม่รู้จัก ถูกคิดเป็นศูนย์และลงฝั่งรับเข้า — ต้องบอกคนอ่านการ์ดว่าบรรทัดนี้เชื่อไม่ได้
    if (!known) extra.push(`⚠ ชนิด "${r.kind}" ที่โปรแกรมรุ่นนี้ไม่รู้จัก — บรรทัดนี้ไม่ถูกนับเข้ายอด`);
    else if (r.kind !== 'receive' && r.kind !== 'issue') extra.push(label);
    if (r.lot) extra.push('ล็อต ' + r.lot + (r.lot_inferred ? ' (ระบบเดา)' : ''));
    if (r.kind === 'adjust' && r.counted_qty != null) extra.push('นับได้ ' + r.counted_qty);
    // ใบรับเข้าจากไฟล์: ตัดป้ายเอกสาร คำว่า "ไฟล์" กับนามสกุลออก ให้พอดีช่อง Remark — ในสมุดยังเก็บครบ (po-kit.js cardNote)
    // ชื่อไฟล์ตั้งยาวได้ไม่จำกัด ยังเกินช่องอยู่ = ตัดท้ายต่อ "…" (codex ใบ 2 รอบ 2 ข้อ 3) · หมายเหตุที่ไม่มีป้ายไม่แตะ
    if (r.note) extra.push(isDocTagged(r.note) ? fitTail(extra, cardNote(r.note)) : cardNote(r.note));
    return {
      no: ++no,
      doc_ref: r.doc_ref || '',
      part_no: r.part_no || '',
      // ปรับยอดขึ้นถือเป็นฝั่งรับ ปรับลงถือเป็นฝั่งจ่าย ตามผลที่มีต่อยอดจริง
      direction: r.moved >= 0 ? 'IN' : 'OUT',
      date: localDate(r.at),
      time: localTime(r.at),
      qty: Math.abs(r.moved),
      bal: r.balance,
      person: r.person || '',
      expiry_date: r.expiry_date || '',
      // ล้างเศษ: เขียนแค่ "ADJUST เศษ -0.89975" (เจ้าของสั่ง 25 พ.ย. 2026) — ไม่มีคำว่านับได้ ไม่มีหมายเหตุยาว
      remark: isFracAdj(r) ? `ADJUST เศษ ${r.moved > 0 ? '+' : ''}${r.moved}` : extra.join(' · '),
      unit,
      // Short / Over สะสมราย PO (master/follow.js cardShortOver) — ไม่มี = "-"
      short: r.short == null ? null : r.short,
      over: r.over == null ? null : r.over,
      unknownKind: !known
    };
  });
}

/** คำเตือนที่พิมพ์ลงการ์ด — คนที่รับการ์ดต่อไม่ได้เห็นหน้าจอของเรา ต้องอ่านเจอในกระดาษเอง */
export const UNKNOWN_KIND_NOTE = 'การ์ดนี้ออกจากโปรแกรมรุ่นเก่า — มีรายการที่โปรแกรมไม่รู้จักและไม่ได้นับเข้ายอด '
  + 'ยอดคงเหลือในการ์ดนี้ไม่ถูกต้อง ให้โหลดโปรแกรมใหม่แล้วออกการ์ดใหม่';

/**
 * ออกการ์ดหนึ่งใบ — ทางเดียวที่ app.js ใช้ ห้ามเรียก writeCard ตรง ๆ (v2-export หมวด D ตรวจอยู่)
 *
 * writeCard ต้องเหมือน v1 ทุกบรรทัด (v2-export หมวด C) จึงแก้ข้างในไม่ได้
 * คำเตือนเรื่องชนิดที่ไม่รู้จักจึงเขียนทับหลังจากนั้น ที่แถวว่างเหนือตาราง (B3) กับสองแถวใต้แถวรวม
 * ทั้งสองจุดอยู่ในพื้นที่พิมพ์ที่ applyTpl ตั้งไว้ (ถึงแถวรวม + 3)
 * คืนจำนวนบรรทัดที่ไม่รู้จัก ให้หน้าจอบอกคนกดด้วย
 */
export function writeBinCard(ws, info, lines) {
  writeCard(ws, info, lines);
  addShortOverCols(ws, lines);
  fitColWidths(ws, lines);
  writeTotalRow(ws, lines, info.soTotal);
  const n = lines.filter(l => l.unknownKind).length;
  if (!n) return 0;
  const R = Math.max(lines.length, BINCARD_TPL.lastRow - BINCARD_TPL.firstRow + 1);
  const text = `⚠ ${UNKNOWN_KIND_NOTE} (${n} รายการ)`;
  for (const addr of ['B3', 'B' + (BINCARD_TPL.firstRow + R + 2)]) {
    const c = ws.getCell(addr);
    c.value = text;
    c.font = { name: 'Tahoma', size: 11, bold: true, color: { argb: 'FFC00000' } };
  }
  return n;
}

/** ชื่อชีตห้ามเกิน 31 ตัวและห้ามมีอักขระต้องห้าม — 1 รหัส = 1 ชีตเสมอ */
export const sheetNameFor = code => String(code).replace(/[\/:*?[\]]/g, '-').slice(0, 31);

/** ชื่อโฟลเดอร์/ไฟล์ในซิป — หมวดที่มีอักขระต้องห้ามจะทำให้ซิปเปิดไม่ออกบางเครื่อง */
export const safeFileName = s => String(s || 'OTHER').replace(/[\/:*?"<>|]/g, '-');

/**
 * คอลัมน์ Short / Over ถัดจาก Balance (เจ้าของสั่ง 28 ก.ย. 2026 — ยอมให้ฟอร์มต่างจากฟอร์มเดิมของโรงงาน)
 *
 * ⚠️ ทำเป็นขั้นหลัง writeCard ไม่ใช่แก้ข้างใน — writeCard / applyTpl ต้องเหมือน v1 ทุกบรรทัด (v2-export หมวด C)
 *    จึงเลื่อนคอลัมน์ ผู้เบิก/ผู้รับ · วันหมดอายุ · Remark (N · O · P) ไปเป็น P · Q · R แล้วใส่ Short · Over ที่ N · O
 *    แบบคอลัมน์ Balance (M) · หัวตารางที่ merge แถว 9–10 ของ N · O · P อยู่ตำแหน่งเดิมพอดี จึงเพิ่มแค่ Q · R
 * ⚠️ แถว 10 ของ N · O · P เป็นช่องลูกของ merge — ห้ามเขียนค่าใส่ (ExcelJS จะเขียนทับช่องแม่) ย้ายแค่สไตล์
 * ใช้แค่ getCell / getColumn / mergeCells / pageSetup ให้ชีตปลอมในเทสทำงานได้เหมือน ExcelJS
 */
export const SO_HEAD = { N: 'Short', O: 'Over' };
/** ย่อเท่าไรถึงพอดีกว้างหนึ่งหน้าหลังเพิ่มสองคอลัมน์ — ใช้เป็นทางถอยของ fitToWidth (ดูคอมเมนต์ท้าย addShortOverCols) */
export const SO_SCALE = 67;
const STYLE_KEYS = ['font', 'border', 'alignment', 'fill'];
const cloneStyle = (from, to) => {
  for (const k of STYLE_KEYS) {
    if (from[k] !== undefined) to[k] = JSON.parse(JSON.stringify(from[k]));
  }
};
export function addShortOverCols(ws, lines) {
  const T = BINCARD_TPL;
  const R = Math.max(lines.length, T.lastRow - T.firstRow + 1);
  const totalRow = T.firstRow + R;
  const last = totalRow + 3;                       // ถึงขอบพื้นที่พิมพ์ที่ applyTpl ตั้งไว้
  for (let r = 1; r <= last; r++) {
    for (const [from, to] of [['P', 'R'], ['O', 'Q'], ['N', 'P']]) {
      const a = ws.getCell(from + r), b = ws.getCell(to + r);
      cloneStyle(a, b);
      if (r !== 10) { b.value = a.value === undefined ? null : a.value; }
    }
    for (const col of ['N', 'O']) {
      const c = ws.getCell(col + r), m = ws.getCell('M' + r);
      for (const k of STYLE_KEYS) c[k] = m[k] === undefined ? undefined : JSON.parse(JSON.stringify(m[k]));
      if (r !== 10) c.value = null;
    }
  }
  // เลขลำดับคอลัมน์แถว 8 — ต้นฉบับ M8 = 11 แล้วนับต่อ
  ['N', 'O', 'P', 'Q', 'R'].forEach((col, i) => { ws.getCell(col + '8').value = 12 + i; });
  for (const [col, label] of Object.entries(SO_HEAD)) ws.getCell(col + '9').value = label;
  lines.forEach((x, i) => {
    const r = T.firstRow + i;
    ws.getCell('N' + r).value = x.short == null ? '-' : x.short;
    ws.getCell('O' + r).value = x.over == null ? '-' : x.over;
  });
  ws.mergeCells('Q9:Q10');
  ws.mergeCells('R9:R10');
  const W = soWidths();
  for (const col of ['N', 'O', 'P', 'Q', 'R', 'S']) ws.getColumn(col).width = W[col];
  /* ⚠️ ต้องคุมความกว้างหน้าด้วย ไม่ใช่แค่ขยายพื้นที่พิมพ์ (ผู้ตรวจ #117 รอบ 1 ข้อ 1)
   * ฟอร์มเดิมตั้ง scale 71 ไว้ตายตัวและพอดี A4 นอนแบบเหลือที่ไม่มาก — เพิ่มสองคอลัมน์แล้ว
   * A–S กว้างรวม 16.50 นิ้วที่ 100% → 11.71 นิ้วที่ 71% เกินพื้นที่พิมพ์ 11.19 นิ้ว
   * ผลคือคอลัมน์ Remark ยกไปหน้าสองทั้งคอลัมน์ คนที่รับการ์ดต่อจะไม่เห็นในหน้าที่มีตาราง
   * fitToWidth 1 = ให้ Excel ย่อให้พอดีกว้างหนึ่งหน้าเอง (ไม่ต้องเดาความกว้างฟอนต์ปริยายของแต่ละเครื่อง)
   * fitToHeight 0 = ยาวได้หลายหน้า เพราะการ์ด v2 ยาวเกิน 18 บรรทัดเป็นเรื่องปกติ
   * ⚠️ ห้ามแก้ BINCARD_TPL.page.scale — v2-export หมวด C บังคับให้ตรงกับ v1 ทุกตัว จึง override ที่นี่
   * scale ลดจาก 71 เหลือ 67 (11.19 / 16.50 = 67.8%) เป็นทางถอย ถ้าตัวอ่านไฟล์ไหนไม่สน fitToPage */
  ws.pageSetup = { ...(ws.pageSetup || {}), printArea: `A1:S${last}`,
                   fitToPage: true, fitToWidth: 1, fitToHeight: 0, scale: SO_SCALE };
}

/**
 * แถวรวม (เจ้าของสั่ง 16 ต.ค. 2026) — ทำเป็นขั้นแยกหลัง addShortOverCols / fitColWidths
 * ไม่แตะ writeCard (หมวด C) · แถวเดิมที่ writeCard เขียนรับรวม (G) กับจ่ายรวม (K) ไว้แล้ว
 *   - ช่อง C = "รวม" · ตัวหนาทั้งแถว — เดิมเป็นตัวเลขลอย ๆ ใต้ตาราง คนไม่รู้ว่าคือยอดรวม
 *   - Short / Over (N · O) = soTotal จาก shortOverTotal(codeShortOver(...)) ยอดเดียวกับบนจอการ์ด
 *     ไว้เทียบกับของจริงและข้อมูล Delta ว่า over ที่ถืออยู่ยังเท่ากันไหม ก่อนจะเผลอจ่ายออก
 *     ⚠️ ไม่ใช่ผลบวกคอลัมน์ในการ์ด — แถวเป็นยอดสะสมราย PO · PO รับสามรอบ บวกแล้วได้สามเท่า
 *     ไม่มี PO ไหนคิดได้ = "-" · ไม่ส่ง soTotal มา = เว้นว่างแบบเดิม
 * ตำแหน่งแถวรวมเดิม: ใต้บรรทัดสุดท้าย หรือใต้แถวที่ 18 ถ้าการ์ดสั้นกว่านั้น (เจ้าของเลือกคงไว้)
 * ช่อง Remark (R) ของแถวรวมบอกที่มา "รวมทุก PO (n ใบ)" — PO ที่ยังไม่รับรหัสนี้เลยไม่มีแถวในการ์ด
 *   คนที่ได้ไฟล์ไม่เห็นตาราง "Short / Over ราย PO" บนจอ จะหาที่มาของยอดไม่เจอ (เจ้าของเลือก · ผู้ตรวจ #137 ข้อ 2)
 * ⚠️ ขยายคอลัมน์เองหลังเขียน — ขั้นนี้อยู่หลัง fitColWidths ซึ่งวัดตอนแถวรวมยังว่าง
 *    เลขยาวอย่าง 1234.56789 จะขึ้น ##### ถ้าไม่ขยาย (ผู้ตรวจ #137 ข้อ 1) · ขยายอย่างเดียว ไม่หด · เพดาน FIT_MAX เดียวกัน
 */
export function writeTotalRow(ws, lines, soTotal) {
  const T = BINCARD_TPL;
  const totalRow = T.firstRow + Math.max(lines.length, T.lastRow - T.firstRow + 1);
  ws.getCell('C' + totalRow).value = 'รวม';
  if (soTotal) {
    ws.getCell('N' + totalRow).value = soTotal.pos ? soTotal.short : '-';
    ws.getCell('O' + totalRow).value = soTotal.pos ? soTotal.over : '-';
    if (soTotal.pos) ws.getCell('R' + totalRow).value = `Short / Over รวมทุก PO (${soTotal.pos} ใบ) · ดูราย PO ในโปรแกรม`;
  }
  for (const col of ['C', 'G', 'K', 'N', 'O']) {
    const c = ws.getCell(col + totalRow);
    c.font = { ...(c.font || { name: 'Tahoma', size: 11 }), bold: true };
  }
  /* ⚠️ ฐานต้องเป็นความกว้างที่อยู่บนชีตจริง ไล่ให้ครบ A–S (ผู้ตรวจ #137 รอบ 2)
   * เดิมไล่แค่ Object.keys(soWidths()) ซึ่งไม่มี F–K (ฟอร์มไม่ได้ตั้งความกว้างไว้)
   * ฐานของ G / K จึงตกไปใช้ XL_DEFAULT_W ทั้งที่ fitColWidths เพิ่งขยายตามแถวข้อมูลไปแล้ว
   * แล้วบรรทัดเขียนความกว้างข้างล่างก็ทับของที่ขยายไว้ด้วยค่าที่เล็กกว่า → แถวข้อมูลขึ้น ##### */
  const W = soWidths();
  for (const col of 'ABCDEFGHIJKLMNOPQRS') {
    const w = ws.getColumn(col).width;
    if (w !== undefined) W[col] = w;
  }
  let grew = false;
  for (const col of ['C', 'G', 'K', 'N', 'O', 'R']) {
    const c = ws.getCell(col + totalRow);
    const need = textWidth(c.value, c.font && c.font.size);
    const base = W[col] === undefined ? XL_DEFAULT_W : W[col];
    if (need > base) {
      W[col] = Math.max(base, Math.min(FIT_MAX, Math.ceil(need * 100) / 100));
      ws.getColumn(col).width = W[col];
      grew = true;
    }
  }
  if (grew) ws.pageSetup = { ...(ws.pageSetup || {}), scale: Math.min(SO_SCALE, fitScale(W)) };
  return totalRow;
}

/** ความกว้างคอลัมน์ A–S ของฟอร์มหลังเพิ่ม Short · Over — คอลัมน์ที่ฟอร์มไม่ได้ตั้ง = undefined (Excel ใช้ค่าปริยาย) */
export function soWidths() {
  const W = BINCARD_TPL.widths;
  return { ...W, N: W.M, O: W.M, P: W.N, Q: W.O, R: W.P, S: W.Q };
}

/**
 * ความกว้างที่ข้อความหนึ่งช่องต้องใช้ (หน่วยความกว้างคอลัมน์ของ Excel) — ประมาณจากฟอนต์ Tahoma
 * สระบน/ล่างและวรรณยุกต์ไทยซ้อนอยู่บนตัวอักษร ไม่กินที่ในแนวนอน จึงไม่นับ
 * ประมาณเผื่อไว้ (ไม่ต่ำกว่าของจริง) — กว้างเกินมีแค่ช่องว่างเหลือ แคบเกินข้อความถูกตัดหรือขึ้น #####
 * ค่า px ต่อตัวเทียบกับ Tahoma 11pt @96dpi (ผู้ตรวจ #118 วัดจาก advance width จริง)
 *   m/M/W ~12.2 · w ~9.9 · ตัวใหญ่อื่น ≤10.3 · ตัวเลข 8.15 · เว้นวรรค 6.5 · ไทย ~7.2
 * ⚠️ รุ่นแรกคิดตัวละตินทุกตัว 8–9px — ต่ำกว่าจริงมากกับ m · W · เว้นวรรค หมายเหตุภาษาอังกฤษจึงยังล้นช่อง
 */
const THAI_MARK = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;
const CHAR_PX = { m: 12.5, M: 12.5, W: 12.5, w: 10.5, ' ': 6.6,
  '.': 4.5, ',': 4.5, ':': 4.5, ';': 4.5, "'": 4.5, '|': 4.5, '-': 5.5, '/': 5.5, '(': 5.5, ')': 5.5 };
const charPx = ch => CHAR_PX[ch] ?? (/[A-Z]/.test(ch) ? 10.5 : /[a-z0-9]/.test(ch) ? 8.2 : 8);
export function textWidth(v, size = 11) {
  if (v == null || v === '') return 0;
  const s = typeof v === 'number' ? String(Math.round(v * 1e5) / 1e5) : String(v);
  let px = 0;
  for (const ch of s.replace(THAI_MARK, '')) px += charPx(ch);
  return (px * (Number(size) || 11) / 11 + 8) / 7;
}

/**
 * ขยายคอลัมน์ให้พอดีข้อมูล (เจ้าของสั่ง 29 ก.ย. 2026 — "ขยายอย่างเดียว")
 *
 * ความกว้างของฟอร์มเป็นขั้นต่ำ — คอลัมน์ไหนข้อมูลยาวเกินจึงขยาย ไม่หดคอลัมน์ไหนเลย
 * ช่อง Remark ที่ว่างยังต้องกว้างพอให้เขียนมือบนกระดาษที่พิมพ์ออกไป
 * วัดเฉพาะแถวข้อมูลถึงแถวรวม — หัวตารางคงเดิม · คำเตือนใต้แถวรวมเป็นข้อความยาวที่ตั้งใจให้ล้นช่อง
 * เพดาน FIT_MAX กันข้อความยาวผิดปกติช่องเดียวทำให้ทั้งหน้าถูกย่อจนอ่านไม่ออก
 * ⚠️ ทำหลัง addShortOverCols เสมอ (อ่านค่าจากตำแหน่งคอลัมน์ที่เลื่อนแล้ว) · ห้ามแตะ applyTpl / writeCard (หมวด C)
 */
export const FIT_MAX = 60;
const XL_DEFAULT_W = 8.43;
export function fitColWidths(ws, lines) {
  const T = BINCARD_TPL;
  const totalRow = T.firstRow + Math.max(lines.length, T.lastRow - T.firstRow + 1);
  const W = soWidths();
  for (const col of 'BCDEFGHIJKLMNOPQR') {
    let need = 0;
    for (let r = T.firstRow; r <= totalRow; r++) {
      const c = ws.getCell(col + r);
      need = Math.max(need, textWidth(c.value, c.font && c.font.size));
    }
    const base = W[col] === undefined ? XL_DEFAULT_W : W[col];
    if (need > base) {
      // เพดานใช้กับส่วนที่ขยายเท่านั้น — ฟอร์มที่ตั้งกว้างเกิน FIT_MAX ไว้เองต้องไม่ถูกหด (ผู้ตรวจ #118 ข้อ 2)
      W[col] = Math.max(base, Math.min(FIT_MAX, Math.ceil(need * 100) / 100));
      ws.getColumn(col).width = W[col];
    }
  }
  // ทางถอยถ้าตัวอ่านไฟล์ไม่สน fitToWidth — คิด scale จากความกว้างจริงแทนค่าตายตัว ให้ A–S ยังพอดี A4 นอน
  ws.pageSetup = { ...(ws.pageSetup || {}), scale: Math.min(SO_SCALE, fitScale(W)) };
  return W;
}

/** scale สูงสุดที่คอลัมน์ A–S กว้างไม่เกินหน้า A4 นอน (11.69 นิ้ว ลบขอบซ้ายขวา) */
export function fitScale(W) {
  const [mL, mR] = BINCARD_TPL.page.margins;
  const room = (11.69 - mL - mR) * 96;
  const px = [...'ABCDEFGHIJKLMNOPQRS']
    .reduce((s, c) => s + (W[c] === undefined ? XL_DEFAULT_W : W[c]) * 7 + 5, 0);
  return Math.max(10, Math.floor(room / px * 100));
}

/* ═══════════ ใบสั่งซื้อทดแทน FM-PU-02 (เจ้าของเคาะ 2 ต.ค. 2026) ═══════════
 * เลียนหน้าตาฟอร์ม Excel เดิม "ISSUE MATERIAL LOSS FOR SUBCONTRACT" เฉพาะคอลัมน์ที่พิมพ์ออกมา
 * (ฟอร์มเดิมซ่อนคอลัมน์ตามงานหลังสั่งกับราคาไว้ — ตามงานหลังสั่ง: เจ้าของให้ทำทีหลัง)
 * price: '' = ไม่ใส่ราคา · 'hidden' = ราคา/หน่วย + จำนวนเงิน ซ่อนไว้แบบฟอร์มเดิม · 'shown' = เห็นและพิมพ์ด้วย
 *   บรรทัดส่ง l.price (ราคาต่อหน่วย หรือ null = ไม่มีราคา / หน่วยไม่ตรง) · จำนวนเงินเป็นสูตร Q'ty × ราคา (เจ้าของสั่ง 8 พ.ย. 2026)
 * ⚠️ ชื่อบริษัท/ที่อยู่มาจากทะเบียนนิติบุคคลตอนออกใบเสมอ ห้ามเขียนตายตัวในโค้ด (repo สาธารณะ)
 * ใช้แค่ getCell / getColumn / getRow / mergeCells / pageSetup ให้ชีตปลอมในเทสทำงานได้ */
export const BUYPO = { cols: { A: 1.4, B: 7.2, C: 17, D: 17, E: 16, F: 46, G: 12, H: 9, I: 34, J: 15, K: 17 },
                       minRows: 15, docCode: 'FM-PU-02' };
const THIN = { style: 'thin' }, MED = { style: 'medium' };
const F14 = (bold = false) => ({ name: 'Calibri', size: 14, bold });
// ⚠️ ตัวเดียวกับ money2 ใน master/follow.js — ยอดบนจอกับ "รวมเงิน" ในไฟล์ต้องปัดแบบเดียวกัน (ผู้ตรวจ #154 ข้อ 3)
const money2 = x => Math.round(Number((Number(x) || 0).toFixed(6)) * 100) / 100;
export function writeBuyPo(ws, { company = '', address = '', entity = '', docNo = '', date = '',
                                 requestBy = '', groups = [], price = '' } = {}) {
  const priced = price === 'hidden' || price === 'shown';
  const last = price === 'shown' ? 'K' : 'I';      // คอลัมน์ขวาสุดที่พิมพ์
  for (const [c, w] of Object.entries(BUYPO.cols)) {
    if (!priced && (c === 'J' || c === 'K')) continue;
    ws.getColumn(c).width = w;
    if (price === 'hidden' && (c === 'J' || c === 'K')) ws.getColumn(c).hidden = true;
  }
  const cell = (a, v, font, extra = {}) => { const c = ws.getCell(a); if (v !== undefined) c.value = v;
    if (font) c.font = font; Object.assign(c, extra); return c; };
  const center = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const dmy = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d)); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d); };

  // หัวกระดาษ
  ws.mergeCells('B2:E3'); ws.mergeCells('B4:E4'); ws.mergeCells('B5:E5'); ws.mergeCells('F2:H5');
  cell('B2', entity, { name: 'Calibri', size: 16, bold: true }, { alignment: center });
  cell('B4', company, { name: 'Calibri', size: 16, bold: true }, { alignment: center });
  cell('B5', address, { name: 'Calibri', size: 12, bold: true }, { alignment: center });
  cell('F2', 'ใบสั่งซื้อ', { name: 'Calibri', size: 30, bold: true }, { alignment: center });
  [['I2', 'Document Code :  ' + BUYPO.docCode], ['I3', 'เลขที่ใบ :  ' + docNo],
   ['I4', 'วันที่ :  ' + dmy(date)], ['I5', 'Page :  1']].forEach(([a, v]) => cell(a, v, F14(true)));
  ws.mergeCells(`B6:${last}6`);
  cell('B6', 'ISSUE MATERIAL LOSS FOR SUBCONTRACT', { name: 'Arial Narrow', size: 14, bold: true }, { alignment: center });
  const yellow = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
  cell('C7', 'SUB :   ' + entity, F14(true), { alignment: center, fill: yellow });
  cell('I7', 'DATE : ' + dmy(date), F14(true), { alignment: center, fill: yellow });
  for (const r of [2, 3, 4, 5]) ws.getRow(r).height = 27.6;
  ws.getRow(6).height = 32.4; ws.getRow(7).height = 30;

  // หัวตาราง
  const head = ['Item', 'Part NO.', 'Old Po.', "Code mat'l", 'Description', "Q'ty", 'Unit', 'REMARK'];
  const COLS = 'BCDEFGHI';
  head.forEach((h, i) => cell(COLS[i] + '8', h, F14(true),
    { alignment: center, border: { left: THIN, right: THIN, top: MED, bottom: MED } }));
  if (priced) [['J8', 'ราคา/หน่วย'], ['K8', 'จำนวนเงิน']].forEach(([a, h]) => cell(a, h, F14(true),
    { alignment: center, border: { left: THIN, right: THIN, top: MED, bottom: MED } }));
  ws.getRow(8).height = 36;

  // บรรทัด — Item / P/N / PO เขียนเฉพาะบรรทัดแรกของกลุ่มแบบฟอร์มเดิม
  let r = 9, item = 0, lines = 0, total = 0;
  for (const g of groups) {
    item++;
    g.lines.forEach((l, k) => {
      // บรรทัดที่ยกเลิกเรื่องทีหลังยังอยู่ในใบ (ใบที่ส่งไปแล้วมีบรรทัดนั้น) แต่ต้องบอกบนใบว่ายกเลิกแล้ว
      const rem = l.voided ? ['ยกเลิกแล้ว', l.note].filter(Boolean).join(' · ') : (l.note || '');
      const v = [k ? '' : item, k ? '' : g.part_no, k ? '' : g.po, l.code, l.desc || '', l.qty, l.unit, rem];
      v.forEach((x, i) => cell(COLS[i] + r, x === '' ? null : x, F14(i !== 4),
        { alignment: i === 4 || i === 7 ? { vertical: 'middle', horizontal: 'left' } : center,
          border: { left: THIN, right: THIN, top: k ? THIN : MED, bottom: THIN } }));
      if (priced) {
        const p = l.price == null || !isFinite(Number(l.price)) ? null : Number(l.price);
        const box = { left: THIN, right: THIN, top: k ? THIN : MED, bottom: THIN };
        cell('J' + r, p, F14(), { numFmt: '#,##0.00##', alignment: { vertical: 'middle', horizontal: 'right' }, border: box });
        cell('K' + r, p == null ? null : { formula: `G${r}*J${r}`, result: Math.round(p * (Number(l.qty) || 0) * 1e4) / 1e4 },
             F14(), { numFmt: '#,##0.00', alignment: { vertical: 'middle', horizontal: 'right' }, border: box });
        if (p != null) total += p * (Number(l.qty) || 0);
      }
      ws.getRow(r).height = 22.8;
      r++; lines++;
    });
  }
  // บรรทัดว่างให้เขียนมือเพิ่มได้ เหมือนฟอร์มเดิม
  for (; r < 9 + BUYPO.minRows; r++) {
    for (const c of COLS + (priced ? 'JK' : '')) cell(c + r, null, F14(), { border: { left: THIN, right: THIN, top: THIN, bottom: THIN } });
    ws.getRow(r).height = 22.8;
  }

  // ท้ายใบ
  const f1 = r, f2 = r + 1;
  ws.mergeCells(`B${f1}:I${f1}`);
  cell('B' + f1, `รวมซื้อ Mat'l ทั้งสิ้น  ${groups.length}  P/N  ( ${lines} รายการ )`, F14(true),
    { alignment: { vertical: 'middle', horizontal: 'left' }, border: { left: MED, right: MED, top: MED, bottom: MED } });
  ws.mergeCells(`B${f2}:E${f2}`); ws.mergeCells(`F${f2}:${last}${f2}`);
  cell('B' + f2, 'Request By :   ' + requestBy, F14(true), { alignment: { vertical: 'middle' }, border: { left: MED, right: MED, top: MED, bottom: MED } });
  cell('F' + f2, 'Approve :', F14(true), { alignment: { vertical: 'middle' }, border: { left: MED, right: MED, top: MED, bottom: MED } });
  if (priced) {
    const bx = { left: MED, right: MED, top: MED, bottom: MED };
    cell('J' + f1, 'รวมเงิน', F14(true), { alignment: center, border: bx });
    cell('K' + f1, { formula: `SUM(K9:K${f1 - 1})`, result: money2(total) }, F14(true),
         { numFmt: '#,##0.00', alignment: { vertical: 'middle', horizontal: 'right' }, border: bx });
  }
  ws.getRow(f1).height = 30; ws.getRow(f2).height = 40;

  ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0,
    printArea: `A1:${last}${f2}`, printTitlesRow: '8:8',
    margins: { left: 0.2, right: 0.2, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 } };
  return { lines, items: groups.length, lastRow: f2, total: money2(total) };
}
