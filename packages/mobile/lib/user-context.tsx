import { createContext, useContext } from "react";

const UserIdContext = createContext<string>("");

export const UserIdProvider = UserIdContext.Provider;

export function useUserId(): string {
  const id = useContext(UserIdContext);
  if (!id) throw new Error("useUserId must be used within UserIdProvider");
  return id;
}
