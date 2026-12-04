"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

export interface MemberActionMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  tone?: "default" | "danger";
  dividerBefore?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

interface MemberActionsDropdownProps {
  recordTitle: string;
  items: MemberActionMenuItem[];
}

export function MemberActionsDropdown({
  recordTitle,
  items,
}: MemberActionsDropdownProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = menu?.offsetWidth || 224;
    const menuHeight = menu?.offsetHeight || items.length * 38 + 16;

    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < menuHeight + 12 && rect.top > menuHeight + 12;

    const rawTop = openUpward ? rect.top - menuHeight - 6 : rect.bottom + 6;
    const top = Math.max(
      8,
      Math.min(rawTop, window.innerHeight - menuHeight - 8)
    );

    const rawLeft = rect.right - menuWidth;
    const left = Math.max(
      8,
      Math.min(rawLeft, window.innerWidth - menuWidth - 8)
    );

    setCoords({ top, left });
  }, [items.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const firstEnabled = menuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]:not([disabled])'
    );
    firstEnabled?.focus();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        closeMenu(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu(true);
      }
    };

    const handleScrollOrResize = () => updatePosition();

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open, closeMenu, updatePosition]);

  if (items.length === 0) return null;

  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      ) ?? []
    );
    if (buttons.length === 0) return;
    const currentIndex = buttons.indexOf(
      document.activeElement as HTMLButtonElement
    );

    if (e.key === "ArrowDown") {
      e.preventDefault();
      buttons[(currentIndex + 1) % buttons.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      buttons[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      buttons[buttons.length - 1]?.focus();
    } else if (e.key === "Tab") {
      closeMenu(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`More actions for ${recordTitle}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#172E23]/15 bg-white text-[#172E23] transition-colors hover:bg-[#F5F4EE] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#172E23]"
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={`Actions for ${recordTitle}`}
            onKeyDown={handleMenuKeyDown}
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
            }}
            className="z-50 w-56 rounded-2xl border border-[#172E23]/15 bg-white p-1.5 shadow-xl"
          >
            {items.map((item) => (
              <div key={item.id}>
                {item.dividerBefore && (
                  <div
                    role="separator"
                    className="my-1 border-t border-[#172E23]/10"
                  />
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    closeMenu(false);
                    item.onSelect();
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors focus:outline-none disabled:cursor-not-allowed disabled:opacity-45 ${
                    item.tone === "danger"
                      ? "text-red-700 hover:bg-red-50 focus-visible:bg-red-50"
                      : "text-[#172E23] hover:bg-[#F5F4EE] focus-visible:bg-[#F5F4EE]"
                  }`}
                >
                  {item.icon && (
                    <span className="shrink-0 opacity-85" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <span className="truncate">{item.label}</span>
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
