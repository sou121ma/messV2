export type MealSession = 'BREAKFAST' | 'LUNCH' | 'DINNER';

export interface UserProfile {
  id: number;
  name: string;
  mobileNumber: string;
  updatedAt: number;
}

export interface AppSettings {
  id: number;
  theme: 'LIGHT' | 'DARK';
  currencySymbol: string;
  lastSelectedPeriodId: number | null;
}

export interface TeamMember {
  id: number;
  name: string;
  initialBalance: number;
  createdAt: number;
  isActive: boolean;
}

export interface MealPeriod {
  id: number;
  periodName: string;
  startDate: number;
  endDate: number;
  createdAt: number;
}

export interface MarketExpense {
  id: number;
  periodId: number;
  description: string;
  amount: number;
  paidByMemberId: number;
  date: number;
  notes: string;
  createdAt: number;
}

export interface MealEntry {
  id: number;
  periodId: number;
  date: number;
  mealSession: MealSession;
  createdAt: number;
}

export interface MealParticipant {
  id: number;
  mealEntryId: number;
  memberId: number;
}

export interface PeriodMemberBalance {
  id: number;
  periodId: number;
  memberId: number;
  initialBalance: number;
  updatedAt: number;
}

export interface MessOwnerConfig {
  memberId: number | null;
  memberName: string;
  upiId: string;
  mobileNumber: string;
  updatedAt: number;
}

export interface MesserHisabData {
  app: 'MesserHisab';
  schemaVersion: number;
  exportedAt: number;
  userProfile: UserProfile;
  appSettings: AppSettings;
  messOwner: MessOwnerConfig;
  teamMembers: TeamMember[];
  mealPeriods: MealPeriod[];
  periodMemberBalances: PeriodMemberBalance[];
  marketExpenses: MarketExpense[];
  mealEntries: MealEntry[];
  mealParticipants: MealParticipant[];
  exportedPdfs: Array<Record<string, unknown>>;
}

export interface MemberPeriodRow {
  member: TeamMember;
  totalMeals: number;
  breakfastMeals: number;
  lunchMeals: number;
  dinnerMeals: number;
  initialBalance: number;
  marketPayments: number;
  totalDeposit: number;
  displayMealCost: number;
  displayDue: number;
  isGet: boolean;
  isPay: boolean;
  isSettled: boolean;
  memberExpenses: MarketExpense[];
}

export interface PeriodSummary {
  period: MealPeriod | null;
  totalMembers: number;
  totalMeals: number;
  totalExpense: number;
  mealRateExact: number;
  mealRateDisplay: number;
  totalDeposits: number;
  totalMealCostDisplay: number;
  totalDueToPay: number;
  totalGetBack: number;
  netBalanceDisplay: number;
  rows: MemberPeriodRow[];
}

const BENGALI_DAYS = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function roundHalfUp(num: number, decimals = 2): number {
  if (!Number.isFinite(num)) return 0;
  const factor = Math.pow(10, decimals);
  const sign = num < 0 ? -1 : 1;
  const rounded = Math.floor(Math.abs(num) * factor + 1e-9 + 0.5) / factor;
  const res = sign * rounded;
  return Object.is(res, -0) ? 0 : res;
}

export function formatIndianNumber(absNum: number, decimals: number): string {
  const fixed = absNum.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  let formattedInt = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedInt = `${rest},${last3}`;
  }
  return decimals > 0 ? `${formattedInt}.${decPart}` : formattedInt;
}

export function formatRupee(amount: number, sym = '₹'): string {
  const rounded = roundHalfUp(amount, 2);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${sym}${formatIndianNumber(Math.abs(rounded), 2)}`;
}

export function formatCompactRupee(amount: number, sym = '₹'): string {
  const rounded = roundHalfUp(amount, 2);
  const sign = rounded < 0 ? '-' : '';
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  return `${sign}${sym}${formatIndianNumber(Math.abs(rounded), isWhole ? 0 : 2)}`;
}

export function formatSignedBalance(dueAmount: number, sym = '₹'): string {
  const rounded = roundHalfUp(dueAmount, 2);
  if (rounded < 0) return `-${sym}${formatIndianNumber(Math.abs(rounded), 2)} (পাবে / Get)`;
  if (rounded > 0) return `+${sym}${formatIndianNumber(rounded, 2)} (দেবে / Pay)`;
  return `${sym}0.00 (Settled)`;
}

export function formatDateWithBengaliDayUtc(epochMs: number): string {
  const d = new Date(Number(epochMs));
  if (Number.isNaN(d.getTime())) return '--';
  const dayBn = BENGALI_DAYS[d.getUTCDay()] || '';
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()} (${dayBn})`;
}

export function formatPeriodRangeUtc(startMs: number, endMs: number): string {
  const s = new Date(Number(startMs));
  const e = new Date(Number(endMs));
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return '';
  return `${String(s.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[s.getUTCMonth()]} – ${String(e.getUTCDate()).padStart(2, '0')} ${MONTHS_SHORT[e.getUTCMonth()]} ${e.getUTCFullYear()}`;
}

export function epochMsToDateInput(ms?: number): string {
  const d = new Date(ms || Date.now());
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function dateInputToEpochMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

export function getBengaliGreeting(date = new Date()): string {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'শুভ সকাল';
  if (h >= 12 && h < 17) return 'শুভ দুপুর';
  if (h >= 17 && h < 20) return 'শুভ সন্ধ্যা';
  return 'শুভ রাত্রি';
}

export function normalizeMesserHisabJson(raw: unknown): MesserHisabData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Root JSON must be a MesserHisab object.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'MesserHisab') {
    throw new Error('Invalid backup file: expected "app": "MesserHisab".');
  }
  const required = ['teamMembers', 'mealPeriods', 'marketExpenses', 'mealEntries', 'mealParticipants'];
  for (const key of required) {
    if (!Array.isArray(obj[key])) {
      throw new Error(`Invalid backup schema: missing "${key}" array.`);
    }
  }
  const up = (obj.userProfile as Record<string, unknown>) || {};
  const as = (obj.appSettings as Record<string, unknown>) || {};
  const mo = (obj.messOwner as Record<string, unknown>) || {};

  const teamMembers: TeamMember[] = (obj.teamMembers as Array<Record<string, unknown>>).map((m) => ({
    id: Number(m.id),
    name: String(m.name || 'Unnamed'),
    initialBalance: Number(m.initialBalance || 0) || 0,
    createdAt: Number(m.createdAt || Date.now()),
    isActive: m.isActive !== false,
  }));

  const mealPeriods: MealPeriod[] = (obj.mealPeriods as Array<Record<string, unknown>>).map((p) => ({
    id: Number(p.id),
    periodName: String(p.periodName || 'Period'),
    startDate: Number(p.startDate || 0),
    endDate: Number(p.endDate || 0),
    createdAt: Number(p.createdAt || Date.now()),
  }));

  const lastSelectedPeriodId =
    as.lastSelectedPeriodId != null
      ? Number(as.lastSelectedPeriodId)
      : mealPeriods[0]?.id ?? null;

  let periodMemberBalances: PeriodMemberBalance[] = Array.isArray(obj.periodMemberBalances)
    ? (obj.periodMemberBalances as Array<Record<string, unknown>>).map((pb, idx) => ({
        id: Number(pb.id || idx + 1),
        periodId: Number(pb.periodId),
        memberId: Number(pb.memberId),
        initialBalance: Number(pb.initialBalance || 0) || 0,
        updatedAt: Number(pb.updatedAt || Date.now()),
      }))
    : [];

  if (periodMemberBalances.length === 0 && lastSelectedPeriodId !== null) {
    let nextPbId = 1;
    periodMemberBalances = teamMembers
      .filter((m) => Math.abs(m.initialBalance) > 0.0001)
      .map((m) => ({
        id: nextPbId++,
        periodId: lastSelectedPeriodId,
        memberId: m.id,
        initialBalance: m.initialBalance,
        updatedAt: Number(obj.exportedAt || Date.now()),
      }));
  }

  const ownerMemberId = mo.memberId != null && Number(mo.memberId) > 0 ? Number(mo.memberId) : null;
  const ownerMember = ownerMemberId ? teamMembers.find((m) => m.id === ownerMemberId) : null;

  return {
    app: 'MesserHisab',
    schemaVersion: Number(obj.schemaVersion || 1),
    exportedAt: Number(obj.exportedAt || Date.now()),
    userProfile: {
      id: Number(up.id || 1),
      name: String(up.name || ''),
      mobileNumber: String(up.mobileNumber || ''),
      updatedAt: Number(up.updatedAt || Date.now()),
    },
    appSettings: {
      id: Number(as.id || 1),
      theme: String(as.theme || 'LIGHT').toUpperCase() === 'DARK' ? 'DARK' : 'LIGHT',
      currencySymbol: String(as.currencySymbol || '₹') || '₹',
      lastSelectedPeriodId,
    },
    messOwner: {
      memberId: ownerMemberId,
      memberName: String(mo.memberName || ownerMember?.name || ''),
      upiId: String(mo.upiId || ''),
      mobileNumber: String(mo.mobileNumber || ''),
      updatedAt: Number(mo.updatedAt || 0),
    },
    teamMembers,
    mealPeriods,
    periodMemberBalances,
    marketExpenses: (obj.marketExpenses as Array<Record<string, unknown>>).map((e) => ({
      id: Number(e.id),
      periodId: Number(e.periodId),
      description: String(e.description || ''),
      amount: Number(e.amount || 0) || 0,
      paidByMemberId: Number(e.paidByMemberId),
      date: Number(e.date || 0),
      notes: String(e.notes || ''),
      createdAt: Number(e.createdAt || Date.now()),
    })),
    mealEntries: (obj.mealEntries as Array<Record<string, unknown>>).map((me) => {
      const s = String(me.mealSession || 'DINNER').toUpperCase();
      const mealSession: MealSession = s === 'BREAKFAST' || s === 'LUNCH' ? s : 'DINNER';
      return {
        id: Number(me.id),
        periodId: Number(me.periodId),
        date: Number(me.date || 0),
        mealSession,
        createdAt: Number(me.createdAt || Date.now()),
      };
    }),
    mealParticipants: (obj.mealParticipants as Array<Record<string, unknown>>).map((mp) => ({
      id: Number(mp.id),
      mealEntryId: Number(mp.mealEntryId),
      memberId: Number(mp.memberId),
    })),
    exportedPdfs: Array.isArray(obj.exportedPdfs) ? (obj.exportedPdfs as Array<Record<string, unknown>>) : [],
  };
}

export function getPeriodInitialBalance(
  data: MesserHisabData,
  periodId: number | null,
  member: TeamMember
): number {
  if (periodId !== null) {
    const entry = data.periodMemberBalances.find(
      (pb) => pb.periodId === periodId && pb.memberId === member.id
    );
    if (entry) return Number(entry.initialBalance) || 0;
    if (data.periodMemberBalances.length === 0 && data.appSettings.lastSelectedPeriodId === periodId) {
      return Number(member.initialBalance) || 0;
    }
    return 0;
  }
  return Number(member.initialBalance) || 0;
}

export function serializeToAndroidBackupJson(data: MesserHisabData): string {
  const activePeriodId = data.appSettings.lastSelectedPeriodId;
  const out = {
    app: 'MesserHisab',
    schemaVersion: 1,
    exportedAt: Date.now(),
    userProfile: data.userProfile,
    appSettings: data.appSettings,
    messOwner: data.messOwner,
    teamMembers: data.teamMembers.map((m) => {
      const bal = activePeriodId !== null ? getPeriodInitialBalance(data, activePeriodId, m) : m.initialBalance;
      return {
        id: m.id,
        name: m.name,
        initialBalance: Math.abs(bal) < 0.0001 ? '0' : bal.toFixed(2),
        createdAt: m.createdAt,
        isActive: m.isActive,
      };
    }),
    mealPeriods: data.mealPeriods,
    periodMemberBalances: data.periodMemberBalances.map((pb) => ({
      id: pb.id,
      periodId: pb.periodId,
      memberId: pb.memberId,
      initialBalance: Math.abs(pb.initialBalance) < 0.0001 ? '0' : pb.initialBalance.toFixed(2),
      updatedAt: pb.updatedAt,
    })),
    marketExpenses: data.marketExpenses.map((e) => ({
      id: e.id,
      periodId: e.periodId,
      description: e.description,
      amount: e.amount.toFixed(2),
      paidByMemberId: e.paidByMemberId,
      date: e.date,
      notes: e.notes,
      createdAt: e.createdAt,
    })),
    mealEntries: data.mealEntries,
    mealParticipants: data.mealParticipants,
    exportedPdfs: data.exportedPdfs,
  };
  return JSON.stringify(out, null, 2);
}

export function calculatePeriodSummary(data: MesserHisabData, periodId: number | null): PeriodSummary {
  const period = data.mealPeriods.find((p) => p.id === periodId) || null;
  const periodExpenses = period ? data.marketExpenses.filter((e) => e.periodId === period.id) : [];
  const periodMeals = period ? data.mealEntries.filter((me) => me.periodId === period.id) : [];

  const partByEntry = new Map<number, MealParticipant[]>();
  for (const mp of data.mealParticipants) {
    const list = partByEntry.get(mp.mealEntryId) || [];
    list.push(mp);
    partByEntry.set(mp.mealEntryId, list);
  }

  const expenseMemberIds = new Set(periodExpenses.map((e) => e.paidByMemberId));
  const mealMemberIds = new Set<number>();
  for (const me of periodMeals) {
    for (const p of partByEntry.get(me.id) || []) mealMemberIds.add(p.memberId);
  }

  const relevantMembers = data.teamMembers.filter(
    (m) =>
      m.isActive ||
      expenseMemberIds.has(m.id) ||
      mealMemberIds.has(m.id) ||
      Math.abs(getPeriodInitialBalance(data, period?.id ?? null, m)) > 0.0001
  );

  const totalExpensePaise = periodExpenses.reduce((acc, e) => acc + Math.round(e.amount * 100), 0);
  const totalExpenseExact = totalExpensePaise / 100;
  const totalMeals = periodMeals.reduce((acc, me) => acc + (partByEntry.get(me.id)?.length || 0), 0);
  const mealRateExact = totalMeals > 0 ? totalExpenseExact / totalMeals : 0;
  const mealRateDisplay = roundHalfUp(mealRateExact, 2);

  const expensesByMember = new Map<number, MarketExpense[]>();
  for (const e of periodExpenses) {
    const list = expensesByMember.get(e.paidByMemberId) || [];
    list.push(e);
    expensesByMember.set(e.paidByMemberId, list);
  }

  const bMap = new Map<number, number>();
  const lMap = new Map<number, number>();
  const dMap = new Map<number, number>();

  for (const me of periodMeals) {
    const target = me.mealSession === 'BREAKFAST' ? bMap : me.mealSession === 'LUNCH' ? lMap : dMap;
    for (const p of partByEntry.get(me.id) || []) {
      target.set(p.memberId, (target.get(p.memberId) || 0) + 1);
    }
  }

  const rows: MemberPeriodRow[] = relevantMembers.map((member) => {
    const breakfastMeals = bMap.get(member.id) || 0;
    const lunchMeals = lMap.get(member.id) || 0;
    const dinnerMeals = dMap.get(member.id) || 0;
    const memberMeals = breakfastMeals + lunchMeals + dinnerMeals;

    const initialBalance = getPeriodInitialBalance(data, period?.id ?? null, member);
    const memberExpenses = expensesByMember.get(member.id) || [];
    const marketPayments = memberExpenses.reduce((acc, e) => acc + Math.round(e.amount * 100), 0) / 100;
    const totalDeposit = roundHalfUp(initialBalance + marketPayments, 2);
    const displayMealCost = roundHalfUp(totalMeals > 0 ? mealRateExact * memberMeals : 0, 2);
    const displayDue = roundHalfUp(displayMealCost - totalDeposit, 2);

    return {
      member,
      totalMeals: memberMeals,
      breakfastMeals,
      lunchMeals,
      dinnerMeals,
      initialBalance,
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
