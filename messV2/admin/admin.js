/* ==========================================================================
   মেসের হিসাব V2 — Admin Panel Interactive JavaScript
   Full MySQL CRUD + Instant Recalculation + JSON Backup Export/Upload
   ========================================================================== */

(() => {
  "use strict";

  const shell = document.querySelector(".admin-shell");
  if (!shell) return;

  const CSRF_TOKEN = shell.dataset.csrf || "";
  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const state = {
    data: null,
    admin: null,
    activeSection: "overview",
    selectedPeriodId: null,
    expenseSearch: "",
    expenseMemberFilter: "all",
  };

  const dom = {
    sectionHeading: document.getElementById("sectionHeading"),
    periodSelect: document.getElementById("adminPeriodSelect"),
    toastArea: document.getElementById("toastArea"),
    overviewKpiGrid: document.getElementById("overviewKpiGrid"),
    overviewSummaryTbody: document.getElementById("overviewSummaryTbody"),
    adminExpenseSearch: document.getElementById("adminExpenseSearch"),
    adminExpenseMemberFilter: document.getElementById("adminExpenseMemberFilter"),
    adminExpensesTbody: document.getElementById("adminExpensesTbody"),
    adminMealsList: document.getElementById("adminMealsList"),
    adminMembersTbody: document.getElementById("adminMembersTbody"),
    adminPeriodsList: document.getElementById("adminPeriodsList"),
    modalBackdrop: document.getElementById("adminModalBackdrop"),
    modalTitle: document.getElementById("adminModalTitle"),
    modalBody: document.getElementById("adminModalBody"),
    modalCloseBtn: document.getElementById("adminModalCloseBtn"),
    // Settings
    messOwnerForm: document.getElementById("messOwnerForm"),
    ownerMemberSelect: document.getElementById("ownerMemberSelect"),
    ownerUpiInput: document.getElementById("ownerUpiInput"),
    ownerMobileInput: document.getElementById("ownerMobileInput"),
    membersPeriodInitCol: document.getElementById("membersPeriodInitCol"),
    backupUploadForm: document.getElementById("backupUploadForm"),
    backupFileInput: document.getElementById("backupFileInput"),
    backupUploadBtn: document.getElementById("backupUploadBtn"),
    uploadResultBox: document.getElementById("uploadResultBox"),
    uploadTokenEnabledChk: document.getElementById("uploadTokenEnabledChk"),
    uploadEndpointField: document.getElementById("uploadEndpointField"),
    uploadApiTokenField: document.getElementById("uploadApiTokenField"),
    copyTokenBtn: document.getElementById("copyTokenBtn"),
    saveTokenSettingsBtn: document.getElementById("saveTokenSettingsBtn"),
    regenerateTokenBtn: document.getElementById("regenerateTokenBtn"),
    profileForm: document.getElementById("profileForm"),
    profileNameInput: document.getElementById("profileNameInput"),
    profileMobileInput: document.getElementById("profileMobileInput"),
    appSettingsForm: document.getElementById("appSettingsForm"),
    settingsCurrencyInput: document.getElementById("settingsCurrencyInput"),
    settingsThemeSelect: document.getElementById("settingsThemeSelect"),
    settingsDefaultPeriodSelect: document.getElementById("settingsDefaultPeriodSelect"),
    changePasswordForm: document.getElementById("changePasswordForm"),
    newAdminUsername: document.getElementById("newAdminUsername"),
    currentAdminPassword: document.getElementById("currentAdminPassword"),
    newAdminPassword: document.getElementById("newAdminPassword"),
    clearCacheBtn: document.getElementById("clearCacheBtn"),
    adminThemeBtn: document.getElementById("adminThemeBtn"),
  };

  function escapeHtml(val) {
    return String(val ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function roundHalfUp(num, decimals = 2) {
    if (!Number.isFinite(num)) return 0;
    const f = Math.pow(10, decimals);
    const s = num < 0 ? -1 : 1;
    const r = Math.floor(Math.abs(num) * f + 1e-9 + 0.5) / f;
    return Object.is(s * r, -0) ? 0 : s * r;
  }

  function formatMoney(num) {
    const sym = state.data?.appSettings?.currencySymbol || "₹";
    const r = roundHalfUp(Number(num) || 0, 2);
    return `${r < 0 ? "-" : ""}${sym}${Math.abs(r).toFixed(2)}`;
  }

  function epochMsToDateInput(ms) {
    const d = new Date(Number(ms || Date.now()));
    if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }

  function dateInputToEpochMs(dateStr) {
    if (!dateStr) return Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const [y, m, d] = dateStr.split("-").map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  }

  function formatUtcDate(ms) {
    const d = new Date(Number(ms));
    if (Number.isNaN(d.getTime())) return "--";
    return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  let toastTimer = null;
  function showToast(type, message) {
    if (toastTimer) clearTimeout(toastTimer);
    dom.toastArea.innerHTML = `<div class="toast-msg ${type}"><span>${escapeHtml(message)}</span></div>`;
    toastTimer = setTimeout(() => { dom.toastArea.innerHTML = ""; }, 4500);
  }

  async function apiPost(action, payload = {}) {
    const res = await fetch("api.php", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": CSRF_TOKEN,
      },
      body: JSON.stringify({ action, ...payload }),
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || "Request failed.");
    }
    return json;
  }

  async function loadAdminState() {
    try {
      const res = await fetch("api.php?action=get_state&t=" + Date.now(), { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to load admin data.");
      state.data = json.data;
      state.admin = json.admin;

      const periods = state.data.mealPeriods || [];
      const pref = state.selectedPeriodId ?? state.data.appSettings?.lastSelectedPeriodId ?? periods[0]?.id ?? null;
      const valid = periods.find((p) => p.id === pref);
      state.selectedPeriodId = valid ? valid.id : (periods[0]?.id ?? null);

      renderAll();
    } catch (err) {
      showToast("error", err.message || "ড্যাশবোর্ড লোড করা যায়নি।");
    }
  }

  function getPeriodInitialBalance(periodId, member) {
    if (!periodId || !member) return 0;
    const list = Array.isArray(state.data?.periodMemberBalances) ? state.data.periodMemberBalances : [];
    const found = list.find((b) => b.periodId === periodId && b.memberId === member.id);
    if (found) return Number(found.initialBalance || 0);
    if (list.length === 0 && state.data?.appSettings?.lastSelectedPeriodId === periodId) {
      return Number(member.initialBalance || 0);
    }
    return 0;
  }

  function getActivePeriodName() {
    const p = (state.data?.mealPeriods || []).find((x) => x.id === state.selectedPeriodId);
    return p ? p.periodName : "Period";
  }

  function calculateActiveSummary() {
    const data = state.data;
    const pid = state.selectedPeriodId;
    const members = data.teamMembers || [];
    const expenses = (data.marketExpenses || []).filter((e) => e.periodId === pid);
    const mealEntries = (data.mealEntries || []).filter((me) => me.periodId === pid);
    const partByEntry = new Map();
    for (const mp of data.mealParticipants || []) {
      if (!partByEntry.has(mp.mealEntryId)) partByEntry.set(mp.mealEntryId, []);
      partByEntry.get(mp.mealEntryId).push(mp.memberId);
    }

    const totalExpense = roundHalfUp(expenses.reduce((a, e) => a + Number(e.amount || 0), 0), 2);
    let totalMeals = 0;
    const mealsByMember = new Map();
    for (const me of mealEntries) {
      const list = partByEntry.get(me.id) || [];
      totalMeals += list.length;
      for (const mid of list) mealsByMember.set(mid, (mealsByMember.get(mid) || 0) + 1);
    }
    const mealRateExact = totalMeals > 0 ? totalExpense / totalMeals : 0;
    const mealRateDisplay = roundHalfUp(mealRateExact, 2);

    const rows = members.map((m) => {
      const paid = roundHalfUp(expenses.filter((e) => e.paidByMemberId === m.id).reduce((a, e) => a + Number(e.amount || 0), 0), 2);
      const initBal = getPeriodInitialBalance(pid, m);
      const deposit = roundHalfUp(initBal + paid, 2);
      const mMeals = mealsByMember.get(m.id) || 0;
      const cost = roundHalfUp(totalMeals > 0 ? mealRateExact * mMeals : 0, 2);
      const due = roundHalfUp(cost - deposit, 2);
      return { member: m, initBal, paid, deposit, mMeals, cost, due };
    });

    return { totalExpense, totalMeals, mealRateDisplay, rows, expenses, mealEntries, partByEntry };
  }

  function renderAll() {
    if (!state.data) return;
    const periods = [...(state.data.mealPeriods || [])].sort((a, b) => b.startDate - a.startDate);
    dom.periodSelect.innerHTML = periods.length
      ? periods.map((p) => `<option value="${p.id}" ${p.id === state.selectedPeriodId ? "selected" : ""}>${escapeHtml(p.periodName)}</option>`).join("")
      : `<option value="">কোনো Period নেই</option>`;

    const summary = calculateActiveSummary();
    renderOverview(summary);
    renderExpenses(summary);
    renderMeals(summary);
    renderMembers();
    renderPeriods();
    renderSettings();
  }

  function renderOverview(summary) {
    const activeMembersCount = (state.data.teamMembers || []).filter((m) => m.isActive).length;
    const ownerId = state.data.messOwner?.memberId || null;
    dom.overviewKpiGrid.innerHTML = `
      <div class="kpi-card"><div class="kpi-label">মোট বাজার খরচ</div><div class="kpi-val">${escapeHtml(formatMoney(summary.totalExpense))}</div></div>
      <div class="kpi-card"><div class="kpi-label">মোট মিল সংখ্যা</div><div class="kpi-val">${summary.totalMeals}</div></div>
      <div class="kpi-card"><div class="kpi-label">মিল রেট (Rate)</div><div class="kpi-val">${escapeHtml(formatMoney(summary.mealRateDisplay))}</div></div>
      <div class="kpi-card"><div class="kpi-label">সক্রিয় সদস্য</div><div class="kpi-val">${activeMembersCount}</div></div>
    `;

    dom.overviewSummaryTbody.innerHTML = summary.rows.map((r) => {
      const cls = r.due < 0 ? "text-green" : r.due > 0 ? "text-red" : "";
      const dueLabel = r.due < 0
        ? `-${formatMoney(Math.abs(r.due))} (পাবে)`
        : r.due > 0
          ? `+${formatMoney(r.due)} (দেবে)`
          : "Settled";
      const ownerTag = ownerId === r.member.id ? " · মেস মালিক" : "";
      return `
        <tr>
          <td><strong>${escapeHtml(r.member.name)}</strong>${r.member.isActive ? "" : " (Inactive)"}${escapeHtml(ownerTag)}</td>
          <td class="num">${escapeHtml(formatMoney(r.initBal))}</td>
          <td class="num">${escapeHtml(formatMoney(r.paid))}</td>
          <td class="num">${r.mMeals}</td>
          <td class="num">${escapeHtml(formatMoney(r.cost))}</td>
          <td class="num ${cls}">${escapeHtml(dueLabel)}</td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="6">কোনো সদস্য পাওয়া যায়নি।</td></tr>`;
  }

  function renderExpenses(summary) {
    const membersMap = new Map((state.data.teamMembers || []).map((m) => [m.id, m]));
    dom.adminExpenseMemberFilter.innerHTML = `<option value="all">সকল সদস্য</option>` +
      (state.data.teamMembers || []).map((m) => `<option value="${m.id}" ${String(m.id) === state.expenseMemberFilter ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("");

    const q = state.expenseSearch.trim().toLowerCase();
    const list = summary.expenses
      .filter((e) => {
        if (state.expenseMemberFilter !== "all" && String(e.paidByMemberId) !== state.expenseMemberFilter) return false;
        if (q) return e.description.toLowerCase().includes(q) || (e.notes || "").toLowerCase().includes(q);
        return true;
      })
      .sort((a, b) => b.date - a.date || b.id - a.id);

    dom.adminExpensesTbody.innerHTML = list.map((e) => `
      <tr>
        <td>${escapeHtml(formatUtcDate(e.date))}</td>
        <td>
          <strong>${escapeHtml(e.description)}</strong>
          ${e.notes ? `<div class="item-meta">${escapeHtml(e.notes)}</div>` : ""}
        </td>
        <td>${escapeHtml(membersMap.get(e.paidByMemberId)?.name || "Unknown")}</td>
        <td class="num">${escapeHtml(formatMoney(e.amount))}</td>
        <td class="actions-col">
          <button type="button" class="btn btn-outline btn-sm" data-edit-exp="${e.id}">Edit</button>
          <button type="button" class="btn btn-danger-outline btn-sm" data-del-exp="${e.id}">Delete</button>
        </td>
      </tr>
    `).join("") || `<tr><td colspan="5">এই Period-এ কোনো বাজার খরচ নেই।</td></tr>`;

    dom.adminExpensesTbody.querySelectorAll("[data-edit-exp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const exp = summary.expenses.find((x) => x.id === Number(btn.dataset.editExp));
        if (exp) openExpenseModal(exp);
      });
    });

    dom.adminExpensesTbody.querySelectorAll("[data-del-exp]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("এই বাজার এন্ট্রিটি মুছে ফেলতে চান?")) return;
        try {
          const r = await apiPost("delete_expense", { id: Number(btn.dataset.delExp) });
          showToast("success", r.message);
          await loadAdminState();
        } catch (err) {
          showToast("error", err.message);
        }
      });
    });
  }

  function renderMeals(summary) {
    const membersMap = new Map((state.data.teamMembers || []).map((m) => [m.id, m]));
    const list = [...summary.mealEntries].sort((a, b) => b.date - a.date || b.id - a.id);
    const sessionLabel = (s) => s === "BREAKFAST" ? "সকাল (Breakfast)" : s === "LUNCH" ? "দুপুর (Lunch)" : "রাত (Dinner)";

    dom.adminMealsList.innerHTML = list.map((me) => {
      const pIds = summary.partByEntry.get(me.id) || [];
      const names = pIds.map((id) => membersMap.get(id)?.name).filter(Boolean);
      return `
        <div class="item-card">
          <div>
            <div class="item-title">${escapeHtml(formatUtcDate(me.date))} · ${escapeHtml(sessionLabel(me.mealSession))} (${names.length} টি মিল)</div>
            <div class="item-meta">${names.map(escapeHtml).join(" · ") || "কোনো সদস্য নেই"}</div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-outline btn-sm" data-edit-meal="${me.id}">Edit</button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-del-meal="${me.id}">Delete</button>
          </div>
        </div>
      `;
    }).join("") || `<p class="panel-sub">এই Period-এ কোনো মিল এন্ট্রি নেই।</p>`;

    dom.adminMealsList.querySelectorAll("[data-edit-meal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const me = summary.mealEntries.find((x) => x.id === Number(btn.dataset.editMeal));
        if (me) openMealModal(me, summary.partByEntry.get(me.id) || []);
      });
    });

    dom.adminMealsList.querySelectorAll("[data-del-meal]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("এই মিল এন্ট্রিটি মুছে ফেলতে চান?")) return;
        try {
          const r = await apiPost("delete_meal", { id: Number(btn.dataset.delMeal) });
          showToast("success", r.message);
          await loadAdminState();
        } catch (err) {
          showToast("error", err.message);
        }
      });
    });
  }

  function renderMembers() {
    const members = state.data.teamMembers || [];
    const periodName = getActivePeriodName();
    const ownerId = state.data.messOwner?.memberId || null;
    if (dom.membersPeriodInitCol) {
      dom.membersPeriodInitCol.textContent = `Initial (${periodName})`;
    }

    dom.adminMembersTbody.innerHTML = members.map((m) => {
      const periodBal = getPeriodInitialBalance(state.selectedPeriodId, m);
      const ownerTag = ownerId === m.id ? " · মেস মালিক" : "";
      return `
        <tr>
          <td><strong>${escapeHtml(m.name)}</strong>${escapeHtml(ownerTag)}</td>
          <td class="num">${escapeHtml(formatMoney(periodBal))}</td>
          <td>${m.isActive ? `<span class="text-green">Active</span>` : `<span class="text-red">Inactive</span>`}</td>
          <td class="actions-col">
            <button type="button" class="btn btn-outline btn-sm" data-advance-member="${m.id}">+ জমা</button>
            <button type="button" class="btn btn-outline btn-sm" data-toggle-member="${m.id}">${m.isActive ? "Deactivate" : "Activate"}</button>
            <button type="button" class="btn btn-outline btn-sm" data-edit-member="${m.id}">Edit</button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-del-member="${m.id}">Delete</button>
          </td>
        </tr>
      `;
    }).join("") || `<tr><td colspan="4">কোনো সদস্য নেই।</td></tr>`;

    dom.adminMembersTbody.querySelectorAll("[data-advance-member]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openAdvanceDepositModal(Number(btn.dataset.advanceMember));
      });
    });

    dom.adminMembersTbody.querySelectorAll("[data-toggle-member]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const m = members.find((x) => x.id === Number(btn.dataset.toggleMember));
        if (!m) return;
        try {
          const r = await apiPost("toggle_member_active", { id: m.id, isActive: !m.isActive });
          showToast("success", r.message);
          await loadAdminState();
        } catch (err) { showToast("error", err.message); }
      });
    });

    dom.adminMembersTbody.querySelectorAll("[data-edit-member]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = members.find((x) => x.id === Number(btn.dataset.editMember));
        if (m) openMemberModal(m);
      });
    });

    dom.adminMembersTbody.querySelectorAll("[data-del-member]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("সদস্যটি মুছে ফেলতে চান? (বাজার বা মিল থাকলে ডিলিট হবে না)")) return;
        try {
          const r = await apiPost("delete_member", { id: Number(btn.dataset.delMember) });
          showToast("success", r.message);
          await loadAdminState();
        } catch (err) { showToast("error", err.message); }
      });
    });
  }

  function renderPeriods() {
    const periods = [...(state.data.mealPeriods || [])].sort((a, b) => b.startDate - a.startDate);
    const defaultPid = state.data.appSettings?.lastSelectedPeriodId;

    dom.adminPeriodsList.innerHTML = periods.map((p) => `
      <div class="item-card">
        <div>
          <div class="item-title">${escapeHtml(p.periodName)} ${p.id === defaultPid ? "· Default Active" : ""}</div>
          <div class="item-meta">${escapeHtml(formatUtcDate(p.startDate))} – ${escapeHtml(formatUtcDate(p.endDate))}</div>
        </div>
        <div class="btn-row">
          ${p.id !== defaultPid ? `<button type="button" class="btn btn-outline btn-sm" data-active-period="${p.id}">Set Default</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" data-edit-period="${p.id}">Edit</button>
          <button type="button" class="btn btn-danger-outline btn-sm" data-del-period="${p.id}">Delete</button>
        </div>
      </div>
    `).join("") || `<p class="panel-sub">কোনো Period নেই।</p>`;

    dom.adminPeriodsList.querySelectorAll("[data-active-period]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          const r = await apiPost("set_active_period", { id: Number(btn.dataset.activePeriod) });
          showToast("success", r.message);
          await loadAdminState();
        } catch (err) { showToast("error", err.message); }
      });
    });

    dom.adminPeriodsList.querySelectorAll("[data-edit-period]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = periods.find((x) => x.id === Number(btn.dataset.editPeriod));
        if (p) openPeriodModal(p);
      });
    });

    dom.adminPeriodsList.querySelectorAll("[data-del-period]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("সতর্কতা! এই Period মুছে ফেললে এর ভেতরের সমস্ত বাজার ও মিলের হিসাব স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?")) return;
        try {
          const r = await apiPost("delete_period", { id: Number(btn.dataset.delPeriod) });
          showToast("success", r.message);
          await loadAdminState();
        } catch (err) { showToast("error", err.message); }
      });
    });
  }

  function renderSettings() {
    const members = state.data.teamMembers || [];
    const owner = state.data.messOwner || {};
    if (dom.ownerMemberSelect) {
      dom.ownerMemberSelect.innerHTML = `<option value="">-- মেস মালিক নির্বাচন করুন --</option>` +
        members.map((m) => `<option value="${m.id}" ${owner.memberId === m.id ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("");
    }
    if (dom.ownerUpiInput) dom.ownerUpiInput.value = owner.upiId || "";
    if (dom.ownerMobileInput) dom.ownerMobileInput.value = owner.mobileNumber || "";

    dom.profileNameInput.value = state.data.userProfile?.name || "";
    dom.profileMobileInput.value = state.data.userProfile?.mobileNumber || "";
    dom.settingsCurrencyInput.value = state.data.appSettings?.currencySymbol || "₹";
    dom.settingsThemeSelect.value = state.data.appSettings?.theme || "LIGHT";

    const periods = state.data.mealPeriods || [];
    dom.settingsDefaultPeriodSelect.innerHTML = periods.map((p) =>
      `<option value="${p.id}" ${p.id === state.data.appSettings?.lastSelectedPeriodId ? "selected" : ""}>${escapeHtml(p.periodName)}</option>`
    ).join("");

    dom.uploadTokenEnabledChk.checked = Boolean(state.admin?.uploadTokenEnabled);
    dom.uploadApiTokenField.value = state.admin?.uploadApiToken || "";
    const uploadUrl = new URL("upload.php", window.location.href).href;
    dom.uploadEndpointField.value = uploadUrl;
  }

  // Modals
  function openModal(title, html) {
    dom.modalTitle.textContent = title;
    dom.modalBody.innerHTML = html;
    dom.modalBackdrop.classList.remove("hidden");
  }

  function closeModal() {
    dom.modalBackdrop.classList.add("hidden");
  }

  function openExpenseModal(existing = null) {
    const members = state.data.teamMembers || [];
    if (!state.selectedPeriodId || members.length === 0) {
      showToast("error", "প্রথমে কমপক্ষে একটি Period এবং একজন সদস্য যোগ করুন।");
      return;
    }
    openModal(existing ? "বাজার এন্ট্রি এডিট করুন" : "নতুন বাজার এন্ট্রি", `
      <form id="modalExpenseForm" class="stack-form">
        <div class="form-row-2">
          <div class="form-group">
            <label>তারিখ (Date)</label>
            <input type="date" name="date" required value="${epochMsToDateInput(existing?.date)}" />
          </div>
          <div class="form-group">
            <label>টাকা (Amount)</label>
            <input type="number" step="0.01" min="0.01" name="amount" required value="${existing ? escapeHtml(existing.amount) : ""}" placeholder="120.00" />
          </div>
        </div>
        <div class="form-group">
          <label>বাজারের বিবরণ (Description)</label>
          <input type="text" name="description" required value="${existing ? escapeHtml(existing.description) : ""}" placeholder="চাল, ডাল, মাছ, সবজি..." />
        </div>
        <div class="form-group">
          <label>কে টাকা দিয়েছে (Paid By)</label>
          <select name="paidByMemberId" required>
            ${members.map((m) => `<option value="${m.id}" ${existing && existing.paidByMemberId === m.id ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>নোট (Notes - Optional)</label>
          <input type="text" name="notes" value="${existing ? escapeHtml(existing.notes) : ""}" placeholder="অতিরিক্ত তথ্য" />
        </div>
        <button type="submit" class="btn btn-primary">${existing ? "আপডেট করুন" : "সংরক্ষণ করুন"}</button>
      </form>
    `);

    document.getElementById("modalExpenseForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await apiPost(existing ? "update_expense" : "create_expense", {
          id: existing?.id,
          periodId: state.selectedPeriodId,
          date: dateInputToEpochMs(fd.get("date")),
          amount: Number(fd.get("amount")),
          description: fd.get("description"),
          paidByMemberId: Number(fd.get("paidByMemberId")),
          notes: fd.get("notes"),
        });
        closeModal();
        showToast("success", res.message);
        await loadAdminState();
      } catch (err) { showToast("error", err.message); }
    });
  }

  function openMealModal(existing = null, selectedMemberIds = null) {
    const members = state.data.teamMembers || [];
    if (!state.selectedPeriodId || members.length === 0) {
      showToast("error", "প্রথমে কমপক্ষে একটি Period এবং একজন সদস্য যোগ করুন।");
      return;
    }
    const defaultChecked = new Set(selectedMemberIds ?? members.filter((m) => m.isActive).map((m) => m.id));
    openModal(existing ? "মিল এন্ট্রি এডিট করুন" : "নতুন মিল এন্ট্রি", `
      <form id="modalMealForm" class="stack-form">
        <div class="form-row-2">
          <div class="form-group">
            <label>তারিখ (Date)</label>
            <input type="date" name="date" required value="${epochMsToDateInput(existing?.date)}" />
          </div>
          <div class="form-group">
            <label>মিল সেশন (Session)</label>
            <select name="mealSession" required>
              <option value="BREAKFAST" ${existing?.mealSession === "BREAKFAST" ? "selected" : ""}>সকাল (BREAKFAST)</option>
              <option value="LUNCH" ${existing?.mealSession === "LUNCH" ? "selected" : ""}>দুপুর (LUNCH)</option>
              <option value="DINNER" ${!existing || existing.mealSession === "DINNER" ? "selected" : ""}>রাত (DINNER)</option>
            </select>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-outline btn-sm" id="selectAllActiveBtn">Select All Active</button>
          <button type="button" class="btn btn-outline btn-sm" id="clearAllMembersBtn">Clear All</button>
        </div>
        <div class="participant-grid">
          ${members.map((m) => `
            <label class="participant-check">
              <input type="checkbox" name="memberIds" value="${m.id}" data-active="${m.isActive ? "1" : "0"}" ${defaultChecked.has(m.id) ? "checked" : ""} />
              <span>${escapeHtml(m.name)}</span>
            </label>
          `).join("")}
        </div>
        <button type="submit" class="btn btn-primary">${existing ? "আপডেট করুন" : "সংরক্ষণ করুন"}</button>
      </form>
    `);

    const form = document.getElementById("modalMealForm");
    document.getElementById("selectAllActiveBtn").addEventListener("click", () => {
      form.querySelectorAll('input[name="memberIds"]').forEach((cb) => { cb.checked = cb.dataset.active === "1"; });
    });
    document.getElementById("clearAllMembersBtn").addEventListener("click", () => {
      form.querySelectorAll('input[name="memberIds"]').forEach((cb) => { cb.checked = false; });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const checked = Array.from(form.querySelectorAll('input[name="memberIds"]:checked')).map((cb) => Number(cb.value));
      try {
        const res = await apiPost(existing ? "update_meal" : "create_meal", {
          id: existing?.id,
          periodId: state.selectedPeriodId,
          date: dateInputToEpochMs(fd.get("date")),
          mealSession: fd.get("mealSession"),
          memberIds: checked,
        });
        closeModal();
        showToast("success", res.message);
        await loadAdminState();
      } catch (err) { showToast("error", err.message); }
    });
  }

  function openMemberModal(existing = null) {
    const periodName = getActivePeriodName();
    const existingBal = existing ? getPeriodInitialBalance(state.selectedPeriodId, existing) : 0;
    const owner = state.data?.messOwner || {};
    const ownerMember = owner.memberId
      ? (state.data.teamMembers || []).find((m) => m.id === owner.memberId) || null
      : null;
    const showOwnerSync = Boolean(ownerMember && (!existing || existing.id !== ownerMember.id));

    openModal(existing ? "সদস্য এডিট করুন" : "নতুন সদস্য যোগ করুন", `
      <form id="modalMemberForm" class="stack-form">
        <div class="form-group">
          <label>সদস্যের নাম</label>
          <input type="text" name="name" required value="${existing ? escapeHtml(existing.name) : ""}" placeholder="সদস্যের নাম" />
        </div>
        <div class="form-group">
          <label>Initial Balance (${escapeHtml(periodName)} — এই মাসের জমা)</label>
          <input type="number" step="0.01" name="initialBalance" value="${escapeHtml(existingBal)}" />
        </div>
        ${showOwnerSync ? `
          <label class="checkbox-row">
            <input type="checkbox" name="adjustMessOwner" checked />
            <span>জমা পরিবর্তন হলে মেস মালিক (${escapeHtml(ownerMember.name)})-এর জমা থেকে সমন্বয় করুন</span>
          </label>
        ` : ""}
        <label class="checkbox-row">
          <input type="checkbox" name="isActive" ${!existing || existing.isActive ? "checked" : ""} />
          <span>Active Member (সক্রিয় সদস্য)</span>
        </label>
        <button type="submit" class="btn btn-primary">${existing ? "আপডেট করুন" : "যোগ করুন"}</button>
      </form>
    `);

    document.getElementById("modalMemberForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const adjustCb = e.target.querySelector('input[name="adjustMessOwner"]');
      try {
        const res = await apiPost(existing ? "update_member" : "create_member", {
          id: existing?.id,
          periodId: state.selectedPeriodId,
          name: fd.get("name"),
          initialBalance: Number(fd.get("initialBalance") || 0),
          isActive: e.target.querySelector('input[name="isActive"]').checked,
          adjustMessOwner: adjustCb ? adjustCb.checked : true,
        });
        closeModal();
        showToast("success", res.message);
        await loadAdminState();
      } catch (err) { showToast("error", err.message); }
    });
  }

  function openAdvanceDepositModal(preselectMemberId = null) {
    const members = state.data?.teamMembers || [];
    if (!state.selectedPeriodId || members.length === 0) {
      showToast("error", "প্রথমে কমপক্ষে একটি Period এবং একজন সদস্য যোগ করুন।");
      return;
    }
    const periodName = getActivePeriodName();
    const owner = state.data?.messOwner || {};
    const ownerMember = owner.memberId ? members.find((m) => m.id === owner.memberId) || null : null;
    const defaultMemberId = preselectMemberId || members.find((m) => !ownerMember || m.id !== ownerMember.id)?.id || members[0].id;

    openModal(`অগ্রিম জমা এন্ট্রি — ${periodName}`, `
      <form id="modalAdvanceForm" class="stack-form">
        <div class="form-group">
          <label>কোন সদস্য টাকা জমা দিচ্ছে</label>
          <select name="memberId" id="advMemberSelect" required>
            ${members.map((m) => `<option value="${m.id}" ${m.id === defaultMemberId ? "selected" : ""}>${escapeHtml(m.name)}${ownerMember && ownerMember.id === m.id ? " (মেস মালিক)" : ""}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>অগ্রিম জমার পরিমাণ (Amount)</label>
          <input type="number" step="0.01" min="0.01" name="amount" id="advAmountInput" required placeholder="100" />
        </div>
        <label class="checkbox-row" id="advOwnerDeductRow">
          <input type="checkbox" name="deductFromOwner" id="advDeductOwnerChk" checked />
          <span id="advOwnerDeductLabel">মেস মালিকের Initial জমা থেকে মাইনাস করুন</span>
        </label>
        <div id="advPreviewBox" style="padding:10px 12px;border-radius:10px;background:var(--surface-alt);border:1px solid var(--border);font-size:12px;line-height:1.6;"></div>
        <button type="submit" class="btn btn-primary">অগ্রিম জমা সংরক্ষণ করুন</button>
      </form>
    `);

    const memberSel = document.getElementById("advMemberSelect");
    const amtInput = document.getElementById("advAmountInput");
    const deductRow = document.getElementById("advOwnerDeductRow");
    const deductChk = document.getElementById("advDeductOwnerChk");
    const deductLabel = document.getElementById("advOwnerDeductLabel");
    const previewBox = document.getElementById("advPreviewBox");

    const updatePreview = () => {
      const mid = Number(memberSel.value);
      const member = members.find((m) => m.id === mid);
      const amt = Math.max(0, Number(amtInput.value) || 0);
      const memberCur = member ? getPeriodInitialBalance(state.selectedPeriodId, member) : 0;
      const memberNew = roundHalfUp(memberCur + amt, 2);
      const canDeduct = Boolean(ownerMember && member && ownerMember.id !== member.id);

      deductRow.style.display = canDeduct ? "flex" : "none";
      if (canDeduct) {
        deductLabel.textContent = `মেস মালিক (${ownerMember.name})-এর Initial জমা থেকে -${formatMoney(amt)} মাইনাস করুন`;
      }

      let html = `<div><strong>${escapeHtml(member?.name || "")}:</strong> Initial ${escapeHtml(formatMoney(memberCur))} → <strong>${escapeHtml(formatMoney(memberNew))}</strong></div>`;
      if (canDeduct && deductChk.checked) {
        const ownerCur = getPeriodInitialBalance(state.selectedPeriodId, ownerMember);
        const ownerNew = roundHalfUp(ownerCur - amt, 2);
        html += `<div style="margin-top:4px;color:var(--danger);"><strong>মেস মালিক (${escapeHtml(ownerMember.name)}):</strong> Initial ${escapeHtml(formatMoney(ownerCur))} → <strong>${escapeHtml(formatMoney(ownerNew))}</strong></div>`;
      } else if (!ownerMember) {
        html += `<div style="margin-top:4px;color:var(--muted);">টিপস: সেটিংস থেকে মেস মালিক নির্বাচন করলে তার Initial জমা অটোমেটিক মাইনাস হবে।</div>`;
      }
      previewBox.innerHTML = html;
    };

    memberSel.addEventListener("change", updatePreview);
    amtInput.addEventListener("input", updatePreview);
    deductChk.addEventListener("change", updatePreview);
    updatePreview();

    document.getElementById("modalAdvanceForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiPost("record_advance_deposit", {
          periodId: state.selectedPeriodId,
          memberId: Number(memberSel.value),
          amount: Number(amtInput.value),
          deductFromOwner: deductChk.checked,
        });
        closeModal();
        showToast("success", res.message);
        await loadAdminState();
      } catch (err) { showToast("error", err.message); }
    });
  }

  function openPeriodModal(existing = null) {
    const now = new Date();
    const firstDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const lastDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0);
    openModal(existing ? "Period এডিট করুন" : "নতুন Period তৈরি করুন", `
      <form id="modalPeriodForm" class="stack-form">
        <div class="form-group">
          <label>Period Name (যেমন: December 2026)</label>
          <input type="text" name="periodName" required value="${existing ? escapeHtml(existing.periodName) : ""}" placeholder="January 2027" />
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label>শুরুর তারিখ (Start Date)</label>
            <input type="date" name="startDate" required value="${epochMsToDateInput(existing?.startDate || firstDay)}" />
          </div>
          <div class="form-group">
            <label>শেষের তারিখ (End Date)</label>
            <input type="date" name="endDate" required value="${epochMsToDateInput(existing?.endDate || lastDay)}" />
          </div>
        </div>
        ${existing ? "" : `
          <label class="checkbox-row">
            <input type="checkbox" name="setActive" checked />
            <span>এটি Default Active Period হিসেবে সেট করুন</span>
          </label>
        `}
        <button type="submit" class="btn btn-primary">${existing ? "আপডেট করুন" : "তৈরি করুন"}</button>
      </form>
    `);

    document.getElementById("modalPeriodForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        const res = await apiPost(existing ? "update_period" : "create_period", {
          id: existing?.id,
          periodName: fd.get("periodName"),
          startDate: dateInputToEpochMs(fd.get("startDate")),
          endDate: dateInputToEpochMs(fd.get("endDate")),
          setActive: e.target.querySelector('input[name="setActive"]')?.checked || false,
        });
        closeModal();
        showToast("success", res.message);
        await loadAdminState();
      } catch (err) { showToast("error", err.message); }
    });
  }

  // Navigation
  const sectionLabels = {
    overview: "ড্যাশবোর্ড (Overview)",
    expenses: "বাজার এন্ট্রি (Market Expenses)",
    meals: "মিল এন্ট্রি (Meal Entries)",
    members: "সদস্য তালিকা (Team Members)",
    periods: "সময়কাল (Meal Periods)",
    settings: "সেটিংস, ব্যাকআপ ও সিকিউরিটি",
  };

  function switchSection(sec) {
    state.activeSection = sec;
    dom.sectionHeading.textContent = sectionLabels[sec] || sec;
    document.querySelectorAll(".admin-section").forEach((el) => {
      el.classList.toggle("hidden", el.dataset.sec !== sec);
    });
    document.querySelectorAll("[data-section]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.section === sec);
    });
  }

  document.querySelectorAll("[data-section]").forEach((btn) => {
    btn.addEventListener("click", () => switchSection(btn.dataset.section));
  });

  dom.periodSelect?.addEventListener("change", (e) => {
    state.selectedPeriodId = Number(e.target.value) || null;
    renderAll();
  });

  dom.adminExpenseSearch?.addEventListener("input", (e) => {
    state.expenseSearch = e.target.value || "";
    renderExpenses(calculateActiveSummary());
  });

  dom.adminExpenseMemberFilter?.addEventListener("change", (e) => {
    state.expenseMemberFilter = e.target.value || "all";
    renderExpenses(calculateActiveSummary());
  });

  document.getElementById("quickAddExpenseBtn")?.addEventListener("click", () => openExpenseModal());
  document.getElementById("openNewExpenseModalBtn")?.addEventListener("click", () => openExpenseModal());
  document.getElementById("quickAddMealBtn")?.addEventListener("click", () => openMealModal());
  document.getElementById("openNewMealModalBtn")?.addEventListener("click", () => openMealModal());
  document.getElementById("quickAddAdvanceBtn")?.addEventListener("click", () => openAdvanceDepositModal());
  document.getElementById("openAdvanceDepositModalBtn")?.addEventListener("click", () => openAdvanceDepositModal());
  document.getElementById("openNewMemberModalBtn")?.addEventListener("click", () => openMemberModal());
  document.getElementById("openNewPeriodModalBtn")?.addEventListener("click", () => openPeriodModal());

  dom.modalCloseBtn?.addEventListener("click", closeModal);
  dom.modalBackdrop?.addEventListener("click", (e) => { if (e.target === dom.modalBackdrop) closeModal(); });

  // Settings Handlers
  dom.backupUploadForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const file = dom.backupFileInput.files?.[0];
    if (!file) return;
    if (!confirm("নতুন JSON ব্যাকআপ আপলোড করলে বর্তমান MySQL ডেটা প্রতিস্থাপিত হবে। এগিয়ে যেতে চান?")) return;

    dom.backupUploadBtn.disabled = true;
    dom.backupUploadBtn.textContent = "আপলোড ও সিঙ্ক হচ্ছে...";
    try {
      const fd = new FormData();
      fd.append("backup_file", file);
      fd.append("csrf_token", CSRF_TOKEN);
      const res = await fetch("upload.php", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Upload failed.");

      dom.uploadResultBox.className = "alert alert-success";
      dom.uploadResultBox.textContent = `${json.messageBn || json.message} (Members: ${json.summary?.members}, Expenses: ${json.summary?.expenses}, Meals: ${json.summary?.meals})`;
      dom.backupFileInput.value = "";
      showToast("success", json.messageBn || json.message);
      await loadAdminState();
    } catch (err) {
      dom.uploadResultBox.className = "alert alert-error";
      dom.uploadResultBox.textContent = err.message;
      showToast("error", err.message);
    } finally {
      dom.backupUploadBtn.disabled = false;
      dom.backupUploadBtn.textContent = "আপলোড ও MySQL সিঙ্ক করুন";
    }
  });

  dom.copyTokenBtn?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(dom.uploadApiTokenField.value);
      showToast("success", "API Token কপি হয়েছে।");
    } catch (_) {
      dom.uploadApiTokenField.select();
      document.execCommand("copy");
      showToast("success", "API Token কপি হয়েছে।");
    }
  });

  dom.saveTokenSettingsBtn?.addEventListener("click", async () => {
    try {
      const r = await apiPost("update_upload_token", { enabled: dom.uploadTokenEnabledChk.checked, regenerate: false });
      showToast("success", r.message);
      await loadAdminState();
    } catch (err) { showToast("error", err.message); }
  });

  dom.regenerateTokenBtn?.addEventListener("click", async () => {
    if (!confirm("নতুন API Token তৈরি করলে পুরনো টোকেন আর কাজ করবে না। নিশ্চিত?")) return;
    try {
      const r = await apiPost("update_upload_token", { enabled: dom.uploadTokenEnabledChk.checked, regenerate: true });
      showToast("success", r.message);
      await loadAdminState();
    } catch (err) { showToast("error", err.message); }
  });

  dom.messOwnerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const r = await apiPost("update_mess_owner", {
        memberId: dom.ownerMemberSelect.value ? Number(dom.ownerMemberSelect.value) : null,
        upiId: dom.ownerUpiInput.value,
        mobileNumber: dom.ownerMobileInput.value,
      });
      showToast("success", r.message);
      await loadAdminState();
    } catch (err) { showToast("error", err.message); }
  });

  dom.profileForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const r = await apiPost("update_profile", {
        name: dom.profileNameInput.value,
        mobileNumber: dom.profileMobileInput.value,
      });
      showToast("success", r.message);
      await loadAdminState();
    } catch (err) { showToast("error", err.message); }
  });

  dom.appSettingsForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const r = await apiPost("update_settings", {
        currencySymbol: dom.settingsCurrencyInput.value,
        theme: dom.settingsThemeSelect.value,
        lastSelectedPeriodId: Number(dom.settingsDefaultPeriodSelect.value) || null,
      });
      showToast("success", r.message);
      await loadAdminState();
    } catch (err) { showToast("error", err.message); }
  });

  dom.changePasswordForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const r = await apiPost("change_password", {
        newUsername: dom.newAdminUsername.value,
        currentPassword: dom.currentAdminPassword.value,
        newPassword: dom.newAdminPassword.value,
      });
      dom.currentAdminPassword.value = "";
      dom.newAdminPassword.value = "";
      showToast("success", r.message);
    } catch (err) { showToast("error", err.message); }
  });

  dom.clearCacheBtn?.addEventListener("click", async () => {
    try {
      const r = await apiPost("clear_cache");
      showToast("success", r.message);
    } catch (err) { showToast("error", err.message); }
  });

  dom.adminThemeBtn?.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark");
    try { localStorage.setItem("messv2_theme", isDark ? "DARK" : "LIGHT"); } catch (_) {}
  });

  try {
    if (localStorage.getItem("messv2_theme") === "DARK") {
      document.documentElement.classList.add("dark");
    }
  } catch (_) {}

  loadAdminState();
})();
