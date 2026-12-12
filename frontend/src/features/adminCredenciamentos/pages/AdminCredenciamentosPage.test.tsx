import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthRole, AuthUser } from "../../auth/api";
import { SessionContext } from "../../auth/session";
import type { AdminAccreditation } from "../api";
import AdminCredenciamentosPage from "./AdminCredenciamentosPage";

const ITEM: AdminAccreditation = {
    id: 7,
    instructor_id: "11111111-1111-4111-8111-111111111111",
    instructor_name: "Carlos Mendes",
    accreditation_number: "DET-1234",
    submitted_at: "2026-01-02T12:30:00Z",
    has_document: true,
};

const DOCUMENT = {
    url: "https://signed.test/document?signature=secret",
    expires_in: 300,
};

function makeResponse(body: unknown, status = 200): Response {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    } as Response;
}

function stubAdminApi(items: AdminAccreditation[] = [ITEM]) {
    const fetchMock = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            if (init?.method === "PATCH") {
                const payload = JSON.parse(String(init.body)) as {
                    decision: "aprovado" | "rejeitado";
                    rejection_reason?: string;
                };
                return makeResponse({
                    id: ITEM.id,
                    instructor_id: ITEM.instructor_id,
                    status: payload.decision,
                    rejection_reason: payload.rejection_reason ?? null,
                    reviewed_by: "admin-id",
                    reviewed_at: "2026-01-02T13:00:00Z",
                });
            }
            if (url.endsWith("/documento")) {
                return makeResponse(DOCUMENT);
            }
            if (url.includes("/admin/credenciamentos")) {
                return makeResponse(items);
            }
            throw new Error(`Unexpected fetch URL: ${url}`);
        },
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

function renderPage(role: AuthRole | null = "admin") {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    const user: AuthUser | null = role
        ? {
              id: "user-id",
              name: "Usuário Teste",
              email: "user@test.dev",
              role,
          }
        : null;

    render(
        <QueryClientProvider client={queryClient}>
            <SessionContext.Provider
                value={{
                    user,
                    accessToken: user ? "access-token" : null,
                    login: vi.fn(),
                    logout: vi.fn(),
                }}
            >
                <MemoryRouter initialEntries={["/admin/credenciamentos"]}>
                    <AdminCredenciamentosPage />
                </MemoryRouter>
            </SessionContext.Provider>
        </QueryClientProvider>,
    );
}

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("Administração de credenciamentos", () => {
    it.each(["aluno", "instrutor"] as const)(
        "não carrega dados nem exibe a fila para %s",
        (role) => {
            const fetchMock = stubAdminApi();

            renderPage(role);

            expect(
                screen.getByText(
                    "Esta página está disponível somente para administradores.",
                ),
            ).toBeTruthy();
            expect(screen.queryByText("Carlos Mendes")).toBeNull();
            expect(fetchMock).not.toHaveBeenCalled();
        },
    );

    it("mostra carregamento e depois o estado vazio", async () => {
        let resolveResponse!: (response: Response) => void;
        const pendingResponse = new Promise<Response>((resolve) => {
            resolveResponse = resolve;
        });
        vi.stubGlobal("fetch", vi.fn(() => pendingResponse));

        renderPage();

        expect(screen.getByText("Carregando credenciamentos...")).toBeTruthy();
        resolveResponse(makeResponse([]));
        expect(
            await screen.findByText("Nenhum credenciamento pendente"),
        ).toBeTruthy();
    });

    it("mostra erro de listagem e permite tentar novamente", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(makeResponse({ detail: "Erro" }, 500));
        vi.stubGlobal("fetch", fetchMock);

        renderPage();

        expect(
            await screen.findByText(
                "Não foi possível carregar os credenciamentos.",
            ),
        ).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", { name: "Tentar novamente" }),
        );
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    });

    it("lista os dados e abre a URL assinada para visualizar ou baixar", async () => {
        const fetchMock = stubAdminApi();
        const openMock = vi.fn();
        vi.stubGlobal("open", openMock);

        renderPage();

        expect(await screen.findByText("Carlos Mendes")).toBeTruthy();
        expect(screen.getByText("DET-1234")).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", {
                name: "Visualizar / baixar documento",
            }),
        );

        await waitFor(() =>
            expect(openMock).toHaveBeenCalledWith(
                DOCUMENT.url,
                "_blank",
                "noopener,noreferrer",
            ),
        );
        expect(
            fetchMock.mock.calls.some(([input]) =>
                String(input).endsWith(
                    `/admin/credenciamentos/${ITEM.id}/documento`,
                ),
            ),
        ).toBe(true);
    });

    it("exige confirmação para aprovar, envia PATCH e remove o item com feedback", async () => {
        const fetchMock = stubAdminApi();
        const confirmMock = vi
            .fn()
            .mockReturnValueOnce(false)
            .mockReturnValueOnce(true);
        vi.stubGlobal("confirm", confirmMock);

        renderPage();

        const approveButton = await screen.findByRole("button", {
            name: "Aprovar",
        });
        fireEvent.click(approveButton);
        expect(confirmMock).toHaveBeenCalledTimes(1);
        expect(
            fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH"),
        ).toBe(false);

        fireEvent.click(approveButton);
        expect(
            await screen.findByText(
                "Credenciamento de Carlos Mendes aprovado com sucesso.",
            ),
        ).toBeTruthy();
        const patchCall = fetchMock.mock.calls.find(
            ([, init]) => init?.method === "PATCH",
        );
        expect(patchCall).toBeDefined();
        expect(String(patchCall?.[0])).toContain(
            `/admin/credenciamentos/${ITEM.id}`,
        );
        expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
            decision: "aprovado",
        });
        expect(
            await screen.findByText("Nenhum credenciamento pendente"),
        ).toBeTruthy();
    });

    it("valida o motivo, confirma a rejeição e envia o texto normalizado", async () => {
        const fetchMock = stubAdminApi();
        vi.stubGlobal("confirm", vi.fn().mockReturnValue(true));

        renderPage();

        fireEvent.click(
            await screen.findByRole("button", { name: "Rejeitar" }),
        );
        const reasonInput = screen.getByLabelText(/Motivo da rejeição/);
        fireEvent.change(reasonInput, { target: { value: "   " } });
        fireEvent.click(
            screen.getByRole("button", { name: "Confirmar rejeição" }),
        );

        expect(
            await screen.findByText("Informe o motivo da rejeição."),
        ).toBeTruthy();
        expect(
            fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH"),
        ).toBe(false);

        fireEvent.change(reasonInput, {
            target: { value: "  Comprovante ilegível.  " },
        });
        fireEvent.click(
            screen.getByRole("button", { name: "Confirmar rejeição" }),
        );

        expect(
            await screen.findByText(
                "Credenciamento de Carlos Mendes rejeitado com sucesso.",
            ),
        ).toBeTruthy();
        const patchCall = fetchMock.mock.calls.find(
            ([, init]) => init?.method === "PATCH",
        );
        expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
            decision: "rejeitado",
            rejection_reason: "Comprovante ilegível.",
        });
        expect(window.confirm).toHaveBeenCalledOnce();
    });
});
