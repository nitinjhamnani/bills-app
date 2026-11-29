"use client";

import { CashbackStatementReport } from "@/components/reports/CashbackStatementReport";

export default function SalesCashbackStatementPage() {
  return (
    <CashbackStatementReport
      backHref="/paytrix/sales/reports"
      path="/api/v1/paytrix/sales/cashback-statement"
    />
  );
}
