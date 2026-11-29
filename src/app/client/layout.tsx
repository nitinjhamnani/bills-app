"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  IndianRupee,
  FileText,
  GitBranch,
  MessageCircle,
  Receipt,
  Send,
  Settings,
  Users,
  BarChart3,
} from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { AppShell, type NavLink } from "@/components/AppShell";
import { ClientSupportFab } from "@/components/support/ClientSupportFab";
import { useNavCounts, type CorporateNavCounts } from "@/lib/nav-counts";
import { useSupportUnreadCount } from "@/lib/support-unread";
import { apiFetch } from "@/lib/api-client";
import type { ClientAccount, Role, UserProfile } from "@/lib/types";

const CORPORATE_NAV: Array<NavLink & { roles?: Role[] }> = [
  { href: "/client/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/client/my-payments", label: "Bill Payments", icon: Send },
  { href: "/client/managed-bills", label: "Manage Bills", icon: FileText, group: "Bills" },
  { href: "/client/my-dues", label: "Bill Dues", icon: Receipt, group: "Bills" },
  { href: "/client/wallet", label: "Wallet", icon: Wallet, group: "Management", roles: ["CORP_ADMIN"] },
  { href: "/client/branches", label: "Branches", icon: GitBranch, group: "Management", roles: ["CORP_ADMIN"] },
  { href: "/client/users", label: "Users", icon: Users, group: "Management", roles: ["CORP_ADMIN"] },
  { href: "/client/reports", label: "Reports", icon: BarChart3, group: "Management", roles: ["CORP_ADMIN"] },
  { href: "/client/earnings", label: "Cashback wallet", icon: IndianRupee, group: "Earnings", roles: ["CORP_ADMIN"] },
  { href: "/client/support", label: "Support", icon: MessageCircle, group: "Support & Settings" },
  { href: "/client/settings", label: "Settings", icon: Settings, group: "Support & Settings" },
];

function ClientShell({
  user,
  children,
}: {
  user: UserProfile;
  children: React.ReactNode;
}) {
  const unread = useSupportUnreadCount(
    user.clientId ? `/api/v1/clients/${user.clientId}/support-tickets/unread-summary` : null,
  );
  const pathname = usePathname();
  const router = useRouter();
  const [account, setAccount] = useState<ClientAccount | null>(null);
  const branchBlocked =
    user.role === "BRANCH_USER" &&
    ["/client/wallet", "/client/reports", "/client/users", "/client/branches", "/client/rules", "/client/earnings"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  const earningsBlocked =
    user.role !== "CORP_ADMIN" &&
    (pathname === "/client/earnings" || pathname.startsWith("/client/earnings/"));

  useEffect(() => {
    apiFetch<ClientAccount>("/api/v1/client/account")
      .then((next) => setAccount(next))
      .catch(() => setAccount(null));
  }, [user.userId]);

  const pending = account?.status === "PENDING";
  const navCounts = useNavCounts<CorporateNavCounts>(
    user.clientId && account && !pending ? `/api/v1/clients/${user.clientId}/nav-counts` : null,
  );
  useEffect(() => {
    const allowedWhilePending = pathname === "/client/dashboard" || pathname === "/client/onboarding/esign";
    if (pending && user.role !== "BRANCH_USER" && !allowedWhilePending) {
      router.replace("/client/dashboard");
    }
  }, [pending, pathname, router, user.role]);

  useEffect(() => {
    if (branchBlocked || earningsBlocked) router.replace("/client/dashboard");
  }, [branchBlocked, earningsBlocked, router]);

  const badgeByHref: Record<string, number | undefined> = {
    "/client/my-payments": navCounts?.billPayments,
    "/client/my-dues": navCounts?.billDues,
    "/client/wallet": navCounts?.walletTopups,
    "/client/support": unread,
  };

  const links =
    account == null || pending
      ? [{ href: "/client/dashboard", label: "Dashboard", icon: LayoutDashboard }]
      : CORPORATE_NAV;
  const nav = links
    .filter((item) => !item.roles || item.roles.includes(user.role))
    .map((item) =>
      badgeByHref[item.href] !== undefined
        ? { ...item, badge: badgeByHref[item.href] }
        : item,
    );

  return (
    <>
      <AppShell user={user} moduleLabel="Corporate" nav={nav}>
        {account?.status === "SUSPENDED" && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            This account is suspended. Paytrix has to reactivate it before you can transact.
          </div>
        )}
        {branchBlocked || earningsBlocked ? null : children}
      </AppShell>
      {!pending && <ClientSupportFab unread={unread} />}
    </>
  );
}

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard portal="CORPORATE" allowedRoles={["CORP_ADMIN", "CORP_OPERATOR", "BRANCH_USER"]}>
      {(user) => <ClientShell user={user}>{children}</ClientShell>}
    </AuthGuard>
  );
}
