"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState, useTransition } from "react";
import { PROJECT_STATUS_STYLE } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

type DashboardProjectExpenseListProps = {
  allTime: boolean;
  monthLabel: string;
  monthStart: string;
  monthRows: DashboardData["monthProjectExpenseTotals"];
  allTimeRows: DashboardData["projectExpenseTotals"];
};

const PAGE_SIZE = 8;
const ALL_CLIENTS_VALUE = "__all_clients__";
const PERIOD_FORM_ID = "dashboard-project-period-form";
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

function resolveClientName(value: string | null | undefined) {
  return value?.trim() || "Tanpa Klien";
}

function resolveClientKey(value: string | null | undefined) {
  return resolveClientName(value).toLowerCase().replace(/\s+/g, " ");
}

export function DashboardProjectExpenseList({
  allTime, monthLabel, monthStart, monthRows, allTimeRows,
}: DashboardProjectExpenseListProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selectedClient, setSelectedClient] = useState(ALL_CLIENTS_VALUE);
  const [activePage, setActivePage] = useState(0);
  const rows = useMemo(
    () => (allTime ? allTimeRows : monthRows).filter((item) => item.totalExpense > 0),
    [allTime, allTimeRows, monthRows],
  );

  const clientOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const item of rows) {
      const clientKey = resolveClientKey(item.clientName);
      if (!options.has(clientKey)) {
        options.set(clientKey, resolveClientName(item.clientName));
      }
    }
    return Array.from(options, ([key, label]) => ({ key, label })).sort((a, b) =>
      a.label.localeCompare(b.label, "id-ID"),
    );
  }, [rows]);

  const effectiveSelectedClient = clientOptions.some((option) => option.key === selectedClient)
    ? selectedClient
    : ALL_CLIENTS_VALUE;
  const visibleRows = useMemo(
    () =>
      rows
        .filter(
          (item) =>
            effectiveSelectedClient === ALL_CLIENTS_VALUE ||
            resolveClientKey(item.clientName) === effectiveSelectedClient,
        )
        .sort(
          (a, b) =>
            b.totalExpense - a.totalExpense || a.projectName.localeCompare(b.projectName, "id-ID"),
        ),
    [effectiveSelectedClient, rows],
  );
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const safeActivePage = Math.min(activePage, pageCount - 1);
  const pageRows = visibleRows.slice(safeActivePage * PAGE_SIZE, (safeActivePage + 1) * PAGE_SIZE);
  const totalExpense = visibleRows.reduce((sum, item) => sum + item.totalExpense, 0);

  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams({ month: String(form.get("month")) });
    const year = form.get("year");
    if (typeof year === "string") params.set("year", year);

    setActivePage(0);
    startTransition(() => router.push(`/?${params}`, { scroll: false }));
  }

  return (
    <section
      className="soft-card dashboard-project-panel p-4 sm:p-5 xl:p-6"
      aria-labelledby="dashboard-project-expense-title"
      aria-busy={pending}
    >
      <div className="dashboard-project-panel__header">
        <div>
          <h2 id="dashboard-project-expense-title" className="section-title">
            {allTime ? "Pengeluaran per proyek" : "Pengeluaran bulanan per proyek"}
          </h2>
          <p className="section-description">{allTime ? "Semua waktu" : monthLabel}</p>
        </div>
        <div className="dashboard-project-panel__total">
          <span>Total pengeluaran</span>
          <strong aria-live="polite">{formatCurrency(totalExpense)}</strong>
        </div>
      </div>

      <div className="dashboard-project-toolbar mt-4">
        <DashboardProjectPeriodForm
          key={allTime ? "all" : monthStart}
          monthStart={monthStart}
          allTime={allTime}
          onSubmit={applyPeriod}
        />
        <button className="button-primary min-h-11" type="submit" form={PERIOD_FORM_ID} disabled={pending}>
          {pending ? "Memuat…" : "Terapkan"}
        </button>
        <div className="dashboard-project-filter">
          <label htmlFor="dashboard-project-client-filter">Klien</label>
          <select
            id="dashboard-project-client-filter"
            value={effectiveSelectedClient}
            onChange={(event) => {
              setSelectedClient(event.target.value);
              setActivePage(0);
            }}
          >
            <option value={ALL_CLIENTS_VALUE}>Semua klien</option>
            {clientOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visibleRows.length > 0 ? (
        <>
          <ul className="dashboard-project-list" role="list" aria-live="polite">
            {pageRows.map((item) => (
              <li className="dashboard-project-row" key={item.projectId || item.projectName}>
                <div className="dashboard-project-row__heading">
                  <h3>{item.projectName}</h3>
                  <strong>{formatCurrency(item.totalExpense)}</strong>
                </div>
                <div className="dashboard-project-row__meta">
                  <span>{resolveClientName(item.clientName)}</span>
                  <span className={`dashboard-project-status ${PROJECT_STATUS_STYLE[item.projectStatus]}`}>
                    {item.projectStatus.charAt(0).toUpperCase() + item.projectStatus.slice(1)}
                  </span>
                  <span>{item.transactionCount.toLocaleString("id-ID")} transaksi</span>
                  {item.latestExpenseDate ? <span>{formatDate(item.latestExpenseDate)}</span> : null}
                </div>
              </li>
            ))}
          </ul>

          {pageCount > 1 ? (
            <nav className="dashboard-project-pagination" aria-label="Halaman daftar proyek">
              <p>
                {safeActivePage * PAGE_SIZE + 1}–{Math.min((safeActivePage + 1) * PAGE_SIZE, visibleRows.length)}
                {" "}dari {visibleRows.length.toLocaleString("id-ID")}
              </p>
              <div>
                <button
                  type="button"
                  className="button-ghost button-sm"
                  disabled={safeActivePage === 0}
                  onClick={() => setActivePage((page) => Math.max(0, page - 1))}
                >
                  Sebelumnya
                </button>
                <span aria-live="polite">{safeActivePage + 1} / {pageCount}</span>
                <button
                  type="button"
                  className="button-ghost button-sm"
                  disabled={safeActivePage >= pageCount - 1}
                  onClick={() => setActivePage((page) => Math.min(pageCount - 1, page + 1))}
                >
                  Berikutnya
                </button>
              </div>
            </nav>
          ) : null}
        </>
      ) : (
        <div className="empty-state mt-4" role="status">
          {allTime ? "Belum ada data pengeluaran proyek." : `Belum ada pengeluaran proyek pada ${monthLabel}.`}
        </div>
      )}
    </section>
  );
}

function DashboardProjectPeriodForm({
  monthStart, allTime, onSubmit,
}: {
  monthStart: string;
  allTime: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [month, setMonth] = useState(allTime ? "all" : monthStart.slice(5, 7));

  return (
    <form id={PERIOD_FORM_ID} action="/" method="get" className="dashboard-project-period-form" onSubmit={onSubmit}>
      <div className="dashboard-project-filter">
        <label htmlFor="dashboard-project-period">Bulan</label>
        <select id="dashboard-project-period" name="month" value={month} onChange={(event) => setMonth(event.target.value)}>
          {MONTH_NAMES.map((name, index) => (
            <option key={name} value={String(index + 1).padStart(2, "0")}>{name}</option>
          ))}
          <option value="all">Semua waktu</option>
        </select>
      </div>
      <div className="dashboard-project-filter">
        <label htmlFor="dashboard-project-year">Tahun</label>
        <input
          id="dashboard-project-year"
          name="year"
          type="number"
          inputMode="numeric"
          min={1900}
          max={9999}
          step={1}
          defaultValue={monthStart.slice(0, 4)}
          disabled={month === "all"}
          required
        />
      </div>
    </form>
  );
}
