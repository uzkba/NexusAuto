import { useCallback, useMemo, useState, type ReactNode } from "react";
import { setAccessToken } from "../../lib/api";
import {
    loginUser,
    logoutUser,
    type AuthSession,
    type LoginPayload,
} from "./api";
import { SessionContext } from "./session";

export function SessionProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<AuthSession | null>(null);

    const login = useCallback(async (payload: LoginPayload) => {
        const nextSession = await loginUser(payload);
        setAccessToken(nextSession.access_token);
        setSession(nextSession);
    }, []);

    const logout = useCallback(async () => {
        try {
            await logoutUser();
        } finally {
            setAccessToken(null);
            setSession(null);
        }
    }, []);

    const value = useMemo(
        () => ({
            user: session?.user ?? null,
            accessToken: session?.access_token ?? null,
            login,
            logout,
        }),
        [session, login, logout],
    );

    return (
        <SessionContext.Provider value={value}>
            {children}
        </SessionContext.Provider>
    );
}
