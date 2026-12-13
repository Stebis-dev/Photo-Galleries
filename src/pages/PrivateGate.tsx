import { ExternalLink, Lock, LogIn, RefreshCw, UserRoundCog } from "lucide-react";
import type { AuthState, GoogleAuth } from "../auth/google";
import { linkButton, MessagePage } from "./MessagePage";

const primaryButton =
  "inline-flex items-center gap-2 bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.2em] text-paper transition hover:bg-ink/85 disabled:cursor-wait disabled:opacity-60";

type Auth = AuthState & { auth: GoogleAuth };

/**
 * Shown before a private gallery is loaded. Nothing from the folder (name,
 * cover, files, config) is requested or displayed until the visitor connects.
 */
export function PrivateGate({ auth, home }: { auth: Auth; home: string }) {
  const expired = auth.status === "expired";
  const busy = auth.status === "authorizing";
  return (
    <MessagePage
      title={expired ? "Reconnect to continue" : "Private gallery"}
      actions={
        <>
          <button type="button" className={primaryButton} disabled={busy} onClick={() => void auth.auth.requestAccessToken()}>
            <LogIn size={15} aria-hidden /> {busy ? "Waiting for Google…" : expired ? "Reconnect with Google" : "Connect with Google"}
          </button>
          <a className={linkButton} href={home}>
            Start page
          </a>
        </>
      }
    >
      <p className="mb-4 flex justify-center text-ink/40">
        <Lock size={22} strokeWidth={1.4} aria-hidden />
      </p>
      <p>
        {expired
          ? "Your Google session has expired. Reconnect to keep viewing this gallery."
          : "This gallery has been shared with selected people. Connect your Google account to view the photos."}
      </p>
      <p className="mt-3 text-sm text-ink/55">Use the Google account that the gallery owner has shared this folder with.</p>
      {auth.error && auth.error.kind !== "unconfigured" && (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {auth.error.message}
        </p>
      )}
      <p className="mt-6 text-xs leading-relaxed text-ink/45">
        Read-only access: the site can view files you can already see in Google Drive. It cannot change or share anything, and your sign-in is
        forgotten when you close this page.{" "}
        <a href={`${import.meta.env.BASE_URL}privacy/`} className="underline underline-offset-2 hover:text-ink">
          Privacy Policy
        </a>{" "}
        ·{" "}
        <a href={`${import.meta.env.BASE_URL}terms/`} className="underline underline-offset-2 hover:text-ink">
          Terms
        </a>
      </p>
    </MessagePage>
  );
}

/** The connected account cannot open the folder (Drive returned 403/404). */
export function AccessDenied({ auth, folderUrl, onRetry, home }: { auth: Auth; folderUrl: string; onRetry: () => void; home: string }) {
  return (
    <MessagePage
      title="No access"
      actions={
        <>
          <button type="button" className={primaryButton} disabled={auth.status === "authorizing"} onClick={() => void auth.auth.switchAccount()}>
            <UserRoundCog size={15} aria-hidden /> Switch Google account
          </button>
          <button type="button" className={linkButton} onClick={onRetry}>
            <RefreshCw size={14} aria-hidden /> Retry
          </button>
          <a className={linkButton} href={folderUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={14} aria-hidden /> Open in Google Drive
          </a>
          <a className={linkButton} href={home}>
            Start page
          </a>
        </>
      }
    >
      <p>You don't have access to this gallery. Make sure you're using the Google account that the gallery owner has shared this folder with.</p>
      <p className="mt-3 text-sm text-ink/55">
        The folder may also have been deleted. Opening it in Google Drive lets you check which account you are using or request access from the
        owner.
      </p>
      {auth.error && (
        <p role="alert" className="mt-5 text-sm text-red-700">
          {auth.error.message}
        </p>
      )}
    </MessagePage>
  );
}

/** Floating notice while a loaded private gallery's token has expired. */
export function ReconnectBar({ auth }: { auth: Auth }) {
  if (auth.status !== "expired" && !(auth.status === "authorizing" && auth.expiresAt)) return null;
  const busy = auth.status === "authorizing";
  return (
    <div role="status" className="pg-reconnect">
      <span>{auth.error?.message ?? "Your Google session has expired. Photos that have not loaded yet need a reconnect."}</span>
      <button type="button" className="pg-button" disabled={busy} onClick={() => void auth.auth.requestAccessToken()}>
        <LogIn size={14} aria-hidden /> {busy ? "Waiting…" : "Reconnect"}
      </button>
    </div>
  );
}
