import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDashboardData } from "@/lib/data";
import { readExcelDatabase } from "@/lib/excel-db";

vi.mock("@/lib/storage", () => ({ activeDataSource: "excel" }));
vi.mock("@/lib/excel-db", () => ({ readExcelDatabase: vi.fn() }));

type ExcelDatabase = ReturnType<typeof readExcelDatabase>;

function expense(id: string, projectId: string, date: string, amount: number): ExcelDatabase["project_expenses"][number] {
  return {
    id,
    project_id: projectId,
    category: "material",
    specialist_type: null,
    requester_name: null,
    description: null,
    recipient_name: null,
    quantity: 1,
    unit_label: null,
    usage_info: null,
    unit_price: amount,
    amount,
    expense_date: date,
    created_at: date,
  };
}

beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-30T17:00:00Z"));
  vi.mocked(readExcelDatabase).mockReturnValue({
    projects: ["A", "B", "C"].map((id) => ({
      id,
      name: `Proyek ${id}`,
      client_name: `Klien ${id}`,
      code: null,
      start_date: null,
      status: "aktif",
      created_at: "2026-01-01",
    })),
    project_expenses: [
      expense("1", "A", "2026-11-30", 90_000),
      expense("2", "A", "2026-12-01", 12_345),
      expense("3", "A", "2026-12-31", 6_789),
      expense("4", "A", "2027-01-01", 60_000),
      expense("5", "B", "2026-11-30", 20_000),
      { ...expense("6", "A", "2026-12-05", 50_000), category: "perawatan" },
    ],
    attendance_records: [],
    payroll_resets: [],
  });
});

afterEach(() => vi.useRealTimers());

it("totals only the current Jakarta month's visible expenses per project", async () => {
  const dashboard = await getDashboardData();

  expect(dashboard.monthStart).toBe("2026-12-01");
  expect(dashboard.monthExpense).toBe(19_134);
  expect(dashboard.monthProjectExpenseTotals).toEqual([
    {
      projectId: "A",
      projectName: "Proyek A",
      clientName: "Klien A",
      projectStatus: "aktif",
      transactionCount: 2,
      totalExpense: 19_134,
      latestExpenseDate: "2026-12-31",
    },
  ]);
  expect(dashboard.projectExpenseTotals.map(({ projectId, totalExpense }) => ({ projectId, totalExpense }))).toEqual([
    { projectId: "A", totalExpense: 169_134 },
    { projectId: "B", totalExpense: 20_000 },
  ]);
});

it.each([
  ["2026-11", [["A", 90_000], ["B", 20_000]]],
  ["2027-01", [["A", 60_000]]],
  ["2025-11", []],
])("totals expenses for %s and keeps the current-month KPI", async (month, expected) => {
  const dashboard = await getDashboardData(month);

  expect(dashboard.monthStart).toBe(`${month}-01`);
  expect(dashboard.monthExpense).toBe(19_134);
  expect(dashboard.monthProjectExpenseTotals.map(({ projectId, totalExpense }) => [projectId, totalExpense]))
    .toEqual(expected);
});

it("falls back to the current month for an invalid selection", async () => {
  const dashboard = await getDashboardData("2026-13");

  expect(dashboard.monthStart).toBe("2026-12-01");
  expect(dashboard.monthProjectExpenseTotals.map((row) => row.totalExpense)).toEqual([19_134]);
});

it("keeps all-time project totals available without a monthly selection", async () => {
  const dashboard = await getDashboardData(null);

  expect(dashboard.monthProjectExpenseTotals).toEqual([]);
  expect(dashboard.projectExpenseTotals.map((row) => row.totalExpense)).toEqual([169_134, 20_000]);
});
