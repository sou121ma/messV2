import React, { useMemo, useState } from 'react';
import {
  Calculator,
  CalendarDays,
  Home,
  IndianRupee,
  Info,
  Lock,
  Moon,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculatePeriodSummary,
  formatCompactRupee,
  formatDateWithBengaliDayUtc,
  formatIndianNumber,
  formatPeriodRangeUtc,
  formatRupee,
  formatSignedBalance,
  getBengaliGreeting,
  getPeriodInitialBalance,
  type MemberPeriodRow,
  type MesserHisabData,
} from '../types/mess';

interface PublicViewProps {
  data: MesserHisabData;
  isDark: boolean;
  onToggleTheme: () => void;
  onGoToAdmin: () => void;
  lastSyncedAt: string;
}

type PublicTab = 'home' | 'expenses' | 'meals' | 'info';
type ExpenseSubtab = 'market' | 'daily-meals';

export const PublicView: React.FC<PublicViewProps> = ({
  data,
  isDark,
  onToggleTheme,
  onGoToAdmin,
  lastSyncedAt,
}) => {
  const sortedPeriods = useMemo(
    () => [...data.mealPeriods].sort((a, b) => b.startDate - a.startDate),
    [data.mealPeriods]
  );

  const [activeTab, setActiveTab] = useState<PublicTab>('home');
  const [expenseSubtab, setExpenseSubtab] = useState<ExpenseSubtab>('market');
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(
    data.appSettings.lastSelectedPeriodId ?? sortedPeriods[0]?.id ?? null
  );
  const [memberSearch, setMemberSearch] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseMemberFilter, setExpenseMemberFilter] = useState<string>('all');
  const [selectedMemberRow, setSelectedMemberRow] = useState<MemberPeriodRow | null>(null);
  const [showDepositsModal, setShowDepositsModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentSelectedMemberId, setPaymentSelectedMemberId] = useState<string>('');
  const [refreshBanner, setRefreshBanner] = useState<string | null>(null);

  const sym = data.appSettings.currencySymbol || '₹';

  const ownerName = useMemo(() => {
    const ownerMember = data.messOwner.memberId
      ? data.teamMembers.find((m) => m.id === data.messOwner.memberId)
      : null;
    return data.messOwner.memberName || ownerMember?.name || '';
  }, [data.messOwner, data.teamMembers]);

  const effectivePeriodId = useMemo(() => {
    if (selectedPeriodId && sortedPeriods.some((p) => p.id === selectedPeriodId)) {
      return selectedPeriodId;
    }
    return data.appSettings.lastSelectedPeriodId ?? sortedPeriods[0]?.id ?? null;
  }, [selectedPeriodId, sortedPeriods, data.appSettings.lastSelectedPeriodId]);

  const activeSummary = useMemo(
    () => calculatePeriodSummary(data, effectivePeriodId),
    [data, effectivePeriodId]
  );

  const membersMap = useMemo(
    () => new Map(data.teamMembers.map((m) => [m.id, m])),
    [data.teamMembers]
  );

  const periodExpenses = useMemo(
    () => data.marketExpenses.filter((e) => e.periodId === effectivePeriodId),
    [data.marketExpenses, effectivePeriodId]
  );

  const periodMeals = useMemo(() => {
    const partMap = new Map<number, number[]>();
    for (const mp of data.mealParticipants) {
      const arr = partMap.get(mp.mealEntryId) || [];
      arr.push(mp.memberId);
      partMap.set(mp.mealEntryId, arr);
    }
    return data.mealEntries
      .filter((me) => me.periodId === effectivePeriodId)
      .map((entry) => ({ entry, memberIds: partMap.get(entry.id) || [] }));
  }, [data.mealEntries, data.mealParticipants, effectivePeriodId]);

  const filteredExpenses = useMemo(() => {
    const q = expenseSearch.trim().toLowerCase();
    return periodExpenses.filter((exp) => {
      if (expenseMemberFilter !== 'all' && String(exp.paidByMemberId) !== expenseMemberFilter) {
        return false;
      }
      if (!q) return true;
      const payerName = (membersMap.get(exp.paidByMemberId)?.name || '').toLowerCase();
      return (
        exp.description.toLowerCase().includes(q) ||
        exp.notes.toLowerCase().includes(q) ||
        payerName.includes(q)
      );
    });
  }, [periodExpenses, expenseMemberFilter, expenseSearch, membersMap]);

  const groupedExpenses = useMemo(() => {
    const byDate = new Map<number, typeof filteredExpenses>();
    for (const exp of filteredExpenses) {
      const list = byDate.get(exp.date) || [];
      list.push(exp);
      byDate.set(exp.date, list);
    }
    return [...byDate.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([date, items]) => ({
        date,
        items: [...items].sort((a, b) => b.createdAt - a.createdAt),
        total: items.reduce((acc, e) => acc + Math.round(e.amount * 100), 0) / 100,
      }));
  }, [filteredExpenses]);

  const groupedMeals = useMemo(() => {
    const byDate = new Map<number, typeof periodMeals>();
    for (const item of periodMeals) {
      const list = byDate.get(item.entry.date) || [];
      list.push(item);
      byDate.set(item.entry.date, list);
    }
    return [...byDate.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([date, entries]) => {
        const namesFor = (sess: 'BREAKFAST' | 'LUNCH' | 'DINNER') => {
          const out: string[] = [];
          for (const e of entries) {
            if (e.entry.mealSession === sess) {
              for (const mid of e.memberIds) {
                const nm = membersMap.get(mid)?.name;
                if (nm) out.push(nm);
              }
            }
          }
          return out;
        };
        const breakfast = namesFor('BREAKFAST');
        const lunch = namesFor('LUNCH');
        const dinner = namesFor('DINNER');
        return {
          date,
          breakfast,
          lunch,
          dinner,
          total: breakfast.length + lunch.length + dinner.length,
        };
      });
  }, [periodMeals, membersMap]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return q
      ? data.teamMembers.filter((m) => m.name.toLowerCase().includes(q))
      : data.teamMembers;
  }, [data.teamMembers, memberSearch]);

  const rowsByMemberId = useMemo(
    () => new Map(activeSummary.rows.map((r) => [r.member.id, r])),
    [activeSummary.rows]
  );

  const activeMemberCount = useMemo(
    () => data.teamMembers.filter((m) => m.isActive).length,
    [data.teamMembers]
  );

  const handleManualRefresh = () => {
    setRefreshBanner('সর্বশেষ লাইভ ডেটা সিঙ্ক করা হয়েছে।');
    window.setTimeout(() => setRefreshBanner(null), 2600);
  };

  const navItems: Array<{ id: PublicTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    { id: 'expenses', label: 'খরচ / বাজার', icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'meals', label: 'মিল হিসাব', icon: <Calculator className="w-4 h-4" /> },
    { id: 'info', label: 'তথ্য / Info', icon: <Info className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col lg:flex-row bg-[#F4F7FB] dark:bg-[#0B1120]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 p-4 no-print">
        <div className="pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Public Read-Only View</p>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
            {getBengaliGreeting()}, {data.userProfile.name || 'সদস্য'}
          </p>
        </div>

        <nav className="flex flex-col gap-1.5 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === item.id
                  ? 'bg-[#EDF3FC] dark:bg-[#172540] text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Synced: {lastSyncedAt}
          </div>
          <button
            type="button"
            onClick={onGoToAdmin}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Open Admin Panel</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 pb-20 lg:pb-10">
        {/* Sub-Header Banner (Matches Android Navy Header) */}
        <div className="bg-gradient-to-r from-[#0D244F] to-[#163A7A] text-white px-4 sm:px-6 py-4 no-print">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 text-sm text-[#D7E9FF]">
                <span>/messV2</span>
                <span aria-hidden="true">·</span>
                <span>Read-Only Public View</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight mt-0.5 truncate">
                {activeSummary.period?.periodName || 'মেসের হিসাব V2'} — মেস ড্যাশবোর্ড
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPaymentSelectedMemberId('');
                  setShowPaymentModal(true);
                }}
                className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <IndianRupee className="w-3.5 h-3.5" />
                <span>পেমেন্ট</span>
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle Light or Dark Theme"
                className="w-9 h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleManualRefresh}
                className="h-9 px-3 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5">
          {refreshBanner && (
            <div className="mb-4 px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-sm font-medium border border-emerald-200 dark:border-emerald-800/60 no-print">
              {refreshBanner}
            </div>
          )}

          {/* Period Selector */}
          <div className="mb-5 no-print">
            <div className="flex items-center justify-between gap-2 mb-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold">সক্রিয় হিসাব সময়কাল (Active Period)</span>
              <span className="tabular-nums">Updated · {lastSyncedAt}</span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {sortedPeriods.map((p) => {
                const active = p.id === effectivePeriodId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPeriodId(p.id)}
                    className={`px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap border transition-colors ${
                      active
                        ? 'bg-[#0D244F] text-white border-[#0D244F] dark:bg-[#2563EB] dark:border-[#2563EB]'
                        : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    {p.periodName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: HOME */}
          {activeTab === 'home' && (
            <div className="space-y-6">
              {/* Meal Rate Highlight */}
              <div className="rounded-2xl bg-gradient-to-br from-[#0D244F] to-[#163A7A] text-white p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                    <Calculator className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-base font-bold">Meal Rate · প্রতি মিলের খরচ</div>
                    <div className="text-xs text-[#D7E9FF] mt-0.5">
                      {activeSummary.totalMeals === 0
                        ? 'এখনও কোনো মিল যোগ হয়নি'
                        : `${activeSummary.totalMeals} টি মিলের গড় হিসাব`}
                    </div>
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-extrabold tabular-nums whitespace-nowrap">
                  {formatRupee(activeSummary.mealRateDisplay, sym)}
                </div>
              </div>

              {/* 6 Summary KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { title: 'Active Members', sub: 'মোট সক্রিয় সদস্য', val: String(activeMemberCount), tone: '' },
                  { title: 'Total Meals', sub: 'মোট মিল সংখ্যা', val: String(activeSummary.totalMeals), tone: '' },
                  { title: 'Total Expense', sub: 'মোট বাজার খরচ', val: formatCompactRupee(activeSummary.totalExpense, sym), tone: '' },
                  { title: 'Total Deposit', sub: 'মোট জমা', val: formatCompactRupee(activeSummary.totalDeposits, sym), tone: '' },
                  { title: 'Total Pay (দেবে)', sub: 'মোট বাকি টাকা', val: formatRupee(activeSummary.totalDueToPay, sym), tone: 'text-red-600 dark:text-red-400' },
                  { title: 'Total Get (পাবে)', sub: 'মোট ফেরতযোগ্য টাকা', val: formatRupee(activeSummary.totalGetBack, sym), tone: 'text-emerald-700 dark:text-emerald-400' },
                ].map((kpi) => (
                  <div
                    key={kpi.title}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4"
                  >
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kpi.title}</div>
                    <div className={`text-xl font-bold tabular-nums mt-1.5 ${kpi.tone || 'text-slate-900 dark:text-slate-100'}`}>
                      {kpi.val}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              {/* Team Members List */}
              <div>
                <div className="flex items-end justify-between gap-3 mb-3 flex-wrap">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Team Members (সদস্য তালিকা)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      মোট {activeMemberCount} জন সক্রিয় সদস্য · বিস্তারিত দেখতে সদস্যের নামে ক্লিক করুন
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentSelectedMemberId('');
                        setShowPaymentModal(true);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold hover:opacity-95 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <IndianRupee className="w-3.5 h-3.5" />
                      <span>পেমেন্ট (UPI Pay)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDepositsModal(true)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>কে কত জমা দিয়েছে</span>
                    </button>
                  </div>
                </div>

                {data.teamMembers.length >= 4 && (
                  <div className="relative mb-3">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="সদস্য খুঁজুন (Search members)..."
                      className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredMembers.map((member) => {
                    const row = rowsByMemberId.get(member.id);
                    const initBal = row?.initialBalance ?? getPeriodInitialBalance(data, effectivePeriodId, member);
                    const isOwner = data.messOwner.memberId === member.id;
                    const dueColor = row?.isGet
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : row?.isPay
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-slate-500 dark:text-slate-400';

                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => row && setSelectedMemberRow(row)}
                        className={`text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-400 rounded-xl p-3.5 flex items-center gap-3 transition-colors ${
                          member.isActive ? '' : 'opacity-65'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-lg bg-[#EDF3FC] dark:bg-[#172540] text-[#2563EB] dark:text-[#60A5FA] font-bold flex items-center justify-center shrink-0">
                          {member.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {member.name}
                            {isOwner && (
                              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400"> · মেস মালিক</span>
                            )}
                            {!member.isActive && (
                              <span className="text-xs font-normal text-slate-500"> · Inactive</span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            জমা: {formatCompactRupee(row?.totalDeposit ?? initBal, sym)} · Initial:{' '}
                            {formatCompactRupee(initBal, sym)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className={`text-xs font-bold tabular-nums ${dueColor}`}>
                            {row ? formatSignedBalance(row.displayDue, sym) : `${sym}0.00 (Settled)`}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {row?.totalMeals ?? 0} Meals
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EXPENSES & DAILY MEALS */}
          {activeTab === 'expenses' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#EDF3FC] dark:bg-[#172540] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-6 flex-wrap">
                  <div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">Total বাজার খরচ</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCompactRupee(activeSummary.totalExpense, sym)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">Total Meals</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {activeSummary.totalMeals}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">Meal Rate</div>
                    <div className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatRupee(activeSummary.mealRateDisplay, sym)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDepositsModal(true)}
                  className="px-3.5 py-2 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>কে কত টাকা জমা দিয়েছে</span>
                </button>
              </div>

              {/* Subtab Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setExpenseSubtab('market')}
                  className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors ${
                    expenseSubtab === 'market'
                      ? 'bg-[#0D244F] dark:bg-[#2563EB] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  বাজার তালিকা ({periodExpenses.length})
                </button>
                <button
                  type="button"
                  onClick={() => setExpenseSubtab('daily-meals')}
                  className={`py-2 px-3 rounded-lg text-sm font-semibold transition-colors ${
                    expenseSubtab === 'daily-meals'
                      ? 'bg-[#0D244F] dark:bg-[#2563EB] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  দৈনিক মিল ({periodMeals.length})
                </button>
              </div>

              {expenseSubtab === 'market' ? (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={expenseSearch}
                        onChange={(e) => setExpenseSearch(e.target.value)}
                        placeholder="বাজারের বিবরণ বা নোট খুঁজুন..."
                        className="w-full h-10 pl-10 pr-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm"
                      />
                    </div>
                    <select
                      value={expenseMemberFilter}
                      onChange={(e) => setExpenseMemberFilter(e.target.value)}
                      className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm min-w-[180px]"
                    >
                      <option value="all">সকল সদস্য (All Payers)</option>
                      {data.teamMembers.map((m) => (
                        <option key={m.id} value={String(m.id)}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {groupedExpenses.length === 0 ? (
                    <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center text-sm text-slate-500">
                      কোনো বাজারের হিসাব পাওয়া যায়নি।
                    </div>
                  ) : (
                    groupedExpenses.map((group) => (
                      <article
                        key={group.date}
                        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                      >
                        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
                          <span>{formatDateWithBengaliDayUtc(group.date)}</span>
                          <span className="text-blue-600 dark:text-blue-400 tabular-nums">
                            {formatCompactRupee(group.total, sym)}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {group.items.map((exp) => (
                            <div key={exp.id} className="px-4 py-3 flex items-start justify-between gap-4">
                              <div>
                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {exp.description}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  Paid by: {membersMap.get(exp.paidByMemberId)?.name || 'Unknown'}
                                  {exp.notes ? ` · ${exp.notes}` : ''}
                                </div>
                              </div>
                              <div className="text-sm font-bold tabular-nums whitespace-nowrap">
                                {formatCompactRupee(exp.amount, sym)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <h3 className="text-sm font-bold mb-2.5">
                      সদস্য অনুযায়ী মোট মিল ({activeSummary.totalMeals} টি)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {activeSummary.rows.map((r) => (
                        <div
                          key={r.member.id}
                          className="text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 tabular-nums"
                        >
                          <strong className="text-slate-900 dark:text-slate-100">{r.member.name}</strong>: {r.totalMeals} (
                          {r.breakfastMeals > 0 ? `সকাল ${r.breakfastMeals}, ` : ''}দুপুর {r.lunchMeals}, রাত {r.dinnerMeals})
                        </div>
                      ))}
                    </div>
                  </div>

                  {groupedMeals.length === 0 ? (
                    <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-8 text-center text-sm text-slate-500">
                      এই Period-এ এখনও কোনো দৈনিক মিলের রেকর্ড নেই।
                    </div>
                  ) : (
                    groupedMeals.map((g) => (
                      <article
                        key={g.date}
                        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                      >
                        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
                          <span>{formatDateWithBengaliDayUtc(g.date)}</span>
                          <span className="text-blue-600 dark:text-blue-400 tabular-nums">{g.total} Meals</span>
                        </div>
                        <div className="p-4 space-y-3 text-sm">
                          {g.breakfast.length > 0 && (
                            <div>
                              <div className="text-xs font-bold text-amber-600 dark:text-amber-400 mb-1">
                                সকাল (Breakfast) — {g.breakfast.length} টি
                              </div>
                              <div className="text-slate-800 dark:text-slate-200">{g.breakfast.join(' · ')}</div>
                            </div>
                          )}
                          <div>
                            <div className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1">
                              দুপুর (Lunch) — {g.lunch.length} টি
                            </div>
                            <div className="text-slate-800 dark:text-slate-200">
                              {g.lunch.length ? g.lunch.join(' · ') : <span className="text-xs text-slate-400">কেউ খায়নি (0)</span>}
                            </div>
                          </div>
                          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                              রাত (Dinner) — {g.dinner.length} টি
                            </div>
                            <div className="text-slate-800 dark:text-slate-200">
                              {g.dinner.length ? g.dinner.join(' · ') : <span className="text-xs text-slate-400">কেউ খায়নি (0)</span>}
                            </div>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MEAL BILL SHEET */}
          {activeTab === 'meals' && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Meal Bill Sheet · মিল হিসাব
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeSummary.period
                      ? `${activeSummary.period.periodName} (${formatPeriodRangeUtc(activeSummary.period.startDate, activeSummary.period.endDate)})`
                      : 'No Period Selected'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 no-print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 divide-x divide-slate-200 dark:divide-slate-800">
                <div className="p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">সদস্য (Members)</div>
                  <div className="text-base font-bold tabular-nums">{activeSummary.totalMembers}</div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">মোট মিল (Meals)</div>
                  <div className="text-base font-bold tabular-nums">{activeSummary.totalMeals}</div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">মোট বাজার (Expense)</div>
                  <div className="text-base font-bold tabular-nums">
                    {formatCompactRupee(activeSummary.totalExpense, sym)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">মিল রেট (Rate)</div>
                  <div className="text-base font-bold tabular-nums">
                    {formatRupee(activeSummary.mealRateDisplay, sym)}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <th className="py-3 px-4 text-left">সদস্য (Name)</th>
                      <th className="py-3 px-4 text-right">Initial</th>
                      <th className="py-3 px-4 text-right">বাজার জমা</th>
                      <th className="py-3 px-4 text-center">মিল</th>
                      <th className="py-3 px-4 text-right">মিল খরচ</th>
                      <th className="py-3 px-4 text-right">হিসাব (পাবে / দেবে)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activeSummary.rows.map((row) => (
                      <tr
                        key={row.member.id}
                        onClick={() => setSelectedMemberRow(row)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <td className="py-3 px-4 font-semibold whitespace-nowrap">{row.member.name}</td>
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          {formatCompactRupee(row.initialBalance, sym)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          {formatCompactRupee(row.marketPayments, sym)}
                        </td>
                        <td className="py-3 px-4 text-center tabular-nums">{row.totalMeals}</td>
                        <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                          {formatRupee(row.displayMealCost, sym)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                            row.isGet
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : row.isPay
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {formatSignedBalance(row.displayDue, sym)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 font-bold border-t-2 border-slate-200 dark:border-slate-700">
                      <td className="py-3 px-4">Total</td>
                      <td className="py-3 px-4 text-right tabular-nums">—</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {formatCompactRupee(activeSummary.totalDeposits, sym)}
                      </td>
                      <td className="py-3 px-4 text-center tabular-nums">{activeSummary.totalMeals}</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {formatRupee(activeSummary.totalMealCostDisplay, sym)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {formatIndianNumber(Math.abs(activeSummary.netBalanceDisplay), 2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                <div>
                  মোট ফেরত (Total Get):{' '}
                  <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatRupee(activeSummary.totalGetBack, sym)}
                  </span>{' '}
                  · মোট বাকি (Total Pay):{' '}
                  <span className="text-red-600 dark:text-red-400 tabular-nums">
                    {formatRupee(activeSummary.totalDueToPay, sym)}
                  </span>
                </div>
                <span className="text-xs font-normal text-slate-500 no-print">
                  বিস্তারিত দেখতে যেকোনো সদস্যের সারিতে ক্লিক করুন
                </span>
              </div>
            </div>
          )}

          {/* TAB 4: INFO */}
          {activeTab === 'info' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-base font-bold mb-3 flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-blue-600" />
                  <span>মেস মালিক ও পেমেন্ট (Mess Owner UPI)</span>
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">মেস মালিক (Mess Owner)</dt>
                    <dd className="font-semibold">{ownerName || 'নির্ধারিত নয় (Not Set)'}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">UPI ID</dt>
                    <dd className="font-semibold tabular-nums font-mono text-xs">
                      {data.messOwner.upiId || 'Admin সেটিংস থেকে যোগ করুন'}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-3">
                    <dt className="text-slate-500">Mobile Number</dt>
                    <dd className="font-semibold tabular-nums">{data.messOwner.mobileNumber || '-'}</dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentSelectedMemberId('');
                    setShowPaymentModal(true);
                  }}
                  className="mt-4 w-full py-2.5 px-4 rounded-lg bg-[#0D244F] dark:bg-[#2563EB] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
                >
                  পেমেন্ট করুন (Pay Due / Advance)
                </button>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-base font-bold mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>Mess Manager Profile (প্রোফাইল)</span>
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Manager Name</dt>
                    <dd className="font-semibold">{data.userProfile.name || '-'}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Mobile Number</dt>
                    <dd className="font-semibold tabular-nums">{data.userProfile.mobileNumber || '-'}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Currency Symbol</dt>
                    <dd className="font-semibold">{sym}</dd>
                  </div>
                </dl>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <h2 className="text-base font-bold mb-3 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-blue-600" />
                  <span>Database &amp; Hosting Info</span>
                </h2>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Public URL</dt>
                    <dd className="font-mono text-xs">/messV2</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Admin URL</dt>
                    <dd className="font-mono text-xs">/messV2/admin</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-500">Total Records</dt>
                    <dd className="font-semibold tabular-nums text-xs">
                      {data.teamMembers.length} Members · {data.mealPeriods.length} Periods ·{' '}
                      {data.marketExpenses.length} Expenses · {data.mealEntries.length} Meals
                    </dd>
                  </div>
                </dl>
                <button
                  type="button"
                  onClick={onGoToAdmin}
                  className="mt-4 w-full py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Open Admin Panel (/messV2/admin)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-white dark:bg-[#111827] border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 z-40 no-print">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
              activeTab === item.id
                ? 'text-[#2563EB] dark:text-[#60A5FA]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Member Breakdown Modal */}
      {selectedMemberRow && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 no-print"
          onClick={() => setSelectedMemberRow(null)}
        >
          <div
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">{selectedMemberRow.member.name}</h3>
                <p className="text-xs text-slate-500">{activeSummary.period?.periodName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMemberRow(null)}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">Initial Balance</dt>
                  <dd className="font-semibold tabular-nums">{formatRupee(selectedMemberRow.initialBalance, sym)}</dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">মোট বাজার জমা (Market Paid)</dt>
                  <dd className="font-semibold tabular-nums">{formatRupee(selectedMemberRow.marketPayments, sym)}</dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">মোট জমা (Total Deposit)</dt>
                  <dd className="font-semibold tabular-nums">{formatRupee(selectedMemberRow.totalDeposit, sym)}</dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">
                    মোট মিল ({selectedMemberRow.breakfastMeals > 0 ? `সকাল ${selectedMemberRow.breakfastMeals} · ` : ''}
                    দুপুর {selectedMemberRow.lunchMeals} · রাত {selectedMemberRow.dinnerMeals})
                  </dt>
                  <dd className="font-semibold tabular-nums">{selectedMemberRow.totalMeals} টি</dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-slate-500">
                    মিল খরচ ({selectedMemberRow.totalMeals} × {formatRupee(activeSummary.mealRateDisplay, sym)})
                  </dt>
                  <dd className="font-semibold tabular-nums">{formatRupee(selectedMemberRow.displayMealCost, sym)}</dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="font-semibold">চূড়ান্ত হিসাব (Net Balance)</dt>
                  <dd
                    className={`font-bold tabular-nums ${
                      selectedMemberRow.isGet
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : selectedMemberRow.isPay
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {formatSignedBalance(selectedMemberRow.displayDue, sym)}
                  </dd>
                </div>
              </dl>

              <div>
                <h4 className="text-xs font-bold text-slate-500 mb-2">
                  বাজার জমার তালিকা ({selectedMemberRow.memberExpenses.length})
                </h4>
                {selectedMemberRow.memberExpenses.length === 0 ? (
                  <p className="text-xs text-slate-500">এই সময়ে কোনো বাজারের এন্ট্রি নেই।</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {[...selectedMemberRow.memberExpenses]
                      .sort((a, b) => b.date - a.date)
                      .map((e) => (
                        <div key={e.id} className="py-2 flex justify-between gap-3">
                          <span className="text-slate-600 dark:text-slate-300">
                            {formatDateWithBengaliDayUtc(e.date)} — {e.description}
                          </span>
                          <span className="font-semibold tabular-nums whitespace-nowrap">
                            {formatCompactRupee(e.amount, sym)}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deposits Summary Modal */}
      {showDepositsModal && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 no-print"
          onClick={() => setShowDepositsModal(false)}
        >
          <div
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold">কে কত টাকা জমা দিয়েছে</h3>
                <p className="text-xs text-slate-500">{activeSummary.period?.periodName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDepositsModal(false)}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-3 text-sm">
              {[...activeSummary.rows]
                .sort((a, b) => b.totalDeposit - a.totalDeposit)
                .map((r) => (
                  <div key={r.member.id} className="py-2.5 flex justify-between gap-3">
                    <div>
                      <div className="font-semibold">{r.member.name}</div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        Initial {formatCompactRupee(r.initialBalance, sym)} + বাজার {formatCompactRupee(r.marketPayments, sym)}
                      </div>
                    </div>
                    <div className="font-bold tabular-nums">{formatRupee(r.totalDeposit, sym)}</div>
                  </div>
                ))}
              <div className="pt-3 mt-1 flex justify-between font-bold border-t-2 border-slate-200 dark:border-slate-700">
                <span>মোট জমা (Total Deposit)</span>
                <span className="tabular-nums">{formatRupee(activeSummary.totalDeposits, sym)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UPI Payment Modal */}
      {showPaymentModal && (() => {
        const upiId = data.messOwner.upiId.trim();
        const payOwnerName = ownerName || 'মেস মালিক';
        const selectableRows: MemberPeriodRow[] =
          activeSummary.rows.length > 0
            ? activeSummary.rows
            : data.teamMembers.map((m) => ({
                member: m,
                totalMeals: 0,
                breakfastMeals: 0,
                lunchMeals: 0,
                dinnerMeals: 0,
                initialBalance: 0,
                marketPayments: 0,
                totalDeposit: 0,
                displayMealCost: 0,
                displayDue: 0,
                isGet: false,
                isPay: false,
                isSettled: true,
                memberExpenses: [],
              }));
        const selectedPayRow = paymentSelectedMemberId
          ? selectableRows.find((r) => String(r.member.id) === paymentSelectedMemberId) || null
          : null;
        const hasDue = selectedPayRow ? selectedPayRow.displayDue > 0.004 : false;
        const roundedDue = hasDue && selectedPayRow ? Math.max(1, Math.round(selectedPayRow.displayDue)) : 0;

        const handleTriggerUpi = (amountOrNull: number | null, label: string) => {
          if (!selectedPayRow || !upiId) return;
          const periodLabel = activeSummary.period?.periodName || 'Mess';
          const note = `${selectedPayRow.member.name} ${label} - ${periodLabel}`;
          let upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payOwnerName)}&cu=INR&tn=${encodeURIComponent(note)}`;
          if (amountOrNull !== null) {
            upiUrl += `&am=${encodeURIComponent(String(amountOrNull))}`;
          }
          setShowPaymentModal(false);
          setActiveTab('home');
          setRefreshBanner(
            `UPI অ্যাপ ওপেন করা হচ্ছে (${upiId})। পেমেন্ট হয়ে গেলে অপেক্ষা করুন, মেস মালিক (${payOwnerName}) কিছুক্ষণের মধ্যেই আপডেট করে দেবেন।`
          );
          window.setTimeout(() => setRefreshBanner(null), 9000);
          window.location.href = upiUrl;
        };

        return (
          <div
            className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 no-print"
            onClick={() => setShowPaymentModal(false)}
          >
            <div
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold">মেস পেমেন্ট (UPI Payment)</h3>
                  <p className="text-xs text-slate-500">{activeSummary.period?.periodName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <strong>নির্দেশনা (Instructions):</strong> পেমেন্ট হয়ে গেলে অপেক্ষা করুন, মেস মালিক কিছুক্ষণের মধ্যেই আপনার হিসাব আপডেট করে দেবেন।
                </div>

                {!upiId ? (
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-semibold text-red-700 dark:text-red-300">
                    মেস মালিকের UPI ID এখনও সেট করা হয়নি। Admin Panel → Settings থেকে মেস মালিক ও UPI ID সেট করুন।
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">মেস মালিক (Pay To)</span>
                      <span className="font-bold">{payOwnerName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">UPI ID</span>
                      <span className="font-mono font-semibold tabular-nums">{upiId}</span>
                    </div>
                    {data.messOwner.mobileNumber && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">মোবাইল নম্বর</span>
                        <span className="font-semibold tabular-nums">{data.messOwner.mobileNumber}</span>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    আপনার নাম নির্বাচন করুন (Select Member)
                  </label>
                  <select
                    value={paymentSelectedMemberId}
                    onChange={(e) => setPaymentSelectedMemberId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="">-- আপনার নাম নির্বাচন করুন --</option>
                    {selectableRows.map((r) => (
                      <option key={r.member.id} value={String(r.member.id)}>
                        {r.member.name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedPayRow && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-2.5">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">মোট জমা</span>
                      <span className="font-semibold tabular-nums">{formatRupee(selectedPayRow.totalDeposit, sym)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-slate-500">মিল খরচ</span>
                      <span className="font-semibold tabular-nums">{formatRupee(selectedPayRow.displayMealCost, sym)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 mt-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-100">বর্তমান হিসাব</span>
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          selectedPayRow.isGet
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : selectedPayRow.isPay
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-500'
                        }`}
                      >
                        {formatSignedBalance(selectedPayRow.displayDue, sym)}
                      </span>
                    </div>
                  </div>
                )}

                {selectedPayRow && upiId && (
                  <div className="flex flex-col gap-3.5 pt-1 pb-1">
                    {hasDue && (
                      <button
                        type="button"
                        onClick={() => handleTriggerUpi(roundedDue, 'Mess Due')}
                        className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-b from-red-500 to-red-600 hover:brightness-105 text-white border border-red-700 border-b-[5px] border-b-red-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_8px_16px_rgba(185,28,28,0.28)] hover:-translate-y-0.5 active:translate-y-[3px] active:border-b-2 transition-all flex items-center justify-center gap-3 select-none cursor-pointer"
                      >
                        <Wallet className="w-5 h-5 shrink-0" />
                        <span className="flex flex-col items-start leading-tight">
                          <span className="text-[15px] font-bold tabular-nums">
                            Pay Due ({sym}{roundedDue})
                          </span>
                          <span className="text-[11px] font-medium text-red-100">
                            বকেয়া টাকা UPI-তে পরিশোধ করুন
                          </span>
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTriggerUpi(null, 'Mess Advance')}
                      className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-b from-blue-600 via-[#163A7A] to-[#0D244F] hover:brightness-110 text-white border border-blue-900 border-b-[5px] border-b-[#071430] shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_16px_rgba(13,36,79,0.28)] hover:-translate-y-0.5 active:translate-y-[3px] active:border-b-2 transition-all flex items-center justify-center gap-3 select-none cursor-pointer"
                    >
                      <Plus className="w-5 h-5 shrink-0" />
                      <span className="flex flex-col items-start leading-tight">
                        <span className="text-[15px] font-bold">Pay Advance</span>
                        <span className="text-[11px] font-medium text-blue-100">
                          নিজের ইচ্ছামতো অগ্রিম টাকা জমা দিন
                        </span>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
