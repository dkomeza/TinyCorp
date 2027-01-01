import type { PageUpdate, Signals } from "@tinycorp/shared/api";
import { applyEvent, type OfficeState } from "@tinycorp/shared/state";
import { useEffect, useState } from "react";

/** The office as it is right now. Without a connection, this is how it was last, except that nobody is known to be replying. */
export function useOffice() {
  const [state, setState] = useState<OfficeState>();
  const [signals, setSignals] = useState<Signals>();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // The browser reconnects by itself. The office then starts over with how everything is, so nothing is missed.
    const updates = new EventSource("/updates");
    updates.onopen = () => setConnected(true);
    updates.onerror = () => {
      setConnected(false);
      setSignals((current) => current && { ...current, replying: {} });
    };
    updates.onmessage = ({ data }) => {
      const update = JSON.parse(data) as PageUpdate;
      if (update.kind === "event") setState((current) => current && applyEvent(current, update.event));
      else setSignals(update.signals);
      if (update.kind === "now") setState(update.state);
    };
    return () => updates.close();
  }, []);

  return { state, signals, connected };
}
