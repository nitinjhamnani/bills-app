"use client";

import { getUser } from "@/lib/auth";
import { CashbackStatementReport } from "@/components/reports/CashbackStatementReport";

export default function ClientCashbackStatementPage() {
  const clientId = getUser()?.clientId ?? "";
  return (
    <CashbackStatementReport
      backHref="/client/reports"
      path={`/api/v1/clients/${clientId}/reports/cashback-statement`}
    />
  );
}
