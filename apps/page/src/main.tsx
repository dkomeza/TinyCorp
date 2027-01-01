import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useOpen } from "./address.ts";
import { OpenConversation } from "./conversation.tsx";
import { useNotifications } from "./notifications.ts";
import { OfficeSidebar } from "./sidebar.tsx";
import { useOffice } from "./use-office.ts";

function Page() {
  const { state, connected } = useOffice();
  useNotifications(state);
  const open = useOpen();
  return (
    <SidebarProvider className="h-svh">
      {state && <OfficeSidebar state={state} open={open.conversation} />}
      <SidebarInset className="min-w-0">
        {!connected && (
          <div className="p-2">
            <Alert role="status">
              <AlertTitle>Not connected to the office</AlertTitle>
              {state && <AlertDescription>This is how it was last.</AlertDescription>}
            </Alert>
          </div>
        )}
        {state && <OpenConversation state={state} open={open} connected={connected} />}
      </SidebarInset>
    </SidebarProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
