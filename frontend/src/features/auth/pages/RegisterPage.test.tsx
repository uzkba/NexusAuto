import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RegisterPage from "./RegisterPage";

function renderPage() {
    return render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { mutations: { retry: false } },
                })
            }
        >
            <MemoryRouter>
                <RegisterPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function fillValidForm() {
    fireEvent.change(screen.getByLabelText("Nome completo"), {
        target: { value: "Maria Silva" },
    });
    fireEvent.change(screen.getByLabelText("E-mail"), {
        target: { value: "maria@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Senha"), {
        target: { value: "senha1234" },
    });
}

const submit = () =>
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

describe("RegisterPage", () => {
    beforeEach(() => vi.restoreAllMocks());

    it("bloqueia o envio sem aceitar os termos", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        renderPage();
        fillValidForm();
        submit();

        await screen.findByText(/aceitar os termos/i);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("mostra erro amigável quando o e-mail já existe", async () => {
        vi.spyOn(globalThis, "fetch").mockResolvedValue(
            new Response(
                JSON.stringify({
                    detail: {
                        code: "email_already_registered",
                        message: "Este e-mail já está cadastrado.",
                    },
                }),
                { status: 409 },
            ),
        );
        renderPage();
        fillValidForm();
        fireEvent.click(screen.getByRole("checkbox"));
        submit();

        await screen.findByText(/já está cadastrado/i);
    });

    it("envia o papel escolhido e mostra a confirmação", async () => {
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue(
                new Response(
                    JSON.stringify({
                        id: "1",
                        name: "Maria Silva",
                        email: "maria@example.com",
                        role: "instrutor",
                    }),
                    { status: 201 },
                ),
            );
        renderPage();
        fillValidForm();
        fireEvent.click(screen.getByLabelText("Sou instrutor"));
        fireEvent.click(screen.getByRole("checkbox"));
        submit();

        await screen.findByText("Conta criada!");
        const body = JSON.parse(fetchSpy.mock.calls[0][1]!.body as string);
        expect(body.role).toBe("instrutor");
        expect(body.accepted_terms).toBe(true);
    });
});
