"use client";

import { useEffect, useState } from "react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCardSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import {
  CashbackWalletView,
  type CashbackWallet,
} from "@/components/cashback/CashbackWalletView";

export default function SalesCashbackWalletPage() {
  const toast = useToast();
  const [wallet, setWallet] = useState<CashbackWallet | null>(null);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    apiFetch<CashbackWallet>("/api/v1/paytrix/sales/cashback-wallet")
      .then(setWallet)
      .catch((err) => toast.error(err instanceof ApiError ? err.message : "Failed to load the cashback wallet"));
    // toast identity changes every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function redeem(amount: string) {
    setRequesting(true);
    try {
      const next = await apiFetch<CashbackWallet>("/api/v1/paytrix/sales/cashback-wallet/redeem", {
        method: "POST",
        body: JSON.stringify({ amount }),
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
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Cashback wallet"
        description="Your cashback from the corporates you handle. You can ask Paytrix to settle it outside the app."
      />
      {wallet ? (
        <CashbackWalletView
          wallet={wallet}
          allowRequest
          allowWalletTransfer={false}
          requesting={requesting}
          onRedeem={(amount) => redeem(amount)}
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
