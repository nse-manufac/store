/**
 * ประกอบร่าง v2
 *
 * ไฟล์นี้มีหน้าที่เดียวคือต่อสายระหว่างที่เก็บข้อมูล ตรรกะ และหน้าจอ
 * ตรรกะจริงอยู่ใน core/ กับ master/ ซึ่งเทสด้วย node ล้วนได้โดยไม่ต้องเปิดเบราว์เซอร์
 * ห้ามย้ายกฎธุรกิจมาไว้ที่นี่ เพราะจะกลายเป็นของที่เทสถูก ๆ ไม่ได้
 */
import * as db from './core/db.js';
import { CATEGORIES, categorize, checkCode, makeMaterial, addedOnFloor,
         searchMaterials, duplicateDescriptions, normCode , codeSuggest, parsePriceFile } from './master/materials.js';
import { parseBomHtml, summarize } from './master/sap-bom.js';
import { makeBomRows, pnSummary, pnsMissingPackMat, unknownCodes,
         importPlan, registryPlan, makeManualRow, manualRowsOf, manualBomPlan,
         bomId, activeBomRowsOf, bomIndex, reqmtOf, versionsOfPn, latestBomRows, latestRowPerCode, writeVersions,
         versionAt, versionDiff, posOfVersions, versionSaved } from './master/bom.js';
import { makeSession, sheetRows, planCount, planSummary, postCount, STATUS,
         parseCountSheet, matchCountRows, missingFromFile } from './core/count.js';
import { lotsOf, suggestLots, traceLot, receiveLot, relot } from './core/lots.js';
// counts() ของสมุดชื่อชนกับ counts ที่เป็นรอบนับของในไฟล์นี้ จึงเรียกใหม่ว่า alive
import { makeEntry, voidEntry, REASONS, KINDS, counts as alive, unknownKinds, round5, logRows, logSheet,
         setExpiry, missingExpiry, missingExpiryCounts, fracTolOf, FRAC_TOL, isFracAdj } from './core/ledger.js';
import { balances, balancesAt, cardRows, oddBalances, receivedOfDoc, poStockOf, poStocks, poMoves, stillToIssue, overIssue, fracSweep, fracTwinsOf, isFracLeft, lastMoveAt, fracCleanAt } from './core/balance.js';
import { localDate, localTime, localDateTime, atFrom, atFromDateTime, todayLocal, rollDay, futureDateErr } from './core/localtime.js';
import { writeBinCard, toCardLines, sheetNameFor, safeFileName, writeBuyPo } from './export/bincard.js';
import { TABLES, dirtyRows, mergeIncoming, settlePushed, chunk, toWire,
         syncPlan, looksLikeOldScript, normKeysAll, missingTables,
         normalizeScriptUrl, syncBadge, syncTick, dirtyTables, sinceBySheet, askPlan,
         ASK_MS, PUSH_DELAY_MS, API_TIMEOUT_MS } from './core/sync.js';
import { versionFromHtml, isStale, filesToBust, NOTICE_ID, noticeDue, noticeCanClose, atScrollEnd } from './core/version.js';
import { parsePoFile, pcReturnIndex, poNoteUpdates, parseKitList, parseKitChem, pickKitSheet, kitFileCheck, kitEntityMismatch, kitsOfPo, kitLinesOfPo, kitPrefill, kitsToKeep, deltaSentOfPo, toggleLineArrived, isChemKit, kitReceivePlan, kitReceiveByPo, kitPoSummary, setPoArrived, nextArrived, kitDocTag, fileNote, kitApplyDoc, kitSaveCheck, kitLineOpen, poHeader, poHeaderIndex, receivedOutsideList, switchedPo, nextShownPo,
         poHistory, searchPos, importPlan as importPlanKit } from './master/po-kit.js';
import { readIncomeBook, pickLatest, conflictsWithinPn, peerOutliers, flaggedKeys,
         makeIncomeRows, summarizeIncome, incomePlan, parseDataSheet } from './master/income-bom.js';
import { bomExpect, pctDiff, checkWeekly, chemPlan, seenBefore } from './master/weekly.js';
import { makeEntity, entityOfPo, resolveEntity, activeCodes, infoOf,
         unknownEntities, poOwnerOf, poVisibleTo, DEFAULT_ENTITY } from './master/entities.js';
import { addMove, applyMoves, movedTo, movePreview, normEnt } from './master/entity-move.js';
import { parseMatFollow, planMatFollow } from './master/matfollow.js';
import { mrpRows, mrpMatch, mrpKeep, mrpLineLabel, mrpNum, mrpNoPoIssues, fillPoDate, MRP_FILTERS, MRP_SEG, MRP_FRESH_DAYS,
         planShipList, planMap, poWeekMap, setPoWeek, stockPnRows, stockPnFocus, pnLineShown, openPoKeep, bpDiffLabel, poIssueCheck, poFixCheck, poOverRows, codePoRows, codePnGroups, poLineOf, isPoolItem, moveTagOf, requesterOf, overIssueIds, recvFixCheck } from './master/mrp.js';
import { migrateAll, statusOf, remainOf, closeFollow,
         listFollow, partNoOf, openFollow, orphanFollow, voidFollow, cancelBuy,
         FOLLOW_SEG, isStopSeg, stopCounts, returnBackProblem, followCounts, partialList, groupByPo, filterPick, followNote, newestDone, stopWhy, stopEvidence, overStopEvidence, overSetEvidence, storyLog, storyBom,
         overAll, overPending, overCutMatch, OVER_MIN, fromOverRow, sendbackEntry, returnOver, returnOverWarn, offsetShorts, pairTwins, splitPairs, storiesOfVoid, storiesOfRecvFix, shortOfPo, shortWhyOf,
         shortAll, shortPending, shortChecker, shortDiffExplainer, fromShortRow, SHORT_MIN,
         cancelShort, cancelShortWarn, skipShort, stoppedShorts, sliceKeep, restartShort, stopWhyProblem,
         cancelOver, cancelOverWarn, skipOver, stoppedOvers, restartOver, cardShortOver, codeShortOver,
         overDrops, overDropCauses, overDropFix, returnOverProblem, DROP_NEW_NOTE, dropToOf, stopRemainOf,
         pendingScraps, fromScrapRow, buyRequest, fromManualBuy, buyFromBom, scrapPoSuggest, orphanBuys, arriveBuy, reopenBuy,
         startKey, startOnce, shortOverTotal, dupFollows, doubleReturns, pairMoves, doubleFixStep, overReturned, returnedOf, doubleFixOf, trimBlockOf, trimFirstOf, trimReturn, excessOf, overSplit, reopenOver, buyUnit,
         buyDocNo, buyDocNos, buyDocPick, buyDocGroups, buyDocRows, stampBuyDoc, buyPrice, buySum,
         bomLeftOf, freshFollow, arriveShort, reopenShort, negAfterVoids, pairedInQty, pcCapLeft } from './master/follow.js';

const { createApp, ref, reactive, computed, watch, nextTick } = Vue;

const APP_VERSION = document.querySelector('meta[name="app-version"]').content;
const SHOW_MAX = 300;
/**
 * แท็บจัดเป็นกลุ่ม เพราะสิบแท็บเรียงยาวเป็นแถวเดียวหาของไม่เจอบนจอโรงงาน
 * จัดตามจังหวะการทำงานจริง ไม่ใช่ตามโครงข้อมูล
 *   งานประจำวัน  สิ่งที่พนักงานเปิดทุกวัน
 *   ข้อมูลตั้งต้น ของที่ตั้งครั้งเดียวแล้วแก้เป็นครั้งคราว
 *   ระบบ         ของเจ้าของ
 */
const GROUPS = [
  { k: 'day',  label: 'งานประจำวัน', tabs: [
    { k: 'home',  label: 'หน้าแรก' },
    { k: 'in',    label: 'รับเข้า' },
    // หน้าจ่ายออกวิธีเก่า: ซ่อนแท็บไว้ก่อน (เจ้าของสั่ง 2 ธ.ค. 2026) — จ่ายผ่านหน้ายอดคงคลังแทน
    // ⚠️ หนี้: โค้ดหน้านี้ (saveOut · overIssue · outOver) ยังอยู่ครบ ปิดใช้งานจริงทีหลัง แล้วแก้ถ้อยคำ A4 ใน INVARIANTS ด้วย
    { k: 'out',   label: 'จ่ายออก', hidden: true },
    { k: 'bal',   label: 'ยอดคงคลัง' },
    { k: 'mrp',   label: 'MRP' },
    { k: 'misc',  label: 'ของเสีย · คืน · ปรับยอด' },
    { k: 'wk',    label: 'รับเข้ารวมรายรอบ' }
  ] },
  { k: 'data', label: 'ข้อมูลตั้งต้น', tabs: [
    { k: 'mat',   label: 'ทะเบียนวัตถุดิบ' },
    { k: 'bom',   label: 'BOM' },
    { k: 'po',    label: 'PO / Kit List' },
    { k: 'count', label: 'นับของ' }
  ] },
  { k: 'follow', label: 'Mat Follow up', tabs: [
    { k: 'fshort', label: 'short รอส่ง' },
    { k: 'fover',  label: 'over รอคืน' },
    { k: 'fbuy',   label: 'ซื้อแมททดแทน' },
    { k: 'fmat',   label: 'นำเข้าใบแจ้งของ Delta' }
  ] },
  // Log รับเข้า / จ่ายออก ทุกรหัสในหน้าเดียว (เจ้าของสั่ง 24–25 ก.ย. 2026) · ตรรกะอยู่ที่ core/ledger.js logRows
  { k: 'log', label: 'Log', tabs: [
    { k: 'lgin',  label: 'รับเข้า' },
    { k: 'lgout', label: 'จ่ายออก' },
    // เติมวันหมดอายุทีหลัง (ใบสองของ #106 · เจ้าของเคาะที่วาง 28 ก.ย. 2026)
    { k: 'lgexp', label: 'รอเติมวันหมดอายุ' }
  ] },
  { k: 'sys',  label: 'ระบบ', tabs: [
    { k: 'sync',  label: 'ตั้งค่า · ซิงค์' }
  ] }
];

const TABS = GROUPS.flatMap(g => g.tabs);

/** สามชนิดที่หน้า misc ดูแล — เรียงตามความถี่ที่ใช้จริง */
const MISC = [
  { k: 'scrap',  what: 'ตัดของที่เสียออกจากคลัง' },
  { k: 'return', what: 'ของที่เบิกไปแล้วเอากลับเข้าคลัง' },
  { k: 'adjust', what: 'นับได้ไม่ตรงสมุด แก้ยอดให้ตรงของจริง' }
];

createApp({
  setup() {
    const ready = ref(false);
    const bootMsg = ref('กำลังเปิดฐานข้อมูล...');
    const bootError = ref('');
    const tab = ref('home');
    const groupOf = k => (GROUPS.find(g => g.tabs.some(t => t.k === k)) || GROUPS[0]).k;
    const openGroup = ref('day');
    watch(tab, k => { openGroup.value = groupOf(k); });
    const entity = ref('');

    const materials = ref([]);
    const entries = ref([]);
    const bom = ref([]);
    const counts = ref([]);

    const q = ref('');
    const fCat = ref('');
    const fState = ref('active');
    const edit = ref(null);

    // ชื่อเครื่อง — ติดไปกับทุกรายการเพื่อให้ไล่ได้ว่าคีย์มาจากเครื่องไหน (INVARIANTS B)
    // สุ่มครั้งเดียวแล้วเก็บไว้ เพราะยังไม่มีหน้าตั้งค่าให้ตั้งชื่อเอง
    const device = ref('');

    const toast = reactive({ show: false, text: '', bad: false });
    let toastTimer = null;
    function flash(text, bad = false) {
      toast.text = text; toast.bad = bad; toast.show = true;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.show = false; }, bad ? 5000 : 2600);
    }
    // ห้ามลงวันอนาคตทุกช่องที่บันทึก (เจ้าของสั่ง 27 พ.ย. 2026) — ไม่บันทึก + ข้อความแดง · ตัวตัดสินอยู่ที่ core/localtime.js
    function futureBlocked(date) {
      const why = futureDateErr(date, todayLocal());
      if (why) flash(why, true);
      return !!why;
    }

    // ── เปิดโปรแกรม ────────────────────────────────────────────────
    (async () => {
      try {
        bootMsg.value = 'กำลังโหลดข้อมูลจากเครื่อง...';
        const data = await db.loadAll();
        // normKeysAll ตรงนี้ซ่อมข้อมูลที่ค้างในเครื่องมาตั้งแต่ก่อนแก้ issue #36 ด้วย
        // แถวพวกนั้นมี updated_at ไม่ขยับ การซิงค์จึงไม่เขียนทับให้
        materials.value = normKeysAll(data.materials || []);
        entries.value = normKeysAll(data.entries || []);
        bom.value = normKeysAll(data.bom || []);
        counts.value = data.counts || [];
        pos.value = normKeysAll(data.pos || []);
        kits.value = normKeysAll(data.kits || []);
        shorts.value = normKeysAll(data.shorts || []);
        entities.value = normKeysAll(data.entities || []);
        poWeeks.value = normKeysAll(data.weeks || []);

        /* ซ่อมแถวงานตามที่เกิดก่อนโครงใหม่ — เติม kind / source / เวลา / นิติบุคคล
         *
         * ⚠️ ต้องอยู่หลัง entities.value เพราะเติมนิติบุคคลได้เฉพาะรหัสที่มีในทะเบียน
         *
         * ⚠️ รันทุกครั้งที่เปิดโปรแกรม ไม่ใช่ครั้งเดียวแล้วปักธงไว้
         *    เพราะแถวที่ดึงมาทีหลังจากเครื่องที่ยังใช้รุ่นเก่าก็ต้องซ่อมด้วย
         *    migrateAll คืนแถวเดิมทั้งตัวเมื่อไม่มีอะไรต้องเติม จึงเขียนลงฐานข้อมูล
         *    เฉพาะแถวที่เปลี่ยนจริง ไม่ติดธง dirty ให้ทั้งกองฟรี ๆ ทุกครั้งที่บูต */
        const fixed = migrateAll(shorts.value, { known: entCodes.value });
        if (fixed.changed.length) {
          shorts.value = fixed.rows;
          await db.put('shorts', fixed.changed);
        }
        entity.value = await db.getMeta('entity', '') || '';
        // ยังไม่มีหน้าตั้งค่า — ตั้งค่าเริ่มต้นไว้ก่อนเพื่อให้หน้าที่ต้องใช้ entity ทำงานได้
        if (!entity.value) {
          entity.value = DEFAULT_ENTITY;
          await db.setMeta('entity', DEFAULT_ENTITY);
        }
        /* กติกาย้ายนิติบุคคล — รันทุกครั้งที่เปิดโปรแกรมเหมือน migrateAll ข้างบน
         * เครื่องที่ปิดอยู่ตอนย้ายจะส่งแถวรหัสเดิมตามขึ้นมาอีกหลายวันให้หลัง
         * ต้องอยู่หลังการอ่าน entity เพราะตัวที่เลือกอยู่ก็ต้องถูกย้ายตามด้วย */
        entMoves.value = await db.getMeta('entity_moves', []) || [];
        await runMoves();
        store.value = await db.getMeta('store', '') || '';
        const cfg = await db.getMeta('sync', null);
        if (cfg) {
          sync.url = cfg.url || ''; sync.token = cfg.token || '';
          sync.auto = cfg.auto !== false;
          sync.since = Object.assign({}, cfg.since || {});
        }
        // รับค่าตั้งค่าจากลิงก์ได้ เช่น  .../v2/#url=...&token=...&entity=TUE-H
        // แจกเป็นบุ๊กมาร์กเดียวแล้วทุกเครื่องเปิดใช้ได้เลย ไม่ต้องเดินไปกรอกทีละเครื่อง
        // ล้าง hash ทิ้งทันทีหลังรับค่า เพื่อไม่ให้รหัสค้างอยู่บนแถบที่อยู่ให้คนเดินผ่านเห็น
        if (location.hash.length > 1) {
          const h = new URLSearchParams(location.hash.slice(1));
          if (h.get('url')) sync.url = h.get('url');
          if (h.get('token')) sync.token = h.get('token');
          if (h.get('entity')) { entity.value = h.get('entity'); await db.setMeta('entity', entity.value); }
          if (h.get('url') || h.get('token')) {
            saveSyncCfg();
            history.replaceState(null, '', location.pathname + location.search);
            fromLink.value = true;
          }
        }
        device.value = await db.getMeta('device', '') || '';
        if (!device.value) {
          device.value = 'PC-' + Math.random().toString(36).slice(2, 6).toUpperCase();
          await db.setMeta('device', device.value);
        }
        // ชื่อผู้บันทึกของหน้า Mat Follow up — ไม่จำไว้ = ต้องพิมพ์ใหม่ทุกรีเฟรช
        // แล้วช่อง "ใครปิดเรื่อง" จะว่างเป็นส่วนใหญ่ (ผู้ตรวจ #67 ทักไว้)
        fsBy.value = await db.getMeta('followBy', '') || '';
        prices.value = await db.getMeta('prices', null);   // ราคาแมท — เก็บในเครื่อง ไม่ซิงค์ (เจ้าของเลือก 1ก)
        Object.assign(fold, await db.getMeta('fold', {}) || {});
        ready.value = true;
        // ประกาศ "มีอะไรใหม่" — ขึ้นครั้งแรกต่อเครื่อง (core/version.js)
        if (noticeDue(await db.getMeta('notice', ''))) openNotice();
      } catch (err) {
        // เปิดฐานข้อมูลไม่ได้ = ทำอะไรไม่ได้เลย ต้องบอกให้ชัดว่าเกิดอะไรและทำยังไงต่อ
        // ห้ามปล่อยหน้าขาวเงียบ ๆ เพราะพนักงานจะไม่รู้ว่าต้องรอหรือต้องเรียกใคร
        bootError.value = 'เปิดฐานข้อมูลในเครื่องไม่ได้: ' + err.message;
        bootMsg.value = bootError.value;
        console.error(err);
      }
    })();

    // อีกแท็บบนเครื่องเดียวกันเขียนข้อมูล ต้องรู้ตัว ไม่งั้นสองแท็บจะเห็นคนละยอด
    db.onChange(async (msg) => {
      try {
        materials.value = normKeysAll(await db.all('materials'));
        entries.value = normKeysAll(await db.all('entries'));
        bom.value = normKeysAll(await db.all('bom'));
        /* เรื่อง short / over ด้วย — แท็บนี้จะได้ไม่โชว์ยอดค้างเก่าหลังอีกแท็บกด "มาแล้ว" (codex ข้อ 3 · ด่านจริงอยู่ที่ fsClose)
         * ⚠️ อ่านเฉพาะเมื่อแจ้งว่า 'shorts' (codex รอบ 2 ข้อ 8) — ทางที่เขียนสมุดแล้วเขียนเรื่องต่อ แจ้งเป็น 'shorts'
         *    (ตารางอื่นยังโหลดทุกครั้งเหมือนเดิม) · ทางใหม่ที่เขียนเรื่องคู่กับสมุด ต้องแจ้ง 'shorts' ไม่ใช่ 'entries' */
        if (msg && msg.what === 'shorts') shorts.value = normKeysAll(await db.all('shorts'));
      } catch { /* อ่านไม่ได้ก็ปล่อยไป รอบหน้าค่อยว่ากัน */ }
    });

    // ── ทะเบียน ────────────────────────────────────────────────────
    const activeCount = computed(() => materials.value.filter(m => m.active !== false).length);
    const needReview = computed(() => materials.value.filter(m => m.needs_review).length);

    const shown = computed(() => {
      let pool = materials.value;
      if (fState.value === 'active') pool = pool.filter(m => m.active !== false);
      else if (fState.value === 'review') pool = pool.filter(m => m.needs_review);
      if (fCat.value) pool = pool.filter(m => m.category === fCat.value);
      return searchMaterials(pool, q.value, { limit: SHOW_MAX, activeOnly: false });
    });

    const dupMap = computed(() => {
      const m = new Map();
      for (const d of duplicateDescriptions(materials.value)) m.set(d.description, d.codes);
      return m;
    });
    const dupOf = desc => {
      const key = String(desc || '').trim().toUpperCase().replace(/\s+/g, ' ');
      return dupMap.value.get(key) || [];
    };

    const codeCheck = computed(() =>
      edit.value ? checkCode(edit.value.material_code) : { level: 'ok', msg: '' });

    function startAdd() {
      edit.value = { _new: true, material_code: q.value.trim(), description: '', unit: '',
                     category: 'OTHER', requires_expiry: false, active: true };
    }
    function startEdit(m) { edit.value = { ...m, _new: false }; }

    // เดาหมวดให้ตอนพิมพ์ชื่อ แต่ไม่ทับถ้าคนเลือกเองแล้ว
    watch(() => edit.value && edit.value.description, d => {
      const e = edit.value;
      if (e && e._new && d && e.category === 'OTHER') e.category = categorize(d);
    });

    async function saveEdit() {
      const e = edit.value;
      if (!e) return;
      const chk = checkCode(e.material_code);
      if (chk.level === 'bad') { flash(chk.msg, true); return; }
      if (e._new && materials.value.some(m => normCode(m.material_code) === normCode(e.material_code))) {
        flash('รหัสนี้มีอยู่ในทะเบียนแล้ว', true); return;
      }
      try {
        // รหัสที่เพิ่มหน้างานติดธงรอตรวจไว้เสมอ ยกเว้นเจ้าของแก้เอง
        // พนักงานเดินต่อได้ทันที เจ้าของมาไล่ดูตอนพักเที่ยง — รูปแบบเดียวกับทีม agent
        const rec = e._new
          ? addedOnFloor({ ...e, needs_review: true }, e._by || 'หน้างาน')
          : makeMaterial(e);
        await db.put('materials', rec);
        const i = materials.value.findIndex(m => m.material_code === rec.material_code);
        if (i >= 0) materials.value.splice(i, 1, rec); else materials.value.push(rec);
        db.announce('materials');
        flash(e._new ? `เพิ่ม ${rec.material_code} แล้ว` : `แก้ ${rec.material_code} แล้ว`);
        edit.value = null;
      } catch (err) { flash(err.message, true); }
    }

    async function approve(m) {
      const rec = { ...m, needs_review: false, updated_at: new Date().toISOString() };
      try {
        await db.put('materials', rec);
        const i = materials.value.findIndex(x => x.material_code === m.material_code);
        materials.value.splice(i, 1, rec);
        db.announce('materials');
        flash(`ยืนยัน ${m.material_code} แล้ว`);
      } catch (err) { flash(err.message, true); }
    }

    // ── BOM ────────────────────────────────────────────────────────
    const bomDocs = ref([]);
    const bomPlan = ref(null);
    const bomBusy = ref(false);
    const dragOver = ref(false);

    const bomSum = computed(() => summarize(bomDocs.value));
    // ⚠️ ตัวเลขสรุปนับเฉพาะบรรทัดที่ยังใช้อยู่ — บรรทัดที่ติดธงลบยังอยู่ใน bom (ผู้ตรวจ #127 ข้อ ค)
    //    ไม่งั้นตัดบรรทัดแพ็กกิ้งออกแล้ว P/N นั้นจะไม่ขึ้นเตือน "ยังไม่มีวัสดุแพ็กกิ้ง"
    const bomLive = computed(() => bom.value.filter(r => !r.deleted));
    // รุ่นล่าสุดของแต่ละ P/N (BOM หลายรุ่น) — ตัวเลขสรุปบนจอนับตัวนี้ ไม่งั้นบรรทัดของรุ่นเก่าเบิ้ล
    const bomLatest = computed(() => latestBomRows(bom.value));
    // หนึ่งแถวต่อ (P/N, รหัส) เอาของรุ่นใหม่สุดที่มีรหัสนั้น — หน้าตั้งทะเบียนกับกล่องรหัสที่ยังไม่มีในทะเบียนใช้ตัวนี้
    // ครบทุกรหัสเหมือนเดิม (รหัสที่มีแต่ในรุ่นเก่ายังต้องมีทะเบียน) แต่ไม่นับซ้ำ และชื่อ/หน่วยเป็นของรุ่นใหม่สุด
    const bomCodeRows = computed(() => latestRowPerCode(bom.value));
    const bomPns = computed(() => pnSummary(bomLive.value));
    const missingPack = computed(() => pnsMissingPackMat(bomLive.value));
    const bomUnknownCodes = computed(() => unknownCodes(bomCodeRows.value, materials.value));
    const bomUnconfirmed = computed(() => bomLatest.value.filter(r => r.uomConfirmed === false).length);

    function readBomFiles(files) {
      const list = [...files].filter(f => /\.html?$/i.test(f.name));
      if (!list.length) { flash('ต้องเป็นไฟล์ .html ที่ออกจาก SAP', true); return; }
      let left = list.length;
      const docs = [];
      list.forEach(f => {
        const fr = new FileReader();
        fr.onload = ev => {
          try { docs.push(parseBomHtml(String(ev.target.result), f.name)); }
          catch (err) { docs.push({ ok: false, fileName: f.name, error: err.message }); }
          if (--left === 0) {
            bomDocs.value = docs;
            bomPlan.value = importPlan(docs, bom.value, { today: todayLocal() });
          }
        };
        fr.onerror = () => { docs.push({ ok: false, fileName: f.name, error: 'อ่านไฟล์ไม่ได้' });
                             if (--left === 0) { bomDocs.value = docs; bomPlan.value = importPlan(docs, bom.value, { today: todayLocal() }); } };
        fr.readAsText(f, 'utf-8');
      });
    }
    const onDropBom = e => { dragOver.value = false; readBomFiles(e.dataTransfer.files); };
    const onPickBom = e => { readBomFiles(e.target.files); e.target.value = ''; };

    async function applyBom() {
      const docs = bomDocs.value.filter(d => d.ok);
      if (!docs.length) return;
      bomBusy.value = true;
      try {
        // เก็บเป็นรุ่นตามวันที่มีผลของไฟล์ (BOM หลายรุ่น · master/bom.js writeVersions) — รุ่นวันเดียวกันถูกแทนทั้งรุ่น
        // รุ่นวันอื่นเก็บไว้ PO ที่เข้ามาก่อนวันนั้นยังใช้สูตรเดิม · ⚠️ ไม่ลบแถวทิ้ง (db.del) เครื่องอื่นจะซิงค์กลับมา
        const pns = new Set(docs.map(d => d.pn));
        const w = writeVersions(bom.value, docs.flatMap(makeBomRows), { today: todayLocal() });
        const rows = w.rows, recs = plain([...w.rows, ...w.removed]);
        await db.put('bom', recs);

        const byId = new Map(recs.map(r => [r.id, r]));
        bom.value = [...bom.value.filter(r => !byId.has(r.id)), ...recs];
        db.announce('bom');
        bomDocs.value = []; bomPlan.value = null;
        flash(`นำเข้า ${rows.length} บรรทัด จาก ${pns.size} P/N แล้ว`);
      } catch (err) { flash(err.message, true); }
      finally { bomBusy.value = false; }
    }

    // ── นำเข้า BOM จากใบเบิกวัตถุดิบ (.xlsx) ────────────────────────
    // ทางเข้าหลักตั้งแต่ ส.ค. 2026 เพราะไฟล์ Indented BOM จาก SAP ไม่อัปเดตแล้ว
    // ชุดล่าสุดลงวันที่ 27 ก.ค. 2026 และ REV ข้างในบางตัวย้อนไปถึงปี 2022
    //
    // ⚠️ ไม่มี SAP ไว้เทียบอีกแล้ว ด่านกันเลขผิดจึงอยู่ในไฟล์นี้ทั้งหมด
    // P/N ที่มีบรรทัดโดนทัก จะไม่ถูกติ๊กไว้ให้ตั้งแต่แรก — คนต้องเปิดดูแล้วติ๊กเอง
    const inc = ref(null);
    const incBusy = ref(false);
    const incDrag = ref(false);
    const incPick = reactive({});          // pn → เอาเข้าไหม
    const incOpen = ref('');               // P/N ที่กางดูรายละเอียดอยู่

    const incPicked = computed(() =>
      inc.value ? inc.value.latest.filter(d => incPick[d.pn]) : []);
    const incPickedLines = computed(() =>
      incPicked.value.reduce((a, d) => a + d.lines.length, 0));

    /** รหัสที่โดนทักของ P/N หนึ่ง — ใช้ทั้งกันติ๊กอัตโนมัติและกางให้ดูรายตัว */
    const incFlagsOf = pn => {
      if (!inc.value) return [];
      return [
        ...inc.value.conf.filter(c => c.pn === pn).map(c => ({
          kind: 'ขัดกันเอง', code: c.code, desc: c.desc, ratio: c.ratio,
          detail: c.values.map(v => `ชีต ${v.sheet} = ${v.usage}`).join(' · ') })),
        ...inc.value.out.filter(o => o.pn === pn).map(o => ({
          kind: 'หลุดค่ากลาง', code: o.code, desc: o.desc, ratio: o.ratio,
          detail: `ใบนี้ = ${o.usage} · P/N อื่นใช้ราว ${o.median}` }))
      ];
    };

    async function readIncomeFile(file) {
      incBusy.value = true;
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const buf = await file.arrayBuffer();
        // cellDates ให้วันที่กลับมาเป็น Date ไม่ใช่ serial — dateOf รับได้ทั้งสองแบบ
        // แต่ Date อ่านง่ายกว่าตอนไล่ดูปัญหา
        const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
        const aoaOf = n => XLSX.utils.sheet_to_json(wb.Sheets[n],
                             { header: 1, defval: null, blankrows: true });

        const sheets = wb.SheetNames.filter(n => n !== 'data').map(n => ({ name: n, aoa: aoaOf(n) }));
        // ชีตที่ไม่ใช่ใบเบิกทิ้งไปเงียบ ๆ ส่วนใบเบิกที่พังต้องโผล่ในรายการเตือน
        const all = readIncomeBook(sheets);
        const docs = all.filter(d => d.ok || !d.notForm);
        if (!docs.length) throw new Error('ไม่เจอใบ Raw material Income ในไฟล์นี้เลย');

        const latest = pickLatest(docs);
        const conf = conflictsWithinPn(docs);
        const out = peerOutliers(latest);
        const flagged = flaggedKeys(conf, out);

        const data = wb.Sheets.data ? parseDataSheet(aoaOf('data')) : null;

        const plan = incomePlan(latest, bom.value, { today: todayLocal() });
        const sameOf = new Map(plan.map(p => [p.pn, p.same]));
        for (const k of Object.keys(incPick)) delete incPick[k];
        for (const d of latest) {
          // ใบที่มีบรรทัดโดนทัก ไม่ติ๊กให้ — ให้คนเปิดดูก่อน
          // ใบที่เหมือนรุ่นเดิม ไม่ติ๊กให้ — ไม่งั้นทุกสัปดาห์ได้รุ่นใหม่ทุก P/N (เจ้าของสั่ง 30 พ.ย. 2026 · ติ๊กเองได้)
          incPick[d.pn] = !d.lines.some(l => flagged.has(d.pn + '|' + l.code)) && !sameOf.get(d.pn);
        }
        incOpen.value = '';
        inc.value = {
          fileName: file.name, docs, latest, conf, out, flagged, data,
          sum: summarizeIncome(docs, latest, conf, out),
          plan
        };
      } catch (err) {
        flash('อ่านไฟล์ไม่สำเร็จ: ' + err.message, true);
        inc.value = null;
      } finally { incBusy.value = false; }
    }
    const onDropInc = e => { incDrag.value = false;
      if (e.dataTransfer.files[0]) readIncomeFile(e.dataTransfer.files[0]); };
    const onPickInc = e => { if (e.target.files[0]) readIncomeFile(e.target.files[0]); e.target.value = ''; };

    const incPickAll = v => { for (const d of inc.value.latest) incPick[d.pn] = v; };

    async function applyIncome() {
      const picked = incPicked.value;
      if (!picked.length) { flash('ยังไม่ได้ติ๊ก P/N ไหนเลย', true); return; }
      incBusy.value = true;
      try {
        // เก็บเป็นรุ่นตามวันที่ของใบเบิก แบบเดียวกับทางเข้า SAP (writeVersions) — รุ่นวันเดียวกันถูกแทนทั้งรุ่น
        const pns = new Set(picked.map(d => d.pn));
        const w = writeVersions(bom.value, picked.flatMap(d => makeIncomeRows(d)), { today: todayLocal() });
        const rows = w.rows, recs = plain([...w.rows, ...w.removed]);
        await db.put('bom', recs);
        const byId = new Map(recs.map(r => [r.id, r]));
        bom.value = [...bom.value.filter(r => !byId.has(r.id)), ...recs];
        db.announce('bom');
        inc.value = null;
        flash(`นำเข้า ${rows.length} บรรทัด จาก ${pns.size} P/N แล้ว`);
      } catch (err) { flash(err.message, true); }
      finally { incBusy.value = false; }
    }

    /**
     * ทะเบียนวัตถุดิบจากชีต data
     *
     * ── ทำไมต้องมีสองปุ่ม ────────────────────────────────────────
     * ชีตนี้มีเกือบแปดพันรหัส ซึ่งเป็นจำนวนเดียวกับที่ทำให้ v1 พัง
     * ไม่ใช่เพราะเก็บไม่ไหว (IndexedDB เก็บได้สบาย) แต่เพราะช่องค้นหาจะกลายเป็นกองฟาง
     * ค่าตั้งต้นจึงเป็น "เฉพาะที่ BOM ใช้จริง" ส่วนทั้งก้อนต้องตั้งใจกดเอง
     */
    const incRegUsed = computed(() => {
      if (!inc.value || !inc.value.data || !inc.value.data.ok) return [];
      const have = new Set(materials.value.map(m => normCode(m.material_code)));
      const used = new Set(bom.value.map(r => normCode(r.code)));
      for (const d of incPicked.value) for (const l of d.lines) used.add(normCode(l.code));
      return inc.value.data.items.filter(i => used.has(normCode(i.code)) && !have.has(normCode(i.code)));
    });
    const incRegAll = computed(() => {
      if (!inc.value || !inc.value.data || !inc.value.data.ok) return [];
      const have = new Set(materials.value.map(m => normCode(m.material_code)));
      return inc.value.data.items.filter(i => !have.has(normCode(i.code)));
    });

    async function applyIncomeRegistry(scope) {
      const list = scope === 'all' ? incRegAll.value : incRegUsed.value;
      if (!list.length) { flash('ไม่มีรหัสใหม่ให้เพิ่ม', true); return; }
      if (scope === 'all' && !confirm(
            `กำลังจะเพิ่ม ${list.length.toLocaleString()} รหัสเข้าทะเบียนทั้งก้อน\n\n` +
            'ส่วนใหญ่เป็นของที่ไม่ได้ใช้ในสายการผลิตตอนนี้ และจะไปโผล่ในช่องค้นหาทุกครั้งที่คีย์\n' +
            'ปกติควรใช้ปุ่ม "เฉพาะที่สูตรใช้จริง" แทน\n\nยืนยันว่าจะเพิ่มทั้งหมด?')) return;
      incBusy.value = true;
      try {
        // หน่วยที่แปลงไม่ได้ปล่อยว่างไว้ ไม่เดา — ธงรอตรวจจะพาคนมาเติมเอง
        const recs = plain(list.map(i => makeMaterial({
          material_code: i.code, description: i.desc, unit: i.unit,
          active: true, needs_review: true, source: 'ใบเบิก',
          note: 'ตั้งจากชีต data ของใบเบิกวัตถุดิบ' + (i.note ? ' · ' + i.note : '')
        })));
        // ใส่ลงเครื่องกับขึ้นจอเป็นอ็อบเจกต์ตัวเดียวกัน — db.put ติดธง dirty บนตัวที่ส่งเข้าไป
        // ถ้าใส่สำเนา ตัวบนจอไม่มีธง แล้วไม่ถูกส่งขึ้นจนกว่าจะรีเฟรช (ตรวจทั้งโปรแกรม 14 พ.ย. 2026 ข้อ 2)
        await db.put('materials', recs);
        materials.value.push(...recs);
        db.announce('materials');
        flash(`เพิ่ม ${recs.length.toLocaleString()} รหัสเข้าทะเบียนแล้ว — ติดธงรอตรวจไว้ทุกตัว`);
      } catch (err) { flash(err.message, true); }
      finally { incBusy.value = false; }
    }

    // ── แก้ BOM ด้วยมือ ────────────────────────────────────────────
    // ไฟล์ SAP ไม่ได้มาทุกครั้งที่สูตรเปลี่ยน บางทีแก้ปากเปล่าหน้างานก่อนแล้วเอกสารตามมาทีหลัง
    // ถ้าแก้เองไม่ได้ ช่วงนั้นจะคีย์รับเข้าโดยไม่มียอดตามสูตรให้เทียบเลย
    const bomPn = ref('');            // P/N ที่กางดูอยู่
    const bomEdit = ref(null);
    const bomBy = ref('');

    // BOM หลายรุ่น — เลือกดู/แก้ทีละรุ่น · bomVer = วันที่มีผลของรุ่นที่เลือก (null = ยังไม่เลือก → รุ่นล่าสุด)
    // ⚠️ ห้ามใช้ '' เป็นสัญลักษณ์ "รุ่นล่าสุด" — '' เป็นวันที่มีผลจริงของรุ่นได้ (ใบเบิกที่อ่านวันที่ไม่เจอ
    //    ตั้ง valid_from: '' ที่ income-bom.js) แล้วค่าเริ่มต้นจะไปเปิดรุ่นเก่าสุดให้แก้ (ผู้ตรวจ #219 รอบ 1 ข้อ 1)
    const bomVer = ref(null);
    const bomVers = computed(() => bomPn.value ? versionsOfPn(bom.value, bomPn.value) : []);
    const bomVerSel = computed(() => (bomVer.value !== null && bomVers.value.find(v => v.from === bomVer.value))
      || bomVers.value[bomVers.value.length - 1] || null);
    const bomRowsOfPn = computed(() => (bomVerSel.value ? [...bomVerSel.value.rows] : [])
      .sort((a, b) => String(a.code).localeCompare(String(b.code))));
    // หลักฐานบนการ์ดสูตร (ตรรกะอยู่ที่ master/bom.js) — ต่างจากรุ่นก่อนตรงไหน · PO ไหนใช้รุ่นนี้ · บันทึกเมื่อไหร่ จากไหน
    const bomVerDiff = computed(() => {
      const vs = bomVers.value, i = vs.indexOf(bomVerSel.value);
      return { ...versionDiff(i > 0 ? vs[i - 1] : null, bomVerSel.value), prev: i > 0 ? vs[i - 1] : null };
    });
    const bomDiffOf = r => bomVerDiff.value.rows.get(normCode(r.code)) || null;
    // poIdx / posVisible ประกาศไว้ข้างล่าง — computed คิดตอนวาดจอ (หลัง setup จบ) จึงใช้ได้
    const bomVerPos = computed(() => {
      if (!bomPn.value) return new Map();
      const idx = poIdx.value, seen = new Set(), list = [];
      for (const p of posVisible.value) {
        const po = String(p.po == null ? '' : p.po).trim();
        if (!po || seen.has(po)) continue;
        seen.add(po);
        const h = idx(po);
        if (h && String(h.pn) === String(bomPn.value)) list.push({ po, since: h.since });
      }
      return posOfVersions(bomVers.value, list);
    });
    const bomPosOf = v => (v && bomVerPos.value.get(v.from)) || [];
    // รายชื่อ PO ไว้ในบับเบิลตอนชี้ปุ่มรุ่น (เจ้าของ 29 พ.ย. 2026 — ใส่ในกล่องแล้วยาวเกิน ไม่มีใครอ่าน)
    const bomPosTip = v => {
      const l = bomPosOf(v);
      return l.length ? 'PO ที่ใช้รุ่นนี้ ' + l.length + ' ใบ (วันแรกที่เข้ามา)\n'
        + l.slice(0, 20).map(p => p.po + '  ' + (p.since || '—')).join('\n') + (l.length > 20 ? '\n… อีก ' + (l.length - 20) + ' ใบ' : '')
        : 'ยังไม่มี PO ที่ใช้รุ่นนี้';
    };
    const bomVerNow = computed(() => versionAt(bomVers.value, todayLocal()));
    const bomVerSaved = computed(() => versionSaved(bomVerSel.value));

    function openBomPn(pn) { bomPn.value = String(pn); bomVer.value = null; bomEdit.value = null; }
    function startBomRow(r) {
      // from = รุ่นที่เปิดดูอยู่ — แก้/เพิ่มบรรทัดลงรุ่นนี้ ไม่สร้างรุ่นใหม่ (makeManualRow)
      const from = bomVerSel.value ? bomVerSel.value.from : todayLocal();
      bomEdit.value = r
        ? { ...r, from, _new: false }
        : { pn: bomPn.value, from, code: '', desc: '', usage: null, unit: '', note: '', _new: true };
    }
    // เลือกรหัสจากช่องค้นหาร่วม แล้วเติมชื่อกับหน่วยจากทะเบียนให้เลย
    function onBomCode() {
      const e = bomEdit.value;
      if (!e) return;
      const m = matOf(e.code);
      if (m) { if (!e.desc) e.desc = m.description; if (!e.unit) e.unit = m.unit; }
    }

    async function saveBomRow() {
      const e = bomEdit.value;
      if (!e) return;
      try {
        const rec = makeManualRow({ ...e, by: bomBy.value || 'หน้างาน' }, bom.value);
        await db.put('bom', rec);
        const i = bom.value.findIndex(r => r.id === rec.id);
        if (i >= 0) bom.value.splice(i, 1, rec); else bom.value.push(rec);
        db.announce('bom');
        flash(`บันทึกสูตร ${rec.pn} · ${rec.code} แล้ว`);
        bomEdit.value = null;
      } catch (err) { flash(err.message, true); }
    }

    /**
     * ลบบรรทัดสูตร — ติดธง deleted ไม่ใช่ลบทิ้งจากเครื่อง
     * ถ้าลบจริง เครื่องอื่นที่ยังมีแถวนั้นอยู่จะซิงค์มันกลับมาให้ใหม่รอบหน้า
     */
    async function deleteBomRow(r) {
      if (!confirm(`ลบ ${r.code} ออกจากสูตรของ ${r.pn} ไหม`)) return;
      const rec = { ...plain(r), deleted: true, imported_at: new Date().toISOString() };
      await db.put('bom', rec);
      const i = bom.value.findIndex(x => x.id === r.id);
      bom.value.splice(i, 1, rec);
      db.announce('bom');
      flash('ลบแล้ว');
    }

    // ── ตั้ง BOM ทั้งใบจาก hard copy (เจ้าของสั่ง 10 ต.ค. 2026 · ตรรกะอยู่ที่ master/bom.js) ──
    const nbLine = () => ({ code: '', desc: '', qty: null, unit: '', note: '' });
    const nb = reactive({ open: false, pn: '', rev: '', valid_from: '', mode: 'unit', order: null,
                          note: '', lines: [], busy: false });
    function openNewBom(pn = '', loadCurrent = false) {
      Object.assign(nb, { open: true, pn: String(pn || ''), rev: '', valid_from: todayLocal(), mode: 'unit',
                          order: null, note: '', lines: [nbLine(), nbLine(), nbLine()], busy: false });
      if (loadCurrent) nbLoadCurrent();
      nextTick(() => { const el = document.querySelector('[data-nb-pn]'); if (el) el.focus(); });
    }
    /** REV ใหม่ที่เปลี่ยนไม่กี่บรรทัด — โหลดสูตรเดิมมาแก้ แทนที่จะคีย์ใหม่หมด */
    function nbLoadCurrent() {
      const cur = activeBomRowsOf(bom.value, nb.pn)
        .sort((a, b) => String(a.code).localeCompare(String(b.code)));
      if (!cur.length) { flash('P/N นี้ยังไม่มีสูตรในเครื่อง', true); return; }
      nb.mode = 'unit'; nb.rev = cur[0].rev || '';
      nb.lines = [...cur.map(r => ({ code: r.code, desc: r.desc, qty: r.usage, unit: r.unit, note: '' })), nbLine()];
      nb.lines.forEach(nbFill);   // บรรทัดเดิมที่ไม่มีชื่อ เติมจากทะเบียนให้
    }
    function nbFill(l) {
      const m = matOf(l.code);
      if (m) { if (!l.desc) l.desc = m.description; if (!l.unit) l.unit = m.unit; }
    }
    // Enter ที่แถวไหนก็ลงไปช่องรหัสของแถวถัดไป · แถวสุดท้ายเพิ่มแถวให้ (คีย์รัวด้วยคีย์บอร์ดได้ G2)
    function nbNext(i) {
      nbSug.i = -1;
      if (i >= nb.lines.length - 1) nb.lines.push(nbLine());
      nextTick(() => { const el = document.querySelector(`[data-nb-code="${i + 1}"]`); if (el) el.focus(); });
    }
    const nbHasCur = computed(() => !!nb.pn && activeBomRowsOf(bom.value, nb.pn).length > 0);
    const nbPlan = computed(() => nb.open
      ? manualBomPlan({ ...nb, by: bomBy.value }, bom.value, { materials: materials.value, today: todayLocal() }) : null);
    // ช่องรหัส: พิมพ์บางส่วนแล้วมีตัวเลือกให้ (master/materials.js codeSuggest) · ลูกศรเลื่อน · Enter เลือกแล้วไปช่องจำนวน
    const nbSug = reactive({ i: -1, k: 0 });
    const nbSugList = computed(() => {
      const l = nb.lines[nbSug.i];
      return l && String(l.code || '').length >= 3 ? codeSuggest(materials.value, l.code).items : [];
    });
    // ทะเบียนของแต่ละแถว คิดครั้งเดียวจากดัชนี — matOf ไล่ทั้งทะเบียน 12,000 กว่ารหัสทุกครั้งที่จอวาด
    const nbMats = computed(() => nb.lines.map(l => (l.code ? matIndex.value.get(normCode(l.code)) : null) || null));
    // ชื่อ/หน่วยที่เติมไว้เป็นของรหัสเดิม ห้ามติดไปกับรหัสใหม่ที่ยังไม่มีในทะเบียน
    // (ไม่ล้าง = ด่าน "ไม่มีหน่วย" ถูกข้าม แล้วสูตรกับทะเบียนได้ชื่อ/หน่วยผิดเงียบ ๆ · ผู้ตรวจ #127 รอบ 3)
    function nbTyping(i) {
      const l = nb.lines[i];
      if (l) { l.desc = ''; l.unit = ''; }
      nbSug.i = i; nbSug.k = 0;
    }
    function nbMove(d) { const n = nbSugList.value.length; if (n) nbSug.k = (nbSug.k + d + n) % n; }
    function nbFocusQty(i) {
      nextTick(() => { const el = document.querySelector(`[data-nb-qty="${i}"]`); if (el) el.focus(); });
    }
    function nbChoose(i, m) {
      const l = nb.lines[i];
      if (!l) return;
      const r = m ? { code: normCode(m.material_code) } : codeSuggest(materials.value, l.code);
      // ตัวเลือกต้องเป็นของแถวนี้ — คลิกไปช่องแถวอื่นแล้วกด Enter เร็ว ๆ ก่อนตัวเลือกเดิมปิด (ผู้ตรวจ #127 รอบ 2 ข้อ 3)
      if (!m && !r.code && nbSug.i === i && nbSugList.value.length) r.code = normCode(nbSugList.value[nbSug.k].material_code);
      if (r.code) { l.code = r.code; l.desc = ''; l.unit = ''; nbFill(l); }
      nbSug.i = -1;
      nbFocusQty(i);
    }
    function nbBlur(i) { setTimeout(() => { if (nbSug.i === i) nbSug.i = -1; }, 150); }
    function nbRemove(i) { nb.lines.splice(i, 1); nbSug.i = -1; }   // ไม่งั้นตัวเลือกไปค้างใต้แถวที่เลื่อนขึ้นมาแทน
    // แถวของทำเอง (28) — ช่องชื่อบอกว่าใส่ในสูตรไม่ได้ ไม่ชวนให้คีย์หน่วย (ผู้ตรวจ #127 รอบ 2 ข้อ 2)
    const nbInHouse = computed(() => new Set(((nbPlan.value && nbPlan.value.errors) || [])
      .filter(e => e.kind === 'inhouse').map(e => e.i)));
    async function nbSave() {
      const p = nbPlan.value;
      if (!p || !p.ok || nb.busy) return;
      if (!p.isNew && !confirm((p.replacing
            ? `แทนรุ่นวันที่ ${p.from} ของ ${nb.pn} (เดิม ${p.replacing} บรรทัด → ใหม่ ${p.rows.length} บรรทัด)`
            : `บันทึกเป็นรุ่นใหม่ของ ${nb.pn} — ${p.rows.length} บรรทัด`)
          + `\n\nใช้กับ PO ที่เข้ามาครั้งแรกตั้งแต่ ${p.from}` + (p.to ? ` ถึงก่อน ${p.to}` : ' เป็นต้นไป')
          + `\nเทียบกับรุ่นตั้งแต่ ${p.basis || '(ไม่มีวันที่)'}: เพิ่ม ${p.diff.added.length} · เปลี่ยนยอด ${p.diff.changed.length} · ตัดออก ${p.diff.removed.length}`)) return;
      nb.busy = true;
      try {
        const recs = plain([...p.rows, ...p.removed]);
        await db.put('bom', recs);
        const byId = new Map(recs.map(r => [r.id, r]));
        bom.value = [...bom.value.filter(r => !byId.has(r.id)), ...recs];
        db.announce('bom');
        flash(`บันทึกสูตร ${nb.pn} แล้ว — ${p.rows.length} บรรทัด`);
        const pn = nb.pn, from = p.from; nb.open = false; openBomPn(pn); bomVer.value = from;
      } catch (err) { flash(err.message, true); }
      finally { nb.busy = false; }
    }

    /** บรรทัดที่แก้มือไว้ และกำลังจะถูกไฟล์ที่ลากมาทับ */
    /**
     * บรรทัดที่แก้มือไว้ แล้วกำลังจะโดนทับ
     *
     * ⚠️ ต้องดูทั้งสองทางเข้า ไม่ใช่แค่ทาง SAP
     * ทั้งคู่แทนรุ่นวันเดียวกันทั้งรุ่น (BOM หลายรุ่น · เดิมแทนที่ทั้ง P/N) จึงกลืนบรรทัดที่แก้มือได้เหมือนกัน
     * และตั้งแต่ ส.ค. 2026 ทางที่ใช้จริงคือทางใบเบิก ถ้าเช็คแค่ทาง SAP
     * คำเตือนนี้จะไม่เคยขึ้นอีกเลย ทั้งที่ของหายจริงทุกครั้งที่นำเข้า
     */
    const bomManualHit = computed(() => {
      // นำเข้าแทนเฉพาะรุ่นวันเดียวกัน (BOM หลายรุ่น) — บรรทัดแก้มือในรุ่นวันอื่นไม่โดน
      const today = todayLocal();
      const pns = [
        ...bomDocs.value.filter(d => d.ok).map(d => ({ pn: d.pn, from: d.valid || today })),
        ...incPicked.value.map(d => ({ pn: d.pn, from: d.date || today }))
      ];
      return pns.length ? manualRowsOf(bom.value, pns) : [];
    });

    // ── ตั้งทะเบียนจาก BOM ─────────────────────────────────────────
    // BOM ที่ Delta ให้มามีครบสามอย่างที่ทะเบียนต้องใช้ คือ รหัส ชื่อ หน่วย
    // จึงใช้ตั้งต้นทะเบียนได้เลย และได้เฉพาะของที่ใช้ผลิตจริง
    const regPlan = computed(() => registryPlan(bomCodeRows.value, materials.value));
    const regDraft = ref(null);      // ตารางที่กำลังตรวจก่อนกดสร้าง
    const regBusy = ref(false);

    function openRegPlan() {
      // ก๊อปออกมาเป็นชุดแก้ได้ ยังไม่แตะทะเบียนจริงจนกว่าจะกดสร้าง
      regDraft.value = regPlan.value.rows.map(r => ({ ...r, take: true }));
    }
    const regTake = computed(() => (regDraft.value || []).filter(r => r.take));

    async function applyRegPlan() {
      const rows = regTake.value;
      if (!rows.length) { flash('ยังไม่ได้เลือกรายการไหนเลย', true); return; }
      regBusy.value = true;
      try {
        // ติดธงรอตรวจทุกตัว เพราะ BOM บอกวันหมดอายุไม่ได้ และหมวดเป็นแค่การเดาจากชื่อ
        // พนักงานเดินต่อได้ทันที เจ้าของมาไล่ยืนยันทีเดียว — รูปแบบเดียวกับรหัสที่เพิ่มหน้างาน
        const recs = rows.map(r => makeMaterial({
          material_code: r.code, description: r.desc, unit: r.unit, category: r.category,
          active: true, needs_review: true, source: 'sap',
          note: 'ตั้งจาก BOM · ใช้ใน ' + r.pns.slice(0, 3).join(' ')
              + (r.nPn > 3 ? ` และอีก ${r.nPn - 3} P/N` : '')
        }));
        await db.put('materials', recs);
        materials.value.push(...recs);
        db.announce('materials');
        flash(`เพิ่ม ${recs.length} รหัสเข้าทะเบียนแล้ว — ติดธงรอตรวจไว้ทุกตัว`);
        regDraft.value = null;
        tab.value = 'mat';
        fState.value = 'review';
      } catch (err) { flash(err.message, true); }
      finally { regBusy.value = false; }
    }

    // ── นับของ ─────────────────────────────────────────────────────
    const cs = ref(null);                       // รอบนับที่เปิดอยู่
    const csBusy = ref(false);
    const csRefText = ref('');
    const csNew = reactive({ name: '', person: '', category: '', scope: '' });

    const countHistory = computed(() =>
      [...counts.value].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 12));

    const csPreview = computed(() =>
      sheetRows(materials.value, { scope: csNew.scope, category: csNew.category }).length);

    const csRows = computed(() =>
      cs.value ? sheetRows(materials.value, { scope: cs.value.scope, category: cs.value.category }) : []);

    const csFilled = computed(() => {
      if (!cs.value) return 0;
      return Object.values(cs.value.counted || {})
        .filter(v => v && v.qty !== null && v.qty !== undefined && v.qty !== '').length;
    });

    /** ยอดอ้างอิงจากระบบเดิม — วางเป็นข้อความ ไม่เข้าสมุด ใช้เทียบอย่างเดียว */
    const csRef = computed(() => {
      const m = new Map();
      for (const line of String(csRefText.value).split('\n')) {
        const t = line.trim();
        if (!t) continue;
        const p = t.split(/[\s,\t]+/);
        if (p.length < 2) continue;
        const v = Number(p[p.length - 1]);
        if (isFinite(v)) m.set(String(p[0]).trim().toUpperCase(), v);
      }
      return m;
    });

    const codesWithHistory = computed(() => {
      const s = new Set();
      for (const e of entries.value) if (e.entity === entity.value) s.add(String(e.material_code));
      return s;
    });
    const bookBalances = computed(() =>
      entity.value ? balances(entries.value, entity.value) : new Map());

    /* รอบที่ระบุเวลานับ (นำเข้าไฟล์ Delta) เทียบกับยอด ณ เวลานับ ไม่ใช่ยอดตอนนี้ (เจ้าของสั่ง 17 ต.ค. 2026)
     * ระหว่าง Delta นับยังมีของเข้าออก — เทียบยอดตอนนี้ = ของที่เข้าออกหลังนับถูกปรับทิ้ง */
    const csAtBook = computed(() => (cs.value && cs.value.count_at)
      ? balancesAt(entries.value, cs.value.entity, cs.value.count_at) : null);
    const csAtHistory = computed(() => {
      if (!cs.value || !cs.value.count_at) return null;
      const s = new Set();
      for (const e of entries.value) {
        if (e.entity === cs.value.entity && String(e.at || '') <= cs.value.count_at) s.add(String(e.material_code));
      }
      return s;
    });
    const csPlanRows = computed(() => cs.value
      ? planCount(cs.value, { balances: csAtBook.value || bookBalances.value,
                              codesWithHistory: csAtHistory.value || codesWithHistory.value,
                              reference: csRef.value.size ? csRef.value : null })
      : []);

    /* ── นำเข้ายอดนับจากไฟล์ Excel ของ Delta (เจ้าของสั่ง 17 ต.ค. 2026) ── ตรรกะอยู่ที่ core/count.js
     * ไฟล์ → ยอดนับในรอบนี้ แล้วใช้ "จะลงบัญชีแบบนี้ → ลงบัญชี" ตัวเดิม · ระหว่างนั้นแก้มือได้
     * ⚠️ นิติบุคคล = ของรอบนับ (cs.entity) — ไฟล์ไม่มีคอลัมน์นิติบุคคล Delta แยกไฟล์ให้ (A3)
     * ⚠️ รหัสที่ระบบมีของแต่ไม่อยู่ในไฟล์ ไม่แตะเอง — คนติ๊กว่าตัวไหนนับเป็น 0 (เจ้าของเลือก) */
    // source = ใช้ยอดจากคอลัมน์ไหนในฟอร์ม WIP — QTY ตามที่โรงงานแจ้ง · Vendor Stk เป็นทางสำรอง (เจ้าของสั่ง 18 ต.ค. 2026)
    const CI_NOMATCH = 'ไม่มีรหัสในไฟล์ที่ตรงกับทะเบียนเลย — ตรวจว่าเลือกชีตถูก · ดูกล่องข้างล่างว่าทำไม';
    const ci = reactive({ open: false, file: '', sheets: [], sheet: '', date: '', time: '', tick: {}, busy: false, source: 'qty' });
    function ciOpen() {
      Object.assign(ci, { open: true, file: '', sheets: [], sheet: '', date: todayLocal(), time: '', tick: {}, source: 'qty' });
    }
    async function ciFile(ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      ci.busy = true;
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
        ci.sheets = wb.SheetNames.map(n => ({ name: n,
          aoa: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, blankrows: true }) }));
        ci.file = file.name;
        // ฟอร์มใหม่ยอดอยู่ชีต WIP · ฟอร์มเดิม (WK 40) อยู่ชีตสุดท้าย
        ci.sheet = wb.SheetNames.find(n => n.trim().toUpperCase() === 'WIP') || wb.SheetNames[wb.SheetNames.length - 1] || '';
        ci.tick = {};
      } catch (err) { flash('อ่านไฟล์ไม่ได้: ' + err.message, true); }
      finally { ci.busy = false; ev.target.value = ''; }
    }
    const ciAt = computed(() => atFromDateTime(ci.date, ci.time));
    const ciPlan = computed(() => {
      if (!cs.value || !ci.sheet) return null;
      const sh = ci.sheets.find(s => s.name === ci.sheet);
      if (!sh) return null;
      const known = new Set(materials.value.map(m => normCode(m.material_code)));
      // ฟอร์ม WIP มีหลายนิติบุคคลในไฟล์เดียว — รับเฉพาะแถวของนิติบุคคลของรอบนับ (A3)
      // ส่งทะเบียนเข้าไปด้วย เพื่อให้รหัสที่ไฟล์เขียนสองแบบถูกตรวจเป็นรหัสเดียว (ไม่งั้นด่านรายรหัสถูกข้าม)
      const raw = parseCountSheet(sh.aoa, { entity: cs.value.entity, entityOf: entityOfPo, source: ci.source, known });
      // Vendor Stk เป็นยอดคงเหลือ — รหัสเดียวกันที่ไฟล์เขียนสองแบบห้ามบวกรวมตอนจับคู่ (QTY บวกเหมือนเดิม)
      const match = matchCountRows(raw.rows, known, { sum: raw.source !== 'stk' });
      const { matched, unknown } = match;
      // ที่ชนกันแล้วไม่ลง ไปรวมกล่องเดียวกับ "อยู่ในไฟล์แต่ไม่ลง" บนจอ
      const parsed = match.held.length ? { ...raw, held: [...raw.held, ...match.held] } : raw;
      const book = ciAt.value ? balancesAt(entries.value, cs.value.entity, ciAt.value) : null;
      const missing = book ? missingFromFile(book, match, parsed) : [];
      const diff = book ? matched.filter(m => round5(m.qty) !== round5(book.get(m.code) || 0)).length : 0;
      return { parsed, matched, unknown, missing, diff, padded: matched.filter(m => m.padded) };
    });
    const ciErr = computed(() => {
      if (!ci.sheet) return '';
      // ชีตผิดบอกก่อน — ไม่ให้คนใส่วัน/เวลาเสร็จแล้วค่อยรู้ (ผู้ตรวจ #138 ข้อสังเกต 4)
      if (ciPlan.value && ciPlan.value.parsed.header < 0) return ciPlan.value.parsed.errors[0].why;
      if (ciPlan.value && ciPlan.value.parsed.layout === 'wip'
          && !ciPlan.value.parsed.entities.some(e => e.entity === cs.value.entity))
        return `ไฟล์นี้ไม่มีแถวของนิติบุคคล ${cs.value.entity} — ตรวจว่าเปิดรอบนับถูกนิติบุคคล`;
      if (!ci.date || !ci.time) return 'ใส่วันที่และเวลาที่ Delta นับ — ใช้คิดยอดในระบบ ณ ตอนนั้น';
      if (!ciAt.value) return 'วันที่หรือเวลาไม่ถูกต้อง';
      if (ciAt.value > new Date().toISOString()) return 'เวลาที่นับต้องไม่อยู่ในอนาคต';
      if (ciPlan.value && !ciPlan.value.matched.length) return CI_NOMATCH;
      return '';
    });
    // ข้อความนี้ยังโชว์สรุป (กล่องไม่มีในทะเบียน · อยู่ในไฟล์แต่ไม่ลง) ให้เห็นว่าทำไม — แต่ไม่มีปุ่มใส่ยอด
    const ciNoMatch = computed(() => ciErr.value === CI_NOMATCH);
    const ciTicked = computed(() => ciPlan.value ? ciPlan.value.missing.filter(m => ci.tick[m.code]).length : 0);
    function ciTickAll(on) { for (const m of (ciPlan.value ? ciPlan.value.missing : [])) ci.tick[m.code] = on; }
    function ciApply() {
      const p = ciPlan.value;
      if (!cs.value || !p || ciErr.value) return;
      const keyed = Object.entries(cs.value.counted || {})
        .filter(([, v]) => v && v.qty !== null && v.qty !== undefined && v.qty !== '').length;
      if (keyed && !confirm(`รอบนี้คีย์ยอดไว้แล้ว ${keyed} รหัส — ยอดจากไฟล์จะทับรหัสที่ซ้ำกัน · ทำต่อไหม`)) return;
      const note = `ไฟล์ Delta ${ci.file} · ชีต ${ci.sheet}` + (p.parsed.layout === 'wip' ? ` · ${p.parsed.label}` : '');
      for (const m of p.matched) cs.value.counted[m.code] = { qty: m.qty, note: note + (m.padded ? ' (รหัสในไฟล์ ' + m.fileCode + ')' : '') };
      for (const m of p.missing) if (ci.tick[m.code]) cs.value.counted[m.code] = { qty: 0, note: 'ไม่อยู่ในไฟล์ Delta — นับเป็น 0' };
      cs.value.count_at = ciAt.value;
      cs.value.count_source = note;
      saveCount();
      flash(`ใส่ยอดนับจากไฟล์ ${p.matched.length} รหัส` + (ciTicked.value ? ` · นับเป็น 0 อีก ${ciTicked.value} รหัส` : '')
            + ' — ตรวจที่ "จะลงบัญชีแบบนี้" แล้วกดลงบัญชี');
      ci.open = false;
    }
    const csSum = computed(() => planSummary(csPlanRows.value));

    function startCount() {
      if (!entity.value) { flash('ยังไม่ได้เลือกนิติบุคคล', true); return; }
      try {
        const s = makeSession({ entity: entity.value, name: csNew.name,
                                person: csNew.person, scope: csNew.scope });
        s.category = csNew.category;
        // เตรียมช่องว่างไว้ให้ทุกรหัสที่ต้องนับ เพื่อให้ v-model ผูกได้ตั้งแต่แรก
        for (const r of sheetRows(materials.value, { scope: s.scope, category: s.category })) {
          s.counted[r.code] = { qty: null, note: '' };
        }
        cs.value = s;
        counts.value.push(s);
        db.put('counts', JSON.parse(JSON.stringify(s))).catch(e => flash(e.message, true));
      } catch (err) { flash(err.message, true); }
    }

    let saveTimer = null;
    function saveCount() {
      // คีย์ของ 400 รายการแล้วหายเพราะปิดแท็บคือฝันร้าย เซฟทุกครั้งที่แก้ แต่หน่วงไว้กันเขียนถี่
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        if (!cs.value) return;
        cs.value.updated_at = new Date().toISOString();
        try { await db.put('counts', JSON.parse(JSON.stringify(cs.value))); }
        catch (err) { flash(err.message, true); }
      }, 400);
    }

    async function postCountNow() {
      if (!cs.value) return;
      const rows = csPlanRows.value.filter(r => r.kind);
      if (!rows.length) { flash('ไม่มีอะไรต้องลงบัญชี', true); return; }
      csBusy.value = true;
      try {
        const posted = postCount(cs.value, csPlanRows.value, { device: device.value });
        // เขียนรายการเคลื่อนไหวก่อนเสมอ — เป็นสิ่งเดียวที่สร้างใหม่ไม่ได้ถ้าหาย (บทเรียน #29)
        await db.put('entries', posted);
        entries.value.push(...posted);
        cs.value.status = 'posted';
        cs.value.posted_at = new Date().toISOString();
        await db.put('counts', JSON.parse(JSON.stringify(cs.value)));
        db.announce('entries');
        flash(`ลงบัญชี ${posted.length} รายการแล้ว`);
      } catch (err) { flash(err.message, true); }
      finally { csBusy.value = false; }
    }

    const printSheet = () => window.print();

    // ── ค้นหารหัส (ใช้ร่วมกันทุกหน้า) ────────────────────────────
    // ไม่ใช้ <datalist> เหมือน v1 เพราะมันแสดงคำอธิบายอย่างเดียว
    // ในทะเบียนที่ใช้งานอยู่มี 32 คำอธิบายที่ซ้ำกันเป๊ะ แยกกันไม่ออกบนหน้าจอ — issue #26
    const pick = ref(null);        // อ็อบเจกต์ปลายทางที่จะเติมรหัสลงไป
    const pickQ = ref('');
    const pickResults = computed(() =>
      searchMaterials(materials.value, pickQ.value, { limit: 60 }));
    // เปิดกล่องแล้วเคอร์เซอร์ต้องอยู่ในช่องพิมพ์เลย (เจ้าของ 17 ก.ย. 2026)
    // เดิมมี ref ในเทมเพลตแต่ไม่มีใครเรียก .focus() ต้องคลิกช่องอีกทีก่อนพิมพ์
    const pickInput = ref(null);
    const focusSoon = el => nextTick(() => { if (el.value) el.value.focus(); });

    // ── หน้าต่าง "มีอะไรใหม่" (เจ้าของสั่ง 24 ก.ย. 2026 ให้บังคับอ่านก่อนปิด) ──
    // ไม่ปิดด้วย Esc หรือคลิกนอกกล่อง · คีย์บอร์ดล้วนได้ (G2): ลูกศร/Page Down เลื่อน · Tab ไปช่องติ๊ก · Enter ปิด
    const notice = reactive({ open: false, atEnd: false, ack: false });
    const noticeBox = ref(null);
    function noticeScroll() {
      const el = noticeBox.value;
      if (el && atScrollEnd(el.scrollTop, el.clientHeight, el.scrollHeight)) notice.atEnd = true;
    }
    function openNotice() {
      notice.open = true; notice.atEnd = false; notice.ack = false;
      // ขยายจอ/ซูมออกจนเนื้อหาพอดีกล่องแล้ว เบราว์เซอร์ไม่ยิง scroll ให้ (ไม่มีอะไรขยับ)
      // ถ้าไม่ประเมินใหม่ตอนจอเปลี่ยนขนาด จะไม่เหลืออะไรให้เลื่อน แล้วปิดหน้าต่างไม่ได้เลย ต้อง refresh
      window.addEventListener('resize', noticeScroll);
      // จอใหญ่ที่เห็นครบโดยไม่ต้องเลื่อน นับว่าถึงล่างสุดแล้ว
      nextTick(() => { noticeScroll(); if (noticeBox.value) noticeBox.value.focus(); });
    }
    async function closeNotice() {
      if (!noticeCanClose(notice)) return;
      notice.open = false;
      window.removeEventListener('resize', noticeScroll);
      // เก็บไม่สำเร็จ = ขึ้นอีกครั้งตอนเปิดใหม่ ซึ่งยอมได้ ดีกว่าขวางคนทำงาน
      try { await db.setMeta('notice', NOTICE_ID); } catch (err) { console.error(err); }
    }
    function openPick(target) {
      pick.value = target; pickQ.value = target.code || '';
      focusSoon(pickInput);
    }
    function choosePick(m) {
      const t = pick.value;
      if (!t) return;
      t.code = m.material_code;
      if (t === mk) onMkCode();
      else if (t === bomEdit.value) onBomCode();
      // ล้างก่อนเติม เหมือน nbChoose — ไม่งั้นหน่วยของรหัสเดิมติดไปกับรหัสใหม่ที่ทะเบียนยังไม่มีหน่วย
      // แล้วด่าน "ไม่มีหน่วย" ถูกข้าม สูตรได้หน่วยผิดเงียบ ๆ (ผู้ตรวจ #127 รอบ 4)
      // ⚠️ ห้ามย้ายการล้างไปไว้ใน nbFill เอง — nbLoadCurrent เรียก nb.lines.forEach(nbFill)
      // กับแถวที่โหลดจากสูตรเดิม ถ้าล้างในนั้น รหัสนอกทะเบียนจะเสียหน่วยที่บันทึกไว้แล้ว
      else if (nb.lines.includes(t)) { t.desc = ''; t.unit = ''; nbFill(t); }
      else if (outLines.value.includes(t)) fillOutLine(t);
      else if (inLines.value.includes(t)) fillInLine(t);   // ต้องได้ยอดตามสูตรเหมือนคีย์รหัสเอง
      else fillLine(t);
      pick.value = null;
    }

    // ── ค้นเลข PO (ใช้ร่วมหน้ารับเข้ากับหน้าจ่ายออก) ──────────────
    // เจ้าของ 16 ก.ย. 2026: พิมพ์บางส่วน เช่น 4 ตัวท้าย แล้วเลือกจากรายการ — ลดเวลาคีย์เลขยาว
    const poPick = ref('');            // 'in' | 'out' | '' (ปิดอยู่)
    const poPickQ = ref('');
    const poAll = computed(() => poHistory({
      pos: pos.value, kits: kits.value, entries: entries.value, shorts: shorts.value,
      entity: entity.value, known: entCodes.value }));
    const poPickResults = computed(() => searchPos(poAll.value, poPickQ.value, { limit: 60 }));
    const poPickInput = ref(null);
    function openPoPick(which) {
      poPick.value = which;
      poPickQ.value = which === 'in' ? inH.po : outH.po;
      focusSoon(poPickInput);
    }
    function choosePo(r) {
      // เติมเลขแล้วเดินเส้นทางเดิมของแต่ละหน้า — P/N กับรายการจะกางเหมือนพนักงานพิมพ์เอง
      if (poPick.value === 'in') { inH.po = r.po; pickPo(); }
      else if (poPick.value === 'out') { outH.po = r.po; pickOutPo(); }
      poPick.value = '';
    }

    /**
     * หมวดหมู่ของรหัสนี้ — ฝั่ง Mat Follow up เห็นแต่รหัสล้วน ซึ่งบอกไม่ได้ว่าของคืออะไร
     * (เจ้าของสั่ง 22 ก.ย. 2026) · รหัสที่ยังไม่มีในทะเบียนคืนค่าว่าง ให้หน้าจอขึ้นขีด
     * ห้ามเดาจากรูปแบบรหัส — เดาผิดแล้วคนจะเชื่อว่าของคือคนละอย่าง
     *
     * ⚠️ ใช้ดัชนีไม่ใช่ matOf เพราะช่องนี้ถูกเรียก **ทุกแถวทุกครั้งที่เรนเดอร์**
     * ทะเบียนของจริงหมื่นสองพันแถว · ตารางเดียวร้อยแถวก็ไล่เทียบล้านครั้งต่อการเรนเดอร์หนึ่งรอบ
     * (ผู้ตรวจ #100 ทักไว้สองรอบ) · ดัชนีเก็บตัวแรกที่เจอ ให้ผลเท่ากับ find() เดิมเมื่อรหัสซ้ำ
     */
    const matIndex = computed(() => {
      const m = new Map();
      for (const x of materials.value) {
        const k = normCode(x.material_code);
        if (!m.has(k)) m.set(k, x);
      }
      return m;
    });
    // ใช้ดัชนีเดียวกัน — เดิมไล่ find() ทั้งทะเบียนทุกครั้งที่เรียก แท็บยอดคงเหลือเรียกทุกแถว (สลับแท็บช้า · วัด 16 พ.ย. 2026)
    const matOf = code => matIndex.value.get(normCode(code));
    const catOf = code => {
      const m = matIndex.value.get(normCode(code));
      return m && m.category ? m.category : '';
    };
    /** เกณฑ์เศษของรหัส ตามหน่วยในทะเบียน — ตัวเลขอยู่ที่ FRAC_TOL (core/ledger.js) */
    const fracTolAt = code => fracTolOf(matIndex.value.get(normCode(code))?.unit);

    // ── Log รับเข้า / จ่ายออก ── เปิดมาเห็นของวันนี้ · ตรรกะอยู่ที่ core/ledger.js
    const lg = reactive({ from: todayLocal(), to: todayLocal(), q: '', voided: false });
    const LG_MAX = 500;   // บนจอแสดงไม่เกินนี้ ตารางยาวกว่านี้เรนเดอร์ช้า · ส่งออก Excel ได้ครบทุกแถว
    const lgSide = computed(() => tab.value === 'lgout' ? 'out' : 'in');
    // แยกฝั่งละตัว และไม่ผูกกับแท็บ — ผลค้างไว้จนข้อมูลหรือตัวกรองเปลี่ยน กลับมาเปิดแท็บซ้ำไม่ต้องคำนวณใหม่
    // (computed คำนวณเมื่อมีคนอ่านเท่านั้น อยู่แท็บอื่นก็ไม่เสียแรง)
    const lgSideRows = side => computed(() => !entity.value ? []
      : logRows(entries.value, { entity: entity.value, side, from: lg.from, to: lg.to,
                                 q: lg.q, voided: lg.voided, matOf }));
    const lgIn = lgSideRows('in'), lgOut = lgSideRows('out');
    const lgRows = computed(() => (lgSide.value === 'out' ? lgOut : lgIn).value);
    const lgShown = computed(() => lgRows.value.slice(0, LG_MAX));
    function lgToday() { lg.from = todayLocal(); lg.to = todayLocal(); }
    async function lgExport() {
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const name = lgSide.value === 'out' ? 'จ่ายออก' : 'รับเข้า';
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(logSheet(lgRows.value)), name);
        XLSX.writeFile(wb, `Log ${name} ${entity.value} ${lg.from || 'ต้น'}_${lg.to || 'ล่าสุด'}.xlsx`);
      } catch (err) { flash('ส่งออก Excel ไม่สำเร็จ: ' + err.message + ' — ลองกดใหม่อีกครั้ง', true); }
    }

    /* วาดตารางยาวทีละช่วง (เจ้าของสั่ง 16 พ.ย. 2026) — เปิดแท็บแล้วขึ้นทันทีพร้อมแถวแรก ๆ
     * แถวที่เหลือตามมาทีละก้อนจนครบ ไม่ตัดแถวทิ้ง (เจ้าของไม่เอาการจำกัดไว้ 300 แถว)
     * ใช้กับ v-for ของตารางเท่านั้น · ตัวเลขนับบนจอยังนับจากรายการเต็ม
     * keep = แถวที่ต้องขึ้นทันทีแม้อยู่ท้ายรายการ (ปุ่มที่พาไปเลื่อนหาแถวนั้น) */
    const DRAW_FIRST = 60, DRAW_STEP = 200;
    const drawN = ref(DRAW_FIRST);
    let drawWant = 0, drawTimer = 0;
    function drawMore() {
      drawTimer = 0;
      if (drawN.value >= drawWant) return;
      drawN.value += DRAW_STEP;
      // รอให้เบราว์เซอร์วาดก้อนเดิมขึ้นจอ (และรับคลิก) ก่อนต่อก้อนถัดไป
      drawTimer = requestAnimationFrame(() => { drawTimer = setTimeout(drawMore, 0); });
    }
    // ⚠️ ห้ามล้าง drawWant ที่นี่ — drawWant เป็นแค่เพดาน "สูงสุดที่เคยต้องวาด"
    // ถ้าล้าง แล้วสลับแท็บออกก่อนก้อนแรกมาถึง drawMore จะเจอ drawN >= drawWant แล้วตายไป
    // พอกลับมาแท็บเดิม drawN ยังเป็น 60 เท่าเดิม → computed ไม่ dirty → ค้างที่ 60 แถวตลอดไป
    watch(tab, () => { drawN.value = DRAW_FIRST; });
    const drawing = (src, keep) => computed(() => {
      const rows = src.value;
      let n = drawN.value;
      if (keep) for (let i = rows.length - 1; i >= n; i--) if (keep(rows[i])) { n = i + 1; break; }
      if (rows.length <= n) return rows;
      drawWant = Math.max(drawWant, rows.length);
      if (!drawTimer) drawTimer = requestAnimationFrame(() => { drawTimer = setTimeout(drawMore, 0); });
      return rows.slice(0, n);
    });

    // ── รอเติมวันหมดอายุ ── รับเข้าที่บันทึกไปก่อนโดยยังไม่มีวันหมดอายุ (ไฟล์ของ Delta ไม่มีช่องนี้)
    // ตรรกะอยู่ที่ core/ledger.js (setExpiry · missingExpiry) · เติมได้ครั้งเดียวต่อรายการ
    // ⚠️ แก้แถวเดิมในสมุด — ซิงค์ปลอดภัยเพราะ stickyVoid (#106) ทุกเครื่องได้ไปตั้งแต่รุ่น 2026-09-24.2
    const needsExp = c => { const m = matIndex.value.get(normCode(c)); return !!(m && m.requires_expiry === true); };
    const fxRows = computed(() => !entity.value ? []
      : missingExpiry(entries.value, entity.value, needsExp)
          .map(e => ({ e, m: matIndex.value.get(normCode(e.material_code)) || {} })));
    const fxDraw = drawing(fxRows);
    const fxOther = computed(() => missingExpiryCounts(entries.value, needsExp).filter(x => x.entity !== entity.value));
    const fxDraft = reactive({});          // id รายการ → วันหมดอายุที่พิมพ์ไว้ ยังไม่บันทึก
    const fx = reactive({ by: '' });
    const fxReady = computed(() => fxRows.value.filter(r => fxDraft[r.e.id]));
    async function saveExpiry() {
      if (!fx.by.trim()) { flash('ยังไม่ได้ใส่ชื่อคนเติม — ใส่ที่ช่อง "ผู้เติม" ก่อนบันทึก', true); return; }
      const done = [], bad = [];
      for (const { e } of fxReady.value) {
        try { done.push([e, setExpiry(e, { date: fxDraft[e.id], by: fx.by, today: todayLocal() })]); }
        catch (err) { bad.push(e.material_code + ' — ' + err.message); }
      }
      try {
        if (done.length) {
          await db.put('entries', done.map(([, v]) => v));
          for (const [src, v] of done) {
            const i = entries.value.indexOf(src);
            if (i >= 0) entries.value.splice(i, 1, v);
            delete fxDraft[src.id];
          }
          db.announce('entries');
        }
        flash(`เติมวันหมดอายุแล้ว ${done.length} รายการ`
          + (bad.length ? ` · ไม่สำเร็จ ${bad.length} รายการ: ${bad[0]} — แก้วันที่แล้วกดบันทึกอีกครั้ง` : ''), bad.length > 0);
      } catch (err) { flash('บันทึกไม่สำเร็จ: ' + err.message + ' — ลองกดบันทึกอีกครั้ง', true); }
    }

    /** เหตุผลเก็บเป็นรหัสในสมุด แต่บนจอต้องอ่านรู้เรื่อง */
    const reasonLabel = e => {
      if (!e || !e.reason_code) return '';
      const r = (REASONS[e.kind] || []).find(x => x.code === e.reason_code);
      return r ? r.label : e.reason_code;
    };

    /** ช่องหมายเหตุในการ์ด — ต่อเฉพาะส่วนที่มีจริง ไม่งั้นจะได้ "· " ห้อยหน้าลอย ๆ */
    const noteCell = e => [
      reasonLabel(e),
      (e.kind === 'adjust' && e.counted_qty != null && !isFracAdj(e)) ? 'นับได้ ' + e.counted_qty : '',
      e.note
    ].filter(Boolean).join(' · ');

    // ── รับเข้า ────────────────────────────────────────────────────
    const inH = reactive({ po: '', pn: '', order: null, date: todayLocal(), person: '' });
    const inLines = ref([]);
    let inKitRows = [];   // บรรทัด Kit List ของไฟล์ที่กางอยู่ — เก็บลงเครื่องหลังบันทึกรับเข้า (saveIn)
    const bomHint = ref('');
    let lineSeq = 0;

    const bomPnCodes = computed(() => [...new Set(bomLive.value.map(r => r.pn))].sort());

    function blankLine(code = '') {
      // ⚠️ po / pn / entity อยู่รายบรรทัด เพราะไฟล์ Kit List ใบเดียวมีหลาย PO ปนกัน
      // ทางคีย์เองยังใช้ค่าบนหัวจอเหมือนเดิม (เติมให้ตอนสร้างบรรทัด)
      return { k: 'L' + (++lineSeq), code, desc: '', unit: '', reqmt: null, issued: null,
               qty: null, lot: '', expiry: '', needExp: false, known: false,
               recv: 0, recvInfo: '', po: '', pn: '', entity: '', entityFrom: '' };
    }
    function fillLine(l) {
      const m = matOf(l.code);
      l.known = !!m;
      l.desc = m ? m.description : '';
      l.unit = m ? m.unit : '';
      l.needExp = m ? m.requires_expiry === true : false;
    }

    // บรรทัดสูตรของ P/N บนหัวใบ — ใช้ทั้งตอนกางรายการและตอนพนักงานคีย์รหัสเอง
    // รุ่นสูตรตามวันที่ของ PO บนหัวใบ (bom.js versionAt) — PO ที่ออกก่อนแก้สูตรใช้สูตรเดิม
    // ⚠️ ถาม poIdx (ดัชนี) ไม่ใช่ poHeader — poHeader กรองแล้วเรียงทั้งรายการ PO ทุกครั้งที่ถาม
    //    ตัวนี้ถูกเรียกจาก template ทุกแถวทุกรอบวาดจอ (หน้ารับเข้ารวมรายสัปดาห์) จะช้าเป็นสิบ ๆ เท่า (ผู้ตรวจ #216)
    const poSince = po => (poIdx.value(po) || {}).since || '';
    const inBomRows = computed(() => inH.pn ? activeBomRowsOf(bom.value, inH.pn, poSince(inH.po)) : []);

    /**
     * เติมรายละเอียดของบรรทัดหน้ารับเข้า พร้อมยอดตามสูตร
     * แยกจาก fillLine เพราะ fillLine ถูกใช้กับฟอร์มอื่นที่ไม่มีช่องตามสูตร (เช่นหน้าติดตามของขาด)
     */
    function fillInLine(l) {
      fillLine(l);
      l.reqmt = reqmtOf(inBomRows.value, l.code, inH.order);
    }
    const addInLine = () => inLines.value.push(blankLine());

    const recvInfoOf = r =>
      `รับไปแล้ว ${r.times} ครั้ง: ${[...new Set(r.ats.map(localDate))].sort().join(', ')}`;

    /**
     * เติมยอดที่เคยคีย์รับไปแล้วของ PO ใบนี้ลงในบรรทัดที่กางไว้ — issue #52
     *
     * รหัสที่เคยรับไปแล้วแต่ไม่มีทั้งใน Kit List และสูตร ต้องกางขึ้นมาด้วย
     * ไม่งั้นยอดเดิมของรหัสนั้นจะหายไปจากจอทั้งที่มันอยู่ในสมุด
     */
    function markReceived(recv) {
      if (!recv.size) return;
      const shown = new Set();
      for (const l of inLines.value) {
        const r = recv.get(String(l.code));
        shown.add(String(l.code));
        l.recv = r ? r.qty : 0;
        l.recvInfo = r ? recvInfoOf(r) : '';
      }
      // ตัวเดียวกับที่หน้าจ่ายออกใช้ (addReceivedToOut) — สองหน้าต้องกางชุดเดียวกัน (#78)
      for (const { code, recv: r } of receivedOutsideList(recv, shown)) {
        const l = blankLine(code);
        fillInLine(l);
        l.recv = r.qty; l.recvInfo = recvInfoOf(r);
        inLines.value.push(l);
      }
      const last = [...recv.values()].flatMap(r => r.ats).sort().pop();
      bomHint.value = `⚠ PO ${inH.po} นี้เคยคีย์รับไปแล้ว (ล่าสุด ${localDate(last)})`
        + ' — คอลัมน์ "รับแล้ว" คือยอดสะสมจากรอบก่อน คีย์เฉพาะของที่เพิ่งมาเพิ่ม'
        + (bomHint.value ? ' · ' + bomHint.value : '');
    }

    // เลข PO ที่รายการบนจอหน้ารับเข้าเป็นของใบนั้น — ใช้ตัดสินว่า "เปลี่ยนใบ" จริงไหม (#78)
    let inShownPo = '';

    /**
     * กางรายการให้คีย์ — ยึด Kit List ก่อน แล้วค่อยตกมาที่ BOM
     *
     * ลำดับความน่าเชื่อถือ: Kit List (ของที่ Delta จ่ายมาจริง) > BOM (ยอดตามสูตร)
     * ถ้ามี Kit List จะเติมช่อง "ตามที่จ่ายมา" ให้เลย เหลือให้พนักงานคีย์แค่ยอดนับจริง
     * ซึ่งเป็นงานที่ต่างกันมาก — คีย์ทับเลขที่มีอยู่แล้ว เร็วกว่าและผิดยากกว่าคีย์จากศูนย์
     *
     * ⚠️ kitsOfPo ตัดกลุ่มจ่ายรวมรายสัปดาห์ (chem) ออกให้แล้ว ห้ามเอากลับเข้ามา
     * ของกลุ่มนั้นไม่ได้มาพร้อม PO ถ้ากางขึ้นมาพนักงานจะคีย์ยอดที่ยังไม่ได้รับของจริง
     */
    function expandBom() {
      const poSwitched = switchedPo(inShownPo, inH.po);
      inShownPo = nextShownPo(inShownPo, inH.po);
      const kit = inH.po ? kitLinesOfPo(kits.value, inH.po) : [];   // หลายไฟล์ต่อ PO รวมเป็นบรรทัดเดียว
      const recv = inH.po && entity.value
        ? receivedOfDoc(entries.value, entity.value, inH.po) : new Map();
      // ตัวเดียวกับหน้าจ่ายออก — ตัดบรรทัดสูตรที่ลบแล้ว (#78 · เดิมหน้านี้ไม่ตัด สองหน้าจึงกางไม่เท่ากัน)
      const rows = inBomRows.value;
      const order = Number(inH.order) || 0;
      const bomOf = new Map(rows.map(r => [String(r.code), r]));

      if (kit.length) {
        // เติม P/N จาก Kit List ให้ถ้ายังไม่ได้ใส่ — เอกสารใบเดียวกันน่าเชื่อกว่าที่คนจำมา
        if (!inH.pn && kit[0].pn) inH.pn = kit[0].pn;
        inLines.value = kit.map(k => {
          const l = blankLine(k.code);
          fillInLine(l);                            // ยอดตามสูตรมาจาก BOM ไม่ใช่จาก Kit List
          if (!l.known) { l.desc = k.desc; l.unit = k.unit; }
          l.issued = k.issue;                       // Delta จ่ายมาเท่าไหร่
          l.qty = kitPrefill(k, recv);              // ตั้งไว้ให้ก่อน แก้ทับเป็นยอดนับจริง · รหัสที่เคยรับแล้วปล่อยว่าง กันรับซ้ำ
          const b = bomOf.get(String(k.code));
          l.uomConfirmed = b ? b.uomConfirmed : true;
          return l;
        });
        // รายการที่สูตรบอกว่าต้องใช้ แต่ Kit List ไม่ได้จ่ายมา — บอกไว้ ไม่ใช่เติมให้เอง
        const missing = rows.filter(r => !kit.some(k => String(k.code) === String(r.code)));
        const left = kit.filter(k => recv.has(String(k.code))).length;   // รหัสที่เคยรับแล้ว — kitPrefill ปล่อยว่าง
        bomHint.value = `ดึงจาก Kit List ${kit.length} รายการ`
          + (left ? ` · ${left} รายการเคยรับแล้ว ช่องรับจริงปล่อยว่าง — ใส่เฉพาะของที่มาเพิ่ม` : ' (เติมยอดที่ Delta ส่งมาให้แล้ว)')
          + (missing.length ? ` · อีก ${missing.length} รายการมีในสูตรแต่ Kit List ไม่ได้ส่งมา` : '');
        markReceived(recv);
        return;
      }

      if (!rows.length) {
        // เปลี่ยนไปใบที่ไม่มีทั้ง Kit List และสูตร — ล้างบรรทัดของใบก่อน ไม่งั้นค้างบนจอปนกับใบใหม่ (#78)
        // ล้างเฉพาะตอนเลข PO เปลี่ยน — แก้ P/N หรือจำนวนสั่งในใบเดิม บรรทัดที่คีย์เองต้องอยู่ (เจ้าของเลือก 15 ก.ย. 2026)
        if (poSwitched) inLines.value = [];
        // P/N นี้ไม่มีสูตร — ยอดตามสูตรของบรรทัดที่ค้างบนจอต้องหายตาม ไม่ใช่ค้างเลขของ P/N ก่อนหน้า
        for (const l of inLines.value) l.reqmt = reqmtOf(rows, l.code, inH.order);
        bomHint.value = inH.po
          ? `ยังไม่มีทั้ง Kit List ของ PO ${inH.po} และสูตรของ ${inH.pn || '(ยังไม่ใส่ P/N)'} — คีย์เองได้`
          : `ยังไม่มีสูตรของ ${inH.pn} ในเครื่อง — คีย์เองได้`;
        markReceived(recv);
        return;
      }

      inLines.value = rows.map(r => {
        const l = blankLine(r.code);
        fillInLine(l);
        if (!l.known) { l.desc = r.desc; l.unit = r.unit; }
        l.uomConfirmed = r.uomConfirmed;
        return l;
      });
      const un = rows.filter(r => r.uomConfirmed === false).length;
      bomHint.value = `กางสูตร ${rows.length} รายการ`
        + (inH.po ? ` · ยังไม่มี Kit List ของ PO ${inH.po} จึงใช้สูตรแทน` : '')
        + (order ? ` · คิดจากจำนวนสั่ง ${order}` : ' · ใส่จำนวนสั่งเพื่อให้คำนวณยอดตามสูตร')
        + (un ? ` · ⚠️ ${un} รายการใช้หน่วยที่ยังไม่ยืนยันกับ Delta` : '');
      markReceived(recv);
    }

    /**
     * คีย์เลข PO เสร็จ — เติม P/N · จำนวนสั่ง · วันที่ จากไฟล์ PO รายวัน แล้วกางรายการต่อเลย
     *
     * ยกวิธีมาจาก v1 (`pickPo`) ตรง ๆ เพราะพนักงานคีย์แค่ PO แล้วคาดหวังว่ารายการจะกางเอง
     * ถ้าไม่เติม P/N ให้ก่อน `expandBom` จะไม่มีสูตรให้กาง เมื่อ PO นั้นยังไม่มี Kit List
     * ไม่พบ PO ในไฟล์ = ปล่อยช่องที่คีย์ไว้เดิม ไม่ล้างทิ้ง แล้วให้ expandBom ไปบอกเองว่าคีย์เองได้
     */
    function pickPo() {
      const h = poHeader(pos.value, inH.po);
      if (h) {
        if (h.pn) inH.pn = h.pn;
        if (h.order) inH.order = h.order;
        if (h.date) inH.date = h.date;
      }
      expandBom();
    }

    /**
     * คีย์เลข PO ในหน้าจ่ายออก — เติม P/N · จำนวนสั่ง จากไฟล์ PO รายวัน แบบเดียวกับ pickPo ของหน้ารับเข้า (#78)
     *
     * เดิมช่องนี้เรียก expandOut ตรง ๆ PO ที่ยังไม่มี Kit List จึงไม่มี P/N ให้กางสูตร
     * หน้าจ่ายออกว่างทั้งที่หน้ารับเข้ากางได้ · ไม่เติมวันที่ เพราะวันจ่ายออกคือวันที่เบิก ไม่ใช่วันในไฟล์ PO
     */
    /** จำนวนสั่งของ PO ที่อยู่บนหัวจอจ่ายออก — ไม่มีเลข PO หรือไม่มีในไฟล์ PO = null (ห้ามค้างค่าของใบก่อน) */
    const outOrderOfPo = () => (poHeader(pos.value, outH.po) || {}).order || null;

    function pickOutPo() {
      const h = poHeader(pos.value, outH.po);
      // เติม P/N กับจำนวนสั่ง ไม่เติมวันที่ (จำนวนสั่ง: เจ้าของสั่ง 16 พ.ย. 2026 · กลับคำ 16 ก.ย. 2026)
      // เดิมไม่เติมจำนวนสั่งเพราะสมัยนั้นยอดเบิกถูกตั้งตามสูตรให้ทั้งใบ กลายเป็นงานนั่งลบ
      // ตอนนี้ไม่ตั้งยอดเบิกให้แล้ว (#78) จำนวนสั่งจึงแค่ทำให้ "ตามสูตร" กับ "ยังต้องจ่าย" ขึ้นเลข
      //
      // ⚠️ ใบที่ไม่มีในไฟล์ PO ต้องล้างเป็นว่าง ไม่ใช่ค้างค่าของใบเก่า (ผู้ตรวจรอบสองของ #81)
      // ถ้าค้าง เลขของใบก่อนจะไปคูณ usage ของ P/N ใบใหม่ แล้ว "ตามสูตร" ขึ้นเลขผิดเงียบ ๆ
      // ตั้งทุกครั้งที่ถูกเรียก ไม่เช็ก switchedPo เพราะหลัง clearOut/saveOut ค่า outShownPo ว่าง
      // ตัวนี้ผูกกับ @change ของช่อง PO ซึ่งยิงเฉพาะตอนพนักงานเปลี่ยนเลข PO จริง ๆ อยู่แล้ว
      outH.order = (h && h.order) || null;
      if (h && h.pn) outH.pn = h.pn;
      expandOut();
    }

    /**
     * ดึงไฟล์ Kit List (22-H) ทั้งใบลงหน้านี้ — Delta เข้าตรวจแล้วสั่งให้เลิกคีย์มือ
     * (เจ้าของแจ้ง 23 ก.ย. 2026) · ไฟล์ใบเดียวมีหลาย PO จึงกางลงตารางเดียวพร้อม PO รายบรรทัด
     *
     * ⚠️ ยอดรับจริงตั้งให้เท่ากับที่ Delta จ่ายมา แต่ต้องแก้ทับได้เสมอ
     * ส่วนต่างระหว่างที่นับได้กับที่ Delta แจ้ง คือของที่ระบบของขาด/ของเกินยืนอยู่บนนั้น
     */
    const inFile = ref('');          // ชื่อไฟล์ที่กางอยู่ — ว่าง = ทางคีย์เอง
    const inBusy = ref(false);
    const inManual = ref(false);     // เปิดทางคีย์เอง (ซ่อนไว้ตามที่ Delta สั่ง)
    const inFileMsg = ref('');
    const inFileTone = ref('ok');

    async function onInFile(e) {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      inBusy.value = true; inFileMsg.value = ''; inFileTone.value = 'ok';
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
        // ชีตซ่อนต้องติดธงซ่อนจริง — ไฟล์ 23-H มีชีตซ่อนที่หน้าตาเหมือนกลุ่มจ่ายรวมวางอยู่หน้าสุด
        const sheets = wb.SheetNames.map(n => ({ name: n,
          hidden: ((wb.Workbook && wb.Workbook.Sheets) || []).some(s => s.name === n && s.Hidden),
          aoa: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, blankrows: true }) }));
        // ชื่อไฟล์บอกแบบ แล้วเช็กข้างในซ้ำ — Chem / Packing เด้งไปแท็บที่ถูก ไม่ใช่อ่านมั่ว (master/po-kit.js)
        const chk = kitFileCheck(file.name, sheets, { today: todayLocal(), want: ['mat'] });
        if (!chk.ok) throw new Error(chk.error);
        const kit = parseKitList((pickKitSheet(sheets) || { aoa: [] }).aoa);
        if (!kit.rows.length) throw new Error('ไม่เจอบรรทัด Kit List ในไฟล์นี้');

        const plan = kitReceivePlan(kit.rows, { poList: pos.value });
        // ⚠️ นิติบุคคลของ PO ต้องถูกตัดสินก่อนไปถามยอดที่เคยรับ ไม่งั้นถามสมุดผิดเล่ม (A3)
        const byPo = kitReceiveByPo(plan.groups, entries.value,
                                    { current: entity.value, known: entCodes.value });
        inLines.value = plan.lines.map(x => {
          const l = blankLine(x.code);
          l.po = x.po; l.pn = x.pn;
          l.issued = x.issued; l.qty = x.qty; l.fileQty = x.fileQty;   // ยอดไฟล์ดิบ — ปัดครั้งเดียวใน kitApplyDoc
          fillLine(l);
          if (!l.known) { l.desc = x.desc; l.unit = x.unit; }
          // ยอดตามสูตรคิดจาก P/N กับจำนวนสั่งของ PO บรรทัดนั้น ไม่ใช่ของหัวจอ
          const h = poHeader(pos.value, x.po);
          l.reqmt = reqmtOf(activeBomRowsOf(bom.value, x.pn || (h && h.pn) || '', h && h.since),
                            l.code, h && h.order);
          const g = byPo.get(x.po);
          l.entity = g.entity; l.entityFrom = g.from;
          const hit = g.recv.get(String(l.code));
          l.recv = hit ? hit.qty : 0;
          l.recvInfo = hit ? recvInfoOf(hit) : '';
          return l;
        });
        // กันนำไฟล์เดิมเข้าซ้ำ (เจ้าของสั่ง 8 ธ.ค. 2026) — ป้ายใช้วันที่ในเอกสาร ไม่มีค่อยใช้วันที่จากชื่อไฟล์
        // ⚠️ ห้ามใช้ inH.date (คนเปลี่ยนได้) · กฎอยู่ใน po-kit.js (kitApplyDoc · kitSaveCheck)
        const doc = kitApplyDoc(inLines.value, entries.value,
          { tag: kitDocTag('mat', kit.docDate || chk.date), entity: entity.value });
        inFile.value = file.name;
        inKitRows = kit.rows;
        inShownPo = '';
        bomHint.value = '';
        const odd = kitEntityMismatch(inLines.value, chk.entity);
        inFileMsg.value = file.name + ' · ' + plan.lines.length + ' บรรทัด · '
          + plan.groups.length + ' PO'
          + (kit.docDate ? ' · เอกสารวันที่ ' + kit.docDate : ' · ไฟล์ไม่ได้บอกวันที่ ใช้วันที่จากชื่อไฟล์ ' + chk.date)
          + (plan.noPo.length ? ' · ' + plan.noPo.length + ' PO ยังไม่มีในรายการ PO' : '')
          + (doc.locked ? ' · ' + doc.locked + ' บรรทัดรับจากไฟล์นี้ไปแล้ว (ล็อกไว้ ไม่รับซ้ำ)' : '')
          + (doc.others.length ? ' · ⚠️ ไฟล์นี้เคยรับเข้าใน ' + doc.others.join(' · ') + ' ไปแล้ว — นับรวมกันไม่ให้รับซ้ำ' : '')
          + (doc.partial ? ' · ' + doc.partial + ' บรรทัดไฟล์บอกยอดมากกว่าที่รับไปแล้ว — เติมเฉพาะส่วนที่เพิ่ม' : '')
          + (doc.zero ? ' · ' + doc.zero + ' บรรทัดไฟล์บอกยอดน้อยกว่า 0.00001 — ไม่มีอะไรให้รับ' : '')
          + (doc.legacy ? ' · ⚠️ ' + doc.legacy + ' บรรทัดเคยรับ PO กับรหัสนี้ไปแล้วโดยไม่มีชื่อไฟล์ (รับก่อนโปรแกรมเริ่มจดชื่อไฟล์ หรือรับทางเรื่อง short)'
              + ' — รับจากไฟล์นี้ไม่ได้ ถ้าของยังขาดอยู่ ไปเคลียร์ที่หน้า "short รอส่ง"' : '')
          + (kit.skipped ? ' · ⚠️ ข้าม ' + kit.skipped + ' บรรทัดที่อ่านรหัสวัตถุดิบไม่ได้ — เทียบกับไฟล์ก่อนบันทึก' : '')
          + (odd.length ? ' · ⚠️ ชื่อไฟล์บอก ' + chk.entity + ' แต่มี ' + odd.length + ' บรรทัดเป็นของ '
              + [...new Set(odd.map(l => l.entity))].join(' · ') + ' (แต่ละบรรทัดลงนิติบุคคลตามเลข PO)' : '');
        if (doc.legacy || doc.others.length || plan.noPo.length || kit.skipped || odd.length) inFileTone.value = 'warn';
        flash(doc.locked === plan.lines.length
          ? 'ไฟล์นี้รับครบไปแล้วทุกบรรทัด — ไม่มีอะไรให้บันทึก'
          : 'กางจากไฟล์ ' + plan.lines.length + ' บรรทัด — ตรวจยอดแล้วกดบันทึกได้เลย');
      } catch (err) {
        inFileMsg.value = err.message; inFileTone.value = 'bad';
        flash(err.message, true);
      } finally { inBusy.value = false; }
    }

    // ยอดที่ปัดห้าตำแหน่งแล้วเป็นศูนย์ไม่นับ — makeEntry จะเก็บเป็น 0 (A2 · codex ใบ 2 รอบ 2 ข้อ 1)
    const inReady = computed(() => inLines.value.filter(l => l.code && round5(Number(l.qty) || 0) > 0));
    /** PO ที่จะถูกบันทึกในรอบนี้ — ใบเดียวมีได้หลาย PO เมื่อกางจากไฟล์ */
    const inPos = computed(() => [...new Set(inReady.value.map(l => l.po || inH.po).filter(Boolean))]);

    /**
     * ของมาไม่ครบ — สลับทั้งใบในทีเดียว (เจ้าของ 23 ก.ย. 2026 "แล้วแต่รอบ ไม่แน่นอน")
     * ไฟล์จริง 238 บรรทัด 33 PO ถ้ารอบนั้นมาแค่สิบใบ ไม่มีปุ่มนี้ต้องไล่ล้างยอดร้อยกว่าช่อง
     * ซึ่งคือการคีย์มือที่ Delta สั่งให้เลิกในอีกรูปหนึ่ง · กฎอยู่ใน master/po-kit.js
     */
    const inPoSum = computed(() => kitPoSummary(inLines.value, { headerPo: inH.po }));
    function inTogglePo(g) {
      setPoArrived(inLines.value, g.po, nextArrived(g), { headerPo: inH.po });
    }
    function inAllPo(arrived) {
      for (const g of inPoSum.value) setPoArrived(inLines.value, g.po, arrived, { headerPo: inH.po });
    }
    // วันหมดอายุไม่บังคับแล้ว — เตือนไว้ให้มาเติมทีหลัง เหมือนรับเข้ารวม (เจ้าของเคาะ 24 ก.ย. 2026)
    const inNoExp = computed(() => inReady.value.filter(l => l.needExp && !l.expiry));
    // กำลังบันทึก — กดซ้อนระหว่างรอเขียนลงเครื่อง ด่านจะยังไม่เห็นใบชุดแรก แล้วรับซ้ำ (ผู้ตรวจ codex ใบ 2 ข้อ 1)
    const inSaving = ref(false);

    async function saveIn() {
      if (inSaving.value) return;
      if (!inH.person) { flash('ยังไม่ได้ใส่ชื่อผู้รับ', true); return; }
      if (futureBlocked(inH.date)) return;
      // ⚠️ PO อยู่รายบรรทัดเมื่อกางจากไฟล์ · ทางคีย์เองใช้ของหัวจอเหมือนเดิม
      const noPo = inReady.value.filter(l => !(l.po || inH.po));
      if (noPo.length) {
        // G3 — บอกทางออกด้วย · ปุ่มเปิดทางคีย์เองซ่อนแล้ว (7 ธ.ค. 2026) ห้ามบอกให้ไปกด
        // ทางคีย์เองเปิดอยู่แล้ว ปุ่ม "คีย์เอง" จะหายไป — ห้ามบอกให้ไปกดปุ่มที่ไม่มีบนจอ (ผู้ตรวจ #104)
        flash(`มี ${noPo.length} บรรทัดที่ยังไม่รู้ว่าเป็นของ PO ไหน`
          + (inManual.value ? ' — ใส่เลข PO ที่ช่องบนหัวจอ'
                            : ' — ไฟล์ไม่บอกเลข PO ของบรรทัดนั้น กด ✕ เอาออกก่อนบันทึก'), true);   // ปุ่มคีย์เองซ่อนแล้ว (7 ธ.ค. 2026)
        return;
      }
      // ด่านรับเข้าตามไฟล์รอบแรกก่อนกล่องยืนยัน — ไม่ให้คนกดยืนยันแล้วค่อยโดนบล็อก
      // แบบเดียวกับ saveWeekly · ตรวจซ้ำหลังตั้งธงข้างล่าง (ผู้ตรวจ #247 ข้อ 6 · เจ้าของสั่งแก้ 12 ธ.ค. 2026)
      const gate0 = kitSaveCheck(inReady.value, entries.value, { entity: entity.value });
      if (!gate0.ok) { flash(gate0.error, true); return; }
      // นิติบุคคลรายบรรทัด — ไฟล์ใบเดียวมีของสองโรงงานปนกันได้ (A3 เหมือนหน้ารับเข้ารวมรายรอบ)
      const others = [...new Set(inReady.value.map(l => l.entity).filter(e => e && e !== entity.value))];
      if (others.length && !confirm(
        [`ใบนี้มีบรรทัดของ ${others.join(' · ')} ซึ่งไม่ใช่ ${entity.value} ที่เลือกอยู่`,
         'แต่ละบรรทัดจะถูกบันทึกเข้านิติบุคคลของตัวเอง ยอดไม่ปนกัน',
         'ผลคือบรรทัดพวกนั้นจะไม่โผล่ในหน้ายอดคงคลังของ ' + entity.value,
         '', 'บันทึกต่อไหม'].join('\n'))) return;
      // ด่านรับเข้าตามไฟล์ (เจ้าของสั่ง 8 ธ.ค. 2026) — บรรทัดไม่มีป้ายเอกสาร (ทางคีย์เองที่ซ่อนอยู่) ไม่ผ่าน
      // และห้ามเกินที่เอกสารนี้ยังเหลือ คิดจากสมุดล่าสุดตอนกด (อีกเครื่องอาจเพิ่งบันทึกไฟล์เดียวกัน)
      // ⚠️ ตั้งธงก่อนด่าน ปลดใน finally หลังใบเข้า entries.value แล้ว — คำสั่งถัดไปจึงเห็นใบชุดนี้เสมอ
      inSaving.value = true;
      try {
        const gate = kitSaveCheck(inReady.value, entries.value, { entity: entity.value });
        if (!gate.ok) { flash(gate.error, true); return; }
        const posted = inReady.value.map(l => makeEntry({
          // ⚠️ ใช้นิติบุคคลกับ PO ของบรรทัดนั้นก่อนเสมอ ค่อยตกมาที่หัวจอ
          // ไฟล์ใบเดียวมีหลาย PO และมีสองโรงงานปนกันได้ ถ้าเขียนเป็นตัวเดียวกันหมด
          // ยอดจะข้ามโรงงานและผูกผิดใบโดยไม่มีอะไรเตือน
          entity: l.entity || entity.value, kind: 'receive', material_code: l.code, qty: Number(l.qty),
          // ช่องวันที่ล้างจนว่างได้ — ล็อตต้องไม่หลุดเป็น (ไม่ระบุ) เงียบ ๆ ใช้วันนี้แทน (ผู้ตรวจ #108)
          lot: receiveLot(l.lot, inH.date || todayLocal()) || '(ไม่ระบุ)', doc_kind: 'po', doc_ref: l.po || inH.po, part_no: l.pn || inH.pn,
          at: atFrom(inH.date),
          person: inH.person, device: device.value,
          expiry_date: l.expiry || '', reqmt_qty: l.reqmt, issued_qty: l.issued,
          note: fileNote(inFile.value, l.tag)      // ชื่อไฟล์ + ป้ายเอกสาร — ตามรอย + กันรับซ้ำ (ห้ามลบท่อนป้าย)
        }));
        await db.put('entries', posted);
        entries.value.push(...posted);
        db.announce('entries');
        const where = inPos.value.length > 1 ? `${inPos.value.length} PO` : `PO ${inPos.value[0] || ''}`;
        flash(`บันทึกรับเข้า ${posted.length} รายการ · ${where}`);
        // เก็บ Kit List ของไฟล์ด้วย หน้าจ่ายออกจะได้เห็นยอดที่ Delta ส่งมา (เจ้าของสั่ง 22 พ.ย. 2026 · กฎอยู่ใน po-kit.js)
        // try ของตัวเอง — รับเข้าบันทึกไปแล้ว ถ้าตกไป catch ข้างนอกจะดูเหมือนบันทึกไม่สำเร็จ (บทเรียนผู้ตรวจ #101)
        if (inFile.value) try {
          const keep = kitsToKeep(inKitRows, kits.value, posted.map(e => e.doc_ref)).map(plain);
          if (keep.length) { await db.put('kits', keep); kits.value.push(...keep); }
        } catch (err) { flash('รับเข้าบันทึกแล้ว แต่เก็บ Kit List ไม่สำเร็จ: ' + err.message, true); }
        if (inFile.value) {
          // ⚠️ กางจากไฟล์ = ของอาจทยอยมา (เจ้าของ 23 ก.ย. 2026 "แล้วแต่รอบ ไม่แน่นอน")
          // บรรทัดที่ยังไม่ได้รับต้องคาไว้บนจอ ไม่ใช่ล้างทั้งใบแล้วให้ไปอัปโหลดไฟล์ใหม่
          const done = new Set(inReady.value.map(l => l.k));
          inLines.value = inLines.value.filter(l => !done.has(l.k));
          // เหลือแต่บรรทัดที่ล็อก (รับจากไฟล์นี้ครบแล้ว) หรือยอดไฟล์ปัดเป็นศูนย์ = จบไฟล์ (kitLineOpen)
          if (!inLines.value.some(kitLineOpen)) { inLines.value = []; inFile.value = ''; inFileMsg.value = ''; }
          else inFileMsg.value = 'เหลือบรรทัดที่ยังไม่ได้รับ ' + inLines.value.filter(kitLineOpen).length + ' บรรทัด';
        } else {
          inLines.value = []; bomHint.value = ''; inH.po = ''; inH.pn = ''; inH.order = null;
          inShownPo = '';   // บันทึกแล้วจอว่าง ไม่มีบรรทัดของใบไหนเหลือ — ลืมใบเดิม ไม่งั้นบรรทัดที่คีย์ต่อจะถูกล้างตอนใส่ PO ใหม่
        }
      } catch (err) { flash(err.message, true); }
      finally { inSaving.value = false; }
    }

    function addFromLine(l) {
      edit.value = { _new: true, material_code: l.code, description: '', unit: '',
                     category: 'OTHER', requires_expiry: false, active: true };
      tab.value = 'mat';
      flash('กรอกชื่อกับหน่วยแล้วกดบันทึก จากนั้นกลับมาหน้ารับเข้าได้เลย');
    }

    // ── จ่ายออก ────────────────────────────────────────────────────
    // ทำเป็นใบเหมือนหน้ารับเข้า — ใส่เลข PO แล้วกางรายการขึ้นมาให้คีย์ทีเดียวจบ
    // ของเดิมคีย์ได้ทีละรหัส ซึ่งแปลว่างานเบิกหนึ่งใบต้องกดบันทึกสิบกว่ารอบ
    const outH = reactive({ po: '', pn: '', order: null, date: todayLocal(), person: '' });
    const outLines = ref([]);
    const outHint = ref('');

    function outBlank(code = '') {
      return { k: 'O' + (++lineSeq), code, desc: '', unit: '', reqmt: null, issued: null,
               qty: null, lot: '', inferred: false, known: false };
    }
    // บรรทัดสูตรของ P/N บนหัวใบจ่ายออก — ตัวเดียวกับที่หน้ารับเข้าใช้ (#78)
    const outBomRows = computed(() => outH.pn ? activeBomRowsOf(bom.value, outH.pn, poSince(outH.po)) : []);

    function fillOutLine(l) {
      const m = matOf(l.code);
      l.known = !!m;
      l.desc = m ? m.description : '';
      l.unit = m ? m.unit : '';
      // ยอดตามสูตรมาจาก BOM ทุกแถว ไม่ว่าแถวนั้นจะมาจากไหน (เจ้าของ 16 ก.ย. 2026)
      l.reqmt = reqmtOf(outBomRows.value, l.code, outH.order);
      l.issued = outSentOf(l.code);   // "Delta ส่งมา" ทุกแถว ไม่ว่าแถวนั้นจะมาจากไหน
    }
    /* ยอดที่ Delta ส่งมาของ PO บนหัวจอ — Kit List ที่เก็บไว้ก่อน · รหัสที่ไม่มี Kit List ใช้ยอดที่จดตอนรับเข้า (deltaSentOfPo · เจ้าของสั่ง 22 พ.ย. 2026) */
    const outSent = computed(() => outH.po && entity.value
      ? deltaSentOfPo({ kits: kits.value, entries: entries.value, entity: entity.value, po: outH.po }) : null);
    const outSentOf = code => (outSent.value && outSent.value.has(normCode(code))) ? outSent.value.get(normCode(code)) : null;
    const addOutLine = () => outLines.value.push(outBlank());

    /* ยอดของ PO บนหัวจอ — รับ − ส่งคืน Delta − จ่ายออก ของใบนี้ (core/balance.js · เจ้าของสั่ง 16 พ.ย. 2026)
     * มีเลข PO = คงเหลือ/หลังจ่าย/คำเตือนติดลบ คิดจากยอดของใบนี้ จะได้ไม่เบิกปนข้าม PO
     * ไม่มีเลข PO (เบิกทีละรายการ) = ใช้ยอดคงคลังรวมเหมือนเดิม */
    const outPoStock = computed(() =>
      outH.po && entity.value ? poStockOf(entries.value, entity.value, outH.po) : null);
    const outPoOf = l => (outPoStock.value && l.code && outPoStock.value.get(normCode(l.code))) || null;
    /** จ่ายแล้วตามใบนี้ทุกรอบ · null = ไม่ได้ใส่เลข PO */
    const outIssuedOf = l => outPoStock.value ? (outPoOf(l)?.issued || 0) : null;
    /** ยังต้องจ่ายอีก = ตามสูตร − จ่ายแล้ว · null ถ้ายังไม่รู้ยอดตามสูตรหรือไม่ได้ใส่ PO */
    const outLeftOf = l => outPoStock.value ? stillToIssue(l.reqmt, outIssuedOf(l)) : null;

    /** ยอดคงเหลือของบรรทัดนี้ ณ ตอนนี้ — ของ PO บนหัวจอถ้ามี ไม่งั้นยอดคงคลังรวม */
    const outBalOf = l => {
      if (!l.code || !entity.value) return 0;
      if (outPoStock.value) return outPoOf(l)?.bal || 0;
      return bookBalances.value.get(normCode(l.code)) || 0;
    };
    const outAfterOf = l =>
      Math.round((outBalOf(l) - (Number(l.qty) || 0)) * 1e5) / 1e5;

    /** ระบบเดาให้ว่าน่าจะหยิบจากล็อตไหน — ของเก่าก่อน */
    // มีเลข PO = เดาล็อตและป้าย "ของไม่พอ" จากของของใบนี้ ให้ตรงกับคอลัมน์คงเหลือ PO (เจ้าของสั่ง 16 พ.ย. 2026)
    const outSuggestOf = l =>
      l.code && Number(l.qty) > 0 && entity.value
        ? suggestLots(entries.value, entity.value, normCode(l.code), Number(l.qty), outH.po) : null;
    function useSuggested(l) {
      const s = outSuggestOf(l);
      if (s && s.picks.length) { l.lot = s.picks[0].lot; l.inferred = true; }
    }

    /**
     * กางรายการที่ต้องเบิกของใบนี้ — ใช้ที่มาชุดเดียวกับหน้ารับเข้า
     * Kit List บอกว่า Delta จ่ายอะไรมาให้ PO นี้ ซึ่งก็คือของที่ต้องเบิกไปผลิต
     * ถ้ายังไม่มี Kit List ก็กางจากสูตรตามจำนวนสั่ง
     */
    /**
     * เติมรหัสที่เคยรับเข้ากับ PO นี้แต่ไม่อยู่ในรายการที่กาง — ให้หน้าจ่ายออกเห็นชุดเดียวกับหน้ารับเข้า (#78)
     *
     * เจ้าของเลือก 15 ก.ย. 2026: เติมแถวแต่ **ปล่อยยอดเบิกว่าง** ให้คีย์เองเฉพาะของที่หยิบไปใช้จริง
     * ถ้าตั้งยอดเท่าที่รับมา ของที่เคยเบิกไปแล้วบางส่วนจะถูกบันทึกเบิกซ้ำเมื่อพนักงานไม่ได้แก้
     * แถวที่ยอดว่างไม่อยู่ใน outReady จึงไม่ถูกบันทึกจนกว่าจะคีย์ยอด
     * คืนจำนวนแถวที่เติม
     */
    function addReceivedToOut() {
      if (!outH.po || !entity.value) return 0;
      const recv = receivedOfDoc(entries.value, entity.value, outH.po);
      const extra = receivedOutsideList(recv, outLines.value.map(l => l.code));
      for (const { code } of extra) {
        const l = outBlank(code);
        fillOutLine(l);
        l.fromRecv = true;                        // ป้ายบนจออย่างเดียว ไม่ถูกบันทึกลงสมุด
        outLines.value.push(l);
      }
      // นับแถวที่เติมไว้ทั้งหมดบนจอ ไม่ใช่แค่ที่เพิ่งเติมรอบนี้ — กางซ้ำในใบเดิมแถวอยู่แล้ว ข้อความบอกจำนวนต้องไม่หาย (ผู้ตรวจรอบสามของ #79)
      return outLines.value.filter(l => l.fromRecv).length;
    }
    const extraOutHint = n =>
      n ? ` · อีก ${n} รายการเคยรับเข้ากับ PO นี้แต่ไม่อยู่ในรายการ — ใส่ยอดเบิกเองถ้าหยิบไปใช้` : '';

    // เลข PO ที่รายการบนจอหน้าจ่ายออกเป็นของใบนั้น — ใช้ตัดสินว่า "เปลี่ยนใบ" จริงไหม
    let outShownPo = '';
    function expandOut() {
      const poSwitched = switchedPo(outShownPo, outH.po);
      outShownPo = nextShownPo(outShownPo, outH.po);
      const kit = outH.po ? kitLinesOfPo(kits.value, outH.po) : [];
      const rows = outBomRows.value;
      const order = Number(outH.order) || 0;

      if (kit.length) {
        if (!outH.pn && kit[0].pn) outH.pn = kit[0].pn;
        outLines.value = kit.map(k => {
          const l = outBlank(String(k.code));
          fillOutLine(l);
          if (!l.known) { l.desc = k.desc; l.unit = k.unit; }
          // ไม่ตั้งยอดเบิกให้ แม้ใบนี้มี Kit List (เจ้าของ 16 ก.ย. 2026)
          // ของที่เบิกทำ P/N หนึ่งไม่ได้จ่ายครบทุกรหัสในรอบเดียว ยอดที่ตั้งให้ทั้งใบกลายเป็นงานนั่งลบ
          // ยอดที่ Delta จ่ายมาโชว์ไว้ในคอลัมน์ของมันเอง ให้ดูเทียบได้โดยไม่ถูกบันทึกเอง — fillOutLine เติมให้ (outSentOf)
          return l;
        });
        outHint.value = `ดึงจาก Kit List ${kit.length} รายการ — ใส่ยอดเบิกตามที่หยิบจริง`
          + extraOutHint(addReceivedToOut());
        return;
      }
      if (!rows.length) {
        // เปลี่ยนไปใบที่ไม่มีทั้ง Kit List และสูตร — ล้างบรรทัดของใบก่อน ไม่งั้นรหัสของใบใหม่ถูกเติมต่อท้ายใบเก่า (#78)
        // ล้างเฉพาะตอนเลข PO เปลี่ยน — แก้ P/N หรือจำนวนสั่งในใบเดิม บรรทัดที่คีย์เองต้องอยู่ (เจ้าของเลือก 15 ก.ย. 2026)
        if (poSwitched) outLines.value = [];
        // P/N นี้ไม่มีสูตร — ยอดตามสูตรของบรรทัดที่ค้างบนจอต้องหายตาม
        for (const l of outLines.value) l.reqmt = reqmtOf(rows, l.code, outH.order);
        outHint.value = (outH.po
          ? `ยังไม่มีทั้ง Kit List ของ PO ${outH.po} และสูตรของ ${outH.pn || '(ยังไม่ใส่ P/N)'} — คีย์เองได้`
          : 'ใส่เลข PO หรือ P/N แล้วโปรแกรมจะกางรายการให้')
          + extraOutHint(addReceivedToOut());
        return;
      }
      outLines.value = rows.map(r => {
        const l = outBlank(String(r.code));
        fillOutLine(l);
        if (!l.known) { l.desc = r.desc; l.unit = r.unit; }
        // ไม่ตั้งยอดเบิกตามสูตรให้ — เจ้าของเลือก 15 ก.ย. 2026 (#78)
        // ตั้งแต่ช่อง PO เติม P/N กับจำนวนสั่งให้เอง แค่คีย์ PO ก็กดบันทึกยอดตามสูตรทั้งใบได้ โดยไม่มีใครดูของจริง
        // ทาง Kit List ยังตั้งยอดตามที่ Delta จ่ายมาเหมือนเดิม เพราะเป็นยอดจากเอกสาร ไม่ใช่ยอดคำนวณ
        return l;
      });
      outHint.value = `กางสูตร ${rows.length} รายการ`
        + (outH.po ? ` · ยังไม่มี Kit List ของ PO ${outH.po} จึงใช้สูตรแทน` : '')
        + (order ? ` · คิดจากจำนวนสั่ง ${order}` : ' · ใส่จำนวนสั่งเพื่อให้คำนวณยอดตามสูตร')
        + ' · ใส่ยอดเบิกตามที่หยิบจริง'
        + extraOutHint(addReceivedToOut());
    }

    const outReady = computed(() => outLines.value.filter(l => l.code && Number(l.qty) > 0));
    // รหัสที่จะจ่ายเกินของที่มี — บันทึกไม่ได้ (INVARIANTS A4 · core/balance.js overIssue)
    const outOver = computed(() => overIssue(outReady.value, code => outBalOf({ code }), normCode));

    /* bubble รหัสที่ไม่มีในทะเบียน → ปุ่ม "ตั้งทะเบียน" ไปหน้าทะเบียนพร้อมเปิดฟอร์มเพิ่มรหัส (เจ้าของขอ 29 พ.ย. 2026)
     * เติมรหัส + ชื่อ / หน่วยจาก BOM ให้ · หมวดเดาจากชื่อด้วย watch ตัวเดิม (categorize) · คนตรวจแล้วกดบันทึกเอง */
    function addUnknownMat(u) {
      edit.value = { _new: true, material_code: u.code, description: u.bomDesc || '', unit: u.bomUnit || '',
                     category: 'OTHER', requires_expiry: false, active: true };
      tab.value = 'mat';
      window.scrollTo(0, 0);
    }

    function addFromOutLine(l) {
      edit.value = { _new: true, material_code: l.code, description: '', unit: '',
                     category: 'OTHER', requires_expiry: false, active: true };
      tab.value = 'mat';
    }

    async function saveOut() {
      if (!outH.person) { flash('ยังไม่ได้ใส่ชื่อผู้เบิก', true); return; }
      if (futureBlocked(outH.date)) return;
      if (!outReady.value.length) { flash('ยังไม่มีบรรทัดที่กรอกจำนวน', true); return; }
      // ห้ามจ่ายเกินของที่มี — INVARIANTS A4 (เจ้าของสั่ง 25 พ.ย. 2026)
      // เดิมเตือนแล้วให้ยืนยัน พนักงานจึงจ่ายไปก่อนแล้วค่อยตามคีย์รับเข้า · ของมาแล้วต้องคีย์รับเข้าก่อน
      if (outOver.value.length) { flash(`จ่ายเกินของที่มี ${outOver.value.length} รายการ — ยังไม่ได้บันทึก`, true); return; }
      try {
        // เวลาเดียวต่อการบันทึก — คิดก่อน map (ผู้ตรวจรอบ 4 ข้อ 1)
        // atFrom หยิบมิลลิวินาทีของนาฬิกาขณะนั้น ถ้าเรียกใหม่ทุกบรรทัด บรรทัดที่ 2 ขึ้นไป
        // จะมี at ต่างจากรายการล้างเศษ แล้ว fracTwins ผูกคู่ไม่เจอ (ยกเลิกจ่ายออกแล้วเศษค้าง)
        const at = atFrom(outH.date);
        const posted = outReady.value.map(l => makeEntry({
          entity: entity.value, kind: 'issue', material_code: l.code, qty: Number(l.qty),
          lot: l.lot, lot_inferred: l.inferred && !!l.lot,
          doc_kind: outH.po ? 'po' : '', doc_ref: outH.po, part_no: outH.pn,
          at, person: outH.person, device: device.value
        }));
        await db.put('entries', posted);
        entries.value.push(...posted);
        // ล้างเศษ PO (เจ้าของเคาะ 22 พ.ย. 2026) — ตรรกะอยู่ที่ fracSweep · พลาดก็ไม่ทำให้จ่ายออกดูเหมือนล้ม
        let crumbs = [], crumbErr = '';
        if (outH.po) try {
          crumbs = fracSweep(entries.value, entity.value, outH.po, posted.map(e => e.material_code), fracTolAt,
                             { person: outH.person, device: device.value, at, part_no: outH.pn });
          if (crumbs.length) { await db.put('entries', crumbs); entries.value.push(...crumbs); }
        } catch (err) { crumbs = []; crumbErr = err.message; }
        db.announce('entries');
        flash(`บันทึกจ่ายออก ${posted.length} รายการ`
              + (outH.po ? ` · PO ${outH.po}` : '') + (crumbs.length ? ` · ล้างเศษ ${crumbs.length} รายการ` : '')
              + (crumbErr ? ' · ล้างเศษไม่สำเร็จ: ' + crumbErr : ''), !!crumbErr);
        // เลข PO ยังอยู่บนหัวจอ — จำนวนสั่งต้องเป็นของใบนั้น ไม่ใช่ว่าง (ผู้ตรวจ #170 รอบ 2 ข้อ 1)
        // ถ้าล้างเป็นว่าง จ่ายรอบสองของใบเดิม "ตามสูตร" กับ "ยังต้องจ่าย" ว่างจนกว่าจะสลับ PO ไปมา
        outLines.value = []; outHint.value = ''; outH.order = outOrderOfPo();
        outShownPo = '';  // บันทึกแล้วจอว่าง — ลืมใบเดิม ไม่งั้นบรรทัดที่คีย์ต่อจะถูกล้างตอนเปลี่ยน PO (#78)
      } catch (err) { flash(err.message, true); }
    }

    // ── ของเสีย · คืนของ · ปรับยอด ─────────────────────────────────
    // สามชนิดนี้คือส่วนที่ v1 ไม่มีเลย พนักงานจึงต้องเอาไปแอบใส่ในจ่ายออก
    // ผลคือยอด "จ่ายออก" ในรายงานปนของเสียอยู่ข้างใน แยกกันไม่ออกย้อนหลัง
    const mk = reactive({ kind: 'scrap', code: '', qty: null, counted: null,
                          lot: '', po: '', part_no: '', reason: '', note: '',
                          date: todayLocal(), person: '' });

    const mkDef = computed(() => KINDS[mk.kind]);
    const mkReasons = computed(() => (REASONS[mk.kind] || []).filter(r => !r.auto));   // ล้างเศษ = ระบบทำเอง ไม่ให้เลือก
    const mkMat = computed(() => matOf(mk.code));
    const mkUnit = computed(() => (mkMat.value || {}).unit || '');
    const mkBook = computed(() =>
      mk.code && entity.value ? (bookBalances.value.get(normCode(mk.code)) || 0) : 0);
    const mkLots = computed(() =>
      mk.code && entity.value ? lotsOf(entries.value, entity.value, normCode(mk.code)) : []);

    /** ปรับยอด: ส่วนต่างที่จะเขียนลงสมุด — แสดงให้เห็นก่อนกดบันทึกเสมอ */
    const mkDelta = computed(() => {
      if (mk.kind !== 'adjust' || mk.counted === null || mk.counted === '') return null;
      return Math.round((Number(mk.counted) - mkBook.value) * 1e5) / 1e5;
    });
    const mkAfter = computed(() => {
      if (mk.kind === 'adjust') return mkDelta.value === null ? mkBook.value : Number(mk.counted);
      const q = Number(mk.qty) || 0;
      return Math.round((mkBook.value + (mkDef.value.sign * q)) * 1e5) / 1e5;
    });

    const mkReady = computed(() => {
      if (!mk.code || !mk.person || !mk.reason) return false;
      if (mk.reason === 'other' && !mk.note.trim()) return false;
      return mk.kind === 'adjust'
        ? (mk.counted !== null && mk.counted !== '' && isFinite(Number(mk.counted)))
        : Number(mk.qty) > 0;
    });

    // เหตุผลของแต่ละชนิดเป็นคนละชุด ถ้าไม่ล้างจะเหลือค่าเดิมที่ใช้กับชนิดใหม่ไม่ได้
    // แล้วจะไปตกตอน makeEntry ซึ่งสายเกินไปที่จะบอกพนักงาน
    watch(() => mk.kind, () => { mk.reason = ''; });
    function onMkCode() { mk.lot = ''; }
    /** ของเสียอ้าง PO — เติม P/N จากไฟล์ PO รายวันให้ (ช่อง Old Po. ของใบสั่งซื้อทดแทน · เจ้าของเคาะ 2 ต.ค. 2026) */
    function onMkPo() {
      const h = poHeader(pos.value, mk.po);
      if (h && h.pn) mk.part_no = h.pn;
      checked.mkPo = mk.po;
    }
    /* ป้ายเตือนขึ้นตอนออกจากช่อง (@change) ไม่ใช่ทุกตัวอักษร — ไม่งั้นป้ายโผล่/หายตลอดตอนพิมพ์ ช่องข้าง ๆ กระพริบ
     * (ผู้ตรวจ #119 รอบ 2 ข้อ 2) · จำค่าที่ตรวจล่าสุดไว้ แก้ช่องใหม่แล้วป้ายหายจนกว่าจะออกจากช่องอีกครั้ง */
    const checked = reactive({ mkPo: '', fbmPo: '', fbmCode: '' });
    // dropdown ช่อง PO ที่เสีย — PO ที่เพิ่งคีย์ของเสียไว้ขึ้นก่อน (ตรรกะอยู่ที่ master/follow.js)
    const scrapPos = computed(() => scrapPoSuggest(entries.value, entity.value, posVisible.value));
    /** เตือน ไม่บล็อก (A4) — PO ที่ไม่มีในรายการ PO / รหัสที่ไม่มีในทะเบียน มักคือพิมพ์ผิด */
    const poUnknown = po => !!(po && !poHeader(pos.value, po));

    async function saveMisc() {
      if (futureBlocked(mk.date)) return;
      try {
        // จับยอดเดิมไว้ก่อน — mkBook คำนวณสดจากสมุด พอเขียนรายการลงไปแล้วมันจะเป็นยอดใหม่ทันที
        const was = mkBook.value;
        const base = {
          entity: entity.value, kind: mk.kind, material_code: mk.code,
          lot: mk.lot, part_no: mk.part_no, reason_code: mk.reason, note: mk.note.trim(),
          // PO เก็บเฉพาะของเสีย — ใบสั่งซื้อทดแทนต้องรู้ว่าเสียจากงานของ PO ไหน
          ...(mk.kind === 'scrap' && mk.po ? { doc_kind: 'po', doc_ref: mk.po } : {}),
          at: atFrom(mk.date),
          person: mk.person, device: device.value
        };
        const e = mk.kind === 'adjust'
          ? makeEntry({ ...base, counted_qty: Number(mk.counted), book_qty: mkBook.value })
          : makeEntry({ ...base, qty: Number(mk.qty) });
        // ยอดติดลบเตือนได้แต่ห้ามบล็อก — INVARIANTS A4
        if (mkAfter.value < 0 &&
            !confirm(`ยอดจะติดลบเป็น ${mkAfter.value}\nยืนยันบันทึกไหม`)) return;
        await db.put('entries', e);
        entries.value.push(e);
        db.announce('entries');
        flash(mk.kind === 'adjust'
          ? `ปรับยอด ${mk.code} จาก ${was} เป็น ${mk.counted} แล้ว`
          : `บันทึก${mkDef.value.label} ${mk.qty} ${mkUnit.value} แล้ว`);
        mk.qty = null; mk.counted = null; mk.lot = ''; mk.note = '';
        /* ล้าง PO ทุกครั้งที่บันทึกสำเร็จ ไม่ค้างค่าเดิม — ของชิ้นถัดไปอาจเป็นงานของอีกใบ (เจ้าของเคาะ 2 ต.ค. 2026)
         * ⚠️ ล้างนอกเงื่อนไขชนิด: ฟอร์มนี้ใช้ร่วมกันสามชนิด พิมพ์ PO ตอนของเสียแล้วสลับไปบันทึกคืนของ/ปรับยอด
         * PO จะค้างรอสวมของเสียใบถัดไป = Old Po. ผิดใบ (ผู้ตรวจ #119 รอบ 6 ข้อ 1)
         * ช่องนี้มีแต่ของเสียที่เห็นและที่เขียนลงสมุด การล้างตอนบันทึกชนิดอื่นจึงไม่กระทบอะไร */
        mk.po = '';
        // P/N ยังคงค่าไว้ข้ามการบันทึกตามพฤติกรรมเดิมของหน้านี้ (คีย์คืนของหลายบรรทัดของ P/N เดียวกัน)
        if (mk.kind === 'scrap') { mk.part_no = ''; }
      } catch (err) { flash(err.message, true); }
    }

    // ── ยกเลิกรายการ ───────────────────────────────────────────────
    // สมุดเขียนเพิ่มได้อย่างเดียว ห้ามลบ — INVARIANTS B
    // รายการที่ยกเลิกไม่นับเข้ายอด แต่ยังต้องเห็นได้ว่าเคยมีและใครสั่งยกเลิกเพราะอะไร
    const voidBox = reactive({ row: null, reason: '', by: '' });
    function askVoid(r) { voidBox.row = r; voidBox.reason = ''; voidBox.by = ''; }

    /**
     * ยกเลิกรายการที่อยู่ "ก่อน" การปรับยอด = ต้องเตือน
     *
     * ส่วนต่างของการปรับยอดถูกแช่แข็งไว้ตั้งแต่ตอนบันทึก และตั้งใจให้เป็นแบบนั้น
     * (ถ้าคำนวณใหม่ตอนอ่าน ยอดในอดีตจะขยับเองเมื่อมีรายการแทรกทีหลัง — ดู core/ledger.js)
     * ผลข้างเคียงคือถ้ายกเลิกรายการเก่ากว่า ยอดใหม่จะไม่ตรงกับที่เคยนับได้อีกต่อไป
     * ระบบแก้ให้เองไม่ได้ จึงต้องบอกให้คนตัดสินใจ ไม่ใช่เงียบแล้วปล่อยให้ตัวเลขเพี้ยน
     */
    const voidAfterAdjust = computed(() => {
      const r = voidBox.row;
      if (!r) return null;
      const c = normCode(r.material_code);
      const later = entries.value.filter(e =>
        e.entity === r.entity && !e.voided && e.kind === 'adjust'
        && normCode(e.material_code) === c && e.at > r.at
        && !voidTwins.value.some(t => t.id === e.id));   // ล้างเศษที่ถูกยกเลิกไปพร้อมกัน ไม่ต้องเตือน (ขึ้นข้อความของมันเองแล้ว)
      return later.length ? later[later.length - 1] : null;
    });
    // ล้างเศษที่ทำตอนหรือหลังรายการนี้ (และใบที่คู่กัน) — ยกเลิกไปด้วยกัน (เจ้าของเคาะ 23 พ.ย. · ส่งคืน / รับเข้า 5 ธ.ค. 2026 · ตรรกะ fracTwinsOf)
    // ชุดเดียวกับที่ voidBundle ยกเลิกจริง — แยกกันเมื่อไหร่ กล่องบอกอย่าง ทำจริงอีกอย่าง
    const voidTwins = computed(() => {
      const src = voidBox.row && entries.value.find(e => e.id === voidBox.row.id);
      return src ? fracTwinsOf(entries.value, [src, ...voidPairs.value]) : [];
    });
    /* คู่ทดแทน short ของ "คืนของ แบบ 2" (ส่งคืน ↔ รับเข้า ยอดเท่ากัน) — ยกเลิกข้างเดียวแล้วคงคลัง
     * เพี้ยนไปเท่ายอดนั้นเงียบ ๆ จึงต้องยกเลิกทั้งคู่เสมอ แบบเดียวกับล้างเศษ (ผู้ตรวจ #199 รอบ 3 ข้อ 1)
     * แยก computed จาก voidTwins เพราะข้อความในกล่องคนละเรื่องกัน (ล้างเศษโชว์ส่วนต่าง · คู่นี้โชว์ PO ปลายทาง) */
    const voidPairs = computed(() => voidBox.row ? pairTwins(entries.value, entries.value.find(e => e.id === voidBox.row.id)) : []);
    /* เรื่อง over / short ที่ผูกใบที่จะยกเลิกไว้ — ถอยยอดตาม (เจ้าของเลือกแบบ ก · 2 ธ.ค. 2026 · ตรรกะ storiesOfVoid)
     * โชว์ยอดก่อน → หลัง ในกล่องก่อนกด · คิดจากใบที่กด + ใบที่ยกเลิกตาม ชุดเดียวกับที่ doVoid ยกเลิกจริง */
    const voidStories = computed(() => {
      const src = voidBox.row && entries.value.find(e => e.id === voidBox.row.id);
      if (!src) return [];
      return storiesOfVoid([src, ...voidTwins.value, ...voidPairs.value], shorts.value)
        .map(after => ({ after, before: shorts.value.find(f => f.id === after.id) }));
    });
    /* ยกเลิกรายการพร้อมของที่ผูกคู่กัน (ล้างเศษ · คู่ทดแทน short) — Log กับปุ่ม "จ่ายเกิน" หน้ายอดคงคลังใช้ตัวเดียวกัน
     * แยกเมื่อไหร่ ทางหนึ่งจะยกเลิกครึ่งเดียวแล้วคงคลังเพี้ยนเงียบ ๆ */
    function voidBundle(src, by, reason) {
      const v = voidEntry(src, { by, reason });
      const mates = pairTwins(entries.value, src);
      const tw = fracTwinsOf(entries.value, [src, ...mates]).map(t => voidEntry(t, { by, reason: `ยกเลิกตามรายการที่ถูกยกเลิก: ${reason}` }));
      const pr = mates.map(t => voidEntry(t, { by, reason: `ยกเลิกคู่ทดแทน short ที่คู่กัน: ${reason}` }));
      return { v, tw, pr, all: [v, ...tw, ...pr] };
    }
    async function doVoid() {
      try {
        const src = entries.value.find(e => e.id === voidBox.row.id), by = voidBox.by.trim(), reason = voidBox.reason.trim();
        const { tw, pr, all } = voidBundle(src, by, reason);
        await db.put('entries', all);
        for (const x of all) entries.value.splice(entries.value.findIndex(e => e.id === x.id), 1, x);
        db.announce('shorts');   // สมุด + เรื่อง (ดู db.onChange)
        // เรื่องที่ผูกใบเหล่านี้ไว้ถอยตาม — ไม่งั้นยังขึ้น คืนแล้ว / มาแล้ว ทั้งที่สมุดถอยไปแล้ว
        const st = storiesOfVoid(all, shorts.value, { by });
        for (const s of st) await fsPut(s);
        flash('ยกเลิกรายการแล้ว' + (tw.length ? ` พร้อมล้างเศษที่คู่กัน ${tw.length} รายการ` : '')
              + (pr.length ? ` พร้อมใบที่คู่กัน ${pr.length} รายการ — คงคลังไม่ขยับ` : '')
              + (st.length ? ` · เรื่อง over / short กลับมาค้าง ${st.length} เรื่อง` : '')
              + ' — ยังอยู่ในสมุดให้ตรวจย้อนหลังได้');
        voidBox.row = null;
      } catch (err) { flash(err.message, true); }
    }

    // ── ยอดคงคลัง และการ์ด ─────────────────────────────────────────
    const balQ = ref('');
    const balZero = ref(false);
    const cardCode = ref('');        // เปิดการ์ดของรหัสไหนอยู่
    const traceOf = ref('');         // กำลังตามรอยล็อตไหน

    /** วันที่เคลื่อนไหวล่าสุดและจำนวนบรรทัดของแต่ละรหัส — ใช้แสดงผลอย่างเดียว */
    const balStats = computed(() => {
      const m = new Map();
      if (!entity.value) return m;
      for (const e of entries.value) {
        if (e.entity !== entity.value || !alive(e)) continue;
        const c = normCode(e.material_code);
        const a = m.get(c) || { last: '', lines: 0 };
        a.lines++;
        if (e.at > a.last) a.last = e.at;
        m.set(c, a);
      }
      return m;
    });

    const balAll = computed(() => {
      const rows = [];
      for (const [code, qty] of bookBalances.value) {
        const m = matOf(code);
        const s = balStats.value.get(normCode(code)) || { last: '', lines: 0 };
        rows.push({ code, qty, known: !!m,
                    desc: m ? m.description : '', unit: m ? m.unit : '',
                    category: m ? m.category : '', last: s.last, lines: s.lines });
      }
      return rows.sort((a, b) => a.code.localeCompare(b.code));
    });

    const balShown = computed(() => {
      const t = balQ.value.trim().toUpperCase();
      // รายรหัส = เคมี · TERMINAL · SOLDER · TUBE · TAPE (เจ้าของสั่ง 28 พ.ย. 2026) · กฎอยู่ที่ isPoolItem
      // ตั้งแต่ 3 ธ.ค. 2026 กลุ่มนี้ขึ้นหน้าราย P/N และคิด Short / Over เหมือนของอื่น (Delta ไม่ยอมให้ยกเว้น) — หน้านี้เป็นแค่ทางลัดดูรายรหัส
      const pool = balAll.value.filter(r =>
        (balZero.value || r.qty !== 0) &&
        isPoolItem(r.category, r.desc) &&
        (!t || r.code.toUpperCase().includes(t) || r.desc.toUpperCase().includes(t)));
      return { rows: pool.slice(0, SHOW_MAX), total: pool.length };
    });

    /* ยอดคงคลังราย P/N (เจ้าของสั่ง 18 พ.ย. 2026) — กาง P/N = วัตถุดิบ (รวมทุก PO) · กางวัตถุดิบ = แยกราย PO · กาง PO = รายการเคลื่อนไหว
     * ตัวคิดอยู่ที่ poStocks / poMoves (core/balance.js) กับ stockPnRows (master/mrp.js)
     * นับเฉพาะ PO ที่ยังไม่ปิด = ใบที่แท็บ MRP ยังไม่นับว่าจบ (กฎเดียวกัน · openPoKeep) · ติ๊กแล้วรวมใบที่ปิดแล้ว
     * ใบที่ MRP ไม่มีแถวให้เลย (เลข PO ผิด · จ่ายก่อนรับ) ไม่ใช่ใบที่ปิด — openPoKeep ปล่อยผ่าน ห้ามซ่อน */
    const balView = ref('pn');
    const bpClosed = ref(false);
    /* ⚠️ สี่ตัวนี้ต้องเป็น reactive ไม่ใช่ ref เพราะเทมเพลตส่งตัวมันเข้า flip() —
     * เทมเพลตแกะ ref ให้แล้วก่อนส่งเข้าฟังก์ชัน (กับดักเดียวกับ CLAUDE.md §8.1)
     * ส่ง ref เข้ามาจะได้อ็อบเจกต์ธรรมดา แล้ว r.value เป็น undefined เงียบ ๆ เพราะ
     * vue.global.prod.js ไม่เตือน → กดแถวแล้วไม่กางอะไรเลยทั้งสี่ชั้น (ผู้ตรวจ #175 รอบ 3 ข้อ 1)
     * reactive ถูกส่งต่อเป็นพร็อกซีตัวเดิม เขียนทับคีย์ได้ตรง ๆ — แบบเดียวกับ fold / toggleFold */
    const bpOpen = reactive({}), bpCode = reactive({}), bpLine = reactive({}), bpFull = reactive({});
    const bpKey = (a, b) => a + '|' + b;
    const flip = (o, k) => { o[k] = !o[k]; };
    const bpOpenPos = computed(() => (mrpErr.value ? null : openPoKeep(mrpAll.value)));
    /* รายการหน้ารายรหัส (เคมี · TERMINAL · SOLDER · TUBE · TAPE — กฎอยู่ที่ isPoolItem) — ใช้เลือกหน้าตาการ์ดกับรายการหน้ารายรหัสเท่านั้น
     * เดิมซ่อนจากหน้าราย P/N และเรื่อง short / over (28 พ.ย.) · เจ้าของยกเลิก 3 ธ.ค. 2026 (Delta ไม่ยอม) — ห้ามเอาไปกรองที่ไหนอีก */
    const isPoolCode = c => { const m = matOf(c); return !!m && isPoolItem(m.category, m.description); };
    const bpAll = computed(() => {
      if (!entity.value) return [];
      return stockPnRows(poStocks(entries.value, entity.value), { headerOf: poIdx.value, bomRowsOf: bomIdx.value.rowsOf, catOf,
                                                                  keepPo: bpClosed.value ? null : bpOpenPos.value });
    });
    const bpShown = computed(() => {
      const q = balQ.value.trim().toUpperCase();
      // ติ๊กยอดศูนย์ = P/N ที่ของหมดแล้วก็ขึ้น · ค้นเจอรหัสที่เหลือ 0 ด้วย (เจ้าของขอ 1 ธ.ค. 2026) · กฎบรรทัดอยู่ที่ pnLineShown
      const zero = balZero.value, shown = l => pnLineShown(l, { zero });
      return bpAll.value.filter(r => (zero ? r.lines.some(shown) : !r.empty) && (!q || r.pn.toUpperCase().includes(q)
        || r.pos.some(p => p.po.toUpperCase().includes(q)) || r.lines.some(l => shown(l) && l.code.includes(q))));
    });
    /* ค้นด้วยรหัส = กาง P/N ที่มีรหัสนั้น แล้วโชว์แค่บรรทัดนั้น (เจ้าของขอ 28 พ.ย. 2026) · กฎอยู่ที่ stockPnFocus
     * กางให้เฉพาะตอนพิมพ์รหัสเต็มตัว · คนกดพับเองแล้วไม่กางกลับจนกว่าคำค้นจะเปลี่ยน (watch ยิงตอนคำค้นเปลี่ยนเท่านั้น)
     * คำค้นเปลี่ยน / ล้างช่อง = พับแถวที่คำค้นเก่ากางไว้ให้ก่อน (bpAuto) ไม่งั้นล้างช่องแล้วจอค้างกางเต็มหน้า */
    const bpFocus = computed(() => stockPnFocus(bpShown.value, balQ.value, { zero: balZero.value }));
    /* บรรทัดที่ "จะโชว์ถ้าไม่ได้ค้น" — ตัวหารของข้อความ "แสดงเฉพาะรหัสที่ค้น X จาก Y"
     * ต้องเป็นชุดเดียวกับตัวตั้ง ห้ามใช้ r.nLeft (นับแค่ live) เพราะติ๊กยอดศูนย์แล้วตัวตั้งจะมากกว่าตัวหาร (ผู้ตรวจ #225 รอบ 1 ข้อ 1) */
    const bpLineBase = r => r.lines.filter(x => bpFull[r.pn] || pnLineShown(x, { zero: balZero.value }));
    const bpLineTotal = r => bpLineBase(r).length;
    const bpLinesOf = r => {
      const base = bpLineBase(r), hit = bpFocus.value.hits.get(r.pn);
      return hit ? base.filter(l => hit.has(l.code)) : base;
    };
    let bpAuto = [];
    // ไม่ดูว่าอยู่มุมมองไหน — เคยกันไว้แล้วหลุด: สลับไปรายรหัส ล้างช่อง แล้วกลับมา แถวค้างกาง (ผู้ตรวจ #208 รอบ 1 ข้อ 1)
    // ตอนอยู่รายรหัส ตาราง P/N ไม่ได้ขึ้นจอ กาง/พับไว้ก่อนก็ไม่มีผลอะไร
    // ⚠️ ดูแค่ balQ ห้ามเอา bpFocus มาเป็นตัวที่ watch — watch รันทุกครั้งที่ของที่มันอ่านเปลี่ยน ไม่ว่าอยู่แท็บไหน
    //    bpFocus ลาก bpAll (poStocks + stockPnRows + mrpAll) มาคิดใหม่ทุกครั้งที่บันทึก → หน้ารับเข้า/จ่ายออกช้าลง ~4 เท่า (ผู้ตรวจ #208 รอบ 3 · G2)
    //    callback ของ watch ไม่นับเป็นของที่ watch ดู จึงอ่าน bpFocus ข้างในได้ (คิดเฉพาะตอนคำค้นเปลี่ยน)
    // + balZero · bpClosed: พิมพ์รหัสแล้วไม่เจอ → ติ๊กยอดศูนย์ / รวม PO ที่ปิดแล้วทีหลัง ก็กางให้ ไม่ว่าติ๊กอันไหนก่อน (1–2 ธ.ค. 2026)
    //   ref ถูก ๆ ทั้งสามตัว ไม่ลาก bpAll
    // + ตอนคำค้นเปลี่ยน พับคืนเฉพาะชั้นที่คำค้นเก่ากางให้เอง (hadPn / hadCode) — แถวที่กางอยู่ก่อนแล้ว (กางเอง · กางทั้งหมด) คงไว้
    //   ไม่งั้นกางทั้งหมด → ค้นรหัส → ล้างช่อง แล้ว P/N ที่ค้นเจอพับเองทั้งที่กางไว้ (ผู้ตรวจ #231 รอบ 2 ข้อ 2)
    watch([balQ, balZero, bpClosed], () => {
      for (const x of bpAuto) { if (!x.hadPn) bpOpen[x.pn] = false; if (!x.hadCode) bpCode[bpKey(x.pn, x.code)] = false; }
      bpAuto = bpFocus.value.exact.map(x => ({ ...x, hadPn: !!bpOpen[x.pn], hadCode: !!bpCode[bpKey(x.pn, x.code)] }));
      for (const x of bpAuto) { bpOpen[x.pn] = true; bpCode[bpKey(x.pn, x.code)] = true; }
    });
    /* กางทั้งหมด / พับทั้งหมด แบบแท็บ MRP (เจ้าของสั่ง 5 ธ.ค. 2026) — กางแค่ชั้น P/N ที่โชว์อยู่ (bpShown)
     * กางทีละ BP_OPEN_STEP แถวต่อเฟรม ให้จอวาดก้อนแรกขึ้นก่อนแล้วค่อยตามมา (ผู้ตรวจ #231 ข้อ 1)
     * bpBulk = P/N ที่ปุ่มกางทั้งหมดเป็นคนกาง (เฉพาะแถวที่ยังพับอยู่ตอนกด) → bpDraw ไม่นับแถวพวกนี้ใน keep
     *   keep ("P/N ที่กางอยู่ขึ้นทันที") จึงยังทำงานกับแถวที่กางเอง / คำค้นกาง แต่ไม่ดันทุกแถวขึ้นพร้อมกัน
     *   ตอนกลับมาจากแท็บอื่น (drawN กลับเป็น 60) — ตารางวาดทีละก้อนตามปกติ (ผู้ตรวจ #231 รอบ 2 ข้อ 1)
     * พับทั้งหมด = หยุดรอบกางที่ค้าง · พับทุกชั้น (P/N · รหัส · PO) · ล้าง bpBulk · ล้าง bpAuto
     *   ไม่งั้นเปลี่ยนคำค้นทีหลังจะไปพับ/กางแถวที่ไม่ได้กางให้ */
    const BP_OPEN_STEP = 20;
    const bpBulk = reactive({});
    let bpOpenRun = 0;
    const bpOpenAll = () => {
      const pns = bpShown.value.map(r => r.pn).filter(pn => !bpOpen[pn]), run = ++bpOpenRun;
      let i = 0;
      const step = () => {
        if (run !== bpOpenRun) return;
        for (const end = Math.min(i + BP_OPEN_STEP, pns.length); i < end; i++) { bpBulk[pns[i]] = true; bpOpen[pns[i]] = true; }
        if (i < pns.length) requestAnimationFrame(() => setTimeout(step, 0));
      };
      step();
    };
    const bpCloseAll = () => {
      bpOpenRun++;
      for (const o of [bpOpen, bpCode, bpLine, bpBulk]) for (const k of Object.keys(o)) o[k] = false;
      bpAuto = [];
    };
    const bpDraw = drawing(bpShown, r => !!bpOpen[r.pn] && !bpBulk[r.pn]);   // P/N ที่กางอยู่ขึ้นทันที (ยกเว้นแถวที่กางทั้งหมดกางให้)
    // รายการเคลื่อนไหว — คิดเฉพาะ PO × รหัสที่กางอยู่ (แถวที่พับไม่คิด)
    /* ล้างเศษของเก่า (เจ้าของเคาะ 23 พ.ย. 2026) — ปุ่มอยู่ในรายการเคลื่อนไหวของ PO ที่ค้างเศษ ไม่ทำตารางแยก
     * ตรรกะ isFracLeft / fracSweep (core/balance.js) · ตั้งแต่ #185 จ่ายออกแล้วระบบล้างให้เอง ที่เหลือคือของก่อนหน้านั้น */
    const bpFrac = (p, code) => isFracLeft(p, fracTolAt(code));
    /* กดป้าย "เศษ" หรือปุ่มล้างเศษ → กล่องกรอกวันที่ · ชื่อผู้ล้าง แบบกล่องจ่ายออก (เจ้าของสั่ง 27 พ.ย. 2026 · เดิมเป็น prompt ถามชื่อ)
     * ตัวเลขในกล่องอ่านจาก bpAll ทุกครั้ง (แบบ bpIssRow) — เครื่องอื่นล้างไปก่อน กล่องก็เห็นว่าไม่มีเศษแล้ว */
    const bpFq = reactive({ open: false, pn: '', po: '', code: '', date: '', person: '' });
    // พื้นเวลาของกล่องนี้ — ล้างเศษต้องไม่เก่ากว่าใบเข้า-ออกใบล่าสุดของ PO + รหัสนั้น (lastMoveAt · core/balance.js)
    const bpFqFloor = computed(() => (bpFq.open && entity.value ? lastMoveAt(entries.value, entity.value, bpFq.po, bpFq.code) : ''));
    function bpFracOpen(po, code, pn = '') {
      Object.assign(bpFq, { open: true, pn, po, code, date: todayLocal(), person: bpFq.person || fsBy.value });   // ชื่อจำของครั้งก่อน
    }
    const bpFqRow = computed(() => {
      if (!bpFq.open) return null;
      const r = bpAll.value.find(x => x.pn === bpFq.pn), l = r && r.lines.find(x => x.code === bpFq.code);
      return (l && l.byPo.find(x => x.po === bpFq.po)) || null;
    });
    async function bpFracClean() {
      const { po, code, pn, person, date } = bpFq;
      if (!person || !date || futureBlocked(date)) return;
      /* กันไม่ให้เกิดรายการล้างเศษที่ at เก่ากว่าใบเข้า-ออกใบล่าสุด — fracTwins ผูกคู่ไม่เจอ
       * แล้วยกเลิกใบนั้นทีหลังยอด PO จะขาดไปเท่าเศษเงียบ ๆ (ผู้ตรวจ #198 รอบ 1)
       * :min ของช่องวันที่เป็นแค่ความสะดวก กันการพิมพ์ค่าเองไม่ได้ ด่านจริงอยู่ที่นี่ · ตัวตัดสินคือ fracCleanAt (core/balance.js) */
      const t = fracCleanAt(date, bpFqFloor.value);
      if (t.err) { flash(t.err, true); return; }
      const at = t.at;
      try {
        const add = fracSweep(entries.value, entity.value, po, [code], fracTolAt, { person, device: device.value, part_no: pn, at });
        if (add.length) { await db.put('entries', add); entries.value.push(...add); db.announce('entries'); }
        bpFq.open = false;
        flash(add.length ? `ล้างเศษ ${code} ใน PO ${po} แล้ว` : 'ไม่มีเศษให้ล้างแล้ว');
      } catch (err) { flash(err.message, true); }
    }
    /* จ่ายออกทีละ PO (เจ้าของสั่ง 25 พ.ย. 2026) — ปุ่ม "จ่าย" ท้ายแถว PO ใต้วัตถุดิบ → กล่องกรอก วันที่ · ผู้จ่าย · จำนวน
     * ต่างจากปุ่มที่ถอดไปใน #178: ปุ่มนั้นแอบเติมบรรทัดลงใบเบิกค้างในหน้าจ่ายออก ที่นี่บันทึกจากกล่องนี้ตรง ๆ หนึ่งรายการ
     * กฎ (ไม่เกิน BOM สะสม · ไม่เกินของที่ PO นี้รับเข้ามา) อยู่ที่ poIssueCheck (master/mrp.js)
     * ตัวเลขในกล่องอ่านจาก bpAll ทุกครั้ง ไม่ได้จำแถวตอนกด — เครื่องอื่นซิงค์เข้ามาระหว่างกรอก ตัวเลขกับกฎก็ตามทัน */
    const bpIss = reactive({ open: false, pn: '', po: '', code: '', date: '', person: '', requester: '', qty: null, busy: false });
    function bpIssOpen(pn, po, code) {
      Object.assign(bpIss, { open: true, pn, po, code, date: todayLocal(), requester: '', qty: null });   // ผู้จ่ายจำชื่อล่าสุดไว้ · ผู้เบิกเปลี่ยนทุกครั้ง ล้างทิ้ง
    }
    const bpIssRow = computed(() => {
      if (!bpIss.open) return null;
      const r = bpAll.value.find(x => x.pn === bpIss.pn), l = r && r.lines.find(x => x.code === bpIss.code);
      return (l && l.byPo.find(x => x.po === bpIss.po)) || null;
    });
    const bpIssChk = computed(() => (bpIssRow.value ? poIssueCheck(bpIssRow.value, bpIss.qty) : null));
    /* บันทึกจ่ายออกอ้าง PO แล้วล้างเศษของ PO นั้น — กล่องจ่ายของหน้าราย P/N กับหน้ารายรหัสใช้ตัวเดียวกัน
     * parts = [{ po, qty, note? }] ลงสมุดก้อนเดียว · ทุกส่วนเวลาเดียวกัน P/N เดียวกัน
     * ผู้เรียกเช็กกฎ (poIssueCheck) กับวันอนาคต (futureBlocked) ก่อนเรียก · โยน error ให้ผู้เรียกขึ้นข้อความเอง */
    async function postPoIssues(parts, { code, pn, date, person, requester }) {
      const at = atFrom(date);   // เวลาเดียวกับล้างเศษ ให้ยกเลิกแล้วผูกคู่กันได้ (แบบ saveOut) · เรียกครั้งเดียวทุกส่วน
      const es = parts.map(p => makeEntry({ entity: entity.value, kind: 'issue', material_code: code, qty: p.qty, lot: '', lot_inferred: false,
                            doc_kind: 'po', doc_ref: p.po, part_no: pn, at, person, device: device.value,
                            note: ['ผู้เบิก: ' + requester, p.note].filter(Boolean).join(' · ') }));   // ไม่มีช่องผู้เบิกแยก — เจ้าของเลือกใส่หมายเหตุ (28 พ.ย. 2026) ไม่ต้องแก้ Apps Script
      await db.put('entries', es);
      entries.value.push(...es);
      let crumbs = [], crumbErr = '';
      try {
        for (const p of parts) crumbs.push(...fracSweep(entries.value, entity.value, p.po, [code], fracTolAt, { person, device: device.value, at, part_no: pn }));
        if (crumbs.length) { await db.put('entries', crumbs); entries.value.push(...crumbs); }
      } catch (err) { crumbs = []; crumbErr = err.message; }
      db.announce('entries');
      flash(`บันทึกจ่ายออก ${code} · ` + parts.map(p => `PO ${p.po} × ${p.qty}`).join(' · ') + (crumbs.length ? ' · ล้างเศษแล้ว' : '')
            + (crumbErr ? ' · ล้างเศษไม่สำเร็จ: ' + crumbErr : ''), !!crumbErr);
    }
    const postPoIssue = ({ po, qty, ...rest }) => postPoIssues([{ po, qty }], rest);
    async function bpIssSave() {
      const c = bpIssChk.value;
      // busy กันกดบันทึกซ้ำระหว่างรอเขียนลงเครื่อง — ระหว่างนั้นยอด PO ยังไม่ลด ด่านเกินยอดจึงยังผ่าน กดสองครั้ง = จ่ายสองใบ (29 พ.ย. 2026)
      if (bpIss.busy || !c || !c.ok || !bpIss.person || !bpIss.requester || !bpIss.date || futureBlocked(bpIss.date)) return;
      bpIss.busy = true;
      try {
        await postPoIssue({ po: bpIss.po, code: bpIss.code, pn: bpIss.pn, date: bpIss.date,
                            person: bpIss.person, requester: bpIss.requester, qty: c.qty });
        bpIss.open = false;
      } catch (err) { flash(err.message, true); }
      finally { bpIss.busy = false; }
    }
    /* จ่ายออกจากหน้ารายรหัส (เคมี · TERMINAL · SOLDER · TUBE · TAPE — isPoolItem · เจ้าของสั่ง 28 พ.ย. 2026) — ปุ่ม "จ่าย" ท้ายแถวรหัส → เลือก P/N → PO ในกล่อง
     * กฎเดียวกับปุ่มจ่ายหน้าราย P/N (poIssueCheck): ไม่เกิน BOM สะสมของ PO · ไม่เกินคงเหลือ PO · บล็อกจริง ไม่มีแบ่งไป PO อื่น
     *   (เจ้าของสั่ง 3 ธ.ค. 2026 — Delta ตรวจแล้วไม่ยอม · เลิกข้อยกเว้น A4 ของ 28 พ.ย. ที่จ่ายตามประมาณ / ตัดใบเก่าก่อน รวมเคมีด้วย)
     * แถว byPo มาจาก stockPnRows ตัวเดียวกับหน้าราย P/N (poLineOf) · รวมใบที่ปิดแล้ว เพราะกล่องนี้ให้เลือกทุกใบที่ยังมีของ */
    const ciIss = reactive({ open: false, code: '', po: '', date: '', person: '', requester: '', qty: null, all: false, busy: false, done: [] });
    const ciFold = reactive({});   // P/N ที่กางอยู่ในกล่อง — กาง P/N แล้วเห็น PO ของ P/N นั้น แบบหน้าราย P/N (เจ้าของสั่ง 28 พ.ย. 2026)
    function ciIssOpen(code) {
      Object.assign(ciIss, { open: true, code, po: '', date: todayLocal(), requester: '', qty: null, all: false, busy: false, done: [] });   // ผู้จ่ายจำชื่อล่าสุดไว้ แบบ bpIss
      for (const k of Object.keys(ciFold)) delete ciFold[k];
      if (ciIssGroups.value.length === 1) ciFold[ciIssGroups.value[0].pn] = true;   // P/N เดียว กางให้เลย
    }
    const ciStocks = computed(() => (ciIss.open && entity.value ? poStocks(entries.value, entity.value) : new Map()));
    const ciIssPos = computed(() => codePoRows(ciStocks.value, ciIss.code, poIdx.value, { all: ciIss.all }));
    const ciIssTotal = computed(() => (ciIss.open ? bookBalances.value.get(ciIss.code) || 0 : 0));   // ยอดคงคลังรวมของรหัส (ทุก PO + ที่ไม่อ้าง PO) — ตัวเดียวกับคอลัมน์คงเหลือ
    const ciIssGroups = computed(() => codePnGroups(ciIssPos.value));
    const ciIssRow = computed(() => ciIssPos.value.find(p => p.po === ciIss.po) || null);
    // stockPnRows ทุกใบ (ไม่กรองใบปิด) — คิดเฉพาะตอนกล่องจ่ายหน้ารายรหัส / กล่องแก้บนการ์ดเปิดอยู่
    const pnRowsAll = computed(() => ((ciIss.open || cdFix.open) && entity.value
      ? stockPnRows(ciIss.open ? ciStocks.value : poStocks(entries.value, entity.value), { headerOf: poIdx.value, bomRowsOf: bomIdx.value.rowsOf, catOf }) : []));
    const ciLineOf = po => poLineOf(pnRowsAll.value, po, ciIss.code);
    // จ่ายได้อีกตาม BOM ของใบ (null = ไม่รู้ยอดตาม BOM) — โชว์ในรายการ PO ให้เห็นก่อนเลือก
    const ciBomLeft = po => { const l = ciLineOf(po); return l && l.need != null ? round5(l.need - l.issued) : null; };
    const ciIssLine = computed(() => (ciIssRow.value ? ciLineOf(ciIssRow.value.po) : null));
    const ciIssChk = computed(() => (ciIssLine.value ? poIssueCheck(ciIssLine.value, ciIss.qty) : null));
    /* บันทึกแล้วกล่องไม่ปิด — จ่ายต่อให้ PO อื่นได้เลย (เจ้าของสั่ง 28 พ.ย. 2026) · ล้างแค่ PO กับจำนวน วันที่ / ผู้จ่าย / ผู้เบิกคงไว้
     * จดรายการที่บันทึกในรอบนี้ไว้โชว์ในกล่อง · busy กันกดบันทึกซ้ำระหว่างรอเขียนลงเครื่อง (กล่องยังเปิดอยู่ กดซ้ำได้ง่าย) */
    async function ciIssSave() {
      const c = ciIssChk.value, r = ciIssRow.value;
      if (ciIss.busy || !c || !c.ok || !r || !ciIss.person || !ciIss.requester || !ciIss.date || futureBlocked(ciIss.date)) return;
      ciIss.busy = true;
      try {
        await postPoIssue({ po: r.po, code: ciIss.code, pn: r.pn, date: ciIss.date, person: ciIss.person, requester: ciIss.requester, qty: c.qty });
        ciIss.done.push({ po: r.po, pn: r.pn, qty: c.qty, requester: ciIss.requester });
        Object.assign(ciIss, { po: '', qty: null });
      } catch (err) { flash(err.message, true); }
      finally { ciIss.busy = false; }
    }
    /* แก้รายการจ่ายที่เกิน (เจ้าของสั่ง 28 พ.ย. 2026) — แทนทางเดิมที่กดยอดติดลบแล้วพาไปแท็บ Log (19 พ.ย.) · เจ้าของให้ถอดทางนั้นออก — กดป้าย "จ่ายเกิน" (เกิน BOM) หรือยอดติดลบ (เกินรับเข้า) ของแถว PO
     * → เลือกรายการจ่ายที่ผิด → ใส่จำนวนที่ถูก
     * ยกเลิกรายการเดิม (ยังอยู่ในสมุด · B1) แล้วบันทึกจำนวนที่ถูกแทน วันที่ / ผู้จ่าย / หมายเหตุเดิม · 0 = ยกเลิกอย่างเดียว
     * ไม่ใช้ "คืนของ" เพราะยอดจ่ายราย PO ไม่หักคืนของ (เจ้าของเคาะ) · กฎอยู่ที่ poFixCheck (master/mrp.js) */
    const bpFix = reactive({ open: false, pn: '', po: '', code: '', id: '', qty: null, reason: '', by: '', busy: false });
    function bpFixOpen(pn, po, code) {
      Object.assign(bpFix, { open: true, pn, po, code, id: '', qty: null, reason: '' });   // ชื่อผู้แก้จำไว้
    }
    const bpFixRow = computed(() => {
      if (!bpFix.open) return null;
      const r = bpAll.value.find(x => x.pn === bpFix.pn), l = r && r.lines.find(x => x.code === bpFix.code);
      return (l && l.byPo.find(x => x.po === bpFix.po)) || null;
    });
    const bpFixList = computed(() => !bpFix.open ? [] : entries.value
      .filter(e => e.entity === entity.value && e.kind === 'issue' && alive(e) && String(e.doc_ref) === bpFix.po
                   && normCode(e.material_code) === normCode(bpFix.code))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)) || String(a.created_at).localeCompare(String(b.created_at))));
    // ยอดสะสมทีละรายการ + รายการไหนทำให้เกิน BOM / เกินรับเข้า / น่าจะคีย์ซ้ำ (เจ้าของสั่ง 28 พ.ย. 2026)
    const bpFixRows = computed(() => (bpFixRow.value ? poOverRows(bpFixList.value, bpFixRow.value, e => localDate(e.at)) : []));
    const bpFixSrc = computed(() => bpFixList.value.find(e => e.id === bpFix.id) || null);
    const bpFixChk = computed(() => (bpFixRow.value && bpFixSrc.value ? poFixCheck(bpFixRow.value, bpFixSrc.value.qty, bpFix.qty) : null));
    const bpFixWhy = computed(() => stopWhyProblem(bpFix.reason));
    /* ยกเลิกรายการจ่ายเดิม (ยังอยู่ในสมุด · B1) แล้วบันทึกจำนวนที่ถูกแทน · qty 0 = ยกเลิกอย่างเดียว · แล้วล้างเศษใหม่ถ้ายังเหลือ
     * ใช้ร่วมกันระหว่างกล่องแก้หน้าราย P/N (bpFixSave) กับปุ่มแก้ไขในการ์ด (cdFixSave) — กฎว่าแก้ได้แค่ไหนอยู่ที่ตัวเช็กของแต่ละทาง */
    async function replaceIssue(src, qty, by, reason) {
      const po = String(src.doc_ref || '');
      const { tw, all } = voidBundle(src, by, `แก้รายการจ่าย — ${src.qty} → ${qty}: ${reason}`);
      const add = qty > 0 ? [makeEntry({ entity: src.entity, kind: 'issue', material_code: src.material_code, qty,
        lot: src.lot, lot_inferred: src.lot_inferred, doc_kind: src.doc_kind, doc_ref: src.doc_ref, part_no: src.part_no,
        at: src.at, person: src.person, device: device.value, expiry_date: src.expiry_date,
        reqmt_qty: src.reqmt_qty, issued_qty: src.issued_qty,
        note: [src.note, `แทนรายการ ${src.qty} ที่ยกเลิก (แก้โดย ${by})`].filter(Boolean).join(' · ') })] : [];
      await db.put('entries', [...all, ...add]);
      for (const x of all) entries.value.splice(entries.value.findIndex(e => e.id === x.id), 1, x);
      entries.value.push(...add);
      let crumbs = [], crumbErr = '';   // ยกเลิกล้างเศษคู่ไปแล้ว → ถ้ายังเหลือเศษจริงล้างใหม่ · รายการไม่ใส่ PO ไม่มีเศษ PO ให้ล้าง
      if (po) try {
        // วันของใบที่แก้ — fracSweep ยกขึ้นเป็นเวลาใบจ่ายใบล่าสุดเองถ้าเก่ากว่า (ผู้ตรวจ #206 · พื้นเวลาของ #202)
        crumbs = fracSweep(entries.value, entity.value, po, [src.material_code], fracTolAt,
                           { person: by, device: device.value, at: src.at, part_no: src.part_no });
        if (crumbs.length) { await db.put('entries', crumbs); entries.value.push(...crumbs); }
      } catch (err) { crumbs = []; crumbErr = err.message; }
      db.announce('entries');
      flash(`แก้แล้ว ${src.material_code} · PO ${po || 'ไม่ใส่ PO'}: ${src.qty} → ${qty}` + (tw.length ? ` · ยกเลิกล้างเศษที่คู่กัน ${tw.length}` : '')
            + (crumbs.length ? ' · ล้างเศษใหม่แล้ว' : '') + (crumbErr ? ' · ล้างเศษไม่สำเร็จ: ' + crumbErr : '')
            + ' — รายการเดิมยังอยู่ใน Log (ขีดฆ่า)', !!crumbErr);
    }
    async function bpFixSave() {
      const c = bpFixChk.value, src = bpFixSrc.value, by = bpFix.by.trim();
      // busy กันกดบันทึกซ้ำระหว่างรอเขียนลงเครื่อง — กดสองครั้ง = ใบแทนสองใบ ของถูกตัดสองเท่า (แบบ cdFixSave · ผู้ตรวจ #217)
      if (bpFix.busy || !c || !c.ok || !src || !by || bpFixWhy.value) return;
      bpFix.busy = true;
      try { await replaceIssue(src, c.qty, by, bpFix.reason.trim()); bpFix.open = false; }
      catch (err) { flash(err.message, true); }
      finally { bpFix.busy = false; }
    }
    /* แก้ยอดรายการรับเข้าที่คีย์ผิด (เจ้าของสั่ง 3 ธ.ค. 2026) — กดจากแถวรับเข้าในรายการเคลื่อนไหวราย PO
     * ต่อไปรับเข้าด้วยมือจะปิด เหลือแต่ไฟล์ Delta คีย์ผิดจึงต้องแก้เลขได้ ไม่ใช่ยกเลิกแล้วคีย์ใหม่
     * กฎอยู่ที่ recvFixCheck (master/mrp.js) · เรื่อง short ที่ผูกใบเดิมย้ายไปผูกใบแทน (storiesOfRecvFix · master/follow.js)
     * ใบรับเข้าที่เป็นคู่ทดแทนของคืนของ (มีใบส่งคืนคู่กัน) แก้ที่นี่ไม่ได้ — แก้ยอดฝั่งเดียวแล้วคู่จะไม่เท่ากัน */
    const rvFix = reactive({ open: false, pn: '', po: '', code: '', id: '', qty: null, reason: '', by: '', busy: false });
    function rvFixOpen(pn, po, code, id) {
      Object.assign(rvFix, { open: true, pn, po, code, id, qty: null, reason: '', busy: false });   // ชื่อผู้แก้จำไว้
    }
    const rvFixRow = computed(() => {
      if (!rvFix.open) return null;
      const r = bpAll.value.find(x => x.pn === rvFix.pn), l = r && r.lines.find(x => x.code === rvFix.code);
      return (l && l.byPo.find(x => x.po === rvFix.po)) || null;
    });
    const rvFixSrc = computed(() => (rvFix.open ? entries.value.find(e => e.id === rvFix.id && e.entity === entity.value
      && e.kind === 'receive' && alive(e)) || null : null));
    const rvFixPair = computed(() => !!rvFixSrc.value && pairTwins(entries.value, rvFixSrc.value).length > 0);
    const rvFixShorts = computed(() => (rvFixSrc.value ? shorts.value.filter(f => f.kind === 'short' && !f.voided
      && f.entity === rvFixSrc.value.entity && String(f.receive_entry_id || '').split(/\s+/).includes(rvFixSrc.value.id)) : []));
    const rvFixChk = computed(() => (rvFixRow.value && rvFixSrc.value ? recvFixCheck(rvFixRow.value, rvFixSrc.value.qty, rvFix.qty) : null));
    const rvFixWhy = computed(() => stopWhyProblem(rvFix.reason));
    async function rvFixSave() {
      const c = rvFixChk.value, src = rvFixSrc.value, by = rvFix.by.trim();
      if (rvFix.busy || !c || !c.ok || !src || rvFixPair.value || !by || rvFixWhy.value) return;
      rvFix.busy = true;
      try {
        const reason = rvFix.reason.trim(), po = String(src.doc_ref || '');
        const { tw, all } = voidBundle(src, by, `แก้รายการรับเข้า — ${src.qty} → ${c.qty}: ${reason}`);
        const add = c.qty > 0 ? makeEntry({ entity: src.entity, kind: 'receive', material_code: src.material_code, qty: c.qty,
          lot: src.lot, lot_inferred: src.lot_inferred, doc_kind: src.doc_kind, doc_ref: src.doc_ref, part_no: src.part_no,
          at: src.at, person: src.person, device: device.value, expiry_date: src.expiry_date, batch: src.batch,
          reqmt_qty: src.reqmt_qty, issued_qty: src.issued_qty,
          note: [src.note, `แทนรายการ ${src.qty} ที่ยกเลิก (แก้โดย ${by})`].filter(Boolean).join(' · ') }) : null;
        const st = storiesOfRecvFix(src, add, shorts.value, { by });
        await db.put('entries', add ? [...all, add] : all);
        for (const x of all) entries.value.splice(entries.value.findIndex(e => e.id === x.id), 1, x);
        if (add) entries.value.push(add);
        for (const s of st) await fsPut(s);
        let crumbs = [], crumbErr = '';   // ยอดรับเปลี่ยน → คงเหลือ PO อาจเหลือเศษใหม่ ล้างแบบเดียวกับ replaceIssue
        if (po) try {   // fracSweep ยกวันขึ้นเป็นเวลาใบจ่ายใบล่าสุดเองถ้าเก่ากว่า (#202)
          crumbs = fracSweep(entries.value, entity.value, po, [src.material_code], fracTolAt,
                             { person: by, device: device.value, at: src.at, part_no: src.part_no });
          if (crumbs.length) { await db.put('entries', crumbs); entries.value.push(...crumbs); }
        } catch (err) { crumbs = []; crumbErr = err.message; }
        db.announce('shorts');   // สมุด + เรื่องที่ย้ายตาม (ดู db.onChange)
        flash(`แก้รับเข้าแล้ว ${src.material_code} · PO ${po}: ${src.qty} → ${c.qty}` + (tw.length ? ` · ยกเลิกล้างเศษที่คู่กัน ${tw.length}` : '')
              + (st.length ? ` · เรื่อง short ที่ผูกไว้ย้ายตาม ${st.length} เรื่อง` : '') + (crumbs.length ? ' · ล้างเศษใหม่แล้ว' : '')
              + (crumbErr ? ' · ล้างเศษไม่สำเร็จ: ' + crumbErr : '') + ' — รายการเดิมยังอยู่ใน Log (ขีดฆ่า)', !!crumbErr);
        rvFix.open = false;
      } catch (err) { flash(err.message, true); }
      finally { rvFix.busy = false; }
    }
    const bpMoves = computed(() => {
      const out = {};
      if (!entity.value) return out;
      for (const k of Object.keys(bpLine)) {
        if (!bpLine[k]) continue;
        const i = k.indexOf('|');
        out[k] = poMoves(entries.value, entity.value, k.slice(0, i), k.slice(i + 1)).map(m => ({ ...m,
          day: localDate(m.e.at), time: localTime(m.e.at), label: isFracAdj(m.e) ? 'ล้างเศษ' : KINDS[m.e.kind].label }));
      }
      return out;
    });

    const balSum = computed(() => {
      const r = balAll.value;
      // unknownRows = รายชื่อให้ bubble ตอนชี้ตัวเลข "มีของแต่ไม่มีในทะเบียน" (เจ้าของขอ 29 พ.ย. 2026) — รหัสพวกนี้ไม่มีหมวด จึงไม่ขึ้นในตารางรายรหัส
      // ชื่อ / หน่วยจาก BOM (ถ้ารหัสนั้นอยู่ใน BOM) ใช้เติมให้ตอนกด "ตั้งทะเบียน" — ไม่มีก็ว่าง ให้คนกรอกเอง
      const fromBom = new Map(bomUnknownCodes.value.map(b => [normCode(b.code), b]));
      const unknownRows = r.filter(x => !x.known && x.qty !== 0).map(x => {
        const b = fromBom.get(normCode(x.code));
        return { ...x, bomDesc: b ? b.desc || '' : '', bomUnit: b ? b.unit || '' : '' };
      });
      return { codes: r.filter(x => x.qty !== 0).length,
               negative: r.filter(x => x.qty < 0).length,
               unknown: unknownRows.length, unknownRows };
    });

    /**
     * รายการที่ควรไปดู — ใช้แทนการนับรอบ ซึ่งตกลงกันแล้วว่ายังไม่มีคนทำ
     * ให้เครื่องชี้เป้าจากสมุด แทนที่จะให้คนเดินนับทั้งคลังตามรอบ
     */
    const oddRows = computed(() => {
      if (!entity.value) return [];
      return oddBalances(entries.value, entity.value).map(o => {
        const m = matOf(o.code);
        return { ...o, desc: m ? m.description : '', unit: m ? m.unit : '' };
      });
    });

    const cardMat = computed(() => (cardCode.value ? matOf(cardCode.value) : null));
    const cardBal = computed(() =>
      cardCode.value ? (bookBalances.value.get(normCode(cardCode.value)) || 0) : 0);
    // Short / Over สะสมราย PO ถัดจากคงเหลือ (เจ้าของสั่ง 28 ก.ย. 2026) · ตรรกะอยู่ที่ master/follow.js
    // คิดบนแถวที่เรียงเก่าไปใหม่ก่อน แล้วค่อยกลับด้านไว้ดูบนจอ — กลับก่อนคิด ยอดสะสมจะนับถอยหลัง
    const withSO = rows => {
      const so = cardShortOver(rows, { headerOf: poIdx.value, usageOf: bomUsageOf });
      return rows.map((r, i) => ({ ...r, short: so[i].short, over: so[i].over, need: so[i].need }));
    };
    const card = computed(() => (cardCode.value && entity.value)
      ? withSO(cardRows(entries.value, entity.value, normCode(cardCode.value))).reverse() : []);
    /* การ์ดเฉพาะ PO เดียว (เจ้าของสั่ง 30 พ.ย. 2026) — กดยอดติดลบในกล่องจ่ายหน้ารายรหัส → มาที่การ์ดของรหัสนั้น เหลือแต่รายการของ PO นั้น
     * ช่องคงเหลือเป็นคงเหลือ PO สะสม (poMoves · สูตรเดียวกับตัวเลขในกล่องจ่าย) · ไฮไลต์ทุกใบที่ทำให้ออกสะสมเกินรับ (overIssueIds)
     * cardBack = สภาพกล่องจ่ายตอนกดมา ไว้ให้ปุ่ม "กลับไปกล่องจ่าย" เปิดคืนที่เดิม */
    const cardPo = ref('');
    const cardBack = ref(null);
    const cardPoMoves = computed(() => (cardPo.value && cardCode.value && entity.value)
      ? poMoves(entries.value, entity.value, cardPo.value, normCode(cardCode.value)) : []);
    const cardPoRun = computed(() => new Map(cardPoMoves.value.map(m => [String(m.e.id), m.run])));
    const cardNegIds = computed(() => new Set(overIssueIds(cardPoMoves.value)));
    const cardShown = computed(() => (cardPo.value ? card.value.filter(r => cardPoRun.value.has(String(r.id))) : card.value));
    function ciNegOpen(po) {
      const back = { code: ciIss.code, all: ciIss.all, fold: Object.keys(ciFold).filter(k => ciFold[k]), po };
      ciIss.open = false;
      openCard(back.code);   // openCard ล้าง cardPo / cardBack — ตั้งหลังเปิด
      cardBack.value = back;
      cardPo.value = po;
      // ส่วน "ความเคลื่อนไหว" ที่พับค้างไว้ต้องกางเอง — .fold-shut คือ display:none แถวแดงจะอยู่ใน DOM แต่สูง 0 กดแล้วเห็นแค่หัวข้อ
      // สภาพพับจำลงเครื่องถาวร (toggleFold → db.setMeta) คนที่เคยพับครั้งเดียวจะพับค้างทุกครั้งที่เปิดโปรแกรม (ผู้ตรวจ #224 ข้อ 1 · เคสเดียวกับ openTrace / ผู้ตรวจ #134 ข้อ 1)
      // ⚠️ ต้องกางก่อน nextTick ที่เลื่อนจอ ไม่งั้นเลื่อนไปที่แถวที่ยังซ่อนอยู่
      if (fold.moves) toggleFold('moves');
      nextTick(() => { const els = document.querySelectorAll('[data-negrow]'); const el = els[els.length - 1]; if (el) el.scrollIntoView({ block: 'center' }); });   // ใหม่อยู่บน → ตัวท้ายคือใบเก่าสุดที่แดง
    }
    function cardBackGo() {
      const b = cardBack.value;
      closeCard();
      if (!b) return;
      ciIssOpen(b.code);
      ciIss.all = b.all;
      for (const k of Object.keys(ciFold)) delete ciFold[k];
      for (const k of b.fold) ciFold[k] = true;
    }
    const cardPoSO = computed(() => cardCode.value ? codeShortOver(fsCalc.value, normCode(cardCode.value), shorts.value) : []);
    /* แก้รายการจ่ายจากการ์ด (เจ้าของสั่ง 29 พ.ย. 2026) — เฉพาะรหัสหน้ารายรหัส (cardPool) · บันทึกทางเดียวกับหน้าราย P/N (replaceIssue)
     * กฎเดียวกับกล่องแก้หน้าราย P/N (poFixCheck): ลดได้ · เพิ่มได้ไม่เกิน BOM สะสม / คงเหลือ PO (เจ้าของสั่ง 3 ธ.ค. 2026 — เลิกข้อยกเว้นที่ไม่บล็อก)
     * รายการที่ไม่ใส่ PO / หาแถวของ PO ไม่เจอ → ไม่มีอะไรให้เทียบ ลดได้อย่างเดียว (bal 0 → maxUp = เดิม) */
    const cardPool = computed(() => !!cardCode.value && isPoolCode(normCode(cardCode.value)));
    const cdFix = reactive({ open: false, id: '', qty: null, reason: '', by: '', busy: false });
    function cdFixOpen(r) { Object.assign(cdFix, { open: true, id: r.id, qty: null, reason: '' }); }   // ชื่อผู้แก้จำไว้
    const cdFixSrc = computed(() => (cdFix.open ? entries.value.find(e => e.id === cdFix.id && e.entity === entity.value && e.kind === 'issue' && alive(e)) || null : null));
    const cdFixLine = computed(() => {
      const e = cdFixSrc.value;
      return e ? poLineOf(pnRowsAll.value, e.doc_ref, e.material_code) : null;
    });
    const cdFixChk = computed(() => (cdFixSrc.value
      ? poFixCheck(cdFixLine.value || { need: null, issued: cdFixSrc.value.qty, bal: 0 }, cdFixSrc.value.qty, cdFix.qty) : null));
    const cdFixWhy = computed(() => stopWhyProblem(cdFix.reason));
    // busy กันกดบันทึกซ้ำระหว่างรอเขียนลงเครื่อง (กล่องยังเปิดอยู่ ปุ่มยังกดได้ → ใบแทนจะถูกสร้างสองใบ ของถูกตัดสองเท่า · ผู้ตรวจ #217 รอบ 3)
    async function cdFixSave() {
      const c = cdFixChk.value, src = cdFixSrc.value, by = cdFix.by.trim();
      if (cdFix.busy || !c || !c.ok || !src || !by || cdFixWhy.value || !cardPool.value) return;
      cdFix.busy = true;
      try { await replaceIssue(src, c.qty, by, cdFix.reason.trim()); cdFix.open = false; }
      catch (err) { flash(err.message, true); }
      finally { cdFix.busy = false; }
    }
    // ยอดรวมทุก PO ของรหัสนี้ — บนจอกับในไฟล์ Bin Card ใช้ตัวคิดเดียวกัน (เจ้าของสั่ง 16 ต.ค. 2026)
    const cardSOTotal = computed(() => shortOverTotal(cardPoSO.value));
    const soTotalOf = code => shortOverTotal(codeShortOver(fsCalc.value, normCode(code), shorts.value));
    const cardLots = computed(() => (cardCode.value && entity.value)
      ? lotsOf(entries.value, entity.value, normCode(cardCode.value)) : []);
    const trace = computed(() => (traceOf.value !== '' && cardCode.value && entity.value)
      ? traceLot(entries.value, entity.value, normCode(cardCode.value),
                 traceOf.value === '(ว่าง)' ? '' : traceOf.value) : null);

    /** รายการที่ถูกยกเลิกของรหัสนี้ — ไม่นับเข้ายอด แต่ต้องเห็นได้ (INVARIANTS B) */
    const cardVoided = computed(() => {
      if (!cardCode.value || !entity.value) return [];
      const c = normCode(cardCode.value);
      return entries.value
        .filter(e => e.entity === entity.value && e.voided && normCode(e.material_code) === c)
        .sort((a, b) => b.at.localeCompare(a.at))
        .map(e => ({ ...e, kindLabel: (KINDS[e.kind] || {}).label || e.kind }));
    });

    // ── นิติบุคคล ──────────────────────────────────────────────────
    // ⚠️ เปลี่ยนตัวที่เลือกอยู่ = เปลี่ยนความหมายของทุกยอดบนหน้าจอ
    // ไม่ใช่แค่การกรอง — ยอดคงเหลือ การ์ด และ Bin Card ที่ออกไป เป็นคนละชุดกันเลย
    const entities = ref([]);
    const entEdit = ref(null);

    const entCodes = computed(() => {
      const list = activeCodes(entities.value);
      // ตัวที่เลือกอยู่ต้องมีในรายการเสมอ ไม่งั้นช่องเลือกจะว่างแล้วยอดหายทั้งจอ
      return list.includes(entity.value) ? list : [entity.value, ...list].filter(Boolean);
    });
    const entInfo = computed(() => infoOf(entities.value, entity.value));

    /** นิติบุคคลที่โผล่ในสมุดแล้ว แต่ยังไม่มีในทะเบียน */
    const entUsed = computed(() => [...new Set(entries.value.map(e => e.entity))]);
    const entMissing = computed(() => unknownEntities(entities.value, entUsed.value));

    /** จำนวนรายการของแต่ละนิติบุคคล — ใช้ดูว่ายอดไปกองอยู่ที่ไหนบ้าง */
    const entCounts = computed(() => {
      const m = new Map();
      for (const e of entries.value) {
        if (!alive(e)) continue;
        m.set(e.entity, (m.get(e.entity) || 0) + 1);
      }
      return m;
    });

    async function switchEntity(code) {
      entity.value = code;
      await db.setMeta('entity', code);
      // ล้างของที่กำลังคี่ค้างอยู่ไม่ได้ แต่ต้องเตือนว่าหน้าจอเปลี่ยนความหมายแล้ว
      flash(`เปลี่ยนเป็น ${code} — ยอดคงเหลือและการ์ดทุกหน้าเป็นของ ${code} แล้ว`);
    }

    function startEnt(e) {
      entEdit.value = e ? { ...e, _new: false }
                        : { entity_code: '', company_name: '', address: '',
                            store_location: '', vendor_no: '', active: true, _new: true };
    }
    async function saveEnt() {
      const e = entEdit.value;
      if (!e) return;
      try {
        const rec = makeEntity(e);
        if (e._new && entities.value.some(x => x.entity_code === rec.entity_code)) {
          flash('รหัสนี้มีอยู่แล้ว', true); return;
        }
        await db.put('entities', rec);
        const i = entities.value.findIndex(x => x.entity_code === rec.entity_code);
        if (i >= 0) entities.value.splice(i, 1, rec); else entities.value.push(rec);
        db.announce('entities');
        flash(`บันทึก ${rec.entity_code} แล้ว`);
        entEdit.value = null;
      } catch (err) { flash(err.message, true); }
    }
    /** สร้างจากรหัสที่โผล่ในข้อมูลแล้ว — พิมพ์ซ้ำไม่มีประโยชน์ */
    const addMissingEnt = code => startEnt({ entity_code: code, active: true });

    /* ── ย้ายข้อมูลข้ามนิติบุคคล ──────────────────────────────────────
     * ทะเบียนใช้รหัสเป็นกุญแจ แก้รหัสจึงเป็นการสร้างตัวใหม่ ไม่ใช่เปลี่ยนชื่อ
     * (ช่องรหัสตอนแก้ถูกปิดไว้ด้วยเหตุผลนี้) การย้ายจริงคือเขียนช่องนิติบุคคล
     * ของทุกแถวใหม่ ตรรกะอยู่ใน master/entity-move.js ที่นี่มีแค่การต่อสาย */
    const entMoves = ref([]);
    const entMoveOpen = ref(false);
    const entMove = reactive({ from: '', to: '' });

    /**
     * ⚠️ ตารางที่ประทับรหัสนิติบุคคลไว้บนตัวแถว — ตกตารางเดียวคือยอดแยกกันเงียบ ๆ (A3)
     * เขียนเป็นฟังก์ชัน เพราะ shorts ถูกประกาศทีหลังส่วนนี้ — อ่านตอนตั้งตัวแปรจะพังทั้งหน้า
     */
    const moveLists = () => ({ entries, shorts, counts });
    const MOVE_LABEL = { entries: 'สมุด', shorts: 'งานตามวัตถุดิบ', counts: 'รอบนับ' };

    /** รหัสที่มีข้อมูลอยู่จริง — ย้ายจากรหัสที่ไม่มีอะไรเลยไม่มีความหมาย */
    const entMoveFroms = computed(() => {
      const used = new Set();
      for (const l of Object.values(moveLists())) for (const r of l.value) if (r.entity) used.add(r.entity);
      return [...used].sort();
    });

    /** นับให้ดูก่อนกดยืนยัน — ไม่ใช่กดแล้วค่อยรู้ว่าไปกี่รายการ */
    const entMovePv = computed(() => {
      const per = {}, store = {};
      if (!entMove.from || !entMove.to) return { err: '', total: 0, per, moves: null };
      try {
        const moves = addMove(entMoves.value, { from: entMove.from, to: entMove.to });
        for (const [t, l] of Object.entries(moveLists())) store[t] = l.value;
        return { ...movePreview(store, moves), moves, err: '' };
      } catch (e) { return { err: e.message, total: 0, per, moves: null }; }
    });

    /** นิติบุคคลที่เลือกอยู่ถูกปิดไปแล้ว — เครื่องอื่นรู้เรื่องการย้ายทางนี้ */
    const entClosed = computed(() =>
      entities.value.some(e => e.entity_code === entity.value && e.active === false));

    /**
     * ใช้กติกากับข้อมูลในเครื่อง — เรียกซ้ำได้ เขียนเฉพาะแถวที่เปลี่ยนจริง
     * ⚠️ counts ไม่ได้อยู่ใน TABLES จึงไม่ต้องติดธงรอส่ง
     */
    async function runMoves() {
      if (!entMoves.value.length) return 0;
      const now = new Date().toISOString();
      let n = 0;
      for (const [t, list] of Object.entries(moveLists())) {
        const r = applyMoves(list.value, entMoves.value, { now, dirty: t !== 'counts' });
        if (!r.changed.length) continue;
        list.value = r.rows;
        await db.put(t, r.changed.map(plain));
        db.announce(t);
        n += r.changed.length;
      }
      // ตัวที่เลือกอยู่บนจอต้องย้ายตามด้วย ไม่งั้นเครื่องนี้จะคีย์เข้ารหัสที่ปิดไปแล้ว
      const dest = movedTo(entity.value, entMoves.value);
      if (dest) { entity.value = dest; await db.setMeta('entity', dest); }
      return n;
    }

    async function doMove() {
      const pv = entMovePv.value;
      if (!pv.moves) { flash(pv.err || 'เลือกต้นทางกับปลายทางก่อน', true); return; }
      const from = normEnt(entMove.from), to = normEnt(entMove.to);
      if (!entities.value.some(e => e.entity_code === to)) {
        flash(`ยังไม่มี ${to} ในทะเบียน — เพิ่มก่อนแล้วค่อยย้าย`, true); return;
      }
      const detail = Object.entries(pv.per).filter(([, n]) => n)
        .map(([t, n]) => `${MOVE_LABEL[t] || t} ${n}`).join(' · ') || 'ยังไม่มีแถวไหนเข้าเงื่อนไข';
      if (!confirm([`จะย้ายข้อมูลของ ${from} ไปเป็นของ ${to} ทั้งหมด`,
                    `${pv.total} รายการ — ${detail}`,
                    '', 'ไม่มีอะไรถูกลบ เลขที่รายการและวันที่สร้างเดิมไม่เปลี่ยน',
                    'แต่แถวบนชีตจะถูกเขียนทับด้วยกุญแจเดิม',
                    'ก๊อปปี้ชีตเก็บไว้แล้วหรือยัง', '', 'ทำต่อไหม'].join('\n'))) return;
      entMoves.value = pv.moves;
      await db.setMeta('entity_moves', plain(pv.moves));
      const n = await runMoves();
      // ปิดรหัสเดิมไม่ให้เลือก ไม่ใช่ลบ — ชีตไม่มีกลไกลบแถว และประวัติต้องอยู่ (B1)
      // ช่อง active ซิงค์อยู่แล้ว เครื่องอื่นจึงรู้ว่ารหัสนี้เลิกใช้แล้วโดยไม่ต้องแก้ฝั่งเซิร์ฟเวอร์
      const old = entities.value.find(e => e.entity_code === from);
      if (old && old.active !== false) {
        const rec = { ...old, active: false, updated_at: new Date().toISOString(), dirty: true };
        await db.put('entities', plain(rec));
        entities.value.splice(entities.value.indexOf(old), 1, rec);
        db.announce('entities');
      }
      entMove.from = ''; entMove.to = ''; entMoveOpen.value = false;
      flash(`ย้าย ${n} รายการจาก ${from} ไป ${to} แล้ว — กดซิงค์เพื่อส่งขึ้น`);
    }

    // ── รับเข้ารวมรายสัปดาห์ ───────────────────────────────────────
    // Tube · Chemical · Copper foil · Solder — Delta จ่ายรวมเป็นรอบ ไม่ผูกกับ PO ทีละใบ
    // กฎทั้งหมดอยู่ใน master/weekly.js ที่นี่มีแค่การต่อสายเข้าหน้าจอ
    // ⚠️ ไม่มีช่อง "เลขที่เอกสาร" แล้ว (เจ้าของสั่งเอาออก 22 ก.ย. 2026)
    // เลขที่เคยกรอกกันคือรหัส Location ในไฟล์ ซึ่งเป็นรหัสที่เก็บฝั่ง Delta เลขเดียวกันทุกใบ
    // ไม่ได้บอกว่าเป็นของรอบไหน · รอบของใบนี้ดูจากวันที่เอกสารแทน
    // ⚠️ ไม่มีช่อง "กลุ่ม" (H / U) แล้ว (เจ้าของสั่งเอาออก 22 ก.ย. 2026)
    // ไม่มีโค้ดไหนอ่านค่านั้นเลย ไม่ได้ลงไปในรายการที่บันทึก และนิติบุคคลดูจากเลขที่ PO รายบรรทัดอยู่แล้ว
    // เดิมมีปุ่มดึงจาก Kit List เป็นที่เดียวที่เติมค่าให้ พอปุ่มถูกลบก็เหลือเป็นช่องที่กรอกแล้วค่าหายเฉย ๆ
    const wkH = reactive({ date: todayLocal(), person: '', entity: '' });
    const wkLines = ref([]);
    const wkTotals = ref({});          // รหัส -> ยอดรวมตามแถว Total ในเอกสาร (คีย์เอง)
    let wkSeq = 0;

    function wkBlank(copyFrom) {
      return { k: 'W' + (++wkSeq),
               code: copyFrom ? copyFrom.code : '', desc: '', unit: '',
               po: '', pn: '', entity: '', orderQty: null,
               req: null, s41: null, qty: null, lot: '', expiry: '',
               needExp: false, known: false, poFound: null, remark: '' };
    }
    function wkFill(l) {
      const m = matOf(l.code);
      l.known = !!m;
      l.desc = m ? m.description : '';
      l.unit = m ? m.unit : '';
      l.needExp = m ? m.requires_expiry === true : false;
    }
    // ตั้งทะเบียนรหัสทีหลัง (ปุ่ม "เพิ่มเลย" · หน้าทะเบียน · ซิงค์) แถวที่ร่างไว้ต้องรู้ทันที — ชื่อ หน่วย ช่องวันหมดอายุ
    // เดิมอาศัย @change ของช่องรหัส ซึ่งไม่มีแล้วตั้งแต่ #239 (ผู้ตรวจ #239 รอบ 2 ข้อสังเกต 1)
    // แตะเฉพาะแถวที่ทะเบียนมีรหัสนั้น — แถวที่ยังไม่มีเก็บชื่อที่อ่านจากไฟล์ไว้
    watch(matIndex, () => {
      for (const l of inLines.value) if (matOf(l.code)) fillLine(l);
      for (const l of wkLines.value) if (matOf(l.code)) wkFill(l);
    });
    function wkAdd(copyCode) {
      const prev = wkLines.value[wkLines.value.length - 1];
      const l = wkBlank(copyCode ? prev : null);
      if (copyCode && prev) { wkFill(l); }
      wkLines.value.push(l);
    }

    /** กรอก PO แล้วดึง P/N กับยอดสั่งจากรายการ PO ที่นำเข้าไว้ */
    function wkPo(l) {
      const hit = pos.value.find(p => p.po === l.po);
      l.poFound = l.po ? !!hit : null;
      // นิติบุคคลรายบรรทัด — เอกสารใบเดียวมีของสองโรงงานปนกันได้
      // เก็บที่มาไว้ด้วย เพื่อให้หน้าจอบอกได้ว่าค่าไหนเดามา ค่าไหนมาจากไฟล์ของ Delta
      const r = resolveEntity(l.po, { forced: wkH.entity, current: entity.value,
                                      known: entCodes.value });
      l.entity = r.code;
      l.entityFrom = r.from;
      if (!hit) return;
      if (!l.pn) l.pn = hit.pn;
      if (!l.orderQty) l.orderQty = hit.qty;
    }

    // บังคับทั้งใบแล้วต้องมีผลกับทุกบรรทัดทันที ไม่ใช่รอให้ไปแก้ช่อง PO ทีละบรรทัด
    // นิติบุคคลเปลี่ยน = ยอดที่เคยรับจากเอกสารนี้คิดใหม่ด้วย (ล็อกตามนิติบุคคล — A3)
    // ข้อความสรุปบนจอ (ล็อก · นิติบุคคลอื่น · legacy) ต้องคิดใหม่ด้วย ไม่งั้นค้างของนิติบุคคลเดิม (codex ใบ 2 รอบ 2 ข้อ 4)
    watch(() => wkH.entity, () => {
      wkLines.value.forEach(wkPo);
      const fresh = wkDocNote(kitApplyDoc(wkLines.value, entries.value, { entity: entity.value }));
      const was = wkDocAt.head + wkDocAt.note;
      if (wkDocAt.head && wkMsg.value.startsWith(was)) {
        wkMsg.value = wkDocAt.head + fresh + wkMsg.value.slice(was.length);
        wkDocAt.note = fresh;
      }
    });
    // ล็อต = วันที่รับเข้า — แก้วันที่หลังกางไฟล์ ล็อตที่ระบบเติมให้ต้องตามไปด้วย (เหมือนหน้ารับเข้าปกติ)
    watch(() => wkH.date, (now, before) => relot(wkLines.value, before, now));

    /**
     * ⚠️ เคยมีทางที่สอง — นำเข้าไฟล์กลุ่มจ่ายรวมที่หน้า PO / Kit List แล้วมากดปุ่ม "ดึงจาก Kit List" ที่นี่
     * เจ้าของสั่งปิดเมื่อ 22 ก.ย. 2026 เพราะสองทางบนจอเดียวกันตอบไม่เหมือนกัน
     * และทางนั้นตัดแถวที่ Delta ตัดจากยอด over ได้เฉพาะบนเครื่องที่นำเข้าไฟล์เอง
     * (ธง fromOver ไม่ใช่คอลัมน์ที่ซิงค์) เครื่องอื่นจึงรับของที่อยู่ในคลังแล้วเข้าซ้ำได้
     * ตอนนี้เหลือทางเดียว — เลือกไฟล์ที่หน้านี้
     */

    /**
     * นำเข้าไฟล์ Kit List กลุ่มจ่ายรวมตรงที่หน้านี้ แล้วกางเป็นรายการรับเข้าให้ตรวจ (เจ้าของ 22 ก.ย. 2026)
     *
     * เดิมต้องไปนำเข้าที่หน้า PO / Kit List ก่อน แล้วค่อยกลับมากดปุ่มดึงข้างบน
     * ซึ่งกับไฟล์จริงกดไม่ได้เลย เพราะปุ่มนั้นเรียงรายการตามวันที่ แต่ไฟล์เว้นช่องวันที่ไว้ว่าง
     * ⚠️ แถวที่เอกสารเขียน Return แยกไปกองของตัวเอง ห้ามปนมากับรายการรับเข้า
     * มันคือของเกินที่อยู่ในคลังอยู่แล้ว รับเข้าอีกครั้งคือยอดซ้ำ
     */
    const wkBusy = ref(false);
    const wkMsg = ref('');
    // ท่อนสรุปเอกสารใน wkMsg — แยกไว้ให้ watch นิติบุคคลเปลี่ยนเฉพาะท่อนนี้ได้ · head = ข้อความก่อนหน้าท่อนนี้
    const wkDocAt = { head: '', note: '' };
    const wkDocNote = doc =>
      (doc.locked ? ' · ' + doc.locked + ' บรรทัดรับจากเอกสารนี้ไปแล้ว ไม่บันทึกซ้ำ' : '')
      + (doc.others.length ? ' · ⚠️ เอกสารนี้เคยรับเข้าใน ' + doc.others.join(' · ') + ' ไปแล้ว — นับรวมกันไม่ให้รับซ้ำ' : '')
      + (doc.legacy ? ' · ⚠️ ' + doc.legacy + ' บรรทัดเคยรับ PO กับรหัสนี้ไปแล้วโดยไม่มีชื่อไฟล์ (รับก่อนโปรแกรมเริ่มจดชื่อไฟล์ หรือรับทางเรื่อง short)'
          + ' — รับจากไฟล์นี้ไม่ได้ ถ้าของยังขาดอยู่ ไปเคลียร์ที่หน้า "short รอส่ง"' : '')
      + (doc.zero ? ' · ' + doc.zero + ' บรรทัดไฟล์บอกยอดน้อยกว่า 0.00001 — ไม่มีอะไรให้รับ' : '');
    const wkTone = ref('ok');
    const wkOver = ref([]);
    const wkMixed = ref([]);           // รหัสที่บล็อกมีแถว Return ปน — มี Total แต่ตั้งใจไม่เทียบ (chemPlan)
    const wkFile = ref('');           // ชื่อไฟล์ที่กางอยู่ — ลงหมายเหตุใบรับเข้า (fileNote)
    // ล้างตาราง — ปุ่ม "ล้าง" กับหลังบันทึกใช้ตัวเดียวกัน ไม่ให้ค้างชื่อไฟล์/แถว Return ของไฟล์ก่อน (ผู้ตรวจ #247 ข้อ 7)
    function wkClear() {
      wkLines.value = []; wkTotals.value = {}; wkMixed.value = []; wkOver.value = []; wkMsg.value = ''; wkFile.value = '';
    }

    async function onWkFile(e) {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      wkBusy.value = true; wkMsg.value = ''; wkTone.value = 'ok';
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
        const marks = (wb.Workbook && wb.Workbook.Sheets) || [];
        const sheets = wb.SheetNames.map(n => ({
          name: n, hidden: marks.some(x => x.name === n && x.Hidden),
          aoa: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, blankrows: true })
        }));
        const chk = kitFileCheck(file.name, sheets, { today: todayLocal(), want: ['chem', 'packing'] });
        if (!chk.ok) throw new Error(chk.error);
        // วันที่ในชื่อไฟล์ใช้แทนเมื่อเอกสารไม่มีวันที่ (ไฟล์ Chem ช่องวันที่ว่างมาตลอด)
        // ⚠️ ใช้กับวันที่ของเอกสารเท่านั้น — เลขล็อตกับวันที่ของรายการยังเป็น wkH.date (วันที่รับเข้า)
        // ⚠️ ไม่ตกไปใช้ wkH.date — วันที่ของแถวเป็นวันที่ในป้ายเอกสาร (กันนำไฟล์เดิมเข้าซ้ำ · 8 ธ.ค. 2026)
        //    kitFileCheck ผ่าน = ชื่อไฟล์มีวันที่เสมอ
        const parsed = parseKitChem({ sheets }, { fallbackDate: chk.date,
                                                  packing: chk.kind === 'packing' });
        if (!parsed.rows.length) throw new Error('ไม่เจอบรรทัด Kit List ในไฟล์นี้ — ใช่ไฟล์กลุ่มจ่ายรวมไหม');

        const plan = chemPlan(parsed, { date: wkH.date, kind: chk.kind, fileDate: chk.date });
        wkLines.value = plan.receive.map(r => {
          const l = Object.assign(wkBlank(null), r);
          wkFill(l); wkPo(l);
          if (!l.known && r.desc) l.desc = r.desc;   // ยังไม่มีในทะเบียน ใช้ชื่อจากเอกสารไปก่อน
          return l;
        });
        // รับจากเอกสารนี้ไปแล้ว = ล็อก ตัดออกจากที่จะบันทึก (กฎอยู่ใน po-kit.js · weekly.js readyLines)
        const doc = kitApplyDoc(wkLines.value, entries.value, { entity: entity.value });
        wkFile.value = file.name;
        wkTotals.value = { ...plan.totals };
        wkMixed.value = plan.mixed;
        wkOver.value = plan.fromOver;

        // ⚠️ เก็บแถวที่ Delta ตัดจากยอด over ลงเครื่องตั้งแต่ตอนอ่านไฟล์ (เจ้าของสั่ง 22 ก.ย. 2026)
        // ไม่รอปุ่มบันทึก เพราะแถวพวกนี้ไม่ใช่รายการรับเข้า คนที่เปิดไฟล์มาเพื่อเทียบยอด over
        // อย่างเดียวจะได้ไม่ต้องกดบันทึกของที่ไม่เกี่ยวกัน · ซ้ำไม่ได้เพราะกันด้วย id
        // (id ผูกกับวันที่+PO+รหัส) และบอกบนจอทุกครั้งว่าเก็บไว้กี่แถว ไม่ใช่เขียนเงียบ ๆ
        const overRows = parsed.rows.filter(r => r.fromOver);
        const haveIds = new Set(kits.value.map(k => String(k.id)));
        const freshOver = overRows.filter(r => !haveIds.has(String(r.id)));
        let keptOver = 0, overErr = '';
        if (freshOver.length) {
          // ⚠️ ล้อมด้วย try ของตัวเอง — รายการรับเข้ากางบนจอไปแล้วและกดบันทึกได้อยู่
          // ถ้าปล่อยให้ตกไป catch ข้างนอก จะขึ้นว่า "อ่านไฟล์ไม่สำเร็จ" ทั้งที่อ่านได้ครบ
          // แล้วคนจะปิดจอทิ้งทั้งที่ของพร้อมบันทึก (ผู้ตรวจ #101)
          try {
            const rows = freshOver.map(plain);   // ตัวเดียวกันทั้งในเครื่องและบนจอ (ธง dirty · ข้อ 2)
            await db.put('kits', rows);
            kits.value.push(...rows);
            keptOver = freshOver.length;
          } catch (err) { overErr = err.message; }
        }
        // ⚠️ ไม่เติมเลขที่เอกสารให้จากช่อง Location ในไฟล์ — ทุกไฟล์เป็นเลขเดียวกันหมด
        // เป็นรหัสที่เก็บฝั่ง Delta ไม่ใช่เลขของรอบนั้น (เจ้าของทัก 22 ก.ย. 2026)
        wkDocAt.head = file.name + ' · ' + (chk.kind === 'packing' ? 'Packing' : 'Chem')
          + ' · รับเข้า ' + plan.receive.length + ' บรรทัด';
        wkDocAt.note = wkDocNote(doc);
        wkMsg.value = wkDocAt.head + wkDocAt.note
          + (parsed.packing.length ? ' · ยอดรับจริงเติมจาก Req Qty ตามไฟล์ (ไฟล์ Packing ไม่มียอด 541)' : '')
          + (plan.fromOver.length ? ' · ตัดจากยอด over ' + plan.fromOver.length
                                    + ' บรรทัด (ไม่ได้รับเข้าในใบนี้ · เก็บไว้ในเครื่อง '
                                    + keptOver + ' แถว)' : '')
          // ⚠️ ใช้ wkH.date เสมอ ทั้งเลขล็อตและวันที่ของรายการ ไม่ว่าไฟล์จะมีวันที่มาหรือไม่
          // เพราะเจ้าของเคาะว่าล็อตคือ "วันที่รับเข้า" ไม่ใช่วันที่ที่ Delta ออกเอกสาร (ผู้ตรวจ #98)
          + (parsed.docDate ? '' : ' · ไฟล์ไม่มีวันที่มาให้ ใช้วันที่ ' + (chk.date || wkH.date)
                                   + (chk.date ? ' จากชื่อไฟล์' : ' บนหัวจอ') + 'แทน')
          + (plan.location ? ' · Location ' + plan.location : '');
        // ⚠️ ไม่มีคอลัมน์ Material Document No. = แยกแถวที่ Delta ตัดจากยอด over ไม่ได้เลย
        // ทุกแถวจะถูกนับเป็นของที่มาจริง ต้องบอกให้เห็น ไม่ใช่ปล่อยให้กดบันทึกไปเงียบ ๆ
        if (parsed.noDocCol.length) {
          wkTone.value = 'warn';
          wkMsg.value += ' · ⚠️ ชีต ' + parsed.noDocCol.join(' · ')
            + ' ไม่มีคอลัมน์ Material Document No. — ทุกแถวของชีตนั้นถูกนับเป็นของที่มาจริง'
            + ' ถ้ารอบนี้มีของที่ตัดจากยอด over ต้องลบบรรทัดออกเองก่อนบันทึก';
        }
        // ⚠️ ห้ามฝากความจริงข้อนี้ไว้กับ flash — toast มีตัวเดียวและถูกทับด้วยข้อความ
        // "อ่านไฟล์แล้ว" ที่บรรทัดล่าง (ไม่มี await คั่น) คนจะเหลือแต่ "เก็บไว้ 0 แถว"
        // ซึ่งแยกไม่ออกจาก "นำไฟล์เดิมเข้าซ้ำ ของเก่าเก็บครบแล้ว" (ผู้ตรวจ #101 รอบที่ 3)
        // วางไว้ท้ายสุดเพื่อให้โทน bad ชนะ warn ของ noDocCol ไม่ใช่ถูกลดเป็น warn
        if (overErr) {
          wkTone.value = 'bad';
          wkMsg.value += ' · ⚠️ เก็บใบแจ้งตัดยอด over ลงเครื่องไม่สำเร็จ: ' + overErr
            + ' — รายการรับเข้าบนจอยังกดบันทึกได้ตามปกติ · ถ้าต้องเทียบยอด over ให้นำไฟล์นี้เข้าใหม่อีกครั้ง';
        }
        flash(overErr
          ? 'อ่านไฟล์แล้ว ' + plan.receive.length + ' บรรทัด แต่เก็บใบแจ้งตัดยอด over ไม่สำเร็จ'
            + ' — อ่านข้อความสีแดงบนจอ แล้วนำไฟล์นี้เข้าใหม่อีกครั้ง'
          : 'อ่านไฟล์แล้ว ' + plan.receive.length + ' บรรทัด — ตรวจแล้วกดบันทึกได้เลย', !!overErr);
      } catch (err) {
        wkMsg.value = 'อ่านไฟล์ไม่สำเร็จ: ' + err.message; wkTone.value = 'bad';
        flash('อ่านไฟล์ไม่สำเร็จ: ' + err.message, true);
      } finally { wkBusy.value = false; }
    }

    // ⚠️ ถาม bomIdx.rowsOf (ดัชนี) ไม่ใช่ activeBomRowsOf — ตัวนั้นกรองทั้งตาราง BOM ทุกครั้งที่ถาม
    //    template เรียกตัวนี้ 3 ครั้งต่อแถว และตารางมี v-model ทั้งใบ = พิมพ์ทีละตัวอักษรก็วิ่งใหม่หมด (ผู้ตรวจ #216)
    const wkBomOf = l => bomExpect(bomIdx.value.rowsOf(l.pn, poSince(l.po)), l.pn, l.code, l.orderQty);
    const wkPctOf = l => pctDiff(l, wkBomOf(l));

    const wkCheck = computed(() => checkWeekly(wkLines.value, {
      totals: wkTotals.value, materials: materials.value, entity: entity.value }));

    // ยังไม่มีวันหมดอายุ = บันทึกได้ แต่ต้องตามมาเติม · เคยรับแล้ว = อาจนำไฟล์เดิมเข้าซ้ำ
    const wkNoExp = computed(() => wkCheck.value.ready.filter(l => l.needExp && !l.expiry));
    const wkSeen = computed(() => seenBefore(wkCheck.value.ready, entries.value));
    // ⚠️ บรรทัดที่กรอกไม่ครบจะไม่ถูกบันทึก แล้วตารางถูกล้างทิ้งทั้งใบ = ของหายเงียบ (ผู้ตรวจ #98)
    // ใบที่กางจากไฟล์มีร้อยกว่าบรรทัด ไม่มีใครเห็นว่าหายไปกี่บรรทัดถ้าไม่บอก
    const wkSkip = computed(() => {
      const ready = new Set(wkCheck.value.ready);
      // ยอดไฟล์ปัดเป็นศูนย์ = ไม่มีอะไรให้รับ ไม่ใช่ไฟล์บอกไม่ครบ (kitLineOpen · codex ใบ 2 รอบ 3)
      return wkLines.value.filter(l => !ready.has(l) && kitLineOpen(l) && !l.legacy);   // legacy = บล็อกตั้งใจ (ไปเคลียร์ที่เรื่อง short) ไม่ใช่ไฟล์บอกไม่ครบ
    });
    // บรรทัดที่รับจากเอกสารนี้ไปแล้ว — ไม่บันทึกซ้ำ ไม่มีกล่องให้กดผ่าน (เจ้าของสั่ง 8 ธ.ค. 2026)
    const wkDone = computed(() => wkLines.value.filter(l => l.locked));

    function wkUseIssued() {
      for (const l of wkLines.value) {
        if (!kitLineOpen(l) || l.legacy) continue;   // รับครบแล้ว / ยอดไฟล์ปัดเป็นศูนย์ / เคยรับโดยไม่มีป้าย (บล็อก · เจ้าของสั่ง 12 ธ.ค. 2026) — ห้ามเติม
        if (l.qty === null || l.qty === '') l.qty = l.s41;
      }
    }

    const wkSaving = ref(false);      // กันกดบันทึกซ้อน — ดู inSaving
    async function saveWeekly() {
      if (wkSaving.value) return;
      const c = wkCheck.value;
      if (!wkH.person) { flash('ยังไม่ได้ใส่ชื่อผู้รับ', true); return; }
      if (futureBlocked(wkH.date)) return;
      if (!c.ready.length) {
        flash(wkDone.value.length && !wkSkip.value.length
          ? 'ไฟล์นี้รับครบไปแล้วทุกบรรทัด — ไม่มีอะไรให้บันทึก'
          : 'ไม่มีบรรทัดที่ไฟล์บอกครบทั้งรหัส · PO · ยอด — นำเข้าไฟล์ของรอบนี้ก่อน', true);
        return;
      }
      // ด่านรับเข้าตามไฟล์ — คิดจากสมุดล่าสุดตอนกด ไม่มีกล่องให้กดผ่าน (po-kit.js kitSaveCheck)
      // ตรวจรอบแรกก่อนกล่องยืนยัน (ไม่ให้คนกดผ่านกล่องแล้วค่อยโดนบล็อก) · ตรวจซ้ำหลังตั้งธงข้างล่าง
      const gate = kitSaveCheck(c.ready, entries.value, { entity: entity.value });
      if (!gate.ok) { flash(gate.error, true); return; }
      if (wkSkip.value.length && !confirm(
        [`มี ${wkSkip.value.length} บรรทัดที่ไฟล์บอกไม่ครบ (รหัส · PO · ยอด) จะไม่ถูกบันทึก`,   // แก้มือไม่ได้แล้ว (7 ธ.ค. 2026)
         'บันทึกแล้วตารางจะถูกล้าง บรรทัดพวกนี้หายไปด้วย',
         '', 'บันทึกต่อไหม'].join('\n'))) return;

      // ทุกข้อเตือนแล้วไปต่อได้ — INVARIANTS A4
      if (c.mismatch.length && !confirm(
        `มี ${c.mismatch.length} รหัสที่ยอดรวมไม่ตรงกับเอกสาร\nบันทึกต่อไหม`)) return;
      if (c.unknown.length && !confirm(
        `มี ${c.unknown.length} รหัสที่ยังไม่มีในทะเบียน\nบันทึกต่อไหม`)) return;
      if (c.otherEntities.length && !confirm(
        [`ใบนี้มีบรรทัดของ ${c.otherEntities.join(' · ')} ซึ่งไม่ใช่ ${entity.value} ที่เลือกอยู่`,
         'แต่ละบรรทัดจะถูกบันทึกเข้านิติบุคคลของตัวเอง ยอดไม่ปนกัน',
         `ผลคือบรรทัดพวกนั้นจะไม่โผล่ในหน้ายอดคงคลังของ ${entity.value}`,
         'ต้องสลับนิติบุคคลบนหัวจอถึงจะเห็น',
         '', 'บันทึกต่อไหม'].join('\n'))) return;
      // ⚠️ เคยห้ามบันทึกถ้ายังไม่มีวันหมดอายุ — เจ้าของปลดล็อกเมื่อ 22 ก.ย. 2026
      // ไฟล์ของ Delta ไม่มีช่องวันหมดอายุมาให้เลย ถ้ายังห้ามอยู่ ทั้งใบจะบันทึกไม่ได้สักบรรทัด
      // แล้วพนักงานจะกลับไปจดใส่กระดาษ ซึ่งแย่กว่าของที่ต้องตามมาเติมทีหลัง (A4)
      // 24 ก.ย. 2026 เลิกถามยืนยันด้วย เหลือกล่องเตือนบนจอ — ให้เหมือนหน้ารับเข้าปกติ (เจ้าของเคาะ)
      // ⚠️ เหลือเฉพาะใบที่รับก่อนโปรแกรมเริ่มจดชื่อไฟล์ (ไม่มีป้ายเอกสาร) — แยกไม่ออกว่าไฟล์เดิมหรือรอบใหม่
      //    คงกล่องนี้ไว้ชั่วคราวโดยตั้งใจ (weekly.js seenBefore) · รับจากเอกสารเดียวกันถูกตัดออกไปแล้ว
      if (wkSeen.value.length && !confirm(
        [`มี ${wkSeen.value.length} บรรทัดที่ PO กับรหัสเดิมเคยรับเข้าไปแล้วก่อนโปรแกรมเริ่มจดชื่อไฟล์`,
         'ถ้านี่คือการนำไฟล์เดิมเข้าซ้ำ ยอดจะเข้าคลังสองรอบ',
         '', 'บันทึกต่อไหม'].join('\n'))) return;

      // ⚠️ กล่องยืนยันข้างบนหยุดทั้งหน้าไว้ (ไม่มีอะไรวิ่งแทรก) · ตั้งธงก่อนด่านรอบสอง ปลดใน finally หลังใบเข้า entries.value
      wkSaving.value = true;
      try {
        const gate2 = kitSaveCheck(c.ready, entries.value, { entity: entity.value });
        if (!gate2.ok) { flash(gate2.error, true); return; }
        const posted = c.ready.map(l => makeEntry({
          // ⚠️ ใช้นิติบุคคลของบรรทัดนั้น ไม่ใช่ตัวที่เลือกอยู่บนหน้าจอ
          // เอกสารใบเดียวมีของสองโรงงานปนกันได้ ถ้าเขียนเป็นตัวเดียวกันหมด
          // ยอดจะข้ามโรงงานกันโดยไม่มีอะไรเตือน และตามแก้ทีหลังแทบไม่ได้
          entity: l.entity || entity.value, kind: 'receive',
          material_code: l.code, qty: Number(l.qty),
          // เว้นว่าง = วันที่รับเข้า (วันที่ว่าง = วันนี้) — กติกาเดียวกับหน้ารับเข้าปกติ (core/lots.js)
          lot: receiveLot(l.lot, wkH.date || todayLocal()) || '(ไม่ระบุ)',
          doc_kind: 'po', doc_ref: l.po, part_no: l.pn || '',
          at: atFrom(wkH.date), person: wkH.person, device: device.value,
          expiry_date: l.expiry || '',
          reqmt_qty: l.req === null || l.req === '' ? null : Number(l.req),
          issued_qty: l.s41 === null || l.s41 === '' ? null : Number(l.s41),
          // ชื่อไฟล์ + ป้ายเอกสาร ต่อท้าย — ตามรอย + กันรับซ้ำ (ห้ามลบท่อนป้าย)
          note: ['รับรวมรายรอบ', l.remark, fileNote(wkFile.value, l.tag)].filter(Boolean).join(' · ')
        }));
        await db.put('entries', posted);
        entries.value.push(...posted);
        db.announce('entries');
        flash(`บันทึกรับเข้ารวม ${posted.length} รายการ · วันที่ ${wkH.date}`);
        wkClear();
      } catch (err) { flash(err.message, true); }
      finally { wkSaving.value = false; }
    }

    // ── นำเข้า PO / Kit List ───────────────────────────────────────
    // ไฟล์จาก Delta สามแบบ อ่านด้วยตัวอ่านคนละตัว
    // แต่หน้านี้รับเข้าท่อแค่สองแบบ — PO รายวัน กับ Kit List (22-H)
    // กลุ่มจ่ายรวมยังต้องเดาชนิดให้ออก แต่เด้งไปแท็บรับเข้ารวมรายรอบ (เจ้าของ 22 ก.ย. 2026)
    const pos = ref([]);
    const poWeeks = ref([]);        // WK ที่พิมพ์เองในแท็บ MRP (ตาราง weeks · ซิงค์) — ตรรกะอยู่ที่ master/mrp.js
    const kits = ref([]);
    const shorts = ref([]);
    const imp = ref(null);          // ผลอ่านไฟล์ที่รอให้ตรวจก่อนกดนำเข้า
    const impChem = ref('');        // ไฟล์กลุ่มจ่ายรวมที่หลงมาที่หน้านี้ — บอกทางไปแท็บที่ถูก
    const impBusy = ref(false);
    const impDrag = ref(false);

    const KIND_LABEL = { po: 'PO รายวัน', kit: 'Kit List (22-H)', chem: 'Kit List กลุ่มจ่ายรวม' };

    /**
     * เดาว่าไฟล์ที่ลากมาเป็นแบบไหน จากเนื้อในไม่ใช่จากชื่อไฟล์
     * ชื่อไฟล์ของจริงตั้งไม่เป็นระบบ (22-H.xls · 4020600700-4020241300.xlsx)
     * และเดาผิดแล้วจะได้ข้อมูลเปล่า ๆ โดยไม่มีอะไรฟ้อง จึงลองอ่านจริงทั้งสามแบบแล้วดูว่าอันไหนได้ของ
     * ⚠️ ยังต้องเดาครบสามแบบแม้จะรับเข้าแค่สองแบบ — ถ้าเลิกเดาชนิดกลุ่มจ่ายรวม
     * ไฟล์แบบนั้นจะตกไปเข้าตัวอ่าน 22-H แล้วอ่านได้หน้าตาปกติโดยเอาเลขผู้ขายมาเป็นรหัสวัตถุดิบ
     */
    function detectAndParse(wb, XLSX) {
      const aoaOf = name => XLSX.utils.sheet_to_json(wb.Sheets[name],
                              { header: 1, defval: null, blankrows: true });
      const first = aoaOf(wb.SheetNames[0]);

      const chemBook = { sheets: wb.SheetNames.map(n => ({
        name: n,
        hidden: ((wb.Workbook && wb.Workbook.Sheets) || [])
                  .some(s => s.name === n && s.Hidden),
        aoa: aoaOf(n)
      })) };
      const chem = parseKitChem(chemBook);
      if (chem.rows.length) return { kind: 'chem', ...chem };

      const kit = parseKitList((pickKitSheet(chemBook.sheets) || { aoa: [] }).aoa);
      if (kit.rows.length) return { kind: 'kit', ...kit };

      const po = parsePoFile(first);
      if (po.pos.length) return { kind: 'po', ...po };

      return { kind: '', rows: [], pos: [] };
    }

    async function readImpFile(file) {
      impBusy.value = true; impChem.value = '';
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
        const p = detectAndParse(wb, XLSX);
        if (!p.kind) throw new Error('อ่านไม่ออกว่าเป็นไฟล์แบบไหน — ไม่เจอทั้งแถว PO และบรรทัด Kit List');

        // ⚠️ ไฟล์กลุ่มจ่ายรวมไม่รับที่หน้านี้แล้ว (เจ้าของ 22 ก.ย. 2026) — ต้องไปที่แท็บรับเข้ารวมรายรอบ
        // แต่ห้ามเอาการเดาไฟล์แบบนี้ออกจาก detectAndParse เด็ดขาด ลองกับไฟล์จริงแล้ว
        // ถ้าไม่เดาให้ มันจะตกไปเข้าตัวอ่าน Kit List (22-H) แล้ว "อ่านได้" หน้าตาปกติ 47 แถว
        // โดยเอาเลขผู้ขายมาเป็นรหัสวัตถุดิบทุกแถวและยอดหลักหมื่นล้าน — พังเงียบสนิท
        if (p.kind === 'chem') {
          impChem.value = file.name + ' · อ่านได้ ' + p.rows.length + ' บรรทัด';
          imp.value = null;
          return;
        }
        const rows = p.kind === 'po' ? p.pos : p.rows;
        const plan = p.kind === 'po'
          ? { total: p.pos.length, fresh: p.pos.filter(x => !pos.value.some(y => y.id === x.id)),
              dup: 0, pos: p.pos.map(x => x.po), noPo: [], codeNew: [], totalIssue: 0 }
          : importPlanKit(rows, { existing: kits.value, materials: materials.value,
                                  poList: pos.value });
        if (p.kind === 'po') { plan.dup = p.pos.length - plan.fresh.length; plan.noteUpd = poNoteUpdates(p.pos, pos.value); }
        imp.value = { fileName: file.name, ...p, plan };
      } catch (err) {
        flash('อ่านไฟล์ไม่สำเร็จ: ' + err.message, true);
        imp.value = null;
      } finally { impBusy.value = false; }
    }

    const onDropImp = e => { impDrag.value = false;
      if (e.dataTransfer.files[0]) readImpFile(e.dataTransfer.files[0]); };
    const onPickImp = e => { if (e.target.files[0]) readImpFile(e.target.files[0]); e.target.value = ''; };

    async function applyImp() {
      const p = imp.value;
      if (!p) return;
      impBusy.value = true;
      try {
        if (p.kind === 'po') {
          // ตัวเดียวกันทั้งในเครื่องและบนจอ — db.put ติดธง dirty บนตัวที่ส่งเข้าไป (ตรวจทั้งโปรแกรม ข้อ 2)
          const rows = p.plan.fresh.map(plain), upd = (p.plan.noteUpd || []).map(plain);
          await db.put('pos', [...rows, ...upd]);
          pos.value.push(...rows);
          // แถวเดิมที่หมายเหตุคอลัมน์ L เปลี่ยน — แทนที่ตัวบนจอด้วยตัวที่ติดธง dirty แล้ว (ตัวเดียวกับที่ส่ง db.put)
          for (const u of upd) { const i = pos.value.findIndex(x => x.id === u.id); if (i >= 0) pos.value.splice(i, 1, u); }
          // ไม่สร้างเรื่อง short จากไฟล์ PO แล้ว (เจ้าของสั่ง 7 พ.ย. 2026) — ดู parsePoFile
          flash(`นำเข้า PO ${p.plan.fresh.length} รายการ` + (upd.length ? ` · อัปเดตหมายเหตุคอลัมน์ L ${upd.length} ใบ` : ''));
        } else {
          const rows = p.plan.fresh.map(plain);
          await db.put('kits', rows);
          kits.value.push(...rows);
          flash(`นำเข้า ${KIND_LABEL[p.kind]} ${p.plan.fresh.length} รายการ · ${p.plan.pos.length} PO`);
        }
        imp.value = null;
      } catch (err) { flash(err.message, true); }
      finally { impBusy.value = false; }
    }

    /* ตัวเลข "ของขาด" บนหน้าแรก — กฎการกรองอยู่ใน master/follow.js ที่เทสถึง */
    const openShorts = computed(() => openFollow(shorts.value, { kind: 'short', entity: entity.value }));
    const poToday = computed(() => {
      const d = todayLocal();
      return posVisible.value.filter(p => p.date === d);
    });
    /* รายการ PO บนหน้าข้อมูลตั้งต้น — เจ้าของ 17 ก.ย. 2026
     * เดิมเรียงวันที่ใหม่ก่อนแล้วตัดเหลือ 40 แถว และไม่มีช่องค้น
     * พอ PO เข้ามาวันละหลายสิบใบ ของเมื่อวานก็หลุดจอ และหาย้อนหลังในหน้านี้ไม่ได้เลย
     * ใช้ searchPos ตัวเดียวกับกล่องค้นเลข PO — พิมพ์ 4 ตัวท้ายก็เจอ · ไม่พิมพ์อะไร = ครบทุกใบ เรียงวันที่ใหม่ก่อน */
    const poQ = ref('');

    /* แยกรายการ PO ตามนิติบุคคล (เจ้าของ 17 ก.ย. 2026)
     * เอกสารของ Delta ไม่มีช่องนิติบุคคลรายแถว — ดูจาก **รูปแบบเลขที่ PO อย่างเดียว**
     * ⚠️ ไม่ดูคอลัมน์ผู้รับเหมาในไฟล์ (ช่อง sub) เจ้าของยืนยัน 19 ก.ย. 2026 ว่ากรอกมาไม่ตรงเป็นบางใบ
     * ใบของนิติบุคคลอื่นถูกซ่อน แต่บอกจำนวนไว้ใต้ตาราง ไม่ให้หายเงียบ ๆ
     * ใบที่ตัดสินไม่ได้ หรือเป็นของรหัสที่ยังไม่มีในทะเบียน ขึ้นทุกนิติบุคคลพร้อมป้ายเตือน */
    const poOwnerOfRow = p => poOwnerOf(p && p.po, { known: entCodes.value });
    const posVisible = computed(() => pos.value.filter(p => poVisibleTo(poOwnerOfRow(p), entity.value)));
    const poHidden = computed(() => pos.value.length - posVisible.value.length);
    const poUnknownOwner = computed(() => posVisible.value.filter(p => poOwnerOfRow(p).from === 'unknown').length);
    const poOffRegistry = computed(() =>
      [...new Set(posVisible.value.filter(p => poOwnerOfRow(p).from === 'unregistered')
                                  .map(p => poOwnerOfRow(p).code))].sort());

    const ownerOfPoNo = po => poOwnerOf(po, { known: entCodes.value });
    /** บรรทัด Kit List ของนิติบุคคลที่เลือกอยู่ — ตัวนับบนหัวการ์ดต้องนับชุดเดียวกับที่ตารางแสดง
     *  ตระกูล chem (รวมแถวที่ตัดจากยอด over) ไม่นับ เพราะ kitCountByPo ในตารางเดียวกันก็ไม่นับ */
    const kitsVisible = computed(() => kits.value.filter(k => !isChemKit(k) && poVisibleTo(ownerOfPoNo(k.po), entity.value)));

    const poRows = computed(() => searchPos(posVisible.value, poQ.value, { limit: Infinity }));
    const poDraw = drawing(poRows);

    /** จำนวนบรรทัด Kit List (22-H) ต่อ PO — นับรอบเดียวเก็บเป็น Map
     *  ⚠️ ห้ามให้เทมเพลตไล่ kits ทั้งตารางในทุกแถว — ตารางนี้แสดงครบทุกใบแล้ว ไม่ได้ตัดที่ 40 เหมือนเดิม
     *  กลุ่มจ่ายรวม (chem) ไม่นับ เพราะไม่ได้มาพร้อม PO */
    const kitCountByPo = computed(() => {
      const m = new Map();
      for (const k of kits.value) {
        if (isChemKit(k)) continue;
        const key = String(k.po || '');
        if (key) m.set(key, (m.get(key) || 0) + 1);
      }
      return m;
    });

    /* ── หน้า short รอส่ง (Mat Follow up) ───────────────────────────
     * ย้ายมาจากการ์ดที่เคยแปะอยู่ท้ายหน้า PO / Kit List
     * ที่นั่นเห็นได้เฉพาะตอนเข้าไปนำเข้าไฟล์ ทั้งที่เป็นงานที่ต้องไล่ทุกวัน */
    const fsSearch = ref('');
    // ปุ่มกรองบนหัวหน้า (เจ้าของสั่ง 21 พ.ย. 2026) — แทนช่องติ๊ก "แสดงที่ปิดแล้ว" กับการ์ดยกเลิกท้ายหน้า · ค่าตั้งต้น = เรื่องที่รอของ
    const fsSeg = ref('open');
    const fsShowDone = computed(() => fsSeg.value === 'done');
    const doneFirst = (done, rows) => done ? newestDone(rows) : rows;   // ปุ่มปิดแล้ว = ปิดล่าสุดก่อน
    const fsBy = ref('');
    // บันทึกตอนออกจากช่อง ไม่ใช่ทุกครั้งที่กดแป้น — แบบเดียวกับ saveStore
    const saveFsBy = () => db.setMeta('followBy', fsBy.value || '')
      .catch(err => flash('เก็บชื่อผู้บันทึกไม่สำเร็จ: ' + err.message, true));
    /** ยอดที่รับมาแล้วของแต่ละแถว — เว้นว่างไว้แปลว่าปิดทั้งใบ */
    const fsGot = reactive({});

    /** แถวที่ยังไม่มีเจ้าของ — ขึ้นแถบเตือนแยก ไม่ปล่อยปนในตาราง
     *  ไม่งั้นคนจะคีย์ยอดของโรงงานตัวเองใส่แถวของโรงงานอื่นโดยไม่รู้ */
    const fsNoEntity = computed(() => orphanFollow(shorts.value, { kind: 'short' }));

    /* ⚠️ เก็บกองเต็มไว้ แล้วค่อยตัดตอนแสดง — ตัดที่ SHOW_MAX เงียบ ๆ แล้วแถวที่เกิน
       จะหายไปโดยไม่มีอะไรบอก (ผู้ตรวจ #67) · หน้าจอต้องรู้ยอดเต็มถึงจะบอกได้ว่าถูกตัด */
    // ปุ่ม "ปิดแล้ว" = เฉพาะที่ปิดแล้ว · ปุ่ม "รอของ" = ที่ยังค้าง (listFollow ไม่คืนเรื่องที่ยกเลิกอยู่แล้ว)
    const fsAll = computed(() => doneFirst(fsShowDone.value, listFollow(shorts.value, {
      kind: 'short', entity: entity.value, q: fsSearch.value,
      showDone: fsShowDone.value, today: todayLocal(), headerOf: poIdx.value
    }).filter(r => (r.st === 'done') === fsShowDone.value)));
    /** P/N ที่ตาราง short แสดง — ไม่มีในเรื่อง = หาจากไฟล์ PO (ตัวจาง) · ตรรกะอยู่ที่ partNoOf */
    const fsPn = s => partNoOf(s, poIdx.value);
    // แถวที่กดมาจากป้าย "จบเรื่องแล้ว" ในแท็บ MRP — ขึ้นเสมอแม้เลย SHOW_MAX (sliceKeep) · ออกจากแท็บ short / over = ล้าง
    const followPin = ref('');
    const fsRows = computed(() => sliceKeep(fsAll.value, SHOW_MAX, r => r.s.id === followPin.value));


    /** เขียนแถวที่แก้แล้วกลับเข้าที่เดิม — ธง dirty ต้องติดบนตัวที่หน้าจอถืออยู่ */
    async function fsPut(rec) {
      await db.put('shorts', rec);
      const i = shorts.value.findIndex(x => x.id === rec.id);
      if (i >= 0) shorts.value.splice(i, 1, rec);
      else shorts.value.push(rec);
    }

    async function fsAssign(row) {
      if (!entity.value) { flash('ยังไม่ได้เลือกนิติบุคคลที่หัวจอ', true); return; }
      await fsPut({ ...plain(row), entity: entity.value,
                    updated_at: new Date().toISOString() });
      flash(`ย้าย ${row.po || row.code} ไปนิติบุคคล ${entity.value} แล้ว`);
    }

    /**
     * ปิดเรื่อง — เว้นช่องยอดไว้ = ปิดทั้งใบ · ใส่ยอด = ของมาบางส่วน
     *
     * ⚠️ ต้องมี try/catch · closeFollow โยน error ได้ทั้งกรณีปิดเกินยอดที่ค้าง
     *    และกรณีแถวถูกยกเลิกไปแล้ว · ปล่อยให้ promise reject เงียบ ๆ แปลว่า
     *    คนกดปุ่มแล้วไม่มีอะไรเกิดขึ้นและไม่รู้ว่าทำไม ซึ่งขัด INVARIANTS G3
     */
    // กด "มาแล้ว" = รับเข้าคลังทุกครั้ง (เจ้าของสั่ง 10 ต.ค. 2026 · ช่องติ๊กเอาออกถูกตัด 26 พ.ย. 2026 · ตรรกะอยู่ที่ master/follow.js arriveShort)
    // วันที่ของมาจริง — ของมาเมื่อวานแต่เพิ่งมากดวันนี้ คีย์ย้อนได้ (เจ้าของสั่ง 10 ต.ค. 2026)
    // ⚠️ จอเปิดค้างข้ามคืน ช่องต้องเลื่อนเป็นวันนี้เอง (over ตั้งใหม่ทุกครั้งที่เปิดกล่อง · ช่องนี้อยู่ถาวรจึงต้องเช็กเอง)
    let fsDateOn = todayLocal();
    const fsDate = ref(fsDateOn);
    function fsDayNow() {
      const t = todayLocal();
      if (fsDateOn !== t) { fsDate.value = rollDay(fsDate.value, fsDateOn, t); fsDateOn = t; }
      return fsDate.value || t;
    }
    watch(tab, k => { if (k === 'fshort') fsDayNow(); });
    async function fsClose(row) {
      const raw = fsGot[row.id];
      if (futureBlocked(fsDayNow())) return;
      // กุญแจราย PO + รหัส — สองเรื่องของคู่เดียวกันกดซ้อนกันในแท็บนี้ จะเห็นเพดาน BOM ก้อนเดียวกันแล้วผ่านทั้งคู่ (codex ข้อ 3)
      const pairLock = 'fsbom|' + row.entity + '|' + row.po + '|' + normCode(row.code);
      try {
        await startOnce(starting, 'fsclose|' + row.id, async () => {
          if (!await startOnce(starting, pairLock, async () => {
            const day = fsDayNow();
            /* อ่านเรื่องกับสมุดจากฐานข้อมูลในเครื่องตอนกด ไม่ใช้ของที่ค้างในหน่วยความจำ (codex ข้อ 3)
             * อีกแท็บอาจเพิ่งกด "มาแล้ว" เรื่องเดียวกัน — ใช้แถวเดิมแล้วยอดค้างเก่าจะรับซ้ำได้ · ซิงค์อาจเพิ่งดึงใบรับเข้ามา */
            /* codex รอบ 2 ข้อ 8 — เรื่อง: อ่านแถวเดียวด้วยกุญแจหลัก id (ไม่ต้องมี index) · ไม่เจอ (id เก่าในเครื่องเป็นตัวเลขได้) = อ่านทั้งตารางแบบเดิม
             * สมุด: ยังอ่านทั้งตาราง — index by_code เทียบรหัสแบบตรงตัว แต่แถวเก่าในเครื่องเก็บรหัสเป็นตัวเลขได้ (issue #36 ซ่อมแค่ตอนโหลด)
             *       และ bomLeftOf เทียบรหัสแบบไม่สนตัวพิมพ์ อ่านผ่าน index แล้วตกแถวรับเข้า = เพดานหลวมเกินจริงแบบเงียบ */
            const [one, dbEntries] = await Promise.all([db.get('shorts', row.id), db.all('entries')]);
            const dbShorts = one ? [one] : await db.all('shorts');
            const cur = freshFollow(normKeysAll(dbShorts), plain(row)), book = normKeysAll(dbEntries);
            const { rec, entry } = arriveShort(cur, {
              qty: raw === '' || raw == null ? undefined : Number(raw),
              person: fsBy.value, device: device.value, date: day, at: atFrom(day), bom: bomNowOf(book, cur)
            });
            // ลงสมุดก่อน แล้วค่อยปิดเรื่อง — ถ้าปิดเรื่องไม่สำเร็จ ของยังอยู่ในคลังตามจริง
            await db.put('entries', [entry]); entries.value.push(entry); db.announce('shorts');   // สมุด + เรื่อง (ดู db.onChange)
            await fsPut(rec);
            fsGot[row.id] = '';
            const recv = ` · รับเข้าคลัง ${entry.qty} แล้ว`;
            flash((statusOf(rec) === 'done'
              ? `ปิดเรื่อง ${rec.po || rec.code} แล้ว`
              : `รับมาแล้ว ${rec.done_qty} · ยังค้าง ${remainOf(rec)}`) + recv);
          })) flash('กำลังบันทึกอีกเรื่องของ PO + รหัสนี้อยู่ — รอสักครู่แล้วกด "มาแล้ว" ใหม่', true);
        });
      } catch (err) { flash(err.message, true); }
    }
    /* เพดาน BOM ของ PO ของเรื่อง — ใช้ทั้ง "มาแล้ว" กับ "ทดแทน short" (เจ้าของเคาะ 9 ธ.ค. 2026 · กติกาอยู่ที่ arriveCap / offsetShorts)
     * bomRowsOf ตัวเดียวกับ shortAll ให้รุ่นสูตรตรงกัน · เรื่องที่ยังไม่มีนิติบุคคล = ไม่คิด (bomLeftOf โยน A3) ปล่อยให้ตัวรับบอกทางออกเอง */
    const bomNowOf = (book, s) => s.entity ? bomLeftOf(book, s.entity, s.po, s.code,
      { headerOf: poIdx.value, bomRowsOf: bomIdx.value.rowsOf }) : { left: null, why: '' };

    /* บรรทัดในกล่องยืนยัน "เอากลับ" — ล้างเศษที่ยกเลิกตาม (เจ้าของสั่ง 5 ธ.ค. 2026) · หลักฐาน = PO · รหัส · ส่วนต่างที่จะกลับเข้ายอด */
    const fracMsg = fr => fr.length ? `\n\n• ยกเลิกล้างเศษที่ทำหลังใบเหล่านี้ ${fr.length} รายการ`
      + ` (${fr.map(e => `PO ${e.doc_ref} ${e.material_code} ${e.delta}`).join(', ')}) — ถ้ายังเหลือเศษจริง ป้าย "เศษ" จะกลับมาให้ล้างใหม่` : '';
    async function fsReopen(row) {
      try {
        const { rec, voids, fracs, overRecs } = reopenShort(plain(row), entries.value, { by: fsBy.value, follows: shorts.value });
        if (voids.length) {
          // ของที่เบิกออกไปแล้ว ยกเลิกรับเข้าแล้วยอดจะติดลบ — เตือน ไม่บล็อก (A4)
          // หักสะสมต่อคู่ใน negAfterVoids — เทียบทีละใบจะเตือนน้อยกว่าจริง (ผู้ตรวจ #130 รอบ 6)
          const neg = negAfterVoids(entries.value, [...voids, ...fracs]);
          // รับเข้าจากคู่ทดแทน (คืนของ แบบ 2) ยกเลิกแล้วคงคลังไม่ขยับ — แยกบอก (ผู้ตรวจ #199)
          const { pairs, singles } = splitPairs(voids);
          if (!confirm('เอาเรื่องกลับ ='
              + (singles.length ? `\n\n• ยกเลิกรายการรับเข้าที่ปุ่ม "มาแล้ว" สร้างไว้ ${singles.length} รายการ`
                  + ` (${singles.map(v => v.material_code + ' ' + v.qty).join(', ')})` : '')
              + (pairs.length ? `\n\n• ยกเลิกคู่ทดแทนจาก over ${pairs.length} คู่`
                  + ` (${pairs.map(v => v.material_code + ' ' + v.qty).join(', ')}) — ยอดคงคลังไม่เปลี่ยน · ยอดค้างของเรื่อง over กลับมา` : '')
              + fracMsg(fracs)
              + neg.map(n => `\n\n⚠️ ${n.material_code} ถูกเบิกออกไปแล้ว ยกเลิกแล้วยอดคงคลังจะติดลบเป็น ${n.after}`).join('')
              + '\n\nทำต่อไหม')) return;
          await db.put('entries', [...voids, ...fracs]);
          for (const v of [...voids, ...fracs]) { const i = entries.value.findIndex(e => e.id === v.id); if (i >= 0) entries.value.splice(i, 1, v); }
          db.announce('shorts');   // สมุด + เรื่อง (ดู db.onChange)
        }
        await fsPut(rec);
        // รับเข้าที่มาจาก "คืนของ แบบ 2" — คืนยอดค้างให้เรื่อง over คู่ด้วย
        for (const o of overRecs) await fsPut(o);
        flash('เปิดเรื่องกลับมาแล้ว · ยอดที่ปิดไว้ถูกล้าง' + (voids.length ? ` · ยกเลิก ${voids.length} รายการ` : '')
              + (fracs.length ? ` · ยกเลิกล้างเศษที่คู่กัน ${fracs.length} รายการ` : '')
              + (overRecs.length ? ` · คืนยอดค้างให้ over ${overRecs.length} เรื่อง` : ''));
      } catch (err) { flash(err.message, true); }
    }

    /* ── หน้า over รอคืน (Mat Follow up 6/8) ────────────────────────
     * ของเกิน = รับมาเกินกว่าที่สูตรของ P/N ใบนั้นต้องใช้ ต้องส่งคืน Delta
     * สามการ์ดแยกกันโดยตั้งใจ — ที่ระบบคำนวณได้ · เรื่องที่ตั้งไว้แล้ว · คำนวณไม่ได้
     *
     * ⚠️ การ์ดที่สามขาดไม่ได้ · PO ที่ไม่มีสูตรหรือยังไม่รู้จำนวนสั่ง คำนวณยอดเกินไม่ได้
     *    ไม่โชว์ไว้ มันจะหายจากจอโดยไม่มีใครรู้ว่าตกหล่น */
    const unitOf = code => (matOf(code) || {}).unit || '';   // ดัชนี ไม่ไล่ทั้งทะเบียน — เรียกทุกแถวของการ์ด
    const foSearch = ref('');
    const foSeg = ref('open');   // แบบเดียวกับ fsSeg
    const foShowDone = computed(() => foSeg.value === 'done');

    /** ยอดต่อชิ้นจากสูตร — ⚠️ ต้องคืน "ตัวเลข" ไม่ใช่อ็อบเจกต์ทั้งแถว
     *  ส่ง byPn() ของ bom.js เข้าไปแล้วจะคูณได้ NaN เงียบ ๆ
     *  (กับดักเดิมของตัวคิดยอดเกินรุ่นแรก ซึ่งลบทิ้งไปแล้วในใบ 8) */
    /* ดัชนี PO / สูตร ทำครั้งเดียวต่อการเปลี่ยนข้อมูล (เจ้าของแจ้ง 4 พ.ย. 2026 หน้า over โหลดนาน)
     * เดิมถาม poHeader / activeBomRowsOf ทีละคู่ PO+รหัส — กรองและเรียงทั้งตารางทุกครั้ง · ผลเท่าเดิมทุกแถว (มีเทสคุม) */
    const poIdx = computed(() => poHeaderIndex(pos.value));
    /** วันที่ของ PO จากไฟล์ PO ที่นำเข้า — คอลัมน์ "วันที่ PO" ในหน้า short / over (เจ้าของขอ 14 พ.ย. 2026) · ไม่มี = '' */
    const poDateOf = po => (poIdx.value(po) || {}).date || '';
    const bomIdx = computed(() => bomIndex(bom.value));
    const bomUsageOf = (pn, code, date, has) => bomIdx.value.usageOf(pn, code, date, has);

    /* ── MRP ราย PO (เจ้าของสั่ง 12 พ.ย. 2026) ── ตรรกะอยู่ที่ master/mrp.js · ที่นี่ต่อสายอย่างเดียว */
    const mrpQ = ref(''), mrpFilter = ref('all'), mrpDone = ref(false), mrpOpen = ref({});

    /* สถานะส่งของจากโปรแกรม plan (เจ้าของสั่ง 13 พ.ย. 2026 · แบบ ข) — Apps Script ฝั่งคลังเปิดชีตของ plan ให้เอง
     * (บัญชี Google เดียวกัน) ทุกเครื่องจึงไม่ต้องตั้งอะไรเพิ่ม · ใช้ URL / token ของซิงค์ตัวเดิม (api)
     * สคริปต์ส่งมาแค่คอลัมน์ที่ใช้ · ตัวสรุปราย PO อยู่ที่ planShipList ที่เดียว
     * เก็บผลสรุปไว้ในเครื่อง (meta plan_ship) — เน็ตหลุดก็ยังใช้ของที่ดึงไว้ล่าสุด และบอกเวลาบนจอ
     * ยังไม่เคยดึงได้เลย = PO เก่ากว่า MRP_FRESH_DAYS วันนับว่าจบแทน (เจ้าของเคาะ 90 วัน) */
    const planShip = reactive({ at: '', list: null, state: '', error: '' });
    const PLAN_STALE_MS = 10 * 60 * 1000;
    db.getMeta('plan_ship', null).then(v => {
      if (v && Array.isArray(v.list)) { planShip.list = v.list; planShip.at = v.at || ''; }
    }).catch(() => {});
    async function planPull(quiet = false) {
      if (!sync.url || planShip.state === 'busy') return;
      planShip.state = 'busy'; planShip.error = '';
      try {
        const d = await api('planShip');
        planShip.list = planShipList(d.orders, d.records);
        planShip.at = new Date().toISOString(); planShip.state = 'ok';
        await db.setMeta('plan_ship', { at: planShip.at, list: planShip.list });
        if (!quiet) flash(`ดึงสถานะส่งของจาก plan แล้ว · ${planShip.list.length} PO`);
      } catch (e) {
        planShip.state = 'error';
        planShip.error = looksLikeOldScript(e.message)
          ? 'ดึงจาก plan ไม่ได้ — Apps Script ฝั่งคลังยังเป็นรุ่นเก่า ต้องอัปเดตสคริปต์ก่อน (แจ้งเจ้าของ)'
          : 'ดึงจาก plan ไม่ได้ — ' + e.message;
      }
    }
    const planAtText = computed(() => {
      if (!planShip.at) return '';
      const d = new Date(planShip.at);
      return isNaN(d) ? '' : d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    });
    // เปิดแท็บ MRP แล้วข้อมูล plan เก่ากว่า 10 นาที = ดึงใหม่เงียบ ๆ
    watch(() => tab.value === 'mrp', on => {
      if (on && !(Date.now() - Date.parse(planShip.at || 0) < PLAN_STALE_MS)) planPull(true);
    });

    const mrpCalc = computed(() => {
      if (!entity.value) return { rows: [], err: 'เลือกนิติบุคคลที่มุมขวาบนก่อน แล้วตารางจะขึ้น' };   // A3 — ไม่โชว์ข้ามนิติบุคคล
      try {
        return { rows: mrpRows(entries.value, entity.value, { poList: posVisible.value, bomRowsOf: bomIdx.value.rowsOf,
                                                              follows: shorts.value, today: todayLocal(),
                                                              plan: planMap(planShip.list), catOf,
                                                              weeks: poWeekMap(poWeeks.value), tolOf: fracTolAt }), err: '' };
      } catch (e) { return { rows: [], err: 'คิด MRP ไม่ได้ — ' + e.message + ' · แจ้งเจ้าของพร้อมข้อความนี้' }; }
    });
    const mrpAll = computed(() => mrpCalc.value.rows);
    const mrpErr = computed(() => mrpCalc.value.err);
    const mrpNoPo = computed(() => mrpNoPoIssues(entries.value, entity.value));
    const mrpBase = computed(() => mrpAll.value.filter(r => (mrpDone.value || !r.done) && mrpMatch(r, mrpQ.value)));
    const mrpCounts = computed(() => Object.fromEntries(Object.entries(MRP_FILTERS).map(([k, f]) => [k, mrpBase.value.filter(f).length])));
    // ใบที่ปุ่ม "กลับไป MRP" พากลับมา ขึ้นแม้หลุดตัวกรอง (mrpKeep) · เปลี่ยนตัวกรอง / คำค้นเมื่อไหร่ = ล้าง
    const mrpPin = ref('');
    watch([mrpQ, mrpFilter, mrpDone], () => { mrpPin.value = ''; });
    const mrpShown = computed(() => mrpKeep(mrpAll.value, mrpBase.value.filter(MRP_FILTERS[mrpFilter.value] || MRP_FILTERS.all), mrpPin.value));
    const mrpDraw = drawing(mrpShown, r => r.po === mrpPin.value);   // ใบที่กดกลับมาจาก short/over ต้องขึ้นทันที
    // นับตามตัวกรองที่เลือกอยู่ด้วย — กด "มี Short" แล้วไม่ควรบอกว่ามีใบที่จบซ่อนอยู่ (ผู้ตรวจ #156 ข้อ 6)
    const mrpHidden = computed(() => (mrpDone.value ? 0 : mrpAll.value.filter(r => r.done && r.po !== mrpPin.value && mrpMatch(r, mrpQ.value)
      && (MRP_FILTERS[mrpFilter.value] || MRP_FILTERS.all)(r)).length));
    async function mrpSetDate(po, date, el) {
      if (!date) return;
      if (futureBlocked(date)) { if (el) el.value = ''; return; }   // ช่องไม่ผูก v-model — ล้างเอง ไม่งั้นจอค้างวันที่ที่ไม่ได้บันทึก
      try {
        const changed = fillPoDate(pos.value, po, date);
        if (!changed.length) return;   // ไม่มีแถวไหนเปลี่ยน (เติมไปแล้ว) — ไม่ขึ้นว่าบันทึก (ผู้ตรวจ #156 รอบ 2 ข้อ 5)
        await db.put('pos', changed.map(plain));
        flash(`เติมวันที่ ${po} = ${date} แล้ว`);
      } catch (e) { flash(e.message, true); }
    }
    /* WK พิมพ์เอง (เจ้าของสั่ง 15 พ.ย. 2026) — ช่องขึ้นเฉพาะใบที่ plan / ล็อตไม่มี WK · เว้นว่าง = ลบ */
    async function mrpSetWeek(po, v) {
      try {
        const row = setPoWeek(poWeeks.value, po, v, { by: device.value, now: new Date().toISOString() });
        if (!row) return;
        await db.put('weeks', [plain(row)]);
        flash(row.deleted ? `ลบ WK ของ ${po} แล้ว` : `ตั้ง WK${row.week} ให้ ${po} แล้ว`);
      } catch (e) { flash(e.message, true); }
    }
    const mrpToggle = po => { mrpOpen.value = { ...mrpOpen.value, [po]: !mrpOpen.value[po] }; };
    const mrpOpenAll = () => { const o = { ...mrpOpen.value }; for (const r of mrpShown.value) o[r.po] = true; mrpOpen.value = o; };
    const mrpCloseAll = () => { mrpOpen.value = {}; };
    const mrpMat = c => matIndex.value.get(normCode(c)) || {};
    const mrpName = c => mrpMat(c).description || '—';
    const mrpUnit = c => mrpMat(c).unit || '';
    /* มือถือ: ย่อทั้งตารางให้พอดีจอแทนการเลื่อนข้าง (เจ้าของขอ 12 พ.ย. 2026) · จอกว้างกว่า 760px ใช้ขนาดปกติ */
    const mrpBox = ref(null), mrpTable = ref(null);
    function mrpFit() {
      const box = mrpBox.value, t = mrpTable.value;
      if (!box || !t) return;
      t.style.zoom = '';
      if (window.innerWidth > 760) return;
      if (t.scrollWidth > box.clientWidth) t.style.zoom = String(Math.max(0.4, box.clientWidth / t.scrollWidth));
    }
    // อ่าน mrpShown เฉพาะตอนอยู่แท็บ MRP — แท็บอื่นไม่ต้องจ่ายค่าคิด (ผู้ตรวจ #156 ข้อ 2)
    watch(() => tab.value === 'mrp' && [mrpShown.value, mrpOpen.value], () => nextTick(mrpFit));
    window.addEventListener('resize', mrpFit);

    /* ── ของขาดที่คิดจากการรับเข้า (เจ้าของสั่ง 28 ก.ย. 2026) ── ตรรกะอยู่ที่ master/follow.js shortAll
     * คิดครั้งเดียวแบบ all: true (ทุกรหัสในสูตรของ PO ที่รับแล้ว) แล้วแบ่งใช้สองทาง:
     *   การ์ด "ยังรับไม่ครบตาม BOM" = ขาดมากกว่า SHORT_MIN (ทุกยอดที่ขาด) ที่ยังไม่มีเรื่องเปิดอยู่
     *   คอลัมน์ "ระบบคิดได้" ในตารางเรื่อง = เทียบยอดที่ยังค้างของเรื่องกับยอดขาดที่คิดได้ตอนนี้ */
    const fsCalc = computed(() => {
      if (!entity.value) return [];
      try {
        return shortAll(entries.value, entity.value, { headerOf: poIdx.value,
                        bomRowsOf: bomIdx.value.rowsOf, all: true, tolOf: fracTolAt });
      } catch (err) { console.error(err); return []; }
    });
    const fsNew = computed(() =>
      shortPending(fsCalc.value.filter(r => !r.why && r.short > SHORT_MIN && !r.tiny), shorts.value, { entity: entity.value }));
    const fsBlocked = computed(() => fsCalc.value.filter(r => r.why));
    // ⚠️ คิดครั้งเดียวต่อแถวที่แสดง แล้วให้เทมเพลตหยิบจาก Map — เทมเพลตเรียกหลายครั้งต่อแถวทุกครั้งที่จอรีเฟรช
    //    เรียก shortCheckOf ตรง ๆ ในเทมเพลตทำตารางช้าลงสามเท่า (ผู้ตรวจ #115 ข้อ 1)
    const fsCheckById = computed(() => {
      const check = shortChecker(fsCalc.value), m = new Map();
      for (const r of fsRows.value) m.set(r.s.id, check(r.s));
      return m;
    });
    const NO_CHECK = { calc: null, why: '', same: null };
    const fsCheck = s => fsCheckById.value.get(s.id) || NO_CHECK;
    /** ป้าย "ต่าง" ต้องบอกเหตุด้วย (เจ้าของขอ 25 พ.ย. 2026) — ตรรกะอยู่ที่ shortDiffExplainer · คิดเฉพาะแถวที่แสดง */
    const fsWhyById = computed(() => {
      const rowsOf = bomIdx.value.rowsOf;
      const explain = shortDiffExplainer(fsCalc.value, shorts.value,
        // รุ่นตามวันที่ PO ให้ตรงกับที่ shortAll คิดยอด · () => true = รหัสที่ยืมข้ามรุ่นได้แถวเดียวกับที่ shortAll ใช้
        (pn, code, po) => rowsOf(pn, poSince(po), () => true).find(b => normCode(b.code) === normCode(code)) || null);
      const m = new Map();
      for (const r of fsRows.value) { const w = explain(r.s); if (w.length) m.set(r.s.id, w); }
      return m;
    });
    const fsWhy = s => fsWhyById.value.get(s.id) || [];
    // bubble เปิดทีละอัน · กดป้ายเดิมซ้ำ หรือกดที่อื่นบนจอ = ปิด
    const fsWhyId = ref('');
    /* ⚠️ bubble เป็น position:fixed วางจากตำแหน่งป้ายที่กด — absolute ในตารางถูกกล่องเลื่อน (overflow:auto) ตัด
     *    แถวล่างสุดของตารางเห็นแค่ขอบบน · ใกล้ขอบล่างจอ = เปิดขึ้นข้างบน · เลื่อนจอ = ปิด (fixed ไม่เลื่อนตามแถว) */
    const fsWhyPos = ref({});
    const fsWhyFlip = (id, ev) => {
      if (fsWhyId.value === id) { fsWhyId.value = ''; return; }
      const r = ev && ev.currentTarget ? ev.currentTarget.getBoundingClientRect() : null;
      if (r) {
        const right = Math.max(8, window.innerWidth - r.right);
        fsWhyPos.value = r.bottom > window.innerHeight * 0.6
          ? { right: right + 'px', bottom: (window.innerHeight - r.top + 4) + 'px' }
          : { right: right + 'px', top: (r.bottom + 4) + 'px' };
      }
      fsWhyId.value = id;
    };
    const fsWhyClose = () => { if (fsWhyId.value) fsWhyId.value = ''; };
    window.addEventListener('click', fsWhyClose);
    window.addEventListener('scroll', fsWhyClose, true);
    window.addEventListener('resize', fsWhyClose);
    /* ปุ่มตั้งเรื่องกดซ้ำระหว่างบันทึกไม่ได้ (master/follow.js startOnce) — กดรัวเคยได้ over ซ้ำ 144 เรื่อง */
    const starting = reactive(new Set());
    const isStarting = (kind, row) => starting.has(startKey(kind, row));
    async function fsStart(row) {
      try {
        await startOnce(starting, startKey('short', row), async () => {
          const rec = fromShortRow(row, { entity: entity.value, person: fsBy.value,
                                          unit: unitOf(row.code), date: todayLocal(), follows: shorts.value });
          await fsPut(rec);
          flash(`ตั้งเรื่องขาด ${rec.po} · ${rec.code} จำนวน ${rec.qty} แล้ว`);
        });
      } catch (err) { flash(err.message, true); }
    }

    /* คิดของเกินรอบเดียวแบบไม่มีเพดาน แล้วแบ่งใช้สองที่ — เดิมคิดสองรอบ (การ์ดของเกิน · ใบตัดยอด) */
    const foCalc0 = computed(() => {
      if (!entity.value) return [];
      try {
        // -Infinity = เก็บแถวที่เกินติดลบด้วย (คืนไปเกินแล้ว) ให้คำเตือนเห็น · การ์ดทุกใบกรองของตัวเองอีกชั้น
        // withVoided = คู่ที่ยกเลิกรับเข้าหมดก็มีแถว (เกินติดลบ) ให้ตัวจับยอดเกินลดลง (overDrops) เห็น
        return overAll(entries.value, entity.value, { headerOf: poIdx.value, usageOf: bomUsageOf, min: -Infinity, withVoided: true });
      } catch (err) { console.error(err); return []; }
    });
    /** ยอดเกินที่ระบบคิดได้ตอนนี้ต่อ PO + รหัส · null = คิดไม่ได้ · ใช้เตือนตอนคืน / ยกเลิกเรื่อง */
    const foCalcMap = computed(() => {
      const m = new Map();
      for (const r of foCalc0.value) if (!r.why) m.set(r.po + '|' + String(r.code).toUpperCase(), r.over);
      return m;
    });
    // ยอดที่คืนไปรวมของคู่นั้น — ให้คำเตือนแยก "คืนไปเกินแล้ว" ออกจาก "รับยังไม่ถึงสูตร" (overTxt) · คิดไม่ได้ = null
    const foBackOf = (po, code) => { const r = foCalcRows.value.get(po + '|' + String(code).toUpperCase()); return r && !r.why ? r.sentBack : null; };
    const foCalcOf = (po, code) => {
      const k = po + '|' + String(code).toUpperCase();
      return foCalcMap.value.has(k) ? foCalcMap.value.get(k) : null;
    };
    /* แถว overAll ทั้งแถวต่อ PO + รหัส (รวมแถวที่คิดไม่ได้) — ให้ปุ่มกรอง ยกเลิก / ไม่ติดตาม อ่านรับเข้า / คืนจากสมุดจริง
     * ตรรกะอยู่ที่ overStopEvidence (master/follow.js) · ที่นี่แค่หาแถวให้ (เจ้าของเลือก 25 พ.ย. 2026) */
    const foCalcRows = computed(() => {
      const m = new Map();
      for (const r of foCalc0.value) m.set(r.po + '|' + String(r.code).toUpperCase(), r);
      return m;
    });
    /* ยอดเกินลดลงหลังตั้งเรื่อง (เจ้าของสั่ง 8 ธ.ค. 2026) — ตรรกะ overDrops / overDropFix (follow.js) · ที่นี่ต่อสาย
     * foDrops = id เรื่อง → { remain, real, to } · ปุ่มกรอง foDropOnly · หน้าต่างยืนยัน dfx (back = เปิดจากกล่องคืนของ → กลับไปกล่องคืนของเรื่องใหม่) */
    const foCalcRowOf = (po, code) => foCalcRows.value.get(po + '|' + String(code).toUpperCase()) || null;
    const foDrops = computed(() => overDrops(shorts.value, foCalcRowOf, { entity: entity.value }));
    const foDropOnly = ref(false);
    const foRealOf = s => { const c = foCalcRowOf(s.po, s.code); return c && !c.why && c.over != null ? c.over : null; };
    // ยอดเกินจริงติดลบ แยก คืนเกินไป / รับยังไม่ครบสูตร (overSplit) — ช่องยอดที่เกินจริงตอนนี้
    const foSplitOf = s => { const c = foCalcRowOf(s.po, s.code); return overSplit(c && !c.why ? c : null); };
    const dfx = reactive({ open: false, s: null, back: false, busy: false });
    const dfxDrop = computed(() => (dfx.open && dfx.s ? foDrops.value.get(dfx.s.id) || null : null));
    const dfxCauses = computed(() => (dfx.open && dfx.s ? overDropCauses(dfx.s, entries.value, foCalcRowOf(dfx.s.po, dfx.s.code)) : []));
    function dfxOpen(s, back = false) {
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน — ต้องบอกว่าใครแก้ยอด', true); return; }
      Object.assign(dfx, { open: true, s, back, busy: false });
    }
    async function dfxSave() {
      const s = dfx.s;
      if (!s || dfx.busy) return;
      dfx.busy = true;
      try {
        const { old, fresh, drop } = overDropFix(plain(s), foCalcRowOf(s.po, s.code), entries.value,
          { by: fsBy.value, date: todayLocal(), follows: shorts.value });
        await fsPut(old);   // เดิมก่อน — ใหม่บันทึกไม่สำเร็จ กู้ได้ด้วย "กลับมาติดตาม" (ได้ยอดใหม่ ไม่ใช่ยอดเก่า)
        if (fresh) await fsPut(fresh);
        dfx.open = false;
        flash(fresh ? `ลดยอดเรื่อง ${s.po} · ${s.code} จาก ${mrpNum(drop.remain)} เหลือ ${mrpNum(drop.to)} แล้ว`
                    : `ปิดเรื่อง ${s.po} · ${s.code} แล้ว — ไม่มียอดเกินจริงเหลือ · ดูได้ที่ปุ่มกรอง "ยกเลิกแล้ว"`);
        if (dfx.back) { if (fresh) openReturn(fresh); else rt.row = null; }
      } catch (err) { flash(err.message, true); }
      finally { dfx.busy = false; }
    }
    const overSetEv = overSetEvidence;   // หลักฐานของยอดที่ตั้งเรื่อง (ปุ่มกรอง รอคืน) — ตรรกะอยู่ที่ follow.js
    const foStopEv = s => overStopEvidence(s, foCalcRows.value.get(s.po + '|' + String(s.code).toUpperCase()) || null);
    /* ปุ่ม ? ในปุ่มกรอง ยกเลิกแล้ว / ไม่ติดตามแล้ว ของ short และ over — ไทม์ไลน์ทั้งเรื่องเป็นหลักฐานว่าทำไมหยุด (เจ้าของขอ 8 ธ.ค. 2026)
     * ตรรกะอยู่ที่ storyLog (follow.js) · ที่นี่หายอดตามสูตรของคู่นั้นให้ แล้วเปิดหน้าต่าง */
    const slog = reactive({ open: false, kind: '', s: null });
    function slogOpen(kind, s) { Object.assign(slog, { open: true, kind, s }); }
    const slogBom = computed(() => {
      if (!slog.open || !slog.s) return null;
      const po = slog.s.po, code = String(slog.s.code).toUpperCase();
      if (slog.kind === 'over') { const r = foCalcRows.value.get(po + '|' + code); return r && !r.why && r.bom_qty != null ? r.bom_qty : null; }
      const r = fsCalc.value.find(x => x.po === po && String(x.code).toUpperCase() === code);
      return storyBom(slog.s, r && !r.why ? r.need : null);
    });
    const slogRows = computed(() => (slog.open && slog.s ? storyLog(shorts.value, entries.value,
      { kind: slog.kind, entity: slog.s.entity, po: slog.s.po, code: slog.s.code, bom: slogBom.value }) : []));
    const SLOG_ACT = { recv: 'รับเข้า', 'void-recv': 'ยกเลิกรับเข้า', back: 'ส่งคืน', 'void-back': 'ยกเลิกส่งคืน',
      set: 'ตั้งเรื่อง', restart: 'กลับมาติดตาม', done: 'ปิดเรื่อง', cancel: 'ยกเลิกเรื่อง', skip: 'ไม่ติดตาม', void: 'ยกเลิก' };
    const SLOG_SIGN = { recv: '+', 'void-recv': '−', back: '−', 'void-back': '+' };
    // สีพื้นแถว: หยุดเรื่อง = เหลือง (ทุกเรื่องของคู่นี้ ไม่ใช่แค่เรื่องที่เปิดดู) · เรื่องอื่น ๆ = ฟ้า · ยกเลิกรับเข้า / ยกเลิกส่งคืน = แดง
    const SLOG_ROW = r => (r.act === 'cancel' || r.act === 'skip' ? 'slog-stop' : r.sid ? 'slog-story'
      : r.act === 'void-recv' || r.act === 'void-back' ? 'slog-cause' : '');
    // = overAll เพดานเดิม (OVER_MIN): แถวที่คิดไม่ได้ขึ้นเสมอ · ที่คิดได้ขึ้นเมื่อเกินถึงเพดาน
    const foCalc = computed(() => foCalc0.value.filter(r => r.why || r.over >= OVER_MIN));
    /** ที่ยังไม่มีใครตั้งเรื่อง — ตัดคู่ที่ตั้งไว้แล้วออก ไม่งั้นขึ้นซ้ำสองการ์ด */
    const foNew = computed(() =>
      overPending(foCalc.value.filter(r => !r.why), shorts.value, { entity: entity.value }));
    const foBlocked = computed(() => foCalc.value.filter(r => r.why));

    /**
     * ใบแจ้งตัดยอด over ของ Delta — เทียบกับของเกินที่เรามีอยู่จริง (เจ้าของสั่ง 22 ก.ย. 2026)
     *
     * แถวมาจากไฟล์ Kit List กลุ่มจ่ายรวมที่นำเข้าไว้ (ป้ายที่มา chemover) ซึ่งเก็บลงเครื่องแล้ว
     * กฎการเทียบทั้งหมดอยู่ใน master/follow.js ที่นี่มีแค่การต่อสาย
     * ⚠️ ส่งทะเบียนนิติบุคคลเข้าไปด้วยเสมอ ไม่งั้นแถวของโรงงานที่ยังไม่มีในทะเบียนจะหายเงียบ
     */
    const ocDate = ref('');
    const ocCuts = computed(() => kits.value.filter(k => k.src === 'chemover'));
    /**
     * ของเกินฝั่งเราสำหรับการ์ดนี้โดยเฉพาะ — คิดใหม่โดย "ไม่มีเพดาน" OVER_MIN (min: 0)
     *
     * ⚠️ ห้ามเอา foNew มาใช้ตรงนี้ · foNew ทิ้งของเกินที่ต่ำกว่า 1 หน่วยไปตั้งแต่ overAll
     *    ไฟล์กลุ่มจ่ายรวม (เคมี) ยอดระดับ 0.062 คือค่าปกติ เทียบด้วย foNew จะได้ have = 0
     *    แล้วขึ้นแถบแดง "เรามีน้อยกว่า" ทั้งที่ยอดตรงกันเป๊ะ (ผู้ตรวจ #102 รอบ 1)
     *    เพดาน 1 เป็นเกณฑ์ "เกินเท่าไรถึงคุ้มตั้งเรื่องคืน" ไม่ใช่คำประกาศว่าของก้อนนั้นไม่มีอยู่จริง
     * ⚠️ ห้ามแก้ foCalc/foNew ให้ไม่มีเพดานตาม · การ์ด "ของเกินที่ระบบคำนวณได้" ข้างล่าง
     *    บอกผู้ใช้ไว้ว่ายอดต่ำกว่า 1 หน่วยไม่นับว่าเกิน
     */
    // ใบตัดยอดนับของที่ไม่ติดตามด้วย — ของยังอยู่ในคลังจริง (เจ้าของเคาะ 5 พ.ย. 2026)
    const ocPending = computed(() => overPending(foCalc0.value.filter(r => !r.why && r.over >= 0), shorts.value, { stops: false }));
    const ocMatch = computed(() => overCutMatch(ocCuts.value, {
      pending: ocPending.value, follows: shorts.value, entity: entity.value,
      date: ocDate.value, known: entCodes.value }));

    const foAll = computed(() => doneFirst(foShowDone.value, listFollow(shorts.value, {
      kind: 'over', entity: entity.value, q: foSearch.value, showDone: foShowDone.value, headerOf: poIdx.value
    }).filter(r => (r.st === 'done') === foShowDone.value)));
    const foRows = computed(() => (foDropOnly.value && foSeg.value === 'open'
      ? foAll.value.filter(r => foDrops.value.has(r.s.id)) : foAll.value).slice(0, SHOW_MAX));

    async function foStart(row) {
      try {
        await startOnce(starting, startKey('over', row), async () => {
          // date: todayLocal() — ค่าตั้งต้นของ makeFollow เป็นวันที่แบบ UTC ช่วงตีศูนย์ถึงเจ็ดโมงจะได้เมื่อวาน (ผู้ตรวจ #68)
          const rec = fromOverRow(row, { entity: entity.value, person: fsBy.value,
                                         unit: unitOf(row.code), date: todayLocal(), follows: shorts.value });
          await fsPut(rec);
          flash(`ตั้งเรื่องคืน ${rec.po} · ${rec.code} จำนวน ${rec.qty} แล้ว`);
        });
      } catch (err) { flash(err.message, true); }
    }

    /* ── คืนของ (เจ้าของสั่ง 27 พ.ย. 2026 — แทนปุ่ม "คืนแล้ว" กับกล่อง "รายละเอียด…") ──────────
     * ปุ่ม "คืนของ" เปิดหน้าต่าง เลือกได้ 3 แบบ
     *   1 คืน Delta    = returnOver — ของออกจากคลังจริง · เหตุผล + หมายเหตุ (ล็อตตัดทิ้งตามเจ้าของ)
     *   2 ทดแทน short = offsetShorts — คู่ส่งคืน PO เก่า / รับเข้า PO ของ short · คงคลังเท่าเดิม
     *   3 PC return   = offsetShorts แบบเดียวกับ 2 แต่เฉพาะเรื่อง short ที่ไฟล์ PO แจ้ง PC / MC RETURN ของรหัสนี้
     *                   (pcReturnIndex · po-kit.js) · "Short N" ในหมายเหตุ = เพดานของ PO นั้น (เจ้าของสั่ง 27 พ.ย. 2026)
     *                   เรื่องที่อยู่แบบ 3 ไม่ขึ้นซ้ำในแบบ 2 — เรื่องเดียวอยู่แบบเดียว
     * ⚠️ ไม่บล็อกและไม่ถามซ้ำเมื่อคงคลังจะติดลบ — over ต้องคืนได้ทุกกรณี
     *    ติดลบแล้วหน้ายอดคงคลังขึ้น "จ่ายเกิน" เอง ให้ไปแก้รายการจ่ายที่ผิด (เจ้าของสั่ง 27 พ.ย. 2026)
     * ⚠️ ไม่มีคำอธิบายล่วงหน้าบนจอ · กฎบังคับด้วยปุ่มบันทึก + ข้อความแดงตอนเจอปัญหาจริง (rtProblem) */
    const foBookOf = code => bookBalances.value.get(normCode(code)) || 0;
    const rt = reactive({ row: null, mode: 1, person: '', date: todayLocal(), qty: null,
                          reason: 'over', note: '', pick: {}, busy: false });
    function openReturn(row) {
      // วันที่แก้ได้ — ของที่คืนไปเมื่อวานต้องคีย์ย้อนได้ · ผู้คืนจำชื่อล่าสุดจากช่อง "ผู้บันทึก"
      // ยอดเกินลดลง = ตั้งยอดคืนเท่ายอดที่เกินจริง ไม่ใช่ยอดค้าง (คืนเกินบันทึกไม่ได้ — returnOverProblem)
      const d = foDrops.value.get(row.id);
      Object.assign(rt, { row, mode: 1, person: fsBy.value || '', date: todayLocal(), qty: d ? d.to : remainOf(row),
                          reason: 'over', note: '', pick: {}, busy: false });
    }
    // เหตุผลของแบบ 1 — ไม่มี "ยกไป PO ถัดไป" เพราะคือแบบ 2 / 3 แล้ว
    // "อื่น ๆ" ตัดคำอธิบาย (ต้องเขียนเพิ่ม) ออก — บังคับด้วยข้อความแดงตอนหมายเหตุว่างแทน (เจ้าของสั่ง 27 พ.ย. 2026)
    const rtReasons = REASONS.sendback.filter(r => r.code !== 'carry').map(r => (r.code === 'other' ? { ...r, label: 'อื่น ๆ' } : r));
    /** ยอดที่ยังค้าง — ผ่าน remainOf ห้ามลบ qty − done_qty ดิบ ๆ ในเทมเพลต (A2) */
    const rtRemain = computed(() => (rt.row ? remainOf(rt.row) : 0));
    const rtBook = computed(() => (rt.row && entity.value ? foBookOf(rt.row.code) : 0));
    /* กดกล่อง "คงคลังตอนนี้" → หน้ายอดคงคลัง ค้นรหัสนั้นให้ (เจ้าของขอ 2 ธ.ค. 2026 — เดิมต้องไปพิมพ์ค้นเอง)
     * ตัวเลขในกล่องนับทุก PO → ติ๊ก "รวม PO ที่ปิดแล้ว" + "ยอดศูนย์" ให้ ไม่งั้นรหัสที่คงคลัง 0 หาไม่เจอ
     * rtBack = กล่องคืน (ที่กรอกค้างไว้) + ตัวกรองหน้าคงคลังเดิม ไว้ให้ปุ่ม "กลับไปกล่องคืนของ" */
    const rtBack = ref(null);
    function rtGoStock() {
      const row = rt.row;
      if (!row) return;
      // + ปุ่ม "กลับไป MRP" กับแถวที่ปักหมุด — watch(tab) ล้างสองตัวนี้ตอนออกจากแท็บ short / over (ผู้ตรวจ #227 รอบ 2 ข้อ 4)
      rtBack.value = { tab: tab.value, rt: { ...rt, pick: { ...rt.pick } },
                       q: balQ.value, zero: balZero.value, closed: bpClosed.value, view: balView.value,
                       mrp: mrpBack.value, pin: followPin.value };
      rt.row = null;
      closeCard();
      tab.value = 'bal';
      balView.value = 'pn';   // ทุกรหัสขึ้นหน้าราย P/N (รวมรายการหน้ารายรหัส ตั้งแต่ 3 ธ.ค. 2026)
      balZero.value = true; bpClosed.value = true; balQ.value = String(row.code);
    }
    function rtBackGo() {
      const b = rtBack.value;
      rtBack.value = null;
      if (!b) return;
      balQ.value = b.q; balZero.value = b.zero; bpClosed.value = b.closed; balView.value = b.view;
      tab.value = b.tab;
      mrpBack.value = b.mrp; followPin.value = b.pin;   // ตั้งหลังย้ายแท็บ — watch(tab) เห็นแท็บ over แล้วไม่ล้าง
      // อ่านเรื่องจากรายการปัจจุบัน — ระหว่างไปดูคงคลัง เครื่องอื่นอาจคืน / ยกเลิกไปแล้ว (ตัวเลขในกล่องต้องเป็นของล่าสุด) · กฎอยู่ที่ returnBackProblem
      const row = shorts.value.find(s => s.id === b.rt.row.id);
      const why = returnBackProblem(row, entity.value);
      if (why) { flash(why, true); return; }
      Object.assign(rt, b.rt, { row, busy: false });
    }
    watch(tab, k => { if (k !== 'bal') rtBack.value = null; });
    /** เรื่อง short ที่ยังค้างของรหัสเดียวกัน นิติบุคคลเดียวกับเรื่อง over (A3) · ตั้งเรื่องก่อนขึ้นก่อน */
    const rtShorts = computed(() => {
      const o = rt.row;
      if (!o) return [];
      const c = String(o.code || '').toUpperCase();
      return shorts.value.filter(s => s && s.kind === 'short' && !s.voided && s.entity === o.entity
          && String(s.code || '').toUpperCase() === c && s.po && remainOf(s) > 0)
        .sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')));
    });
    const rtPcIdx = computed(() => pcReturnIndex(pos.value));
    const rtPcOf = s => rtPcIdx.value(s.po, s.code);
    /** แถวของตารางในแบบ 2 / 3 — แยกกันด้วยหมายเหตุ PC / MC RETURN */
    const rtList = computed(() => (rt.mode === 1 ? [] : rtShorts.value.filter(s => !!rtPcOf(s) === (rt.mode === 3))));
    /** ยอดที่เคยทดแทนให้แต่ละเรื่อง + เพดาน PC return ที่เหลือ
     * ⚠️ ทำเป็น computed เพราะทั้งคู่ต้องไล่สมุดทั้งเล่ม · จอเรียก rtCap/rtDone หลายครั้งต่อการ render
     *    และ render ใหม่ทุกครั้งที่พิมพ์ในช่องยอด — ไล่สดทุกครั้งจะหนืดเมื่อสมุดโตเป็นหมื่นรายการ (G2)
     *    rtShorts ว่างตอนหน้าต่างปิด จึงไม่มีค่าใช้จ่ายเวลาไม่ได้ใช้ */
    const rtCapIdx = computed(() => new Map(rtShorts.value.map(s =>
      [s.id, { done: pairedInQty(entries.value, s), left: pcCapLeft(entries.value, s, (rtPcOf(s) || {}).cap) }])));
    /** ยอดที่เคย PC return / ทดแทนให้เรื่อง short ใบนี้ไปแล้ว (คู่ที่ยังไม่ถูกยกเลิก) */
    const rtDone = s => (rtCapIdx.value.get(s.id) || {}).done || 0;
    /** เพดาน "Short N" ที่เหลือของ PO + รหัสนี้ (ยอดรวม · ไม่หักแถวอื่นในชุดที่กำลังกรอก)
     * ⚠️ ตัวนี้คือที่ส่งเข้า offsetShorts — ด่านชั้นตรรกะรวมยอดของ PO + รหัสเองแล้ว
     *    ส่ง rtCap (ที่หักแถวอื่นไปแล้ว) เข้าไปจะหักซ้ำสองชั้น แล้วรวมพอดีเพดานก็ถูกปฏิเสธ */
    const rtCapPo = s => {
      const left = rt.mode === 3 ? (rtCapIdx.value.get(s.id) || {}).left : null;
      return left == null ? null : left;
    };
    /** ยอดที่กรอกไว้ในแถวอื่นของ PO + รหัสเดียวกัน — เรื่อง short เปิดค้างซ้ำใบได้ แล้วใช้เพดานก้อนเดียวกัน */
    const rtOtherPick = s => round5(rtList.value.reduce((t, x) => (x.id !== s.id && String(x.po) === String(s.po)
      && String(x.code || '').toUpperCase() === String(s.code || '').toUpperCase()
      ? t + Math.max(0, Number(rt.pick[x.id]) || 0) : t), 0));
    /** ใส่ได้ไม่เกินเท่าไร — ยอด short ที่ค้าง · แบบ 3 ไม่เกินเพดาน "Short N" **ที่เหลือ** ด้วย
     * ⚠️ เพดานในหมายเหตุเป็นยอดรวม ต้องหักที่ทดแทนไปแล้ว (pcCapLeft) ไม่ใช่เทียบดิบต่อการกดหนึ่งครั้ง
     *    ไม่หักแล้วกดสองรอบติดทะลุเพดานได้ และบรรทัด "ได้ไม่เกิน" บนจอก็หายไปด้วย (ผู้ตรวจ #205 รอบ 2 ข้อ 1)
     * ⚠️ และเป็นเพดานของ PO ไม่ใช่ของเรื่อง จึงต้องหักยอดที่กรอกไว้ในแถวอื่นของ PO + รหัสเดียวกันด้วย
     *    ไม่หักแล้วสองแถวโชว์ "ได้ไม่เกิน" เต็มเพดานทั้งคู่ ชวนให้กรอกใบละเต็ม แล้วไปโดนด่านตอนกดเซฟ
     *    (ผู้ตรวจ #205 รอบ 3 ข้อ 1 · G3 — ต้องเห็นเพดานที่เหลือจริงก่อนกด) */
    const rtCap = s => {
      const left = rtCapPo(s);
      return left == null ? remainOf(s) : Math.min(remainOf(s), Math.max(0, round5(left - rtOtherPick(s))));
    };
    const rtPickSum = computed(() => round5(rtList.value.reduce((t, s) => t + (Number(rt.pick[s.id]) || 0), 0)));
    const rtQty = computed(() => (rt.mode !== 1 ? rtPickSum.value : round5(Number(rt.qty) || 0)));
    /** ปัญหาที่ทำให้บันทึกไม่ได้ — ขึ้นเป็นข้อความแดงเฉพาะตอนเกิดจริง · '' = บันทึกได้ */
    const rtProblem = computed(() => {
      if (!rt.row) return '';
      if (rt.mode === 1 && rt.reason === 'other' && !rt.note.trim()) return 'เลือก "อื่น ๆ" แล้ว — ใส่หมายเหตุก่อน ว่าคืนเพราะอะไร';
      if (rt.mode !== 1) {
        /* ⚠️ ติดลบต้องกันที่นี่ — offsetShorts ทิ้งแถวที่ไม่ใช่ qty > 0 ไปเลย ขณะที่ rtPickSum บวกค่าติดลบด้วย
         * ปล่อยผ่านแล้วยอดที่ลงสมุดจะมากกว่าที่จอบอก แบบเงียบ ๆ (ผู้ตรวจ #199 รอบ 2 ข้อ 1) */
        const neg = rtList.value.find(s => Number(rt.pick[s.id]) < 0);
        if (neg) return `PO ${neg.po} ใส่ยอดติดลบไม่ได้ — ล้างช่องนั้นให้ว่าง หรือใส่ยอดที่จะทดแทนจริง`;
        const big = rtList.value.find(s => round5(Number(rt.pick[s.id]) || 0) > rtCap(s));
        if (big && rtCap(big) < remainOf(big)) {
          // เพดานเหลือน้อยเพราะเคยทดแทนไปแล้ว หรือเพราะแถวอื่นของ PO เดียวกันกินไป ต้องบอกด้วย (G3)
          const why = [rtDone(big) > 0 ? `ทดแทนไปแล้ว ${mrpNum(rtDone(big))}` : '',
                       rtOtherPick(big) > 0 ? `แถวอื่นของ PO นี้ใส่ไว้ ${mrpNum(rtOtherPick(big))}` : ''].filter(Boolean).join(' · ');
          return `PO ${big.po} PC return ได้ไม่เกิน ${mrpNum(rtCap(big))} ตามหมายเหตุในไฟล์ PO`
            + (why ? ` (เพดาน ${mrpNum((rtPcOf(big) || {}).cap)} · ${why}) — เกินกว่านี้ต้องให้ Delta แจ้งเพดานใหม่ในไฟล์ PO ก่อน` : '');
        }
        if (big) return `PO ${big.po} ใส่ได้ไม่เกินยอด short ที่ยังค้าง (${mrpNum(remainOf(big))})`;
      }
      if (rtQty.value > rtRemain.value) return `รวม ${mrpNum(rtQty.value)} เกินยอดที่ยังค้าง (${mrpNum(rtRemain.value)})`;
      // คืนเกินยอดที่เกินจริงตอนนี้ = บันทึกไม่ได้ ทุกแบบ (เจ้าของสั่ง 8 ธ.ค. 2026 · กฎที่ returnOverProblem)
      return returnOverProblem(rtQty.value, foRealOf(rt.row));
    });
    const rtDrop = computed(() => (rt.row ? foDrops.value.get(rt.row.id) || null : null));
    const rtReady = computed(() => !!(rt.row && !rt.busy && rtQty.value > 0 && rt.person.trim() && !rtProblem.value));
    /** หลักฐานที่ควรดูก่อนกด — เตือนเฉย ๆ ไม่บล็อก: คืนมากกว่ายอดเกินที่ระบบคิดได้ · ใบนี้ยังรับไม่ครบตามสูตร
     * ⚠️ "ไม่มีคำเตือน" ต้องไม่ถูกอ่านว่า "ตรวจแล้วไม่มีปัญหา" — เทียบไม่ได้ก็ต้องบอก
     *    (ผู้ตรวจ #90 รอบ 3 ข้อ 3 · ผู้ตรวจ #199 รอบ 1 ข้อ 1) shortOfPo คืน [] ทั้งตอนรับครบ
     *    และตอนไม่มีข้อมูลให้เทียบ จึงต้องถาม shortWhyOf ควบคู่เสมอ */
    const rtWarn = computed(() => {
      const o = rt.row;
      if (!o || !(rtQty.value > 0)) return '';
      // ไม่มีนิติบุคคลที่หัวจอ = shortOfPo คืน [] เสมอ ทั้งที่ไม่มีใครเทียบให้ (A3)
      if (!entity.value) return 'เทียบไม่ได้ว่าใบนี้รับมาครบตามสูตรหรือยัง — ยังไม่ได้เลือกนิติบุคคลที่หัวจอ';
      const opt = { headerOf: poIdx.value, bomRowsOf: bomIdx.value.rowsOf };
      const short = shortOfPo(entries.value, entity.value, o.po, opt);
      // แบบ 1 ของออกจากคลังจริง → เตือนเมื่อคงคลังจะติดลบ (เตือนเฉย ๆ ไม่บล็อก · เจ้าของสั่ง 27 พ.ย.) · แบบ 2 คงคลังไม่ขยับ
      const after = rt.mode === 1 ? round5(rtBook.value - rtQty.value) : 0;
      return returnOverWarn({ after, short, shortWhy: short.length ? '' : shortWhyOf(o.po, opt) });
    });
    async function saveReturnPop() {
      if (!rtReady.value || futureBlocked(rt.date)) return;
      rt.busy = true;
      /* ⚠️ จับค่าไว้ก่อน await · หน้าต่างปิดได้ตลอดด้วย @click.self แม้ระหว่างเซฟ
       * อ่าน rt.row หลัง await แล้วถูกปิดไปก่อน จะโยน TypeError ทั้งที่บันทึกสำเร็จ (G1/G3) */
      const row = plain(rt.row), at = atFrom(rt.date), person = rt.person.trim();
      try {
        let add, recs, msg;
        if (rt.mode === 1) {
          const { rec, entry } = returnOver(row, { qty: rtQty.value, person, device: device.value, at,
                                                   reason_code: rt.reason, note: rt.note.trim() });
          add = [entry]; recs = [rec];
          msg = `คืน ${row.po} · ${row.code} จำนวน ${entry.qty} ให้ Delta แล้ว`;
        } else {
          const pc = rt.mode === 3;
          const picks = rtList.value.map(s => ({ row: plain(s), qty: rt.pick[s.id],
                                                 ...(pc ? { cap: rtCapPo(s), tag: rtPcOf(s).kind + ' RETURN' } : {}) }));
          const r = offsetShorts(row, picks, { person, device: device.value, date: rt.date, at,
                                               bomOf: s => bomNowOf(entries.value, s) });
          add = r.entries; recs = [r.overRec, ...r.shortRecs];
          msg = `${pc ? 'PC return' : 'ทดแทน short'} ${r.shortRecs.length} PO รวม ${rtQty.value} จาก over ${row.po} แล้ว`;
        }
        // ลงสมุดก่อน แล้วค่อยบันทึกเรื่อง — บันทึกเรื่องไม่สำเร็จ ของก็เคลื่อนตามจริงแล้ว
        await db.put('entries', add); entries.value.push(...add); db.announce('shorts');   // สมุด + เรื่อง (ดู db.onChange)
        for (const r of recs) await fsPut(r);
        rt.row = null;
        flash(`${msg} · คงคลังเหลือ ${foBookOf(row.code)}`);
      } catch (err) { flash(err.message, true); }
      finally { rt.busy = false; }
    }
    /** เอาเรื่อง over กลับ — ยกเลิกรายการส่งคืนที่ผูกไว้ด้วย ยอดคงคลังกลับมา (ตรรกะที่ master/follow.js reopenOver) */
    async function foReopen(row) {
      try {
        await startOnce(starting, 'foreopen|' + row.id, async () => {
          const { rec, voids, fracs, shortRecs } = reopenOver(plain(row), entries.value, { by: fsBy.value, follows: shorts.value });
          // คู่ทดแทน short ยกเลิกแล้วคงคลังไม่ขยับ — แยกบอกจากส่งคืน Delta ที่คงคลังกลับมาจริง (ผู้ตรวจ #199)
          const { pairs, singles } = splitPairs(voids);
          if (!confirm(`เอาเรื่องกลับ = เปิดเรื่อง ${row.po} · ${row.code} ใหม่`
              + (singles.length ? `\n\n• ยกเลิกรายการส่งคืน Delta ${singles.length} รายการ`
                  + ` (${singles.map(v => v.qty).join(', ')}) — ยอดคงคลังจะกลับมาเท่าที่คืนไป` : '')
              + (pairs.length ? `\n\n• ยกเลิกคู่ทดแทน short ${pairs.length} คู่`
                  + ` (${pairs.map(v => v.qty).join(', ')}) — ยอดคงคลังไม่เปลี่ยน · ยอดค้างของเรื่อง short กลับมา` : '')
              + fracMsg(fracs)
              + '\n\nทำต่อไหม')) return;
          if (voids.length) {
            await db.put('entries', [...voids, ...fracs]);
            for (const v of [...voids, ...fracs]) { const i = entries.value.findIndex(e => e.id === v.id); if (i >= 0) entries.value.splice(i, 1, v); }
            db.announce('shorts');   // สมุด + เรื่อง (ดู db.onChange)
          }
          await fsPut(rec);
          // คู่ทดแทน short (คืนของ แบบ 2) — คืนยอดค้างให้เรื่อง short ด้วย
          for (const s of shortRecs) await fsPut(s);
          flash('เปิดเรื่องกลับมาแล้ว' + (voids.length ? ` · ยกเลิก ${voids.length} รายการ` : '')
                + (fracs.length ? ` · ยกเลิกล้างเศษที่คู่กัน ${fracs.length} รายการ` : '')
                + (shortRecs.length ? ` · คืนยอดค้างให้ short ${shortRecs.length} เรื่อง` : ''));
        });
      } catch (err) { flash(err.message, true); }
    }

    /* ── ล้างเรื่องซ้ำที่ค้างในข้อมูลเดิม (เจ้าของสั่ง 10 ต.ค. 2026) ── กติกาอยู่ที่ master/follow.js dupFollows
     * ติ๊กไว้ทุกแถวเป็นค่าตั้งต้น (dupSkip = แถวที่ติ๊กออก) · ยกเลิกแบบไม่ลบ (B1) */
    const dupLists = computed(() => entity.value
      ? { short: dupFollows(shorts.value, { kind: 'short', entity: entity.value }),
          over: dupFollows(shorts.value, { kind: 'over', entity: entity.value }) }
      : { short: [], over: [] });
    const dupSkip = reactive({});
    const dupShow = reactive({ short: false, over: false });
    // แสดงทีละ SHOW_MAX และยกเลิกเฉพาะที่แสดง — แถวที่เกินมองไม่เห็น ห้ามติดไปด้วย (ผู้ตรวจ #131)
    const dupShown = kind => dupLists.value[kind].slice(0, SHOW_MAX);
    const dupPicked = kind => dupShown(kind).filter(d => !dupSkip[d.row.id]);
    // หลักฐานตัดสินคืนซ้ำ = แถว overAll ของคู่นั้น (รับมา · ตามสูตร · คืนรวม) — ตรรกะอยู่ที่ doubleReturns (เจ้าของถาม 6 ธ.ค. 2026)
    const foDouble = computed(() => doubleReturns(shorts.value, entries.value, { entity: entity.value,
      calcOf: (po, code) => foCalcRows.value.get(po + '|' + String(code).toUpperCase()) || null }));
    const foDoubleBad = computed(() => foDouble.value.filter(g => g.verdict !== 'ok'));
    const foDoubleOk = computed(() => foDouble.value.filter(g => g.verdict === 'ok'));
    const foDoubleOkShow = ref(false);

    /* ── ตรวจ · แก้ · กลับที่เดิม (เจ้าของสั่ง 6 ธ.ค. 2026) ── พนักงานส่วนใหญ่ใช้คอมไม่คล่อง สลับแท็บหาข้อมูลหลายที่แล้วงง
     * chk = หน้าต่างตรวจทับหน้าเดิม: หลักฐานครบ + ปุ่มแก้ + บอกขั้นถัดไป · ตรรกะอยู่ที่ pairMoves / doubleFixStep (follow.js)
     * trail = ถ้าต้องไปหน้าอื่นจริง (เช่น การ์ด PO) จำหน้าเดิมไว้ แถบ "กลับไปที่เดิม" พากลับแท็บ ตัวกรอง ตำแหน่งจอ และเปิดหน้าต่างตรวจคืน */
    const chk = reactive({ open: false, po: '', code: '' });
    function chkOpen(g) { Object.assign(chk, { open: true, po: g.po, code: g.code }); }
    const chkKey = () => chk.po + '|' + String(chk.code).toUpperCase();
    const chkCalc = computed(() => (chk.open ? foCalcRows.value.get(chkKey()) || null : null));
    const chkGroup = computed(() => (chk.open ? foDouble.value.find(g => g.po + '|' + String(g.code).toUpperCase() === chkKey()) || null : null));
    const chkMoves = computed(() => (chk.open ? pairMoves(entries.value, shorts.value, { entity: entity.value, po: chk.po, code: chk.code }) : []));
    const chkOpenRows = computed(() => (chk.open ? shorts.value.filter(s => s && s.kind === 'over' && s.entity === entity.value && !s.voided
      && s.po + '|' + String(s.code).toUpperCase() === chkKey() && statusOf(s) !== 'done') : []));
    const chkKnown = computed(() => (chkCalc.value && !chkCalc.value.why ? chkCalc.value : null));
    const chkEx = computed(() => excessOf(chkKnown.value));   // เกินจริงไม่ติดลบ + ยอดที่ขาด (excessOf)
    const chkStep = computed(() => doubleFixStep({ bad: !!chkGroup.value && chkGroup.value.verdict !== 'ok', open: chkOpenRows.value,
      over: chkKnown.value ? chkKnown.value.over : null,
      sentBack: chkKnown.value ? chkKnown.value.sentBack : null }));
    // ยอดที่คืนเกินไปที่โชว์ ต้องไม่เกินของที่คืนออกไปจริง — กฎอยู่ที่ overReturned (ผู้ตรวจ #235 รอบ 3 ข้อ 1)
    const chkOver = computed(() => (chkKnown.value ? overReturned({ sentBack: chkKnown.value.sentBack, over: chkKnown.value.over }) : 0));
    // "จบจริง" ไม่ใช่ "ขั้น = done" — คิดยอดเกินไม่ได้ก็ได้ขั้น done แต่ห้ามขึ้นเขียว (ผู้ตรวจ #235 รอบ 3 ข้อ 2)
    const chkOk = computed(() => chkStep.value === 'done' && !!chkCalc.value && !chkCalc.value.why);
    /* เรื่อง / ใบส่งคืนที่คืนไปมากกว่ายอดที่คืนเกิน ห้ามเอากลับทั้งก้อน → ลดยอดคืน (doubleFixOf · trimReturn)
     * เอากลับทั้งก้อนแล้วยกเลิกเรื่อง = ของที่เกินจริงค้างในคลังโดยไม่มีเรื่องคืน (เจ้าของแจ้ง 6 ธ.ค. 2026) */
    const chkRetOf = x => (x.kind === 'over' ? returnedOf(x, entries.value) : round5(Number(x.qty) || 0));
    const chkFixOf = x => (chkKnown.value ? doubleFixOf({ returned: chkRetOf(x), extra: chkOver.value,
                                                          blocked: trimBlockOf(x, entries.value) }) : '');
    const chkKeepOf = x => round5(chkRetOf(x) - chkOver.value);
    const foFixOf = (x, g) => doubleFixOf({ returned: x.returned, extra: g.verdict === 'over' ? g.extra : null,
                                            blocked: trimBlockOf(x.row, entries.value) });
    const chkTrimRow = m => trimFirstOf(plain(m.story), entries.value) === m.e.id;   // ปุ่มลดยอดคืนแถวเดียว = ใบที่ถูกหักก่อน
    async function chkTrim(x) {
      const cut = chkOver.value, po = chk.po, code = chk.code;
      try {
        await startOnce(starting, 'chktrim|' + x.id, async () => {
          const { rec, voids, entry, kept } = trimReturn(plain(x), entries.value, { cut, by: fsBy.value, device: device.value });
          const keep = round5(chkRetOf(x) - cut);
          if (!confirm(`ลดยอดคืน ${po} · ${code} จาก ${chkRetOf(x)} เหลือ ${keep}`
              + `\n\n• ยกเลิกใบส่งคืน (${voids.map(v => v.qty).join(', ')}) — ไม่ลบ ยังดูย้อนหลังได้`
              + (entry ? `\n• ลงใบส่งคืนใหม่ ${entry.qty} แทน วันที่ คนคืน ล็อต เดิมของใบนั้น` : '')
              + (kept.length ? `\n• ใบส่งคืนอื่น (${kept.map(e => e.qty).join(', ')}) ไม่แตะ` : '')
              + `\n• ยอดคงคลังกลับมา ${cut}`
              + (rec ? `\n• เรื่องยังปิดอยู่ ยอดที่ตั้งเรื่องเป็น ${rec.qty}` : '')
              + '\n\nทำต่อไหม')) return;
          // ลงสมุดก่อน แล้วค่อยบันทึกเรื่อง (แบบ saveReturnPop)
          await db.put('entries', [...voids, ...(entry ? [entry] : [])]);
          for (const v of voids) { const i = entries.value.findIndex(e => e.id === v.id); if (i >= 0) entries.value.splice(i, 1, v); }
          if (entry) entries.value.push(entry);
          db.announce('shorts');   // สมุด + เรื่อง (ดู db.onChange)
          if (rec) await fsPut(rec);
          flash(`ลดยอดคืน ${po} · ${code} เหลือ ${keep} แล้ว · คงคลังกลับมา ${cut}`);
        });
      } catch (err) { flash(err.message, true); }
    }
    const trail = ref([]);
    function trailGo(label, go) {
      // + ปุ่ม "กลับไป MRP" กับแถวที่ปักหมุด — watch(tab) ล้างสองตัวนี้ตอนออกจากแท็บ short / over (ผู้ตรวจ #227 รอบ 2 ข้อ 4 · #235 รอบ 1 ข้อ 2)
      trail.value = [...trail.value, { label, snap: { tab: tab.value, foSeg: foSeg.value, foSearch: foSearch.value,
        fsSeg: fsSeg.value, fsSearch: fsSearch.value, card: cardCode.value, cardPo: cardPo.value, y: window.scrollY,
        chk: chk.open ? { po: chk.po, code: chk.code } : null,
        mrp: mrpBack.value, pin: followPin.value } }];
      chk.open = false;
      go();
      nextTick(() => window.scrollTo(0, 0));
    }
    function trailBack() {
      const t = trail.value[trail.value.length - 1];
      if (!t) return;
      trail.value = trail.value.slice(0, -1);
      const s = t.snap;
      closeCard();
      tab.value = s.tab; foSeg.value = s.foSeg; foSearch.value = s.foSearch; fsSeg.value = s.fsSeg; fsSearch.value = s.fsSearch;
      mrpBack.value = s.mrp; followPin.value = s.pin;   // ตั้งหลังย้ายแท็บ — watch(tab) เห็นแท็บ short / over แล้วไม่ล้าง
      if (s.card) { cardCode.value = s.card; cardPo.value = s.cardPo; }
      nextTick(() => { window.scrollTo(0, s.y); if (s.chk) Object.assign(chk, { open: true, ...s.chk }); });
    }
    /* ใบส่งคืนที่ไม่มีเรื่องให้เอากลับ (เรื่องถูกยกเลิกไปแล้ว / ไม่ผูกเรื่อง) — ยกเลิกใบตรง ๆ ด้วยกล่องยกเลิกตัวเดียวกับ Log
     * (ล้างเศษ · คู่ทดแทน short · เรื่องที่ผูก ถอยตามครบ) · ปิดหน้าต่างตรวจไว้ก่อน กล่องยกเลิกปิดแล้วเปิดหน้าต่างตรวจคืนที่เดิม (ผู้ตรวจ #234 ข้อ ก) */
    const chkResume = ref(null);
    function chkVoid(e) {
      chkResume.value = { po: chk.po, code: chk.code };
      chk.open = false;
      askVoid({ ...e, kindLabel: 'ส่งคืน Delta' });
    }
    watch(() => voidBox.row, r => { if (!r && chkResume.value) { Object.assign(chk, { open: true, ...chkResume.value }); chkResume.value = null; } });
    function chkGoCard() {
      const { po, code } = chk;
      trailGo(`ตรวจคืนของ ${po} · ${code}`, () => {
        openCard(code); cardPo.value = po;
        if (fold.moves) toggleFold('moves');   // ส่วนความเคลื่อนไหวที่พับค้างไว้ต้องกาง ไม่งั้นเห็นแค่หัวข้อ (แบบ ciNegOpen)
      });
    }
    async function dupVoid(kind) {
      const list = dupPicked(kind);
      if (!list.length) return;
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      if (!confirm(`ยกเลิกเรื่อง ${kind} ที่ซ้ำ ${list.length} เรื่อง?\n\nไม่ลบทิ้ง — ยังดูย้อนหลังได้ · ยอดคงคลังไม่เปลี่ยน`)) return;
      try {
        await startOnce(starting, 'dupvoid|' + kind, async () => {
          const recs = list.map(d => voidFollow(plain(d.row), { by: fsBy.value, reason: 'เรื่องซ้ำ — ' + d.why }));
          await db.put('shorts', recs);
          const at = new Map(recs.map(r => [r.id, r]));
          shorts.value = shorts.value.map(s => at.get(s.id) || s);
          flash(`ยกเลิกเรื่องซ้ำ ${recs.length} เรื่องแล้ว`);
        });
      } catch (err) { flash(err.message, true); }
    }

    /* ถามเหตุผล — ช่องว่างทุกครั้ง ไม่เติมคำให้ (เจ้าของสั่ง 25 พ.ย. 2026) · กฎอยู่ที่ stopWhyProblem
     * ไม่ผ่าน = ถามซ้ำพร้อมบอกสาเหตุ (คงคำที่พิมพ์ไว้ให้แก้ต่อ) · กดยกเลิก = null */
    function askWhy(msg) {
      let why = prompt(msg, '');
      let bad;
      while (why !== null && (bad = stopWhyProblem(why))) why = prompt(bad + '\n\n' + msg, why.trim());
      return why === null ? null : why.trim();
    }

    /* ── short: ยกเลิกเรื่อง / ไม่ติดตาม (เจ้าของสั่ง 4 พ.ย. 2026) ── ตรรกะที่ master/follow.js
     * ไปอยู่ปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" บนหัวหน้า (แยกตามปุ่มที่กด) · กด "กลับมาติดตาม" = ตั้งเรื่องใหม่ */
    async function fsVoid(row) {
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      // ด่านนิติบุคคลก่อนถามอะไร — ไม่ให้คนตอบสองกล่องฟรีแล้วค่อยรู้ว่ายกเลิกไม่ได้ (ผู้ตรวจ #146 รอบ 9)
      if (!String(row.entity || '').trim()) { flash('เรื่องนี้ยังไม่รู้ว่าเป็นของนิติบุคคลไหน — กดปุ่ม "เป็นของ" ในการ์ด "ยังไม่รู้ว่าเป็นของนิติบุคคลไหน" ก่อน', true); return; }
      // ที่ค้างในเรื่องไม่ตรงกับที่ระบบคิดได้ = เตือนก่อน (เพดาน "ไม่ขึ้นอีก" คือยอดที่ค้าง)
      const warn = cancelShortWarn(row, fsCheck(row).calc);
      if (warn && !confirm(warn + '\n\nยกเลิกเรื่องต่อไหม')) return;
      const why = askWhy('ยกเลิกเรื่องนี้เพราะอะไร (ย้ายไปปุ่ม "ยกเลิกแล้ว" บนหัวหน้า)');
      if (why === null) return;
      try {
        // กันกดซ้ำ — ทางเดียวกับปุ่มอื่นในหน้านี้
        await startOnce(starting, 'fsvoid|' + row.id, async () => {
          await fsPut(cancelShort(plain(row), { by: fsBy.value, why }));
          flash(`ยกเลิกเรื่อง ${row.po} · ${row.code} แล้ว — ดูได้ที่ปุ่ม "ยกเลิกแล้ว" บนหัวหน้า`);
        });
      } catch (err) { flash(err.message, true); }
    }
    async function fsSkip(row) {
      // ไม่ถามเหตุผล — ระบบจด "ยอดน้อย" ให้ (เจ้าของสั่ง 28 พ.ย. 2026 · กฎอยู่ที่ skipShort) · กดผิดกด "กลับมาติดตาม" ได้
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      try {
        await startOnce(starting, startKey('short', row), async () => {
          await fsPut(skipShort(row, { entity: entity.value, person: fsBy.value, unit: unitOf(row.code),
                                       date: todayLocal(), follows: shorts.value }));
          flash(`ไม่ติดตาม ${row.po} · ${row.code} แล้ว — ถ้ายอดขาดเพิ่มขึ้นจะกลับมาขึ้นอีก`);
        });
      } catch (err) { flash(err.message, true); }
    }
    const fsStopped = computed(() => stoppedShorts(shorts.value, { entity: entity.value }));
    // ค้นก่อนตัดที่ SHOW_MAX (ผู้ตรวจ #177) — pickStory ประกาศทีหลัง เรียกตอนคิดจึงไม่ติด
    const fsStopHit = computed(() => filterPick(fsStopped.value.filter(x => x.mark === fsSeg.value), { pick: x => pickStory(x.s), q: fsSearch.value }));
    const fsStopShown = computed(() => sliceKeep(fsStopHit.value, SHOW_MAX, x => x.s.id === followPin.value));
    async function fsRestart(row) {
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      // ยอดเดียวกับที่ restartShort ตั้งจริง — เรื่องที่ถูกลดยอด = ยอดที่ขาดจริงตอนลดยอด ไม่ใช่ยอดค้างเดิม (แบบ foRestart)
      if (!confirm(`กลับมาติดตาม ${row.po} · ${row.code} — ตั้งเรื่อง short ใหม่ ยอด ${stopRemainOf(row)} (${dropToOf(row) == null ? 'ยอดที่ยังค้างตอนหยุด' : 'ยอดที่ขาดจริงตอนลดยอด'})?`)) return;
      try {
        await startOnce(starting, 'fsrestart|' + row.id, async () => {
          const rec = restartShort(plain(row), { by: fsBy.value, date: todayLocal(), follows: shorts.value });
          await fsPut(rec);
          flash(`ตั้งเรื่อง ${rec.po} · ${rec.code} ใหม่แล้ว`);
        });
      } catch (err) { flash(err.message, true); }
    }

    /* ── over: ยกเลิกเรื่อง / ไม่ติดตาม (เจ้าของสั่ง 5 พ.ย. 2026 — แบบเดียวกับ short) ── ตรรกะที่ master/follow.js
     * ไปอยู่ปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" บนหัวหน้า (แยกตามปุ่มที่กด) · กด "กลับมาติดตาม" = ตั้งเรื่องใหม่ด้วยยอดที่ยังค้าง */
    async function foVoid(row) {
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      if (!String(row.entity || '').trim()) { flash('เรื่องนี้ยังไม่รู้ว่าเป็นของนิติบุคคลไหน — กดปุ่ม "เป็นของ" ในการ์ด "ยังไม่รู้ว่าเป็นของนิติบุคคลไหน" ก่อน', true); return; }
      // ระบบคิดไม่ได้ = ไม่เตือน · คิดได้ = ยอดเกินตอนนี้ (0 หรือติดลบก็เตือนได้ — foCalc0 ไม่มีเพดาน)
      const warn = cancelOverWarn(row, foCalcOf(row.po, row.code), foBackOf(row.po, row.code));
      if (warn && !confirm(warn + '\n\nยกเลิกเรื่องต่อไหม')) return;
      const why = askWhy('ยกเลิกเรื่องนี้เพราะอะไร (ย้ายไปปุ่ม "ยกเลิกแล้ว" บนหัวหน้า)');
      if (why === null) return;
      try {
        await startOnce(starting, 'fovoid|' + row.id, async () => {
          await fsPut(cancelOver(plain(row), { by: fsBy.value, why }));
          flash(`ยกเลิกเรื่อง ${row.po} · ${row.code} แล้ว — ดูได้ที่ปุ่ม "ยกเลิกแล้ว" บนหัวหน้า`);
        });
      } catch (err) { flash(err.message, true); }
    }
    async function foSkip(row) {
      // ไม่ถามเหตุผล — ระบบจด "ยอดน้อย" ให้ (เจ้าของสั่ง 28 พ.ย. 2026 · กฎอยู่ที่ skipOver) · กดผิดกด "กลับมาติดตาม" ได้
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      try {
        await startOnce(starting, startKey('over', row), async () => {
          await fsPut(skipOver(row, { entity: entity.value, person: fsBy.value, unit: unitOf(row.code),
                                      date: todayLocal(), follows: shorts.value }));
          flash(`ไม่ติดตาม ${row.po} · ${row.code} แล้ว — ถ้ายอดเกินเพิ่มขึ้นจะกลับมาขึ้นอีก`);
        });
      } catch (err) { flash(err.message, true); }
    }
    const foStopped = computed(() => stoppedOvers(shorts.value, { entity: entity.value }));
    const foStopHit = computed(() => filterPick(foStopped.value.filter(x => x.mark === foSeg.value), { pick: x => pickStory(x.s), q: foSearch.value }));
    const foStopShown = computed(() => sliceKeep(foStopHit.value, SHOW_MAX, x => x.s.id === followPin.value));

    /* ── หน้า short / over จัดกลุ่มราย PO (เจ้าของสั่ง 21 พ.ย. 2026) ── กฎอยู่ที่ master/follow.js groupByPo
     * ปุ่มกรองเลือกว่าจะจัดกลุ่มรายการไหน · ค่าตั้งต้นกางทุกใบ (fold[po] = true คือพับ) · ช่องค้นใช้ได้ทุกปุ่ม */
    const fsCounts = computed(() => ({ new: fsNew.value.length, ...stopCounts(fsStopped.value),
      ...followCounts(shorts.value, { kind: 'short', entity: entity.value }) }));
    const foCounts = computed(() => ({ new: foNew.value.length, ...stopCounts(foStopped.value),
      ...followCounts(shorts.value, { kind: 'over', entity: entity.value }) }));
    // ชี้ป้าย ได้มาบางส่วน / คืนไปบางส่วน = bubble บอกว่าเรื่องไหน (เจ้าของขอ 6 ธ.ค. 2026 · กรองชุดเดียวกับ followCounts)
    const fsPartial = computed(() => partialList(shorts.value, { kind: 'short', entity: entity.value }));
    const foPartial = computed(() => partialList(shorts.value, { kind: 'over', entity: entity.value }));
    const pickStory = s => ({ po: s.po, pn: partNoOf(s, poIdx.value).pn, code: s.code, text: s.void_reason });
    const groupsOf = (seg, q, calc, rows, stopped) =>
      seg === 'new' ? groupByPo(calc, { pick: r => r, q })
      : isStopSeg(seg) ? groupByPo(stopped, { pick: x => pickStory(x.s) })   // ค้นไปแล้วใน fsStopHit / foStopHit
      : groupByPo(rows, { pick: r => pickStory(r.s) });   // ค้นไปแล้วใน listFollow
    const fsGroups = computed(() => groupsOf(fsSeg.value, fsSearch.value, fsNew.value, fsRows.value, fsStopShown.value));
    const foGroups = computed(() => groupsOf(foSeg.value, foSearch.value, foNew.value, foRows.value, foStopShown.value));
    // แถวที่กดมาจาก MRP ต้องถูกวาดเสมอ แม้อยู่ท้ายรายการ (ตัววาดทีละช่วง)
    const hasPin = g => g.items.some(it => it.s && it.s.id === followPin.value);
    const fsDraw = drawing(fsGroups, hasPin), foDraw = drawing(foGroups, hasPin);
    const fsFold = reactive({}), foFold = reactive({});
    const foldFlip = (o, k) => { o[k] = !o[k]; };
    const foldAll = (o, groups, shut) => { for (const g of groups) o[g.po] = shut; };
    /* ป้าย "จบเรื่องแล้ว" ในแท็บ MRP กดแล้วไปแถวของเรื่องที่ทำให้จบ (เจ้าของสั่ง 15 พ.ย. 2026)
     * ยกเลิก / ไม่ติดตาม = ปุ่มกรอง "ยกเลิกแล้ว" / "ไม่ติดตามแล้ว" ของแท็บ short / over (via.how บอกว่าปุ่มไหน) · ปิดเรื่องตรงยอด = ตารางเรื่องที่ปิดแล้วของแท็บ short
     * เรื่องไหนทำให้จบ ตัดสินที่ shortSettledBy / overSettledBy (follow.js) — ตรงนี้แค่เปิดแท็บแล้วเลื่อนไปหา */
    /* ปุ่ม "กลับไป MRP" มุมซ้ายล่าง (เจ้าของสั่ง 15 พ.ย. 2026) — จำ PO + รหัสที่กดมา กลับไปแล้วกางใบเดิม เลื่อนถึงแถวเดิม
     * ย้ายไปแท็บอื่นที่ไม่ใช่ short / over = ไม่ขึ้นแล้ว */
    const mrpBack = ref(null);
    watch(tab, k => { if (k !== 'fshort' && k !== 'fover') { mrpBack.value = null; followPin.value = ''; } });
    function mrpGoBack() {
      const b = mrpBack.value;
      if (b) mrpPin.value = b.po;   // ใบเดิมขึ้นแม้หลุดตัวกรองไปแล้ว (เช่น กลับมาติดตามแล้วใบไม่ครบอีก)
      tab.value = 'mrp';
      if (!b) return;
      mrpOpen.value = { ...mrpOpen.value, [b.po]: true };
      nextTick(() => {
        const el = document.querySelector(`tr[data-mrp-line="${CSS.escape(b.po + '|' + b.code)}"]`);
        if (!el) { flash(`ไม่เจอ ${b.po} ในแท็บ MRP แล้ว — ใบนี้อาจถูกลบหรือเปลี่ยนนิติบุคคล`, true); return; }
        el.scrollIntoView({ block: 'center' });
        el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
      });
    }
    function mrpGoSettled(l, po) {
      const v = l && l.via;
      if (!v) return;
      const over = l.state === 'oskip';
      // เปิดปุ่มกรองที่เรื่องนั้นอยู่ แล้วค้นด้วยเลข PO ให้เหลือใบเดียว
      if (v.how === 'done') fsSeg.value = 'done';
      else if (over) foSeg.value = v.how;   // 'cancel' | 'skip' = ปุ่มที่เรื่องนั้นอยู่
      else fsSeg.value = v.how;
      if (over) foSearch.value = po; else fsSearch.value = po;
      followPin.value = v.id;   // แถวนี้ขึ้นเสมอแม้อยู่เลย SHOW_MAX แถว (sliceKeep)
      // ใบที่พับไว้ไม่มีแถวใน DOM — กางใบเป้าหมายก่อนเสมอ แบบที่ mrpGoBack กาง mrpOpen (ผู้ตรวจ #177 รอบ 2)
      if (over) foFold[po] = false; else fsFold[po] = false;
      tab.value = over ? 'fover' : 'fshort';
      mrpBack.value = { po, code: l.code };
      nextTick(() => {
        const el = document.querySelector(`tr[data-fid="${CSS.escape(String(v.id))}"]`);
        // ใบเป้าหมายถูกกางไว้แล้ว (ข้างบน) และค้นด้วยเลข PO แล้ว — เหตุที่หาไม่เจอคือเรื่องยังไม่มีเจ้าของ
        // (เลข PO ไม่เข้ารูปแบบ entityOfPo) จึงไม่อยู่ในรายการของนิติบุคคลนี้ (รีวิว #165 รอบ 3 · #177 รอบ 2)
        if (!el) { flash('หาแถวของเรื่องนี้ไม่เจอ — เรื่องนี้อาจยังไม่มีเจ้าของ เพราะเลข PO ไม่เข้ารูปแบบ', true); return; }
        el.scrollIntoView({ block: 'center' });
        el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
      });
    }
    async function foRestart(row) {
      if (!fsBy.value) { flash('ใส่ชื่อในช่อง "ผู้บันทึก" ก่อน', true); return; }
      // ยอดเดียวกับที่ restartOver ตั้งจริง — เรื่องที่ถูกลดยอด = ยอดที่เกินจริงตอนลดยอด ไม่ใช่ยอดค้างเดิม (ผู้ตรวจ #244 รอบ 2)
      if (!confirm(`กลับมาติดตาม ${row.po} · ${row.code} — ตั้งเรื่องคืนใหม่ ยอด ${stopRemainOf(row)} (${dropToOf(row) == null ? 'ยอดที่ยังค้างตอนหยุด' : 'ยอดที่เกินจริงตอนลดยอด'})?`)) return;
      try {
        await startOnce(starting, 'forestart|' + row.id, async () => {
          const rec = restartOver(plain(row), { by: fsBy.value, date: todayLocal(), follows: shorts.value });
          await fsPut(rec);
          flash(`ตั้งเรื่องคืน ${rec.po} · ${rec.code} ใหม่แล้ว`);
        });
      } catch (err) { flash(err.message, true); }
    }

    /* ── หน้าซื้อแมททดแทน (Mat Follow up 7/8) ──────────────────────
     * ของเสียถูกตัดออกจากคลังไปแล้ว · ของที่หายไปต้องสั่งทดแทนผ่าน Delta
     * เรื่องผูกกับ "รายการของเสียใบนั้น" เสมอ จึงไล่ย้อนได้ว่าซื้อมาแทนของที่เสียครั้งไหน
     *
     * ⚠️ เรื่องซื้อไม่รับเข้าคลัง (เจ้าของสั่ง 11 ต.ค. 2026) · ของสั่งมาพอดีกับที่จะใช้
     *    ปุ่ม "มาแล้ว" ปิดเรื่องอย่างเดียว (fbClose ข้างล่าง) · เดิมปุ่ม "ไปรับของ" พาไปหน้ารับเข้า */
    const fbSearch = ref('');
    const fbShowDone = ref(false);

    const fbNew = computed(() =>
      entity.value ? pendingScraps(entries.value, entity.value, shorts.value) : []);
    const fbAll = computed(() => listFollow(shorts.value, {
      kind: 'buy', entity: entity.value, q: fbSearch.value, showDone: fbShowDone.value
    }));
    const fbRows = computed(() => fbAll.value.slice(0, SHOW_MAX));

    // ── ราคาแมท (เจ้าของสั่ง 8 พ.ย. 2026) ── ตรรกะอยู่ที่ materials.js parsePriceFile · follow.js buyPrice / buySum
    // ⚠️ เก็บในเครื่องนี้เท่านั้น (meta 'prices') ไม่ซิงค์ — เครื่องไหนจะดูราคาต้องนำเข้าไฟล์ที่เครื่องนั้น
    const prices = ref(null);
    const priceBusy = ref(false);
    const priceSet = computed(() => !!(prices.value && prices.value.n));
    // ดัชนี ไม่ใช่ matOf (ไล่ทั้งทะเบียน) — เรียกหลายครั้งต่อแถวทุกครั้งที่จอวาดใหม่ (ผู้ตรวจ #154 ข้อ 2)
    const unitOfMat = code => { const m = matIndex.value.get(normCode(code)); return m ? m.unit : ''; };
    const priceOpt = () => ({ prices: prices.value && prices.value.prices, unitOf: unitOfMat });
    const fbPrice = s => buyPrice(s, priceOpt());
    const fbSum = computed(() => buySum(fbAll.value.map(r => r.s), priceOpt()));
    // ที่ติ๊กไว้ = ยอดค้าง ตรงกับจำนวนที่จะขึ้นในใบสั่งซื้อ
    const fbPickSum = computed(() => buySum(fbPicked.value, { ...priceOpt(), qty: 'remain' }));
    const bahtTxt = n => n == null ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const unitPriceTxt = n => n == null ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    async function onPriceFile(e) {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file || priceBusy.value) return;
      priceBusy.value = true;
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
        let p = null, seen = null;          // seen = ชีตแรกที่เจอหัวคอลัมน์ ไว้บอกเหตุให้ถูก (ผู้ตรวจ #154 ข้อ 7)
        for (const n of wb.SheetNames) {
          p = parsePriceFile(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, blankrows: false }));
          if (p.ok && !seen) seen = p;
          if (p.ok && p.n) break;
        }
        if (!p || !p.ok || !p.n) {
          flash(seen
            ? `เจอหัวคอลัมน์แล้ว แต่ไม่มีแถวไหนที่ใช้ราคาได้ — ราคาว่าง / ไม่ใช่ตัวเลข / ติดลบ ${seen.bad} แถว`
              + (seen.conflicts.length ? ` · รหัสซ้ำราคาไม่ตรงกัน ${seen.conflicts.length} รหัส` : '')
              + ' — ตรวจไฟล์ก่อน (ราคาเดิมในเครื่องยังอยู่)'
            : 'ไม่เจอหัวคอลัมน์ "MATERIAL NO" กับ "STD COST" ในไฟล์นี้ — เลือกไฟล์ราคาแมทที่ได้มา', true);
          return;
        }
        const rec = { file: file.name, at: new Date().toISOString(), n: p.n, prices: p.prices };
        await db.setMeta('prices', rec);
        prices.value = rec;
        flash(`นำเข้าราคา ${p.n.toLocaleString()} รหัสแล้ว` + (p.bad ? ` · ข้ามช่องราคาว่าง ${p.bad}` : '')
              + (p.conflicts.length ? ` · รหัสซ้ำราคาไม่ตรงกัน ${p.conflicts.length} รหัส ไม่คิดราคาให้: ${p.conflicts.slice(0, 5).join(', ')}` : ''),
              p.conflicts.length > 0);
      } catch (err) { flash('อ่านไฟล์ราคาไม่สำเร็จ: ' + err.message, true); }
      finally { priceBusy.value = false; }
    }
    /** เรื่องที่ต้นเหตุหายไปแล้ว — แสดงให้เห็น ไม่ตัดสินแทนคน */
    /* ── ใบสั่งซื้อทดแทน FM-PU-02 (เจ้าของเคาะ 2 ต.ค. 2026) ── ตรรกะอยู่ที่ master/follow.js · ไฟล์ที่ export/bincard.js
     * ติ๊กเรื่อง → จัดกลุ่ม P/N + PO → ออก Excel → ติดเลขใบไว้ที่เรื่อง (กันสั่งซ้ำ)
     * ⚠️ เลขใบเก็บในชีต Shorts คอลัมน์ pr_no · pr_date — ต้อง deploy Apps Script รุ่นที่มีสองคอลัมน์นี้ */
    const fbPick = reactive({});
    const fbDoc = reactive({ date: todayLocal(), busy: false });
    const fbPicked = computed(() => entity.value
      ? buyDocPick(shorts.value, entity.value, Object.keys(fbPick).filter(k => fbPick[k])).rows : []);
    const fbDocGroups = computed(() => buyDocGroups(fbPicked.value));
    const fbCanPick = s => !s.voided && !s.pr_no && statusOf(s) !== 'done';
    const descOf = c => { const m = matOf(c); return m ? m.description : ''; };
    // ใส่ราคาในใบสั่งซื้อ: '' ไม่ใส่ · 'hidden' ซ่อนแบบฟอร์มเดิม · 'shown' เห็นเลย — เจ้าของเลือก "เห็นเลย" (10 พ.ย. 2026)
    const BUY_PO_PRICE = 'shown';
    async function buyDocFile(no, date, rows, qty = 'remain') {
      await loadLib('lib/exceljs.min.js', 'ExcelJS');
      const ent = entities.value.find(e => e.entity_code === entity.value) || {};
      const groups = buyDocGroups(rows, { qty }).map(g => ({ ...g, lines: g.lines.map(l => {
        const p = buyPrice(l, priceOpt());     // ราคาในใบ — หน่วยไม่ตรง / ไม่มีราคา = ช่องว่าง
        return { ...l, desc: descOf(l.code), price: p.amount == null ? null : p.unit };
      }) }));
      const wb = new ExcelJS.Workbook();
      wb.creator = 'ระบบ Bin Card';
      const ws = wb.addWorksheet(sheetNameFor(no));
      writeBuyPo(ws, { company: ent.company_name || '', address: ent.address || '', entity: entity.value,
                       docNo: no, date, requestBy: fsBy.value, groups, price: BUY_PO_PRICE });
      saveBlob(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/octet-stream' }),
               `ใบสั่งซื้อ ${safeFileName(no)}.xlsx`);
    }
    async function fbIssue() {
      if (fbDoc.busy) return;
      if (!fsBy.value) { flash('ยังไม่ได้ใส่ชื่อผู้บันทึก — ใส่ที่ช่อง "ผู้บันทึก" ก่อน จะขึ้นเป็น Request By ในใบ', true); return; }
      const rows = fbPicked.value;
      if (!rows.length) { flash('ยังไม่ได้ติ๊กเรื่องที่จะใส่ในใบ', true); return; }
      if (futureBlocked(fbDoc.date)) return;
      fbDoc.busy = true;
      try {
        const no = buyDocNo(fbDoc.date, entity.value, buyDocNos(shorts.value, entity.value));
        await buyDocFile(no, fbDoc.date, rows);        // ไฟล์ออกได้ก่อน แล้วค่อยติดเลข — ออกไฟล์พังจะได้ไม่มีเลขค้าง
        const now = new Date().toISOString();
        for (const r of rows) await fsPut(stampBuyDoc(plain(r), { no, date: fbDoc.date, now }));
        for (const k of Object.keys(fbPick)) delete fbPick[k];
        flash(`ออกใบสั่งซื้อ ${no} แล้ว — ${rows.length} รายการ · ติดเลขใบไว้ที่เรื่องแล้ว`);
      } catch (err) { flash('ออกใบสั่งซื้อไม่สำเร็จ: ' + err.message + ' — ลองกดอีกครั้ง', true); }
      finally { fbDoc.busy = false; }
    }
    /**
     * ออกไฟล์ใบเดิมซ้ำ (เช่นทำไฟล์หาย) — เลขใบเดิม ไม่ติดเลขใหม่
     * ⚠️ จำนวนใช้ 'order' = จำนวนที่สั่งไป ไม่ใช่ยอดค้างวันนี้ · รวมบรรทัดที่ยกเลิกเรื่องทีหลัง
     *    ใบที่พิมพ์ซ้ำจึงเหมือนใบที่ส่งให้ผู้ขายไปแล้ว (ผู้ตรวจ #121 รอบ 1 ข้อ 1)
     */
    async function fbReissue(no) {
      const rows = buyDocRows(shorts.value, entity.value, no);
      if (!rows.length) { flash('ไม่เจอเรื่องของใบ ' + no, true); return; }
      try { await buyDocFile(no, rows[0].pr_date, rows, 'order'); flash('ออกไฟล์ใบ ' + no + ' อีกครั้งแล้ว'); }
      catch (err) { flash('ออกไฟล์ไม่สำเร็จ: ' + err.message, true); }
    }

    const fbOrphans = computed(() =>
      entity.value ? orphanBuys(entries.value, entity.value, shorts.value) : []);

    // ── ซื้อทดแทนที่คีย์เอง: คีย์ PO → กาง BOM ของ P/N → ติ๊กรหัสที่จะสั่ง (เจ้าของสั่ง 10 ต.ค. 2026) ──
    // ตรรกะอยู่ที่ master/follow.js buyFromBom · ที่นี่ต่อสายอย่างเดียว
    // extra = รหัสนอกสูตรที่คีย์เอง (เจ้าของสั่ง 10 ต.ค. 2026) — ของที่ต้องสั่งแต่ไม่อยู่ใน BOM ของ P/N นั้น
    // หมายเหตุรายรหัส (rnote ของแถวจากสูตร · note ของแถวนอกสูตร) — เดิมได้หมายเหตุเดียวทั้ง PO (เจ้าของสั่ง 10 ต.ค. 2026)
    const fbm = reactive({ po: '', part_no: '', pick: {}, qty: {}, rnote: {}, extra: [] });
    const fbmHead = computed(() => poHeader(pos.value, fbm.po));
    function onFbmPo() {
      const h = fbmHead.value;
      if (h && h.pn) fbm.part_no = h.pn;
      checked.fbmPo = fbm.po;
      fbm.pick = {}; fbm.qty = {}; fbm.rnote = {}; fbm.extra = [];
    }
    // ── รหัสนอกสูตร: พิมพ์บางส่วนแล้วมีตัวเลือก (codeSuggest ตัวเดียวกับหน้า BOM) · ชื่อ/หน่วยจากทะเบียน ──
    const fxSug = reactive({ i: -1, k: 0 });
    const fxMats = computed(() => fbm.extra.map(l => (l.code ? matIndex.value.get(normCode(l.code)) : null) || null));
    const fxSugList = computed(() => {
      const l = fbm.extra[fxSug.i];
      return l && String(l.code || '').length >= 3 ? codeSuggest(materials.value, l.code).items : [];
    });
    function fxAdd() {
      fbm.extra.push({ code: '', qty: null, unit: '', note: '' });
      const i = fbm.extra.length - 1;
      nextTick(() => { const el = document.querySelector(`[data-fx-code="${i}"]`); if (el) el.focus(); });
    }
    // พิมพ์เปลี่ยนรหัส = หน่วยที่คีย์ไว้เป็นของรหัสเดิม ล้างทิ้ง (บทเรียนผู้ตรวจ #127 รอบ 3)
    function fxTyping(i) { const l = fbm.extra[i]; if (l) l.unit = ''; fxSug.i = i; fxSug.k = 0; }
    function fxMove(d) { const n = fxSugList.value.length; if (n) fxSug.k = (fxSug.k + d + n) % n; }
    function fxChoose(i, m) {
      const l = fbm.extra[i];
      if (!l) return;
      const r = m ? { code: normCode(m.material_code) } : codeSuggest(materials.value, l.code);
      if (!m && !r.code && fxSug.i === i && fxSugList.value.length) r.code = normCode(fxSugList.value[fxSug.k].material_code);
      if (r.code) { l.code = r.code; l.unit = ''; }
      fxSug.i = -1;
      nextTick(() => { const el = document.querySelector(`[data-fx-qty="${i}"]`); if (el) el.focus(); });
    }
    function fxBlur(i) { setTimeout(() => { if (fxSug.i === i) fxSug.i = -1; }, 150); }
    function fxRemove(i) { fbm.extra.splice(i, 1); fxSug.i = -1; }
    /** สูตรของ P/N นั้น + ยอดตามสูตรของทั้ง PO ไว้ดูเทียบ (ต่อชิ้น × จำนวนสั่งของ PO) */
    const fbmRows = computed(() => {
      if (!fbm.part_no) return [];
      const same = fbmHead.value && fbmHead.value.pn === fbm.part_no;
      const rows = activeBomRowsOf(bom.value, fbm.part_no, same ? fbmHead.value.since : '');
      const order = same ? fbmHead.value.order : null;
      // หน่วยจากทะเบียนก่อน ไม่มีค่อยใช้ของ BOM (buyUnit · เจ้าของเคาะ 10 ต.ค. 2026) · bomUnit ไว้โชว์เมื่อไม่ตรงกัน
      return rows.map(r => ({ code: normCode(r.code), desc: r.desc || ((matIndex.value.get(normCode(r.code)) || {}).description || ''),
                              unit: buyUnit((matIndex.value.get(normCode(r.code)) || {}).unit, r.unit), bomUnit: String(r.unit || '').trim(),
                              usage: r.usage, need: reqmtOf(rows, r.code, order) }))
        .sort((a, b) => a.code.localeCompare(b.code));
    });
    const fbmPlan = computed(() => entity.value ? buyFromBom({
      entity: entity.value, po: fbm.po, part_no: fbm.part_no, person: fsBy.value, date: todayLocal(),
      picks: [
        ...fbmRows.value.filter(r => fbm.pick[r.code]).map(r => ({ code: r.code, qty: fbm.qty[r.code], unit: r.unit, note: fbm.rnote[r.code] })),
        // แถวนอกสูตรที่ว่างทั้งแถวข้ามไป · หน่วยจากทะเบียนก่อน ไม่มีค่อยใช้ที่คีย์
        ...fbm.extra.map((l, i) => ({ l, m: fxMats.value[i] })).filter(x => x.l.code || x.l.qty)
          .map(({ l, m }) => ({ code: normCode(l.code), qty: l.qty, unit: buyUnit(m && m.unit, l.unit), note: l.note, known: !!m }))
      ]
    }, shorts.value) : null);
    // ระหว่างบันทึกปุ่มจางและบอกว่ากำลังเพิ่ม — กดซ้ำไม่ได้อยู่แล้ว (startOnce) แต่จอต้องบอกด้วย (ผู้ตรวจ #128 ข้อ 3)
    const fbmBusy = computed(() => starting.has('buybom|' + fbm.po));
    async function fbmSave() {
      try {
        // กันกดซ้ำ — ทางเดียวกับปุ่มตั้งเรื่องอื่น (#125)
        await startOnce(starting, 'buybom|' + fbm.po, async () => {
          const p = fbmPlan.value;
          if (!p || !p.ok) { flash((p && p.errors[0] && p.errors[0].why) || 'ยังเพิ่มไม่ได้', true); return; }
          if (p.dup.length && !confirm(`PO ${fbm.po} มีเรื่องซื้อที่ยังไม่ออกใบของรหัสนี้อยู่แล้ว:\n${p.dup.join(', ')}\n\nเพิ่มอีกเรื่องไหม`)) return;
          for (const rec of p.recs) await fsPut(rec);
          flash(`เพิ่มเรื่องซื้อ ${p.recs.length} รายการ ของ PO ${fbm.po} แล้ว`);
          // ล้างทุกช่อง ไม่ค้าง PO เดิม — กติกาเดียวกับหน้าของเสีย (เจ้าของเคาะ 2 ต.ค. 2026) · เลือกซ้ำได้จาก dropdown
          Object.assign(fbm, { po: '', part_no: '', pick: {}, qty: {}, rnote: {}, extra: [] });
        });
      } catch (err) { flash(err.message, true); }
    }

    async function fbStart(row) {
      try {
        await startOnce(starting, startKey('buy', row), async () => {
          const rec = fromScrapRow(row, { entity: entity.value, person: fsBy.value,
                                          unit: unitOf(row.code), date: todayLocal(),
                                          follows: shorts.value });
          await fsPut(rec);
          flash(`ตั้งเรื่องซื้อทดแทน ${rec.code} จำนวน ${rec.qty} แล้ว`);
        });
      } catch (err) { flash(err.message, true); }
    }

    // ── ใบขอสั่งซื้อ (เจ้าของสั่ง 16 พ.ย. 2026) — ติ๊กของเสีย + หัวใบ แล้วตั้งเรื่องซื้อทีเดียวหลายรายการ ──
    // ตรรกะอยู่ที่ master/follow.js buyRequest · ผู้ขอ · แผนก · ผู้อนุมัติเก็บที่เรื่อง (req_by · req_dept · req_approver)
    // ⚠️ วันที่ขอ — ช่องนี้อยู่ถาวรบนจอ และหัวใบคงไว้หลังส่ง จอเปิดค้างข้ามคืนแล้วต้องเลื่อนเป็นวันนี้เอง
    // (กติกาเดียวกับ fsDate · fbDate) · rollDay รักษาค่าที่คนตั้งเองไว้ เลื่อนให้เฉพาะช่องที่ไม่ได้แตะ
    let fbReqDateOn = todayLocal();
    const fbReq = reactive({ by: '', dept: '', approver: '', date: fbReqDateOn, pick: {} });
    function fbReqDayNow() {
      const t = todayLocal();
      if (fbReqDateOn !== t) { fbReq.date = rollDay(fbReq.date, fbReqDateOn, t); fbReqDateOn = t; }
      return fbReq.date || t;
    }
    const fbReqBusy = ref(false);
    // แผนกที่เคยใช้ ไว้ให้เลือกซ้ำ — ไม่มีทะเบียนแผนก
    const fbDeptList = computed(() => [...new Set(shorts.value
      .filter(s => s.kind === 'buy' && s.entity === entity.value && s.req_dept).map(s => s.req_dept))].sort());
    const fbReqPicked = computed(() => fbNew.value.filter(r => fbReq.pick[r.id]));
    const fbReqAll = computed({
      get: () => fbNew.value.length > 0 && fbNew.value.every(r => fbReq.pick[r.id]),
      set: v => { for (const r of fbNew.value) fbReq.pick[r.id] = v; }
    });
    const fbReqMissing = computed(() => buyRequest([], fbReq).missing);
    async function fbReqSubmit() {
      if (fbReqBusy.value || futureBlocked(fbReqDayNow())) return;
      fbReqBusy.value = true;
      try {
        fbReqDayNow();                   // จอค้างในแท็บนี้ข้ามคืน ตัวเฝ้าแท็บไม่ทำงาน — เลื่อนก่อนอ่านค่า
        const p = buyRequest(fbReqPicked.value, fbReq, { entity: entity.value, unitOf, follows: shorts.value });
        if (!p.ok) { flash(p.why, true); return; }
        for (const rec of p.recs) await fsPut(rec);
        fbReq.pick = {};                 // หัวใบคงไว้ — ใบถัดไปมักเป็นคนเดิม
        flash(`ส่งใบขอสั่งซื้อแล้ว — ตั้งเรื่องซื้อ ${p.recs.length} รายการ`);
      } catch (err) { flash(err.message, true); }
      finally { fbReqBusy.value = false; }
    }

    /** ยกเลิกเรื่องที่ตั้งผิด — ไม่ลบทิ้ง (B1) · ของเสียใบนั้นกลับมาให้ตั้งเรื่องใหม่ได้ */
    async function fbVoid(row) {
      // กล่องว่าง · เหตุผลขยะถามซ้ำ — กฎเดียวกับ short / over (เจ้าของสั่ง 26 พ.ย. 2026)
      const why = askWhy('ยกเลิกเรื่องนี้เพราะอะไร');
      if (why === null) return;
      try {
        await fsPut(cancelBuy(plain(row), { by: fsBy.value || 'ไม่ระบุ', why }));
        flash('ยกเลิกเรื่องแล้ว — ยังอยู่ในระบบให้ตรวจย้อนหลังได้');
      } catch (err) { flash(err.message, true); }
    }

    /* ── ของที่สั่งซื้อมาแล้ว (เจ้าของสั่ง 11 ต.ค. 2026) ── ตรรกะที่ master/follow.js arriveBuy
     * ปิดเรื่องอย่างเดียว ไม่รับเข้าคลัง · เว้นยอด = มาครบ · ใส่ยอด = มาบางส่วน */
    const fbGot = reactive({});
    // วันที่ของมาจริง — กติกาเดียวกับหน้า short (fsDate) · จอเปิดค้างข้ามคืนแล้วช่องเลื่อนเป็นวันนี้เองถ้าไม่ได้แก้ (rollDay)
    // ⚠️ ใช้กับ done_at เท่านั้น · updated_at ยังเป็นเวลาจริงตอนกด (closeFollow · D5)
    let fbDateOn = todayLocal();
    const fbDate = ref(fbDateOn);
    function fbDayNow() {
      const t = todayLocal();
      if (fbDateOn !== t) { fbDate.value = rollDay(fbDate.value, fbDateOn, t); fbDateOn = t; }
      return fbDate.value || t;
    }
    watch(tab, k => { if (k === 'fbuy') fbDayNow(); });
    // ช่องวันที่ขอของใบขอสั่งซื้ออยู่แท็บเดียวกัน แต่แยกตัวเฝ้าของตัวเอง — แต่ละช่องถือด่านข้ามวันของตัวเอง
    watch(tab, k => { if (k === 'fbuy') fbReqDayNow(); });
    async function fbClose(row) {
      const raw = fbGot[row.id];
      if (futureBlocked(fbDayNow())) return;
      try {
        await startOnce(starting, 'fbclose|' + row.id, async () => {
          const rec = arriveBuy(plain(row), { qty: raw === '' || raw == null ? undefined : Number(raw), by: fsBy.value,
                                              doneAt: atFrom(fbDayNow()) });
          await fsPut(rec);
          fbGot[row.id] = '';
          flash(statusOf(rec) === 'done' ? `${rec.code} มาครบแล้ว — ปิดเรื่อง`
                                         : `${rec.code} มาแล้ว ${rec.done_qty} · ยังค้าง ${remainOf(rec)}`);
        });
      } catch (err) { flash(err.message, true); }
    }
    async function fbReopen(row) {
      try {
        await fsPut(reopenBuy(plain(row), { by: fsBy.value }));
        flash('เปิดเรื่องกลับมาแล้ว · ยอดที่ปิดไว้ถูกล้าง');
      } catch (err) { flash(err.message, true); }
    }

    /* ── นำเข้าใบแจ้งยอดขาด/เกินของ Delta (MAT'L FOLLOWING) ─────────
     * ไฟล์นี้คือความจริงฝั่ง Delta ว่าใบไหนส่งของมาครบไหม
     * ตรรกะการอ่านและการวางแผนอยู่ใน master/matfollow.js ทั้งหมด (มีเทสครบ)
     * ตรงนี้ทำแค่สามอย่าง — เปิดไฟล์ · โชว์แผนให้คนดู · เขียนลงฐานข้อมูลเมื่อกดยืนยัน
     *
     * ⚠️ ต้องให้ดูแผนก่อนเสมอ ห้ามนำเข้าทันทีที่ลากไฟล์เข้ามา
     *    ไฟล์รอบหนึ่งแตะงานตามหลายสิบเรื่อง ถ้าไฟล์ผิดใบแล้วเขียนทับไปเลย
     *    คนจะรู้ตอนยอดบนจอเปลี่ยนไปแล้วเท่านั้น */
    const mf = ref(null);          // แผนที่รอยืนยัน
    const mfBusy = ref(false);
    const mfMsg = ref('');

    async function onMfFile(ev) {
      const file = ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      mfBusy.value = true; mfMsg.value = ''; mf.value = null;
      try {
        await loadLib('lib/xlsx.full.min.js', 'XLSX');
        const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()),
                             { type: 'array', cellDates: true });
        const book = {};
        for (const n of wb.SheetNames) {
          book[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', blankrows: true });
        }
        const { rows, skipped } = parseMatFollow(book);
        if (!rows.length) {
          throw new Error('อ่านไฟล์แล้วไม่เจอแถวที่เป็นงานตามเลย — '
                        + 'ไฟล์ของ Delta หัวตารางต้องอยู่แถวที่สอง และต้องมีช่อง VAR.');
        }
        const plan = planMatFollow(rows, shorts.value, { by: fsBy.value, now: new Date().toISOString() });
        /* ⚠️ หยิบไฟล์ผิดใบที่มีหลายพันแถวเกิดขึ้นได้ · วาดทุกแถวแล้วจอค้างตอนวาด
         * ตัดเท่าหน้านำเข้า PO/Kit ที่มีอยู่ แล้วบอกว่าแสดงกี่จากกี่ (ผู้ตรวจ #96 ข้อ 2) */
        const cut = list => list.slice(0, SHOW_MAX);
        mf.value = { fileName: file.name, sheets: wb.SheetNames, skipped, ...plan,
                     showCreate: cut(plan.create), showUpdate: cut(plan.update),
                     showGone: cut(plan.gone), showSkipped: cut([...plan.failed, ...skipped]),
                     skippedAll: plan.failed.length + skipped.length, SHOW_MAX };
      } catch (err) { mfMsg.value = err.message; }
      finally { mfBusy.value = false; }
    }

    /** เขียนลงฐานข้อมูลจริง — เรียกได้เฉพาะตอนคนกดยืนยันแผนที่เห็นอยู่ */
    async function mfApply() {
      if (!mf.value || mfBusy.value) return;
      const plan = mf.value;
      mfBusy.value = true; mfMsg.value = '';   // ข้อความแดงของรอบก่อนต้องไม่ค้างคู่กับข้อความว่าบันทึกแล้ว
      try {
        /* ⚠️ ต้องผ่าน plain() ก่อนเสมอ · แผนถูกเก็บไว้ใน ref แถวในนั้นจึงเป็นพร็อกซีของ Vue
         * IndexedDB โคลนพร็อกซีไม่ได้ แล้วจะล้มทั้งชุดด้วยข้อความภาษาอังกฤษที่คนคีย์อ่านไม่รู้เรื่อง
         * (เจอจริงตอนเปิดเบราว์เซอร์ทดสอบใบนี้) */
        for (const c of plan.create) await fsPut(plain(c.rec));
        for (const u of plan.update) await fsPut(plain(u.rec));
        flash('นำเข้าใบแจ้งของ Delta แล้ว — เรื่องใหม่ ' + plan.create.length
            + ' · อัปเดต ' + plan.update.length + ' · เท่าเดิม ' + plan.same.length);
        mf.value = null;
      } catch (err) { mfMsg.value = err.message; }
      finally { mfBusy.value = false; }
    }

    /* เรื่อง short เกิดได้จาก: นำเข้าใบแจ้งของ Delta · การ์ด "ยังรับไม่ครบตาม BOM" (fromShortRow) เท่านั้น
     * แผง "เพิ่มเรื่องเอง" (fu / fuSave) ตัดออกแล้ว — เจ้าของสั่ง 8 ธ.ค. 2026 "ทุกอย่างต้องเป็นไปตามไฟล์"
     * ⚠️ เรื่องเก่าที่เป็น source 'manual' ยังแสดง/ซิงค์ตามเดิม ห้ามลบ 'manual' ออกจาก SOURCES (migrateFollow จะเปลี่ยนป้ายทั้งกอง) */

    // ── หน้าแรก ────────────────────────────────────────────────────
    // เป็นรายการงานของวันนี้ ไม่ใช่แค่ตัวเลขสวย ๆ
    // พนักงานเปิดมาแล้วต้องรู้ทันทีว่าวันนี้เหลืออะไรที่ยังไม่ได้ทำ
    const homeToday = computed(() => todayLocal());

    // นับเฉพาะใบของนิติบุคคลที่เลือกอยู่ — ไม่งั้นหน้าแรกบอกว่า "นำเข้าไฟล์ PO แล้ว" ทั้งที่ยังไม่มีใบของนิติบุคคลนี้เลย
    const homePoToday = computed(() =>
      posVisible.value.filter(p => p.date === homeToday.value));

    const homeKitToday = computed(() =>
      kits.value.some(k => !isChemKit(k) && k.date === homeToday.value
        && poVisibleTo(ownerOfPoNo(k.po), entity.value)));

    /** PO ของวันนี้ที่คีย์รับเข้าไปแล้วอย่างน้อยหนึ่งบรรทัด */
    const homePoKeyed = computed(() => {
      const keyed = new Set(entries.value
        .filter(e => e.entity === entity.value && alive(e) && e.kind === 'receive' && e.doc_ref)
        .map(e => String(e.doc_ref)));
      return homePoToday.value.filter(p => keyed.has(String(p.po))).length;
    });

    const homeCountToday = kind => entries.value.filter(e =>
      e.entity === entity.value && alive(e) && e.kind === kind
      && localDate(e.at) === homeToday.value).length;

    const homeIn = computed(() => homeCountToday('receive'));
    const homeOut = computed(() => homeCountToday('issue'));

    /** สิ่งที่ค้างอยู่ทั้งระบบ — เรียงตามความเร่งด่วนของงานหน้าคลัง */
    const homeTasks = computed(() => [
      { k: 'po', label: 'นำเข้าไฟล์ PO ของวันนี้', tab: 'po',
        done: homePoToday.value.length > 0,
        detail: homePoToday.value.length
          ? `พบ ${homePoToday.value.length} PO ของวันนี้แล้ว` : 'ยังไม่พบไฟล์ PO ของวันนี้' },
      { k: 'kit', label: 'นำเข้า Kit List (22-H)', tab: 'po',
        done: homeKitToday.value,
        detail: homeKitToday.value ? 'นำเข้าของวันนี้แล้ว' : 'ยังไม่พบ Kit List ของวันนี้' },
      { k: 'in', label: 'คีย์รับเข้า', tab: 'in',
        done: homePoToday.value.length > 0 && homePoKeyed.value >= homePoToday.value.length,
        detail: homePoToday.value.length
          ? `คีย์แล้ว ${homePoKeyed.value} จาก ${homePoToday.value.length} PO ของวันนี้`
          : `วันนี้คีย์รับเข้าไป ${homeIn.value} รายการ` },
      { k: 'out', label: 'คีย์จ่ายออก', tab: 'bal',   // หน้าจ่ายออกวิธีเก่าซ่อนแล้ว (2 ธ.ค. 2026) — จ่ายจากหน้ายอดคงคลัง
        done: homeOut.value > 0,
        detail: `วันนี้จ่ายออกไป ${homeOut.value} รายการ` },
      { k: 'wk', label: 'รับเข้ารวมรายรอบ', tab: 'wk',
        done: null,
        detail: 'เลือกไฟล์ Kit List กลุ่มจ่ายรวมได้ที่แท็บนี้' }
    ]);

    /** ชนิดรายการที่โปรแกรมรุ่นนี้ไม่รู้จัก — มีแปลว่าเครื่องอื่นใช้รุ่นใหม่กว่า ยอดในเครื่องนี้คลาด (ledger.js) */
    const strangeKinds = computed(() => unknownKinds(entries.value));

    /** เรื่องที่ต้องตามแก้ — ตัวเลขที่ไม่ควรค้างไว้นาน */
    const homeAlerts = computed(() => [
      { n: strangeKinds.value.reduce((s, k) => s + k.n, 0), label: 'รายการที่โปรแกรมรุ่นนี้ไม่รู้จัก', tab: 'bal', bad: true },
      { n: openShorts.value.length, label: 'ของขาด / รอส่ง', tab: 'fshort', bad: false },
      { n: oddRows.value.length, label: 'รายการที่ควรไปดู', tab: 'bal', bad: true },
      { n: needReview.value, label: 'รหัสรอตรวจในทะเบียน', tab: 'mat', bad: false },
      { n: bomUnknownCodes.value.length, label: 'รหัสใน BOM ที่ยังไม่มีในทะเบียน', tab: 'bom', bad: false },
      { n: entClosed.value ? 1 : 0, label: `นิติบุคคล ${entity.value} ถูกปิดใช้งานแล้ว — เลือกตัวใหม่ที่หัวจอ`, tab: 'sync', bad: true },
      { n: fxRows.value.length, label: 'รับเข้าที่ยังไม่มีวันหมดอายุ', tab: 'lgexp', bad: false },
      { n: pending.value.total, label: 'รายการที่ยังไม่ได้ซิงค์', tab: 'sync', bad: false }
    ].filter(x => x.n > 0));

    // ── ซิงค์ขึ้น Google Sheets ────────────────────────────────────
    // ตรรกะการรวมข้อมูลอยู่ใน core/sync.js ที่นี่มีแค่การยิงเน็ตและต่อสายเข้าหน้าจอ
    const sync = reactive({ url: '', token: '', auto: true,
                            state: 'idle', error: '', lastOkAt: '',
                            since: {},
                            needDeploy: false, msg: '' });
    let syncing = false;
    let lastFullAt = 0, askOffUntil = 0, asking = false, again = false, pushTimer = 0;
    let fails = 0, failedAt = 0;   // พังติดกันกี่ครั้ง · เมื่อไหร่ — ให้ syncTick เว้นระยะลองใหม่ (retryAfter)
    const seen = {};   // { ชีต: เวลาที่จด } ที่ดึงตามไปแล้ว (ดู askPlan ใน core/sync.js)

    /**
     * ถอดความเป็น reactive ออกก่อนเขียนลงฐานข้อมูล
     *
     * Vue ห่ออ็อบเจกต์ในหน้าจอไว้ด้วย Proxy ซึ่ง IndexedDB โคลนไม่ได้
     * ถ้าส่งตรง ๆ จะได้ "could not be cloned" ตอนซิงค์ ซึ่งอ่านแล้วไม่รู้เลยว่าเกิดจากอะไร
     * แถวพวกนี้เป็นข้อมูลแบนล้วน ไม่มีฟังก์ชันและไม่มีวันที่ การแปลงผ่าน JSON จึงปลอดภัย
     */
    const plain = r => JSON.parse(JSON.stringify(r));

    const fromLink = ref(false);
    const linkCopied = ref('');

    /**
     * ลิงก์สำหรับแจกให้เครื่องอื่น
     * ⚠️ มีรหัสผ่านอยู่ในลิงก์ ส่งในไลน์กลุ่มของทีมได้ แต่อย่าเอาไปโพสต์ที่สาธารณะ
     */
    const shareLink = computed(() => {
      if (!sync.url) return '';
      const p = new URLSearchParams();
      p.set('url', sync.url);
      if (sync.token) p.set('token', sync.token);
      if (entity.value) p.set('entity', entity.value);
      return location.origin + location.pathname + '#' + p.toString();
    });

    async function copyShareLink() {
      if (!shareLink.value) return;
      try {
        await navigator.clipboard.writeText(shareLink.value);
        linkCopied.value = 'คัดลอกแล้ว — เอาไปเปิดในเครื่องอื่นได้เลย';
      } catch {
        // บางเบราว์เซอร์ห้ามคัดลอกถ้าไม่ได้กดเอง — โชว์ให้ลากคลุมเอง
        linkCopied.value = 'คัดลอกอัตโนมัติไม่ได้ — ลากคลุมข้อความข้างล่างแล้วก๊อปเอง';
      }
      setTimeout(() => { linkCopied.value = ''; }, 6000);
    }

    /**
     * เก็บค่าตั้งค่าซิงค์ลงเครื่อง
     *
     * ⚠️ ต้องถอด reactive ออกก่อน — sync.since เป็น Proxy ซึ่ง IndexedDB โคลนไม่ได้
     * เคยพลาดตรงนี้แล้วเงียบสนิท เพราะ .catch() กลืน error ทิ้ง
     * ผลคือกรอก URL แล้วดูเหมือนติด แต่พอปิดเปิดโปรแกรมใหม่ค่าหายหมด
     * ตอนนี้ถ้าเซฟไม่ได้ต้องบอกให้เห็น ไม่ใช่กลืนแล้วปล่อยให้คนคิดว่าเรียบร้อย
     */
    /**
     * ล้าง URL ทุกครั้งที่เก็บ ไม่ใช่ตอนกดทดสอบอย่างเดียว
     *
     * ของที่ติดมาตอนก๊อป (ช่องว่าง ขึ้นบรรทัด zero-width) ทำให้ Google ตอบ 404
     * ซึ่งหน้าตาเหมือน URL ผิดทุกประการ คนจะไปไล่ deploy ใหม่ทั้งที่ deployment ไม่ได้ผิด
     * ถ้าล้างตั้งแต่ตอนเก็บ ค่าที่ค้างในเครื่องจะสะอาดตลอด ไม่ใช่สะอาดแค่ตอนกดปุ่ม
     */
    const urlNote = ref('');

    /**
     * notify = true เฉพาะตอนคนแก้ช่อง URL เอง
     *
     * saveSyncCfg ถูกเรียกทุกครั้งที่ซิงค์สำเร็จด้วย (เพื่อเก็บ since)
     * ถ้าอัปเดตข้อความทุกครั้งที่เรียก คำเตือน "ล้างให้แล้ว..." จะหายไปเองภายในสองนาที
     * ทั้งที่คนยังไม่ทันได้อ่าน — ของที่บอกว่าเราไปแก้ค่าที่เขาวางมา ต้องอยู่จนเขาแก้เอง
     */
    function cleanSyncUrl(notify = false) {
      const r = normalizeScriptUrl(sync.url);
      if (r.url !== sync.url) sync.url = r.url;
      if (notify) {
        urlNote.value = [
          r.problems.length ? 'ล้างให้แล้ว: ' + r.problems.join(' · ') : '',
          r.fatal && sync.url ? r.fatal : ''
        ].filter(Boolean).join(' — ');
      }
      return r;
    }

    /** คนแก้ช่อง URL เอง — ล้าง บอกว่าล้างอะไร แล้วเก็บ */
    const onSyncUrl = () => { cleanSyncUrl(true); saveSyncCfg(); };

    const saveSyncCfg = () => {
      cleanSyncUrl(false);
      return db.setMeta('sync', {
        url: sync.url, token: sync.token, auto: sync.auto, since: sync.since
      }).catch(err => flash('เก็บค่าตั้งค่าไม่สำเร็จ: ' + err.message, true));
    };

    /**
     * ยิงคำสั่งไปที่ Apps Script
     *
     * ⚠️ สองบรรทัดนี้ห้ามแก้ ทั้งคู่มาจากการชนกำแพงจริงใน v1
     *   text/plain  — ถ้าใส่ application/json เบราว์เซอร์จะยิง preflight ก่อน
     *                 ซึ่ง Apps Script ไม่ตอบ แล้วจะได้ CORS error ที่หาสาเหตุยากมาก
     *   redirect    — Apps Script ตอบ 302 ไปโดเมน googleusercontent เสมอ ต้องตามต่อ
     */
    async function api(action, body = {}) {
      if (!sync.url) throw new Error('ยังไม่ได้ใส่ URL ของ Apps Script');
      // ต้องมีเพดานเวลา — เน็ตค้างแบบไม่ตัดสาย fetch จะรอไม่รู้จบ แล้ว syncing ค้าง true
      // ป้ายค้าง "กำลังซิงค์..." และซิงค์อัตโนมัติตายจนกว่าจะรีเฟรชหน้า (ผู้ตรวจ PR #210 รอบ 6)
      // ส่งไปแล้วหมดเวลาไม่เสียหาย: แถวยังติดธงค้างส่ง รอบหน้าส่งซ้ำ เซิร์ฟเวอร์ upsert ด้วยกุญแจเดิม
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), API_TIMEOUT_MS);
      try { return await apiCall(action, body, ctl.signal); }
      catch (err) {
        if (ctl.signal.aborted) throw new Error(`เซิร์ฟเวอร์ไม่ตอบภายใน ${API_TIMEOUT_MS / 1000} วินาที — เน็ตช้าหรือค้าง`);
        throw err;
      } finally { clearTimeout(timer); }
    }
    async function apiCall(action, body, signal) {
      const res = await fetch(sync.url, {
        method: 'POST', redirect: 'follow', signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: sync.token, device: device.value, ...body })
      });
      /**
       * "HTTP 404" ลอย ๆ ไม่บอกอะไรกับใครเลย
       *
       * ของจริงเจอมาแล้ว — URL กับ deployment ถูกทุกอย่าง แต่มีอักขระที่มองไม่เห็น
       * ติดมาตอนก๊อป Google เลยตอบ 404 ซึ่งหน้าตาเหมือน "URL ผิด" ทุกประการ
       * ข้อความจึงต้องบอกว่าให้ไปดูอะไรต่อ ไม่ใช่บอกแค่ว่าพัง
       */
      if (!res.ok) {
        const hint = res.status === 404
          ? ' — Google หา deployment นี้ไม่เจอ · ลองลบ URL ในช่องให้เกลี้ยงแล้ววางใหม่ '
            + 'เพราะอักขระที่มองไม่เห็นติดมาตอนก๊อปทำให้เป็นแบบนี้ได้ '
            + 'ถ้ายังไม่หาย ให้ไป Deploy → Manage deployments แล้วก๊อป URL ที่ลงท้าย /exec มาใหม่'
          : (res.status === 401 || res.status === 403)
          ? ' — ตอน Deploy ต้องตั้ง Who has access เป็น Anyone'
          : '';
        throw new Error('HTTP ' + res.status + hint);
      }
      const d = await res.json();
      if (!d.ok) throw new Error(d.error || 'เซิร์ฟเวอร์ตอบกลับผิดพลาด');
      return d;
    }

    async function testConnection() {
      sync.state = 'busy'; sync.error = ''; sync.msg = '';
      try {
        const d = await api('ping');
        sync.state = 'ok';
        sync.msg = `ต่อได้ · ${d.spreadsheet} · `
                 + Object.entries(d.counts || {}).map(([k, v]) => `${k} ${v}`).join(' · ');
      } catch (err) { sync.state = 'error'; sync.error = err.message; }
    }

    /**
     * ตารางในเครื่องกับกล่องข้อมูลของมัน — ชื่อชีตอยู่ใน TABLES แล้ว
     *
     * ⚠️ เพิ่มตารางใน TABLES เมื่อไหร่ ต้องมาเพิ่มที่นี่ด้วยเสมอ
     * ลืม entities มารอบหนึ่งแล้ว ซิงค์วิ่งไปหกตารางแล้วพังที่ตารางที่เจ็ด
     * ด้วยข้อความที่ไม่บอกว่าตารางไหน — ตอนนี้ missingTables() จะฟ้องตั้งแต่เปิดโปรแกรม
     */
    const LIST_OF = { entries, materials, bom, pos, kits, shorts, entities, weeks: poWeeks };
    const listOf = t => {
      const l = LIST_OF[t];
      if (!l) throw new Error(`ตาราง ${t} ยังไม่ได้ต่อสายกับข้อมูลในเครื่อง — เป็นบั๊กของโปรแกรม ไม่ใช่การตั้งค่า`);
      return l;
    };

    // ตรวจตั้งแต่เปิดโปรแกรม ไม่ต้องรอให้คนกดซิงค์แล้วเจอ error ที่อ่านไม่รู้เรื่อง
    const wiringGap = missingTables(LIST_OF);
    if (wiringGap.length) console.error('ตารางที่ประกาศไว้แต่ยังไม่ได้ต่อสาย:', wiringGap);

    /**
     * ตัวนับ "รายการที่ยังไม่ได้ซิงค์" — อ่านจาก LIST_OF ตัวเดียวกับที่ซิงค์ใช้จริง
     *
     * ⚠️ ของเดิมเขียนรายชื่อตารางซ้ำไว้อีกที่ และเขียนไว้แค่ entries/materials/bom
     *    ตัวนับจึงตาบอดกับ pos · kits · shorts · entities มาตลอด
     *    ของขาดที่พนักงานติ๊กไว้ค้างอยู่ได้โดยหน้าจอขึ้น 0 และหน้าซิงค์ก็โชว์ 0 ตามไปด้วย
     *
     *    ย้ายมาอยู่ตรงนี้เพื่อให้ derive จาก LIST_OF ได้ตรง ๆ — จะได้ไม่มีรายชื่อตารางชุดที่สอง
     *    ให้ใครลืมอัปเดตอีก และ missingTables() ข้างบนก็กลายเป็นด่านของตัวนับนี้ไปด้วยเลย
     */
    const syncStore = computed(() =>
      Object.fromEntries(Object.entries(LIST_OF).map(([t, l]) => [t, l.value])));
    const pending = computed(() => syncPlan(syncStore.value));
    /** ป้ายสถานะซิงค์บนหัวจอ (ตรรกะอยู่ที่ core/sync.js) · กด = ซิงค์ทันที · ยังไม่ตั้งค่า = พาไปหน้าตั้งค่า */
    const badge = computed(() => syncBadge(
      { url: sync.url, state: sync.state, error: sync.error, pending: pending.value.total, lastOkAt: sync.lastOkAt },
      { time: localTime, date: localDate, today: todayLocal() }));
    function onBadge() { if (!sync.url) tab.value = 'sync'; else syncNow(false); }

    /* only = ซิงค์เฉพาะตารางเหล่านี้ (ส่งหลังบันทึก · ดึงตามคำตอบของ changes) · ว่าง = ซิงค์เต็ม
     * stamps = เวลาที่จดจากคำตอบของ changes — ดึงตารางนั้นสำเร็จแล้วจำไว้ใน seen (ดู askPlan ใน core/sync.js) */
    async function syncNow(silent = false, only = null, stamps = {}) {
      if (!sync.url) return;
      if (syncing) { again = true; return; }
      syncing = true; sync.state = 'busy'; sync.error = ''; sync.needDeploy = false;
      if (!only) lastFullAt = Date.now();
      let up = 0, down = 0;
      try {
        for (const t of only || Object.keys(TABLES)) {
          const key = TABLES[t].key;
          const list = listOf(t);
          let mark = stamps[TABLES[t].sheet] || '';

          // ── ส่งขึ้นก่อน ──
          // ส่งก่อนดึงเสมอ เพื่อให้ของที่เครื่องนี้เพิ่งคีย์ไปถึงเซิร์ฟเวอร์
          // ก่อนที่จะเอาของฝั่งโน้นมาทับ
          const waiting = dirtyRows(list.value);
          for (const part of chunk(waiting, 300)) {
            sync.msg = `กำลังส่ง ${TABLES[t].label} ${up + part.length}/${waiting.length}...`;
            const sent = part.map(toWire);
            const sentJson = sent.map(r => JSON.stringify(r));
            const res = await api('pushTable', { table: TABLES[t].sheet, rows: sent });
            // เอาเวลาของเซิร์ฟเวอร์มาใช้ ไม่ใช่เวลาเครื่อง — ดูเหตุผลใน core/sync.js
            // แถวที่ถูกแก้ระหว่างรอเซิร์ฟเวอร์ คงธงไว้ ห้ามเขียนสำเนาตอนส่งทับ (settlePushed)
            const { done } = settlePushed(list.value, part, sentJson, res.serverTime, key);
            if (res.changedAt) mark = res.changedAt;
            if (done.length) await db.put(t, done.map(plain), { synced: true });
            up += part.length;
          }

          // ── แล้วค่อยดึงลง ──
          sync.msg = `กำลังดึง ${TABLES[t].label}...`;
          const d = await api('pullTable', { table: TABLES[t].sheet, since: sync.since[t] || '' });
          const m = mergeIncoming(list.value, d.rows || [], key, { stickyVoid: t === 'entries' });
          if (m.added.length) {
            await db.put(t, m.added.map(plain), { synced: true });
            list.value.push(...m.added);
          }
          for (const r of m.updated) {
            const i = list.value.findIndex(x => String(x[key]) === String(r[key]));
            if (i >= 0) list.value.splice(i, 1, r);
          }
          if (m.updated.length) await db.put(t, m.updated.map(plain), { synced: true });
          sync.since[t] = d.serverTime;
          if (mark) seen[TABLES[t].sheet] = mark;   // ⚠️ หลังดึงสำเร็จเท่านั้น
          down += m.changed;
        }
        // แถวที่เพิ่งดึงลงมาอาจมาจากเครื่องที่ยังไม่รู้เรื่องการย้าย ต้องย้ายให้ด้วย
        if (down) await runMoves();
        sync.lastOkAt = new Date().toISOString();
        sync.state = 'ok';
        fails = 0;
        sync.msg = `ส่งขึ้น ${up} · รับมา ${down}`;
        saveSyncCfg();
        if (!silent) flash(`ซิงค์แล้ว · ส่งขึ้น ${up} · รับมา ${down}`);
      } catch (err) {
        sync.state = 'error';
        sync.error = err.message;
        sync.msg = '';
        fails++; failedAt = Date.now();
        // เซิร์ฟเวอร์ยังเป็นสคริปต์รุ่นเก่า ต้องบอกให้ชัดว่าให้ไปกดอะไร
        // ไม่ใช่ปล่อยให้เห็นข้อความดิบแล้วเดาเอาเองว่าพังตรงไหน
        if (looksLikeOldScript(err.message)) sync.needDeploy = true;
        if (!silent) flash('ซิงค์ไม่สำเร็จ: ' + err.message, true);
      } finally {
        syncing = false;
        // บันทึกระหว่างซิงค์ = ต่อรอบทันที ไม่รอรอบถัดไป
        // จบรอบดี ๆ แล้วยังมีของค้าง = บันทึกระหว่างทางที่ watch อาจไม่เห็น
        // (push จบ 1→0 กับบันทึกใหม่ 0→1 ตกใน flush เดียวกันของ Vue = ค่าไม่เปลี่ยน watch ไม่ยิง) → ส่งในไม่กี่วินาทีเหมือนบันทึกปกติ
        if (!againNow() && sync.state === 'ok' && pending.value.total) {
          clearTimeout(pushTimer);
          pushTimer = setTimeout(syncTickNow, PUSH_DELAY_MS);
        }
      }
    }
    function againNow() { if (!again) return false; again = false; setTimeout(syncTickNow, 0); return true; }

    /**
     * ส่งขึ้นใหม่ทั้งหมด — ติดธงทุกแถวว่ายังไม่ได้ส่ง แล้วซิงค์
     *
     * มีไว้สำหรับกรณีที่ธงหายไปโดยที่ข้อมูลยังอยู่ เช่น
     *   ตารางเพิ่งถูกเพิ่มเข้าระบบซิงค์ทีหลัง แถวเก่าจึงไม่เคยมีธงมาก่อน
     *   หรือเคยกดล้างข้อมูลบนเซิร์ฟเวอร์แล้วอยากอัปใหม่จากเครื่องนี้
     * ไม่มีอะไรถูกลบ ฝั่งเซิร์ฟเวอร์ upsert ทับของเดิมด้วยกุญแจเดียวกัน
     */
    async function pushAll() {
      if (!confirm(['จะส่งข้อมูลทั้งหมดในเครื่องนี้ขึ้นเซิร์ฟเวอร์อีกครั้ง',
                    'ของบนเซิร์ฟเวอร์ที่มีกุญแจเดียวกันจะถูกทับด้วยของในเครื่องนี้',
                    '', 'ทำต่อไหม'].join('\n'))) return;
      for (const t of Object.keys(TABLES)) {
        const list = listOf(t).value;
        for (const r of list) r.dirty = true;
        if (list.length) await db.put(t, list.map(plain));
      }
      await syncNow(false);
    }

    /** ดึงใหม่ทั้งหมดตั้งแต่ต้น — ใช้ตอนสงสัยว่าเครื่องนี้ตกอะไรไป */
    async function resync() {
      if (!confirm('จะดึงข้อมูลใหม่ทั้งหมดจากเซิร์ฟเวอร์\n'
        + 'ของที่ยังไม่ได้ส่งขึ้นจะไม่ถูกทับ และไม่มีอะไรถูกลบ\n\nทำต่อไหม')) return;
      // ซิงค์เบื้องหลังวิ่งอยู่ = รอให้จบก่อน ไม่งั้นตารางที่กำลังดึงจะเขียน since ทับค่าที่เพิ่งล้าง แล้วไม่ถูกดึงใหม่
      // รอไม่เกิน 30 วินาที — api() ไม่มี timeout ถ้าเน็ตค้างแบบไม่ตัดสาย จะได้ไม่รอเงียบไม่รู้จบ
      const until = Date.now() + 30000;
      while ((syncing || asking) && Date.now() < until) await new Promise(r => setTimeout(r, 200));
      if (syncing || asking) {
        flash('ซิงค์ที่วิ่งอยู่ยังไม่จบ (เน็ตอาจช้า) · ยังไม่ได้ดึงใหม่ · รอสักครู่แล้วกดอีกครั้ง', true);
        return;
      }
      sync.since = {};
      for (const k of Object.keys(seen)) delete seen[k];   // ไม่งั้น askPlan ข้ามตารางที่เคยดึงไปแล้ว
      await syncNow(false);
    }

    // ซิงค์อัตโนมัติเมื่อว่าง — เน็ตโรงงานหลุดบ่อย จึงต้องลองใหม่เรื่อย ๆ เอง
    // ไม่ใช่รอให้พนักงานนึกได้ว่าต้องกดปุ่ม
    // ⚠️ ตัดสินว่ารอบนี้ทำอะไรอยู่ที่ syncTick (core/sync.js) · ที่นี่แค่ต่อสาย
    async function syncTickNow() {
      if (!sync.auto || !sync.url) return;
      const now = Date.now();
      const what = syncTick({ now, lastFullAt, pending: pending.value.total, hidden: document.hidden,
                              canAsk: now >= askOffUntil, failed: sync.state === 'error', busy: syncing || asking,
                              failedAt, fails });
      if (what === 'again') { again = true; return; }
      if (what === 'full') return syncNow(true);
      if (what === 'push') return syncNow(true, dirtyTables(syncStore.value));
      if (what !== 'ask') return;
      asking = true;
      let res = null;
      try { res = await api('changes', { since: sinceBySheet(sync.since) }); }
      catch (err) {
        // สคริปต์รุ่นเก่ายังไม่มี changes = กลับไปซิงค์เต็มทุก 2 นาที แล้วลองถามใหม่ใน 10 นาที
        if (looksLikeOldScript(err.message)) askOffUntil = Date.now() + 10 * 60000;
        // เน็ตหลุด / ตั้งค่าผิด = ถือว่ารอบนี้พัง ป้ายแดงทันที · syncTick เว้นระยะลองใหม่ 20 → 40 → 80 → 120 วิ (ไม่ถามถี่ ป้ายไม่กะพริบ)
        // ไม่งั้นเครื่องที่ไม่ได้คีย์อะไรจะเขียวค้างได้ถึง 10 นาทีทั้งที่ติดต่อเซิร์ฟเวอร์ไม่ได้
        else { sync.state = 'error'; sync.error = err.message; fails++; failedAt = Date.now(); }
      } finally { asking = false; }
      const ts = res ? askPlan(res, seen) : [];
      if (ts.length) return syncNow(true, ts, res.stamps || {});
      againNow();
      if (!res) return;
      // ไม่มีอะไรค้างส่ง และไม่มีตารางไหนเปลี่ยน = ข้อมูลในเครื่องเป็นปัจจุบัน · ถามได้แล้ว = หายพัง (ของที่ค้างจากรอบที่พัง changes บอกมาเอง)
      if (!pending.value.total && !syncing) {
        sync.state = 'ok'; sync.error = ''; fails = 0;
        sync.lastOkAt = new Date().toISOString();
      }
    }
    setInterval(syncTickNow, ASK_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncTickNow(); });
    // บันทึกแล้ว (ของค้างส่งเพิ่ม) = ส่งภายในไม่กี่วินาที · รวมการบันทึกติด ๆ กันเป็นรอบเดียว
    watch(() => pending.value.total, (n, o) => {
      if (!(n > o)) return;
      clearTimeout(pushTimer);
      pushTimer = setTimeout(syncTickNow, PUSH_DELAY_MS);
    });
    window.addEventListener('online', () => { if (sync.auto && sync.url) syncNow(true); });

    // ── ตรวจเวอร์ชัน ───────────────────────────────────────────────
    // เครื่องที่ cache ไฟล์เก่าค้างไว้ทำให้แก้บั๊กแล้วผู้ใช้ยังเจอปัญหาเดิม
    // และคนแจ้งซ้ำเรื่องที่แก้ไปแล้ว โดยไม่มีใครรู้ว่าคนละเวอร์ชันกันอยู่
    //
    // ⚠️ v2 ต่างจาก v1 ตรงที่เป็นหลายไฟล์ ไม่ใช่ไฟล์เดียว
    // v1 โหลด index.html ใหม่ก็ได้โค้ดใหม่ทั้งก้อน แต่ v2 มี ES module อีกสิบกว่าไฟล์
    // ที่เบราว์เซอร์ cache แยกกัน — โหลด index.html ใหม่แล้วยังหยิบ app.js เก่ามาใช้ได้สบาย
    // ผลคือดูเหมือนอัปเดตแล้วแต่บั๊กยังอยู่ ซึ่งแย่กว่าไม่มีปุ่มอัปเดตเลย
    const newVersion = ref('');
    const verBusy = ref(false);

    // เครื่องที่เปิดแท็บค้างไว้ทั้งวันต้องรู้เองว่ามีของใหม่ ไม่ใช่รอให้พนักงานกด
    // แต่ตรวจถี่ = ยิงเน็ตบ่อย เน็ตโรงงานไม่ไหว จึงตรวจห่าง ๆ เท่านั้น
    const UPDATE_EVERY = 30 * 60 * 1000;   // ระยะห่างขั้นต่ำระหว่างการตรวจสองครั้ง
    const UPDATE_TICK  =  5 * 60 * 1000;   // จังหวะเดินมาดูว่าถึงเวลาหรือยัง — ไม่ยิงเน็ต
    let lastCheck = 0;

    /**
     * ดึง index.html แบบข้าม cache แล้วเทียบเวอร์ชันกับที่รันอยู่
     * regex จับ meta ตัวแรกซึ่งอยู่ใน head ก่อนสคริปต์เสมอ จึงไม่ไปจับตัวเอง
     */
    async function checkUpdate(silent = true) {
      lastCheck = Date.now();
      try {
        const res = await fetch('index.html?v=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const onServer = versionFromHtml(await res.text());
        if (!onServer) throw new Error('ไม่พบเวอร์ชันในไฟล์บนเซิร์ฟเวอร์');
        if (isStale(APP_VERSION, onServer)) {
          newVersion.value = onServer;
          if (!silent) flash(`มีเวอร์ชันใหม่ ${onServer} — กดปุ่มด้านบนเพื่อโหลดใหม่`, true);
        } else {
          newVersion.value = '';
          if (!silent) flash(`ใช้เวอร์ชันล่าสุดอยู่แล้ว · ${APP_VERSION}`);
        }
      } catch (err) {
        // ออฟไลน์อยู่ก็แค่ตรวจไม่ได้ ห้ามทำให้แอปใช้งานไม่ได้
        if (!silent) flash('ตรวจอัปเดตไม่ได้ — อาจไม่มีอินเทอร์เน็ต', true);
      }
    }

    /** ตรวจซ้ำเงียบ ๆ เมื่อถึงเวลาเท่านั้น — แท็บที่ถูกซ่อนอยู่ไม่ต้องตรวจ */
    function checkUpdateIfDue() {
      if (document.hidden) return;
      if (Date.now() - lastCheck < UPDATE_EVERY) return;
      checkUpdate(true);
    }

    /** ทิ้ง cache ของทุกไฟล์ที่แอปนี้โหลดมา แล้วค่อยโหลดใหม่ — ตรรกะเลือกไฟล์อยู่ใน core/version.js */
    async function reloadApp() {
      verBusy.value = true;
      try {
        const here = new URL('.', location.href).href;
        const files = filesToBust(
          performance.getEntriesByType('resource').map(e => e.name), here);
        // ยิงพร้อมกันได้ ไม่ต้องรอทีละไฟล์ และถ้าตัวไหนพลาดก็ไม่ควรขวางการโหลดใหม่
        await Promise.allSettled(files.map(f => fetch(f, { cache: 'reload' })));
      } catch (err) { /* ไม่มีเน็ตก็ลองโหลดไปเลย ดีกว่าค้างอยู่กับของเก่า */ }
      location.reload();
    }

    // ตรวจครั้งแรกหลังเปิดโปรแกรมสักพัก ไม่แย่งเน็ตกับตอนโหลดข้อมูลตั้งต้น
    setTimeout(() => checkUpdate(true), 3000);
    setInterval(checkUpdateIfDue, UPDATE_TICK);
    document.addEventListener('visibilitychange', checkUpdateIfDue);
    window.addEventListener('online', () => checkUpdate(true));

    // ── ออกไฟล์ Bin Card ───────────────────────────────────────────
    // ไฟล์ที่ออกไปมีคนรับต่อ ฟอร์มจึงต้องเหมือน v1 ทุกช่อง — ดู export/bincard.js
    const expBusy = ref(false);
    const expMsg = ref('');
    const store = ref('');

    /**
     * โหลดไลบรารีตอนกดออกไฟล์เท่านั้น
     * ExcelJS กับ JSZip หนักรวมเกือบ 1 MB ถ้าโหลดตั้งแต่เปิดโปรแกรม
     * เครื่องในโรงงานจะรอทุกเช้า ทั้งที่บางวันไม่มีใครกดออกไฟล์เลยสักครั้ง
     */
    function loadLib(src, globalName) {
      if (globalThis[globalName]) return Promise.resolve();
      return new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = () => globalThis[globalName] ? res()
          : rej(new Error(`โหลด ${src} แล้วแต่ไม่เจอ ${globalName}`));
        s.onerror = () => rej(new Error(`โหลด ${src} ไม่สำเร็จ — ไฟล์อยู่ในเครื่องไม่ได้ใช้เน็ต `
                                      + 'ลองรีเฟรชหน้า ถ้ายังไม่ได้แปลว่าไฟล์ในโฟลเดอร์ lib หาย'));
        document.head.appendChild(s);
      });
    }

    const saveBlob = (blob, name) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };

    const cardInfo = code => {
      const m = matOf(code) || {};
      // store location ผูกกับนิติบุคคล ถ้ายังไม่ได้ตั้งค่อยตกมาที่ค่ารวมของเครื่อง
      return { code, description: m.description || '', unit: m.unit || '',
               store: (entInfo.value && entInfo.value.store_location) || store.value,
               entity: entity.value };
    };

    /** ออกการ์ดใบเดียวจากหน้าที่เปิดดูอยู่ */
    async function exportOneCard() {
      if (!card.value.length) { flash('รหัสนี้ยังไม่มีรายการเคลื่อนไหว', true); return; }
      expBusy.value = true;
      try {
        await loadLib('lib/exceljs.min.js', 'ExcelJS');
        const info = { ...cardInfo(cardCode.value), soTotal: cardSOTotal.value };
        // card เรียงใหม่สุดขึ้นก่อนเพื่อดูบนจอ แต่เอกสารต้องเรียงเก่าไปใหม่
        const rows = toCardLines([...card.value].reverse(), info.unit);
        const wb = new ExcelJS.Workbook();
        wb.creator = 'ระบบ Bin Card';
        const nm = sheetNameFor(cardCode.value);
        wb.addWorksheet(nm);
        const bad = writeBinCard(wb.getWorksheet(nm), info, rows);
        const buf = await wb.xlsx.writeBuffer();
        saveBlob(new Blob([buf], { type: 'application/octet-stream' }),
                 `BinCard_${cardCode.value}_${todayLocal()}.xlsx`);
        flash(bad ? `เซฟการ์ดแล้ว แต่มี ${bad} รายการที่โปรแกรมรุ่นนี้ไม่รู้จัก — ยอดในไฟล์ไม่ถูกต้อง โหลดโปรแกรมใหม่แล้วออกใหม่`
                  : 'เซฟการ์ดเรียบร้อย', !!bad);
      } catch (err) { flash('ออกไฟล์ไม่สำเร็จ: ' + err.message, true); }
      finally { expBusy.value = false; }
    }

    /** รหัสที่มีรายการเคลื่อนไหว แยกตามหมวด — ใช้บอกล่วงหน้าว่าจะได้กี่ไฟล์กี่การ์ด */
    const cardPlan = computed(() => {
      const byCat = new Map();
      let cards = 0, lines = 0;
      if (!entity.value) return { cards, lines, byCat };
      const seen = new Map();
      for (const e of entries.value) {
        if (e.entity !== entity.value || !alive(e)) continue;
        const c = normCode(e.material_code);
        seen.set(c, (seen.get(c) || 0) + 1);
      }
      for (const [c, n] of seen) {
        const cat = safeFileName((matOf(c) || {}).category || 'OTHER');
        if (!byCat.has(cat)) byCat.set(cat, []);
        byCat.get(cat).push(c);
        cards++; lines += n;
      }
      for (const list of byCat.values()) list.sort();
      return { cards, lines, byCat };
    });

    /** ออกการ์ดทุกรหัส — หนึ่งหมวดหนึ่งไฟล์ รวมเป็นซิปเดียว เหมือน v1 */
    async function exportAllCards() {
      const plan = cardPlan.value;
      if (!plan.cards) { flash('ยังไม่มีรายการเคลื่อนไหวให้ออกการ์ด', true); return; }
      expBusy.value = true;
      expMsg.value = 'กำลังโหลดตัวเขียนไฟล์...';
      try {
        await loadLib('lib/exceljs.min.js', 'ExcelJS');
        await loadLib('lib/jszip.min.js', 'JSZip');
        const zip = new JSZip();
        let done = 0, bad = 0;
        for (const [cat, codes] of plan.byCat) {
          const wb = new ExcelJS.Workbook();
          wb.creator = 'ระบบ Bin Card';
          for (const code of codes) {
            const info = { ...cardInfo(code), soTotal: soTotalOf(code) };
            const rows = toCardLines(withSO(cardRows(entries.value, entity.value, code)), info.unit);
            const nm = sheetNameFor(code);
            wb.addWorksheet(nm);
            bad += writeBinCard(wb.getWorksheet(nm), info, rows);
            done++;
            if (done % 20 === 0) {
              expMsg.value = `กำลังสร้าง ${done} / ${plan.cards} การ์ด...`;
              await new Promise(r => setTimeout(r, 0));   // ปล่อยให้หน้าจอขยับ
            }
          }
          zip.file(`${cat}.xlsx`, await wb.xlsx.writeBuffer());
        }
        expMsg.value = 'กำลังบีบไฟล์...';
        saveBlob(await zip.generateAsync({ type: 'blob' }),
                 `BinCard_${entity.value}_${todayLocal()}.zip`);
        expMsg.value = `เสร็จแล้ว · ${plan.cards} การ์ด · ${plan.lines} บรรทัด · ${plan.byCat.size} ไฟล์`
          + (bad ? ` · ⚠ มี ${bad} รายการที่โปรแกรมรุ่นนี้ไม่รู้จัก การ์ดที่โดนมีคำเตือนพิมพ์ไว้ — โหลดโปรแกรมใหม่แล้วออกใหม่` : '');
        flash(bad ? 'ออกไฟล์แล้ว แต่ยอดบางการ์ดไม่ถูกต้อง — ดูข้อความใต้ปุ่ม' : 'ออก Bin Card เรียบร้อย', !!bad);
      } catch (err) {
        expMsg.value = 'ผิดพลาด: ' + err.message;
        flash('ออกไฟล์ไม่สำเร็จ: ' + err.message, true);
      } finally { expBusy.value = false; }
    }

    /* พับส่วนต่าง ๆ ในหน้ายอดคงคลัง เหลือแค่หัวข้อ (เจ้าของสั่ง 11 ต.ค. 2026)
     * fold[ชื่อส่วน] = true คือพับอยู่ · ค่าตั้งต้นกางทุกส่วน · จำแยกเครื่อง (db.setMeta) ไม่ซิงค์
     * ⚠️ ส่วนที่พับยังพิมพ์ออกครบ (.fold-shut ใน @media print) — การ์ดที่พิมพ์ต้องไม่ขาดแถวเพราะมีคนพับไว้ */
    const fold = reactive({});
    function toggleFold(k) {
      fold[k] = !fold[k];
      db.setMeta('fold', { ...fold }).catch(() => {});
    }
    /* กด "ตามรอยล็อตนี้" = ตั้งใจจะดู · ส่วนตามรอยที่พับค้างไว้ต้องกางเอง ไม่งั้นกดแล้วเห็นแค่หัวข้อ (ผู้ตรวจ #134 ข้อ 1)
     * ⚠️ ทำที่ตัวกด ไม่ใช่ watch(traceOf) — กดล็อตเดิมซ้ำค่าไม่เปลี่ยน watch ไม่ยิง (ผู้ตรวจ #134 รอบ 2 ข้อ 1) */
    function openTrace(lot) {
      traceOf.value = lot;
      if (fold.trace) toggleFold('trace');
    }
    const saveStore = () => db.setMeta('store', store.value)
      .catch(err => flash('เก็บค่าไม่สำเร็จ: ' + err.message, true));

    function openCard(code) { cardCode.value = String(code); traceOf.value = ''; tab.value = 'bal'; cardPo.value = ''; cardBack.value = null; }
    function closeCard() { cardCode.value = ''; traceOf.value = ''; cardPo.value = ''; cardBack.value = null; }

    // ปุ่ม "ล้าง" ของสองหน้า — จอว่างแล้วไม่มีบรรทัดของใบไหนเหลือ จึงลืมเลข PO เดิมด้วย (#78)
    // เดิมเขียนไว้ในเทมเพลตตรง ๆ ซึ่งแตะตัวแปรที่จำเลข PO ไม่ได้
    // จำนวนสั่งของหน้าจ่ายออกต้องหายไปพร้อมใบด้วย (ผู้ตรวจรอบสองของ #81) — ไม่มีใครเติมค่านี้ให้แล้ว
    // ถ้าค้างไว้ ยอด "ตามสูตร" ของใบถัดไป (หรือของแถวที่เคยกด "ไปเบิก" จากหน้าการ์ด · ปุ่มนั้นถอดแล้ว 22 พ.ย. 2026) จะคิดจากจำนวนสั่งของใบเมื่อกี้
    function clearIn() {
      inLines.value = []; bomHint.value = ''; inShownPo = ''; inKitRows = [];
      inFile.value = ''; inFileMsg.value = '';
    }
    // ล้าง = ปิดใบนั้นทั้งใบ: เลข PO · P/N · จำนวนสั่ง ว่างด้วย (เจ้าของสั่ง 17 พ.ย. 2026)
    // เดิม (#170) ค้างเลข PO ไว้แล้วตั้งจำนวนสั่งจากใบนั้น · วันที่กับผู้เบิกยังค้างไว้ คีย์ใบต่อไปได้เลย
    // ⚠️ ปุ่มบันทึก (saveOut) ยังค้างเลข PO เหมือนเดิม — เปลี่ยนแค่ปุ่มล้าง
    function clearOut() {
      outLines.value = []; outHint.value = ''; outShownPo = '';
      outH.po = ''; outH.pn = ''; outH.order = null;
    }

    return { mrpQ, mrpFilter, mrpDone, mrpOpen, mrpShown, mrpDraw, mrpCounts, mrpHidden, mrpToggle, mrpOpenAll, mrpCloseAll,
             mrpName, mrpUnit, mrpBox, mrpTable, mrpErr, mrpNoPo, mrpSetDate, mrpGoSettled, mrpBack, mrpGoBack, mrpLineLabel, mrpNum, bpDiffLabel, MRP_SEG, MRP_FRESH_DAYS, OVER_MIN, FRAC_TOL,
             planShip, planPull, planAtText, poDateOf, mrpSetWeek,
             APP_VERSION, TABS, GROUPS, openGroup, CATEGORIES, SHOW_MAX, STATUS,
             ready, bootMsg, bootError, tab, entity, catOf, matOf,
             materials, entries, bom, q, fCat, fState, edit, toast,
             activeCount, needReview, shown, codeCheck, dupOf,
             startAdd, startEdit, saveEdit, approve,
             bomDocs, bomPlan, bomBusy, dragOver, bomSum, bomPns, missingPack,
             bomUnknownCodes, bomUnconfirmed, onDropBom, onPickBom, applyBom,
             regPlan, regDraft, regBusy, regTake, openRegPlan, applyRegPlan,
             inc, incBusy, incDrag, incPick, incOpen, incPicked, incPickedLines,
             incFlagsOf, onDropInc, onPickInc, incPickAll, applyIncome,
             incRegUsed, incRegAll, applyIncomeRegistry,
             bomPn, bomEdit, bomBy, bomRowsOfPn, openBomPn, startBomRow, onBomCode, bomVer, bomVers, bomVerSel, bomLatest, bomVerDiff, bomDiffOf, bomPosOf, bomPosTip, bomVerNow, bomVerSaved,
             nb, nbLine, openNewBom, nbLoadCurrent, nbFill, nbNext, nbPlan, nbSave, nbHasCur,
             nbSug, nbSugList, nbTyping, nbMove, nbChoose, nbBlur, bomLive, nbMats, nbRemove, nbInHouse,
             saveBomRow, deleteBomRow, bomManualHit,
             counts, cs, csBusy, csNew, csRefText, csRef, countHistory, csPreview,
             csRows, csFilled, csPlanRows, ci, ciOpen, ciFile, ciAt, ciPlan, ciErr, ciNoMatch, ciTicked, ciTickAll, ciApply, localDateTime, todayLocal, csSum,
             startCount, saveCount, postCountNow, printSheet,
             pick, pickQ, pickResults, openPick, choosePick, pickInput, poPickInput,
             inH, inLines, bomHint, onInFile, inFile, inBusy, inManual, toggleLineArrived, inFileMsg, inFileTone, inPos,
             notice, noticeBox, noticeScroll, openNotice, closeNotice, noticeCanClose,
             lg, lgRows, lgShown, lgToday, lgExport, LG_MAX,
             fx, fxRows, fxDraw, fxOther, fxDraft, fxReady, saveExpiry,
             inPoSum, inTogglePo, inAllPo, bomPnCodes, inReady, inNoExp,
             addInLine, expandBom, pickPo, fillLine, fillInLine, saveIn, addFromLine,
             poPick, poPickQ, poPickResults, openPoPick, choosePo,
             outH, outLines, outHint, addOutLine, fillOutLine, expandOut, pickOutPo, clearIn, clearOut,
             outBalOf, outAfterOf, outIssuedOf, outLeftOf, outSuggestOf, useSuggested,
             outReady, outOver, saveOut, addFromOutLine, addUnknownMat,
             balQ, balZero, balShown, balSum, balView, bpClosed, bpOpen, bpCode, bpLine, bpFull, bpKey, flip, bpOpenAll, bpCloseAll, bpShown, bpDraw, bpMoves, bpFocus, bpLinesOf, bpLineTotal, bpFrac, bpFq, bpFqRow, bpFqFloor, bpFracOpen, bpFracClean, bpIss, bpIssOpen, bpIssRow, bpIssChk, bpIssSave, ciIss, ciIssOpen, ciIssPos, ciIssGroups, ciFold, ciIssTotal, ciIssRow, ciIssLine, ciBomLeft, ciIssChk, ciIssSave, bpFix, bpFixOpen, bpFixRow, bpFixList, bpFixRows, bpFixSrc, bpFixChk, bpFixWhy, bpFixSave, fracTolAt, oddRows,
             cardCode, cardMat, cardBal, card, cardLots, cardVoided, traceOf, trace,
             openCard, closeCard,
             expBusy, expMsg, store, saveStore, fold, toggleFold, openTrace, cardPlan, exportOneCard, exportAllCards, localDate, localTime, badge, onBadge,
             homeTasks, homeAlerts, strangeKinds, homeIn, homeOut, homeToday,
             sync, pending, wiringGap, urlNote, onSyncUrl, saveSyncCfg, testConnection, syncNow, resync, pushAll, TABLES,
             newVersion, verBusy, checkUpdate, reloadApp,
             shareLink, copyShareLink, fromLink, linkCopied,
             entities, entEdit, entCodes, entInfo, entMissing, entCounts,
             switchEntity, startEnt, saveEnt, addMissingEnt,
             entMoves, entMoveOpen, entMove, entMoveFroms, entMovePv, entClosed, MOVE_LABEL, doMove,
             wkH, wkLines, wkTotals, wkMixed, wkAdd, wkFill, wkPo, wkUseIssued, wkClear,
             onWkFile, wkBusy, wkMsg, wkTone, wkOver, wkNoExp, wkSeen, wkSkip, wkDone, wkSaving, inSaving,
             wkBomOf, wkPctOf, wkCheck, saveWeekly,
             pos, kits, shorts, imp, impBusy, impDrag, impChem, KIND_LABEL, onDropImp, onPickImp,
             applyImp, openShorts, poToday, poQ, poRows, poDraw, kitCountByPo,
             posVisible, poHidden, poUnknownOwner, poOffRegistry, poOwnerOfRow, kitsVisible,
      fsSearch, fsSeg, fsBy, saveFsBy, fsGot, fsNoEntity, fsAll, fsRows,
      fsNew, fsBlocked, fsCheck, fsWhy, fsWhyId, fsWhyPos, fsWhyFlip, fsPn, fsStart, cardPoSO, cardSOTotal, isStarting,
      fsAssign, fsClose, fsDate, fsReopen,
      foSearch, foSeg, foCalc, foNew, foBlocked, foRows, foAll, fsStopHit, foStopHit,
      FOLLOW_SEG, isStopSeg, fsCounts, foCounts, fsGroups, foGroups, fsDraw, foDraw, fsFold, foFold, foldFlip, foldAll, followNote, stopWhy, stopEvidence, overSetEv, foStopEv, slog, slogOpen, slogBom, slogRows, SLOG_ACT, SLOG_SIGN, SLOG_ROW,
      foDrops, foDropOnly, foRealOf, foSplitOf, foCalcRowOf, dfx, dfxDrop, dfxCauses, dfxOpen, dfxSave, rtDrop, DROP_NEW_NOTE, dropToOf,
      ocDate, ocMatch,
      mf, mfBusy, mfMsg, onMfFile, mfApply,
      fbSearch, fbShowDone, fbNew, fbAll, fbRows, prices, priceBusy, priceSet, fbPrice, fbSum, fbPickSum, bahtTxt, unitPriceTxt, onPriceFile, fbOrphans, fbStart, unitOf, fbReq, fbReqBusy, fbDeptList, fbReqPicked, fbReqAll, fbReqMissing, fbReqSubmit, fbVoid, fbGot, fbDate, fbClose, fbReopen,
      cardPool, cdFix, cdFixOpen, cdFixSrc, cdFixLine, cdFixChk, cdFixWhy, cdFixSave,
      fsVoid, fsSkip, fsStopped, fsStopShown, remainOf, fsPartial, foPartial, fsRestart, foSkip, foStopped, foStopShown, foRestart, foStart, foVoid, foReopen, foDoubleBad, foDoubleOk, foDoubleOkShow, chk, chkOpen, chkCalc, chkGroup, chkMoves, chkOpenRows, chkStep, chkOver, chkOk, chkEx, chkFixOf, chkKeepOf, chkTrim, chkTrimRow, foFixOf, trail, trailBack, chkGoCard, chkVoid, dupLists, dupSkip, dupShow, dupPicked, dupShown, dupVoid, foDouble, starting, rt, openReturn, rtReasons, rtRemain, rtBook, rtGoStock, rtBack, rtBackGo, rtShorts, rtList, rtPcOf, rtCap, rtDone, rtPickSum, rtQty, rtProblem, rtReady,
      rtWarn, saveReturnPop,
             MISC, KINDS, mk, mkDef, mkReasons, mkMat, mkUnit, mkBook, mkLots,
             mkDelta, mkAfter, mkReady, onMkCode, onMkPo, saveMisc, fbm, fbmHead, fbmRows, fbmPlan, onFbmPo, fbmSave,
             fbmBusy, fxSug, fxMats, fxSugList, fxAdd, fxTyping, fxMove, fxChoose, fxBlur, fxRemove,
             fbPick, fbDoc, fbPicked, fbDocGroups, fbCanPick, fbIssue, fbReissue,
             scrapPos, poUnknown, checked,
             cardPo, cardBack, cardPoRun, cardNegIds, cardShown, ciNegOpen, cardBackGo,
             rvFix, rvFixOpen, rvFixRow, rvFixSrc, rvFixPair, rvFixShorts, rvFixChk, rvFixWhy, rvFixSave,
             moveTagOf, requesterOf,
             voidBox, askVoid, doVoid, voidAfterAdjust, voidTwins, voidPairs, voidStories, reasonLabel, noteCell, isFracAdj };
  }
}).mount('#app');
