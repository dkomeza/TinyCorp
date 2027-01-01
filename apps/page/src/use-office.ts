import type { PageUpdate } from "@tinycorp/shared/api";
import { applyEvent, type OfficeState } from "@tinycorp/shared/state";
import { useEffect, useState } from "react";

/** The office as it is right now. Without a connection, `state` is how it was last. */
export function useOffice() {
  const [state, setState] = useState<OfficeState>();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // The browser reconnects by itself. The office then starts over with how everything is, so nothing is missed.
    const updates = new EventSource("/updates");
    updates.onopen = () => setConnected(true);
    updates.onerror = () => setConnected(false);
    updates.onmessage = ({ data }) => {
      const update = JSON.parse(data) as PageUpdate;
      setState((current) => (update.kind === "now" ? update.state : current && applyEvent(current, update.event)));
    };
    return () => updates.close();
  }, []);

  return { state, connected };
}
