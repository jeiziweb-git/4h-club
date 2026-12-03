"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  History,
  Network,
  Pencil,
  Table2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import {
  MobileRecordRow,
  MobileRowActionMenu,
  type MobileRowActionItem,
} from "@/components/admin/MobileManagementPrimitives";
import { MemberAvatar } from "@/components/ui/MemberAvatar";

export interface OrgChartNodeData {
  id: number;
  title: string;
  parentPositionId: number | null;
  displayOrder: number;
  isActive?: boolean;
  officerName: string | null;
  officerPhotoUrl?: string | null;
  termLabel?: string | null;
  startDate?: string | null;
  assignmentId?: number | null;
  assignmentStatus?: string | null;
}

interface TreeNode extends OrgChartNodeData {
  children: TreeNode[];
}

function buildForest(nodes: OrgChartNodeData[]): TreeNode[] {
  const map = new Map<number, TreeNode>();
  for (const n of nodes) {
    map.set(n.id, { ...n, children: [] });
  }
  const roots: TreeNode[] = [];
  for (const n of nodes) {
    const item = map.get(n.id)!;
    if (n.parentPositionId && map.has(n.parentPositionId)) {
      map.get(n.parentPositionId)!.children.push(item);
    } else {
      roots.push(item);
    }
  }
  return roots;
}

function PositionCard({
  node,
  editable,
  highlighted,
  onEditPosition,
  onAssignOfficer,
  onRemoveOfficer,
}: {
  node: OrgChartNodeData;
  editable?: boolean;
  highlighted?: boolean;
  onEditPosition?: (node: OrgChartNodeData) => void;
  onAssignOfficer?: (node: OrgChartNodeData) => void;
  onRemoveOfficer?: (node: OrgChartNodeData) => void;
}) {
  const isVacant = !node.officerName;
  const isInactive = node.isActive === false;

  return (
    <div
      id={`org-pos-${node.id}`}
      className={`w-full max-w-[260px] rounded-2xl border p-4 text-left shadow-sm transition-colors ${
        highlighted
          ? "border-[#172E23] bg-[#DCEB97]/35 ring-2 ring-[#172E23]"
          : isInactive
            ? "border-[#172E23]/15 bg-[#F5F4EE]/70 opacity-70"
            : isVacant
              ? "border-[#172E23]/15 bg-white"
              : "border-[#172E23]/25 bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#828D6C]">
          {node.title}
        </p>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            isInactive
              ? "bg-[#202520]/10 text-[#202520]/70"
              : isVacant
                ? "bg-[#F5F4EE] text-[#828D6C]"
                : "bg-[#DCEB97] text-[#172E23]"
          }`}
        >
          {isInactive ? "Inactive" : isVacant ? "Vacant" : "Assigned"}
        </span>
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <MemberAvatar
          src={node.officerPhotoUrl}
          name={node.officerName}
          vacant={isVacant}
          size="md"
        />
        <div className="min-w-0">
          <p
            className={`truncate text-sm font-semibold ${
              isVacant ? "italic text-[#828D6C]" : "text-[#172E23]"
            }`}
          >
            {node.officerName || "Vacant / Unassigned"}
          </p>
          {(node.termLabel || node.startDate) && (
            <p className="truncate text-[11px] text-[#202520]/65">
              {node.termLabel || `Since ${node.startDate}`}
            </p>
          )}
        </div>
      </div>

      {editable && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#172E23]/10 pt-2.5">
          <button
            type="button"
            onClick={() => onEditPosition?.(node)}
            className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 px-2.5 py-1 text-[11px] font-medium text-[#172E23] hover:bg-[#F5F4EE]"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            Edit
          </button>
          {!isInactive && (
            <button
              type="button"
              onClick={() => onAssignOfficer?.(node)}
              className="inline-flex items-center gap-1 rounded-full bg-[#172E23] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#202520]"
            >
              <UserPlus className="h-3 w-3" aria-hidden="true" />
              {isVacant ? "Assign" : "Replace"}
            </button>
          )}
          {!isVacant && node.assignmentId && (
            <button
              type="button"
              onClick={() => onRemoveOfficer?.(node)}
              className="inline-flex items-center gap-1 rounded-full border border-red-200 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50"
            >
              <UserMinus className="h-3 w-3" aria-hidden="true" />
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function DesktopTreeBranch({
  node,
  editable,
  highlightedPositionId,
  onEditPosition,
  onAssignOfficer,
  onRemoveOfficer,
}: {
  node: TreeNode;
  editable?: boolean;
  highlightedPositionId?: number | null;
  onEditPosition?: (node: OrgChartNodeData) => void;
  onAssignOfficer?: (node: OrgChartNodeData) => void;
  onRemoveOfficer?: (node: OrgChartNodeData) => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <PositionCard
        node={node}
        editable={editable}
        highlighted={highlightedPositionId === node.id}
        onEditPosition={onEditPosition}
        onAssignOfficer={onAssignOfficer}
        onRemoveOfficer={onRemoveOfficer}
      />
      {node.children.length > 0 && (
        <>
          <div className="h-6 w-px bg-[#172E23]/25" aria-hidden="true" />
          <div className="relative flex flex-wrap justify-center gap-6 pt-6">
            {node.children.length > 1 && (
              <div
                aria-hidden="true"
                className="absolute top-0 right-16 left-16 h-px bg-[#172E23]/25"
              />
            )}
            {node.children.map((child) => (
              <div key={child.id} className="relative flex flex-col items-center">
                <div
                  aria-hidden="true"
                  className="absolute -top-6 h-6 w-px bg-[#172E23]/25"
                />
                <DesktopTreeBranch
                  node={child}
                  editable={editable}
                  highlightedPositionId={highlightedPositionId}
                  onEditPosition={onEditPosition}
                  onAssignOfficer={onAssignOfficer}
                  onRemoveOfficer={onRemoveOfficer}
                />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function buildNodeActions(
  node: OrgChartNodeData,
  {
    onEditPosition,
    onAssignOfficer,
    onRemoveOfficer,
    onViewHistory,
  }: {
    onEditPosition?: (node: OrgChartNodeData) => void;
    onAssignOfficer?: (node: OrgChartNodeData) => void;
    onRemoveOfficer?: (node: OrgChartNodeData) => void;
    onViewHistory?: (node: OrgChartNodeData) => void;
  }
): MobileRowActionItem[] {
  const isVacant = !node.officerName;
  const isInactive = node.isActive === false;
  const actions: MobileRowActionItem[] = [];

  if (onEditPosition) {
    actions.push({
      label: "Edit Position",
      onClick: () => onEditPosition(node),
    });
  }
  if (!isInactive && onAssignOfficer) {
    actions.push({
      label: isVacant ? "Assign Officer" : "Replace Officer",
      onClick: () => onAssignOfficer(node),
      tone: "primary",
    });
  }
  if (!isVacant && node.assignmentId && onRemoveOfficer) {
    actions.push({
      label: "Remove Officer",
      onClick: () => onRemoveOfficer(node),
      tone: "danger",
    });
  }
  if (onViewHistory) {
    actions.push({
      label: "View History",
      onClick: () => onViewHistory(node),
    });
  }

  return actions;
}

function MobileTreeBranch({
  nodes,
  depth = 0,
  editable,
  highlightedPositionId,
  collapsedIds,
  onToggleExpand,
  onEditPosition,
  onAssignOfficer,
  onRemoveOfficer,
  onViewHistory,
}: {
  nodes: TreeNode[];
  depth?: number;
  editable?: boolean;
  highlightedPositionId?: number | null;
  collapsedIds: Set<number>;
  onToggleExpand: (id: number) => void;
  onEditPosition?: (node: OrgChartNodeData) => void;
  onAssignOfficer?: (node: OrgChartNodeData) => void;
  onRemoveOfficer?: (node: OrgChartNodeData) => void;
  onViewHistory?: (node: OrgChartNodeData) => void;
}) {
  return (
    <ul className={depth === 0 ? "space-y-2.5" : "mt-1.5 space-y-1.5"}>
      {nodes.map((node, index) => {
        const isLast = index === nodes.length - 1;
        const isVacant = !node.officerName;
        const isInactive = node.isActive === false;
        const highlighted = highlightedPositionId === node.id;
        const hasChildren = node.children.length > 0;
        const isCollapsed = collapsedIds.has(node.id);
        const actions = editable
          ? buildNodeActions(node, {
              onEditPosition,
              onAssignOfficer,
              onRemoveOfficer,
              onViewHistory,
            })
          : [];

        const rowContent = (
          <div
            id={`org-pos-${node.id}`}
            className={`flex min-h-[68px] w-full items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
              highlighted
                ? "border-[#172E23] bg-[#DCEB97]/35 ring-2 ring-[#172E23]"
                : isInactive
                  ? "border-[#172E23]/12 bg-[#F5F4EE]/80 opacity-75"
                  : "border-[#172E23]/15 bg-white"
            }`}
          >
            <MemberAvatar
              src={node.officerPhotoUrl}
              name={node.officerName}
              vacant={isVacant}
              size="md"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-[#828D6C]">
                  {node.title}
                </p>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isInactive
                      ? "bg-[#202520]/10 text-[#202520]/70"
                      : isVacant
                        ? "bg-[#F5F4EE] text-[#828D6C]"
                        : "bg-[#DCEB97] text-[#172E23]"
                  }`}
                >
                  {isInactive ? "Inactive" : isVacant ? "Vacant" : "Assigned"}
                </span>
              </div>

              <p
                className={`mt-0.5 truncate text-sm font-semibold ${
                  isVacant ? "italic text-[#828D6C]" : "text-[#172E23]"
                }`}
              >
                {node.officerName || "Vacant / Unassigned"}
              </p>

              {(node.termLabel || node.startDate) && (
                <p className="truncate text-[11px] text-[#202520]/65">
                  {node.termLabel || `Since ${node.startDate}`}
                </p>
              )}
            </div>

            {hasChildren && (
              <button
                type="button"
                onClick={() => onToggleExpand(node.id)}
                aria-expanded={!isCollapsed}
                aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${node.title} sub-positions`}
                className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full border border-[#172E23]/15 bg-[#F5F4EE]/70 px-2 text-[11px] font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
              >
                <span>{node.children.length}</span>
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            )}

            {editable && actions.length > 0 && (
              <MobileRowActionMenu recordTitle={node.title} items={actions} />
            )}
          </div>
        );

        const childBlock = hasChildren && !isCollapsed && (
          <MobileTreeBranch
            nodes={node.children}
            depth={depth + 1}
            editable={editable}
            highlightedPositionId={highlightedPositionId}
            collapsedIds={collapsedIds}
            onToggleExpand={onToggleExpand}
            onEditPosition={onEditPosition}
            onAssignOfficer={onAssignOfficer}
            onRemoveOfficer={onRemoveOfficer}
            onViewHistory={onViewHistory}
          />
        );

        if (depth === 0) {
          return (
            <li key={node.id}>
              {rowContent}
              {childBlock}
            </li>
          );
        }

        const compactIndent = depth > 4;
        return (
          <li
            key={node.id}
            className={`relative ${compactIndent ? "pl-2" : "pl-3.5"}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0 left-0 w-px bg-[#172E23]/20 ${
                isLast ? "h-8" : "bottom-0"
              }`}
            />
            <span
              aria-hidden="true"
              className={`absolute top-8 left-0 h-px bg-[#172E23]/20 ${
                compactIndent ? "w-2" : "w-3.5"
              }`}
            />
            {rowContent}
            {childBlock}
          </li>
        );
      })}
    </ul>
  );
}

interface FlatTreeRow {
  node: TreeNode;
  depth: number;
  parentTitle: string | null;
}

function flattenForest(
  nodes: TreeNode[],
  depth = 0,
  parentTitle: string | null = null
): FlatTreeRow[] {
  const rows: FlatTreeRow[] = [];
  for (const node of nodes) {
    rows.push({ node, depth, parentTitle });
    if (node.children.length > 0) {
      rows.push(...flattenForest(node.children, depth + 1, node.title));
    }
  }
  return rows;
}

function OrgChartTable({
  rows,
  editable,
  highlightedPositionId,
  onEditPosition,
  onAssignOfficer,
  onRemoveOfficer,
  onViewHistory,
}: {
  rows: FlatTreeRow[];
  editable?: boolean;
  highlightedPositionId?: number | null;
  onEditPosition?: (node: OrgChartNodeData) => void;
  onAssignOfficer?: (node: OrgChartNodeData) => void;
  onRemoveOfficer?: (node: OrgChartNodeData) => void;
  onViewHistory?: (node: OrgChartNodeData) => void;
}) {
  return (
    <>
      {/* Mobile Compact Table Rows */}
      <div className="divide-y divide-[#172E23]/10 overflow-hidden rounded-2xl border border-[#172E23]/12 bg-white md:hidden">
        {rows.map(({ node, depth, parentTitle }) => {
          const isVacant = !node.officerName;
          const isInactive = node.isActive === false;
          const actions = editable
            ? buildNodeActions(node, {
                onEditPosition,
                onAssignOfficer,
                onRemoveOfficer,
                onViewHistory,
              })
            : undefined;

          return (
            <MobileRecordRow
              key={node.id}
              leading={
                <MemberAvatar
                  src={node.officerPhotoUrl}
                  name={node.officerName}
                  vacant={isVacant}
                  size="md"
                />
              }
              title={
                <span className="inline-flex items-center gap-1.5">
                  {depth > 0 && (
                    <CornerDownRight
                      className="h-3.5 w-3.5 shrink-0 text-[#828D6C]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{node.title}</span>
                </span>
              }
              badge={
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isInactive
                      ? "bg-[#202520]/10 text-[#202520]/70"
                      : isVacant
                        ? "bg-[#F5F4EE] text-[#828D6C]"
                        : "bg-[#DCEB97] text-[#172E23]"
                  }`}
                >
                  {isInactive ? "Inactive" : isVacant ? "Vacant" : "Assigned"}
                </span>
              }
              meta={`${node.officerName || "Vacant / Unassigned"}${
                parentTitle ? ` · Reports to ${parentTitle}` : ""
              }`}
              actions={actions}
            />
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-white md:block">
        <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="border-b border-[#172E23]/12 bg-[#F5F4EE] text-xs uppercase tracking-[0.08em] text-[#828D6C]">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">
              Position
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Assigned Officer
            </th>
            <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">
              Reports To
            </th>
            <th scope="col" className="hidden px-4 py-3 font-semibold sm:table-cell">
              Term
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Status
            </th>
            {editable && (
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#172E23]/10">
          {rows.map(({ node, depth, parentTitle }) => {
            const isVacant = !node.officerName;
            const isInactive = node.isActive === false;
            const highlighted = highlightedPositionId === node.id;
            const termDisplay =
              node.termLabel && node.startDate
                ? `${node.termLabel} · Since ${node.startDate}`
                : node.termLabel || (node.startDate ? `Since ${node.startDate}` : null);

            return (
              <tr
                key={node.id}
                id={`org-pos-${node.id}`}
                className={`transition-colors ${
                  highlighted
                    ? "bg-[#DCEB97]/30"
                    : isInactive
                      ? "bg-[#F5F4EE]/45 opacity-75 hover:bg-[#F5F4EE]/75"
                      : "hover:bg-[#F5F4EE]/55"
                }`}
              >
                <td className="px-4 py-3 align-middle">
                  <div
                    className="flex items-center gap-2"
                    style={{ paddingLeft: `${depth * 20}px` }}
                  >
                    {depth > 0 && (
                      <CornerDownRight
                        className="h-3.5 w-3.5 shrink-0 text-[#828D6C]"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`font-semibold ${
                        depth === 0 ? "text-[#172E23]" : "text-[#202520]"
                      }`}
                    >
                      {node.title}
                    </span>
                  </div>
                </td>

                <td className="px-4 py-3 align-middle">
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar
                      src={node.officerPhotoUrl}
                      name={node.officerName}
                      vacant={isVacant}
                      size="sm"
                    />
                    <span
                      className={
                        isVacant
                          ? "italic text-[#828D6C]"
                          : "font-medium text-[#172E23]"
                      }
                    >
                      {node.officerName || "Vacant / Unassigned"}
                    </span>
                  </div>
                </td>

                <td className="hidden px-4 py-3 align-middle text-[#202520]/75 md:table-cell">
                  {parentTitle || "—"}
                </td>

                <td className="hidden px-4 py-3 align-middle sm:table-cell">
                  {termDisplay ? (
                    <span className="text-xs text-[#202520]/80">{termDisplay}</span>
                  ) : (
                    <span className="text-xs italic text-[#828D6C]">Not set</span>
                  )}
                </td>

                <td className="px-4 py-3 align-middle">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isInactive
                        ? "bg-[#202520]/10 text-[#202520]/70"
                        : isVacant
                          ? "bg-[#F5F4EE] text-[#828D6C]"
                          : "bg-[#DCEB97] text-[#172E23]"
                    }`}
                  >
                    {isInactive ? "Inactive" : isVacant ? "Vacant" : "Assigned"}
                  </span>
                </td>

                {editable && (
                  <td className="px-4 py-3 text-right align-middle">
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditPosition?.(node)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 bg-white px-2.5 py-1 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                      {!isInactive && (
                        <button
                          type="button"
                          onClick={() => onAssignOfficer?.(node)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#172E23] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-[#202520]"
                        >
                          <UserPlus className="h-3 w-3" aria-hidden="true" />
                          {isVacant ? "Assign" : "Replace"}
                        </button>
                      )}
                      {!isVacant && node.assignmentId && (
                        <button
                          type="button"
                          onClick={() => onRemoveOfficer?.(node)}
                          className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                        >
                          <UserMinus className="h-3 w-3" aria-hidden="true" />
                          Remove
                        </button>
                      )}
                      {onViewHistory && (
                        <button
                          type="button"
                          onClick={() => onViewHistory(node)}
                          title="View assignment history"
                          className="inline-flex items-center gap-1 rounded-full border border-[#172E23]/20 bg-white px-2.5 py-1 text-xs font-medium text-[#172E23] transition-colors hover:bg-[#F5F4EE]"
                        >
                          <History className="h-3 w-3" aria-hidden="true" />
                          History
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}

export function OrgChartViewer({
  nodes,
  editable = false,
  highlightedPositionId = null,
  viewMode: controlledViewMode,
  onViewModeChange,
  onEditPosition,
  onAssignOfficer,
  onRemoveOfficer,
  onViewHistory,
}: {
  nodes: OrgChartNodeData[];
  editable?: boolean;
  highlightedPositionId?: number | null;
  viewMode?: "chart" | "list";
  onViewModeChange?: (mode: "chart" | "list") => void;
  onEditPosition?: (node: OrgChartNodeData) => void;
  onAssignOfficer?: (node: OrgChartNodeData) => void;
  onRemoveOfficer?: (node: OrgChartNodeData) => void;
  onViewHistory?: (node: OrgChartNodeData) => void;
}) {
  const [internalViewMode, setInternalViewMode] = useState<"chart" | "list">("chart");
  const [collapsedIds, setCollapsedIds] = useState<Set<number>>(() => new Set());
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;
  const forest = useMemo(() => buildForest(nodes), [nodes]);
  const flatRows = useMemo(() => flattenForest(forest), [forest]);

  const handleToggleExpand = (id: number) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (nodes.length === 0) {
    return (
      <div className="rounded-2xl border border-[#172E23]/12 bg-white p-10 text-center text-sm text-[#828D6C]">
        No organizational positions configured yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={onViewModeChange ? "hidden justify-end lg:flex" : "flex justify-end"}>
        <div
          role="group"
          aria-label="Organizational chart view mode"
          className="inline-flex rounded-full border border-[#172E23]/15 bg-white p-1"
        >
          <button
            type="button"
            onClick={() => setViewMode("chart")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              viewMode === "chart"
                ? "bg-[#172E23] text-white"
                : "text-[#172E23]/75 hover:bg-[#F5F4EE]"
            }`}
          >
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            Visual Chart
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
              viewMode === "list"
                ? "bg-[#172E23] text-white"
                : "text-[#172E23]/75 hover:bg-[#F5F4EE]"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            Table View
          </button>
        </div>
      </div>

      {viewMode === "list" ? (
        <OrgChartTable
          rows={flatRows}
          editable={editable}
          highlightedPositionId={highlightedPositionId}
          onEditPosition={onEditPosition}
          onAssignOfficer={onAssignOfficer}
          onRemoveOfficer={onRemoveOfficer}
          onViewHistory={onViewHistory}
        />
      ) : (
        <>
          {/* Desktop hierarchical tree */}
          <div className="hidden overflow-x-auto rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/60 p-8 lg:block">
            <div className="flex min-w-max flex-col items-center gap-10">
              {forest.map((root) => (
                <DesktopTreeBranch
                  key={root.id}
                  node={root}
                  editable={editable}
                  highlightedPositionId={highlightedPositionId}
                  onEditPosition={onEditPosition}
                  onAssignOfficer={onAssignOfficer}
                  onRemoveOfficer={onRemoveOfficer}
                />
              ))}
            </div>
          </div>

          {/* Mobile compact hierarchical tree (zero horizontal overflow) */}
          <div className="rounded-2xl border border-[#172E23]/12 bg-[#F5F4EE]/55 p-2.5 lg:hidden">
            <MobileTreeBranch
              nodes={forest}
              editable={editable}
              highlightedPositionId={highlightedPositionId}
              collapsedIds={collapsedIds}
              onToggleExpand={handleToggleExpand}
              onEditPosition={onEditPosition}
              onAssignOfficer={onAssignOfficer}
              onRemoveOfficer={onRemoveOfficer}
              onViewHistory={onViewHistory}
            />
          </div>
        </>
      )}
    </div>
  );
}
