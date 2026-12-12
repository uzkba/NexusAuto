import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ResetPasswordPage from "./ResetPasswordPage";

function renderPage(entry = "/redefinir-senha?token=token-da-query") {
    return render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { mutations: { retry: false } },
                })
            }
        >
            <MemoryRouter initialEntries={[entry]}>
                <ResetPasswordPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function fillPasswords(password = "novaSenha123", confirmation = password) {
    fireEvent.change(screen.getByLabelText("Nova senha"), {
        target: { value: password },
    });
    fireEvent.change(screen.getByLabelText("Confirme a nova senha"), {
        target: { value: confirmation },
    });
}

function submit() {
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));
}

describe("ResetPasswordPage", () => {
    beforeEach(() => vi.restoreAllMocks());

    it("orienta uma nova solicitação quando o token não está na URL", () => {
        renderPage("/redefinir-senha");

        expect(screen.getByText("Link inválido ou expirado")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Solicitar novo link" }),
        ).toHaveAttribute("href", "/recuperar-senha");
        expect(
            screen.queryByRole("button", { name: "Redefinir senha" }),
        ).not.toBeInTheDocument();
    });

    it("bloqueia senhas diferentes sem chamar a API", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        renderPage();
        fillPasswords("novaSenha123", "outraSenha123");
        submit();

        await screen.findByText("As senhas não coincidem.");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("aplica a mesma regra de senha forte do cadastro", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        renderPage();
        fillPasswords("somenteletras");
        submit();

        await screen.findByText("A senha deve ter letras e números.");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("usa o token da query string, mostra loading e confirma o reset", async () => {
        let resolveResponse!: (response: Response) => void;
        const pendingResponse = new Promise<Response>((resolve) => {
            resolveResponse = resolve;
        });
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockReturnValue(pendingResponse);
        renderPage();
        fillPasswords();
        submit();

        const loadingButton = await screen.findByRole("button", {
            name: "Redefinindo...",
        });
        expect(loadingButton).toBeDisabled();
        resolveResponse(
            new Response(
                JSON.stringify({ message: "Senha redefinida com sucesso." }),
                { status: 200 },
            ),
        );

        await screen.findByText("Senha redefinida!");
        const [url, options] = fetchSpy.mock.calls[0];
        expect(url).toContain("/auth/reset-password");
        expect(JSON.parse(options!.body as string)).toEqual({
            token: "token-da-query",
            password: "novaSenha123",
        });
    });

    it("mostra o erro quando o token foi recusado pela API", async () => {
        const message =
            "O link de redefinição é inválido ou expirou. Solicite um novo link.";
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(
                JSON.stringify({
                    detail: { code: "invalid_reset_token", message },
                }),
                { status: 400 },
            ),
        );
        renderPage();
        fillPasswords();
        submit();

        await screen.findByText(message);
        expect(screen.queryByText("Senha redefinida!")).not.toBeInTheDocument();
    });
});
