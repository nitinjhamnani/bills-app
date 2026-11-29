"use client";

import { useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import {
  CashbackWalletView,
  type CashbackWallet,
} from "@/components/cashback/CashbackWalletView";

export default function CorporateCashbackWalletPage() {
  const toast = useToast();
  const clientId = getUser()?.clientId;
  const [wallet, setWallet] = useState<CashbackWallet | null>(null);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (!clientId) return;
    apiFetch<CashbackWallet>(`/api/v1/clients/${clientId}/cashback-wallet`)
      .then(setWallet)
      .catch((err) => toast.error(err instanceof ApiError ? err.message : "Failed to load the cashback wallet"));
    // toast identity changes every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId]);

  async function redeem(amount: string, requestType: "ADD_TO_WALLET" | "BANK_SETTLEMENT") {
    if (!clientId) return;
    setRequesting(true);
    try {
      const next = await apiFetch<CashbackWallet>(`/api/v1/clients/${clientId}/cashback-wallet/redeem`, {
        method: "POST",
        body: JSON.stringify({ amount, requestType }),
      });
      setWallet(next);
      toast.success("Request sent. The amount is held until Paytrix approves it.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not send the request");
      throw err;
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title="Cashback wallet"
        description="Cashback this company has earned. Redeem part or all of the available balance."
      />
      {wallet ? (
        <CashbackWalletView
          wallet={wallet}
          allowRequest
          allowWalletTransfer
          requesting={requesting}
          onRedeem={redeem}
          tabs
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      )}
    </div>
  );
}
