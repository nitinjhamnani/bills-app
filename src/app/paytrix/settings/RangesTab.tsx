"use client";

import { useCallback, useEffect, useState } from "react";
import { Hash, Plus } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/api-client";
import { getUser } from "@/lib/auth";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/Button";
import { CardHeader, ListCard } from "@/components/ui/Card";
import { Checkbox, Field, SearchableSelect } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Table, TBody, TD, THead, TR } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import { type CommissionRange } from "../vendor-rules/format";

function money(amount: number) {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const ALL = "all";

const CATEGORY_OPTIONS = [
  { value: ALL, label: "All categories" },
  { value: "Electricity", label: "Electricity" },
  { value: "Mobile Postpaid", label: "Mobile Postpaid" },
  { value: "LPG Gas", label: "LPG Gas" },
  { value: "Water", label: "Water" },
  { value: "Insurance", label: "Insurance" },
  { value: "Loan Repayment", label: "Loan Repayment" },
  { value: "Credit Card", label: "Credit Card" },
  { value: "Broadband Postpaid", label: "Broadband Postpaid" },
  { value: "Landline Postpaid", label: "Landline Postpaid" },
  { value: "Municipal Taxes", label: "Municipal Taxes" },
  { value: "Fastag", label: "FASTag" },
];

export function RangesTab({ onCount }: { onCount?: (count: number) => void }) {
  const toast = useToast();
  const currentRole = getUser()?.role;
  const canAdd = currentRole === "SUPER_ADMIN" || currentRole === "ORGANISATION_ADMIN";
  const [categoryId, setCategoryId] = useState(ALL);
  const [operatorId, setOperatorId] = useState(ALL);
  const [operators, setOperators] = useState<Array<{ id: string; name: string }>>([]);
  const [operatorsLoading, setOperatorsLoading] = useState(false);
  const [ranges, setRanges] = useState<CommissionRange[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CommissionRange | null>(null);
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formOperatorId, setFormOperatorId] = useState("");
  const [formOperators, setFormOperators] = useState<Array<{ id: string; name: string }>>([]);
  const [formOperatorsLoading, setFormOperatorsLoading] = useState(false);
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [openEnded, setOpenEnded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const categoryChosen = categoryId !== ALL;
  const operatorChosen = operatorId !== ALL;

  useEffect(() => {
    if (!categoryChosen) {
      setOperators([]);
      setOperatorsLoading(false);
      return;
    }
    let cancelled = false;
    setOperators([]);
    setOperatorsLoading(true);
    apiFetch<Array<{ billerId: string; name: string }>>(
      `/api/v1/paytrix/commissions/providers?categoryId=${encodeURIComponent(categoryId)}`,
    )
      .then((rows) => {
        if (cancelled) return;
        setOperators(rows.map((row) => ({ id: row.billerId, name: row.name || row.billerId })));
      })
      .catch((err) => {
        if (cancelled) return;
        setOperators([]);
        toast.error(err instanceof ApiError ? err.message : "Failed to load operators");
      })
      .finally(() => {
        if (!cancelled) setOperatorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [categoryChosen, categoryId, toast]);

  useEffect(() => {
    if (!open || editing || !formCategoryId) {
      setFormOperators([]);
      setFormOperatorsLoading(false);
      return;
    }
    let cancelled = false;
    setFormOperators([]);
    setFormOperatorsLoading(true);
    apiFetch<Array<{ billerId: string; name: string }>>(
      `/api/v1/paytrix/commissions/providers?categoryId=${encodeURIComponent(formCategoryId)}`,
    )
      .then((rows) => {
        if (cancelled) return;
        setFormOperators(rows.map((row) => ({ id: row.billerId, name: row.name || row.billerId })));
      })
      .catch((err) => {
        if (cancelled) return;
        setFormOperators([]);
        toast.error(err instanceof ApiError ? err.message : "Failed to load operators");
      })
      .finally(() => {
        if (!cancelled) setFormOperatorsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, editing, formCategoryId, toast]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (categoryChosen) params.set("categoryId", categoryId);
      if (categoryChosen && operatorChosen) params.set("operatorId", operatorId);
      const query = params.toString();
      const next = await apiFetch<CommissionRange[]>(
        `/api/v1/paytrix/commissions/ranges${query ? `?${query}` : ""}`,
      );
      setRanges(next);
      if (!categoryChosen) onCount?.(next.length);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to load amount ranges");
    } finally {
      setLoading(false);
    }
    // toast identity changes every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryChosen, categoryId, operatorChosen, operatorId, onCount]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const hasOverlap = operatorChosen && ranges.some((range) => range.overlaps);
  const operatorName = operators.find((item) => item.id === operatorId)?.name;

  function close() {
    setOpen(false);
    setEditing(null);
    setFormCategoryId("");
    setFormOperatorId("");
    setMinAmount("");
    setMaxAmount("");
    setOpenEnded(false);
  }

  function openAdd() {
    setEditing(null);
    setFormCategoryId(categoryChosen ? categoryId : "");
    setFormOperatorId(operatorChosen ? operatorId : "");
    setMinAmount("");
    setMaxAmount("");
    setOpenEnded(false);
    setOpen(true);
  }

  function openEdit(range: CommissionRange) {
    setEditing(range);
    setMinAmount(String(range.minAmount));
    setMaxAmount(range.maxAmount == null ? "" : String(range.maxAmount));
    setOpenEnded(range.maxAmount == null);
    setOpen(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editing && (!formCategoryId || !formOperatorId)) {
      toast.error("Select a category and an operator");
      return;
    }
    setSaving(true);
    const body = {
      minAmount: Number(minAmount),
      maxAmount: openEnded || maxAmount.trim() === "" ? null : Number(maxAmount),
    };
    try {
      if (editing) {
        await apiFetch(`/api/v1/paytrix/commissions/ranges/${editing.id}`, { method: "PUT", body });
        toast.success("Amount range updated");
      } else {
        await apiFetch("/api/v1/paytrix/commissions/ranges", {
          method: "POST",
          body: { ...body, categoryId: formCategoryId, operatorId: formOperatorId },
        });
        toast.success("Amount range added");
      }
      close();
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : editing ? "Could not update this range" : "Could not add this range");
    } finally {
      setSaving(false);
    }
  }

  async function setActive(range: CommissionRange, active: boolean) {
    setTogglingId(range.id);
    try {
      await apiFetch(`/api/v1/paytrix/commissions/ranges/${range.id}/active`, {
        method: "PATCH",
        body: { active },
      });
      toast.success(active ? "Range activated" : "Range deactivated");
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update this range");
    } finally {
      setTogglingId(null);
    }
  }

  const operatorOptions = [
    { value: ALL, label: "All operators" },
    ...operators.map((item) => ({ value: item.id, label: item.name })),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <ListCard fitContent={false}>
        <CardHeader
          title={operatorName ?? "Amount ranges"}
          description="Both ends count. Two active ranges for one operator cannot share an amount."
          actions={
            canAdd ? (
              <Button icon={<Plus size={16} />} onClick={openAdd}>
                Add range
              </Button>
            ) : undefined
          }
        />
        <div className="grid shrink-0 gap-3 border-b border-slate-100 px-4 py-3 sm:grid-cols-2 sm:px-6">
          <SearchableSelect
            label="Category"
            value={categoryId}
            onChange={(next) => {
              setCategoryId(next);
              setOperatorId(ALL);
            }}
            options={CATEGORY_OPTIONS}
            placeholder="All categories"
            searchPlaceholder="Search categories..."
          />
          <SearchableSelect
            label="Operator"
            value={operatorId}
            onChange={setOperatorId}
            options={operatorOptions}
            loading={operatorsLoading}
            disabled={!categoryChosen}
            placeholder="All operators"
            searchPlaceholder="Search operators..."
            hint={categoryChosen ? undefined : "Choose a category to pick one operator."}
          />
        </div>
        {hasOverlap && (
          <p className="shrink-0 border-b border-rose-100 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 sm:px-6">
            These ranges share an amount. Edit or deactivate one before this operator can take another range.
          </p>
        )}
        {loading ? (
          <TableSkeleton cols={6} />
        ) : ranges.length === 0 ? (
          <EmptyState
            icon={Hash}
            title="No amount ranges"
            description={
              operatorChosen
                ? "Add the first range for this operator. A commission rule can then use it."
                : "Nothing matches this category and operator."
            }
            action={canAdd ? <Button icon={<Plus size={16} />} onClick={openAdd}>Add range</Button> : undefined}
          />
        ) : (
          <Table>
            <THead columns={["Category", "Operator", "From", "To", "Status", ""]} />
            <TBody>
              {ranges.map((range) => (
                <TR key={range.id} className={range.isActive ? "" : "text-slate-400"}>
                  <TD className="text-sm text-slate-700">{range.categoryName || range.categoryCode || "—"}</TD>
                  <TD className="text-sm font-medium text-slate-900">{range.operatorName}</TD>
                  <TD className="font-mono text-sm font-semibold text-slate-900">{money(range.minAmount)}</TD>
                  <TD className="font-mono text-sm font-semibold text-slate-900">
                    {range.maxAmount == null ? "No limit" : money(range.maxAmount)}
                    {range.overlaps && (
                      <p className="mt-0.5 font-sans text-xs font-medium text-rose-700">Shares an amount</p>
                    )}
                  </TD>
                  <TD>
                    <StatusBadge status={range.isActive ? "ACTIVE" : "DISABLED"} label={range.isActive ? "Active" : "Inactive"} />
                  </TD>
                  <TD>
                    {canAdd && (
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEdit(range)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={togglingId === range.id}
                          onClick={() => setActive(range, !range.isActive)}
                        >
                          {range.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </ListCard>

      <Modal
        open={open}
        onClose={close}
        title={editing ? "Edit amount range" : "Add amount range"}
        description={editing
          ? "Every vendor on this range follows the new band. Minimum and maximum are inclusive."
          : "Choose the category and operator, then the band. Minimum and maximum are inclusive."}
        footer={
          <>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button
              form="range-form"
              type="submit"
              loading={saving}
              disabled={!editing && (!formCategoryId || !formOperatorId)}
            >
              {editing ? "Save changes" : "Add range"}
            </Button>
          </>
        }
      >
        <form id="range-form" onSubmit={save} className="flex flex-col gap-4">
          {editing ? (
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-500">Category</dt>
              <dd className="font-medium text-slate-900">{editing.categoryName}</dd>
              <dt className="text-slate-500">Operator</dt>
              <dd className="font-medium text-slate-900">{editing.operatorName}</dd>
            </dl>
          ) : (
            <>
              <SearchableSelect
                label="Category"
                value={formCategoryId}
                onChange={(next) => {
                  if (next === formCategoryId) return;
                  setFormCategoryId(next);
                  setFormOperatorId("");
                }}
                placeholder="Select a category..."
                searchPlaceholder="Search categories..."
                options={CATEGORY_OPTIONS.filter((item) => item.value !== ALL)}
              />
              <SearchableSelect
                label="Operator"
                value={formOperatorId}
                onChange={setFormOperatorId}
                loading={formOperatorsLoading}
                disabled={!formCategoryId}
                placeholder={
                  !formCategoryId
                    ? "Select a category first"
                    : formOperatorsLoading
                      ? "Loading operators..."
                      : "Select an operator..."
                }
                searchPlaceholder="Search operators..."
                options={formOperators.map((item) => ({ value: item.id, label: item.name }))}
              />
            </>
          )}
          <Field label="Minimum" type="number" min={0} step="0.01" required value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
          <Field
            label="Maximum"
            type="number"
            min={0}
            step="0.01"
            value={maxAmount}
            disabled={openEnded}
            placeholder={openEnded ? "No upper limit" : ""}
            onChange={(e) => setMaxAmount(e.target.value)}
          />
          <Checkbox label="No upper limit" checked={openEnded} onChange={(e) => setOpenEnded(e.target.checked)} />
        </form>
      </Modal>
    </div>
  );
}
