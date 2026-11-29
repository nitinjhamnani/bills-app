"use client";

import { CashbackStatementReport } from "@/components/reports/CashbackStatementReport";

export default function PaytrixCashbackStatementPage() {
  return (
    <CashbackStatementReport
      backHref="/paytrix/reports"
      path="/api/v1/paytrix/reports/cashback-statement"
      showOwner
    />
  );
}
