"use client";

import { useMemo, useState } from "react";
import { PROJECT_STATUS_STYLE } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import type { DashboardData } from "@/lib/types";

type DashboardProjectExpenseListProps = {
  monthLabel: string;
  monthRows: DashboardData["monthProjectExpenseTotals"];
  allTimeRows: DashboardData["projectExpenseTotals"];
};

const PAGE_SIZE = 8;
const ALL_CLIENTS_VALUE = "__all_clients__";

function resolveClientName(value: string | null | undefined) {
  return value?.trim() || "Tanpa Klien";
}

function resolveClientKey(value: string | null | undefined) {
  return resolveClientName(value).toLowerCase().replace(/\s+/g, " ");
}

export function DashboardProjectExpenseList({ monthLabel, monthRows, allTimeRows }: DashboardProjectExpenseListProps) {
  const [allTime, setAllTime] = useState(false);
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

  return (
    <section className="soft-card dashboard-project-panel p-4 sm:p-5 xl:p-6" aria-labelledby="dashboard-project-expense-title">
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
        <div className="dashboard-project-filter">
          <label htmlFor="dashboard-project-period">Periode</label>
          <select
            id="dashboard-project-period"
            value={allTime ? "all" : "month"}
            onChange={(event) => {
              setAllTime(event.target.value === "all");
              setActivePage(0);
            }}
          >
            <option value="month">Bulan ini</option>
            <option value="all">Semua waktu</option>
          </select>
        </div>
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
