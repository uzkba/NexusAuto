import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "../../../lib/api";
import { SessionProvider } from "../SessionProvider";
import LoginPage from "./LoginPage";

const LOGIN_RESPONSE = {
    access_token: "access-token-em-memoria",
    token_type: "bearer",
    user: {
        id: "4ee50c89-74cf-4e2b-a1f1-e2e6d5ad1c06",
        name: "Maria Silva",
        email: "maria@example.com",
        role: "aluno",
    },
};

function renderPage() {
    return render(
        <MemoryRouter>
            <SessionProvider>
                <LoginPage />
            </SessionProvider>
        </MemoryRouter>,
    );
}

function fillForm() {
    fireEvent.change(screen.getByLabelText("E-mail"), {
        target: { value: "maria@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
        target: { value: "senha1234" },
    });
}

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

describe("LoginPage", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        setAccessToken(null);
        window.localStorage.clear();
    });

    it("entra, mostra loading e mantém o token fora do localStorage", async () => {
        let resolveLogin!: (response: Response) => void;
        const pendingLogin = new Promise<Response>((resolve) => {
            resolveLogin = resolve;
        });
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockReturnValueOnce(pendingLogin);
        renderPage();
        fillForm();

        fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

        expect(
            (screen.getByRole("button", { name: "Entrando..." }) as HTMLButtonElement)
                .disabled,
        ).toBe(true);

        await act(async () => {
            resolveLogin(jsonResponse(LOGIN_RESPONSE));
            await pendingLogin;
        });

        expect(
            await screen.findByRole("heading", { name: "Olá, Maria Silva!" }),
        ).toBeTruthy();
        expect(screen.getByRole("button", { name: "Sair" })).toBeTruthy();
        expect(window.localStorage.length).toBe(0);
        expect(fetchSpy.mock.calls[0][1]?.credentials).toBe("include");
        expect(
            JSON.parse(fetchSpy.mock.calls[0][1]?.body as string),
        ).toEqual({ email: "maria@example.com", password: "senha1234" });
    });

    it("mostra erro de credenciais e permite tentar novamente", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
            jsonResponse({ detail: "E-mail ou senha inválidos." }, 401),
        );
        renderPage();
        fillForm();

        fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

        expect(
            await screen.findByText("E-mail ou senha inválidos."),
        ).toBeTruthy();
        expect(
            (screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement)
                .disabled,
        ).toBe(false);
    });

    it("faz logout no servidor e volta ao formulário", async () => {
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValueOnce(jsonResponse(LOGIN_RESPONSE))
            .mockResolvedValueOnce(new Response(null, { status: 204 }));
        renderPage();
        fillForm();
        fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
        const logoutButton = await screen.findByRole("button", { name: "Sair" });

        fireEvent.click(logoutButton);

        expect(
            await screen.findByRole("button", { name: "Entrar" }),
        ).toBeTruthy();
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(fetchSpy.mock.calls[1][0]).toContain("/auth/logout");
        expect(fetchSpy.mock.calls[1][1]?.method).toBe("POST");
        expect(fetchSpy.mock.calls[1][1]?.credentials).toBe("include");
        expect(window.localStorage.length).toBe(0);
    });
});
