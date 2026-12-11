import { unstable_cache } from "next/cache";
import { cache } from "react";
import {
  isAttendanceDraftNote,
  parseAttendanceDraftNote,
  isAttendanceWorkerPresetNote,
  isSystemProjectCode,
} from "@/lib/attendance-worker-preset-store";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  COST_CATEGORIES,
  type ExpenseCategoryOption,
  getCostCategoryLabel,
  isHiddenCostCategory,
  mergeExpenseCategoryOptions,
  PROJECT_STATUSES,
  resolveSummaryCostCategory,
  toCategorySlug,
  WORKER_TEAMS,
  WORKER_TEAM_LABEL,
} from "@/lib/constants";
import { getCurrentJakartaDate, getMonthStartJakartaDate } from "@/lib/date";
import { readExcelDatabase } from "@/lib/excel-db";
import { getFirestoreServerClient } from "@/lib/firebase";
import {
  KMP_CIANJUR_MATERIAL_CHECKLIST,
  isRemovedKmpCianjurMaterial,
  type KmpMaterialChecklistRule,
} from "@/lib/kmp-materials";
import { activeDataSource } from "@/lib/storage";
import {
  getSupabaseAttendanceSelect,
  getSupabasePayrollResetSelect,
  getSupabaseServerClient,
  withSupabaseSpecialistTeamNameFallback,
} from "@/lib/supabase";
import type {
  AttendanceRecord,
  CategoryTotal,
  ClientCategoryTotal,
  DashboardData,
  ExpenseEntry,
  Project,
  ProjectDetail,
  ProjectExpenseSearchPage,
  ProjectExpenseSearchResult,
  SystemUpdate,
  WageProjectSummary,
  WageProjectTeamSummary,
  WageRecap,
  WageTeamSummary,
  WageWorkerSummary,
} from "@/lib/types";

const sampleProjects: Project[] = [
  {
    id: "sample-1",
    name: "Renovasi Kantor Selatan",
    code: "RKS-001",
    clientName: "PT Sumber Jaya",
    startDate: "2026-01-10",
    status: "aktif",
    createdAt: "2026-01-10T09:00:00.000Z",
  },
  {
    id: "sample-2",
    name: "Pembangunan Gudang Timur",
    code: "PGT-014",
    clientName: "CV Maju Beton",
    startDate: "2025-12-18",
    status: "aktif",
    createdAt: "2025-12-18T07:00:00.000Z",
  },
];

const sampleExpenses: ExpenseEntry[] = [
  {
    id: "exp-1",
    projectId: "sample-1",
    projectName: "Renovasi Kantor Selatan",
    category: "material",
    specialistType: null,
    requesterName: "Mandor Lapangan",
    description: "Pembelian semen dan cat",
    recipientName: "TB Sinar Bangun",
    quantity: 1,
    unitLabel: "paket",
    usageInfo: "Kebutuhan finishing area lobby",
    unitPrice: 9200000,
    amount: 9200000,
    expenseDate: "2026-02-12",
    createdAt: "2026-02-12T10:00:00.000Z",
  },
  {
    id: "exp-2",
    projectId: "sample-1",
    projectName: "Renovasi Kantor Selatan",
    category: "upah_kasbon_tukang",
    specialistType: null,
    requesterName: "Rian",
    description: "Kasbon mingguan tim tukang",
    recipientName: "Mandor lapangan",
    quantity: 1,
    unitLabel: "transaksi",
    usageInfo: "Kasbon mingguan",
    unitPrice: 2750000,
    amount: 2750000,
    expenseDate: "2026-02-11",
    createdAt: "2026-02-11T11:00:00.000Z",
  },
  {
    id: "exp-3",
    projectId: "sample-2",
    projectName: "Pembangunan Gudang Timur",
    category: "operasional",
    specialistType: null,
    requesterName: "Admin Proyek",
    description: "Bensin, tol, konsumsi",
    recipientName: "Operasional Proyek",
    quantity: 1,
    unitLabel: "paket",
    usageInfo: "Operasional harian",
    unitPrice: 1350000,
    amount: 1350000,
    expenseDate: "2026-02-09",
    createdAt: "2026-02-09T11:00:00.000Z",
  },
];

const sampleAttendance: AttendanceRecord[] = [
  {
    id: "att-1",
    projectId: "sample-1",
    projectName: "Renovasi Kantor Selatan",
    workerName: "Dedi",
    teamType: "tukang",
    specialistTeamName: null,
    status: "hadir",
    workDays: 1,
    dailyWage: 250000,
    overtimeHours: 2,
    overtimeWage: 25000,
    overtimePay: 50000,
    kasbonAmount: 150000,
    reimburseType: null,
    reimburseAmount: 0,
    netPay: 150000,
    payrollPaid: false,
    attendanceDate: "2026-02-14",
    notes: "Lembur 2 jam",
    createdAt: "2026-02-14T17:00:00.000Z",
  },
  {
    id: "att-2",
    projectId: "sample-2",
    projectName: "Pembangunan Gudang Timur",
    workerName: "Joko",
    teamType: "laden",
    specialistTeamName: null,
    status: "hadir",
    workDays: 1,
    dailyWage: 230000,
    overtimeHours: 0,
    overtimeWage: 0,
    overtimePay: 0,
    kasbonAmount: 50000,
    reimburseType: null,
    reimburseAmount: 0,
    netPay: 180000,
    payrollPaid: false,
    attendanceDate: "2026-02-14",
    notes: null,
    createdAt: "2026-02-14T17:20:00.000Z",
  },
  {
    id: "att-3",
    projectId: "sample-1",
    projectName: "Renovasi Kantor Selatan",
    workerName: "Rian",
    teamType: "spesialis",
    specialistTeamName: "Tim Baja",
    status: "izin",
    workDays: 1,
    dailyWage: 0,
    overtimeHours: 0,
    overtimeWage: 0,
    overtimePay: 0,
    kasbonAmount: 0,
    reimburseType: null,
    reimburseAmount: 0,
    netPay: 0,
    payrollPaid: false,
    attendanceDate: "2026-02-13",
    notes: "Izin keluarga",
    createdAt: "2026-02-13T17:20:00.000Z",
  },
];

const samplePayrollResets: Array<{
  projectId: string;
  teamType: "tukang" | "laden" | "spesialis";
  specialistTeamName: string | null;
  workerName: string | null;
  paidUntilDate: string;
}> = [];

function toDateOnly(value: string) {
  return value.slice(0, 10);
}

function resolveWorkDays(value: unknown) {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 1;
  }
  return parsed;
}

function getAttendanceTotalWage(row: AttendanceRecord) {
  if (row.status !== "hadir") {
    return 0;
  }
  return row.dailyWage * row.workDays;
}

function getAttendanceOvertimePay(row: AttendanceRecord) {
  if (row.status !== "hadir") {
    return 0;
  }
  return row.overtimePay;
}

function isAttendanceWorkerPresetRow(row: Record<string, unknown>) {
  return isAttendanceWorkerPresetNote(typeof row.notes === "string" ? row.notes : null);
}

function isAttendanceWorkerPresetProjectRow(row: Record<string, unknown>) {
  return isSystemProjectCode(typeof row.code === "string" ? row.code : null);
}

function isDraftAttendanceRow(row: Record<string, unknown>) {
  return isAttendanceDraftNote(typeof row.notes === "string" ? row.notes : null);
}

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function resolveClientScopeName(value: string | null | undefined) {
  const trimmed = (value ?? "").trim();
  return trimmed || "Tanpa Klien";
}

function resolveLegacySpecialistTeamName(params: {
  teamType: string;
  specialistTeamName: string | null;
  projectName?: string;
}) {
  if (params.teamType !== "spesialis" || params.specialistTeamName) {
    return params.specialistTeamName;
  }

  const projectLabel = params.projectName?.trim() ?? "";
  if (!projectLabel) {
    return null;
  }

  const match = /^TIM\s+SPESIALIS\s+(.+)$/i.exec(projectLabel);
  if (!match) {
    return null;
  }

  const derivedTeamName = match[1]?.trim() ?? "";
  return derivedTeamName || null;
}

function resolveClientScopeKey(value: string | null | undefined) {
  return resolveClientScopeName(value).toLowerCase();
}

function getMonthStartDate() {
  return getMonthStartJakartaDate();
}

function getTodayDate() {
  return getCurrentJakartaDate();
}

function resolveJoinName(value: unknown) {
  if (Array.isArray(value)) {
    const first = value[0];
    if (first && typeof first === "object" && "name" in first) {
      const name = (first as { name?: unknown }).name;
      return typeof name === "string" ? name : undefined;
    }
  }

  if (value && typeof value === "object" && "name" in value) {
    const name = (value as { name?: unknown }).name;
    return typeof name === "string" ? name : undefined;
  }

  return undefined;
}

function isFirebaseNotFoundError(error: unknown) {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const withCode = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = withCode.code;
  const message = typeof withCode.message === "string" ? withCode.message.toUpperCase() : "";
  const details = typeof withCode.details === "string" ? withCode.details.toUpperCase() : "";
  return code === 5 || code === "5" || message.includes("NOT_FOUND") || details.includes("NOT_FOUND");
}

let hasWarnedFirebaseDatabaseMissing = false;

function mapFirebaseRecord(id: string, data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object") {
    return null;
  }
  return { id, ...(data as Record<string, unknown>) };
}

async function getFirebaseCollectionRows(collectionName: string): Promise<Record<string, unknown>[]> {
  const firestore = getFirestoreServerClient();
  if (!firestore) {
    return [];
  }

  try {
    const snapshot = await firestore.collection(collectionName).get();
    return snapshot.docs
      .map((doc) => mapFirebaseRecord(doc.id, doc.data()))
      .filter((row): row is Record<string, unknown> => Boolean(row));
  } catch (error) {
    if (isFirebaseNotFoundError(error)) {
      if (!hasWarnedFirebaseDatabaseMissing) {
        hasWarnedFirebaseDatabaseMissing = true;
        console.warn(
          "[firebase] Firestore database belum ditemukan. Buat database dulu di Firebase Console (Firestore).",
        );
      }
    } else {
      console.warn(`[firebase] gagal membaca koleksi "${collectionName}".`, error);
    }
    return [];
  }
}

async function getFirebaseDocRow(
  collectionName: string,
  id: string,
): Promise<Record<string, unknown> | null> {
  const firestore = getFirestoreServerClient();
  if (!firestore) {
    return null;
  }

  try {
    const doc = await firestore.collection(collectionName).doc(id).get();
    if (!doc.exists) {
      return null;
    }

    return mapFirebaseRecord(doc.id, doc.data());
  } catch (error) {
    if (isFirebaseNotFoundError(error)) {
      if (!hasWarnedFirebaseDatabaseMissing) {
        hasWarnedFirebaseDatabaseMissing = true;
        console.warn(
          "[firebase] Firestore database belum ditemukan. Buat database dulu di Firebase Console (Firestore).",
        );
      }
    } else {
      console.warn(`[firebase] gagal membaca dokumen "${collectionName}/${id}".`, error);
    }
    return null;
  }
}

type SupabasePagedRowsQuery = {
  eq(column: string, value: unknown): SupabasePagedRowsQuery;
  in(column: string, values: unknown[]): SupabasePagedRowsQuery;
  ilike(column: string, pattern: string): SupabasePagedRowsQuery;
  gte(column: string, value: unknown): SupabasePagedRowsQuery;
  lt(column: string, value: unknown): SupabasePagedRowsQuery;
  lte(column: string, value: unknown): SupabasePagedRowsQuery;
  order(column: string, options?: { ascending?: boolean }): SupabasePagedRowsQuery;
  range(
    from: number,
    to: number,
  ): Promise<{
    data: Record<string, unknown>[] | null;
    error: unknown;
  }>;
};

async function getAllSupabaseRows(
  table: string,
  select: string,
  configure?: (query: SupabasePagedRowsQuery) => SupabasePagedRowsQuery,
  pageSize = 1000,
): Promise<Record<string, unknown>[]> {
  const result = await getAllSupabaseRowsResult(table, select, configure, pageSize);
  return result.data ?? [];
}

async function getAllSupabaseRowsResult(
  table: string,
  select: string,
  configure?: (query: SupabasePagedRowsQuery) => SupabasePagedRowsQuery,
  pageSize = 1000,
): Promise<{
  data: Record<string, unknown>[] | null;
  error: unknown;
}> {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return {
      data: [],
      error: null,
    };
  }

  const rows: Record<string, unknown>[] = [];
  let from = 0;

  while (true) {
    let query = supabase.from(table).select(select) as unknown as SupabasePagedRowsQuery;
    if (configure) {
      query = configure(query);
    }

    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error || !data) {
      return {
        data: null,
        error,
      };
    }

    rows.push(...data);
    if (data.length < pageSize) {
      break;
    }

    from += pageSize;
  }

  return {
    data: rows,
    error: null,
  };
}

const SUPABASE_CACHE_REVALIDATE_SECONDS = 60;
const SUPABASE_PROJECT_SELECT =
  "id, name, code, client_name, start_date, contract_value, status, created_at";
const SUPABASE_EXPENSE_METADATA_SELECT =
  "id, project_id, requester_name, description, usage_info, recipient_name, unit_label, category, amount, expense_date, created_at";
const SUPABASE_EXPENSE_FULL_SELECT =
  "id, project_id, category, specialist_type, requester_name, description, recipient_name, quantity, unit_label, usage_info, unit_price, amount, expense_date, created_at";
type CachedSupabaseExpenseMetadata = {
  categoryRows: Record<string, unknown>[];
  expenseRows: Record<string, unknown>[];
};

const getCachedSupabaseProjectRows = unstable_cache(
  async (): Promise<Record<string, unknown>[]> => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return [];
    }

    const { data, error } = await supabase
      .from("projects")
      .select(SUPABASE_PROJECT_SELECT)
      .order("created_at", { ascending: false });

    if (error || !data) {
      return [];
    }

    return data.filter((row) => !isAttendanceWorkerPresetProjectRow(row));
  },
  ["supabase-project-rows"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.projects],
  },
);

const getCachedSupabaseExpenseCategoryRows = unstable_cache(
  async (): Promise<Record<string, unknown>[]> => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return [];
    }

    const { data, error } = await supabase
      .from("expense_categories")
      .select("slug, label")
      .order("created_at", { ascending: true });
    return !error && Array.isArray(data) ? data : [];
  },
  ["supabase-expense-category-rows"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.expenseCategories],
  },
);

// Expense collections can exceed Next.js's 2 MB unstable_cache limit.
// Use request memoization so repeated reads in one render still share the same fetch.
const getCachedSupabaseExpenseMetadata = cache(
  async (): Promise<CachedSupabaseExpenseMetadata> => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return {
        categoryRows: [],
        expenseRows: [],
      };
    }

    const [categoryRows, expenseRows] = await Promise.all([
      getCachedSupabaseExpenseCategoryRows(),
      getAllSupabaseRows(
        "project_expenses",
        SUPABASE_EXPENSE_METADATA_SELECT,
        (query) => query.order("expense_date", { ascending: false }),
      ),
    ]);

    return {
      categoryRows,
      expenseRows,
    };
  },
);

const getCachedSupabaseProjectRowById = unstable_cache(
  async (projectId: string): Promise<Record<string, unknown> | null> => {
    const supabase = getSupabaseServerClient();
    if (!supabase || !projectId) {
      return null;
    }

    const { data, error } = await supabase
      .from("projects")
      .select(SUPABASE_PROJECT_SELECT)
      .eq("id", projectId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    if (isAttendanceWorkerPresetProjectRow(data)) {
      return null;
    }

    return data;
  },
  ["supabase-project-row-by-id"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.projects],
  },
);

const getCachedSupabaseProjectExpenseRows = cache(
  async (projectId: string): Promise<Record<string, unknown>[]> => {
    if (!projectId) {
      return [];
    }

    return getAllSupabaseRows(
      "project_expenses",
      SUPABASE_EXPENSE_FULL_SELECT,
      (query) => query.eq("project_id", projectId).order("expense_date", { ascending: true }),
    );
  },
);

const getCachedSupabaseProjectMaterialExpenseRows = cache(
  async (projectId: string): Promise<Record<string, unknown>[]> => {
    if (!projectId) {
      return [];
    }

    return getAllSupabaseRows(
      "project_expenses",
      SUPABASE_EXPENSE_METADATA_SELECT,
      (query) =>
        query
          .eq("project_id", projectId)
          .ilike("category", "%material%")
          .order("expense_date", { ascending: true }),
    );
  },
);

const getCachedSupabaseAllExpenseRows = cache(
  async (): Promise<Record<string, unknown>[]> =>
    getAllSupabaseRows("project_expenses", SUPABASE_EXPENSE_FULL_SELECT),
);

// Attendance collections can also exceed Next.js's 2 MB unstable_cache limit.
// Keep them request-memoized instead of persisting the whole payload in the data cache.
const getCachedSupabaseAllAttendanceRows = cache(
  async (): Promise<Record<string, unknown>[]> => getFreshSupabaseAllAttendanceRows(),
);

async function getFreshSupabaseAllAttendanceRows() {
  const result = await withSupabaseSpecialistTeamNameFallback<Record<string, unknown>[]>(
    ({ omitSpecialistTeamName }) =>
      getAllSupabaseRowsResult(
        "attendance_records",
        getSupabaseAttendanceSelect({ omitSpecialistTeamName }),
      ),
  );
  return (result.data ?? []).filter((row) => !isAttendanceWorkerPresetRow(row));
}

const getCachedSupabasePayrollResetRows = unstable_cache(
  async (): Promise<Record<string, unknown>[]> => {
    const result = await withSupabaseSpecialistTeamNameFallback<Record<string, unknown>[]>(
      ({ omitSpecialistTeamName }) =>
        getAllSupabaseRowsResult(
          "payroll_resets",
          getSupabasePayrollResetSelect({ omitSpecialistTeamName }),
        ),
    );
    return result.data ?? [];
  },
  ["supabase-payroll-resets"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.payrollResets],
  },
);

type PayrollResetRow = {
  projectId: string;
  teamType: "tukang" | "laden" | "spesialis";
  specialistTeamName: string | null;
  workerName: string | null;
  paidUntilDate: string;
};

function mapPayrollResetRow(row: Record<string, unknown>): PayrollResetRow | null {
  const teamTypeValue = String(row.team_type ?? "");
  if (teamTypeValue !== "tukang" && teamTypeValue !== "laden" && teamTypeValue !== "spesialis") {
    return null;
  }

  return {
    projectId: String(row.project_id ?? ""),
    teamType: teamTypeValue,
    specialistTeamName:
      typeof row.specialist_team_name === "string" ? row.specialist_team_name : null,
    workerName: typeof row.worker_name === "string" ? row.worker_name : null,
    paidUntilDate: String(row.paid_until_date ?? ""),
  };
}

function buildCategoryTotals(
  expenses: ExpenseEntry[],
  categoryOptions?: ExpenseCategoryOption[],
): CategoryTotal[] {
  const totalsByCategory = new Map<string, number>();
  for (const expense of expenses) {
    const category = resolveSummaryCostCategory({
      category: expense.category,
      description: expense.description,
      usageInfo: expense.usageInfo,
    });
    if (!category) {
      continue;
    }
    totalsByCategory.set(category, (totalsByCategory.get(category) ?? 0) + expense.amount);
  }

  const mergedOptions =
    categoryOptions && categoryOptions.length > 0
      ? mergeExpenseCategoryOptions(categoryOptions, Array.from(totalsByCategory.keys()))
      : mergeExpenseCategoryOptions(Array.from(totalsByCategory.keys()));

  return mergedOptions.map((item) => ({
    category: item.value,
    label: item.label,
    total: totalsByCategory.get(item.value) ?? 0,
  }));
}

function buildCategoryTotalsByClient(
  expenses: ExpenseEntry[],
  projects: Project[],
  categoryOptions?: ExpenseCategoryOption[],
): ClientCategoryTotal[] {
  const projectById = new Map(projects.map((project) => [project.id, project] as const));
  const projectCountByClientKey = new Map<string, { clientName: string; count: number }>();
  for (const project of projects) {
    const clientName = resolveClientScopeName(project.clientName);
    const clientKey = resolveClientScopeKey(project.clientName);
    if (!projectCountByClientKey.has(clientKey)) {
      projectCountByClientKey.set(clientKey, {
        clientName,
        count: 0,
      });
    }
    projectCountByClientKey.get(clientKey)!.count += 1;
  }

  const totalsByClientKey = new Map<
    string,
    {
      clientName: string;
      totalExpense: number;
      totalsByCategory: Map<string, number>;
    }
  >();

  for (const expense of expenses) {
    const project = projectById.get(expense.projectId);
    const clientName = resolveClientScopeName(project?.clientName);
    const clientKey = resolveClientScopeKey(project?.clientName);
    const category = resolveSummaryCostCategory({
      category: expense.category,
      description: expense.description,
      usageInfo: expense.usageInfo,
    });
    if (!category) {
      continue;
    }

    if (!totalsByClientKey.has(clientKey)) {
      totalsByClientKey.set(clientKey, {
        clientName,
        totalExpense: 0,
        totalsByCategory: new Map<string, number>(),
      });
    }

    const clientTotals = totalsByClientKey.get(clientKey)!;
    clientTotals.totalExpense += expense.amount;
    clientTotals.totalsByCategory.set(
      category,
      (clientTotals.totalsByCategory.get(category) ?? 0) + expense.amount,
    );
  }

  return Array.from(totalsByClientKey.entries())
    .map(([clientKey, summary]) => {
      const mergedOptions =
        categoryOptions && categoryOptions.length > 0
          ? mergeExpenseCategoryOptions(categoryOptions, Array.from(summary.totalsByCategory.keys()))
          : mergeExpenseCategoryOptions(Array.from(summary.totalsByCategory.keys()));

      return {
        clientName: summary.clientName,
        projectCount: projectCountByClientKey.get(clientKey)?.count ?? 0,
        totalExpense: summary.totalExpense,
        categoryTotals: mergedOptions
          .map((item) => ({
            category: item.value,
            label: item.label,
            total: summary.totalsByCategory.get(item.value) ?? 0,
          }))
          .filter((item) => item.total !== 0),
      };
    })
    .sort((a, b) => {
      if (b.totalExpense !== a.totalExpense) {
        return b.totalExpense - a.totalExpense;
      }
      return a.clientName.localeCompare(b.clientName, "id-ID");
    });
}

function buildWageSummary(rows: AttendanceRecord[]) {
  const totals: Record<string, WageProjectSummary & { workerNames: Set<string> }> = {};

  for (const row of rows) {
    if (!totals[row.projectId]) {
      totals[row.projectId] = {
        projectId: row.projectId,
        projectName: row.projectName ?? "Project",
        totalDailyWage: 0,
        totalKasbon: 0,
        totalNetPay: 0,
        workerCount: 0,
        workerNames: new Set<string>(),
      };
    }

    const projectTotal = totals[row.projectId];
    projectTotal.totalDailyWage += getAttendanceTotalWage(row);
    projectTotal.totalKasbon += row.kasbonAmount;
    projectTotal.totalNetPay += row.netPay;
    projectTotal.workerNames.add(row.workerName);
  }

  return Object.values(totals)
    .map((item) => ({
      projectId: item.projectId,
      projectName: item.projectName,
      totalDailyWage: item.totalDailyWage,
      totalKasbon: item.totalKasbon,
      totalNetPay: item.totalNetPay,
      workerCount: item.workerNames.size,
    }))
    .sort((a, b) => b.totalNetPay - a.totalNetPay);
}

function buildWageTeamSummary(rows: AttendanceRecord[]) {
  const totals: Record<string, WageTeamSummary & { workerNames: Set<string> }> = {};

  for (const row of rows) {
    const key =
      row.teamType === "spesialis"
        ? `spesialis:${(row.specialistTeamName ?? "Tim Spesialis").toLowerCase()}`
        : row.teamType;
    const label =
      row.teamType === "spesialis"
        ? `Tim Spesialis - ${row.specialistTeamName ?? "Lainnya"}`
        : row.teamType === "laden"
          ? "Laden"
          : "Tukang";

    if (!totals[key]) {
      totals[key] = {
        key,
        label,
        totalDailyWage: 0,
        totalKasbon: 0,
        totalNetPay: 0,
        workerCount: 0,
        workerNames: new Set<string>(),
      };
    }

    const summary = totals[key];
    summary.totalDailyWage += getAttendanceTotalWage(row);
    summary.totalKasbon += row.kasbonAmount;
    summary.totalNetPay += row.netPay;
    summary.workerNames.add(row.workerName);
  }

  return Object.values(totals)
    .map((item) => ({
      key: item.key,
      label: item.label,
      totalDailyWage: item.totalDailyWage,
      totalKasbon: item.totalKasbon,
      totalNetPay: item.totalNetPay,
      workerCount: item.workerNames.size,
    }))
    .sort((a, b) => b.totalNetPay - a.totalNetPay);
}

function buildWageProjectTeamSummary(rows: AttendanceRecord[]) {
  const totals: Record<string, WageProjectTeamSummary & { workerNames: Set<string> }> = {};

  for (const row of rows) {
    const normalizedSpecialist = row.specialistTeamName?.trim().toLowerCase() ?? "";
    const key = `${row.projectId}|${row.teamType}|${normalizedSpecialist}`;
    const teamLabel =
      row.teamType === "spesialis"
        ? `Tim Spesialis - ${row.specialistTeamName ?? "Lainnya"}`
        : WORKER_TEAM_LABEL[row.teamType];
    if (!totals[key]) {
      totals[key] = {
        key,
        projectId: row.projectId,
        projectName: row.projectName ?? "Project",
        teamType: row.teamType,
        specialistTeamName: row.teamType === "spesialis" ? row.specialistTeamName : null,
        label: teamLabel,
        totalDailyWage: 0,
        totalKasbon: 0,
        totalNetPay: 0,
        workerCount: 0,
        latestAttendanceDate: "",
        workerNames: new Set<string>(),
      };
    }

    const summary = totals[key];
    summary.totalDailyWage += getAttendanceTotalWage(row);
    summary.totalKasbon += row.kasbonAmount;
    summary.totalNetPay += row.netPay;
    summary.workerNames.add(row.workerName);
    const attendanceDate = toDateOnly(row.attendanceDate);
    if (attendanceDate > summary.latestAttendanceDate) {
      summary.latestAttendanceDate = attendanceDate;
    }
  }

  return Object.values(totals)
    .map((item) => ({
      key: item.key,
      projectId: item.projectId,
      projectName: item.projectName,
      teamType: item.teamType,
      specialistTeamName: item.specialistTeamName,
      label: item.label,
      totalDailyWage: item.totalDailyWage,
      totalKasbon: item.totalKasbon,
      totalNetPay: item.totalNetPay,
      workerCount: item.workerNames.size,
      latestAttendanceDate: item.latestAttendanceDate,
    }))
    .sort((a, b) => {
      if (a.projectName !== b.projectName) {
        return a.projectName.localeCompare(b.projectName);
      }
      return b.totalNetPay - a.totalNetPay;
    });
}

function buildWageWorkerSummary(
  rows: AttendanceRecord[],
  recapMode: "gabung" | "per_project",
) {
  type WorkerAccumulator = WageWorkerSummary;
  const totals: Record<string, WorkerAccumulator> = {};

  for (const row of rows) {
    const normalizedName = row.workerName.trim().toLowerCase();
    const key =
      recapMode === "gabung" ? normalizedName : `${row.projectId}|${normalizedName}`;
    if (!totals[key]) {
      totals[key] = {
        key,
        workerName: row.workerName,
        projectId: recapMode === "per_project" ? row.projectId : null,
        projectName: recapMode === "per_project" ? (row.projectName ?? "Project") : null,
        workDays: 0,
        totalDailyWage: 0,
        totalKasbon: 0,
        totalNetPay: 0,
        totalNetPayUnpaid: 0,
        latestAttendanceDate: "",
        payrollPaid: false,
      };
    }

    const summary = totals[key];
    if (row.status === "hadir") {
      summary.workDays += row.workDays;
    }
    summary.totalDailyWage += getAttendanceTotalWage(row);
    summary.totalKasbon += row.kasbonAmount;
    summary.totalNetPay += row.netPay;
    if (!row.payrollPaid) {
      summary.totalNetPayUnpaid += row.netPay;
    }
    const attendanceDate = toDateOnly(row.attendanceDate);
    if (attendanceDate > summary.latestAttendanceDate) {
      summary.latestAttendanceDate = attendanceDate;
    }
    summary.payrollPaid = summary.totalNetPayUnpaid <= 0;
  }

  return Object.values(totals).sort((a, b) => {
    if (b.totalNetPay !== a.totalNetPay) {
      return b.totalNetPay - a.totalNetPay;
    }

    if (a.workerName !== b.workerName) {
      return a.workerName.localeCompare(b.workerName);
    }

    return (a.projectName ?? "").localeCompare(b.projectName ?? "");
  });
}

function buildProjectCountByClient(projects: Project[]) {
  const totals: Record<string, { clientName: string; count: number }> = {};

  for (const project of projects) {
    const clientName = resolveClientScopeName(project.clientName);
    const key = resolveClientScopeKey(project.clientName);
    if (!totals[key]) {
      totals[key] = {
        clientName,
        count: 0,
      };
    }
    totals[key].count += 1;
  }

  return Object.values(totals).sort((a, b) => {
    if (a.count !== b.count) {
      return b.count - a.count;
    }
    return a.clientName.localeCompare(b.clientName);
  });
}

function getProjectStatusRank(status: Project["status"] | undefined) {
  if (status === "selesai") {
    return 0;
  }
  if (status === "aktif") {
    return 1;
  }
  if (status === "tertunda") {
    return 2;
  }
  return 3;
}

function buildProjectExpenseTotals(
  expenses: ExpenseEntry[],
  projects: Array<Pick<Project, "id" | "name" | "clientName" | "status">>,
) {
  const projectNameById = new Map(projects.map((project) => [project.id, project.name]));
  const projectClientNameById = new Map(
    projects.map((project) => [project.id, resolveClientScopeName(project.clientName)]),
  );
  const projectStatusById = new Map(projects.map((project) => [project.id, project.status]));
  const totals: Record<string, DashboardData["projectExpenseTotals"][number]> = {};

  for (const expense of expenses) {
    const key = expense.projectId || "unknown-project";
    const expenseDate = toDateOnly(expense.expenseDate);
    if (!totals[key]) {
      const projectName =
        expense.projectName?.trim() || projectNameById.get(expense.projectId) || "Project";
      const clientName = projectClientNameById.get(expense.projectId) ?? resolveClientScopeName(null);
      const projectStatus = projectStatusById.get(expense.projectId) ?? "aktif";
      totals[key] = {
        projectId: expense.projectId || "",
        projectName,
        clientName,
        projectStatus,
        transactionCount: 0,
        totalExpense: 0,
        latestExpenseDate: expenseDate,
      };
    }

    totals[key].transactionCount += 1;
    totals[key].totalExpense += expense.amount;
    if (expenseDate > totals[key].latestExpenseDate) {
      totals[key].latestExpenseDate = expenseDate;
    }
  }

  return Object.values(totals).sort((a, b) => {
    const statusRankDiff = getProjectStatusRank(a.projectStatus) - getProjectStatusRank(b.projectStatus);
    if (statusRankDiff !== 0) {
      return statusRankDiff;
    }
    if (b.totalExpense !== a.totalExpense) {
      return b.totalExpense - a.totalExpense;
    }
    return a.projectName.localeCompare(b.projectName);
  });
}

function buildProjectStatusTotals(projects: Project[]) {
  const totals = new Map<Project["status"], number>();
  for (const project of projects) {
    totals.set(project.status, (totals.get(project.status) ?? 0) + 1);
  }

  return PROJECT_STATUSES.map((item) => ({
    status: item.value,
    label: item.label,
    total: totals.get(item.value) ?? 0,
  }));
}

function buildExpenseTrend(expenses: ExpenseEntry[], monthCount = 6) {
  const formatter = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "2-digit",
  });
  const now = new Date();
  const buckets = Array.from({ length: monthCount }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (monthCount - index - 1), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: formatter.format(date),
      totalExpense: 0,
      transactionCount: 0,
    };
  });
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket] as const));

  for (const expense of expenses) {
    const key = toDateOnly(expense.expenseDate).slice(0, 7);
    const bucket = bucketByKey.get(key);
    if (!bucket) {
      continue;
    }
    bucket.totalExpense += expense.amount;
    bucket.transactionCount += 1;
  }

  return buckets;
}

function buildAttendanceTrend(attendance: AttendanceRecord[], dayCount = 14) {
  const formatter = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
  });
  const today = new Date();
  const buckets = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (dayCount - index - 1));
    const key = date.toISOString().slice(0, 10);
    return {
      date: key,
      label: formatter.format(date),
      total: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
      alpa: 0,
    };
  });
  const bucketByDate = new Map(buckets.map((bucket) => [bucket.date, bucket] as const));

  for (const row of attendance) {
    const key = toDateOnly(row.attendanceDate);
    const bucket = bucketByDate.get(key);
    if (!bucket) {
      continue;
    }
    bucket.total += 1;
    bucket[row.status] += 1;
  }

  return buckets;
}

function buildActiveWorkerCount(attendance: AttendanceRecord[], days = 30) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - Math.max(days - 1, 0));
  const cutoffDate = cutoff.toISOString().slice(0, 10);
  const workerNames = new Set<string>();

  for (const row of attendance) {
    if (toDateOnly(row.attendanceDate) < cutoffDate) {
      continue;
    }
    const normalizedName = row.workerName.trim().toLowerCase();
    if (normalizedName) {
      workerNames.add(normalizedName);
    }
  }

  return workerNames.size;
}

function getLatestPaidUntil(
  row: AttendanceRecord,
  resets: Array<{
    projectId: string;
    teamType: "tukang" | "laden" | "spesialis";
    specialistTeamName: string | null;
    workerName: string | null;
    paidUntilDate: string;
  }>,
) {
  let latestPaidUntil = "";
  for (const reset of resets) {
    if (reset.projectId !== row.projectId) {
      continue;
    }
    if (reset.teamType !== row.teamType) {
      continue;
    }

    if (row.teamType === "spesialis" && reset.specialistTeamName) {
      if (normalizeText(reset.specialistTeamName) !== normalizeText(row.specialistTeamName)) {
        continue;
      }
    }

    if (reset.workerName) {
      if (normalizeText(reset.workerName) !== normalizeText(row.workerName)) {
        continue;
      }
    }

    if (reset.paidUntilDate > latestPaidUntil) {
      latestPaidUntil = reset.paidUntilDate;
    }
  }

  return latestPaidUntil;
}

function isPayrollResetExpired(paidUntilDate: string, resetIntervalDays = 3): boolean {
  const paidDate = new Date(paidUntilDate);
  if (Number.isNaN(paidDate.getTime())) {
    return true;
  }
  const now = new Date();
  const diffMs = now.getTime() - paidDate.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  return diffDays > resetIntervalDays;
}

function applyPayrollResets(
  rows: AttendanceRecord[],
  resets: Array<{
    projectId: string;
    teamType: "tukang" | "laden" | "spesialis";
    specialistTeamName: string | null;
    workerName: string | null;
    paidUntilDate: string;
  }>,
  includePaid = false,
) {
  const activeResets = resets.filter(
    (reset) => !isPayrollResetExpired(reset.paidUntilDate),
  );

  const mappedRows = rows.map((row) => {
    const latestPaidUntil = getLatestPaidUntil(row, activeResets);
    const payrollPaid = Boolean(latestPaidUntil && toDateOnly(row.attendanceDate) <= latestPaidUntil);
    return {
      ...row,
      payrollPaid,
    };
  });

  if (includePaid) {
    return mappedRows;
  }

  return mappedRows.filter((row) => !row.payrollPaid);
}

function mapProject(row: Record<string, unknown>): Project {
  const rawContractValue = row.contract_value;
  const parsedContractValue =
    rawContractValue === null || rawContractValue === undefined || rawContractValue === ""
      ? null
      : Number(rawContractValue);
  return {
    id: String(row.id ?? ""),
    name: String(row.name ?? ""),
    code: typeof row.code === "string" ? row.code : null,
    clientName: typeof row.client_name === "string" ? row.client_name : null,
    startDate: typeof row.start_date === "string" ? row.start_date : null,
    contractValue:
      parsedContractValue !== null && Number.isSafeInteger(parsedContractValue) && parsedContractValue >= 0
        ? parsedContractValue
        : null,
    status:
      row.status === "aktif" || row.status === "selesai" || row.status === "tertunda"
        ? row.status
        : "aktif",
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapExpense(row: Record<string, unknown>, projectName?: string): ExpenseEntry {
  const rawQty = Number(row.quantity ?? 0);
  const rawUnitPrice = Number(row.unit_price ?? 0);
  const parsedCategory = toCategorySlug(String(row.category ?? "")) || COST_CATEGORIES[0]?.value || "operasional";
  return {
    id: String(row.id ?? ""),
    projectId: String(row.project_id ?? ""),
    projectName,
    category: parsedCategory,
    specialistType: typeof row.specialist_type === "string" ? row.specialist_type : null,
    requesterName: typeof row.requester_name === "string" ? row.requester_name : null,
    description: typeof row.description === "string" ? row.description : null,
    recipientName: typeof row.recipient_name === "string" ? row.recipient_name : null,
    quantity: Number.isFinite(rawQty) ? rawQty : 0,
    unitLabel: typeof row.unit_label === "string" ? row.unit_label : null,
    usageInfo: typeof row.usage_info === "string" ? row.usage_info : null,
    unitPrice: Number.isFinite(rawUnitPrice) ? rawUnitPrice : 0,
    amount: Number(row.amount ?? 0),
    expenseDate: String(row.expense_date ?? new Date().toISOString()),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function isVisibleExpense(entry: ExpenseEntry) {
  return !isHiddenCostCategory(entry.category);
}

function filterVisibleExpenses(entries: ExpenseEntry[]) {
  return entries.filter((entry) => isVisibleExpense(entry));
}

function mapAttendance(row: Record<string, unknown>, projectName?: string): AttendanceRecord {
  const isDraftAttendance = isDraftAttendanceRow(row);
  const notePayload =
    typeof row.notes === "string" ? parseAttendanceDraftNote(row.notes) : null;
  const rawWage = Number(row.daily_wage ?? 0);
  const rawOvertimeHours = Number(row.overtime_hours ?? 0);
  const rawOvertimeWage = Number(row.overtime_wage ?? 0);
  const rawKasbon = Number(row.kasbon_amount ?? 0);
  const rawReimburse = Number(row.reimburse_amount ?? 0);
  const workDays = resolveWorkDays(row.work_days);
  const dailyWage = Number.isFinite(rawWage) ? rawWage : 0;
  const overtimeHours = Number.isFinite(rawOvertimeHours) ? Math.max(rawOvertimeHours, 0) : 0;
  const overtimeWage = Number.isFinite(rawOvertimeWage) ? Math.max(rawOvertimeWage, 0) : 0;
  const overtimePay = overtimeHours * overtimeWage;
  const kasbonAmount = Number.isFinite(rawKasbon) ? rawKasbon : 0;
  const reimburseAmount = Number.isFinite(rawReimburse) ? rawReimburse : 0;
  const reimburseType =
    row.reimburse_type === "material" || row.reimburse_type === "kekurangan_dana"
      ? row.reimburse_type
      : null;
  const status: AttendanceRecord["status"] =
    row.status === "hadir" ||
      row.status === "izin" ||
      row.status === "sakit" ||
      row.status === "alpa"
      ? row.status
      : "hadir";
  const totalWage = status === "hadir" ? dailyWage * workDays : 0;
  const netPay = Math.max(totalWage + overtimePay - kasbonAmount + reimburseAmount, 0);

  return {
    id: String(row.id ?? ""),
    projectId: isDraftAttendance ? "" : String(row.project_id ?? ""),
    projectName: isDraftAttendance ? undefined : projectName,
    workerName: String(row.worker_name ?? ""),
    teamType: WORKER_TEAMS.some((item) => item.value === row.team_type)
      ? (row.team_type as AttendanceRecord["teamType"])
      : "tukang",
    specialistTeamName: resolveLegacySpecialistTeamName({
      teamType: String(row.team_type ?? ""),
      specialistTeamName:
        typeof row.specialist_team_name === "string"
          ? row.specialist_team_name
          : notePayload?.specialistTeamName ?? notePayload?.originSpecialistGroup ?? null,
      projectName,
    }),
    status,
    workDays,
    dailyWage,
    overtimeHours,
    overtimeWage,
    overtimePay,
    kasbonAmount,
    reimburseType,
    reimburseAmount,
    netPay,
    payrollPaid: false,
    attendanceDate: String(row.attendance_date ?? new Date().toISOString()),
    notes:
      typeof row.notes === "string" && !notePayload ? row.notes : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function getExcelProjectsMapped() {
  const db = readExcelDatabase();
  return db.projects
    .map((row) => mapProject(row))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const getCachedSupabaseProjects = unstable_cache(
  async (): Promise<Project[]> => {
    const rows = await getCachedSupabaseProjectRows();
    return rows.map((row) => mapProject(row));
  },
  ["supabase-projects-mapped"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.projects],
  },
);

export async function getProjects(): Promise<Project[]> {
  if (activeDataSource === "excel") {
    return getExcelProjectsMapped();
  }

  if (activeDataSource === "supabase") {
    return getCachedSupabaseProjects();
  }

  if (activeDataSource === "firebase") {
    const rows = await getFirebaseCollectionRows("projects");
    return rows
      .map((row) => mapProject(row))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return sampleProjects;
}

function normalizeRequesterName(value: string | null | undefined) {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function isKmpCianjurClientName(value: string | null | undefined) {
  return resolveClientScopeKey(value).includes("kmp cianjur");
}

function isHokExpenseDescription(entry: Pick<ExpenseEntry, "description" | "usageInfo">) {
  const haystack = [entry.description, entry.usageInfo]
    .map((value) => value?.trim().toLowerCase() ?? "")
    .filter((value) => value.length > 0)
    .join(" ");
  return /\bhok\b/.test(haystack);
}

function incrementRequesterCounter(counter: Map<string, number>, requesterName: string) {
  counter.set(requesterName, (counter.get(requesterName) ?? 0) + 1);
}

function incrementRequesterCounterByProject(
  target: Map<string, Map<string, number>>,
  projectId: string,
  requesterName: string,
) {
  const current = target.get(projectId) ?? new Map<string, number>();
  incrementRequesterCounter(current, requesterName);
  target.set(projectId, current);
}

function pickTopRequester(counter: Map<string, number> | undefined) {
  if (!counter || counter.size === 0) {
    return "";
  }

  return (
    Array.from(counter.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) {
          return b[1] - a[1];
        }
        return a[0].localeCompare(b[0], "id-ID");
      })[0]?.[0] ?? ""
  );
}

function buildKmpCianjurHokProjectPresets(projects: Project[], expenses: ExpenseEntry[]) {
  const kmpProjects = projects
    .filter((project) => isKmpCianjurClientName(project.clientName))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "id-ID"));
  if (kmpProjects.length === 0) {
    return [];
  }

  const projectIdSet = new Set(kmpProjects.map((project) => project.id));
  const projectHokRequesterCounts = new Map<string, Map<string, number>>();
  const projectUpahRequesterCounts = new Map<string, Map<string, number>>();
  const clientHokRequesterCounts = new Map<string, number>();
  const clientUpahRequesterCounts = new Map<string, number>();

  for (const expense of expenses) {
    if (!isVisibleExpense(expense) || !projectIdSet.has(expense.projectId)) {
      continue;
    }

    const requesterName = normalizeRequesterName(expense.requesterName);
    if (!requesterName) {
      continue;
    }

    const isUpahKasbonTukang = toCategorySlug(expense.category) === "upah_kasbon_tukang";
    const isHokExpense = isHokExpenseDescription(expense);

    if (isHokExpense) {
      incrementRequesterCounter(clientHokRequesterCounts, requesterName);
      incrementRequesterCounterByProject(projectHokRequesterCounts, expense.projectId, requesterName);
    }

    if (isUpahKasbonTukang) {
      incrementRequesterCounter(clientUpahRequesterCounts, requesterName);
      incrementRequesterCounterByProject(projectUpahRequesterCounts, expense.projectId, requesterName);
    }
  }

  const clientHokRequester = pickTopRequester(clientHokRequesterCounts);
  const clientUpahRequester = pickTopRequester(clientUpahRequesterCounts);
  const fallbackRequester = clientHokRequester || clientUpahRequester || "MANDOR HOK";

  return kmpProjects.map((project) => {
    const projectHokRequester = pickTopRequester(projectHokRequesterCounts.get(project.id));
    const projectUpahRequester = pickTopRequester(projectUpahRequesterCounts.get(project.id));
    const requesterName = projectHokRequester || projectUpahRequester || fallbackRequester;
    const requesterSource: "project_hok" | "project_upah" | "client_hok" | "client_upah" | "fallback" =
      projectHokRequester
        ? "project_hok"
        : projectUpahRequester
          ? "project_upah"
          : clientHokRequester
            ? "client_hok"
            : clientUpahRequester
              ? "client_upah"
              : "fallback";

    return {
      projectId: project.id,
      projectName: project.name,
      clientName: project.clientName,
      requesterName,
      requesterSource,
      defaultSelected: Boolean(projectHokRequester || projectUpahRequester),
    };
  });
}

type KmpCianjurMissingMaterialProjectReport = {
  projectId: string;
  projectName: string;
  projectCode: string | null;
  projectStatus: Project["status"];
  clientName: string | null;
  projectExpenseTotal: number;
  detectedMaterials: string[];
  detectedMaterialDetails: KmpCianjurDetectedMaterialDetail[];
  missingMaterialDetails: KmpCianjurMaterialProgress[];
  materialProgress: KmpCianjurMaterialProgress[];
  missingMaterials: string[];
  detectedCount: number;
  missingCount: number;
  totalChecklistCount: number;
};

type KmpCianjurDetectedMaterialExpense = {
  id: string;
  expenseDate: string;
  requesterName: string | null;
  description: string | null;
  usageInfo: string | null;
  amount: number;
};

type KmpCianjurDetectedMaterialDetail = {
  configId: string | null;
  materialKey: string;
  materialLabel: string;
  materialName: string;
  submissionName: string | null;
  standardAmount: number;
  minimumAmount: number;
  detectedAmount: number;
  checklistType: KmpChecklistType;
  checklistStatus: KmpChecklistStatus;
  isCustom: boolean;
  isFulfilled: boolean;
  expenses: KmpCianjurDetectedMaterialExpense[];
};

type KmpCianjurMissingMaterialReport = {
  checklistLabels: string[];
  projects: KmpCianjurMissingMaterialProjectReport[];
  totalProjects: number;
  completeProjectCount: number;
  incompleteProjectCount: number;
};

export type KmpChecklistType = "none" | "system" | "manual";
export type KmpChecklistStatus = "auto" | "pending" | "fulfilled";

export type KmpClientMaterialConfig = {
  id: string;
  clientKey: string;
  clientName: string;
  materialKey: string;
  materialName: string;
  submissionName: string | null;
  standardAmount: number;
  minimumAmount: number;
  checklistType: KmpChecklistType;
  checklistStatus: KmpChecklistStatus;
  createdAt: string;
  updatedAt: string;
};

type KmpCianjurMaterialProgress = {
  configId: string | null;
  materialKey: string;
  materialLabel: string;
  materialName: string;
  submissionName: string | null;
  standardAmount: number;
  minimumAmount: number;
  detectedAmount: number;
  checklistType: KmpChecklistType;
  checklistStatus: KmpChecklistStatus;
  isCustom: boolean;
  isFulfilled: boolean;
  expenses: KmpCianjurDetectedMaterialExpense[];
};

type KmpMaterialDetectionRule = {
  configId: string | null;
  materialKey: string;
  materialLabel: string;
  materialName: string;
  submissionName: string | null;
  keywords: string[];
  amountTargets?: readonly number[];
  amountOptions?: readonly { label: string; amount: number }[];
  standardAmount: number;
  minimumAmount: number;
  checklistType: KmpChecklistType;
  checklistStatus: KmpChecklistStatus;
  isCustom: boolean;
};

const KMP_CIANJUR_NON_MATERIAL_SIGNAL_PATTERNS = [
  /\bhok\b/,
  /\bupah\b/,
  /\bkasbon\b/,
  /\btukang\b/,
  /\bmandor\b/,
  /\bpekerja\b/,
  /\bstaff\b/,
  /\bspesialis\b/,
  /\btenaga\b/,
  /\bharian\b/,
  /\bborongan\b/,
];

const KMP_CIANJUR_GENERIC_MATERIAL_TOKENS = new Set([
  "material",
  "matrial",
  "mat",
  "bahan",
  "belanja",
  "pembelian",
  "biaya",
  "cost",
  "kas",
]);

function parseKmpChecklistType(value: unknown): KmpChecklistType {
  return value === "none" || value === "system" || value === "manual" ? value : "manual";
}

function parseKmpChecklistStatus(value: unknown): KmpChecklistStatus {
  return value === "pending" || value === "fulfilled" || value === "auto" ? value : "auto";
}

function mapKmpClientMaterialConfig(row: Record<string, unknown>): KmpClientMaterialConfig {
  const rawMinimumAmount = Number(row.minimum_amount ?? 0);
  const rawNominalMinimal = Number(row.nominal_minimal ?? row.minimum_amount ?? 0);
  const rawStandardAmount = Number(row.standard_amount ?? 0);
  const rawClientName = typeof row.client_name === "string" ? row.client_name : "KMP Cianjur";
  return {
    id: String(row.id ?? ""),
    clientKey: String(row.client_key ?? resolveClientScopeKey(rawClientName)),
    clientName: rawClientName.trim() || "KMP Cianjur",
    materialKey: String(row.material_key ?? ""),
    materialName: String(row.material_name ?? ""),
    submissionName: typeof row.submission_name === "string" ? row.submission_name : null,
    standardAmount: Number.isFinite(rawStandardAmount) ? Math.max(rawStandardAmount, 0) : 0,
    minimumAmount: Number.isFinite(rawNominalMinimal)
      ? Math.max(rawNominalMinimal, 0)
      : Number.isFinite(rawMinimumAmount)
        ? Math.max(rawMinimumAmount, 0)
        : 0,
    checklistType: parseKmpChecklistType(row.checklist_type),
    checklistStatus: parseKmpChecklistStatus(row.checklist_status),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function isMissingKmpClientMaterialsTableError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }
  const withError = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = typeof withError.code === "string" ? withError.code : "";
  const text = [withError.message, withError.details]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (text.includes("kmp_client_materials") && (text.includes("does not exist") || text.includes("schema cache")))
  );
}

function normalizeLooseText(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function createMaterialKey(value: string) {
  const normalized = normalizeLooseText(value).replace(/\s+/g, "_");
  return normalized || "material";
}

function chunkValues<T>(rows: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    chunks.push(rows.slice(index, index + size));
  }
  return chunks;
}

function getMaterialNameKeywords(materialName: string) {
  const normalized = normalizeLooseText(materialName);
  if (!normalized) {
    return [];
  }

  const keywords = new Set<string>([normalized]);
  const tokens = normalized
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !KMP_CIANJUR_GENERIC_MATERIAL_TOKENS.has(token));
  if (tokens.length === 1) {
    keywords.add(tokens[0]);
  }
  return Array.from(keywords);
}

function getConfigByMaterialKey(configs: KmpClientMaterialConfig[]) {
  return new Map(
    configs
      .filter((config) => config.clientKey && config.materialKey)
      .map((config) => [config.materialKey, config] as const),
  );
}

function getClientMaterialConfigsForProject(
  configs: KmpClientMaterialConfig[],
  project: Project,
) {
  const clientKey = resolveClientScopeKey(project.clientName);
  return configs.filter((config) => config.clientKey === clientKey);
}

function buildKmpMaterialRuleFromChecklist(
  item: KmpMaterialChecklistRule,
  config: KmpClientMaterialConfig | undefined,
): KmpMaterialDetectionRule {
  const materialName = config?.materialName.trim() || item.label;
  const standardAmount = config?.standardAmount ?? 0;
  return {
    configId: config?.id ?? null,
    materialKey: item.key,
    materialLabel: materialName,
    materialName,
    submissionName: config?.submissionName ?? null,
    keywords: Array.from(
      new Set([
        ...item.keywords.map((keyword) => normalizeLooseText(keyword)),
        ...getMaterialNameKeywords(materialName),
      ]),
    ).filter((keyword) => keyword.length > 0),
    amountTargets: item.amountTargets,
    amountOptions: standardAmount > 0 ? [{ label: "Standard", amount: standardAmount }] : item.amountOptions,
    standardAmount,
    minimumAmount: config?.minimumAmount ?? item.minimumDetectedAmount ?? 0,
    checklistType: config?.checklistType ?? "system",
    checklistStatus: config?.checklistStatus ?? "auto",
    isCustom: Boolean(config),
  };
}

function buildKmpMaterialRuleFromConfig(config: KmpClientMaterialConfig): KmpMaterialDetectionRule {
  const materialName = config.materialName.trim() || "Material";
  return {
    configId: config.id,
    materialKey: config.materialKey || createMaterialKey(materialName),
    materialLabel: materialName,
    materialName,
    submissionName: config.submissionName,
    keywords: getMaterialNameKeywords(materialName),
    amountTargets: config.standardAmount > 0 ? [config.standardAmount] : undefined,
    amountOptions: config.standardAmount > 0 ? [{ label: "Standard", amount: config.standardAmount }] : undefined,
    standardAmount: config.standardAmount,
    minimumAmount: config.minimumAmount,
    checklistType: config.checklistType,
    checklistStatus: config.checklistStatus,
    isCustom: true,
  };
}

function buildKmpMaterialRulesForProject(
  project: Project,
  configs: KmpClientMaterialConfig[],
) {
  const isKmpCianjurProject = isKmpCianjurClientName(project.clientName);
  const clientConfigs = isKmpCianjurProject
    ? getClientMaterialConfigsForProject(configs, project).filter(
        (config) =>
          !isRemovedKmpCianjurMaterial(config.materialKey) &&
          !isRemovedKmpCianjurMaterial(config.materialName),
      )
    : [];
  const configByMaterialKey = getConfigByMaterialKey(clientConfigs);
  const checklistRules = isKmpCianjurProject
    ? KMP_CIANJUR_MATERIAL_CHECKLIST.map((item) =>
        buildKmpMaterialRuleFromChecklist(item, configByMaterialKey.get(item.key)),
      )
    : [];
  const checklistKeys = new Set<string>(KMP_CIANJUR_MATERIAL_CHECKLIST.map((item) => item.key));
  const customRules = clientConfigs
    .filter((config) => !checklistKeys.has(config.materialKey))
    .map((config) => buildKmpMaterialRuleFromConfig(config));
  return [...checklistRules, ...customRules];
}

function buildExpenseMaterialHaystack(expense: ExpenseEntry) {
  return normalizeLooseText(
    [expense.description, expense.usageInfo].join(" "),
  );
}

function buildExpenseMaterialScopeText(expense: ExpenseEntry) {
  return normalizeLooseText(
    [
      expense.category,
      expense.description,
      expense.usageInfo,
      expense.recipientName,
      expense.unitLabel,
    ].join(" "),
  );
}

function hasNonMaterialSignal(value: string) {
  return KMP_CIANJUR_NON_MATERIAL_SIGNAL_PATTERNS.some((pattern) => pattern.test(value));
}

function hasMaterialKeyword(haystack: string, keyword: string) {
  return ` ${haystack} `.includes(` ${keyword} `);
}

function isMaterialChecklistExpense(expense: ExpenseEntry) {
  const category = toCategorySlug(expense.category);
  if (isHiddenCostCategory(category) || (category !== "material" && !category.includes("material"))) {
    return false;
  }
  return !hasNonMaterialSignal(buildExpenseMaterialScopeText(expense));
}

function isGeneratedKmpMaterialChecklistExpense(expense: Pick<ExpenseEntry, "usageInfo">) {
  return normalizeLooseText(expense.usageInfo).startsWith("checklist material kmp cianjur");
}

function isGeneratedKmpMaterialChecklistForDetectionRule(
  item: KmpMaterialDetectionRule,
  expense: Pick<ExpenseEntry, "usageInfo">,
) {
  const usageInfo = normalizeLooseText(expense.usageInfo);
  if (!usageInfo.startsWith("checklist material kmp cianjur")) {
    return false;
  }

  return [item.materialLabel, item.materialName]
    .map((label) => normalizeLooseText(`Checklist Material KMP Cianjur - ${label}`))
    .some((prefix) => usageInfo.startsWith(prefix));
}

function isMaterialDetectionRuleMatchedByExpense(
  item: KmpMaterialDetectionRule,
  expense: ExpenseEntry,
  haystack: string,
) {
  if (isGeneratedKmpMaterialChecklistForDetectionRule(item, expense)) {
    return true;
  }

  return item.keywords.some((keyword) => hasMaterialKeyword(haystack, keyword));
}

function isKmpMaterialRuleFulfilled(params: {
  rule: KmpMaterialDetectionRule;
  expenses: KmpCianjurDetectedMaterialExpense[];
  hasGeneratedChecklist: boolean;
}) {
  if (params.rule.checklistStatus === "fulfilled") {
    return true;
  }
  if (params.rule.checklistStatus === "pending") {
    return false;
  }
  if (params.hasGeneratedChecklist) {
    return true;
  }
  if (params.rule.minimumAmount > 0) {
    return params.expenses.reduce((sum, expense) => sum + expense.amount, 0) >= params.rule.minimumAmount;
  }
  return params.expenses.length > 0;
}

export function buildKmpCianjurMissingMaterialReport(
  projects: Project[],
  expenses: ExpenseEntry[],
  materialConfigs: KmpClientMaterialConfig[] = [],
): KmpCianjurMissingMaterialReport {
  const kmpProjects = projects
    .filter((project) => isKmpCianjurClientName(project.clientName))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "id-ID"));

  const expenseHaystacksByProjectId = new Map<string, string[]>();
  const materialExpensesByProjectId = new Map<string, ExpenseEntry[]>();
  const expenseTotalByProjectId = new Map<string, number>();
  for (const expense of expenses) {
    if (!expense.projectId) {
      continue;
    }

    expenseTotalByProjectId.set(
      expense.projectId,
      (expenseTotalByProjectId.get(expense.projectId) ?? 0) + expense.amount,
    );

    if (!isMaterialChecklistExpense(expense)) {
      continue;
    }

    const haystack = buildExpenseMaterialHaystack(expense);
    const currentExpenses = materialExpensesByProjectId.get(expense.projectId) ?? [];
    currentExpenses.push(expense);
    materialExpensesByProjectId.set(expense.projectId, currentExpenses);
    const current = expenseHaystacksByProjectId.get(expense.projectId) ?? [];
    current.push(haystack);
    expenseHaystacksByProjectId.set(expense.projectId, current);
  }

  const projectReports = kmpProjects.map((project) => {
    const haystacks = expenseHaystacksByProjectId.get(project.id) ?? [];
    const materialExpenses = materialExpensesByProjectId.get(project.id) ?? [];
    const detectedMaterials: string[] = [];
    const detectedMaterialDetails: KmpCianjurDetectedMaterialDetail[] = [];
    const missingMaterialDetails: KmpCianjurMaterialProgress[] = [];
    const materialProgress: KmpCianjurMaterialProgress[] = [];
    const missingMaterials: string[] = [];
    const projectRules = buildKmpMaterialRulesForProject(project, materialConfigs);

    for (const item of projectRules) {
      const detectedExpenses = materialExpenses.filter((expense, index) =>
        isMaterialDetectionRuleMatchedByExpense(item, expense, haystacks[index] ?? ""),
      );
      const expenseRows = detectedExpenses
        .map((expense) => ({
          id: expense.id,
          expenseDate: expense.expenseDate,
          requesterName: expense.requesterName,
          description: expense.description,
          usageInfo: expense.usageInfo,
          amount: expense.amount,
        }))
        .sort((a, b) => {
          const dateDiff = b.expenseDate.localeCompare(a.expenseDate);
          return dateDiff !== 0 ? dateDiff : b.id.localeCompare(a.id);
        });
      const hasGeneratedChecklist = detectedExpenses.some((expense) =>
        isGeneratedKmpMaterialChecklistForDetectionRule(item, expense),
      );
      const isFulfilled = isKmpMaterialRuleFulfilled({
        rule: item,
        expenses: expenseRows,
        hasGeneratedChecklist,
      });
      const progress: KmpCianjurMaterialProgress = {
        configId: item.configId,
        materialKey: item.materialKey,
        materialLabel: item.materialLabel,
        materialName: item.materialName,
        submissionName: item.submissionName,
        standardAmount: item.standardAmount,
        minimumAmount: item.minimumAmount,
        detectedAmount: expenseRows.reduce((sum, expense) => sum + expense.amount, 0),
        checklistType: item.checklistType,
        checklistStatus: item.checklistStatus,
        isCustom: item.isCustom,
        isFulfilled,
        expenses: expenseRows,
      };
      materialProgress.push(progress);

      if (progress.isFulfilled) {
        detectedMaterials.push(item.materialLabel);
        detectedMaterialDetails.push(progress);
      } else {
        missingMaterials.push(item.materialLabel);
        missingMaterialDetails.push(progress);
      }
    }

    return {
      projectId: project.id,
      projectName: project.name,
      projectCode: project.code,
      projectStatus: project.status,
      clientName: project.clientName,
      projectExpenseTotal: expenseTotalByProjectId.get(project.id) ?? 0,
      detectedMaterials,
      detectedMaterialDetails,
      missingMaterialDetails,
      materialProgress,
      missingMaterials,
      detectedCount: detectedMaterials.length,
      missingCount: missingMaterials.length,
      totalChecklistCount: projectRules.length,
    };
  });

  const completeProjectCount = projectReports.filter((project) => project.missingCount === 0).length;

  return {
    checklistLabels: Array.from(
      new Set(
        projectReports.flatMap((project) =>
          project.materialProgress.map((material) => material.materialLabel),
        ),
      ),
    ),
    projects: projectReports,
    totalProjects: projectReports.length,
    completeProjectCount,
    incompleteProjectCount: Math.max(projectReports.length - completeProjectCount, 0),
  };
}

export function buildKmpCianjurMaterialRequesterName(projects: Project[], expenses: ExpenseEntry[]) {
  const kmpProjectIds = new Set(
    projects
      .filter((project) => isKmpCianjurClientName(project.clientName))
      .map((project) => project.id),
  );
  const requesterCounts = new Map<string, number>();

  for (const expense of expenses) {
    if (
      !kmpProjectIds.has(expense.projectId) ||
      !isMaterialChecklistExpense(expense) ||
      isGeneratedKmpMaterialChecklistExpense(expense)
    ) {
      continue;
    }
    const requesterName = normalizeRequesterName(expense.requesterName);
    if (!requesterName || requesterName.toLowerCase() === "cek material kmp cianjur") {
      continue;
    }
    incrementRequesterCounter(requesterCounts, requesterName);
  }

  return pickTopRequester(requesterCounts) || "MATERIAL KMP CIANJUR";
}

type KmpCianjurHokProjectPreset = {
  projectId: string;
  projectName: string;
  clientName: string | null;
  requesterName: string;
  requesterSource: "project_hok" | "project_upah" | "client_hok" | "client_upah" | "fallback";
  defaultSelected: boolean;
};

async function getSupabaseKmpCianjurHokProjectPresets(): Promise<KmpCianjurHokProjectPreset[]> {
  return (await getCachedSupabaseExpenseFormData()).hokProjectPresets;
}

export async function getKmpCianjurHokProjectPresets(): Promise<
  KmpCianjurHokProjectPreset[]
> {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projects = db.projects.map((row) => mapProject(row));
    const projectNameMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    const expenses = db.project_expenses.map((row) => mapExpense(row, projectNameMap[row.project_id]));
    return buildKmpCianjurHokProjectPresets(projects, expenses);
  }

  if (activeDataSource === "supabase") {
    return getSupabaseKmpCianjurHokProjectPresets();
  }

  if (activeDataSource === "firebase") {
    const [projectRows, expenseRows] = await Promise.all([
      getFirebaseCollectionRows("projects"),
      getFirebaseCollectionRows("project_expenses"),
    ]);
    const projectNameMap = Object.fromEntries(
      projectRows.map((row) => [String(row.id ?? ""), String(row.name ?? "Project")]),
    );
    const projects = projectRows.map((row) => mapProject(row));
    const expenses = expenseRows.map((row) => mapExpense(row, projectNameMap[String(row.project_id ?? "")]));
    return buildKmpCianjurHokProjectPresets(projects, expenses);
  }

  return buildKmpCianjurHokProjectPresets(sampleProjects, sampleExpenses);
}

const SUPABASE_KMP_CLIENT_MATERIAL_SELECT =
  "id, client_key, client_name, material_key, material_name, submission_name, standard_amount, nominal_minimal, minimum_amount, checklist_type, checklist_status, created_at, updated_at";

const getCachedSupabaseKmpClientMaterialConfigs = unstable_cache(
  async (): Promise<KmpClientMaterialConfig[]> => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return [];
    }

    const { data, error } = await supabase
      .from("kmp_client_materials")
      .select(SUPABASE_KMP_CLIENT_MATERIAL_SELECT)
      .order("created_at", { ascending: true });
    if (error) {
      if (!isMissingKmpClientMaterialsTableError(error)) {
        console.warn("[kmp-material] gagal membaca konfigurasi material.", error);
      }
      return [];
    }

    return (data ?? []).map((row) => mapKmpClientMaterialConfig(row));
  },
  ["supabase-kmp-client-material-configs-v1"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.kmpProjectMaterials, CACHE_TAGS.projects],
  },
);

const getCachedSupabaseKmpProjectExpenseRows = cache(
  async (projectIdsKey: string): Promise<Record<string, unknown>[]> => {
    const projectIds = projectIdsKey
      .split("|")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (projectIds.length === 0) {
      return [];
    }

    const chunks = chunkValues(Array.from(new Set(projectIds)), 100);
    const rowsByChunk = await Promise.all(
      chunks.map((chunk) =>
        getAllSupabaseRows(
          "project_expenses",
          SUPABASE_EXPENSE_METADATA_SELECT,
          (query) =>
            query
              .in("project_id", chunk)
              .order("expense_date", { ascending: false }),
        ),
      ),
    );
    return rowsByChunk.flat();
  },
);

export async function getKmpClientMaterialConfigs(
  clientKeys?: string[],
): Promise<KmpClientMaterialConfig[]> {
  const clientKeySet = new Set(
    clientKeys?.map((clientKey) => clientKey.trim()).filter((clientKey) => clientKey.length > 0) ?? [],
  );

  if (activeDataSource === "supabase") {
    const configs = await getCachedSupabaseKmpClientMaterialConfigs();
    return clientKeySet.size > 0 ? configs.filter((config) => clientKeySet.has(config.clientKey)) : configs;
  }

  if (activeDataSource === "firebase") {
    const rows = await getFirebaseCollectionRows("kmp_client_materials");
    const configs = rows.map((row) => mapKmpClientMaterialConfig(row));
    return clientKeySet.size > 0 ? configs.filter((config) => clientKeySet.has(config.clientKey)) : configs;
  }

  return [];
}

export async function getKmpMaterialImportDatabaseContext() {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projects = db.projects
      .map((row) => mapProject(row))
      .filter((project) => isKmpCianjurClientName(project.clientName));
    const projectIds = new Set(projects.map((project) => project.id));
    const projectNameMap = Object.fromEntries(
      projects.map((project) => [project.id, project.name] as const),
    );
    const expenses = db.project_expenses
      .filter((row) => projectIds.has(row.project_id))
      .map((row) => mapExpense(row, projectNameMap[row.project_id]));
    return { projects, expenses, materialConfigs: [] as KmpClientMaterialConfig[] };
  }

  if (activeDataSource === "supabase") {
    const [allProjects, materialConfigs] = await Promise.all([
      getCachedSupabaseProjects(),
      getCachedSupabaseKmpClientMaterialConfigs(),
    ]);
    const projects = allProjects.filter((project) =>
      isKmpCianjurClientName(project.clientName),
    );
    const projectIdsKey = projects.map((project) => project.id).sort().join("|");
    const expenseRows = await getCachedSupabaseKmpProjectExpenseRows(projectIdsKey);
    const projectNameMap = Object.fromEntries(
      projects.map((project) => [project.id, project.name] as const),
    );
    const expenses = expenseRows.map((row) =>
      mapExpense(row, projectNameMap[String(row.project_id ?? "")]),
    );
    return { projects, expenses, materialConfigs };
  }

  if (activeDataSource === "firebase") {
    const [projectRows, expenseRows, materialRows] = await Promise.all([
      getFirebaseCollectionRows("projects"),
      getFirebaseCollectionRows("project_expenses"),
      getFirebaseCollectionRows("kmp_client_materials"),
    ]);
    const projects = projectRows
      .map((row) => mapProject(row))
      .filter((project) => isKmpCianjurClientName(project.clientName));
    const projectIds = new Set(projects.map((project) => project.id));
    const projectNameMap = Object.fromEntries(
      projects.map((project) => [project.id, project.name] as const),
    );
    const expenses = expenseRows
      .filter((row) => projectIds.has(String(row.project_id ?? "")))
      .map((row) =>
        mapExpense(row, projectNameMap[String(row.project_id ?? "")]),
      );
    const materialConfigs = materialRows.map((row) =>
      mapKmpClientMaterialConfig(row),
    );
    return { projects, expenses, materialConfigs };
  }

  const projects = sampleProjects.filter((project) =>
    isKmpCianjurClientName(project.clientName),
  );
  const projectIds = new Set(projects.map((project) => project.id));
  return {
    projects,
    expenses: sampleExpenses.filter((expense) => projectIds.has(expense.projectId)),
    materialConfigs: [] as KmpClientMaterialConfig[],
  };
}

const getSupabaseKmpCianjurMissingMaterialReportCached = unstable_cache(
  async (): Promise<KmpCianjurMissingMaterialReport> => {
    const [projects, materialConfigs] = await Promise.all([
      getCachedSupabaseProjects(),
      getCachedSupabaseKmpClientMaterialConfigs(),
    ]);
    const kmpProjects = projects.filter((project) => isKmpCianjurClientName(project.clientName));
    const kmpProjectIdsKey = kmpProjects.map((project) => project.id).sort().join("|");
    const expenseRows = await getCachedSupabaseKmpProjectExpenseRows(kmpProjectIdsKey);
    const projectNameMap = Object.fromEntries(
      kmpProjects.map((project) => [project.id, project.name] as const),
    );
    const expenses = expenseRows.map((row) =>
      mapExpense(row, projectNameMap[String(row.project_id ?? "")]),
    );
    return buildKmpCianjurMissingMaterialReport(kmpProjects, expenses, materialConfigs);
  },
  ["supabase-kmp-missing-material-report-v7"],
  {
    revalidate: SUPABASE_CACHE_REVALIDATE_SECONDS,
    tags: [CACHE_TAGS.projects, CACHE_TAGS.expenses, CACHE_TAGS.kmpProjectMaterials],
  },
);

export async function getKmpCianjurMissingMaterialReport(): Promise<KmpCianjurMissingMaterialReport> {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projects = db.projects.map((row) => mapProject(row));
    const projectNameMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    const expenses = db.project_expenses.map((row) => mapExpense(row, projectNameMap[row.project_id]));
    return buildKmpCianjurMissingMaterialReport(projects, expenses);
  }

  if (activeDataSource === "supabase") {
    return getSupabaseKmpCianjurMissingMaterialReportCached();
  }

  if (activeDataSource === "firebase") {
    const [projectRows, expenseRows, materialConfigRows] = await Promise.all([
      getFirebaseCollectionRows("projects"),
      getFirebaseCollectionRows("project_expenses"),
      getFirebaseCollectionRows("kmp_client_materials"),
    ]);
    const projectNameMap = Object.fromEntries(
      projectRows.map((row) => [String(row.id ?? ""), String(row.name ?? "Project")]),
    );
    const projects = projectRows.map((row) => mapProject(row));
    const expenses = expenseRows.map((row) => mapExpense(row, projectNameMap[String(row.project_id ?? "")]));
    const materialConfigs = materialConfigRows.map((row) => mapKmpClientMaterialConfig(row));
    return buildKmpCianjurMissingMaterialReport(projects, expenses, materialConfigs);
  }

  return buildKmpCianjurMissingMaterialReport(sampleProjects, sampleExpenses);
}

export type KmpMaterialDuplicateDetectionInfo = {
  materialKey: string;
  materialName: string;
  minimumAmount: number;
  detectedAmount: number;
  isFulfilled: boolean;
};

function findKmpMaterialRuleForInput(
  project: Project,
  materialConfigs: KmpClientMaterialConfig[],
  input: string,
) {
  const haystack = normalizeLooseText(input);
  if (haystack.length < 2) {
    return null;
  }

  const rules = buildKmpMaterialRulesForProject(project, materialConfigs);
  return (
    rules.find((rule) => rule.keywords.some((keyword) => hasMaterialKeyword(haystack, keyword))) ?? null
  );
}

async function getProjectExpensesForKmpDetection(projectId: string) {
  if (!projectId) {
    return [];
  }

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectNameMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    return db.project_expenses
      .filter((row) => row.project_id === projectId)
      .map((row) => mapExpense(row, projectNameMap[row.project_id]));
  }

  if (activeDataSource === "supabase") {
    const rows = await getCachedSupabaseProjectMaterialExpenseRows(projectId);
    return rows.map((row) => mapExpense(row));
  }

  if (activeDataSource === "firebase") {
    const rows = await getFirebaseCollectionRows("project_expenses");
    return rows
      .filter((row) => String(row.project_id ?? "") === projectId)
      .map((row) => mapExpense(row));
  }

  return sampleExpenses.filter((expense) => expense.projectId === projectId);
}

export async function getKmpMaterialDuplicateDetectionInfo(
  projectId: string,
  input: string,
): Promise<KmpMaterialDuplicateDetectionInfo | null> {
  const project = await getProjectById(projectId);
  if (!project) {
    return null;
  }
  if (!isKmpCianjurClientName(project.clientName)) {
    return null;
  }

  const materialConfigs = await getKmpClientMaterialConfigs([
    resolveClientScopeKey(project.clientName),
  ]);

  const rule = findKmpMaterialRuleForInput(project, materialConfigs, input);
  if (!rule) {
    return null;
  }

  const expenses = await getProjectExpensesForKmpDetection(project.id);
  const report = buildKmpCianjurMissingMaterialReport([project], expenses, materialConfigs);
  const progress = report.projects[0]?.materialProgress.find(
    (item) => item.materialKey === rule.materialKey,
  );
  if (!progress) {
    return null;
  }

  return {
    materialKey: progress.materialKey,
    materialName: progress.materialName || progress.materialLabel,
    minimumAmount: progress.minimumAmount,
    detectedAmount: progress.detectedAmount,
    isFulfilled: progress.isFulfilled,
  };
}

export async function getKmpCianjurMaterialRequesterName() {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projects = db.projects.map((row) => mapProject(row));
    const expenses = db.project_expenses.map((row) => mapExpense(row));
    return buildKmpCianjurMaterialRequesterName(projects, expenses);
  }

  if (activeDataSource === "supabase") {
    const [projects, expenseRows] = await Promise.all([
      getCachedSupabaseProjects(),
      getAllSupabaseRows(
        "project_expenses",
        "project_id, requester_name, description, usage_info, recipient_name, unit_label, category, amount",
      ),
    ]);
    return buildKmpCianjurMaterialRequesterName(
      projects,
      expenseRows.map((row) => mapExpense(row)),
    );
  }

  if (activeDataSource === "firebase") {
    const [projectRows, expenseRows] = await Promise.all([
      getFirebaseCollectionRows("projects"),
      getFirebaseCollectionRows("project_expenses"),
    ]);
    return buildKmpCianjurMaterialRequesterName(
      projectRows.map((row) => mapProject(row)),
      expenseRows.map((row) => mapExpense(row)),
    );
  }

  return buildKmpCianjurMaterialRequesterName(sampleProjects, sampleExpenses);
}

export async function getExpenseCategories(): Promise<ExpenseCategoryOption[]> {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    return mergeExpenseCategoryOptions(db.project_expenses.map((row) => row.category));
  }

  if (activeDataSource === "supabase") {
    return mergeExpenseCategoryOptions(mapSupabaseExpenseCategoryRows(await getCachedSupabaseExpenseCategoryRows()));
  }

  if (activeDataSource === "firebase") {
    const [categoryRows, expenseRows] = await Promise.all([
      getFirebaseCollectionRows("expense_categories"),
      getFirebaseCollectionRows("project_expenses"),
    ]);
    const registeredOptions = categoryRows
      .map((row) => {
        const value = toCategorySlug(String(row.slug ?? row.value ?? ""));
        if (!value) {
          return null;
        }
        const labelRaw = typeof row.label === "string" ? row.label.trim() : "";
        return {
          value,
          label: labelRaw || getCostCategoryLabel(value),
        };
      })
      .filter((row): row is ExpenseCategoryOption => Boolean(row));
    const expenseValues = expenseRows
      .map((row) => toCategorySlug(String(row.category ?? "")))
      .filter((value) => value.length > 0);

    return mergeExpenseCategoryOptions(registeredOptions, expenseValues);
  }

  return mergeExpenseCategoryOptions(sampleExpenses.map((item) => item.category));
}

type ProjectTextSuggestionRow = {
  projectId: string;
  value: string | null;
};

function buildProjectTextSuggestionMap(rows: ProjectTextSuggestionRow[]) {
  const suggestionSetByProject = new Map<string, Set<string>>();

  for (const row of rows) {
    const projectId = row.projectId.trim();
    const textValue = (row.value ?? "").trim();
    if (!projectId || !textValue) {
      continue;
    }

    const current = suggestionSetByProject.get(projectId) ?? new Set<string>();
    current.add(textValue);
    suggestionSetByProject.set(projectId, current);
  }

  return Object.fromEntries(
    Array.from(suggestionSetByProject.entries()).map(([projectId, names]) => [
      projectId,
      Array.from(names).sort((a, b) => a.localeCompare(b, "id-ID")),
    ]),
  );
}

type CachedSupabaseExpenseDerivedData = {
  expenseCategories: ExpenseCategoryOption[];
  requesterSuggestionsByProject: Record<string, string[]>;
  descriptionSuggestionsByProject: Record<string, string[]>;
};

function mapSupabaseExpenseCategoryRows(rows: Record<string, unknown>[]) {
  return rows
        .map((row) => {
          const value = toCategorySlug(String(row.slug ?? ""));
          if (!value) {
            return null;
          }
          const labelRaw = typeof row.label === "string" ? row.label.trim() : "";
          return {
            value,
            label: labelRaw || getCostCategoryLabel(value),
          };
        })
        .filter((row): row is ExpenseCategoryOption => Boolean(row));
}

function buildSupabaseExpenseDerivedData(
  metadata: CachedSupabaseExpenseMetadata,
): CachedSupabaseExpenseDerivedData {
  const registeredOptions = mapSupabaseExpenseCategoryRows(metadata.categoryRows);

  const expenseValues: string[] = [];
  const requesterRows: ProjectTextSuggestionRow[] = [];
  const descriptionRows: ProjectTextSuggestionRow[] = [];

  for (const row of metadata.expenseRows) {
    const parsedCategory = toCategorySlug(String(row.category ?? ""));
    if (!parsedCategory || isHiddenCostCategory(parsedCategory)) {
      continue;
    }

    expenseValues.push(parsedCategory);

    const projectId = String(row.project_id ?? "");
    requesterRows.push({
      projectId,
      value: typeof row.requester_name === "string" ? row.requester_name : null,
    });
    descriptionRows.push({
      projectId,
      value: typeof row.description === "string" ? row.description : null,
    });
  }

  return {
    expenseCategories: mergeExpenseCategoryOptions(registeredOptions, expenseValues),
    requesterSuggestionsByProject: buildProjectTextSuggestionMap(requesterRows),
    descriptionSuggestionsByProject: buildProjectTextSuggestionMap(descriptionRows),
  };
}

type CachedSupabaseExpenseFormData = CachedSupabaseExpenseDerivedData & {
  hokProjectPresets: KmpCianjurHokProjectPreset[];
};

// Keep this compact, history-derived form data in the shared Next.js data cache.
// The configured database currently produces a ~0.2 MiB suggestions payload, while
// the source expense rows are ~4.8 MiB. These values are convenience defaults, so
// allow up to six hours of staleness and refresh them when the project catalog changes.
const getCachedSupabaseExpenseFormData = unstable_cache(
  async (): Promise<CachedSupabaseExpenseFormData> => {
    const [projects, metadata] = await Promise.all([
      getCachedSupabaseProjects(),
      getCachedSupabaseExpenseMetadata(),
    ]);
    const projectNameMap = Object.fromEntries(
      projects.map((project) => [project.id, project.name] as const),
    );
    const expenses = metadata.expenseRows.map((row) => ({
      projectId: String(row.project_id ?? ""),
      projectName: projectNameMap[String(row.project_id)],
      category: toCategorySlug(String(row.category ?? "")) || "operasional",
      requesterName: typeof row.requester_name === "string" ? row.requester_name : null,
      description: typeof row.description === "string" ? row.description : null,
      usageInfo: typeof row.usage_info === "string" ? row.usage_info : null,
    } as ExpenseEntry));

    return {
      ...buildSupabaseExpenseDerivedData(metadata),
      hokProjectPresets: buildKmpCianjurHokProjectPresets(projects, expenses),
    };
  },
  ["supabase-expense-form-data-v1"],
  {
    revalidate: 6 * 60 * 60,
    tags: [CACHE_TAGS.projects],
  },
);

export async function getRequesterSuggestionsByProject(): Promise<Record<string, string[]>> {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const rows = db.project_expenses
      .map((row) => mapExpense(row))
      .filter((row) => isVisibleExpense(row))
      .map((row) => ({
        projectId: row.projectId,
        value: row.requesterName,
      }));
    return buildProjectTextSuggestionMap(rows);
  }

  if (activeDataSource === "supabase") {
    const { requesterSuggestionsByProject } = await getCachedSupabaseExpenseFormData();
    return requesterSuggestionsByProject;
  }

  if (activeDataSource === "firebase") {
    const rows = (await getFirebaseCollectionRows("project_expenses"))
      .map((row) => mapExpense(row))
      .filter((row) => isVisibleExpense(row))
      .map((row) => ({
        projectId: row.projectId,
        value: row.requesterName,
      }));
    return buildProjectTextSuggestionMap(rows);
  }

  return buildProjectTextSuggestionMap(
    sampleExpenses
      .filter((row) => isVisibleExpense(row))
      .map((row) => ({
        projectId: row.projectId,
        value: row.requesterName,
      })),
  );
}

export async function getDescriptionSuggestionsByProject(): Promise<Record<string, string[]>> {
  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const rows = db.project_expenses
      .map((row) => mapExpense(row))
      .filter((row) => isVisibleExpense(row))
      .map((row) => ({
        projectId: row.projectId,
        value: row.description,
      }));
    return buildProjectTextSuggestionMap(rows);
  }

  if (activeDataSource === "supabase") {
    const { descriptionSuggestionsByProject } = await getCachedSupabaseExpenseFormData();
    return descriptionSuggestionsByProject;
  }

  if (activeDataSource === "firebase") {
    const rows = (await getFirebaseCollectionRows("project_expenses"))
      .map((row) => mapExpense(row))
      .filter((row) => isVisibleExpense(row))
      .map((row) => ({
        projectId: row.projectId,
        value: row.description,
      }));
    return buildProjectTextSuggestionMap(rows);
  }

  return buildProjectTextSuggestionMap(
    sampleExpenses
      .filter((row) => isVisibleExpense(row))
      .map((row) => ({
        projectId: row.projectId,
        value: row.description,
      })),
  );
}

export async function getProjectById(projectId: string): Promise<Project | null> {
  if (!projectId) {
    return null;
  }

  if (activeDataSource === "supabase") {
    const row = await getCachedSupabaseProjectRowById(projectId);
    return row ? mapProject(row) : null;
  }

  const projects = await getProjects();
  return projects.find((project) => project.id === projectId) ?? null;
}

export async function getExpenseById(expenseId: string): Promise<ExpenseEntry | null> {
  if (!expenseId) {
    return null;
  }

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    const row = db.project_expenses.find((item) => item.id === expenseId);
    if (!row) {
      return null;
    }
    return mapExpense(row, projectMap[row.project_id]);
  }

  if (activeDataSource === "supabase") {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    const { data, error } = await supabase
      .from("project_expenses")
      .select(
        "id, project_id, category, specialist_type, requester_name, description, recipient_name, quantity, unit_label, usage_info, unit_price, amount, expense_date, created_at, projects(name)",
      )
      .eq("id", expenseId)
      .maybeSingle();
    if (error || !data) {
      return null;
    }

    return mapExpense(data, resolveJoinName(data.projects));
  }

  if (activeDataSource === "firebase") {
    const row = await getFirebaseDocRow("project_expenses", expenseId);
    if (!row) {
      return null;
    }

    const projectId = typeof row.project_id === "string" ? row.project_id : "";
    const projectRow = projectId ? await getFirebaseDocRow("projects", projectId) : null;
    const projectName = projectRow?.name;
    return mapExpense(
      row,
      typeof projectName === "string" ? projectName : undefined,
    );
  }

  return sampleExpenses.find((item) => item.id === expenseId) ?? null;
}

export async function getAttendanceById(attendanceId: string): Promise<AttendanceRecord | null> {
  if (!attendanceId) {
    return null;
  }

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    const row = db.attendance_records.find((item) => item.id === attendanceId);
    if (!row) {
      return null;
    }
    return mapAttendance(row, projectMap[row.project_id]);
  }

  if (activeDataSource === "supabase") {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    const attendanceResult = await withSupabaseSpecialistTeamNameFallback<
      Record<string, unknown> & { projects?: unknown }
    >(
      ({ omitSpecialistTeamName }) =>
        supabase
          .from("attendance_records")
          .select(
            getSupabaseAttendanceSelect({
              includeProjectName: true,
              omitSpecialistTeamName,
            }),
          )
          .eq("id", attendanceId)
          .maybeSingle(),
    );
    if (attendanceResult.error || !attendanceResult.data) {
      return null;
    }

    if (isAttendanceWorkerPresetRow(attendanceResult.data)) {
      return null;
    }

    return mapAttendance(
      attendanceResult.data,
      resolveJoinName(attendanceResult.data.projects),
    );
  }

  if (activeDataSource === "firebase") {
    const row = await getFirebaseDocRow("attendance_records", attendanceId);
    if (!row) {
      return null;
    }

    const projectId = typeof row.project_id === "string" ? row.project_id : "";
    const projectRow = projectId ? await getFirebaseDocRow("projects", projectId) : null;
    const projectName = projectRow?.name;
    return mapAttendance(
      row,
      typeof projectName === "string" ? projectName : undefined,
    );
  }

  return sampleAttendance.find((item) => item.id === attendanceId) ?? null;
}

// A single project's expense history can also grow past 2 MB.
// Keep full recap payloads request-memoized instead of writing them into unstable_cache.
const getCachedSupabaseProjectDetail = cache(
  async (projectId: string): Promise<ProjectDetail | null> => {
    if (!projectId) {
      return null;
    }

    const [projectRow, expenseRows] = await Promise.all([
      getCachedSupabaseProjectRowById(projectId),
      getCachedSupabaseProjectExpenseRows(projectId),
    ]);

    if (!projectRow) {
      return null;
    }

    if (expenseRows.length === 0) {
      return {
        project: mapProject(projectRow),
        expenses: [],
        categoryTotals: buildCategoryTotals([]),
      };
    }

    const projectName = String(projectRow.name ?? "");
    const expenses = expenseRows
      .map((row) => mapExpense(row, projectName))
      .filter((row) => isVisibleExpense(row));

    return {
      project: mapProject(projectRow),
      expenses,
      categoryTotals: buildCategoryTotals(expenses),
    };
  },
);

export async function getProjectDetail(projectId: string): Promise<ProjectDetail | null> {
  if (!projectId) {
    return null;
  }

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectRow = db.projects.find((row) => row.id === projectId);
    if (!projectRow) {
      return null;
    }

    const project = mapProject(projectRow);
    const expenses = db.project_expenses
      .filter((row) => row.project_id === projectId)
      .map((row) => mapExpense(row, project.name))
      .filter((row) => isVisibleExpense(row))
      .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate));

    return {
      project,
      expenses,
      categoryTotals: buildCategoryTotals(expenses),
    };
  }

  if (activeDataSource === "supabase") {
    return getCachedSupabaseProjectDetail(projectId);
  }

  if (activeDataSource === "firebase") {
    const projectRow = await getFirebaseDocRow("projects", projectId);
    if (!projectRow) {
      return null;
    }

    const project = mapProject(projectRow);
    const expenseRows = await getFirebaseCollectionRows("project_expenses");
    const expenses = expenseRows
      .filter((row) => String(row.project_id ?? "") === projectId)
      .map((row) => mapExpense(row, project.name))
      .filter((row) => isVisibleExpense(row))
      .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate));

    return {
      project,
      expenses,
      categoryTotals: buildCategoryTotals(expenses),
    };
  }

  const project = sampleProjects.find((item) => item.id === projectId);
  if (!project) {
    return null;
  }

  const expenses = sampleExpenses
    .filter((item) => item.projectId === projectId)
    .slice()
    .filter((item) => isVisibleExpense(item))
    .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate));
  return {
    project,
    expenses,
    categoryTotals: buildCategoryTotals(expenses),
  };
}

export async function getProjectReportDetail(projectId: string): Promise<{
  project: Project;
  expenses: ExpenseEntry[];
} | null> {
  if (!projectId) {
    return null;
  }

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectRow = db.projects.find((row) => row.id === projectId);
    if (!projectRow) {
      return null;
    }

    const project = mapProject(projectRow);
    const expenses = db.project_expenses
      .filter((row) => row.project_id === projectId)
      .map((row) => mapExpense(row, project.name))
      .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate));
    return {
      project,
      expenses,
    };
  }

  if (activeDataSource === "supabase") {
    const [projectRow, expenseRows] = await Promise.all([
      getCachedSupabaseProjectRowById(projectId),
      getCachedSupabaseProjectExpenseRows(projectId),
    ]);
    if (!projectRow) {
      return null;
    }

    return {
      project: mapProject(projectRow),
      expenses: expenseRows.map((row) => mapExpense(row, String(projectRow.name ?? ""))),
    };
  }

  if (activeDataSource === "firebase") {
    const projectRow = await getFirebaseDocRow("projects", projectId);
    if (!projectRow) {
      return null;
    }

    const project = mapProject(projectRow);
    const expenseRows = await getFirebaseCollectionRows("project_expenses");
    return {
      project,
      expenses: expenseRows
        .filter((row) => String(row.project_id ?? "") === projectId)
        .map((row) => mapExpense(row, project.name))
        .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate)),
    };
  }

  const project = sampleProjects.find((item) => item.id === projectId);
  if (!project) {
    return null;
  }

  return {
    project,
    expenses: sampleExpenses
      .filter((item) => item.projectId === projectId)
      .slice()
      .sort((a, b) => a.expenseDate.localeCompare(b.expenseDate)),
  };
}

function buildExpenseSearchHaystack(row: {
  requesterName?: string | null;
  description?: string | null;
  usageInfo?: string | null;
  recipientName?: string | null;
  category?: string | null;
  projectName?: string | null;
  expenseDate?: string | null;
  amount?: number | null;
}) {
  const amountValue = Number(row.amount ?? 0);
  const normalizedAmount = Number.isFinite(amountValue) ? Math.round(Math.abs(amountValue)) : 0;
  const groupedAmount = normalizedAmount.toLocaleString("id-ID");
  const expenseDate = toDateOnly(String(row.expenseDate ?? ""));
  const [year = "", month = "", day = ""] = expenseDate.split("-");
  const normalizedMonth = month ? String(Number(month)).padStart(2, "0") : "";
  const normalizedDay = day ? String(Number(day)).padStart(2, "0") : "";
  const yearMonthToken = year && normalizedMonth ? `${year}-${normalizedMonth}` : "";
  const dateTokens = [
    expenseDate,
    yearMonthToken,
    year && normalizedMonth && normalizedDay ? `${normalizedDay}-${normalizedMonth}-${year}` : "",
    year && normalizedMonth && normalizedDay ? `${normalizedDay}/${normalizedMonth}/${year}` : "",
    year && normalizedMonth && normalizedDay ? `${year}${normalizedMonth}${normalizedDay}` : "",
    year && normalizedMonth && normalizedDay ? `${normalizedDay}${normalizedMonth}${year}` : "",
  ].filter((item) => item.length > 0);
  return [
    ...dateTokens,
    `tanggal ${expenseDate}`,
    row.description ?? "",
    `keterangan ${row.description ?? ""}`,
    row.usageInfo ?? "",
    `penggunaan ${row.usageInfo ?? ""}`,
    row.requesterName ?? "",
    `pengaju ${row.requesterName ?? ""}`,
    `atas nama ${row.requesterName ?? ""}`,
    row.recipientName ?? "",
    `penerima ${row.recipientName ?? ""}`,
    `vendor ${row.recipientName ?? ""}`,
    row.projectName ?? "",
    `project ${row.projectName ?? ""}`,
    `proyek ${row.projectName ?? ""}`,
    row.category ? getCostCategoryLabel(row.category) : "",
    row.category ? `kategori ${getCostCategoryLabel(row.category)}` : "",
    row.category ?? "",
    row.category ? `kategori ${row.category}` : "",
    String(amountValue),
    String(normalizedAmount),
    groupedAmount,
    `rp ${groupedAmount}`,
    `rp${groupedAmount}`,
  ]
    .join(" ")
    .toLowerCase();
}

function toCompactSearchToken(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "")
    .toLowerCase();
}

function getSearchDigits(value: string) {
  return value.replace(/\D/g, "");
}

function matchExpenseSearchQuery(
  row: {
    requesterName?: string | null;
    description?: string | null;
    usageInfo?: string | null;
    recipientName?: string | null;
    category?: string | null;
    projectName?: string | null;
    expenseDate?: string | null;
    amount?: number | null;
  },
  normalizedQuery: string,
  queryDigits: string,
) {
  const haystack = buildExpenseSearchHaystack(row);
  if (haystack.includes(normalizedQuery)) {
    return true;
  }
  const queryTerms = normalizedQuery.split(" ").filter((item) => item.length > 0);
  if (queryTerms.length > 1 && queryTerms.every((term) => haystack.includes(term))) {
    return true;
  }
  const compactQuery = toCompactSearchToken(normalizedQuery);
  if (compactQuery) {
    const compactHaystack = toCompactSearchToken(haystack);
    if (compactHaystack.includes(compactQuery)) {
      return true;
    }
  }
  if (!queryDigits) {
    return false;
  }
  const amountDigits = getSearchDigits(String(Math.round(Math.abs(Number(row.amount ?? 0)))));
  return amountDigits.includes(queryDigits);
}

function mapExpenseSearchResult(
  row: ExpenseEntry,
  projectName: string,
  clientName?: string | null,
): ProjectExpenseSearchResult {
  return {
    expenseId: row.id,
    projectId: row.projectId,
    projectName,
    clientName: clientName ?? null,
    expenseDate: row.expenseDate.slice(0, 10),
    requesterName: row.requesterName,
    description: row.description,
    usageInfo: row.usageInfo,
    recipientName: row.recipientName,
    category: row.category,
    amount: row.amount,
  };
}

function sortExpenseSearchResults(a: ProjectExpenseSearchResult, b: ProjectExpenseSearchResult) {
  if (a.expenseDate !== b.expenseDate) {
    return b.expenseDate.localeCompare(a.expenseDate);
  }
  if (a.projectName !== b.projectName) {
    return a.projectName.localeCompare(b.projectName);
  }
  return (a.description ?? "").localeCompare(b.description ?? "");
}

type ExpenseDetailSearchFilters = {
  from?: string;
  to?: string;
  year?: number;
};

type SupabaseExpenseSearchQuery = PromiseLike<{
  data: Record<string, unknown>[] | null;
  error: { message?: string } | null;
}> & {
  eq(column: string, value: unknown): SupabaseExpenseSearchQuery;
  in(column: string, values: unknown[]): SupabaseExpenseSearchQuery;
  or(filters: string): SupabaseExpenseSearchQuery;
  gte(column: string, value: unknown): SupabaseExpenseSearchQuery;
  lte(column: string, value: unknown): SupabaseExpenseSearchQuery;
};

type NormalizedExpenseDetailDateFilters = {
  from: string | null;
  to: string | null;
  hasFilter: boolean;
  isValid: boolean;
};

function isDateOnlyString(value: string | undefined) {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function normalizeExpenseDetailDateFilters(
  filters: ExpenseDetailSearchFilters | undefined,
): NormalizedExpenseDetailDateFilters {
  const from = isDateOnlyString(filters?.from) ? String(filters?.from) : null;
  const to = isDateOnlyString(filters?.to) ? String(filters?.to) : null;
  const parsedYear = Number(filters?.year);
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 1900 && parsedYear <= 9999 ? parsedYear : null;

  let effectiveFrom = from;
  let effectiveTo = to;

  if (year !== null) {
    const yearStart = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    if (!effectiveFrom || yearStart > effectiveFrom) {
      effectiveFrom = yearStart;
    }
    if (!effectiveTo || yearEnd < effectiveTo) {
      effectiveTo = yearEnd;
    }
  }

  const hasFilter = Boolean(effectiveFrom || effectiveTo || year !== null);
  const isValid = !effectiveFrom || !effectiveTo || effectiveFrom <= effectiveTo;

  return {
    from: effectiveFrom,
    to: effectiveTo,
    hasFilter,
    isValid,
  };
}

function matchesExpenseDetailDateFilter(
  expenseDate: string,
  filters: NormalizedExpenseDetailDateFilters,
) {
  const dateOnly = toDateOnly(expenseDate);
  if (filters.from && dateOnly < filters.from) {
    return false;
  }
  if (filters.to && dateOnly > filters.to) {
    return false;
  }
  return true;
}

function applyExpenseDetailSearchLimit<T>(rows: T[], limit: number) {
  if (!Number.isFinite(limit) || limit <= 0) {
    return rows;
  }
  return rows.slice(0, limit);
}

function getSupabaseExpenseSearchTerm(value: string) {
  return value
    .trim()
    .replace(/[%_,()]/g, " ")
    .replace(/\s+/g, "%");
}

export async function searchExpenseDetails(
  queryText: string,
  limit = 200,
  filters?: ExpenseDetailSearchFilters,
): Promise<ProjectExpenseSearchResult[]> {
  const normalizedQuery = queryText.trim().toLowerCase().replace(/\s+/g, " ");
  const dateFilters = normalizeExpenseDetailDateFilters(filters);
  if (!normalizedQuery && !dateFilters.hasFilter) {
    return [];
  }
  if (!dateFilters.isValid) {
    return [];
  }
  const queryDigits = normalizedQuery ? getSearchDigits(normalizedQuery) : "";
  const hasResultLimit = Number.isFinite(limit) && limit > 0;

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectMap = Object.fromEntries(
      db.projects.map((project) => [
        project.id,
        { name: project.name, clientName: project.client_name },
      ]),
    );
    return applyExpenseDetailSearchLimit(
      db.project_expenses
      .map((row) => {
        const project = projectMap[row.project_id];
        const expense = mapExpense(row, project?.name);
        return mapExpenseSearchResult(
          expense,
          project?.name?.trim() || "Project",
          project?.clientName,
        );
      })
      .filter((row) => matchesExpenseDetailDateFilter(row.expenseDate, dateFilters))
      .filter((row) =>
        normalizedQuery ? matchExpenseSearchQuery(row, normalizedQuery, queryDigits) : true,
      )
      .sort(sortExpenseSearchResults),
      limit,
    );
  }

  if (activeDataSource === "supabase") {
    const projects = await getCachedSupabaseProjects();
    const projectMap = Object.fromEntries(
      projects.map((project) => [project.id, project] as const),
    );
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return [];
    }
    const supabaseClient = supabase;

    if (!hasResultLimit) {
      const allRows = await getCachedSupabaseAllExpenseRows();
      return allRows
        .map((row) => {
          const project = projectMap[String(row.project_id ?? "")];
          const expense = mapExpense(row, project?.name);
          return mapExpenseSearchResult(
            expense,
            project?.name?.trim() || "Project",
            project?.clientName,
          );
        })
        .filter((row) => matchesExpenseDetailDateFilter(row.expenseDate, dateFilters))
        .filter((row) =>
          normalizedQuery ? matchExpenseSearchQuery(row, normalizedQuery, queryDigits) : true,
        )
        .sort(sortExpenseSearchResults);
    }

    const runExpenseQuery = async (
      configure?: (query: SupabaseExpenseSearchQuery) => SupabaseExpenseSearchQuery,
    ) => {
      let query = supabaseClient
        .from("project_expenses")
        .select(SUPABASE_EXPENSE_FULL_SELECT)
        .order("expense_date", { ascending: false })
        .limit(limit) as unknown as SupabaseExpenseSearchQuery;
      if (dateFilters.from) {
        query = query.gte("expense_date", dateFilters.from);
      }
      if (dateFilters.to) {
        query = query.lte("expense_date", dateFilters.to);
      }
      const configuredQuery = configure ? configure(query) : query;
      const { data, error } = await configuredQuery;
      if (error) {
        console.warn("[expense-search] query rincian gagal.", error.message);
        return [];
      }
      return data ?? [];
    };

    const queryPromises: Array<Promise<Record<string, unknown>[]>> = [];
    if (normalizedQuery) {
      const searchTerm = getSupabaseExpenseSearchTerm(normalizedQuery);
      if (searchTerm) {
        queryPromises.push(
          runExpenseQuery((query) =>
            query.or(
              [
                `requester_name.ilike.%${searchTerm}%`,
                `description.ilike.%${searchTerm}%`,
                `usage_info.ilike.%${searchTerm}%`,
                `recipient_name.ilike.%${searchTerm}%`,
                `category.ilike.%${searchTerm}%`,
              ].join(","),
            ),
          ),
        );
      }

      const projectIds = projects
        .filter((project) =>
          normalizeLooseText([project.name, project.code, project.clientName].join(" ")).includes(
            normalizeLooseText(normalizedQuery),
          ),
        )
        .map((project) => project.id);
      for (const chunk of chunkValues(projectIds, 100)) {
        if (chunk.length > 0) {
          queryPromises.push(runExpenseQuery((query) => query.in("project_id", chunk)));
        }
      }

      const amountSearch = Number(queryDigits);
      if (queryDigits && Number.isFinite(amountSearch)) {
        queryPromises.push(runExpenseQuery((query) => query.eq("amount", amountSearch)));
      }
    } else {
      queryPromises.push(runExpenseQuery());
    }

    const rowMap = new Map<string, Record<string, unknown>>();
    for (const row of (await Promise.all(queryPromises)).flat()) {
      const id = String(row.id ?? "");
      if (id && !rowMap.has(id)) {
        rowMap.set(id, row);
      }
    }

    return applyExpenseDetailSearchLimit(
      Array.from(rowMap.values())
      .map((row) => {
        const project = projectMap[String(row.project_id ?? "")];
        const expense = mapExpense(row, project?.name);
        return mapExpenseSearchResult(
          expense,
          project?.name?.trim() || "Project",
          project?.clientName,
        );
      })
      .filter((row) => matchesExpenseDetailDateFilter(row.expenseDate, dateFilters))
      .filter((row) =>
        normalizedQuery ? matchExpenseSearchQuery(row, normalizedQuery, queryDigits) : true,
      )
      .sort(sortExpenseSearchResults),
      limit,
    );
  }

  if (activeDataSource === "firebase") {
    const [projectRows, expenseRows] = await Promise.all([
      getFirebaseCollectionRows("projects"),
      getFirebaseCollectionRows("project_expenses"),
    ]);
    const projectMap = Object.fromEntries(
      projectRows.map((row) => [
        String(row.id ?? ""),
        {
          name: String(row.name ?? "Project"),
          clientName: typeof row.client_name === "string" ? row.client_name : null,
        },
      ]),
    );

    return applyExpenseDetailSearchLimit(
      expenseRows
      .map((row) => {
        const project = projectMap[String(row.project_id ?? "")];
        const expense = mapExpense(row, project?.name);
        return mapExpenseSearchResult(
          expense,
          project?.name?.trim() || "Project",
          project?.clientName,
        );
      })
      .filter((row) => matchesExpenseDetailDateFilter(row.expenseDate, dateFilters))
      .filter((row) =>
        normalizedQuery ? matchExpenseSearchQuery(row, normalizedQuery, queryDigits) : true,
      )
      .sort(sortExpenseSearchResults),
      limit,
    );
  }

  return applyExpenseDetailSearchLimit(
    sampleExpenses
    .filter((row) => matchesExpenseDetailDateFilter(row.expenseDate, dateFilters))
    .filter((row) => (normalizedQuery ? matchExpenseSearchQuery(row, normalizedQuery, queryDigits) : true))
    .map((row) =>
      mapExpenseSearchResult(
        row,
        row.projectName?.trim() || "Project",
        sampleProjects.find((project) => project.id === row.projectId)?.clientName,
      ),
    )
    .sort(sortExpenseSearchResults),
    limit,
  );
}

export async function searchExpenseDetailsPage(input: {
  query: string;
  refineQuery?: string;
  from?: string;
  to?: string;
  year?: number | null;
  category?: string;
  projectId?: string;
  client?: string;
  date?: string;
  page?: number;
  pageSize?: number;
}): Promise<ProjectExpenseSearchPage> {
  const requestedPageSize = Number(input.pageSize ?? 20);
  const requestedPage = Number(input.page ?? 1);
  const pageSize = Number.isFinite(requestedPageSize)
    ? Math.min(500, Math.max(1, Math.floor(requestedPageSize)))
    : 20;
  const page = Number.isFinite(requestedPage) ? Math.max(1, Math.floor(requestedPage)) : 1;
  const dateFilters = normalizeExpenseDetailDateFilters({
    from: input.from,
    to: input.to,
    year: input.year ?? undefined,
  });
  if (!dateFilters.isValid) {
    return { results: [], totalCount: 0, totalProjects: 0, totalAmount: 0, page, pageSize };
  }
  const filters = {
    from: dateFilters.from,
    to: dateFilters.to,
    year: input.year ?? undefined,
    category: input.category,
    projectId: input.projectId,
    client: input.client,
    date: input.date,
  };

  if (activeDataSource === "supabase") {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      throw new Error("Supabase is not configured.");
    }
    const { data, error } = await supabase.rpc("search_expense_details_page", {
      p_search_text: input.query.trim().slice(0, 120),
      p_filter_text: input.refineQuery?.trim().slice(0, 120) || null,
      p_from: filters.from || null,
      p_to: filters.to || null,
      p_category: filters.category || null,
      p_project_id: filters.projectId || null,
      p_client: filters.client || null,
      p_date: filters.date || null,
      p_page: page,
      p_page_size: pageSize,
    });
    if (error) {
      console.warn("[expense-search] RPC pencarian rincian gagal.", error.message);
      const errorCode = (error as { code?: string }).code;
      if (errorCode === "PGRST202" || errorCode === "42883") {
        throw new Error("EXPENSE_SEARCH_RPC_MISSING");
      }
      if (errorCode === "42501") {
        throw new Error("EXPENSE_SEARCH_RPC_PERMISSION_DENIED");
      }
      throw new Error("Pencarian rincian tidak dapat diproses.");
    }

    const result = data as {
      rows?: Array<Record<string, unknown>>;
      totalCount?: number;
      totalProjects?: number;
      totalAmount?: number;
    } | null;
    const rows = Array.isArray(result?.rows) ? result.rows : [];
    const totalCount = Number(result?.totalCount ?? 0);
    // Older deployed RPC definitions cap pages at 50. Keep exports complete
    // until the matching migration raises that limit to 500.
    const effectivePageSize =
      pageSize > 50 && rows.length === 50 && totalCount > 50 ? 50 : pageSize;
    return {
      results: rows.map((row) => ({
        expenseId: String(row.expense_id ?? ""),
        projectId: String(row.project_id ?? ""),
        projectName: String(row.project_name ?? "Project"),
        clientName: typeof row.client_name === "string" ? row.client_name : null,
        expenseDate: String(row.expense_date ?? "").slice(0, 10),
        requesterName: typeof row.requester_name === "string" ? row.requester_name : null,
        description: typeof row.description === "string" ? row.description : null,
        usageInfo: typeof row.usage_info === "string" ? row.usage_info : null,
        recipientName: typeof row.recipient_name === "string" ? row.recipient_name : null,
        category: String(row.category ?? "") as ProjectExpenseSearchResult["category"],
        amount: Number(row.amount ?? 0),
      })),
      totalCount,
      totalProjects: Number(result?.totalProjects ?? 0),
      totalAmount: Number(result?.totalAmount ?? 0),
      page,
      pageSize: effectivePageSize,
    };
  }

  const normalizedFrom = filters.from || filters.date;
  const allResults = await searchExpenseDetails(input.query.trim().slice(0, 120), 0, {
    from: normalizedFrom,
    to: filters.to || filters.date,
    year: filters.year,
  });
  const normalizedRefineQuery = input.refineQuery?.trim().toLowerCase().replace(/\s+/g, " ") ?? "";
  const refineDigits = normalizedRefineQuery.replace(/\D/g, "");
  const matchingResults = allResults.filter((result) =>
    (!filters.category || result.category === filters.category) &&
    (!filters.projectId || result.projectId === filters.projectId) &&
    (!filters.date || result.expenseDate === filters.date) &&
    (!filters.client || (result.clientName ?? "Tanpa Klien").trim().toLowerCase() === filters.client.trim().toLowerCase()) &&
    (!normalizedRefineQuery || matchExpenseSearchQuery(result, normalizedRefineQuery, refineDigits)),
  );
  const start = (page - 1) * pageSize;
  return {
    results: matchingResults.slice(start, start + pageSize),
    totalCount: matchingResults.length,
    totalProjects: new Set(matchingResults.map((result) => result.projectId)).size,
    totalAmount: matchingResults.reduce((total, result) => total + result.amount, 0),
    page,
    pageSize,
  };
}

export async function getWageRecap(options?: {
  from?: string;
  to?: string;
  limit?: number;
  projectId?: string;
  teamType?: "tukang" | "laden" | "spesialis";
  specialistTeamName?: string;
  workerNames?: string[];
  attendanceIds?: string[];
  includePaid?: boolean;
  recapMode?: "gabung" | "per_project";
  disableAttendanceCache?: boolean;
}): Promise<WageRecap> {
  const from = options?.from ?? getMonthStartDate();
  const to = options?.to ?? getTodayDate();
  const limit = options?.limit;
  const projectId = options?.projectId?.trim() || null;
  const teamType = options?.teamType ?? null;
  const specialistTeamName = options?.specialistTeamName?.trim().toLowerCase() || null;
  const normalizedWorkerNames =
    options?.workerNames
      ?.map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0) ?? [];
  const normalizedAttendanceIds = Array.from(
    new Set(
      options?.attendanceIds
        ?.map((item) => item.trim())
        .filter((item) => item.length > 0) ?? [],
    ),
  );
  const includePaid = options?.includePaid ?? false;
  const recapMode = options?.recapMode ?? "per_project";
  const disableAttendanceCache = options?.disableAttendanceCache ?? false;

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    const payrollResets = db.payroll_resets.map((row) => ({
      projectId: String(row.project_id),
      teamType: row.team_type,
      specialistTeamName:
        typeof row.specialist_team_name === "string" ? row.specialist_team_name : null,
      workerName: typeof row.worker_name === "string" ? row.worker_name : null,
      paidUntilDate: String(row.paid_until_date ?? ""),
    }));

    let rows = applyPayrollResets(
      db.attendance_records
        .map((row) => mapAttendance(row, projectMap[row.project_id]))
        .filter((row) => toDateOnly(row.attendanceDate) >= from)
        .filter((row) => toDateOnly(row.attendanceDate) <= to)
        .filter((row) => (projectId ? row.projectId === projectId : true))
        .filter((row) => (teamType ? row.teamType === teamType : true))
        .filter((row) =>
          specialistTeamName
            ? (row.specialistTeamName ?? "").toLowerCase().includes(specialistTeamName)
            : true,
        )
        .filter((row) =>
          normalizedWorkerNames.length > 0
            ? normalizedWorkerNames.includes(row.workerName.trim().toLowerCase())
            : true,
        )
        .filter((row) =>
          normalizedAttendanceIds.length > 0
            ? normalizedAttendanceIds.includes(row.id)
            : true,
        ),
      payrollResets,
      includePaid,
    ).sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));

    if (typeof limit === "number") {
      rows = rows.slice(0, limit);
    }

    const projectSummaries = buildWageSummary(rows);
    const teamSummaries = buildWageTeamSummary(rows);
    const projectTeamSummaries = buildWageProjectTeamSummary(rows);
    const workerSummaries = buildWageWorkerSummary(rows, recapMode);
    return {
      from,
      to,
      recapMode,
      rows,
      projectSummaries,
      teamSummaries,
      projectTeamSummaries,
      workerSummaries,
      totalDailyWage: rows.reduce((sum, row) => sum + getAttendanceTotalWage(row), 0),
      totalOvertimePay: rows.reduce((sum, row) => sum + getAttendanceOvertimePay(row), 0),
      totalKasbon: rows.reduce((sum, row) => sum + row.kasbonAmount, 0),
      totalReimburse: rows.reduce((sum, row) => sum + row.reimburseAmount, 0),
      totalNetPay: rows.reduce((sum, row) => sum + row.netPay, 0),
    };
  }

  if (activeDataSource === "supabase") {
    const attendanceRowsPromise = disableAttendanceCache
      ? getFreshSupabaseAllAttendanceRows()
      : getCachedSupabaseAllAttendanceRows();
    const [projects, attendanceRowsRaw, payrollResetRowsRaw] = await Promise.all([
      getCachedSupabaseProjects(),
      attendanceRowsPromise,
      getCachedSupabasePayrollResetRows(),
    ]);
    const projectNameMap = Object.fromEntries(
      projects.map((project) => [project.id, project.name] as const),
    );

    const payrollResets = payrollResetRowsRaw
      .map((row) => mapPayrollResetRow(row))
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .filter((row) => (projectId ? row.projectId === projectId : true))
      .filter((row) => (teamType ? row.teamType === teamType : true))
      .filter((row) =>
        specialistTeamName
          ? (row.specialistTeamName ?? "").toLowerCase().includes(specialistTeamName)
          : true,
      )
      .filter((row) =>
        normalizedWorkerNames.length > 0
          ? normalizedWorkerNames.includes((row.workerName ?? "").trim().toLowerCase())
          : true,
      );

    let rows = applyPayrollResets(
      attendanceRowsRaw
        .map((row) => mapAttendance(row, projectNameMap[String(row.project_id ?? "")]))
        .filter((row) => toDateOnly(row.attendanceDate) >= from)
        .filter((row) => toDateOnly(row.attendanceDate) <= to)
        .filter((row) => (projectId ? row.projectId === projectId : true))
        .filter((row) => (teamType ? row.teamType === teamType : true))
        .filter((row) =>
          specialistTeamName
            ? (row.specialistTeamName ?? "").toLowerCase().includes(specialistTeamName)
            : true,
        )
        .filter((row) =>
          normalizedWorkerNames.length > 0
            ? normalizedWorkerNames.includes(row.workerName.trim().toLowerCase())
            : true,
        )
        .filter((row) =>
          normalizedAttendanceIds.length > 0
            ? normalizedAttendanceIds.includes(row.id)
            : true,
        ),
      payrollResets,
      includePaid,
    );

    rows = rows.sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));
    if (typeof limit === "number") {
      rows = rows.slice(0, limit);
    }

    const projectSummaries = buildWageSummary(rows);
    const teamSummaries = buildWageTeamSummary(rows);
    const projectTeamSummaries = buildWageProjectTeamSummary(rows);
    const workerSummaries = buildWageWorkerSummary(rows, recapMode);

    return {
      from,
      to,
      recapMode,
      rows,
      projectSummaries,
      teamSummaries,
      projectTeamSummaries,
      workerSummaries,
      totalDailyWage: rows.reduce((sum, row) => sum + getAttendanceTotalWage(row), 0),
      totalOvertimePay: rows.reduce((sum, row) => sum + getAttendanceOvertimePay(row), 0),
      totalKasbon: rows.reduce((sum, row) => sum + row.kasbonAmount, 0),
      totalReimburse: rows.reduce((sum, row) => sum + row.reimburseAmount, 0),
      totalNetPay: rows.reduce((sum, row) => sum + row.netPay, 0),
    };
  }

  if (activeDataSource === "firebase") {
    const [attendanceRowsRaw, payrollResetRowsRaw, projectRowsRaw] = await Promise.all([
      getFirebaseCollectionRows("attendance_records"),
      getFirebaseCollectionRows("payroll_resets"),
      getFirebaseCollectionRows("projects"),
    ]);

    const projectMap = Object.fromEntries(
      projectRowsRaw.map((row) => [String(row.id ?? ""), String(row.name ?? "Project")]),
    );
    const payrollResets = payrollResetRowsRaw
      .map((row) => {
        const teamTypeValue = String(row.team_type ?? "");
        if (
          teamTypeValue !== "tukang" &&
          teamTypeValue !== "laden" &&
          teamTypeValue !== "spesialis"
        ) {
          return null;
        }
        return {
          projectId: String(row.project_id ?? ""),
          teamType: teamTypeValue as "tukang" | "laden" | "spesialis",
          specialistTeamName:
            typeof row.specialist_team_name === "string" ? row.specialist_team_name : null,
          workerName: typeof row.worker_name === "string" ? row.worker_name : null,
          paidUntilDate: String(row.paid_until_date ?? ""),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));

    let rows = applyPayrollResets(
      attendanceRowsRaw
        .map((row) => mapAttendance(row, projectMap[String(row.project_id ?? "")]))
        .filter((row) => toDateOnly(row.attendanceDate) >= from)
        .filter((row) => toDateOnly(row.attendanceDate) <= to)
        .filter((row) => (projectId ? row.projectId === projectId : true))
        .filter((row) => (teamType ? row.teamType === teamType : true))
        .filter((row) =>
          specialistTeamName
            ? (row.specialistTeamName ?? "").toLowerCase().includes(specialistTeamName)
            : true,
        )
        .filter((row) =>
          normalizedWorkerNames.length > 0
            ? normalizedWorkerNames.includes(row.workerName.trim().toLowerCase())
            : true,
        )
        .filter((row) =>
          normalizedAttendanceIds.length > 0
            ? normalizedAttendanceIds.includes(row.id)
            : true,
        ),
      payrollResets,
      includePaid,
    ).sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));

    if (typeof limit === "number") {
      rows = rows.slice(0, limit);
    }

    const projectSummaries = buildWageSummary(rows);
    const teamSummaries = buildWageTeamSummary(rows);
    const projectTeamSummaries = buildWageProjectTeamSummary(rows);
    const workerSummaries = buildWageWorkerSummary(rows, recapMode);

    return {
      from,
      to,
      recapMode,
      rows,
      projectSummaries,
      teamSummaries,
      projectTeamSummaries,
      workerSummaries,
      totalDailyWage: rows.reduce((sum, row) => sum + getAttendanceTotalWage(row), 0),
      totalOvertimePay: rows.reduce((sum, row) => sum + getAttendanceOvertimePay(row), 0),
      totalKasbon: rows.reduce((sum, row) => sum + row.kasbonAmount, 0),
      totalReimburse: rows.reduce((sum, row) => sum + row.reimburseAmount, 0),
      totalNetPay: rows.reduce((sum, row) => sum + row.netPay, 0),
    };
  }

  let rows = applyPayrollResets(
    sampleAttendance
      .filter((item) => toDateOnly(item.attendanceDate) >= from)
      .filter((item) => toDateOnly(item.attendanceDate) <= to)
      .filter((row) => (projectId ? row.projectId === projectId : true))
      .filter((row) => (teamType ? row.teamType === teamType : true))
      .filter((row) =>
        specialistTeamName
          ? (row.specialistTeamName ?? "").toLowerCase().includes(specialistTeamName)
          : true,
      )
      .filter((row) =>
        normalizedWorkerNames.length > 0
          ? normalizedWorkerNames.includes(row.workerName.trim().toLowerCase())
          : true,
      )
      .filter((row) =>
        normalizedAttendanceIds.length > 0
          ? normalizedAttendanceIds.includes(row.id)
          : true,
      ),
    samplePayrollResets,
    includePaid,
  ).sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));

  if (typeof limit === "number") {
    rows = rows.slice(0, limit);
  }

  const projectSummaries = buildWageSummary(rows);
  const teamSummaries = buildWageTeamSummary(rows);
  const projectTeamSummaries = buildWageProjectTeamSummary(rows);
  const workerSummaries = buildWageWorkerSummary(rows, recapMode);
  return {
    from,
    to,
    recapMode,
    rows,
    projectSummaries,
    teamSummaries,
    projectTeamSummaries,
    workerSummaries,
    totalDailyWage: rows.reduce((sum, row) => sum + getAttendanceTotalWage(row), 0),
    totalOvertimePay: rows.reduce((sum, row) => sum + getAttendanceOvertimePay(row), 0),
    totalKasbon: rows.reduce((sum, row) => sum + row.kasbonAmount, 0),
    totalReimburse: rows.reduce((sum, row) => sum + row.reimburseAmount, 0),
    totalNetPay: rows.reduce((sum, row) => sum + row.netPay, 0),
  };
}

export async function getAttendanceFeed(limit = 20): Promise<AttendanceRecord[]> {
  const recap = await getWageRecap({
    from: "1900-01-01",
    to: "2999-12-31",
    limit,
  });
  return recap.rows;
}

function buildDashboardDataFromCollections(input: {
  currentMonthStart: string;
  monthStart: string | null;
  projects: Project[];
  expenses: ExpenseEntry[];
  attendance: AttendanceRecord[];
  categoryOptions?: ExpenseCategoryOption[];
  recentExpenses?: ExpenseEntry[];
}): DashboardData {
  const visibleExpenses = filterVisibleExpenses(input.expenses);
  const currentMonthKey = input.currentMonthStart.slice(0, 7);
  const currentMonthExpenses = visibleExpenses.filter((item) => item.expenseDate.startsWith(currentMonthKey));
  const monthKey = input.monthStart?.slice(0, 7);
  const monthExpenses = monthKey === currentMonthKey
    ? currentMonthExpenses
    : monthKey ? visibleExpenses.filter((item) => item.expenseDate.startsWith(monthKey)) : [];
  const mergedCategoryOptions =
    input.categoryOptions && input.categoryOptions.length > 0
      ? input.categoryOptions
      : mergeExpenseCategoryOptions(visibleExpenses.map((item) => item.category));
  const projectStatusTotals = buildProjectStatusTotals(input.projects);
  const statusTotalsByKey = new Map(projectStatusTotals.map((item) => [item.status, item.total] as const));
  const recentExpenses = (input.recentExpenses ?? visibleExpenses)
    .slice()
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate))
    .slice(0, 8);

  return {
    totalProjects: input.projects.length,
    activeProjects: statusTotalsByKey.get("aktif") ?? 0,
    completedProjects: statusTotalsByKey.get("selesai") ?? 0,
    delayedProjects: statusTotalsByKey.get("tertunda") ?? 0,
    activeWorkers: buildActiveWorkerCount(input.attendance),
    totalExpense: visibleExpenses.reduce((sum, item) => sum + item.amount, 0),
    monthStart: input.monthStart ?? input.currentMonthStart,
    monthExpense: currentMonthExpenses.reduce((sum, item) => sum + item.amount, 0),
    totalKasbon: input.attendance.reduce((sum, item) => sum + item.kasbonAmount, 0),
    categoryTotals: buildCategoryTotals(visibleExpenses, mergedCategoryOptions),
    categoryTotalsByClient: buildCategoryTotalsByClient(
      visibleExpenses,
      input.projects,
      mergedCategoryOptions,
    ),
    recentExpenses,
    projectExpenseTotals: buildProjectExpenseTotals(visibleExpenses, input.projects),
    monthProjectExpenseTotals: buildProjectExpenseTotals(monthExpenses, input.projects),
    projectCountByClient: buildProjectCountByClient(input.projects),
    projectStatusTotals,
    attendanceTrend: buildAttendanceTrend(input.attendance),
    expenseTrend: buildExpenseTrend(visibleExpenses),
  };
}

type SupabaseDashboardSummary = {
  totalProjects?: number;
  activeProjects?: number;
  completedProjects?: number;
  delayedProjects?: number;
  activeWorkers?: number;
  totalExpense?: number;
  monthExpense?: number;
  totalKasbon?: number;
  categoryTotals?: Array<{ category?: string; total?: number }>;
  categoryTotalsByClient?: Array<{
    clientName?: string;
    projectCount?: number;
    totalExpense?: number;
    categoryTotals?: Array<{ category?: string; total?: number }>;
  }>;
  projectExpenseTotals?: Array<{
    projectId?: string;
    projectName?: string;
    clientName?: string;
    projectStatus?: string;
    transactionCount?: number;
    totalExpense?: number;
    latestExpenseDate?: string;
  }>;
};

const getCachedSupabaseDashboardSummary = unstable_cache(
  async (currentMonthStart: string, activeSince: string): Promise<SupabaseDashboardSummary> => {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      throw new Error("Supabase is not configured.");
    }

    const startedAt = Date.now();
    const { data, error } = await supabase.rpc("get_dashboard_summary", {
      p_month_start: currentMonthStart,
      p_active_since: activeSince,
    });
    const durationMs = Date.now() - startedAt;
    if (error) {
      console.error("[dashboard] RPC summary gagal.", {
        code: (error as { code?: string }).code,
        durationMs,
      });
      throw new Error(
        "Ringkasan dashboard belum tersedia. Terapkan migration 202610070002_dashboard_summary_rpc.sql di Supabase.",
      );
    }
    const response = (data ?? {}) as SupabaseDashboardSummary;
    console.info("[dashboard] RPC summary selesai.", {
      durationMs,
      responseBytes: Buffer.byteLength(JSON.stringify(data ?? null)),
      projectRows: response.projectExpenseTotals?.length ?? 0,
      clientRows: response.categoryTotalsByClient?.length ?? 0,
    });
    return response;
  },
  ["supabase-dashboard-summary"],
  {
    revalidate: 30,
    tags: [CACHE_TAGS.projects, CACHE_TAGS.expenses, CACHE_TAGS.attendance],
  },
);

const getCachedSupabaseDashboardMonthTotals = unstable_cache(
  async (monthStart: string): Promise<DashboardData["monthProjectExpenseTotals"]> => {
    const nextMonth = new Date(`${monthStart}T00:00:00Z`);
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const nextMonthStart = `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const { data, error } = await getAllSupabaseRowsResult(
      "project_expenses",
      "project_id, amount, category, expense_date",
      (query) => query.gte("expense_date", monthStart).lt("expense_date", nextMonthStart).order("id"),
    );
    if (!data) {
      throw new Error("Pengeluaran proyek untuk bulan yang dipilih gagal dimuat.", { cause: error });
    }

    return buildProjectExpenseTotals(filterVisibleExpenses(data.map((row) => mapExpense(row))), []);
  },
  ["supabase-dashboard-month-totals"],
  {
    revalidate: 30,
    tags: [CACHE_TAGS.projects, CACHE_TAGS.expenses],
  },
);

function mapSupabaseDashboardSummary(
  summary: SupabaseDashboardSummary,
  monthStart: string,
  monthTotals: DashboardData["monthProjectExpenseTotals"],
): DashboardData {
  const asNumber = (value: unknown) => {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const categoryOptions = mergeExpenseCategoryOptions(
    (summary.categoryTotals ?? []).map((item) => String(item.category ?? "")),
    (summary.categoryTotalsByClient ?? []).flatMap((client) =>
      (client.categoryTotals ?? []).map((item) => String(item.category ?? "")),
    ),
  );
  const totalsByCategory = new Map(
    (summary.categoryTotals ?? []).map((item) => [
      toCategorySlug(String(item.category ?? "")),
      asNumber(item.total),
    ]),
  );
  const categoryTotals: CategoryTotal[] = categoryOptions.map((item) => ({
    category: item.value,
    label: item.label,
    total: totalsByCategory.get(item.value) ?? 0,
  }));
  const categoryTotalsByClient: ClientCategoryTotal[] = (summary.categoryTotalsByClient ?? []).map(
    (client) => {
      const clientTotals = new Map(
        (client.categoryTotals ?? []).map((item) => [
          toCategorySlug(String(item.category ?? "")),
          asNumber(item.total),
        ]),
      );
      return {
        clientName: String(client.clientName ?? "Tanpa Klien"),
        projectCount: asNumber(client.projectCount),
        totalExpense: asNumber(client.totalExpense),
        categoryTotals: categoryOptions
          .map((item) => ({
            category: item.value,
            label: item.label,
            total: clientTotals.get(item.value) ?? 0,
          }))
          .filter((item) => item.total !== 0),
      };
    },
  );
  const projectExpenseTotals: DashboardData["projectExpenseTotals"] = (
    summary.projectExpenseTotals ?? []
  ).map((item) => ({
    projectId: String(item.projectId ?? ""),
    projectName: String(item.projectName ?? "Project"),
    clientName: String(item.clientName ?? "Tanpa Klien"),
    projectStatus: PROJECT_STATUSES.some((status) => status.value === item.projectStatus)
      ? (item.projectStatus as DashboardData["projectExpenseTotals"][number]["projectStatus"])
      : "aktif",
    transactionCount: asNumber(item.transactionCount),
    totalExpense: asNumber(item.totalExpense),
    latestExpenseDate: String(item.latestExpenseDate ?? "").slice(0, 10),
  }));
  const projectDetails = new Map(projectExpenseTotals.map((item) => [item.projectId, item]));
  const monthProjectExpenseTotals = monthTotals.map((row) => {
    const project = projectDetails.get(row.projectId);
    return project
      ? { ...row, projectName: project.projectName, clientName: project.clientName, projectStatus: project.projectStatus }
      : row;
  });
  const statusTotals = new Map<string, number>([
    ["aktif", asNumber(summary.activeProjects)],
    ["selesai", asNumber(summary.completedProjects)],
    ["tertunda", asNumber(summary.delayedProjects)],
  ]);

  return {
    totalProjects: asNumber(summary.totalProjects),
    activeProjects: asNumber(summary.activeProjects),
    completedProjects: asNumber(summary.completedProjects),
    delayedProjects: asNumber(summary.delayedProjects),
    activeWorkers: asNumber(summary.activeWorkers),
    totalExpense: asNumber(summary.totalExpense),
    monthStart,
    monthExpense: asNumber(summary.monthExpense),
    totalKasbon: asNumber(summary.totalKasbon),
    categoryTotals,
    categoryTotalsByClient,
    recentExpenses: [],
    projectExpenseTotals,
    monthProjectExpenseTotals,
    projectCountByClient: [],
    projectStatusTotals: PROJECT_STATUSES.map((item) => ({
      status: item.value,
      label: item.label,
      total: statusTotals.get(item.value) ?? 0,
    })),
    attendanceTrend: [],
    expenseTrend: [],
  };
}

export async function getDashboardData(requestedMonth?: string | null): Promise<DashboardData> {
  const now = new Date();
  const currentMonthStart = getMonthStartJakartaDate(now);
  const validMonth = requestedMonth?.length === 7 && /^(19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(requestedMonth);
  const monthStart = requestedMonth === null ? null : validMonth ? `${requestedMonth}-01` : currentMonthStart;

  if (activeDataSource === "excel") {
    const db = readExcelDatabase();
    const projectMap = Object.fromEntries(db.projects.map((project) => [project.id, project.name]));
    const expenses = db.project_expenses.map((row) => mapExpense(row, projectMap[row.project_id]));
    const attendance = db.attendance_records.map((row) => mapAttendance(row));
    const projects = db.projects.map((row) => mapProject(row));

    return buildDashboardDataFromCollections({
      currentMonthStart,
      monthStart,
      projects,
      expenses,
      attendance,
      categoryOptions: mergeExpenseCategoryOptions(db.project_expenses.map((row) => row.category)),
    });
  }

  if (activeDataSource === "supabase") {
    const activeSince = new Date(now);
    activeSince.setDate(activeSince.getDate() - 29);
    const [summary, monthTotals] = await Promise.all([
      getCachedSupabaseDashboardSummary(currentMonthStart, activeSince.toISOString().slice(0, 10)),
      monthStart ? getCachedSupabaseDashboardMonthTotals(monthStart) : [],
    ]);
    return mapSupabaseDashboardSummary(summary, monthStart ?? currentMonthStart, monthTotals);
  }

  if (activeDataSource === "firebase") {
    const [projectRows, expenseRows, attendanceRows] = await Promise.all([
      getFirebaseCollectionRows("projects"),
      getFirebaseCollectionRows("project_expenses"),
      getFirebaseCollectionRows("attendance_records"),
    ]);

    const projectNameMap = Object.fromEntries(
      projectRows.map((row) => [String(row.id ?? ""), String(row.name ?? "Project")]),
    );
    const expenses = expenseRows.map((row) => mapExpense(row, projectNameMap[String(row.project_id ?? "")]));
    const attendance = attendanceRows.map((row) => mapAttendance(row));
    const projects = projectRows.map((row) => mapProject(row));

    return buildDashboardDataFromCollections({
      currentMonthStart,
      monthStart,
      projects,
      expenses,
      attendance,
      categoryOptions: mergeExpenseCategoryOptions(expenseRows.map((row) => String(row.category ?? ""))),
    });
  }

  return buildDashboardDataFromCollections({
    currentMonthStart,
    monthStart,
    projects: sampleProjects,
    expenses: sampleExpenses,
    attendance: sampleAttendance,
    categoryOptions: mergeExpenseCategoryOptions(sampleExpenses.map((item) => item.category)),
  });
}

export const getSystemUpdates = cache(
  async function getSystemUpdatesInner(): Promise<SystemUpdate[]> {
    if (activeDataSource !== "supabase") {
      return [];
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) return [];

    const { data, error } = await supabase
      .from("system_updates")
      .select("*")
      .order("release_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[getSystemUpdates] memuat pembaruan gagal:", error.message);
      // Fallback jika tabel belum ada atau RLS memblokir akses
      // Ini memastikan dropdown notifikasi tetap berfungsi meski DB belum dikonfigurasi
      return [
        {
          id: "sys-upd-fallback-4",
          type: "update",
          version: "v1.4.0",
          features: [
            "Mode Continue pada Input Biaya: input banyak entry berurutan, simpan sekaligus ke database.",
            "Tombol Hapus per baris di modal Cari Rincian biaya.",
            "Perbaikan logika Info Sistem agar fallback hanya aktif saat error, bukan saat data kosong.",
            "Edit bulan/tahun massal (Bulk Edit Month/Year) pada modal Cari Rincian.",
            "Debounce 500ms pada semua input pencarian untuk performa optimal.",
          ],
          releaseDate: "2026-04-20",
          createdAt: "2026-04-20T06:00:00.000Z",
        },
        {
          id: "sys-upd-fallback-3",
          type: "update",
          version: "v1.3.0",
          features: [
            "Memperbaiki Z-Index Dropdown Notifikasi agar tampil paling depan.",
            "Menambahkan fitur Sembunyikan/Tampilkan Sidebar Dinamis (Tombol Panah).",
            "Suntikan data update otomatis (AI fallback) pada level server.",
          ],
          releaseDate: "2026-04-17",
          createdAt: "2026-04-17T06:00:00.000Z",
        },
        {
          id: "sys-upd-fallback-2",
          type: "update",
          version: "v1.2.0",
          features: [
            "Fitur Dropdown Notifikasi ala Media Sosial mendarat.",
            "Perapihan estetika halaman dan arsitektur database Supabase.",
          ],
          releaseDate: "2026-04-16",
          createdAt: "2026-04-16T06:00:00.000Z",
        },
        {
          id: "sys-upd-fallback-1",
          type: "update",
          version: "v1.0.0",
          features: [
            "Rilis pertama Admin Web Rekap Proyek.",
            "Fitur manajemen biaya, absensi, roles & permission.",
            "Login, register, dan sistem autentikasi berbasis session.",
          ],
          releaseDate: "2026-04-02",
          createdAt: "2026-04-02T00:00:00.000Z",
        },
      ];
    }

    if (!data || data.length === 0) {
      // Tabel ada tapi belum diisi — kembalikan array kosong (jangan fallback)
      return [];
    }

    return data.map((row) => ({
      id: row.id,
      type: row.type || "update",
      version: row.version,
      features: row.features,
      releaseDate: row.release_date,
      createdAt: row.created_at,
    }));
  }
);
