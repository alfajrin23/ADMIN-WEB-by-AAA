import type {
  AttendanceStatus,
  CostCategory,
  ProjectStatus,
  ReimburseType,
  WorkerTeam,
} from "@/lib/constants";

export type Project = {
  id: string;
  name: string;
  code: string | null;
  clientName: string | null;
  startDate: string | null;
  contractValue?: number | null;
  status: ProjectStatus;
  createdAt: string;
};

export type ExpenseEntry = {
  id: string;
  projectId: string;
  projectName?: string;
  category: CostCategory;
  specialistType: string | null;
  requesterName: string | null;
  description: string | null;
  recipientName: string | null;
  quantity: number;
  unitLabel: string | null;
  usageInfo: string | null;
  unitPrice: number;
  amount: number;
  expenseDate: string;
  createdAt: string;
};

export type CategoryTotal = {
  category: CostCategory;
  label: string;
  total: number;
};

export type ClientCategoryTotal = {
  clientName: string;
  projectCount: number;
  totalExpense: number;
  categoryTotals: CategoryTotal[];
};

export type AttendanceRecord = {
  id: string;
  projectId: string;
  projectName?: string;
  workerName: string;
  teamType: WorkerTeam;
  specialistTeamName: string | null;
  status: AttendanceStatus;
  workDays: number;
  dailyWage: number;
  overtimeHours: number;
  overtimeWage: number;
  overtimePay: number;
  kasbonAmount: number;
  reimburseType: ReimburseType | null;
  reimburseAmount: number;
  netPay: number;
  payrollPaid: boolean;
  attendanceDate: string;
  notes: string | null;
  createdAt: string;
};

export type WageProjectSummary = {
  projectId: string;
  projectName: string;
  totalDailyWage: number;
  totalKasbon: number;
  totalNetPay: number;
  workerCount: number;
};

export type WageTeamSummary = {
  key: string;
  label: string;
  totalDailyWage: number;
  totalKasbon: number;
  totalNetPay: number;
  workerCount: number;
};

export type WageProjectTeamSummary = {
  key: string;
  projectId: string;
  projectName: string;
  teamType: WorkerTeam;
  specialistTeamName: string | null;
  label: string;
  totalDailyWage: number;
  totalKasbon: number;
  totalNetPay: number;
  workerCount: number;
  latestAttendanceDate: string;
};

export type WageWorkerSummary = {
  key: string;
  workerName: string;
  projectId: string | null;
  projectName: string | null;
  workDays: number;
  totalDailyWage: number;
  totalKasbon: number;
  totalNetPay: number;
  totalNetPayUnpaid: number;
  latestAttendanceDate: string;
  payrollPaid: boolean;
};

export type WageRecap = {
  from: string;
  to: string;
  recapMode: "gabung" | "per_project";
  rows: AttendanceRecord[];
  projectSummaries: WageProjectSummary[];
  teamSummaries: WageTeamSummary[];
  projectTeamSummaries: WageProjectTeamSummary[];
  workerSummaries: WageWorkerSummary[];
  totalDailyWage: number;
  totalOvertimePay: number;
  totalKasbon: number;
  totalReimburse: number;
  totalNetPay: number;
};

export type ProjectDetail = {
  project: Project;
  expenses: ExpenseEntry[];
  categoryTotals: CategoryTotal[];
};

export type ProjectExpenseSearchResult = {
  expenseId: string;
  projectId: string;
  projectName: string;
  clientName?: string | null;
  expenseDate: string;
  requesterName: string | null;
  description: string | null;
  usageInfo: string | null;
  recipientName: string | null;
  category: CostCategory;
  amount: number;
};

export type ProjectExpenseSearchPage = {
  results: ProjectExpenseSearchResult[];
  totalCount: number;
  totalProjects: number;
  totalAmount: number;
  page: number;
  pageSize: number;
};

type DashboardProjectExpenseTotal = {
  projectId: string;
  projectName: string;
  clientName: string;
  projectStatus: ProjectStatus;
  transactionCount: number;
  totalExpense: number;
  latestExpenseDate: string;
};

export type DashboardData = {
  totalProjects: number;
  activeProjects: number;
  completedProjects: number;
  delayedProjects: number;
  activeWorkers: number;
  totalExpense: number;
  monthStart: string;
  monthExpense: number;
  totalKasbon: number;
  categoryTotals: CategoryTotal[];
  categoryTotalsByClient: ClientCategoryTotal[];
  recentExpenses: ExpenseEntry[];
  projectExpenseTotals: DashboardProjectExpenseTotal[];
  monthProjectExpenseTotals: DashboardProjectExpenseTotal[];
  projectCountByClient: Array<{
    clientName: string;
    count: number;
  }>;
  projectStatusTotals: Array<{
    status: ProjectStatus;
    label: string;
    total: number;
  }>;
  attendanceTrend: Array<{
    date: string;
    label: string;
    total: number;
    hadir: number;
    izin: number;
    sakit: number;
    alpa: number;
  }>;
  expenseTrend: Array<{
    key: string;
    label: string;
    totalExpense: number;
    transactionCount: number;
  }>;
};

export type SystemUpdate = {
  id: string;
  type: "update" | "announcement";
  version: string;
  features: string[];
  releaseDate: string;
  createdAt: string;
};
