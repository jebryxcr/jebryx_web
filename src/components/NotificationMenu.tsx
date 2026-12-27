import { useEffect, useId, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { useText } from "@/lib/hooks";
import Notifications from "@/pages/Notifications";
import { IconButton } from "./ui";

export default function NotificationMenu() {
  const tr = useText();
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => {
    setOpen(false);
    container.current?.querySelector("button")?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const position = () => {
      const trigger = container.current?.getBoundingClientRect();
      if (!trigger || !panel.current) return;
      const width = panel.current.offsetWidth;
      const top = Math.min(trigger.bottom + 12, window.innerHeight - 80);
      panel.current.style.top = `${top}px`;
      panel.current.style.left = `${Math.max(12, Math.min(trigger.right - width, window.innerWidth - width - 12))}px`;
      panel.current.style.maxHeight = `${Math.max(0, window.innerHeight - top - 12)}px`;
    };
    position();
    panel.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest("dialog[open]")) return;
      if (!container.current?.contains(target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      close();
    };
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="notification-menu" ref={container}>
      <IconButton
        label={tr("Notificaciones", "Notifications")}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Bell size={19} />
      </IconButton>
      {open && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-labelledby={`${id}-title`}
          tabIndex={-1}
          className="notification-dropdown"
        >
          <div className="notification-dropdown-heading">
            <h2 id={`${id}-title`}>{tr("Notificaciones", "Notifications")}</h2>
            <IconButton label={tr("Cerrar notificaciones", "Close notifications")} onClick={close}>
              <X size={18} />
            </IconButton>
          </div>
          <Notifications compact />
        </div>
      )}
    </div>
  );
}
