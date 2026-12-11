import { afterEach, expect, it, vi } from "vitest";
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

afterEach(() => vi.useRealTimers());

it("totals only the current Jakarta month's visible expenses per project", async () => {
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
