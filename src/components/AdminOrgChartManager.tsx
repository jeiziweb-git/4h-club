"use client";

import { useCallback, useEffect, useState } from "react";
import { Camera, History, Network, Plus, Search, Table2 } from "lucide-react";
import { AdminModal } from "@/components/AdminModal";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MemberAvatar } from "@/components/ui/MemberAvatar";
import { MemberPhotoModal } from "@/components/MemberPhotoModal";
import { OrgChartViewer, type OrgChartNodeData } from "@/components/OrgChartViewer";
import { UI } from "@/lib/ui";

interface OrgChartRecord {
  id: number;
  scopeType: "federation" | "chapter";
  chapterId: number | null;
  status: "draft" | "provisional" | "published";
  title: string;
}

interface OrgPositionApiRow {
  id: number;
  chartId: number;
  title: string;
  parentPositionId: number | null;
  displayOrder: number;
  isActive: boolean;
  activeAssignment: {
    id: number;
    memberId: number;
    memberName: string;
    membershipNumber: string | null;
    startDate: string;
    termLabel: string | null;
    status: string;
    officerPhotoUrl?: string | null;
  } | null;
}

interface HistoryRow {
  id: number;
  positionTitle: string;
  memberName: string;
  membershipNumber: string | null;
  startDate: string;
  endDate: string | null;
  termLabel: string | null;
  status: string;
  notes: string | null;
}

interface MemberCandidate {
  id: number;
  membershipNumber: string | null;
  fullName: string;
  municipality: string;
  chapterAffiliationText: string | null;
  profilePhotoUrl?: string | null;
  photoPublicConsent?: boolean;
  isMinor?: boolean;
}

interface ChapterOption {
  id: number;
  name: string;
  slug: string;
  municipality: string;
}

export function AdminOrgChartManager({
  fixedChapterId,
}: {
  fixedChapterId?: number;
}) {
  const [scope, setScope] = useState<"federation" | "chapter">(
    fixedChapterId ? "chapter" : "federation"
  );
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    fixedChapterId ? String(fixedChapterId) : ""
  );
  const [chapters, setChapters] = useState<ChapterOption[]>([]);
  const [chart, setChart] = useState<OrgChartRecord | null>(null);
  const [positions, setPositions] = useState<OrgPositionApiRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  // Modals
  const [posModalOpen, setPosModalOpen] = useState(false);
  const [editingPos, setEditingPos] = useState<OrgPositionApiRow | null>(null);
  const [posForm, setPosForm] = useState({
    title: "",
    parentPositionId: "",
    displayOrder: "1",
    isActive: true,
  });

  const [assignPos, setAssignPos] = useState<OrgChartNodeData | null>(null);
  const [memberSearch, setMemberSearch] = useState("");
  const [candidates, setCandidates] = useState<MemberCandidate[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [assignForm, setAssignForm] = useState({
    startDate: new Date().toISOString().slice(0, 10),
    termLabel: "",
    publicConsent: false,
    notes: "",
  });

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<"chart" | "list">("chart");

  const loadChart = useCallback(async () => {
    const activeScope = fixedChapterId ? "chapter" : scope;
    const chId = fixedChapterId ? String(fixedChapterId) : selectedChapterId;
    const qs = new URLSearchParams({ scope: activeScope });
    if (activeScope === "chapter" && chId) {
      qs.set("chapterId", chId);
    }
    const res = await fetch(`/api/admin/org-chart?${qs.toString()}`);
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to load organizational chart.");
      setLoading(false);
      return;
    }
    setChapters(data.chapters || []);
    if (activeScope === "chapter" && !chId && data.chapters?.length > 0) {
      setSelectedChapterId(String(data.chapters[0].id));
    }
    setChart(data.chart);
    setPositions(data.positions || []);
    setHistory(data.history || []);
    setLoading(false);
  }, [fixedChapterId, scope, selectedChapterId]);

  useEffect(() => {
    let active = true;
    const activeScope = fixedChapterId ? "chapter" : scope;
    const chId = fixedChapterId ? String(fixedChapterId) : selectedChapterId;
    const qs = new URLSearchParams({ scope: activeScope });
    if (activeScope === "chapter" && chId) {
      qs.set("chapterId", chId);
    }
    fetch(`/api/admin/org-chart?${qs.toString()}`)
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Failed to load organizational chart.");
          setLoading(false);
          return;
        }
        setChapters(data.chapters || []);
        if (activeScope === "chapter" && !chId && data.chapters?.length > 0) {
          setSelectedChapterId(String(data.chapters[0].id));
        }
        setChart(data.chart);
        setPositions(data.positions || []);
        setHistory(data.history || []);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError("Network error loading organizational chart.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [fixedChapterId, scope, selectedChapterId]);

  useEffect(() => {
    if (!assignPos) return;
    let active = true;
    const activeScope = fixedChapterId ? "chapter" : scope;
    const chId = fixedChapterId ? String(fixedChapterId) : selectedChapterId;
    const qs = new URLSearchParams({
      scope: activeScope,
      searchMembers: memberSearch,
    });
    if (activeScope === "chapter" && chId) {
      qs.set("chapterId", chId);
    }
    fetch(`/api/admin/org-chart?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (active && d) setCandidates(d.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [assignPos, memberSearch, fixedChapterId, scope, selectedChapterId]);

  async function handleStatusChange(nextStatus: "draft" | "provisional" | "published") {
    if (!chart) return;
    setError("");
    setFeedback("");
    const res = await fetch("/api/admin/org-chart", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_chart",
        chartId: chart.id,
        status: nextStatus,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to update chart status.");
      return;
    }
    setFeedback(`Chart status updated to "${nextStatus}".`);
    await loadChart();
  }

  async function handleSavePosition(e: React.FormEvent) {
    e.preventDefault();
    if (!chart) return;
    setSaving(true);
    setError("");
    try {
      const payload = editingPos
        ? {
            action: "update_position",
            positionId: editingPos.id,
            title: posForm.title,
            parentPositionId: posForm.parentPositionId ? Number(posForm.parentPositionId) : null,
            displayOrder: Number(posForm.displayOrder || 1),
            isActive: posForm.isActive,
          }
        : {
            action: "create_position",
            chartId: chart.id,
            title: posForm.title,
            parentPositionId: posForm.parentPositionId ? Number(posForm.parentPositionId) : null,
            displayOrder: Number(posForm.displayOrder || positions.length + 1),
          };
      const res = await fetch("/api/admin/org-chart", {
        method: editingPos ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to save position.");
        return;
      }
      setPosModalOpen(false);
      setFeedback(editingPos ? "Position updated." : "Position added.");
      await loadChart();
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignOfficer(e: React.FormEvent) {
    e.preventDefault();
    if (!assignPos || !selectedMemberId) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/admin/org-chart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_officer",
          positionId: assignPos.id,
          memberId: selectedMemberId,
          startDate: assignForm.startDate,
          termLabel: assignForm.termLabel,
          publicConsent: assignForm.publicConsent,
          notes: assignForm.notes,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to assign officer.");
        return;
      }
      setAssignPos(null);
      setFeedback("Officer assigned successfully.");
      await loadChart();
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveOfficer(node: OrgChartNodeData) {
    if (!node.assignmentId) return;
    setError("");
    const res = await fetch("/api/admin/org-chart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "remove_officer",
        assignmentId: node.assignmentId,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to remove officer.");
      return;
    }
    setFeedback(`Marked ${node.title} vacant while preserving officer history.`);
    await loadChart();
  }

  const viewerNodes: OrgChartNodeData[] = positions.map((p) => ({
    id: p.id,
    title: p.title,
    parentPositionId: p.parentPositionId,
    displayOrder: p.displayOrder,
    isActive: p.isActive,
    officerName: p.activeAssignment?.memberName ?? null,
    officerPhotoUrl: p.activeAssignment?.officerPhotoUrl ?? null,
    termLabel: p.activeAssignment?.termLabel ?? null,
    startDate: p.activeAssignment?.startDate ?? null,
    assignmentId: p.activeAssignment?.id ?? null,
    assignmentStatus: p.activeAssignment?.status ?? null,
  }));

  const openAddPositionModal = () => {
    setEditingPos(null);
    setError("");
    setPosForm({
      title: "",
      parentPositionId: positions[0] ? String(positions[0].id) : "",
      displayOrder: String(positions.length + 1),
      isActive: true,
    });
    setPosModalOpen(true);
  };

  return (
    <div className="space-y-3.5 lg:space-y-6">
      {/* Mobile Compact Controls */}
      <div className="rounded-2xl border border-[#172E23]/12 bg-white p-3.5 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate text-base font-semibold text-[#172E23]">
            {chart?.title || "Organizational Chart"}
          </h2>
          {chart && (
            <span
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                chart.status === "published"
                  ? "bg-[#DCEB97] text-[#172E23]"
                  : chart.status === "provisional"
                    ? "bg-amber-100 text-amber-900"
                    : "bg-[#F5F4EE] text-[#828D6C]"
              }`}
            >
              {chart.status}
            </span>
          )}
        </div>

        {(!fixedChapterId || chart) && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {!fixedChapterId && (
              <CustomSelect
                aria-label="Chart Scope"
                size="sm"
                value={scope}
                onValueChange={(val) => setScope(val as "federation" | "chapter")}
                options={[
                  { value: "federation", label: "Federation" },
                  { value: "chapter", label: "Chapters" },
                ]}
                className="w-full min-w-0"
              />
            )}

            {chart && (
              <CustomSelect
                aria-label="Chart Status"
                size="sm"
                value={chart.status}
                onValueChange={(val) =>
                  handleStatusChange(val as "draft" | "provisional" | "published")
                }
                options={[
                  { value: "draft", label: "Draft" },
                  { value: "provisional", label: "Provisional" },
                  { value: "published", label: "Published" },
                ]}
                className={fixedChapterId ? "col-span-2 w-full min-w-0" : "w-full min-w-0"}
              />
            )}

            {!fixedChapterId && scope === "chapter" && chapters.length > 0 && (
              <CustomSelect
                aria-label="Select Chapter"
                size="sm"
                searchable
                value={selectedChapterId}
                onValueChange={setSelectedChapterId}
                options={chapters.map((c) => ({
                  value: String(c.id),
                  label: c.slug.startsWith("demo-") ? `${c.name} (Demo)` : c.name,
                }))}
                className="col-span-2 w-full min-w-0"
              />
            )}
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border border-[#172E23]/20 bg-white px-3 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              History
            </button>

            {chart && (
              <button
                type="button"
                onClick={openAddPositionModal}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full bg-[#172E23] px-3 text-xs font-medium text-[#DCEB97] transition-colors hover:bg-[#172E23]/90"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Position
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Organizational chart view mode"
            className="inline-flex h-9 shrink-0 items-center rounded-full border border-[#172E23]/15 bg-[#F5F4EE]/70 p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("chart")}
              aria-label="Visual Chart"
              aria-pressed={viewMode === "chart"}
              className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                viewMode === "chart"
                  ? "bg-[#172E23] text-white"
                  : "text-[#172E23]/75 hover:bg-white/70"
              }`}
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chart</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="Table View"
              aria-pressed={viewMode === "list"}
              className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-[#172E23] text-white"
                  : "text-[#172E23]/75 hover:bg-white/70"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Table</span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Top Controls */}
      <div className="hidden flex-col justify-between gap-4 rounded-2xl border border-[#172E23]/12 bg-white p-5 sm:flex-row sm:items-center lg:flex">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-[#172E23]">
              {chart?.title || "Organizational Chart"}
            </h2>
            {chart && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                  chart.status === "published"
                    ? "bg-[#DCEB97] text-[#172E23]"
                    : chart.status === "provisional"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-[#F5F4EE] text-[#828D6C]"
                }`}
              >
                {chart.status}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#202520]/65">
            Positions and officer assignments are provisional until explicitly published.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!fixedChapterId && (
            <>
              <CustomSelect
                aria-label="Chart Scope"
                value={scope}
                onValueChange={(val) => setScope(val as "federation" | "chapter")}
                options={[
                  { value: "federation", label: "Federation Chart" },
                  { value: "chapter", label: "Chapter Charts" },
                ]}
                className="w-44"
              />
              {scope === "chapter" && chapters.length > 0 && (
                <CustomSelect
                  aria-label="Select Chapter"
                  searchable
                  value={selectedChapterId}
                  onValueChange={setSelectedChapterId}
                  options={chapters.map((c) => ({
                    value: String(c.id),
                    label: c.slug.startsWith("demo-") ? `${c.name} (Demo)` : c.name,
                  }))}
                  className="w-56"
                />
              )}
            </>
          )}

          {chart && (
            <CustomSelect
              aria-label="Chart Status"
              value={chart.status}
              onValueChange={(val) =>
                handleStatusChange(val as "draft" | "provisional" | "published")
              }
              options={[
                { value: "draft", label: "Draft (Admin Only)" },
                { value: "provisional", label: "Provisional" },
                { value: "published", label: "Published (Public)" },
              ]}
              className="w-44"
            />
          )}

          <button
            type="button"
            onClick={() => setHistoryModalOpen(true)}
            className={UI.btnSecondary}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            History
          </button>

          {chart && (
            <button
              type="button"
              onClick={openAddPositionModal}
              className={UI.btnPrimary}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Position
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-[#172E23]/20 bg-white px-4 py-3 text-sm text-[#172E23]"
        >
          {feedback}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#172E23]/12 bg-white p-10 text-center text-sm text-[#828D6C]">
          Loading organizational chart...
        </div>
      ) : (
        <OrgChartViewer
          nodes={viewerNodes}
          editable
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onEditPosition={(node) => {
            const full = positions.find((p) => p.id === node.id) ?? null;
            if (!full) return;
            setEditingPos(full);
            setError("");
            setPosForm({
              title: full.title,
              parentPositionId: full.parentPositionId ? String(full.parentPositionId) : "",
              displayOrder: String(full.displayOrder),
              isActive: full.isActive,
            });
            setPosModalOpen(true);
          }}
          onAssignOfficer={(node) => {
            const full = positions.find((p) => p.id === node.id);
            setError("");
            setMemberSearch("");
            setSelectedMemberId(full?.activeAssignment?.memberId ?? null);
            setAssignForm({
              startDate: new Date().toISOString().slice(0, 10),
              termLabel: node.termLabel || "",
              publicConsent: false,
              notes: "",
            });
            setAssignPos(node);
          }}
          onRemoveOfficer={handleRemoveOfficer}
          onViewHistory={() => setHistoryModalOpen(true)}
        />
      )}

      {/* ADD / EDIT POSITION MODAL */}
      <AdminModal
        open={posModalOpen}
        onClose={() => setPosModalOpen(false)}
        title={editingPos ? "Edit Position" : "Add Organizational Position"}
        subtitle="Configure position title and reporting hierarchy."
      >
        <form onSubmit={handleSavePosition} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Position Title *
            </label>
            <input
              type="text"
              required
              value={posForm.title}
              onChange={(e) => setPosForm({ ...posForm, title: e.target.value })}
              placeholder="e.g., Federation President"
              className={`mt-1.5 ${UI.input}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#172E23]">
              Reports To (Parent Position)
            </label>
            <CustomSelect
              aria-label="Reports To"
              value={posForm.parentPositionId}
              onValueChange={(val) => setPosForm({ ...posForm, parentPositionId: val })}
              options={[
                { value: "", label: "Top Level (No Parent)" },
                ...positions
                  .filter((p) => p.id !== editingPos?.id)
                  .map((p) => ({ value: String(p.id), label: p.title })),
              ]}
              className="mt-1.5 w-full"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                value={posForm.displayOrder}
                onChange={(e) => setPosForm({ ...posForm, displayOrder: e.target.value })}
                className={`mt-1.5 ${UI.input}`}
              />
            </div>
            {editingPos && (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-[#172E23]">
                  <input
                    type="checkbox"
                    checked={posForm.isActive}
                    onChange={(e) => setPosForm({ ...posForm, isActive: e.target.checked })}
                    className="h-4 w-4 accent-[#172E23]"
                  />
                  Position Active
                </label>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPosModalOpen(false)}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={UI.btnPrimary}>
              {saving ? "Saving..." : "Save Position"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* ASSIGN OFFICER MODAL */}
      <AdminModal
        open={Boolean(assignPos)}
        onClose={() => setAssignPos(null)}
        title={`Assign Officer — ${assignPos?.title || ""}`}
        subtitle="Select an approved federation member. Chapter charts only show members affiliated with that chapter."
      >
        <form onSubmit={handleAssignOfficer} className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#828D6C]" />
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="Search approved member..."
              className={UI.searchInput}
            />
          </div>

          <div className="max-h-48 divide-y divide-[#172E23]/10 overflow-y-auto rounded-xl border border-[#172E23]/12">
            {candidates.length === 0 ? (
              <p className="p-4 text-center text-xs text-[#828D6C]">
                No eligible approved members found.
              </p>
            ) : (
              candidates.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedMemberId(c.id)}
                  className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs transition-colors ${
                    selectedMemberId === c.id
                      ? "bg-[#172E23] text-white"
                      : "hover:bg-[#F5F4EE]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar
                      src={c.profilePhotoUrl}
                      name={c.fullName}
                      size="sm"
                    />
                    <div>
                      <p className="font-semibold">{c.fullName}</p>
                      <p className="font-mono text-[11px] opacity-75">
                        {c.membershipNumber} &middot; {c.chapterAffiliationText || c.municipality}
                      </p>
                    </div>
                  </div>
                  {selectedMemberId === c.id && (
                    <span className="rounded-full bg-[#DCEB97] px-2 py-0.5 text-[10px] font-semibold text-[#172E23]">
                      Selected
                    </span>
                  )}
                </button>
              ))
            )}
          </div>

          {(() => {
            const selectedCandidate =
              candidates.find((c) => c.id === selectedMemberId) ?? null;
            if (!selectedCandidate) return null;
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/70 p-3.5">
                <div className="flex items-center gap-3">
                  <MemberAvatar
                    src={selectedCandidate.profilePhotoUrl}
                    name={selectedCandidate.fullName}
                    size="lg"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#172E23]">
                      {selectedCandidate.fullName}
                    </p>
                    <p className="text-[11px] text-[#828D6C]">
                      {selectedCandidate.isMinor
                        ? "Minor privacy safeguard: photo stays admin-only."
                        : selectedCandidate.profilePhotoUrl
                          ? selectedCandidate.photoPublicConsent
                            ? "Photo authorized for public officer display"
                            : "Photo saved (private / admin-only)"
                          : "No profile photo uploaded yet"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPhotoModalOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#172E23]/25 bg-white px-3.5 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  {selectedCandidate.profilePhotoUrl
                    ? "Upload / Replace Photo"
                    : "Upload Photo"}
                </button>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#172E23]">Start Date *</label>
              <input
                type="date"
                required
                value={assignForm.startDate}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, startDate: e.target.value })
                }
                className={`mt-1 ${UI.input}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#172E23]">
                Term Label (Optional)
              </label>
              <input
                type="text"
                value={assignForm.termLabel}
                onChange={(e) =>
                  setAssignForm({ ...assignForm, termLabel: e.target.value })
                }
                placeholder="e.g., Provisional Term"
                className={`mt-1 ${UI.input}`}
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#202520]">
            <input
              type="checkbox"
              checked={assignForm.publicConsent}
              onChange={(e) =>
                setAssignForm({ ...assignForm, publicConsent: e.target.checked })
              }
              className="mt-0.5 h-4 w-4 accent-[#172E23]"
            />
            <span>
              Officer has consented to public display of their name when this chart is
              published (minors remain protected automatically).
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignPos(null)}
              className={UI.btnSecondary}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !selectedMemberId}
              className={UI.btnPrimary}
            >
              {saving ? "Assigning..." : "Confirm Assignment"}
            </button>
          </div>
        </form>
      </AdminModal>

      {/* OFFICER HISTORY MODAL */}
      <AdminModal
        open={historyModalOpen}
        onClose={() => setHistoryModalOpen(false)}
        title="Officer Assignment History"
        subtitle="Preserved historical and current officer appointments."
      >
        {history.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#828D6C]">
            No officer assignments recorded yet.
          </p>
        ) : (
          <div className="max-h-96 divide-y divide-[#172E23]/10 overflow-y-auto text-xs">
            {history.map((h) => (
              <div key={h.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#172E23]">
                    {h.positionTitle} &mdash; {h.memberName}
                  </p>
                  <span className="rounded-full bg-[#F5F4EE] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#172E23]">
                    {h.status}
                  </span>
                </div>
                <p className="mt-0.5 text-[#828D6C]">
                  {h.startDate}
                  {h.endDate ? ` to ${h.endDate}` : " to Present"}
                  {h.termLabel ? ` · ${h.termLabel}` : ""}
                </p>
                {h.notes && <p className="mt-1 text-[#202520]/75">{h.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </AdminModal>

      {(() => {
        const selectedCandidate =
          candidates.find((c) => c.id === selectedMemberId) ?? null;
        if (!selectedCandidate) return null;
        return (
          <MemberPhotoModal
            open={photoModalOpen}
            onClose={() => setPhotoModalOpen(false)}
            memberId={selectedCandidate.id}
            memberName={selectedCandidate.fullName}
            currentPhotoUrl={selectedCandidate.profilePhotoUrl}
            photoPublicConsent={Boolean(selectedCandidate.photoPublicConsent)}
            isMinor={Boolean(selectedCandidate.isMinor)}
            onSaved={async ({ profilePhotoUrl, photoPublicConsent }) => {
              setCandidates((prev) =>
                prev.map((c) =>
                  c.id === selectedCandidate.id
                    ? { ...c, profilePhotoUrl, photoPublicConsent }
                    : c
                )
              );
              setFeedback(`Profile photo updated for ${selectedCandidate.fullName}.`);
              await loadChart();
            }}
          />
        );
      })()}
    </div>
  );
}
