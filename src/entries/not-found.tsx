import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/cormorant-garamond";
import "../styles/base.css";
import { linkButton, MessagePage } from "../pages/MessagePage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MessagePage
      title="Page not found"
      actions={
        <a className={linkButton} href={import.meta.env.BASE_URL}>
          Go to the start page
        </a>
      }
    >
      Gallery links look like <code>…/gallery/?folder=…</code>. Check that the whole link was copied.
    </MessagePage>
  </StrictMode>,
);
