"use client";

import { useEffect, useRef, useState } from "react";
import {
  ID_CARD_HEIGHT,
  ID_CARD_WIDTH,
  clampElementToCard,
  getFontFamilyCss,
  idTemplateBackgroundUrl,
  resolveElementText,
  type IdCardMemberData,
  type IdTemplateElement,
  type IdTemplateSideConfig,
} from "@/lib/id-template";

interface IdCardPreviewProps {
  side: IdTemplateSideConfig;
  member: IdCardMemberData;
  interactive?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onMoveElement?: (id: string, x: number, y: number) => void;
  onResizeElement?: (id: string, width: number, height: number) => void;
  isSamplePreview?: boolean;
  className?: string;
}

export function IdCardPreview({
  side,
  member,
  interactive = false,
  selectedElementId = null,
  onSelectElement,
  onMoveElement,
  onResizeElement,
  isSamplePreview = false,
  className = "",
}: IdCardPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const interactionRef = useRef<{
    mode: "move" | "resize";
    id: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(width / ID_CARD_WIDTH);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!interactive) return;

    const handlePointerMove = (e: PointerEvent) => {
      const active = interactionRef.current;
      if (!active) return;
      const targetEl = side.elements.find((item) => item.id === active.id);
      if (!targetEl) return;

      const dx = (e.clientX - active.startClientX) / Math.max(0.1, scale);
      const dy = (e.clientY - active.startClientY) / Math.max(0.1, scale);

      if (active.mode === "move" && onMoveElement) {
        const clamped = clampElementToCard({
          ...targetEl,
          x: active.originX + dx,
          y: active.originY + dy,
        });
        onMoveElement(active.id, clamped.x, clamped.y);
      } else if (active.mode === "resize" && onResizeElement) {
        const clamped = clampElementToCard({
          ...targetEl,
          width: Math.max(20, active.originW + dx),
          height: Math.max(16, active.originH + dy),
        });
        onResizeElement(active.id, clamped.width, clamped.height);
      }
    };

    const handlePointerUp = () => {
      interactionRef.current = null;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [interactive, onMoveElement, onResizeElement, scale, side.elements]);

  const bgUrl = idTemplateBackgroundUrl(side.backgroundKey);

  function handleElementPointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    el: IdTemplateElement
  ) {
    if (!interactive) return;
    e.stopPropagation();
    onSelectElement?.(el.id);
    interactionRef.current = {
      mode: "move",
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: el.x,
      originY: el.y,
      originW: el.width,
      originH: el.height,
    };
  }

  function handleResizePointerDown(
    e: React.PointerEvent<HTMLDivElement>,
    el: IdTemplateElement
  ) {
    if (!interactive) return;
    e.stopPropagation();
    onSelectElement?.(el.id);
    interactionRef.current = {
      mode: "resize",
      id: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: el.x,
      originY: el.y,
      originW: el.width,
      originH: el.height,
    };
  }

  return (
    <div
      ref={containerRef}
      onPointerDown={() => {
        if (interactive) {
          onSelectElement?.(null);
        }
      }}
      className={`relative w-full overflow-hidden rounded-xl border border-[#172E23]/20 shadow-sm select-none ${className}`}
      style={{ aspectRatio: `${ID_CARD_WIDTH} / ${ID_CARD_HEIGHT}` }}
    >
      <div
        style={{
          width: `${ID_CARD_WIDTH}px`,
          height: `${ID_CARD_HEIGHT}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          backgroundColor: side.backgroundColor || "#FFFFFF",
          backgroundImage: bgUrl ? `url("${bgUrl}")` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
        className="relative overflow-hidden"
      >
        {side.elements.map((el) => {
          if (!el.visible) return null;
          const isSelected = interactive && selectedElementId === el.id;

          const photoBorderEnabled =
            el.borderEnabled !== false && (el.borderWidth ?? 2) > 0;
          const photoBorderStyle =
            el.type === "member_photo"
              ? {
                  borderRadius: `${el.borderRadius ?? 10}px`,
                  border: photoBorderEnabled
                    ? `${el.borderWidth ?? 2}px solid ${el.borderColor ?? "#172E23"}`
                    : "none",
                }
              : undefined;

          return (
            <div
              key={el.id}
              onPointerDown={(e) => handleElementPointerDown(e, el)}
              style={{
                position: "absolute",
                left: `${el.x}px`,
                top: `${el.y}px`,
                width: `${el.width}px`,
                height: `${el.height}px`,
                cursor: interactive ? "move" : "default",
                outline: isSelected
                  ? "2px solid #172E23"
                  : interactive
                    ? "1px dashed rgba(23, 46, 35, 0.2)"
                    : "none",
                outlineOffset: isSelected ? "2px" : "0px",
                backgroundColor: isSelected
                  ? "rgba(220, 235, 151, 0.14)"
                  : undefined,
              }}
            >
              {isSelected && (
                <>
                  <span className="pointer-events-none absolute -top-6 left-0 z-20 rounded bg-[#172E23] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-white shadow-sm">
                    {el.label}
                  </span>
                  {onResizeElement && (
                    <div
                      onPointerDown={(e) => handleResizePointerDown(e, el)}
                      title="Drag to resize"
                      className="absolute -right-1.5 -bottom-1.5 z-20 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-[#172E23] shadow"
                    />
                  )}
                </>
              )}

              {el.type === "member_photo" ? (
                <div
                  className="h-full w-full overflow-hidden bg-[#F5F4EE]"
                  style={photoBorderStyle}
                >
                  {member.profilePhotoUrl ? (
                    <img
                      src={member.profilePhotoUrl}
                      alt={`${member.fullName} photo`}
                      draggable={false}
                      className={`h-full w-full ${
                        el.photoFit === "contain" ? "object-contain" : "object-cover"
                      }`}
                    />
                  ) : (
                    <img
                      src="/images/profile-placeholder.jpg"
                      alt={`${member.fullName} placeholder photo`}
                      draggable={false}
                      className={`h-full w-full ${
                        el.photoFit === "contain" ? "object-contain" : "object-cover"
                      }`}
                    />
                  )}
                </div>
              ) : el.type === "organization_logo" ? (
                <img
                  src="/images/4h-calapan-logo.png"
                  alt="4-H Club Calapan City Federation Logo"
                  draggable={false}
                  className="h-full w-full object-contain"
                  style={{ borderRadius: `${el.borderRadius ?? 0}px` }}
                />
              ) : el.type === "qr_code" ? (
                <div
                  className="flex h-full w-full items-center justify-center border border-[#172E23]/15 bg-white p-1"
                  style={{ borderRadius: `${el.borderRadius ?? 6}px` }}
                >
                  {member.qrDataUrl ? (
                    <img
                      src={member.qrDataUrl}
                      alt={`QR verification code for ${member.membershipNumber}`}
                      draggable={false}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] font-semibold text-[#828D6C]">
                      QR CODE
                    </span>
                  )}
                </div>
              ) : el.type === "signature_image" ? (
                interactive ? (
                  <div className="flex h-full w-full items-center justify-center border border-dashed border-[#172E23]/25 text-[11px] font-medium text-[#828D6C]">
                    Signature Slot
                  </div>
                ) : null
              ) : (
                <div
                  style={{
                    fontFamily: getFontFamilyCss(el.fontFamily),
                    fontSize: `${el.fontSize ?? 18}px`,
                    fontWeight: el.fontWeight ?? "500",
                    color: el.color ?? "#172E23",
                    textAlign: el.textAlign ?? "left",
                    lineHeight: 1.25,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                  className="h-full w-full overflow-hidden"
                >
                  {resolveElementText(el, member)}
                </div>
              )}
            </div>
          );
        })}

        {isSamplePreview && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded-lg border border-[#172E23]/20 bg-white/55 px-4 py-1.5 text-xl font-bold tracking-widest text-[#172E23]/25 uppercase">
              Sample Preview • Not an Official ID
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
