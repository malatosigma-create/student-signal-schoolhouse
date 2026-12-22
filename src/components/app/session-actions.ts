import { createContext, useContext } from "react";

/** Lock and sign-out live in the app shell; pages inside it reach them through this context. */
export type SessionActionsValue = { lock: () => void; signOut: () => Promise<void> };
export const SessionActions = createContext<SessionActionsValue | null>(null);

export function useSessionActions(): SessionActionsValue {
  const value = useContext(SessionActions);
  if (!value) throw new Error("useSessionActions must be used inside the app shell");
  return value;
}
