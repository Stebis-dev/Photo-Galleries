import { LogIn } from "lucide-react";
import { useEffect, useMemo } from "react";
import { buildPageUrl, driveFolderUrl, parseGallerySource } from "../drive/url";
import { AccountMenu } from "../gallery/AccountMenu";
import { GallerySkeleton } from "../gallery/GallerySkeleton";
import { GalleryView } from "../gallery/GalleryView";
import { useGallery } from "../gallery/useGallery";
import { linkButton, MessagePage } from "./MessagePage";
import { AccessDenied, PrivateGate, ReconnectBar } from "./PrivateGate";

const home = import.meta.env.BASE_URL;

export function GalleryPage() {
  const source = useMemo(() => parseGallerySource(window.location.search), []);
  const state = useGallery(source);
  const isPrivate = state.access === "private";

  useEffect(() => {
    if (state.status !== "ready") return;
    const { config, configWarnings } = state.gallery;
    document.title = config.title || state.gallery.folderName;
    document.body.style.background = config.appearance.backgroundColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", config.appearance.backgroundColor);
    // Warnings come from our own validator (field names), never raw responses or tokens.
    if (configWarnings.length) console.warn("Gallery configuration warnings:\n" + configWarnings.join("\n"));
  }, [state.status, state.status === "ready" ? state.gallery : null]);

  // Back to neutral colours when private content is cleared (switch account, disconnect).
  useEffect(() => {
    if (state.status === "ready") return;
    document.title = isPrivate ? "Private gallery" : "Gallery";
    document.body.style.background = "";
  }, [state.status, isPrivate]);

  if (!source) {
    return (
      <MessagePage
        title="Gallery link incomplete"
        actions={
          <a className={linkButton} href={home}>
            Go to the start page
          </a>
        }
      >
        This link does not contain a valid gallery folder. Ask the sender for the complete link.
      </MessagePage>
    );
  }

  if (state.needsAuth) return <PrivateGate auth={state.auth} home={home} />;

  if (state.status === "error") {
    const { error } = state;
    if (isPrivate && source.kind === "drive" && (error.kind === "accessDenied" || error.kind === "trashed" || error.kind === "notAFolder")) {
      return <AccessDenied auth={state.auth} folderUrl={driveFolderUrl(source)} onRetry={state.reload} home={home} />;
    }
    // A public link that fails anonymously may be a private folder: offer to try with Google.
    const offerPrivate =
      !isPrivate &&
      source.kind === "drive" &&
      state.auth.auth.configured &&
      (error.kind === "notFound" || error.kind === "forbidden" || error.kind === "missingApiKey");
    const privateUrl = source.kind === "drive" ? buildPageUrl("gallery", { ...source, access: "private" }, window.location.origin, home) : "";
    return (
      <MessagePage
        title={error.kind === "privateUnavailable" ? "Private gallery unavailable" : "This gallery could not be opened"}
        actions={
          <>
            {offerPrivate && (
              <a className={linkButton} href={privateUrl}>
                <LogIn size={14} aria-hidden /> Connect with Google
              </a>
            )}
            {error.retryable && (
              <button type="button" className={linkButton} onClick={state.reload}>
                Try again
              </button>
            )}
            <a className={linkButton} href={home}>
              Start page
            </a>
          </>
        }
      >
        {error.friendlyMessage}
        {offerPrivate && <p className="mt-3 text-sm text-ink/55">If the owner shared this gallery with your Google account only, connect to view it.</p>}
      </MessagePage>
    );
  }

  if (state.status !== "ready") return <GallerySkeleton />;

  return (
    <GalleryView
      gallery={state.gallery}
      config={state.gallery.config}
      viewport={{ vh: "1svh", heightPx: window.innerHeight }}
      barActions={isPrivate ? <AccountMenu auth={state.auth} /> : undefined}
      overlay={isPrivate ? <ReconnectBar auth={state.auth} /> : undefined}
      imageEpoch={state.authEpoch}
    />
  );
}
