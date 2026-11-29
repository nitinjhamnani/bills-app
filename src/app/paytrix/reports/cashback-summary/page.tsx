"use client";

import { useEffect, useState } from "react";
import { IndianRupee } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getUser } from "@/lib/auth";
import { useToast } from "@/components/ui/Toast";
import { ReportTable, type ReportColumn } from "@/components/reports/ReportTable";
import { DateRangeFilter, reportPeriodDescription, useReportRange } from "@/components/reports/DateRangeFilter";
import { ReportPageHeader } from "@/components/reports/ReportPageHeader";
import { formatInr } from "@/lib/report-format";

interface CashbackSummaryRow {
  ownerKey: string;
  ownerType: string;
  ownerName: string;
  linked: boolean;
  earnedInPeriod: number;
  redeemedInPeriod: number;
  pendingNow: number;
  availableNow: number;
}

function who(row: CashbackSummaryRow) {
  return row.ownerType === "AGENT" ? "Salesperson" : "Corporate";
}

const columns: ReportColumn<CashbackSummaryRow>[] = [
  { key: "name", label: "Who", render: (row) => row.ownerName, exportValue: (row) => row.ownerName },
  {
    key: "type",
    label: "Type",
    render: (row) => (
      <span>
        {who(row)}
        {!row.linked && <span className="mt-0.5 block text-[11px] text-amber-700">Not linked</span>}
      </span>
    ),
    exportValue: (row) => (row.linked ? who(row) : `${who(row)} · not linked`),
  },
  {
    key: "earned",
    label: "Earned in period",
    sortType: "number",
    render: (row) => formatInr(row.earnedInPeriod),
    exportValue: (row) => row.earnedInPeriod,
  },
  {
    key: "redeemed",
    label: "Redeemed in period",
    sortType: "number",
    render: (row) => formatInr(row.redeemedInPeriod),
    exportValue: (row) => row.redeemedInPeriod,
  },
  {
    key: "pending",
    label: "Pending now",
    sortType: "number",
    render: (row) => formatInr(row.pendingNow),
    exportValue: (row) => row.pendingNow,
  },
  {
    key: "available",
    label: "Available now",
    sortType: "number",
    render: (row) => formatInr(row.availableNow),
    exportValue: (row) => row.availableNow,
  },
];

export default function CashbackSummaryReportPage() {
  const toast = useToast();
  const range = useReportRange();
  const [rows, setRows] = useState<CashbackSummaryRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!range.generated) return;
    let cancelled = false;
    setLoading(true);
    apiFetch<CashbackSummaryRow[]>(
      `/api/v1/paytrix/reports/cashback-summary?from=${range.applied.from}&to=${range.applied.to}`,
    )
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((err) => {
        if (!cancelled) toast.error(err instanceof ApiError ? err.message : "Failed to load the cashback report");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.generated, range.applied.from, range.applied.to]);

  const visible = range.generated ? rows : [];

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <ReportPageHeader
        backHref="/paytrix/reports"
        title="Cashback by wallet"
        description={
          range.generated
            ? `${reportPeriodDescription(range, "")} Pending and available are the balances right now.`
            : "Choose dates to see what each wallet earned and redeemed. Pending and available are current."
        }
        actions={<DateRangeFilter range={range} running={loading} />}
      />
      <ReportTable
        title="Cashback by wallet"
        loading={loading}
        rows={visible}
        columns={columns}
        exportFilename={`cashback-by-wallet-${range.applied.from}-to-${range.applied.to}`}
        exportMeta={{
          generatedFor: getUser()?.displayName ?? "Paytrix",
          dateRange: `${range.applied.from} to ${range.applied.to}`,
        }}
        summary={
          range.generated
            ? [
                { label: "Wallets", value: String(visible.length) },
                {
                  label: "Earned in period",
                  value: formatInr(visible.reduce((sum, row) => sum + row.earnedInPeriod, 0)),
                  tone: "success",
                },
                {
                  label: "Available now",
                  value: formatInr(visible.reduce((sum, row) => sum + row.availableNow, 0)),
                  tone: "accent",
                },
              ]
            : undefined
        }
        emptyIcon={IndianRupee}
        emptyTitle={!range.generated ? "Nothing to show yet" : "No cashback wallets"}
        emptyDescription={
          !range.generated
            ? "Use Choose dates at the top to pick a period."
            : "A wallet appears when a corporate pays a bill that has a cashback rule."
        }
        rowKey={(row) => row.ownerKey}
      />
    </div>
  );
}
