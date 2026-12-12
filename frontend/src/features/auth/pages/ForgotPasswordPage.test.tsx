import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPasswordPage from "./ForgotPasswordPage";

function renderPage() {
    return render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { mutations: { retry: false } },
                })
            }
        >
            <MemoryRouter initialEntries={["/recuperar-senha"]}>
                <ForgotPasswordPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function fillEmail(value = "maria@example.com") {
    fireEvent.change(screen.getByLabelText("E-mail"), {
        target: { value },
    });
}

function submit() {
    fireEvent.click(
        screen.getByRole("button", { name: "Enviar link de recuperação" }),
    );
}

describe("ForgotPasswordPage", () => {
    beforeEach(() => vi.restoreAllMocks());

    it("valida o e-mail antes de chamar a API", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        renderPage();
        fillEmail("email-invalido");
        submit();

        await screen.findByText("Informe um e-mail válido.");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("envia o e-mail normalizado, mostra loading e a resposta genérica", async () => {
        let resolveResponse!: (response: Response) => void;
        const pendingResponse = new Promise<Response>((resolve) => {
            resolveResponse = resolve;
        });
        const message =
            "Se houver uma conta associada a este e-mail, enviaremos um link para redefinir a senha.";
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockReturnValue(pendingResponse);
        renderPage();
        fillEmail("  MARIA@example.com  ");
        submit();

        const loadingButton = await screen.findByRole("button", {
            name: "Enviando...",
        });
        expect(loadingButton).toBeDisabled();
        resolveResponse(
            new Response(JSON.stringify({ message }), { status: 202 }),
        );

        await screen.findByText("Verifique seu e-mail");
        expect(screen.getByText(new RegExp(message))).toBeInTheDocument();
        const body = JSON.parse(fetchSpy.mock.calls[0][1]!.body as string);
        expect(body).toEqual({ email: "MARIA@example.com" });
    });

    it("mostra erro de conexão sem apresentar confirmação falsa", async () => {
        vi.spyOn(globalThis, "fetch").mockRejectedValue(
            new TypeError("offline"),
        );
        renderPage();
        fillEmail();
        submit();

        await screen.findByText(
            "Não foi possível conectar ao servidor. Tente novamente.",
        );
        expect(screen.queryByText("Verifique seu e-mail")).not.toBeInTheDocument();
    });
});
