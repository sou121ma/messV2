import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Copy,
  Download,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  ShoppingBag,
  Trash2,
  Upload,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  calculatePeriodSummary,
  dateInputToEpochMs,
  epochMsToDateInput,
  formatCompactRupee,
  formatDateWithBengaliDayUtc,
  formatPeriodRangeUtc,
  formatRupee,
  formatSignedBalance,
  getPeriodInitialBalance,
  normalizeMesserHisabJson,
  serializeToAndroidBackupJson,
  type MarketExpense,
  type MealEntry,
  type MealPeriod,
  type MealSession,
  type MesserHisabData,
  type TeamMember,
} from '../types/mess';

interface AdminPanelProps {
  data: MesserHisabData;
  onUpdateData: (updater: (prev: MesserHisabData) => MesserHisabData) => void;
  onResetToAttachedBackup: () => void;
  onSwitchToPublic: () => void;
}

type AdminSection = 'overview' | 'expenses' | 'meals' | 'members' | 'periods' | 'settings';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  data,
  onUpdateData,
  onResetToAttachedBackup,
  onSwitchToPublic,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [loginUser, setLoginUser] = useState('admin');
  const [loginPass, setLoginPass] = useState('Messer@2026');
  const [loginErr, setLoginErr] = useState('');
  const [savedCredentials, setSavedCredentials] = useState({ username: 'admin', password: '' });

  const [section, setSection] = useState<AdminSection>('overview');
  const sortedPeriods = useMemo(
    () => [...data.mealPeriods].sort((a, b) => b.startDate - a.startDate),
    [data.mealPeriods]
  );
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(
    data.appSettings.lastSelectedPeriodId ?? sortedPeriods[0]?.id ?? null
  );
  const effectivePeriodId = useMemo(() => {
    if (selectedPeriodId && sortedPeriods.some((p) => p.id === selectedPeriodId)) return selectedPeriodId;
    return data.appSettings.lastSelectedPeriodId ?? sortedPeriods[0]?.id ?? null;
  }, [selectedPeriodId, sortedPeriods, data.appSettings.lastSelectedPeriodId]);

  const summary = useMemo(() => calculatePeriodSummary(data, effectivePeriodId), [data, effectivePeriodId]);
  const membersMap = useMemo(() => new Map(data.teamMembers.map((m) => [m.id, m])), [data.teamMembers]);
  const sym = data.appSettings.currencySymbol || '₹';

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4000);
  };

  // Filters
  const [expSearch, setExpSearch] = useState('');
  const [expMember, setExpMember] = useState('all');

  // Modals
  const [expenseModal, setExpenseModal] = useState<{ open: boolean; editing: MarketExpense | null }>({ open: false, editing: null });
  const [mealModal, setMealModal] = useState<{ open: boolean; editing: MealEntry | null; memberIds: number[] }>({
    open: false,
    editing: null,
    memberIds: [],
  });
  const [memberModal, setMemberModal] = useState<{ open: boolean; editing: TeamMember | null }>({ open: false, editing: null });
  const [advanceModal, setAdvanceModal] = useState<boolean>(false);
  const [periodModal, setPeriodModal] = useState<{ open: boolean; editing: MealPeriod | null }>({ open: false, editing: null });

  // Form states for modals
  const [expForm, setExpForm] = useState({ date: epochMsToDateInput(), amount: '', description: '', paidByMemberId: '', notes: '' });
  const [mealForm, setMealForm] = useState<{ date: string; mealSession: MealSession; memberIds: number[] }>({
    date: epochMsToDateInput(),
    mealSession: 'DINNER',
    memberIds: [],
  });
  const [memberForm, setMemberForm] = useState({ name: '', initialBalance: '0', isActive: true, adjustMessOwner: true });
  const [advanceForm, setAdvanceForm] = useState({ memberId: '', amount: '', deductFromOwner: true });
  const [periodForm, setPeriodForm] = useState({ periodName: '', startDate: epochMsToDateInput(), endDate: epochMsToDateInput(), setActive: true });

  // Settings form states
  const [profileName, setProfileName] = useState(data.userProfile.name);
  const [profileMobile, setProfileMobile] = useState(data.userProfile.mobileNumber);
  const [currencySymbol, setCurrencySymbol] = useState(data.appSettings.currencySymbol);
  const [defaultTheme, setDefaultTheme] = useState<'LIGHT' | 'DARK'>(data.appSettings.theme);
  const [defaultPeriod, setDefaultPeriod] = useState<string>(String(data.appSettings.lastSelectedPeriodId ?? ''));
  const [ownerMemberId, setOwnerMemberId] = useState<string>(
    data.messOwner.memberId ? String(data.messOwner.memberId) : ''
  );
  const [ownerUpiId, setOwnerUpiId] = useState(data.messOwner.upiId);
  const [ownerMobileNumber, setOwnerMobileNumber] = useState(data.messOwner.mobileNumber);
  const [tokenEnabled, setTokenEnabled] = useState(true);
  const [uploadToken, setUploadToken] = useState('mh_live_9e4c8a1f7b2d6e04a3b9c5f81d2e7a40');
  const [copiedToken, setCopiedToken] = useState(false);

  const activePeriodName = useMemo(
    () => sortedPeriods.find((p) => p.id === effectivePeriodId)?.periodName || 'Active Period',
    [sortedPeriods, effectivePeriodId]
  );

  useEffect(() => {
    setProfileName(data.userProfile.name);
    setProfileMobile(data.userProfile.mobileNumber);
    setCurrencySymbol(data.appSettings.currencySymbol);
    setDefaultTheme(data.appSettings.theme);
    setDefaultPeriod(String(data.appSettings.lastSelectedPeriodId ?? ''));
    setOwnerMemberId(data.messOwner.memberId ? String(data.messOwner.memberId) : '');
    setOwnerUpiId(data.messOwner.upiId);
    setOwnerMobileNumber(data.messOwner.mobileNumber);
  }, [data.userProfile, data.appSettings, data.messOwner]);

  const periodExpenses = useMemo(() => {
    const q = expSearch.trim().toLowerCase();
    return data.marketExpenses
      .filter((e) => e.periodId === effectivePeriodId)
      .filter((e) => (expMember === 'all' ? true : String(e.paidByMemberId) === expMember))
      .filter((e) => (!q ? true : e.description.toLowerCase().includes(q) || e.notes.toLowerCase().includes(q)))
      .sort((a, b) => b.date - a.date || b.id - a.id);
  }, [data.marketExpenses, effectivePeriodId, expMember, expSearch]);

  const periodMeals = useMemo(() => {
    const partMap = new Map<number, number[]>();
    for (const mp of data.mealParticipants) {
      const arr = partMap.get(mp.mealEntryId) || [];
      arr.push(mp.memberId);
      partMap.set(mp.mealEntryId, arr);
    }
    return data.mealEntries
      .filter((me) => me.periodId === effectivePeriodId)
      .sort((a, b) => b.date - a.date || b.id - a.id)
      .map((entry) => ({ entry, memberIds: partMap.get(entry.id) || [] }));
  }, [data.mealEntries, data.mealParticipants, effectivePeriodId]);

  const nextId = (items: Array<{ id: number }>) => items.reduce((max, x) => Math.max(max, x.id), 0) + 1;

  // Open modal helpers
  const openExpenseEditor = (editing: MarketExpense | null = null) => {
    if (!effectivePeriodId || data.teamMembers.length === 0) {
      notify('error', 'প্রথমে একটি Period এবং কমপক্ষে একজন সদস্য তৈরি করুন।');
      return;
    }
    setExpForm({
      date: epochMsToDateInput(editing?.date),
      amount: editing ? String(editing.amount) : '',
      description: editing?.description || '',
      paidByMemberId: String(editing?.paidByMemberId ?? data.teamMembers[0].id),
      notes: editing?.notes || '',
    });
    setExpenseModal({ open: true, editing });
  };

  const openMealEditor = (editing: MealEntry | null = null, existingMemberIds?: number[]) => {
    if (!effectivePeriodId || data.teamMembers.length === 0) {
      notify('error', 'প্রথমে একটি Period এবং কমপক্ষে একজন সদস্য তৈরি করুন।');
      return;
    }
    const ids = existingMemberIds ?? data.teamMembers.filter((m) => m.isActive).map((m) => m.id);
    setMealForm({
      date: epochMsToDateInput(editing?.date),
      mealSession: editing?.mealSession || 'DINNER',
      memberIds: ids,
    });
    setMealModal({ open: true, editing, memberIds: ids });
  };

  const openMemberEditor = (editing: TeamMember | null = null) => {
    const periodBal = editing ? getPeriodInitialBalance(data, effectivePeriodId, editing) : 0;
    setMemberForm({
      name: editing?.name || '',
      initialBalance: editing ? String(periodBal) : '0',
      isActive: editing ? editing.isActive : true,
      adjustMessOwner: true,
    });
    setMemberModal({ open: true, editing });
  };

  const openAdvanceDepositModal = (preselectMemberId?: number) => {
    if (!effectivePeriodId || data.teamMembers.length === 0) {
      notify('error', 'প্রথমে একটি Period এবং কমপক্ষে একজন সদস্য তৈরি করুন।');
      return;
    }
    const ownerId = data.messOwner.memberId;
    const defaultMember =
      (preselectMemberId ? data.teamMembers.find((m) => m.id === preselectMemberId) : null) ||
      data.teamMembers.find((m) => m.id !== ownerId) ||
      data.teamMembers[0];
    setAdvanceForm({
      memberId: String(defaultMember?.id ?? ''),
      amount: '',
      deductFromOwner: true,
    });
    setAdvanceModal(true);
  };

  const openPeriodEditor = (editing: MealPeriod | null = null) => {
    const now = new Date();
    const first = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const last = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0);
    setPeriodForm({
      periodName: editing?.periodName || '',
      startDate: epochMsToDateInput(editing?.startDate || first),
      endDate: epochMsToDateInput(editing?.endDate || last),
      setActive: !editing,
    });
    setPeriodModal({ open: true, editing });
  };

  // CRUD Mutations
  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expForm.amount);
    if (!expForm.description.trim() || !Number.isFinite(amt) || amt <= 0 || !effectivePeriodId) return;
    const dt = dateInputToEpochMs(expForm.date);
    const paidBy = Number(expForm.paidByMemberId);

    onUpdateData((prev) => {
      if (expenseModal.editing) {
        return {
          ...prev,
          exportedAt: Date.now(),
          marketExpenses: prev.marketExpenses.map((item) =>
            item.id === expenseModal.editing!.id
              ? { ...item, date: dt, amount: amt, description: expForm.description.trim(), paidByMemberId: paidBy, notes: expForm.notes.trim() }
              : item
          ),
        };
      }
      return {
        ...prev,
        exportedAt: Date.now(),
        marketExpenses: [
          ...prev.marketExpenses,
          {
            id: nextId(prev.marketExpenses),
            periodId: effectivePeriodId,
            date: dt,
            amount: amt,
            description: expForm.description.trim(),
            paidByMemberId: paidBy,
            notes: expForm.notes.trim(),
            createdAt: Date.now(),
          },
        ],
      };
    });
    setExpenseModal({ open: false, editing: null });
    notify('success', expenseModal.editing ? 'বাজার খরচ আপডেট হয়েছে।' : 'নতুন বাজার খরচ যোগ হয়েছে।');
  };

  const handleSaveMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectivePeriodId || mealForm.memberIds.length === 0) {
      notify('error', 'কমপক্ষে একজন সদস্য নির্বাচন করুন।');
      return;
    }
    const dt = dateInputToEpochMs(mealForm.date);

    onUpdateData((prev) => {
      if (mealModal.editing) {
        const entryId = mealModal.editing.id;
        const remainingParticipants = prev.mealParticipants.filter((mp) => mp.mealEntryId !== entryId);
        let nextPartId = nextId(prev.mealParticipants);
        const added = mealForm.memberIds.map((memberId) => ({ id: nextPartId++, mealEntryId: entryId, memberId }));
        return {
          ...prev,
          exportedAt: Date.now(),
          mealEntries: prev.mealEntries.map((me) =>
            me.id === entryId ? { ...me, date: dt, mealSession: mealForm.mealSession } : me
          ),
          mealParticipants: [...remainingParticipants, ...added],
        };
      }
      const newEntryId = nextId(prev.mealEntries);
      let nextPartId = nextId(prev.mealParticipants);
      const added = mealForm.memberIds.map((memberId) => ({ id: nextPartId++, mealEntryId: newEntryId, memberId }));
      return {
        ...prev,
        exportedAt: Date.now(),
        mealEntries: [
          ...prev.mealEntries,
          { id: newEntryId, periodId: effectivePeriodId, date: dt, mealSession: mealForm.mealSession, createdAt: Date.now() },
        ],
        mealParticipants: [...prev.mealParticipants, ...added],
      };
    });
    setMealModal({ open: false, editing: null, memberIds: [] });
    notify('success', mealModal.editing ? 'মিল এন্ট্রি আপডেট হয়েছে।' : 'নতুন মিল এন্ট্রি সংরক্ষিত হয়েছে।');
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberForm.name.trim()) return;
    const trimmedName = memberForm.name.trim();
    const bal = Math.round((Number(memberForm.initialBalance) || 0) * 100) / 100;
    let ownerNote = '';

    onUpdateData((prev) => {
      const targetPeriodId = effectivePeriodId ?? prev.appSettings.lastSelectedPeriodId;
      const upsertPeriodBal = (
        list: MesserHisabData['periodMemberBalances'],
        memberId: number,
        amount: number
      ): MesserHisabData['periodMemberBalances'] => {
        if (targetPeriodId === null) return list;
        const existingIdx = list.findIndex(
          (pb) => pb.periodId === targetPeriodId && pb.memberId === memberId
        );
        if (existingIdx >= 0) {
          return list.map((pb, idx) =>
            idx === existingIdx ? { ...pb, initialBalance: amount, updatedAt: Date.now() } : pb
          );
        }
        return [
          ...list,
          {
            id: nextId(list),
            periodId: targetPeriodId,
            memberId,
            initialBalance: amount,
            updatedAt: Date.now(),
          },
        ];
      };

      const applyOwnerDelta = (
        list: MesserHisabData['periodMemberBalances'],
        memberId: number,
        delta: number
      ): MesserHisabData['periodMemberBalances'] => {
        const ownerId = prev.messOwner.memberId;
        if (!memberForm.adjustMessOwner || targetPeriodId === null || !ownerId || ownerId === memberId || Math.abs(delta) < 0.005) {
          return list;
        }
        const ownerObj = prev.teamMembers.find((m) => m.id === ownerId);
        if (!ownerObj) return list;
        const tempData: MesserHisabData = { ...prev, periodMemberBalances: list };
        const ownerCur = getPeriodInitialBalance(tempData, targetPeriodId, ownerObj);
        const ownerNew = Math.round((ownerCur - delta) * 100) / 100;
        ownerNote = ` (মেস মালিক ${ownerObj.name}-এর Initial জমা: ${formatRupee(ownerNew, sym)})`;
        return upsertPeriodBal(list, ownerId, ownerNew);
      };

      if (memberModal.editing) {
        const editingId = memberModal.editing.id;
        const prevBal = getPeriodInitialBalance(prev, targetPeriodId, memberModal.editing);
        const delta = Math.round((bal - prevBal) * 100) / 100;
        let nextBalances = upsertPeriodBal(prev.periodMemberBalances, editingId, bal);
        nextBalances = applyOwnerDelta(nextBalances, editingId, delta);

        return {
          ...prev,
          exportedAt: Date.now(),
          teamMembers: prev.teamMembers.map((m) =>
            m.id === editingId
              ? {
                  ...m,
                  name: trimmedName,
                  initialBalance:
                    targetPeriodId === prev.appSettings.lastSelectedPeriodId ? bal : m.initialBalance,
                  isActive: memberForm.isActive,
                }
              : m
          ),
          periodMemberBalances: nextBalances,
          messOwner:
            prev.messOwner.memberId === editingId
              ? { ...prev.messOwner, memberName: trimmedName }
              : prev.messOwner,
        };
      }

      const newMemberId = nextId(prev.teamMembers);
      let nextBalances = upsertPeriodBal(prev.periodMemberBalances, newMemberId, bal);
      nextBalances = applyOwnerDelta(nextBalances, newMemberId, bal);

      return {
        ...prev,
        exportedAt: Date.now(),
        teamMembers: [
          ...prev.teamMembers,
          {
            id: newMemberId,
            name: trimmedName,
            initialBalance: bal,
            createdAt: Date.now(),
            isActive: memberForm.isActive,
          },
        ],
        periodMemberBalances: nextBalances,
      };
    });
    setMemberModal({ open: false, editing: null });
    notify(
      'success',
      (memberModal.editing
        ? `${activePeriodName}-এর জন্য সদস্যের তথ্য আপডেট হয়েছে।`
        : 'নতুন সদস্য যোগ করা হয়েছে।') + ownerNote
    );
  };

  const handleSaveAdvanceDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const mid = Number(advanceForm.memberId);
    const amt = Math.round((Number(advanceForm.amount) || 0) * 100) / 100;
    if (!effectivePeriodId || !mid || amt <= 0) {
      notify('error', 'সঠিক সদস্য এবং ০-এর বেশি অগ্রিম টাকার পরিমাণ দিন।');
      return;
    }

    const memberObj = data.teamMembers.find((m) => m.id === mid);
    if (!memberObj) return;

    const ownerId = data.messOwner.memberId;
    const ownerObj = ownerId ? data.teamMembers.find((m) => m.id === ownerId) || null : null;
    const willDeductOwner = Boolean(advanceForm.deductFromOwner && ownerObj && ownerObj.id !== mid);

    const memberCur = getPeriodInitialBalance(data, effectivePeriodId, memberObj);
    const memberNew = Math.round((memberCur + amt) * 100) / 100;
    const ownerCur = ownerObj ? getPeriodInitialBalance(data, effectivePeriodId, ownerObj) : 0;
    const ownerNew = Math.round((ownerCur - amt) * 100) / 100;

    onUpdateData((prev) => {
      const upsertBal = (
        list: MesserHisabData['periodMemberBalances'],
        targetMemberId: number,
        amount: number
      ): MesserHisabData['periodMemberBalances'] => {
        const idx = list.findIndex((pb) => pb.periodId === effectivePeriodId && pb.memberId === targetMemberId);
        if (idx >= 0) {
          return list.map((pb, i) => (i === idx ? { ...pb, initialBalance: amount, updatedAt: Date.now() } : pb));
        }
        return [
          ...list,
          { id: nextId(list), periodId: effectivePeriodId, memberId: targetMemberId, initialBalance: amount, updatedAt: Date.now() },
        ];
      };

      let nextBalances = upsertBal(prev.periodMemberBalances, mid, memberNew);
      if (willDeductOwner && ownerObj) {
        nextBalances = upsertBal(nextBalances, ownerObj.id, ownerNew);
      }

      return {
        ...prev,
        exportedAt: Date.now(),
        periodMemberBalances: nextBalances,
      };
    });

    setAdvanceModal(false);
    let msg = `${memberObj.name}-এর অগ্রিম জমা +${formatRupee(amt, sym)} যুক্ত হয়েছে (নতুন Initial: ${formatRupee(memberNew, sym)})।`;
    if (willDeductOwner && ownerObj) {
      msg += ` মেস মালিক ${ownerObj.name}-এর Initial জমা হয়েছে ${formatRupee(ownerNew, sym)}।`;
    }
    notify('success', msg);
  };

  const handleDeleteMember = (member: TeamMember) => {
    const expCount = data.marketExpenses.filter((e) => e.paidByMemberId === member.id).length;
    const mealCount = data.mealParticipants.filter((mp) => mp.memberId === member.id).length;
    if (expCount > 0 || mealCount > 0) {
      notify(
        'error',
        `${member.name}-এর নামে ${expCount} টি বাজার ও ${mealCount} টি মিল আছে। হিসাব অক্ষুণ্ণ রাখতে ডিলিট না করে Inactive করুন।`
      );
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      exportedAt: Date.now(),
      teamMembers: prev.teamMembers.filter((m) => m.id !== member.id),
      periodMemberBalances: prev.periodMemberBalances.filter((pb) => pb.memberId !== member.id),
      messOwner:
        prev.messOwner.memberId === member.id
          ? { ...prev.messOwner, memberId: null, memberName: '' }
          : prev.messOwner,
    }));
    notify('success', 'সদস্য মুছে ফেলা হয়েছে।');
  };

  const handleSavePeriod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!periodForm.periodName.trim()) return;
    const s = dateInputToEpochMs(periodForm.startDate);
    const end = dateInputToEpochMs(periodForm.endDate);
    if (end < s) {
      notify('error', 'শেষের তারিখ শুরুর তারিখের আগে হতে পারবে না।');
      return;
    }
    let createdId: number | null = null;
    onUpdateData((prev) => {
      if (periodModal.editing) {
        return {
          ...prev,
          exportedAt: Date.now(),
          mealPeriods: prev.mealPeriods.map((p) =>
            p.id === periodModal.editing!.id ? { ...p, periodName: periodForm.periodName.trim(), startDate: s, endDate: end } : p
          ),
        };
      }
      createdId = nextId(prev.mealPeriods);
      return {
        ...prev,
        exportedAt: Date.now(),
        mealPeriods: [
          ...prev.mealPeriods,
          { id: createdId, periodName: periodForm.periodName.trim(), startDate: s, endDate: end, createdAt: Date.now() },
        ],
        appSettings: periodForm.setActive
          ? { ...prev.appSettings, lastSelectedPeriodId: createdId }
          : prev.appSettings,
      };
    });
    if (createdId && periodForm.setActive) setSelectedPeriodId(createdId);
    setPeriodModal({ open: false, editing: null });
    notify('success', periodModal.editing ? 'Period আপডেট হয়েছে।' : 'নতুন Period তৈরি হয়েছে।');
  };

  const handleExportJson = (timestamped: boolean) => {
    const json = serializeToAndroidBackupJson(data);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    a.href = url;
    a.download = timestamped
      ? `MesserHisab_Backup_${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}_${pad(now.getHours())}${pad(now.getMinutes())}.json`
      : 'MesserHisab_Backup.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Android V2 সামঞ্জস্যপূর্ণ JSON ব্যাকআপ ডাউনলোড হয়েছে।');
  };

  const handleUploadJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      notify('error', 'শুধুমাত্র .json ব্যাকআপ ফাইল অনুমোদিত।');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text.replace(/^\uFEFF/, ''));
      const normalized = normalizeMesserHisabJson(parsed);
      onUpdateData(() => normalized);
      setProfileName(normalized.userProfile.name);
      setProfileMobile(normalized.userProfile.mobileNumber);
      setCurrencySymbol(normalized.appSettings.currencySymbol);
      setDefaultTheme(normalized.appSettings.theme);
      setDefaultPeriod(String(normalized.appSettings.lastSelectedPeriodId ?? ''));
      setSelectedPeriodId(normalized.appSettings.lastSelectedPeriodId ?? normalized.mealPeriods[0]?.id ?? null);
      notify(
        'success',
        `ব্যাকআপ সিঙ্ক হয়েছে! (${normalized.teamMembers.length} Members · ${normalized.marketExpenses.length} Expenses · ${normalized.mealEntries.length} Meals)`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'অবৈধ JSON ব্যাকআপ ফাইল।');
    }
  };

  // Login Gate Preview
  if (!isAuthenticated) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center p-6 bg-[#F4F7FB] dark:bg-[#0B1120]">
        <div className="max-w-md w-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-7">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Admin Panel Login</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              /messV2/admin · Default: admin / Messer@2026
            </p>
          </div>
          {loginErr && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-300 text-xs font-medium">
              {loginErr}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const validPass = savedCredentials.password || 'Messer@2026';
              if (loginUser.trim() === savedCredentials.username && loginPass === validPass) {
                setLoginErr('');
                setIsAuthenticated(true);
              } else {
                setLoginErr('ভুল Username অথবা Password।');
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Username</label>
              <input
                type="text"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">Password</label>
              <input
                type="password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold hover:opacity-95"
            >
              লগইন করুন (Sign In)
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'ড্যাশবোর্ড (Overview)', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'expenses', label: 'বাজার এন্ট্রি (Expenses)', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'meals', label: 'মিল এন্ট্রি (Meals)', icon: <Utensils className="w-4 h-4" /> },
    { id: 'members', label: 'সদস্য (Members)', icon: <Users className="w-4 h-4" /> },
    { id: 'periods', label: 'সময়কাল (Periods)', icon: <Calendar className="w-4 h-4" /> },
    { id: 'settings', label: 'সেটিংস ও ব্যাকআপ', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-[#F4F7FB] dark:bg-[#0B1120]">
      {/* Admin Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 p-4">
        <div className="pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Admin Panel Preview</div>
          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            /messV2/admin · {savedCredentials.username}
          </div>
        </div>
        <nav className="flex flex-col gap-1 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-left transition-colors ${
                section === item.id
                  ? 'bg-[#EDF3FC] dark:bg-[#172540] text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={onSwitchToPublic}
            className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            পাবলিক ভিউ দেখুন
          </button>
          <button
            type="button"
            onClick={() => setIsAuthenticated(false)}
            className="w-full py-2 px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock / Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 pb-16 lg:pb-10">
        {/* Top Subbar */}
        <div className="bg-gradient-to-r from-[#0D244F] to-[#163A7A] text-white px-4 sm:px-6 py-3.5">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-base sm:text-lg font-bold">
                {navItems.find((n) => n.id === section)?.label}
              </h1>
              <select
                value={effectivePeriodId ?? ''}
                onChange={(e) => setSelectedPeriodId(Number(e.target.value) || null)}
                className="h-9 px-3 rounded-lg bg-white/15 border border-white/25 text-xs font-semibold text-white"
              >
                {sortedPeriods.map((p) => (
                  <option key={p.id} value={p.id} className="text-slate-900">
                    {p.periodName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => openExpenseEditor(null)}
                className="px-3 py-1.5 rounded-lg bg-white text-[#0D244F] text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>বাজার যোগ</span>
              </button>
              <button
                type="button"
                onClick={() => openMealEditor(null)}
                className="px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>মিল যোগ</span>
              </button>
              <button
                type="button"
                onClick={() => openAdvanceDepositModal()}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>অগ্রিম জমা</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Admin Section Tabs */}
        <div className="lg:hidden flex overflow-x-auto gap-1.5 px-4 py-2.5 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                section === item.id
                  ? 'bg-[#0D244F] dark:bg-[#2563EB] text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label.split(' ')[0]}
            </button>
          ))}
        </div>

        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
          {toast && (
            <div
              className={`px-4 py-2.5 rounded-lg text-sm font-semibold border ${
                toast.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                  : 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-300 border-red-200 dark:border-red-800/60'
              }`}
            >
              {toast.text}
            </div>
          )}

          {/* OVERVIEW */}
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">মোট বাজার খরচ</div>
                  <div className="text-xl font-bold tabular-nums mt-1">{formatCompactRupee(summary.totalExpense, sym)}</div>
                </div>
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">মোট মিল সংখ্যা</div>
                  <div className="text-xl font-bold tabular-nums mt-1">{summary.totalMeals}</div>
                </div>
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">মিল রেট (Rate)</div>
                  <div className="text-xl font-bold tabular-nums mt-1">{formatRupee(summary.mealRateDisplay, sym)}</div>
                </div>
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <div className="text-xs text-slate-500">সক্রিয় সদস্য</div>
                  <div className="text-xl font-bold tabular-nums mt-1">
                    {data.teamMembers.filter((m) => m.isActive).length}
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-sm font-bold">সদস্যভিত্তিক লাইভ হিসাব</h2>
                    <p className="text-xs text-slate-500">এখানে যেকোনো পরিবর্তন সাথে সাথেই Public View-এ প্রতিফলিত হয়</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300">
                        <th className="py-2.5 px-4 text-left">সদস্য</th>
                        <th className="py-2.5 px-4 text-right">Initial</th>
                        <th className="py-2.5 px-4 text-right">বাজার জমা</th>
                        <th className="py-2.5 px-4 text-center">মিল</th>
                        <th className="py-2.5 px-4 text-right">মিল খরচ</th>
                        <th className="py-2.5 px-4 text-right">হিসাব (পাবে / দেবে)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {summary.rows.map((r) => (
                        <tr key={r.member.id}>
                          <td className="py-2.5 px-4 font-semibold">
                            {r.member.name}
                            {data.messOwner.memberId === r.member.id && (
                              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400"> · মেস মালিক</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{formatCompactRupee(r.initialBalance, sym)}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{formatCompactRupee(r.marketPayments, sym)}</td>
                          <td className="py-2.5 px-4 text-center tabular-nums">{r.totalMeals}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{formatRupee(r.displayMealCost, sym)}</td>
                          <td
                            className={`py-2.5 px-4 text-right font-bold tabular-nums ${
                              r.isGet
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : r.isPay
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {formatSignedBalance(r.displayDue, sym)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* EXPENSES CRUD */}
          {section === 'expenses' && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold">বাজার এন্ট্রি (Market Expenses)</h2>
                  <p className="text-xs text-slate-500">মোট {periodExpenses.length} টি এন্ট্রি</p>
                </div>
                <button
                  type="button"
                  onClick={() => openExpenseEditor(null)}
                  className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>নতুন বাজার</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="search"
                  value={expSearch}
                  onChange={(e) => setExpSearch(e.target.value)}
                  placeholder="বাজার খুঁজুন..."
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <select
                  value={expMember}
                  onChange={(e) => setExpMember(e.target.value)}
                  className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="all">সকল সদস্য</option>
                  {data.teamMembers.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
                      <th className="py-2.5 px-3 text-left">তারিখ</th>
                      <th className="py-2.5 px-3 text-left">বিবরণ</th>
                      <th className="py-2.5 px-3 text-left">কে দিয়েছে</th>
                      <th className="py-2.5 px-3 text-right">টাকা</th>
                      <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {periodExpenses.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 px-3 whitespace-nowrap text-xs">{formatDateWithBengaliDayUtc(e.date)}</td>
                        <td className="py-2.5 px-3 font-semibold">
                          {e.description}
                          {e.notes && <div className="text-xs font-normal text-slate-500">{e.notes}</div>}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{membersMap.get(e.paidByMemberId)?.name || '-'}</td>
                        <td className="py-2.5 px-3 text-right font-bold tabular-nums">{formatCompactRupee(e.amount, sym)}</td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openExpenseEditor(e)}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateData((prev) => ({
                                ...prev,
                                exportedAt: Date.now(),
                                marketExpenses: prev.marketExpenses.filter((x) => x.id !== e.id),
                              }));
                              notify('success', 'বাজার এন্ট্রি মুছে ফেলা হয়েছে।');
                            }}
                            className="px-2.5 py-1 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MEALS CRUD */}
          {section === 'meals' && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold">মিল এন্ট্রি (Meal Entries)</h2>
                  <p className="text-xs text-slate-500">সকাল, দুপুর ও রাতের মিল এন্ট্রি পরিচালনা করুন</p>
                </div>
                <button
                  type="button"
                  onClick={() => openMealEditor(null)}
                  className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>নতুন মিল এন্ট্রি</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {periodMeals.map(({ entry, memberIds }) => {
                  const sessLabel =
                    entry.mealSession === 'BREAKFAST'
                      ? 'সকাল (Breakfast)'
                      : entry.mealSession === 'LUNCH'
                        ? 'দুপুর (Lunch)'
                        : 'রাত (Dinner)';
                  const names = memberIds.map((id) => membersMap.get(id)?.name).filter(Boolean);
                  return (
                    <div
                      key={entry.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-start justify-between gap-3 flex-wrap"
                    >
                      <div>
                        <div className="text-sm font-bold">
                          {formatDateWithBengaliDayUtc(entry.date)} · {sessLabel} ({names.length} টি মিল)
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">{names.join(' · ')}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openMealEditor(entry, memberIds)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateData((prev) => ({
                              ...prev,
                              exportedAt: Date.now(),
                              mealEntries: prev.mealEntries.filter((x) => x.id !== entry.id),
                              mealParticipants: prev.mealParticipants.filter((mp) => mp.mealEntryId !== entry.id),
                            }));
                            notify('success', 'মিল এন্ট্রি মুছে ফেলা হয়েছে।');
                          }}
                          className="px-2.5 py-1 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* MEMBERS CRUD */}
          {section === 'members' && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold">সদস্য তালিকা (Team Members)</h2>
                  <p className="text-xs text-slate-500">
                    Initial Balance প্রতিটি Period অনুযায়ী পৃথকভাবে সংরক্ষিত হয় ({activePeriodName})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAdvanceDepositModal()}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>অগ্রিম জমা</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMemberEditor(null)}
                    className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>নতুন সদস্য</span>
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
                      <th className="py-2.5 px-3 text-left">নাম</th>
                      <th className="py-2.5 px-3 text-right">Initial ({activePeriodName})</th>
                      <th className="py-2.5 px-3 text-left">স্ট্যাটাস</th>
                      <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.teamMembers.map((m) => {
                      const periodInitBal = getPeriodInitialBalance(data, effectivePeriodId, m);
                      return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-semibold">
                          {m.name}
                          {data.messOwner.memberId === m.id && (
                            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400"> · মেস মালিক</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{formatRupee(periodInitBal, sym)}</td>
                        <td className="py-2.5 px-3">
                          <span className={m.isActive ? 'text-emerald-700 dark:text-emerald-400 font-semibold text-xs' : 'text-red-600 dark:text-red-400 font-semibold text-xs'}>
                            {m.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openAdvanceDepositModal(m.id)}
                            className="px-2.5 py-1 rounded border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 text-xs font-semibold"
                          >
                            + জমা
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                exportedAt: Date.now(),
                                teamMembers: prev.teamMembers.map((x) =>
                                  x.id === m.id ? { ...x, isActive: !x.isActive } : x
                                ),
                              }))
                            }
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            {m.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openMemberEditor(m)}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMember(m)}
                            className="px-2.5 py-1 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PERIODS CRUD */}
          {section === 'periods' && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold">হিসাব সময়কাল (Meal Periods)</h2>
                  <p className="text-xs text-slate-500">নতুন মাস তৈরি ও Default Active Period নির্ধারণ করুন</p>
                </div>
                <button
                  type="button"
                  onClick={() => openPeriodEditor(null)}
                  className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>নতুন Period</span>
                </button>
              </div>
              <div className="space-y-2.5">
                {sortedPeriods.map((p) => {
                  const isDefault = p.id === data.appSettings.lastSelectedPeriodId;
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3 flex-wrap"
                    >
                      <div>
                        <div className="text-sm font-bold">
                          {p.periodName}
                          {isDefault && <span className="text-xs font-semibold text-blue-600 dark:text-blue-400"> · Default Active</span>}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{formatPeriodRangeUtc(p.startDate, p.endDate)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateData((prev) => ({
                                ...prev,
                                appSettings: { ...prev.appSettings, lastSelectedPeriodId: p.id },
                              }));
                              setSelectedPeriodId(p.id);
                              notify('success', `${p.periodName} Default Period হিসেবে সেট হয়েছে।`);
                            }}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold"
                          >
                            Set Default
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openPeriodEditor(p)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateData((prev) => {
                              const remPeriods = prev.mealPeriods.filter((x) => x.id !== p.id);
                              const deletedMealIds = new Set(
                                prev.mealEntries.filter((me) => me.periodId === p.id).map((me) => me.id)
                              );
                              return {
                                ...prev,
                                exportedAt: Date.now(),
                                mealPeriods: remPeriods,
                                periodMemberBalances: prev.periodMemberBalances.filter((pb) => pb.periodId !== p.id),
                                marketExpenses: prev.marketExpenses.filter((e) => e.periodId !== p.id),
                                mealEntries: prev.mealEntries.filter((me) => me.periodId !== p.id),
                                mealParticipants: prev.mealParticipants.filter((mp) => !deletedMealIds.has(mp.mealEntryId)),
                                appSettings: {
                                  ...prev.appSettings,
                                  lastSelectedPeriodId:
                                    prev.appSettings.lastSelectedPeriodId === p.id
                                      ? remPeriods[0]?.id ?? null
                                      : prev.appSettings.lastSelectedPeriodId,
                                },
                              };
                            });
                            notify('success', 'Period এবং এর সংশ্লিষ্ট হিসাব মুছে ফেলা হয়েছে।');
                          }}
                          className="px-2.5 py-1 rounded border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SETTINGS, BACKUP EXPORT/UPLOAD & ANDROID V2.2 TOKEN */}
          {section === 'settings' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Mess Owner & UPI Settings */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <IndianRupee className="w-4 h-4 text-blue-600" />
                    <span>মেস মালিক ও UPI পেমেন্ট সেটিংস</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    সদস্যদের কাছ থেকে অগ্রিম ও বকেয়া পেমেন্ট গ্রহণের জন্য মেস মালিক ও তাঁর UPI ID সেট করুন।
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmedUpi = ownerUpiId.trim();
                    if (trimmedUpi && !trimmedUpi.includes('@')) {
                      notify('error', 'সঠিক UPI ID লিখুন (যেমন: username@okicici বা mobile@ybl)।');
                      return;
                    }
                    const selectedMemberId = ownerMemberId ? Number(ownerMemberId) : null;
                    const ownerMemberObj = selectedMemberId
                      ? data.teamMembers.find((m) => m.id === selectedMemberId) || null
                      : null;
                    onUpdateData((prev) => ({
                      ...prev,
                      exportedAt: Date.now(),
                      messOwner: {
                        memberId: selectedMemberId,
                        memberName: ownerMemberObj?.name || '',
                        upiId: trimmedUpi,
                        mobileNumber: ownerMobileNumber.trim(),
                        updatedAt: Date.now(),
                      },
                    }));
                    notify('success', 'মেস মালিক ও UPI পেমেন্ট তথ্য সংরক্ষিত হয়েছে।');
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      মেস মালিক নির্বাচন করুন (Select Mess Owner)
                    </label>
                    <select
                      value={ownerMemberId}
                      onChange={(e) => setOwnerMemberId(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    >
                      <option value="">-- মেস মালিক নির্বাচন করুন --</option>
                      {data.teamMembers.map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">UPI ID (যেমন: name@oksbi)</label>
                    <input
                      type="text"
                      value={ownerUpiId}
                      onChange={(e) => setOwnerUpiId(e.target.value)}
                      placeholder="example@okicici"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">মেস মালিকের মোবাইল নম্বর</label>
                    <input
                      type="text"
                      value={ownerMobileNumber}
                      onChange={(e) => setOwnerMobileNumber(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold"
                  >
                    মেস মালিক সেভ করুন
                  </button>
                </form>
              </div>

              {/* Backup & Restore */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold">JSON ব্যাকআপ ও রিস্টোর</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Android মেসের হিসাব V2 এর সাথে ১০০% সামঞ্জস্যপূর্ণ JSON Export এবং Single-File Restore।
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">A. Export JSON Backup</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportJson(false)}
                      className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>MesserHisab_Backup.json</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportJson(true)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                    >
                      Timestamped JSON
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">B. Upload &amp; Sync JSON Backup</div>
                  <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 cursor-pointer text-xs font-semibold hover:border-blue-500">
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>Select MesserHisab_Backup.json to Sync</span>
                    <input type="file" accept=".json,application/json" onChange={handleUploadJsonFile} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onResetToAttachedBackup();
                      notify('success', 'প্রিলোডেড ব্যাকআপ ডেটা পুনরুদ্ধার করা হয়েছে।');
                    }}
                    className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset to Preloaded Backup</span>
                  </button>
                </div>
              </div>

              {/* Android App V2.2 Upload API */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-blue-600" />
                    <span>Android App V2.2 — Update to Web API</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    PHP এন্ডপয়েন্ট <code className="font-mono">/messV2/admin/upload.php</code> এর জন্য সিকিউর API Token।
                  </p>
                </div>

                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tokenEnabled}
                    onChange={(e) => setTokenEnabled(e.target.checked)}
                    className="w-4 h-4"
                  />
                  <span>Android Programmatic Upload চালু রাখুন</span>
                </label>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500">Endpoint URL</div>
                  <input
                    type="text"
                    readOnly
                    value="https://sou121ma.thsite.top/messV2/admin/upload.php"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-500">Upload API Token (Header: Authorization: Bearer)</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={uploadToken}
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(uploadToken);
                        setCopiedToken(true);
                        window.setTimeout(() => setCopiedToken(false), 1800);
                      }}
                      className="px-3 h-9 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                    >
                      {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedToken ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const bytes = new Uint8Array(16);
                    crypto.getRandomValues(bytes);
                    setUploadToken('mh_live_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
                    notify('success', 'নতুন Upload API Token তৈরি হয়েছে।');
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Regenerate Token</span>
                </button>
              </div>

              {/* Profile & App Settings */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h2 className="text-base font-bold">প্রোফাইল ও অ্যাপ সেটিংস</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpdateData((prev) => ({
                      ...prev,
                      userProfile: { ...prev.userProfile, name: profileName.trim(), mobileNumber: profileMobile.trim(), updatedAt: Date.now() },
                      appSettings: {
                        ...prev.appSettings,
                        currencySymbol: currencySymbol.trim() || '₹',
                        theme: defaultTheme,
                        lastSelectedPeriodId: defaultPeriod ? Number(defaultPeriod) : prev.appSettings.lastSelectedPeriodId,
                      },
                    }));
                    notify('success', 'প্রোফাইল ও অ্যাপ সেটিংস সংরক্ষিত হয়েছে।');
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Manager Name</label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Mobile Number</label>
                    <input
                      type="text"
                      value={profileMobile}
                      onChange={(e) => setProfileMobile(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Currency Symbol</label>
                      <input
                        type="text"
                        value={currencySymbol}
                        onChange={(e) => setCurrencySymbol(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Default Theme</label>
                      <select
                        value={defaultTheme}
                        onChange={(e) => setDefaultTheme(e.target.value as 'LIGHT' | 'DARK')}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      >
                        <option value="LIGHT">Light</option>
                        <option value="DARK">Dark</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold"
                  >
                    সেটিংস সেভ করুন
                  </button>
                </form>
              </div>

              {/* Admin Security Preview */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <h2 className="text-base font-bold">Admin পাসওয়ার্ড পরিবর্তন</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    const u = String(fd.get('newUser') || '').trim();
                    const p = String(fd.get('newPass') || '');
                    if (!u || p.length < 6) {
                      notify('error', 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
                      return;
                    }
                    setSavedCredentials({ username: u, password: p });
                    e.currentTarget.reset();
                    notify('success', 'প্রিভিউ Admin ক্রেডেনশিয়াল আপডেট হয়েছে।');
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Admin Username</label>
                    <input
                      type="text"
                      name="newUser"
                      defaultValue={savedCredentials.username}
                      required
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">নতুন পাসওয়ার্ড</label>
                    <input
                      type="password"
                      name="newPass"
                      minLength={6}
                      required
                      placeholder="কমপক্ষে ৬ অক্ষর"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold"
                  >
                    পাসওয়ার্ড আপডেট করুন
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Expense Modal */}
      {expenseModal.open && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4" onClick={() => setExpenseModal({ open: false, editing: null })}>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-base font-bold">{expenseModal.editing ? 'বাজার এন্ট্রি এডিট করুন' : 'নতুন বাজার এন্ট্রি'}</h3>
              <button type="button" onClick={() => setExpenseModal({ open: false, editing: null })} className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveExpense} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">তারিখ</label>
                  <input type="date" required value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">টাকা ({sym})</label>
                  <input type="number" step="0.01" min="0.01" required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} placeholder="120.00" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">বাজারের বিবরণ</label>
                <input type="text" required value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} placeholder="চাল, ডাল, মাছ, সবজি..." className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">কে টাকা দিয়েছে</label>
                <select value={expForm.paidByMemberId} onChange={(e) => setExpForm({ ...expForm, paidByMemberId: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                  {data.teamMembers.map((m) => (
                    <option key={m.id} value={String(m.id)}>{m.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">নোট (Optional)</label>
                <input type="text" value={expForm.notes} onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold">
                {expenseModal.editing ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Meal Modal */}
      {mealModal.open && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4" onClick={() => setMealModal({ open: false, editing: null, memberIds: [] })}>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-base font-bold">{mealModal.editing ? 'মিল এন্ট্রি এডিট করুন' : 'নতুন মিল এন্ট্রি'}</h3>
              <button type="button" onClick={() => setMealModal({ open: false, editing: null, memberIds: [] })} className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMeal} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">তারিখ</label>
                  <input type="date" required value={mealForm.date} onChange={(e) => setMealForm({ ...mealForm, date: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">মিল সেশন</label>
                  <select value={mealForm.mealSession} onChange={(e) => setMealForm({ ...mealForm, mealSession: e.target.value as MealSession })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
                    <option value="BREAKFAST">সকাল (BREAKFAST)</option>
                    <option value="LUNCH">দুপুর (LUNCH)</option>
                    <option value="DINNER">রাত (DINNER)</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMealForm({ ...mealForm, memberIds: data.teamMembers.filter((m) => m.isActive).map((m) => m.id) })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Select All Active
                </button>
                <button
                  type="button"
                  onClick={() => setMealForm({ ...mealForm, memberIds: [] })}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Clear All
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 max-h-52 overflow-y-auto py-1">
                {data.teamMembers.map((m) => {
                  const checked = mealForm.memberIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-xs font-semibold cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setMealForm({
                            ...mealForm,
                            memberIds: e.target.checked
                              ? [...mealForm.memberIds, m.id]
                              : mealForm.memberIds.filter((id) => id !== m.id),
                          })
                        }
                      />
                      <span>{m.name}</span>
                    </label>
                  );
                })}
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold">
                {mealModal.editing ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Member Modal */}
      {memberModal.open && (() => {
        const ownerObj = data.messOwner.memberId
          ? data.teamMembers.find((m) => m.id === data.messOwner.memberId) || null
          : null;
        const showOwnerSync = Boolean(ownerObj && (!memberModal.editing || memberModal.editing.id !== ownerObj.id));
        return (
          <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4" onClick={() => setMemberModal({ open: false, editing: null })}>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <h3 className="text-base font-bold">{memberModal.editing ? 'সদস্য এডিট করুন' : 'নতুন সদস্য যোগ করুন'}</h3>
                <button type="button" onClick={() => setMemberModal({ open: false, editing: null })} className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveMember} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">সদস্যের নাম</label>
                  <input type="text" required value={memberForm.name} onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Initial Balance — {activePeriodName} ({sym})
                  </label>
                  <input type="number" step="0.01" value={memberForm.initialBalance} onChange={(e) => setMemberForm({ ...memberForm, initialBalance: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
                {showOwnerSync && ownerObj && (
                  <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberForm.adjustMessOwner}
                      onChange={(e) => setMemberForm({ ...memberForm, adjustMessOwner: e.target.checked })}
                      className="mt-0.5"
                    />
                    <span>জমা পরিবর্তন হলে মেস মালিক ({ownerObj.name})-এর জমা থেকে স্বয়ংক্রিয় সমন্বয় করুন</span>
                  </label>
                )}
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={memberForm.isActive} onChange={(e) => setMemberForm({ ...memberForm, isActive: e.target.checked })} />
                  <span>Active Member</span>
                </label>
                <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold">
                  {memberModal.editing ? 'আপডেট করুন' : 'যোগ করুন'}
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Advance Deposit Modal */}
      {advanceModal && (() => {
        const selectedMember = data.teamMembers.find((m) => String(m.id) === advanceForm.memberId) || null;
        const ownerObj = data.messOwner.memberId
          ? data.teamMembers.find((m) => m.id === data.messOwner.memberId) || null
          : null;
        const amt = Math.max(0, Number(advanceForm.amount) || 0);
        const memberCur = selectedMember ? getPeriodInitialBalance(data, effectivePeriodId, selectedMember) : 0;
        const memberNew = Math.round((memberCur + amt) * 100) / 100;
        const canDeductOwner = Boolean(ownerObj && selectedMember && ownerObj.id !== selectedMember.id);
        const ownerCur = ownerObj ? getPeriodInitialBalance(data, effectivePeriodId, ownerObj) : 0;
        const ownerNew = Math.round((ownerCur - amt) * 100) / 100;

        return (
          <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4" onClick={() => setAdvanceModal(false)}>
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
                <div>
                  <h3 className="text-base font-bold">অগ্রিম জমা এন্ট্রি (Advance Deposit)</h3>
                  <p className="text-xs text-slate-500">{activePeriodName}</p>
                </div>
                <button type="button" onClick={() => setAdvanceModal(false)} className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSaveAdvanceDeposit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">কোন সদস্য টাকা জমা দিচ্ছে</label>
                  <select
                    value={advanceForm.memberId}
                    onChange={(e) => setAdvanceForm({ ...advanceForm, memberId: e.target.value })}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    {data.teamMembers.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.name}{ownerObj && ownerObj.id === m.id ? ' (মেস মালিক)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">অগ্রিম জমার পরিমাণ ({sym})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={advanceForm.amount}
                    onChange={(e) => setAdvanceForm({ ...advanceForm, amount: e.target.value })}
                    placeholder="100"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                {canDeductOwner && ownerObj && (
                  <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={advanceForm.deductFromOwner}
                      onChange={(e) => setAdvanceForm({ ...advanceForm, deductFromOwner: e.target.checked })}
                      className="mt-0.5"
                    />
                    <span>
                      মেস মালিক ({ownerObj.name})-এর Initial জমা থেকে -{formatRupee(amt, sym)} মাইনাস করুন
                    </span>
                  </label>
                )}
                {selectedMember && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="font-semibold">{selectedMember.name} (জমাদাতা):</span>
                      <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatRupee(memberCur, sym)} → {formatRupee(memberNew, sym)}
                      </span>
                    </div>
                    {canDeductOwner && ownerObj && advanceForm.deductFromOwner && (
                      <div className="flex justify-between">
                        <span className="font-semibold">মেস মালিক ({ownerObj.name}):</span>
                        <span className="tabular-nums font-bold text-red-600 dark:text-red-400">
                          {formatRupee(ownerCur, sym)} → {formatRupee(ownerNew, sym)}
                        </span>
                      </div>
                    )}
                    {!ownerObj && (
                      <div className="text-slate-500">
                        টিপস: সেটিংস থেকে মেস মালিক নির্বাচন করলে তার Initial জমা অটোমেটিক মাইনাস হবে।
                      </div>
                    )}
                  </div>
                )}
                <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold">
                  অগ্রিম জমা সংরক্ষণ করুন
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Period Modal */}
      {periodModal.open && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4" onClick={() => setPeriodModal({ open: false, editing: null })}>
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h3 className="text-base font-bold">{periodModal.editing ? 'Period এডিট করুন' : 'নতুন Period তৈরি করুন'}</h3>
              <button type="button" onClick={() => setPeriodModal({ open: false, editing: null })} className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePeriod} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Period Name</label>
                <input type="text" required value={periodForm.periodName} onChange={(e) => setPeriodForm({ ...periodForm, periodName: e.target.value })} placeholder="January 2027" className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Start Date</label>
                  <input type="date" required value={periodForm.startDate} onChange={(e) => setPeriodForm({ ...periodForm, startDate: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">End Date</label>
                  <input type="date" required value={periodForm.endDate} onChange={(e) => setPeriodForm({ ...periodForm, endDate: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                </div>
              </div>
              {!periodModal.editing && (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={periodForm.setActive} onChange={(e) => setPeriodForm({ ...periodForm, setActive: e.target.checked })} />
                  <span>Set as Default Active Period</span>
                </label>
              )}
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold">
                {periodModal.editing ? 'আপডেট করুন' : 'তৈরি করুন'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
