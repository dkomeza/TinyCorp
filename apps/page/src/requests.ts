import type { HaveRead, NewChannel, NewMessage } from "@tinycorp/shared/api";
import type { Message, Recorded } from "@tinycorp/shared/events";
import { useEffect, useState } from "react";

/** Loads again whenever `version` changes, and keeps what it had until the new answer is in. */
export function useLoaded<T>(url: string, version: string): { data?: T; error?: string } {
  const [result, setResult] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    const abort = new AbortController();
    request(url, { signal: abort.signal })
      .then(async (response) => {
        const data = (await response.json()) as T;
        if (!abort.signal.aborted) setResult({ data });
      })
      .catch((error: Error) => {
        if (!abort.signal.aborted) setResult(({ data }) => ({ data, error: error.message }));
      });
    return () => abort.abort();
  }, [url, version]);
  return result;
}

export async function loadMessage(id: number): Promise<Recorded<Message>> {
  const response = await request(`/messages/${id}`, {});
  return response.json();
}

// These throw with the office's own explanation when it refuses.
export const sendMessage = (message: NewMessage) => post("/messages", message);
export const haveRead = (read: HaveRead) => post("/read", read);
export const createChannel = (channel: NewChannel) => post("/channels", channel);

async function post(url: string, body: unknown): Promise<void> {
  await request(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

async function request(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, init).catch(() => {
    throw new Error("The office can't be reached");
  });
  if (!response.ok) throw new Error(await response.text());
  return response;
}
