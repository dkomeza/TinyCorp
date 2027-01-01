import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { useOpen } from "./address.ts";
import { OpenConversation } from "./conversation.tsx";
import { useNotifications } from "./notifications.ts";
import { Sidebar } from "./sidebar.tsx";
import { useOffice } from "./use-office.ts";

function Page() {
  const { state, connected } = useOffice();
  useNotifications(state);
  const open = useOpen();
  return (
    <>
      <h1>TinyCorp</h1>
      {!connected && (
        <p className="disconnected" role="status">
          Not connected to the office. {state && "This is how it was last."}
        </p>
      )}
      {state && (
        <div className="office">
          <Sidebar state={state} open={open.conversation} />
          <OpenConversation state={state} open={open} connected={connected} />
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
