/* ==========================================================================
   মেসের হিসাব V2 — Public Read-Only Frontend Application (MySQL Powered)
   Exact 1:1 FinancialCalculator.kt HALF_UP Logic + BREAKFAST/LUNCH/DINNER
   ========================================================================== */

(() => {
  "use strict";

  const API_DATA_ENDPOINT = "api/get-data.php";
  const CACHE_VERSION_FILE = "cache-version.json";
  const BENGALI_DAYS = ["রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার", "শনিবার"];
  const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const state = {
    backup: null,
    activeTab: "home",
    activeSubtab: "market",
    selectedPeriodId: null,
    currencySymbol: "₹",
    memberSearch: "",
    expenseSearch: "",
    expenseMemberFilter: "all",
    isLoading: false,
    cacheVersion: null,
    serverUpdatedAt: null,
    lastLoadedAt: null,
  };

  const dom = {
    headerWelcome: document.getElementById("headerWelcome"),
    currentMonthLabel: document.getElementById("currentMonthLabel"),
    currentDateLabel: document.getElementById("currentDateLabel"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    refreshDataBtn: document.getElementById("refreshDataBtn"),
    retryLoadBtn: document.getElementById("retryLoadBtn"),
    infoRefreshBtn: document.getElementById("infoRefreshBtn"),
    railLastSync: document.getElementById("railLastSync"),
    statusBarContainer: document.getElementById("statusBarContainer"),
    loadingView: document.getElementById("loadingView"),
    errorView: document.getElementById("errorView"),
    errorTitle: document.getElementById("errorTitle"),
    errorDetail: document.getElementById("errorDetail"),
    loadedApp: document.getElementById("loadedApp"),
    periodChips: document.getElementById("periodChips"),
    backupTimestampText: document.getElementById("backupTimestampText"),
    // Home
    dashMealRateSub: document.getElementById("dashMealRateSub"),
    dashMealRateValue: document.getElementById("dashMealRateValue"),
    dashboardSummaryGrid: document.getElementById("dashboardSummaryGrid"),
    teamActiveCountLabel: document.getElementById("teamActiveCountLabel"),
    memberSearchWrap: document.getElementById("memberSearchWrap"),
    memberSearchInput: document.getElementById("memberSearchInput"),
    teamMembersList: document.getElementById("teamMembersList"),
    homePeriodCards: document.getElementById("homePeriodCards"),
    openDepositsFromHomeBtn: document.getElementById("openDepositsFromHomeBtn"),
    // Expenses & Meals
    expTotalExpense: document.getElementById("expTotalExpense"),
    expTotalMeals: document.getElementById("expTotalMeals"),
    expMealRate: document.getElementById("expMealRate"),
    openDepositsFromExpBtn: document.getElementById("openDepositsFromExpBtn"),
    subtabMarketBtn: document.getElementById("subtabMarketBtn"),
    subtabMealsBtn: document.getElementById("subtabMealsBtn"),
    subtabMarketCount: document.getElementById("subtabMarketCount"),
    subtabMealsCount: document.getElementById("subtabMealsCount"),
    subpanelMarket: document.getElementById("subpanel-market"),
    subpanelDailyMeals: document.getElementById("subpanel-daily-meals"),
    expenseSearchInput: document.getElementById("expenseSearchInput"),
    expenseMemberFilter: document.getElementById("expenseMemberFilter"),
    groupedExpensesList: document.getElementById("groupedExpensesList"),
    memberMealBreakdownStrip: document.getElementById("memberMealBreakdownStrip"),
    groupedMealsList: document.getElementById("groupedMealsList"),
    // Meal Bill
    billPeriodLabel: document.getElementById("billPeriodLabel"),
    billMembersCount: document.getElementById("billMembersCount"),
    billTotalMeals: document.getElementById("billTotalMeals"),
    billTotalExpense: document.getElementById("billTotalExpense"),
    billMealRate: document.getElementById("billMealRate"),
    billTableBody: document.getElementById("billTableBody"),
    billTableFoot: document.getElementById("billTableFoot"),
    billFooterSummary: document.getElementById("billFooterSummary"),
    printBillBtn: document.getElementById("printBillBtn"),
    // Info
    infoOwnerBody: document.getElementById("infoOwnerBody"),
    infoProfileBody: document.getElementById("infoProfileBody"),
    infoBackupBody: document.getElementById("infoBackupBody"),
    infoPdfsCard: document.getElementById("infoPdfsCard"),
    infoPdfsBody: document.getElementById("infoPdfsBody"),
    openPaymentHeaderBtn: document.getElementById("openPaymentHeaderBtn"),
    openPaymentHomeBtn: document.getElementById("openPaymentHomeBtn"),
    openPaymentInfoBtn: document.getElementById("openPaymentInfoBtn"),
    // Modal
    modalBackdrop: document.getElementById("modalBackdrop"),
    modalTitle: document.getElementById("modalTitle"),
    modalBadge: document.getElementById("modalBadge"),
    modalBody: document.getElementById("modalBody"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
    modalOkBtn: document.getElementById("modalOkBtn"),
    // Payment Modal
    paymentModalBackdrop: document.getElementById("paymentModalBackdrop"),
    paymentModalPeriod: document.getElementById("paymentModalPeriod"),
    paymentOwnerSummary: document.getElementById("paymentOwnerSummary"),
    paymentMemberSelect: document.getElementById("paymentMemberSelect"),
    paymentMemberStatusBox: document.getElementById("paymentMemberStatusBox"),
    paymentActionButtons: document.getElementById("paymentActionButtons"),
    paymentModalCloseBtn: document.getElementById("paymentModalCloseBtn"),
    paymentModalCancelBtn: document.getElementById("paymentModalCancelBtn"),
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function roundHalfUp(num, decimals = 2) {
    if (!Number.isFinite(num)) return 0;
    const factor = Math.pow(10, decimals);
    const sign = num < 0 ? -1 : 1;
    const scaled = Math.abs(num) * factor + 1e-9;
    const rounded = Math.floor(scaled + 0.5) / factor;
    const result = sign * rounded;
    return Object.is(result, -0) ? 0 : result;
  }

  function parseMoney(raw) {
    if (raw === null || raw === undefined || raw === "") return 0;
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  }

  function formatIndianNumber(absNum, decimals) {
    const fixed = absNum.toFixed(decimals);
    const [intPart, decPart] = fixed.split(".");
    let formattedInt = intPart;
    if (intPart.length > 3) {
      const last3 = intPart.slice(-3);
      const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
      formattedInt = `${rest},${last3}`;
    }
    return decimals > 0 ? `${formattedInt}.${decPart}` : formattedInt;
  }

  function formatRupee(amount) {
    const sym = state.currencySymbol || "₹";
    const rounded = roundHalfUp(amount, 2);
    const sign = rounded < 0 ? "-" : "";
    return `${sign}${sym}${formatIndianNumber(Math.abs(rounded), 2)}`;
  }

  function formatCompactRupee(amount) {
    const sym = state.currencySymbol || "₹";
    const rounded = roundHalfUp(amount, 2);
    const sign = rounded < 0 ? "-" : "";
    const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
    return `${sign}${sym}${formatIndianNumber(Math.abs(rounded), isWhole ? 0 : 2)}`;
  }

  function formatSignedBalance(dueAmount) {
    const sym = state.currencySymbol || "₹";
    const rounded = roundHalfUp(dueAmount, 2);
    if (rounded < 0) return `-${sym}${formatIndianNumber(Math.abs(rounded), 2)} (পাবে / Get)`;
    if (rounded > 0) return `+${sym}${formatIndianNumber(rounded, 2)} (দেবে / Pay)`;
    return `${sym}0.00 (Settled)`;
  }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function formatDateWithBengaliDayUtc(epochMs) {
    const d = new Date(Number(epochMs));
    if (Number.isNaN(d.getTime())) return "--";
    const dayBn = BENGALI_DAYS[d.getUTCDay()] || "";
    return `${pad2(d.getUTCDate())} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()} (${dayBn})`;
  }

  function formatPeriodRangeUtc(startMs, endMs) {
    const s = new Date(Number(startMs));
    const e = new Date(Number(endMs));
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return "";
    return `${pad2(s.getUTCDate())} ${MONTHS_SHORT[s.getUTCMonth()]} – ${pad2(e.getUTCDate())} ${MONTHS_SHORT[e.getUTCMonth()]} ${e.getUTCFullYear()}`;
  }

  function formatTimestampLocal(epochMs) {
    const d = new Date(Number(epochMs));
    if (Number.isNaN(d.getTime())) return "--";
    let hours = d.getHours();
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${pad2(d.getDate())} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}, ${pad2(hours)}:${pad2(d.getMinutes())} ${ampm}`;
  }

  function getBengaliGreeting(date = new Date()) {
    const h = date.getHours();
    if (h >= 5 && h < 12) return "শুভ সকাল";
    if (h >= 12 && h < 17) return "শুভ দুপুর";
    if (h >= 17 && h < 20) return "শুভ সন্ধ্যা";
    return "শুভ রাত্রি";
  }

  function updateHeaderClock() {
    const now = new Date();
    dom.currentMonthLabel.textContent = `${MONTHS_EN[now.getMonth()]} ${now.getFullYear()}`;
    dom.currentDateLabel.textContent = `${pad2(now.getDate())}-${pad2(now.getMonth() + 1)}-${now.getFullYear()}`;
    const userName = state.backup?.userProfile?.name?.trim();
    dom.headerWelcome.textContent = userName ? `${getBengaliGreeting(now)}, ${userName}` : getBengaliGreeting(now);
  }

  // Theme Management
  function applyTheme(mode) {
    const isDark = mode === "DARK";
    document.documentElement.classList.toggle("dark", isDark);
    try { localStorage.setItem("messv2_theme", isDark ? "DARK" : "LIGHT"); } catch (_) {}
  }

  function initTheme(defaultFromDb) {
    let saved = null;
    try { saved = localStorage.getItem("messv2_theme"); } catch (_) {}
    applyTheme(saved || defaultFromDb || "LIGHT");
  }

  function getPeriodInitialBalance(periodId, member, periodMemberBalances, appSettings) {
    if (!periodId || !member) return 0;
    const list = Array.isArray(periodMemberBalances) ? periodMemberBalances : [];
    const found = list.find((b) => b.periodId === periodId && b.memberId === member.id);
    if (found) return parseMoney(found.initialBalance);
    if (list.length === 0 && appSettings?.lastSelectedPeriodId === periodId) {
      return parseMoney(member.initialBalance);
    }
    return 0;
  }

  // Financial Calculator (Exact 1:1 Port of FinancialCalculator.kt + Per-Period Initial Balances)
  function calculatePeriodSummary(period, allMembers, periodExpenses, periodMealsWithParticipants, periodMemberBalances = [], appSettings = null) {
    const pid = period ? period.id : null;
    const expenseMemberIds = new Set(periodExpenses.map((e) => e.paidByMemberId));
    const mealMemberIds = new Set();
    for (const item of periodMealsWithParticipants) {
      for (const p of item.participants) mealMemberIds.add(p.memberId);
    }
    const initMemberIds = new Set(
      pid
        ? (periodMemberBalances || [])
            .filter((b) => b.periodId === pid && Math.abs(parseMoney(b.initialBalance)) > 0.0001)
            .map((b) => b.memberId)
        : []
    );

    const relevantMembers = allMembers.filter(
      (m) => m.isActive || expenseMemberIds.has(m.id) || mealMemberIds.has(m.id) || initMemberIds.has(m.id)
    );

    const totalExpensePaise = periodExpenses.reduce((acc, e) => acc + Math.round(e.amount * 100), 0);
    const totalExpenseExact = totalExpensePaise / 100;
    const totalMeals = periodMealsWithParticipants.reduce((acc, m) => acc + m.participants.length, 0);
    const mealRateExact = totalMeals > 0 ? totalExpenseExact / totalMeals : 0;
    const mealRateDisplay = roundHalfUp(mealRateExact, 2);

    const expensesByMember = new Map();
    for (const exp of periodExpenses) {
      if (!expensesByMember.has(exp.paidByMemberId)) expensesByMember.set(exp.paidByMemberId, []);
      expensesByMember.get(exp.paidByMemberId).push(exp);
    }

    const breakfastCounts = new Map();
    const lunchCounts = new Map();
    const dinnerCounts = new Map();

    for (const item of periodMealsWithParticipants) {
      const sess = item.entry.mealSession;
      const targetMap = sess === "BREAKFAST" ? breakfastCounts : sess === "LUNCH" ? lunchCounts : dinnerCounts;
      for (const p of item.participants) {
        targetMap.set(p.memberId, (targetMap.get(p.memberId) || 0) + 1);
      }
    }

    const rows = relevantMembers.map((member) => {
      const breakfastMeals = breakfastCounts.get(member.id) || 0;
      const lunchMeals = lunchCounts.get(member.id) || 0;
      const dinnerMeals = dinnerCounts.get(member.id) || 0;
      const memberMeals = breakfastMeals + lunchMeals + dinnerMeals;

      const memberExpenses = expensesByMember.get(member.id) || [];
      const marketPaymentsPaise = memberExpenses.reduce((acc, e) => acc + Math.round(e.amount * 100), 0);
      const marketPayments = marketPaymentsPaise / 100;
      const periodInitial = getPeriodInitialBalance(pid, member, periodMemberBalances, appSettings);
      const totalDeposit = roundHalfUp(periodInitial + marketPayments, 2);

      const exactMealCost = totalMeals > 0 ? mealRateExact * memberMeals : 0;
      const displayMealCost = roundHalfUp(exactMealCost, 2);
      // Due = Meal Cost - Total Deposit (Negative = Get / পাবে, Positive = Pay / দেবে)
      const displayDue = roundHalfUp(displayMealCost - totalDeposit, 2);

      return {
        member,
        totalMeals: memberMeals,
        breakfastMeals,
        lunchMeals,
        dinnerMeals,
        initialBalance: periodInitial,
        marketPayments,
        totalDeposit,
        displayMealCost,
        displayDue,
        isGet: displayDue < 0,
        isPay: displayDue > 0,
        isSettled: displayDue === 0,
        memberExpenses,
      };
    });

    const totalDeposits = roundHalfUp(rows.reduce((a, r) => a + r.totalDeposit, 0), 2);
    const totalMealCostDisplay = roundHalfUp(rows.reduce((a, r) => a + r.displayMealCost, 0), 2);
    const totalDueToPay = roundHalfUp(rows.filter((r) => r.displayDue > 0).reduce((a, r) => a + r.displayDue, 0), 2);
    const totalGetBack = roundHalfUp(rows.filter((r) => r.displayDue < 0).reduce((a, r) => a + Math.abs(r.displayDue), 0), 2);
    const netBalanceDisplay = roundHalfUp(rows.reduce((a, r) => a + r.displayDue, 0), 2);

    return {
      period,
      totalMembers: relevantMembers.length,
      totalMeals,
      totalExpense: roundHalfUp(totalExpenseExact, 2),
      mealRateExact,
      mealRateDisplay,
      totalDeposits,
      totalMealCostDisplay,
      totalDueToPay,
      totalGetBack,
      netBalanceDisplay,
      rows,
    };
  }

  function computeAllPeriodData(backup) {
    const participantsByEntry = new Map();
    for (const mp of backup.mealParticipants) {
      if (!participantsByEntry.has(mp.mealEntryId)) participantsByEntry.set(mp.mealEntryId, []);
      participantsByEntry.get(mp.mealEntryId).push(mp);
    }

    const mealsWithParticipants = backup.mealEntries.map((entry) => ({
      entry,
      participants: participantsByEntry.get(entry.id) || [],
    }));

    const expensesByPeriod = new Map();
    for (const exp of backup.marketExpenses) {
      if (!expensesByPeriod.has(exp.periodId)) expensesByPeriod.set(exp.periodId, []);
      expensesByPeriod.get(exp.periodId).push(exp);
    }

    const mealsByPeriod = new Map();
    for (const item of mealsWithParticipants) {
      const pid = item.entry.periodId;
      if (!mealsByPeriod.has(pid)) mealsByPeriod.set(pid, []);
      mealsByPeriod.get(pid).push(item);
    }

    const sortedPeriods = [...backup.mealPeriods].sort((a, b) => b.startDate - a.startDate);
    const summariesByPeriod = new Map();
    for (const period of sortedPeriods) {
      summariesByPeriod.set(
        period.id,
        calculatePeriodSummary(
          period,
          backup.teamMembers,
          expensesByPeriod.get(period.id) || [],
          mealsByPeriod.get(period.id) || [],
          backup.periodMemberBalances,
          backup.appSettings
        )
      );
    }

    return {
      sortedPeriods,
      expensesByPeriod,
      mealsByPeriod,
      summariesByPeriod,
      membersMap: new Map(backup.teamMembers.map((m) => [m.id, m])),
    };
  }

  function normalizeBackup(data) {
    if (!data || typeof data !== "object" || data.app !== "MesserHisab") {
      throw new Error("সার্ভার থেকে সঠিক ডেটা ফরম্যাট পাওয়া যায়নি।");
    }
    const rawOwner = data.messOwner && typeof data.messOwner === "object" ? data.messOwner : {};
    return {
      app: data.app,
      schemaVersion: Number(data.schemaVersion || 1),
      exportedAt: Number(data.exportedAt || Date.now()),
      userProfile: data.userProfile || null,
      appSettings: data.appSettings || null,
      messOwner: {
        memberId: rawOwner.memberId != null && rawOwner.memberId !== "" ? Number(rawOwner.memberId) : null,
        memberName: String(rawOwner.memberName || ""),
        upiId: String(rawOwner.upiId || ""),
        mobileNumber: String(rawOwner.mobileNumber || ""),
        updatedAt: Number(rawOwner.updatedAt || 0),
      },
      teamMembers: (data.teamMembers || []).map((m) => ({
        id: Number(m.id),
        name: String(m.name || "Unnamed"),
        initialBalance: parseMoney(m.initialBalance),
        createdAt: Number(m.createdAt || 0),
        isActive: m.isActive !== false,
      })),
      mealPeriods: (data.mealPeriods || []).map((p) => ({
        id: Number(p.id),
        periodName: String(p.periodName || "Period"),
        startDate: Number(p.startDate || 0),
        endDate: Number(p.endDate || 0),
        createdAt: Number(p.createdAt || 0),
      })),
      periodMemberBalances: Array.isArray(data.periodMemberBalances)
        ? data.periodMemberBalances.map((b) => ({
            id: Number(b.id || 0),
            periodId: Number(b.periodId),
            memberId: Number(b.memberId),
            initialBalance: parseMoney(b.initialBalance),
            updatedAt: Number(b.updatedAt || 0),
          }))
        : [],
      marketExpenses: (data.marketExpenses || []).map((e) => ({
        id: Number(e.id),
        periodId: Number(e.periodId),
        description: String(e.description || ""),
        amount: parseMoney(e.amount),
        paidByMemberId: Number(e.paidByMemberId),
        date: Number(e.date || 0),
        notes: String(e.notes || ""),
        createdAt: Number(e.createdAt || 0),
      })),
      mealEntries: (data.mealEntries || []).map((me) => ({
        id: Number(me.id),
        periodId: Number(me.periodId),
        date: Number(me.date || 0),
        mealSession: String(me.mealSession || "DINNER").toUpperCase(),
        createdAt: Number(me.createdAt || 0),
      })),
      mealParticipants: (data.mealParticipants || []).map((mp) => ({
        id: Number(mp.id),
        mealEntryId: Number(mp.mealEntryId),
        memberId: Number(mp.memberId),
      })),
      exportedPdfs: Array.isArray(data.exportedPdfs) ? data.exportedPdfs : [],
    };
  }

  let statusTimer = null;
  function showStatus(type, msg, autoMs = 0) {
    if (statusTimer) clearTimeout(statusTimer);
    dom.statusBarContainer.innerHTML = `
      <div class="status-banner ${type}">
        <span>${escapeHtml(msg)}</span>
        <button type="button" class="status-banner-dismiss" aria-label="Dismiss">&times;</button>
      </div>
    `;
    dom.statusBarContainer.querySelector(".status-banner-dismiss")?.addEventListener("click", () => {
      dom.statusBarContainer.innerHTML = "";
    });
    if (autoMs > 0) statusTimer = setTimeout(() => { dom.statusBarContainer.innerHTML = ""; }, autoMs);
  }

  async function fetchLiveData(isManual = false) {
    if (state.isLoading) return;
    state.isLoading = true;
    dom.refreshDataBtn.disabled = true;
    dom.refreshDataBtn.classList.add("loading");

    try {
      let verHint = String(Date.now());
      try {
        const verRes = await fetch(`${CACHE_VERSION_FILE}?t=${Date.now()}`, { cache: "no-store" });
        if (verRes.ok) {
          const verJson = await verRes.json();
          if (verJson?.version) verHint = String(verJson.version);
        }
      } catch (_) {}

      const res = await fetch(`${API_DATA_ENDPOINT}?v=${encodeURIComponent(verHint)}&t=${Date.now()}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      const rawText = await res.text();
      let json;
      try {
        json = JSON.parse(rawText);
      } catch (_) {
        throw new Error("সার্ভার থেকে JSON ডেটা পাওয়া যায়নি। db_config.php এবং PHP সেটআপ যাচাই করুন।");
      }

      if (!res.ok || json.error) {
        throw new Error(json.message || `Server Error (HTTP ${res.status})`);
      }

      const normalized = normalizeBackup(json);
      state.backup = normalized;
      state.currencySymbol = normalized.appSettings?.currencySymbol || "₹";
      state.cacheVersion = res.headers.get("X-Cache-Version") || verHint;
      state.serverUpdatedAt = res.headers.get("X-Server-Updated-At") || formatTimestampLocal(Date.now());
      state.lastLoadedAt = Date.now();

      initTheme(normalized.appSettings?.theme || "LIGHT");

      const pref = state.selectedPeriodId ?? normalized.appSettings?.lastSelectedPeriodId ?? normalized.mealPeriods[0]?.id ?? null;
      const validP = normalized.mealPeriods.find((p) => p.id === pref);
      state.selectedPeriodId = validP ? validP.id : (normalized.mealPeriods[0]?.id ?? null);

      dom.loadingView.classList.add("hidden");
      dom.errorView.classList.add("hidden");
      dom.loadedApp.classList.remove("hidden");

      renderAll();
      if (isManual) showStatus("success", "সর্বশেষ MySQL ডেটা আপডেট হয়েছে।", 3000);
    } catch (err) {
      const msg = err?.message || "সার্ভার থেকে ডেটা লোড করা যায়নি।";
      if (state.backup) {
        showStatus("error", msg, 5000);
      } else {
        dom.loadingView.classList.add("hidden");
        dom.loadedApp.classList.add("hidden");
        dom.errorView.classList.remove("hidden");
        dom.errorTitle.textContent = "Database / Server Notice";
        dom.errorDetail.textContent = msg;
      }
    } finally {
      state.isLoading = false;
      dom.refreshDataBtn.disabled = false;
      dom.refreshDataBtn.classList.remove("loading");
    }
  }

  function getContext() {
    const backup = state.backup;
    const computed = computeAllPeriodData(backup);
    const activePeriod = computed.sortedPeriods.find((p) => p.id === state.selectedPeriodId) || computed.sortedPeriods[0] || null;
    const activeSummary = activePeriod
      ? computed.summariesByPeriod.get(activePeriod.id)
      : calculatePeriodSummary(null, backup.teamMembers, [], [], backup.periodMemberBalances, backup.appSettings);
    const activeExpenses = activePeriod ? computed.expensesByPeriod.get(activePeriod.id) || [] : [];
    const activeMeals = activePeriod ? computed.mealsByPeriod.get(activePeriod.id) || [] : [];
    return { backup, computed, activePeriod, activeSummary, activeExpenses, activeMeals };
  }

  function renderAll() {
    if (!state.backup) return;
    const ctx = getContext();
    updateHeaderClock();
    dom.backupTimestampText.textContent = `Live Sync: ${state.serverUpdatedAt || formatTimestampLocal(Date.now())}`;
    dom.railLastSync.textContent = `Synced: ${state.serverUpdatedAt || "--"}`;

    renderPeriodSelector(ctx);
    renderHomeView(ctx);
    renderExpensesView(ctx);
    renderMealBillView(ctx);
    renderInfoView(ctx);
  }

  function renderPeriodSelector(ctx) {
    if (ctx.computed.sortedPeriods.length === 0) {
      dom.periodChips.innerHTML = `<span class="section-sub">কোনো Period পাওয়া যায়নি</span>`;
      return;
    }
    dom.periodChips.innerHTML = ctx.computed.sortedPeriods
      .map((p) => `<button type="button" class="period-chip ${p.id === ctx.activePeriod?.id ? "active" : ""}" data-period-id="${p.id}">${escapeHtml(p.periodName)}</button>`)
      .join("");
    dom.periodChips.querySelectorAll(".period-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedPeriodId = Number(btn.dataset.periodId);
        renderAll();
      });
    });
  }

  function renderHomeView(ctx) {
    const { backup, computed, activePeriod, activeSummary } = ctx;
    const activeMemberCount = backup.teamMembers.filter((m) => m.isActive).length;

    dom.dashMealRateValue.textContent = formatRupee(activeSummary.mealRateDisplay);
    dom.dashMealRateSub.textContent = activeSummary.totalMeals === 0
      ? "এখনও কোনো মিল যোগ হয়নি"
      : `${activeSummary.totalMeals} টি মিলের গড় হিসাব`;

    const cards = [
      { title: "Active Members", subtitle: "মোট সক্রিয় সদস্য", value: String(activeMemberCount), iconClass: "blue", valClass: "" },
      { title: "Total Meals", subtitle: "মোট মিল সংখ্যা", value: String(activeSummary.totalMeals), iconClass: "accent", valClass: "" },
      { title: "Total Expense", subtitle: "মোট বাজার খরচ", value: formatCompactRupee(activeSummary.totalExpense), iconClass: "amber", valClass: "" },
      { title: "Total Deposit", subtitle: "মোট জমা", value: formatCompactRupee(activeSummary.totalDeposits), iconClass: "accent", valClass: "" },
      { title: "Total Pay (দেবে)", subtitle: "মোট বাকি টাকা", value: formatRupee(activeSummary.totalDueToPay), iconClass: "red", valClass: "red" },
      { title: "Total Get (পাবে)", subtitle: "মোট ফেরতযোগ্য টাকা", value: formatRupee(activeSummary.totalGetBack), iconClass: "green", valClass: "green" },
    ];

    dom.dashboardSummaryGrid.innerHTML = cards.map((c) => `
      <article class="metric-card">
        <div class="metric-top">
          <span class="metric-title">${escapeHtml(c.title)}</span>
        </div>
        <div class="metric-value ${c.valClass}">${escapeHtml(c.value)}</div>
        <div class="metric-subtitle">${escapeHtml(c.subtitle)}</div>
      </article>
    `).join("");

    dom.teamActiveCountLabel.textContent = `মোট ${activeMemberCount} জন সক্রিয় সদস্য`;
    dom.memberSearchWrap.classList.toggle("hidden", backup.teamMembers.length < 4);

    const rowsMap = new Map(activeSummary.rows.map((r) => [r.member.id, r]));
    const q = state.memberSearch.trim().toLowerCase();
    const list = q ? backup.teamMembers.filter((m) => m.name.toLowerCase().includes(q)) : backup.teamMembers;

    if (list.length === 0) {
      dom.teamMembersList.innerHTML = `<div class="empty-box">কোনো সদস্য পাওয়া যায়নি।</div>`;
    } else {
      dom.teamMembersList.innerHTML = list.map((member) => {
        const row = rowsMap.get(member.id);
        const periodInit = row
          ? row.initialBalance
          : getPeriodInitialBalance(activePeriod?.id, member, backup.periodMemberBalances, backup.appSettings);
        const mealsCount = row ? row.totalMeals : 0;
        const depositText = row ? formatCompactRupee(row.totalDeposit) : formatCompactRupee(periodInit);
        const cls = row ? (row.isGet ? "get" : row.isPay ? "pay" : "settled") : "settled";
        const bal = row ? formatSignedBalance(row.displayDue) : "₹0.00 (Settled)";
        return `
          <button type="button" class="member-card ${member.isActive ? "" : "inactive"}" data-member-id="${member.id}">
            <div class="member-avatar" aria-hidden="true">${escapeHtml(member.name.slice(0, 1).toUpperCase())}</div>
            <div class="member-info">
              <div class="member-name-row">
                <span class="member-name">${escapeHtml(member.name)}</span>
                ${member.isActive ? "" : `<span class="inactive-tag">· Inactive</span>`}
              </div>
              <div class="member-meta">মোট জমা: ${escapeHtml(depositText)} · Initial (${escapeHtml(activePeriod?.periodName || "Period")}): ${escapeHtml(formatCompactRupee(periodInit))}</div>
            </div>
            <div class="member-right">
              <span class="balance-text ${cls}">${escapeHtml(bal)}</span>
              <span class="member-meals-mini">${mealsCount} Meals</span>
            </div>
          </button>
        `;
      }).join("");

      dom.teamMembersList.querySelectorAll(".member-card").forEach((el) => {
        el.addEventListener("click", () => {
          const row = rowsMap.get(Number(el.dataset.memberId));
          if (row) openMemberDetailModal(row, activeSummary);
        });
      });
    }

    if (computed.sortedPeriods.length === 0) {
      dom.homePeriodCards.innerHTML = `<div class="empty-box">কোনো Period পাওয়া যায়নি।</div>`;
    } else {
      dom.homePeriodCards.innerHTML = computed.sortedPeriods.map((p) => {
        const s = computed.summariesByPeriod.get(p.id);
        const isSelected = p.id === activePeriod?.id;
        return `
          <article class="period-card ${isSelected ? "selected" : ""}">
            <div class="period-card-top">
              <div>
                <div class="period-card-name">${escapeHtml(p.periodName)}</div>
                <div class="period-card-range">${escapeHtml(formatPeriodRangeUtc(p.startDate, p.endDate))}</div>
              </div>
              ${isSelected ? `<span class="period-active-label">Active</span>` : ""}
            </div>
            <div class="period-mini-stats">
              <div><span class="mini-stat-label">মোট বাজার</span><span class="mini-stat-val">${escapeHtml(formatCompactRupee(s?.totalExpense || 0))}</span></div>
              <div><span class="mini-stat-label">মোট মিল</span><span class="mini-stat-val">${s?.totalMeals || 0}</span></div>
              <div><span class="mini-stat-label">মিল রেট</span><span class="mini-stat-val">${escapeHtml(formatRupee(s?.mealRateDisplay || 0))}</span></div>
            </div>
          </article>
        `;
      }).join("");
    }
  }

  function renderExpensesView(ctx) {
    const { backup, computed, activeSummary, activeExpenses, activeMeals } = ctx;
    dom.expTotalExpense.textContent = formatCompactRupee(activeSummary.totalExpense);
    dom.expTotalMeals.textContent = String(activeSummary.totalMeals);
    dom.expMealRate.textContent = formatRupee(activeSummary.mealRateDisplay);
    dom.subtabMarketCount.textContent = String(activeExpenses.length);
    dom.subtabMealsCount.textContent = String(activeMeals.length);

    // Populate member filter select preserving selection
    const currentFilter = state.expenseMemberFilter;
    dom.expenseMemberFilter.innerHTML = `<option value="all">সকল সদস্য (All Payers)</option>` +
      backup.teamMembers.map((m) => `<option value="${m.id}" ${String(m.id) === currentFilter ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("");

    const q = state.expenseSearch.trim().toLowerCase();
    const filteredExpenses = activeExpenses.filter((exp) => {
      if (state.expenseMemberFilter !== "all" && String(exp.paidByMemberId) !== state.expenseMemberFilter) return false;
      if (q) {
        const payer = (computed.membersMap.get(exp.paidByMemberId)?.name || "").toLowerCase();
        return exp.description.toLowerCase().includes(q) || exp.notes.toLowerCase().includes(q) || payer.includes(q);
      }
      return true;
    });

    if (filteredExpenses.length === 0) {
      dom.groupedExpensesList.innerHTML = `<div class="empty-box">কোনো বাজারের হিসাব পাওয়া যায়নি।</div>`;
    } else {
      const byDate = new Map();
      for (const exp of filteredExpenses) {
        if (!byDate.has(exp.date)) byDate.set(exp.date, []);
        byDate.get(exp.date).push(exp);
      }
      const dates = [...byDate.keys()].sort((a, b) => b - a);
      dom.groupedExpensesList.innerHTML = dates.map((d) => {
        const items = byDate.get(d).sort((a, b) => b.createdAt - a.createdAt);
        const dayTotal = items.reduce((acc, e) => acc + Math.round(e.amount * 100), 0) / 100;
        return `
          <article class="day-card">
            <div class="day-card-header">
              <span class="day-card-date">${escapeHtml(formatDateWithBengaliDayUtc(d))}</span>
              <span class="day-total-text">${escapeHtml(formatCompactRupee(dayTotal))}</span>
            </div>
            <div>
              ${items.map((exp) => {
                const payer = computed.membersMap.get(exp.paidByMemberId)?.name || "Unknown";
                return `
                  <div class="expense-row">
                    <div>
                      <div class="expense-desc">${escapeHtml(exp.description)}</div>
                      <div class="expense-meta">Paid by: ${escapeHtml(payer)}${exp.notes ? ` · ${escapeHtml(exp.notes)}` : ""}</div>
                    </div>
                    <div class="expense-amount">${escapeHtml(formatCompactRupee(exp.amount))}</div>
                  </div>
                `;
              }).join("")}
            </div>
          </article>
        `;
      }).join("");
    }

    // Daily Meals Subtab
    dom.memberMealBreakdownStrip.innerHTML = `
      <h3 class="meal-summary-heading">সদস্য অনুযায়ী মোট মিল (${activeSummary.totalMeals} টি)</h3>
      <div class="meal-counts-list">
        ${activeSummary.rows.map((r) => {
          const parts = [];
          if (r.breakfastMeals > 0) parts.push(`সকাল ${r.breakfastMeals}`);
          parts.push(`দুপুর ${r.lunchMeals}`);
          parts.push(`রাত ${r.dinnerMeals}`);
          return `<div class="meal-count-item"><strong>${escapeHtml(r.member.name)}</strong>: ${r.totalMeals} (${parts.join(", ")})</div>`;
        }).join("")}
      </div>
    `;

    if (activeMeals.length === 0) {
      dom.groupedMealsList.innerHTML = `<div class="empty-box">এই Period-এ এখনও কোনো দৈনিক মিলের রেকর্ড নেই।</div>`;
    } else {
      const mealsByDate = new Map();
      for (const item of activeMeals) {
        if (!mealsByDate.has(item.entry.date)) mealsByDate.set(item.entry.date, []);
        mealsByDate.get(item.entry.date).push(item);
      }
      const dates = [...mealsByDate.keys()].sort((a, b) => b - a);
      dom.groupedMealsList.innerHTML = dates.map((d) => {
        const entries = mealsByDate.get(d);
        const getNames = (sess) => {
          const found = entries.filter((e) => e.entry.mealSession === sess);
          const names = [];
          for (const f of found) {
            for (const p of f.participants) {
              const nm = computed.membersMap.get(p.memberId)?.name;
              if (nm) names.push(nm);
            }
          }
          return names;
        };
        const breakfast = getNames("BREAKFAST");
        const lunch = getNames("LUNCH");
        const dinner = getNames("DINNER");
        const totalDay = breakfast.length + lunch.length + dinner.length;
        const renderNames = (arr) => arr.length === 0
          ? `<span class="meal-none-text">কেউ খায়নি (0)</span>`
          : `<div class="meal-names-line">${arr.map(escapeHtml).join(" · ")}</div>`;

        return `
          <article class="day-card">
            <div class="day-card-header">
              <span class="day-card-date">${escapeHtml(formatDateWithBengaliDayUtc(d))}</span>
              <span class="day-total-text">${totalDay} Meals</span>
            </div>
            <div class="meal-day-body">
              ${breakfast.length > 0 ? `
                <div class="meal-session-block">
                  <div class="meal-session-label breakfast">সকাল (Breakfast) — ${breakfast.length} টি</div>
                  ${renderNames(breakfast)}
                </div>
                <div class="session-divider"></div>
              ` : ""}
              <div class="meal-session-block">
                <div class="meal-session-label lunch">দুপুর (Lunch) — ${lunch.length} টি</div>
                ${renderNames(lunch)}
              </div>
              <div class="session-divider"></div>
              <div class="meal-session-block">
                <div class="meal-session-label dinner">রাত (Dinner) — ${dinner.length} টি</div>
                ${renderNames(dinner)}
              </div>
            </div>
          </article>
        `;
      }).join("");
    }
  }

  function renderMealBillView(ctx) {
    const { activePeriod, activeSummary } = ctx;
    dom.billPeriodLabel.textContent = activePeriod
      ? `${activePeriod.periodName} (${formatPeriodRangeUtc(activePeriod.startDate, activePeriod.endDate)})`
      : "No Period Selected";
    dom.billMembersCount.textContent = String(activeSummary.totalMembers);
    dom.billTotalMeals.textContent = String(activeSummary.totalMeals);
    dom.billTotalExpense.textContent = formatCompactRupee(activeSummary.totalExpense);
    dom.billMealRate.textContent = formatRupee(activeSummary.mealRateDisplay);

    if (activeSummary.rows.length === 0) {
      dom.billTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;">কোনো সদস্যের তথ্য নেই</td></tr>`;
      dom.billTableFoot.innerHTML = "";
      dom.billFooterSummary.textContent = "";
      return;
    }

    dom.billTableBody.innerHTML = activeSummary.rows.map((row) => {
      const cls = row.isGet ? "due-text-get" : row.isPay ? "due-text-pay" : "due-text-settled";
      return `
        <tr data-bill-member-id="${row.member.id}">
          <td class="col-name">${escapeHtml(row.member.name)}</td>
          <td class="col-num">${escapeHtml(formatCompactRupee(row.initialBalance))}</td>
          <td class="col-num">${escapeHtml(formatCompactRupee(row.marketPayments))}</td>
          <td class="col-meal">${row.totalMeals}</td>
          <td class="col-num">${escapeHtml(formatRupee(row.displayMealCost))}</td>
          <td class="col-due ${cls}">${escapeHtml(formatSignedBalance(row.displayDue))}</td>
        </tr>
      `;
    }).join("");

    dom.billTableBody.querySelectorAll("tr[data-bill-member-id]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const row = activeSummary.rows.find((r) => r.member.id === Number(tr.dataset.billMemberId));
        if (row) openMemberDetailModal(row, activeSummary);
      });
    });

    dom.billTableFoot.innerHTML = `
      <tr>
        <td class="col-name">Total</td>
        <td class="col-num">—</td>
        <td class="col-num">${escapeHtml(formatCompactRupee(activeSummary.totalDeposits))}</td>
        <td class="col-meal">${activeSummary.totalMeals}</td>
        <td class="col-num">${escapeHtml(formatRupee(activeSummary.totalMealCostDisplay))}</td>
        <td class="col-due">${escapeHtml(formatIndianNumber(Math.abs(activeSummary.netBalanceDisplay), 2))}</td>
      </tr>
    `;

    dom.billFooterSummary.innerHTML = `
      মোট ফেরত (Total Get): <span class="due-text-get">${escapeHtml(formatRupee(activeSummary.totalGetBack))}</span>
      &nbsp;·&nbsp;
      মোট বাকি (Total Pay): <span class="due-text-pay">${escapeHtml(formatRupee(activeSummary.totalDueToPay))}</span>
    `;
  }

  function renderInfoView(ctx) {
    const { backup } = ctx;
    const profile = backup.userProfile;
    const owner = backup.messOwner || {};
    const ownerMember = owner.memberId ? backup.teamMembers.find((m) => m.id === owner.memberId) : null;
    const ownerName = owner.memberName || ownerMember?.name || "নির্ধারিত নয় (Not Set)";

    if (dom.infoOwnerBody) {
      dom.infoOwnerBody.innerHTML = `
        <div class="kv-row"><span class="kv-label">মেস মালিক (Mess Owner)</span><span class="kv-val">${escapeHtml(ownerName)}</span></div>
        <div class="kv-row"><span class="kv-label">UPI ID</span><span class="kv-val tabular-nums">${escapeHtml(owner.upiId || "Admin সেটিংস থেকে যোগ করুন")}</span></div>
        <div class="kv-row"><span class="kv-label">Mobile Number</span><span class="kv-val tabular-nums">${escapeHtml(owner.mobileNumber || "-")}</span></div>
      `;
    }

    dom.infoProfileBody.innerHTML = `
      <div class="kv-row"><span class="kv-label">Manager Name</span><span class="kv-val">${escapeHtml(profile?.name || "-")}</span></div>
      <div class="kv-row"><span class="kv-label">Mobile Number</span><span class="kv-val tabular-nums">${escapeHtml(profile?.mobileNumber || "-")}</span></div>
      <div class="kv-row"><span class="kv-label">Profile Updated</span><span class="kv-val">${profile?.updatedAt ? escapeHtml(formatTimestampLocal(profile.updatedAt)) : "-"}</span></div>
    `;

    dom.infoBackupBody.innerHTML = `
      <div class="kv-row"><span class="kv-label">Database Engine</span><span class="kv-val">MySQL (Live PDO)</span></div>
      <div class="kv-row"><span class="kv-label">Schema Version</span><span class="kv-val">v${backup.schemaVersion}</span></div>
      <div class="kv-row"><span class="kv-label">Cache Version</span><span class="kv-val tabular-nums">${escapeHtml(state.cacheVersion || "Live")}</span></div>
      <div class="kv-row"><span class="kv-label">Last Synced</span><span class="kv-val">${escapeHtml(state.serverUpdatedAt || "-")}</span></div>
      <div class="kv-row"><span class="kv-label">Records</span><span class="kv-val tabular-nums">${backup.teamMembers.length} Members · ${backup.mealPeriods.length} Periods · ${backup.marketExpenses.length} Expenses · ${backup.mealEntries.length} Meals</span></div>
    `;

    if (backup.exportedPdfs && backup.exportedPdfs.length > 0) {
      dom.infoPdfsCard.classList.remove("hidden");
      dom.infoPdfsBody.innerHTML = backup.exportedPdfs.map((pdf) => `
        <div class="kv-row"><span class="kv-label">${escapeHtml(pdf.periodName || "PDF")}</span><span class="kv-val">${escapeHtml(pdf.fileName || "Report.pdf")}</span></div>
      `).join("");
    } else {
      dom.infoPdfsCard.classList.add("hidden");
    }
  }

  function openModal(title, subtitle, bodyHtml) {
    dom.modalTitle.textContent = title;
    dom.modalBadge.textContent = subtitle || "";
    dom.modalBody.innerHTML = bodyHtml;
    dom.modalBackdrop.classList.remove("hidden");
  }

  function closeModal() {
    dom.modalBackdrop.classList.add("hidden");
  }

  function openMemberDetailModal(row, summary) {
    const dueClass = row.isGet ? "due-text-get" : row.isPay ? "due-text-pay" : "due-text-settled";
    const mealsDetail = [
      row.breakfastMeals > 0 ? `সকাল ${row.breakfastMeals}` : null,
      `দুপুর ${row.lunchMeals}`,
      `রাত ${row.dinnerMeals}`,
    ].filter(Boolean).join(" · ");

    const expRows = row.memberExpenses.length === 0
      ? `<p class="section-sub">এই সময়ে কোনো বাজারের এন্ট্রি নেই।</p>`
      : row.memberExpenses
          .slice()
          .sort((a, b) => b.date - a.date)
          .map((e) => `
            <div class="kv-row">
              <span class="kv-label">${escapeHtml(formatDateWithBengaliDayUtc(e.date))} — ${escapeHtml(e.description)}</span>
              <span class="kv-val tabular-nums">${escapeHtml(formatCompactRupee(e.amount))}</span>
            </div>
          `).join("");

    openModal(
      row.member.name,
      summary.period ? summary.period.periodName : "",
      `
        <div class="info-kv-list" style="margin-bottom:16px;">
          <div class="kv-row"><span class="kv-label">Initial Balance</span><span class="kv-val tabular-nums">${escapeHtml(formatRupee(row.initialBalance))}</span></div>
          <div class="kv-row"><span class="kv-label">মোট বাজার জমা (Market Paid)</span><span class="kv-val tabular-nums">${escapeHtml(formatRupee(row.marketPayments))}</span></div>
          <div class="kv-row"><span class="kv-label">মোট জমা (Total Deposit)</span><span class="kv-val tabular-nums">${escapeHtml(formatRupee(row.totalDeposit))}</span></div>
          <div class="kv-row"><span class="kv-label">মোট মিল (${mealsDetail})</span><span class="kv-val tabular-nums">${row.totalMeals} টি</span></div>
          <div class="kv-row"><span class="kv-label">মিল খরচ (${row.totalMeals} × ${escapeHtml(formatRupee(summary.mealRateDisplay))})</span><span class="kv-val tabular-nums">${escapeHtml(formatRupee(row.displayMealCost))}</span></div>
          <div class="kv-row"><span class="kv-label">চূড়ান্ত হিসাব (Net Balance)</span><span class="kv-val ${dueClass} tabular-nums">${escapeHtml(formatSignedBalance(row.displayDue))}</span></div>
        </div>
        <h4 style="margin:0 0 8px;font-size:0.9rem;">বাজার জমার তালিকা (${row.memberExpenses.length})</h4>
        <div class="info-kv-list">${expRows}</div>
      `
    );
  }

  function openDepositsModal() {
    if (!state.backup) return;
    const { activePeriod, activeSummary } = getContext();
    const sorted = [...activeSummary.rows].sort((a, b) => b.totalDeposit - a.totalDeposit);
    const rowsHtml = sorted.map((r) => `
      <div class="kv-row">
        <span class="kv-label"><strong>${escapeHtml(r.member.name)}</strong> (Initial: ${escapeHtml(formatCompactRupee(r.initialBalance))} + বাজার: ${escapeHtml(formatCompactRupee(r.marketPayments))})</span>
        <span class="kv-val tabular-nums">${escapeHtml(formatRupee(r.totalDeposit))}</span>
      </div>
    `).join("");

    openModal(
      "কে কত টাকা জমা দিয়েছে",
      activePeriod ? activePeriod.periodName : "",
      `
        <div class="info-kv-list">
          ${rowsHtml}
          <div class="kv-row" style="border-top:2px solid var(--outline);padding-top:10px;">
            <span class="kv-label"><strong>মোট জমা (Total Deposit)</strong></span>
            <span class="kv-val tabular-nums">${escapeHtml(formatRupee(activeSummary.totalDeposits))}</span>
          </div>
        </div>
      `
    );
  }

  function openPaymentModal() {
    if (!state.backup) return;
    const { backup, activePeriod, activeSummary } = getContext();
    const owner = backup.messOwner || {};
    const ownerMember = owner.memberId ? backup.teamMembers.find((m) => m.id === owner.memberId) : null;
    const ownerName = owner.memberName || ownerMember?.name || "মেস মালিক";

    dom.paymentModalPeriod.textContent = activePeriod ? activePeriod.periodName : "";

    if (!owner.upiId) {
      dom.paymentOwnerSummary.innerHTML = `
        <div class="payment-warning-note">
          মেস মালিকের UPI ID এখনও সেট করা হয়নি। Admin Panel → Settings থেকে মেস মালিক ও UPI ID সেট করুন।
        </div>
      `;
    } else {
      dom.paymentOwnerSummary.innerHTML = `
        <div class="info-kv-list">
          <div class="kv-row"><span class="kv-label">মেস মালিক (Pay To)</span><span class="kv-val">${escapeHtml(ownerName)}</span></div>
          <div class="kv-row"><span class="kv-label">UPI ID</span><span class="kv-val tabular-nums">${escapeHtml(owner.upiId)}</span></div>
          ${owner.mobileNumber ? `<div class="kv-row"><span class="kv-label">মোবাইল নম্বর</span><span class="kv-val tabular-nums">${escapeHtml(owner.mobileNumber)}</span></div>` : ""}
        </div>
      `;
    }

    const selectableRows = activeSummary.rows.length > 0
      ? activeSummary.rows
      : backup.teamMembers.map((m) => ({ member: m, totalDeposit: 0, displayMealCost: 0, displayDue: 0, isPay: false, isGet: false }));

    dom.paymentMemberSelect.innerHTML = `<option value="">-- আপনার নাম নির্বাচন করুন --</option>` +
      selectableRows.map((r) => `<option value="${r.member.id}">${escapeHtml(r.member.name)}</option>`).join("");

    dom.paymentMemberStatusBox.classList.add("hidden");
    dom.paymentMemberStatusBox.innerHTML = "";
    dom.paymentActionButtons.classList.add("hidden");
    dom.paymentActionButtons.innerHTML = "";
    dom.paymentModalBackdrop.classList.remove("hidden");
  }

  function closePaymentModal() {
    dom.paymentModalBackdrop.classList.add("hidden");
  }

  function renderPaymentSelection() {
    if (!state.backup) return;
    const memberId = Number(dom.paymentMemberSelect.value);
    if (!memberId) {
      dom.paymentMemberStatusBox.classList.add("hidden");
      dom.paymentActionButtons.classList.add("hidden");
      return;
    }

    const { backup, activePeriod, activeSummary } = getContext();
    const row = activeSummary.rows.find((r) => r.member.id === memberId) || {
      member: backup.teamMembers.find((m) => m.id === memberId),
      totalDeposit: 0,
      displayMealCost: 0,
      displayDue: 0,
      isPay: false,
      isGet: false,
    };

    const dueCls = row.isGet ? "due-text-get" : row.isPay ? "due-text-pay" : "due-text-settled";
    dom.paymentMemberStatusBox.innerHTML = `
      <div class="info-kv-list">
        <div class="kv-row"><span class="kv-label">সদস্য</span><span class="kv-val">${escapeHtml(row.member?.name || "")}</span></div>
        <div class="kv-row"><span class="kv-label">মোট জমা</span><span class="kv-val tabular-nums">${escapeHtml(formatRupee(row.totalDeposit))}</span></div>
        <div class="kv-row"><span class="kv-label">মিল খরচ</span><span class="kv-val tabular-nums">${escapeHtml(formatRupee(row.displayMealCost))}</span></div>
        <div class="kv-row kv-row-net"><span class="kv-label">বর্তমান হিসাব</span><span class="kv-val ${dueCls} tabular-nums">${escapeHtml(formatSignedBalance(row.displayDue))}</span></div>
      </div>
    `;
    dom.paymentMemberStatusBox.classList.remove("hidden");

    const owner = backup.messOwner || {};
    const ownerMember = owner.memberId ? backup.teamMembers.find((m) => m.id === owner.memberId) : null;
    const ownerName = owner.memberName || ownerMember?.name || "Mess Owner";
    const upiId = (owner.upiId || "").trim();

    if (!upiId) {
      dom.paymentActionButtons.innerHTML = `
        <div class="payment-warning-note">UPI ID সেট করা নেই বলে পেমেন্ট বাটন চালু করা যাচ্ছে না।</div>
      `;
      dom.paymentActionButtons.classList.remove("hidden");
      return;
    }

    const hasDue = row.displayDue > 0.004;
    const roundedDue = hasDue ? Math.max(1, Math.round(row.displayDue)) : 0;
    const sym = state.currencySymbol || "₹";

    dom.paymentActionButtons.innerHTML = `
      ${hasDue ? `
        <button type="button" id="payDueUpiBtn" class="pay-due-btn">
          <svg class="pay-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="5" width="20" height="14" rx="3"></rect>
            <line x1="2" y1="10" x2="22" y2="10"></line>
          </svg>
          <span class="pay-btn-text">
            <span>Pay Due (${escapeHtml(sym)}${roundedDue})</span>
            <span class="pay-btn-sub">বকেয়া টাকা UPI-তে পরিশোধ করুন</span>
          </span>
        </button>
      ` : ""}
      <button type="button" id="payAdvanceUpiBtn" class="pay-advance-btn">
        <svg class="pay-btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 5v14"></path>
          <path d="M5 12h14"></path>
        </svg>
        <span class="pay-btn-text">
          <span>Pay Advance</span>
          <span class="pay-btn-sub">নিজের ইচ্ছামতো অগ্রিম টাকা জমা দিন</span>
        </span>
      </button>
    `;
    dom.paymentActionButtons.classList.remove("hidden");

    const triggerUpiPayment = (amountOrNull, label) => {
      const periodLabel = activePeriod ? activePeriod.periodName : "Mess";
      const note = `${row.member?.name || "Member"} ${label} - ${periodLabel}`;
      let upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(ownerName)}&cu=INR&tn=${encodeURIComponent(note)}`;
      if (amountOrNull !== null) {
        upiUrl += `&am=${encodeURIComponent(String(amountOrNull))}`;
      }

      closePaymentModal();
      switchTab("home");
      showStatus(
        "info",
        `UPI অ্যাপ ওপেন করা হচ্ছে (${upiId})। পেমেন্ট হয়ে গেলে অপেক্ষা করুন, মেস মালিক (${ownerName}) কিছুক্ষণের মধ্যেই আপডেট করে দেবেন।`,
        10000
      );
      window.location.href = upiUrl;
    };

    document.getElementById("payDueUpiBtn")?.addEventListener("click", () => {
      triggerUpiPayment(roundedDue, "Mess Due");
    });
    document.getElementById("payAdvanceUpiBtn")?.addEventListener("click", () => {
      triggerUpiPayment(null, "Mess Advance");
    });
  }

  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll(".tab-view").forEach((el) => {
      el.classList.toggle("hidden", el.dataset.view !== tab);
    });
    document.querySelectorAll("[data-tab]").forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });
  }

  function switchSubtab(subtab) {
    state.activeSubtab = subtab;
    dom.subtabMarketBtn.classList.toggle("active", subtab === "market");
    dom.subtabMealsBtn.classList.toggle("active", subtab === "daily-meals");
    dom.subpanelMarket.classList.toggle("hidden", subtab !== "market");
    dom.subpanelDailyMeals.classList.toggle("hidden", subtab !== "daily-meals");
  }

  // Wire Events
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  dom.subtabMarketBtn?.addEventListener("click", () => switchSubtab("market"));
  dom.subtabMealsBtn?.addEventListener("click", () => switchSubtab("daily-meals"));
  dom.refreshDataBtn?.addEventListener("click", () => fetchLiveData(true));
  dom.retryLoadBtn?.addEventListener("click", () => fetchLiveData(true));
  dom.infoRefreshBtn?.addEventListener("click", () => fetchLiveData(true));
  dom.openDepositsFromHomeBtn?.addEventListener("click", openDepositsModal);
  dom.openDepositsFromExpBtn?.addEventListener("click", openDepositsModal);
  dom.openPaymentHeaderBtn?.addEventListener("click", openPaymentModal);
  dom.openPaymentHomeBtn?.addEventListener("click", openPaymentModal);
  dom.openPaymentInfoBtn?.addEventListener("click", openPaymentModal);
  dom.paymentModalCloseBtn?.addEventListener("click", closePaymentModal);
  dom.paymentModalCancelBtn?.addEventListener("click", closePaymentModal);
  dom.paymentModalBackdrop?.addEventListener("click", (e) => {
    if (e.target === dom.paymentModalBackdrop) closePaymentModal();
  });
  dom.paymentMemberSelect?.addEventListener("change", renderPaymentSelection);
  dom.printBillBtn?.addEventListener("click", () => window.print());
  dom.modalCloseBtn?.addEventListener("click", closeModal);
  dom.modalOkBtn?.addEventListener("click", closeModal);
  dom.modalBackdrop?.addEventListener("click", (e) => {
    if (e.target === dom.modalBackdrop) closeModal();
  });
  dom.themeToggleBtn?.addEventListener("click", () => {
    const next = document.documentElement.classList.contains("dark") ? "LIGHT" : "DARK";
    applyTheme(next);
  });
  dom.memberSearchInput?.addEventListener("input", (e) => {
    state.memberSearch = e.target.value || "";
    if (state.backup) renderHomeView(getContext());
  });
  dom.expenseSearchInput?.addEventListener("input", (e) => {
    state.expenseSearch = e.target.value || "";
    if (state.backup) renderExpensesView(getContext());
  });
  dom.expenseMemberFilter?.addEventListener("change", (e) => {
    state.expenseMemberFilter = e.target.value || "all";
    if (state.backup) renderExpensesView(getContext());
  });

  updateHeaderClock();
  setInterval(updateHeaderClock, 60000);
  fetchLiveData(false);
})();
