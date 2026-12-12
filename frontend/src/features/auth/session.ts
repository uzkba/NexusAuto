import { createContext, useContext } from "react";
import type { AuthUser, LoginPayload } from "./api";

export interface SessionContextValue {
    user: AuthUser | null;
    accessToken: string | null;
    login: (payload: LoginPayload) => Promise<void>;
    logout: () => Promise<void>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useAuth(): SessionContextValue {
    const context = useContext(SessionContext);
    if (!context) {
        throw new Error("useAuth deve ser usado dentro de SessionProvider.");
    }
    return context;
}
