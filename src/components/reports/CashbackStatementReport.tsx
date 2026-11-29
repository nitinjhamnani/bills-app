"use client";

import { useEffect, useState } from "react";
import { IndianRupee } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getUser } from "@/lib/auth";
import { useToast } from "@/components/ui/Toast";
import { SelectField } from "@/components/ui/Field";
import { ReportTable, type ReportColumn } from "@/components/reports/ReportTable";
import { DateRangeFilter, reportPeriodDescription, useReportRange } from "@/components/reports/DateRangeFilter";
import { ReportPageHeader } from "@/components/reports/ReportPageHeader";
import { formatInr, formatIstDateTime } from "@/lib/report-format";
import { cn } from "@/lib/cn";

export interface CashbackStatementLine {
  at: string;
  entry: "CREDIT" | "DEBIT";
  ownerType: string;
  ownerName: string;
  detail: string;
  credit: number | null;
  debit: number | null;
  balance: number;
}

export interface CashbackOwnerOption {
  key: string;
  ownerType: string;
  ownerName: string;
}

interface CashbackStatement {
  openingBalance: number;
  earned: number;
  redeemed: number;
  closingBalance: number;
  lines: CashbackStatementLine[];
  owners: CashbackOwnerOption[];
}

function ownerLabel(owner: CashbackOwnerOption) {
  const role = owner.ownerType === "AGENT" ? "Salesperson" : "Corporate";
  return `${owner.ownerName} · ${role}`;
}

export function CashbackStatementReport({
  backHref,
  path,
  showOwner = false,
}: {
  backHref: string;
  path: string;
  showOwner?: boolean;
}) {
  const toast = useToast();
  const range = useReportRange();
  const [owners, setOwners] = useState<CashbackOwnerOption[]>([]);
  const [draftOwner, setDraftOwner] = useState("ALL");
  const [appliedOwner, setAppliedOwner] = useState("ALL");
  const [statement, setStatement] = useState<CashbackStatement | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!showOwner) return;
    apiFetch<CashbackStatement>(path)
      .then((data) => setOwners(data.owners ?? []))
      .catch(() => setOwners([]));
  }, [path, showOwner]);

  useEffect(() => {
    if (!range.generated) return;
    const params = new URLSearchParams({ from: range.applied.from, to: range.applied.to });
    if (showOwner && appliedOwner !== "ALL") params.set("owner", appliedOwner);
    let cancelled = false;
    setLoading(true);
    apiFetch<CashbackStatement>(`${path}?${params.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setStatement(data);
        if (showOwner && data.owners?.length) setOwners(data.owners);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err instanceof ApiError ? err.message : "Failed to load the cashback statement");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.generated, range.applied.from, range.applied.to, appliedOwner, path, showOwner]);

  const columns: ReportColumn<CashbackStatementLine>[] = [
    ...(showOwner
      ? [{
          key: "owner",
          label: "Who",
          render: (row: CashbackStatementLine) => row.ownerName || "—",
          exportValue: (row: CashbackStatementLine) => row.ownerName || "",
        }]
      : []),
    {
      key: "when",
      label: "When",
      sortType: "date",
      render: (row) => formatIstDateTime(row.at),
      exportValue: (row) => formatIstDateTime(row.at),
    },
    {
      key: "entry",
      label: "Entry",
      render: (row) => (
        <span className={cn("font-medium", row.entry === "CREDIT" ? "text-emerald-600" : "text-red-600")}>
          {row.entry === "CREDIT" ? "Credit" : "Debit"}
        </span>
      ),
      exportValue: (row) => (row.entry === "CREDIT" ? "Credit" : "Debit"),
    },
    { key: "detail", label: "Detail", render: (row) => row.detail || "—", exportValue: (row) => row.detail || "" },
    {
      key: "credit",
      label: "Credit",
      sortType: "number",
      render: (row) => (row.credit == null ? "—" : formatInr(row.credit)),
      exportValue: (row) => row.credit ?? "",
    },
    {
      key: "debit",
      label: "Debit",
      sortType: "number",
      render: (row) => (row.debit == null ? "—" : formatInr(row.debit)),
      exportValue: (row) => row.debit ?? "",
    },
    {
      key: "balance",
      label: "Balance",
      sortType: "number",
      render: (row) => formatInr(row.balance),
      exportValue: (row) => row.balance,
    },
  ];

  const selectedOwner = owners.find((owner) => owner.key === appliedOwner);
  const who = !showOwner || appliedOwner === "ALL"
    ? "All wallets"
    : selectedOwner ? ownerLabel(selectedOwner) : "One wallet";

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <ReportPageHeader
        backHref={backHref}
        title="Cashback statement"
        description={
          range.generated
            ? `${reportPeriodDescription(range, "")}${showOwner ? ` ${who}.` : ""}`
            : "Choose dates to see opening, closing, and every cashback movement."
        }
        actions={
          <DateRangeFilter
            range={range}
            running={loading}
            appliedSummary={showOwner && range.generated ? who : undefined}
            onGenerate={() => setAppliedOwner(draftOwner)}
            onCancel={() => setDraftOwner(appliedOwner)}
            extras={
              showOwner ? (
                <SelectField label="Wallet" value={draftOwner} onChange={(event) => setDraftOwner(event.target.value)}>
                  <option value="ALL">All wallets</option>
                  {owners.map((owner) => (
                    <option key={owner.key} value={owner.key}>{ownerLabel(owner)}</option>
                  ))}
                </SelectField>
              ) : undefined
            }
          />
        }
      />
      <ReportTable
        title="Cashback statement"
        loading={loading}
        rows={range.generated ? (statement?.lines ?? []) : []}
        columns={columns}
        exportFilename={`cashback-statement-${range.applied.from}-to-${range.applied.to}`}
        exportMeta={{
          generatedFor: getUser()?.displayName ?? "Paytrix",
          dateRange: `${range.applied.from} to ${range.applied.to}`,
          extraRows: showOwner ? [["Wallet", who]] : undefined,
        }}
        summary={
          range.generated && statement
            ? [
                { label: "Opening balance", value: formatInr(statement.openingBalance) },
                { label: "Earned", value: formatInr(statement.earned), tone: "success" },
                { label: "Redeemed", value: formatInr(statement.redeemed), tone: "danger" },
                { label: "Closing balance", value: formatInr(statement.closingBalance), tone: "accent" },
              ]
            : undefined
        }
        emptyIcon={IndianRupee}
        emptyTitle={!range.generated ? "Nothing to show yet" : "No cashback in these dates"}
        emptyDescription={!range.generated ? "Use Choose dates at the top to pick a period." : "Try a wider date range."}
        rowKey={(row, index) => `${row.at}-${row.entry}-${index}`}
      />
    </div>
  );
}
