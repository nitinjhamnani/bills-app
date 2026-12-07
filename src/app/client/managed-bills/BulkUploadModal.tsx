"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { apiFetch, ApiError, extractErrorMessage, trackedFetch } from "@/lib/api-client";
import { getToken } from "@/lib/auth";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { SearchableSelect } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import type { BulkCreateResult, BulkRowResult } from "@/lib/types";
import { API_BASE_URL } from "@/lib/workspace";
import { OFFERED_CATEGORIES } from "./CreateBillModal";

type CategoryOption = { categoryId: string; name: string };
type Biller = { billerId: string; name: string; categoryId: string };
type BillerList = { billers: Biller[]; searchRequired: boolean };

function downloadName(disposition: string | null) {
  const match = disposition?.match(/filename="([^"]+)"/);
  return match?.[1] || "managed-bills-upload.xlsx";
}

export function BulkUploadModal({
  open,
  clientId,
  onClose,
  onUploaded,
  branches,
  fixedBranchId,
}: {
  open: boolean;
  clientId: string;
  onClose: () => void;
  onUploaded: () => void;
  branches?: { id: string; name: string }[];
  fixedBranchId?: string;
}) {
  const toast = useToast();
  const needsBranch = branches != null && !fixedBranchId;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const requestSeq = useRef(0);

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [billers, setBillers] = useState<Biller[]>([]);
  const [billersLoading, setBillersLoading] = useState(false);
  const [searchRequired, setSearchRequired] = useState(false);
  const [billerQuery, setBillerQuery] = useState("");
  const [billerId, setBillerId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [templateDownloading, setTemplateDownloading] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [bulkResults, setBulkResults] = useState<BulkRowResult[] | null>(null);
  const [summary, setSummary] = useState<{ created: number; duplicates: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategories([]);
    setCategoryId("");
    setBillers([]);
    setSearchRequired(false);
    setBillerId("");
    setBillerQuery("");
    setBranchId(fixedBranchId ?? "");
    setBulkResults(null);
    setSummary(null);

    let cancelled = false;
    setCategoriesLoading(true);
    apiFetch<Array<{ categoryId: string; name: string }>>(
      `/api/v1/client/bbps/categories?clientId=${encodeURIComponent(clientId)}`,
    )
      .then((rows) => {
        if (cancelled) return;
        const offered = new Set<string>(OFFERED_CATEGORIES);
        const options = rows
          .filter((row) => offered.has(row.categoryId) || offered.has(row.name))
          .map((row) => ({ categoryId: row.categoryId, name: row.name || row.categoryId }));
        setCategories(options);
        const electricity = options.find(
          (item) => item.categoryId === "Electricity" || item.name === "Electricity",
        );
        setCategoryId(electricity?.categoryId ?? options[0]?.categoryId ?? "");
      })
      .catch((err) => {
        if (cancelled) return;
        setCategories([]);
        setCategoryId("");
        toast.error(err instanceof ApiError ? err.message : "Failed to load categories");
      })
      .finally(() => {
        if (!cancelled) setCategoriesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, clientId, fixedBranchId, toast]);

  useEffect(() => {
    if (!open || !categoryId) return;
    const seq = ++requestSeq.current;
    let cancelled = false;
    setBillersLoading(true);
    apiFetch<BillerList>(
      `/api/v1/client/bbps/billers?categoryId=${encodeURIComponent(categoryId)}&clientId=${encodeURIComponent(clientId)}`,
    )
      .then((result) => {
        if (cancelled || seq !== requestSeq.current) return;
        setBillers(result.billers);
        setSearchRequired(result.searchRequired);
      })
      .catch((err) => {
        if (cancelled || seq !== requestSeq.current) return;
        setBillers([]);
        setSearchRequired(false);
        toast.error(err instanceof ApiError ? err.message : "Failed to load operators");
      })
      .finally(() => {
        if (!cancelled && seq === requestSeq.current) setBillersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, categoryId, clientId, toast]);

  useEffect(() => {
    if (!open || !categoryId || !searchRequired) return;
    const query = billerQuery.trim();
    if (query.length < 2) {
      setBillers([]);
      setBillersLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    const handle = window.setTimeout(() => {
      setBillersLoading(true);
      apiFetch<BillerList>(
        `/api/v1/client/bbps/billers?categoryId=${encodeURIComponent(categoryId)}&q=${encodeURIComponent(query)}&clientId=${encodeURIComponent(clientId)}`,
      )
        .then((result) => {
          if (seq !== requestSeq.current) return;
          setBillers(result.billers);
          setSearchRequired(result.searchRequired);
        })
        .catch((err) => {
          if (seq !== requestSeq.current) return;
          setBillers([]);
          toast.error(err instanceof ApiError ? err.message : "Failed to search operators");
        })
        .finally(() => {
          if (seq === requestSeq.current) setBillersLoading(false);
        });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [open, categoryId, searchRequired, billerQuery, clientId, toast]);

  function chooseCategory(nextId: string) {
    if (nextId === categoryId) return;
    setCategoryId(nextId);
    setBillerId("");
    setBillerQuery("");
    setBillers([]);
    setSearchRequired(false);
    setBulkResults(null);
  }

  function chooseBiller(nextId: string) {
    setBillerId(nextId);
    setBulkResults(null);
  }

  const selectedBranch = fixedBranchId || branchId;
  const canDownload = categoryId !== "" && billerId !== "" && !templateDownloading;
  const canUpload =
    categoryId !== "" && billerId !== "" && selectedBranch !== "" && !bulkUploading;

  async function downloadTemplate() {
    if (!canDownload) return;
    setTemplateDownloading(true);
    try {
      const response = await trackedFetch(
        `${API_BASE_URL}/api/v1/clients/${clientId}/managed-bills/bulk/template?categoryId=${encodeURIComponent(categoryId)}&billerId=${encodeURIComponent(billerId)}`,
        { headers: { Authorization: `Bearer ${getToken()}` } },
      );
      if (!response.ok) {
        throw new Error(
          await extractErrorMessage(response, `Download failed with status ${response.status}`),
        );
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName(response.headers.get("Content-Disposition"));
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download template");
    } finally {
      setTemplateDownloading(false);
    }
  }

  async function uploadBulk(file: File) {
    if (!canUpload) return;
    setBulkUploading(true);
    setBulkResults(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("categoryId", categoryId);
      formData.append("billerId", billerId);
      formData.append("branchId", selectedBranch);
      const response = await trackedFetch(
        `${API_BASE_URL}/api/v1/clients/${clientId}/managed-bills/bulk`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${getToken()}` },
          body: formData,
        },
      );
      if (!response.ok) {
        throw new Error(
          await extractErrorMessage(response, `Upload failed with status ${response.status}`),
        );
      }
      const result = (await response.json()) as BulkCreateResult;
      setBulkResults(result.rows.length > 0 ? result.rows : null);
      setSummary({ created: result.created, duplicates: result.duplicates });
      if (result.created > 0) onUploaded();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bulk upload failed");
    } finally {
      setBulkUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <>
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk upload"
      description="Choose a category and operator. The sheet has one header row: the fields that operator needs to fetch a bill, with Mobile number last. Fill one bill per row, then upload it for the same category and operator."
    >
      <div className="flex flex-col gap-4">
        {needsBranch && (branches ?? []).length === 0 && (
          <p className="text-sm text-slate-500">Create a branch before registering a bill.</p>
        )}
        {needsBranch && (
          <SearchableSelect
            label="Branch"
            value={branchId}
            onChange={setBranchId}
            placeholder="Choose a branch..."
            searchPlaceholder="Search branches..."
            emptyMessage={
              (branches ?? []).length === 0
                ? "No branches available. Create a branch first."
                : "No branches match your search."
            }
            options={(branches ?? []).map((branch) => ({
              value: branch.id,
              label: branch.name,
            }))}
          />
        )}

        <SearchableSelect
          label="Category"
          value={categoryId}
          onChange={chooseCategory}
          loading={categoriesLoading}
          placeholder={categoriesLoading ? "Loading categories..." : "Select a category..."}
          searchPlaceholder="Search categories..."
          emptyMessage="No bill categories are available."
          options={categories.map((category) => ({
            value: category.categoryId,
            label: category.name,
          }))}
        />

        <SearchableSelect
          label="Operator"
          value={billerId}
          onChange={chooseBiller}
          loading={billersLoading}
          disabled={!categoryId}
          placeholder={
            !categoryId
              ? "Select a category first..."
              : billersLoading && billers.length === 0
                ? "Loading operators..."
                : "Select an operator..."
          }
          searchPlaceholder={
            searchRequired
              ? "Type at least 2 characters to search operators..."
              : "Search operators..."
          }
          emptyMessage={
            searchRequired && billerQuery.trim().length < 2
              ? "Type at least 2 characters to search operators."
              : "No operators match your search."
          }
          options={billers.map((biller) => ({
            value: biller.billerId,
            label: biller.name?.trim() || `Operator ${biller.billerId}`,
          }))}
          onSearchChange={searchRequired ? setBillerQuery : undefined}
          disableClientFilter={searchRequired}
        />

        <Button
          variant="outline"
          icon={<Download size={16} />}
          loading={templateDownloading}
          disabled={!canDownload}
          onClick={downloadTemplate}
        >
          Download Excel template
        </Button>

        <label
          className={`flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-sm text-slate-500 ${
            canUpload
              ? "cursor-pointer transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
              : "cursor-not-allowed opacity-60"
          }`}
        >
          <Upload size={16} />
          {bulkUploading
            ? "Uploading..."
            : categoryId === "" || billerId === ""
              ? "Select a category and operator before uploading"
              : !needsBranch && !fixedBranchId
                ? "You are not assigned to a branch"
                : selectedBranch === ""
                  ? "Select a branch before uploading"
                  : "Choose a filled-in .xlsx file"}
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            disabled={!canUpload}
            onChange={(e) => e.target.files?.[0] && uploadBulk(e.target.files[0])}
            className="hidden"
          />
        </label>

        {bulkResults && (
          <ul className="flex max-h-72 flex-col gap-2 overflow-auto">
            {bulkResults.map((row) => (
              <li
                key={row.row}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-700">Row {row.row}</p>
                  <p className="mt-0.5 text-xs break-words text-slate-500">
                    {row.success ? row.billId : row.error}
                  </p>
                </div>
                <StatusBadge status={row.success ? "SUCCESS" : "FAILED"} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
    <Modal
      open={summary != null}
      onClose={() => setSummary(null)}
      raised
      title="Upload complete"
      footer={<Button onClick={() => setSummary(null)}>OK</Button>}
    >
      {summary && (
        <div className="flex flex-col gap-2 text-sm text-slate-700">
          <p>
            <span className="font-semibold text-slate-900">{summary.created}</span>{" "}
            {summary.created === 1 ? "bill created" : "bills created"}
          </p>
          <p>
            <span className="font-semibold text-slate-900">{summary.duplicates}</span>{" "}
            {summary.duplicates === 1 ? "bill already managed" : "bills already managed"}
          </p>
          {summary.created > 0 && (
            <p className="text-slate-500">The created bills are being fetched.</p>
          )}
        </div>
      )}
    </Modal>
    </>
  );
}
