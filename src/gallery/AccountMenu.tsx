import { ChevronDown, LogOut, ShieldOff, UserRoundCheck, UserRoundCog } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AuthState, GoogleAuth } from "../auth/google";

/**
 * Google account controls for private galleries.
 * - Switch account: ends this session (cancels requests, releases photos) and
 *   lets the visitor choose another account.
 * - Disconnect: forgets the sign-in in this tab.
 * - Disconnect and revoke: additionally removes this site's access from the
 *   Google account (Google's revoke endpoint).
 */
export function AccountMenu({ auth, compact }: { auth: AuthState & { auth: GoogleAuth }; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (action: () => unknown) => () => {
    setOpen(false);
    void action();
  };

  return (
    <div ref={ref} className="pg-account">
      <button
        type="button"
        className="pg-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Google account"
        title="Google account"
        onClick={() => setOpen((o) => !o)}
      >
        <UserRoundCheck aria-hidden size={15} strokeWidth={1.6} />
        {!compact && <span>Google</span>}
        <ChevronDown aria-hidden size={13} strokeWidth={1.6} />
      </button>
      {open && (
        <div role="menu" className="pg-account-menu">
          <p className="pg-account-note">Viewing with your Google account (read-only).</p>
          <button type="button" role="menuitem" onClick={run(() => auth.auth.switchAccount())}>
            <UserRoundCog aria-hidden size={15} /> Switch account
          </button>
          <button type="button" role="menuitem" onClick={run(() => auth.auth.clearSession())}>
            <LogOut aria-hidden size={15} /> Disconnect
          </button>
          <button type="button" role="menuitem" onClick={run(() => auth.auth.disconnectGoogle())}>
            <ShieldOff aria-hidden size={15} /> Disconnect and revoke access
          </button>
        </div>
      )}
    </div>
  );
}
