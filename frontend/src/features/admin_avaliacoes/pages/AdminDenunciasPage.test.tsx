import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "../../../lib/api";
import type { AuthRole } from "../../auth/api";
import { SessionContext, type SessionContextValue } from "../../auth/session";
import type { AdminReviewReport } from "../api";
import AdminDenunciasPage from "./AdminDenunciasPage";

const report: AdminReviewReport = {
    id: 10,
    reason: "Comentário ofensivo",
    created_at: "2026-12-01T12:00:00Z",
    review: {
        id: 42,
        rating: 1,
        comment: "Comentário que precisa de análise.",
        author: { id: "author-id", display_name: "João Autor" },
        instructor: { id: "instructor-id", display_name: "Carlos Instrutor" },
    },
    reporter: { id: "reporter-id", display_name: "Maria Denunciante" },
};

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

function renderPage(role: AuthRole | null = "admin") {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    const session: SessionContextValue = {
        user: role
            ? {
                  id: "user-id",
                  name: "Usuário Teste",
                  email: "user@example.com",
                  role,
              }
            : null,
        accessToken: role ? "access-token" : null,
        login: vi.fn(),
        logout: vi.fn(),
    };

    render(
        <QueryClientProvider client={queryClient}>
            <SessionContext.Provider value={session}>
                <MemoryRouter initialEntries={["/admin/denuncias"]}>
                    <Routes>
                        <Route
                            path="/admin/denuncias"
                            element={<AdminDenunciasPage />}
                        />
                        <Route path="/login" element={<h1>Página de entrada</h1>} />
                    </Routes>
                </MemoryRouter>
            </SessionContext.Provider>
        </QueryClientProvider>,
    );
}

afterEach(() => {
    cleanup();
    setAccessToken(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("AdminDenunciasPage", () => {
    it("lista motivo, comentário, nota, autor, instrutor e denunciante", async () => {
        const fetchMock = vi.fn().mockResolvedValue(jsonResponse([report]));
        vi.stubGlobal("fetch", fetchMock);

        renderPage();

        expect(
            await screen.findByRole("heading", { name: "Comentário ofensivo" }),
        ).toBeTruthy();
        expect(screen.getByText("Nota: 1 de 5 estrelas")).toBeTruthy();
        expect(
            screen.getByText("Comentário que precisa de análise.", { exact: false }),
        ).toBeTruthy();
        expect(screen.getByText("João Autor")).toBeTruthy();
        expect(screen.getByText("Carlos Instrutor")).toBeTruthy();
        expect(screen.getByText("Maria Denunciante")).toBeTruthy();
        expect(String(fetchMock.mock.calls[0][0])).toContain("/admin/denuncias");
    });

    it("mostra carregamento e depois o estado vazio", async () => {
        let resolveRequest!: (response: Response) => void;
        const pendingRequest = new Promise<Response>((resolve) => {
            resolveRequest = resolve;
        });
        vi.stubGlobal("fetch", vi.fn().mockReturnValue(pendingRequest));

        renderPage();

        expect(screen.getByText("Carregando denúncias...")).toBeTruthy();
        await act(async () => {
            resolveRequest(jsonResponse([]));
            await pendingRequest;
        });
        expect(await screen.findByText("Nenhuma denúncia ativa")).toBeTruthy();
        expect(
            screen.getByText("Não há avaliações visíveis aguardando moderação."),
        ).toBeTruthy();
    });

    it("mostra erro de carregamento e permite tentar novamente", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({ detail: "Falha temporária." }, 500),
            )
            .mockResolvedValueOnce(jsonResponse([]));
        vi.stubGlobal("fetch", fetchMock);

        renderPage();

        expect(
            await screen.findByText("Não foi possível carregar as denúncias."),
        ).toBeTruthy();
        expect(screen.getByText("Falha temporária.")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));

        expect(await screen.findByText("Nenhuma denúncia ativa")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("mantém a avaliação, mostra loading e remove apenas a denúncia resolvida", async () => {
        const otherReport = {
            ...report,
            id: 11,
            reason: "Outra denúncia pendente",
            review: { ...report.review, id: 43 },
        };
        let resolvePatch!: (response: Response) => void;
        const pendingPatch = new Promise<Response>((resolve) => {
            resolvePatch = resolve;
        });
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse([report, otherReport]))
            .mockReturnValueOnce(pendingPatch);
        vi.stubGlobal("fetch", fetchMock);

        renderPage();
        const keepButton = await screen.findByRole("button", {
            name: "Manter avaliação da denúncia 10",
        });
        fireEvent.click(keepButton);

        expect(keepButton.textContent).toBe("Mantendo...");
        expect((keepButton as HTMLButtonElement).disabled).toBe(true);
        expect(
            (screen.getByRole("button", {
                name: "Ocultar avaliação da denúncia 11",
            }) as HTMLButtonElement).disabled,
        ).toBe(true);

        await act(async () => {
            resolvePatch(
                jsonResponse({
                    report_id: 10,
                    review_id: 42,
                    action: "manter",
                    hidden: false,
                    resolved_reports: 1,
                }),
            );
            await pendingPatch;
        });

        expect(
            await screen.findByText("Denúncia resolvida e avaliação mantida."),
        ).toBeTruthy();
        expect(screen.queryByText("Comentário ofensivo")).toBeNull();
        expect(screen.getByText("Outra denúncia pendente")).toBeTruthy();
        const [, patchInit] = fetchMock.mock.calls[1];
        expect(patchInit.method).toBe("PATCH");
        expect(JSON.parse(patchInit.body as string)).toEqual({ action: "manter" });
    });

    it("oculta a avaliação e remove todas as denúncias ativas dela", async () => {
        const sameReviewReport = {
            ...report,
            id: 11,
            reason: "Segunda denúncia da mesma avaliação",
        };
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse([report, sameReviewReport]))
            .mockResolvedValueOnce(
                jsonResponse({
                    report_id: 10,
                    review_id: 42,
                    action: "ocultar",
                    hidden: true,
                    resolved_reports: 2,
                }),
            );
        vi.stubGlobal("fetch", fetchMock);

        renderPage();
        fireEvent.click(
            await screen.findByRole("button", {
                name: "Ocultar avaliação da denúncia 10",
            }),
        );

        expect(
            await screen.findByText(
                "Avaliação ocultada e denúncias ativas resolvidas.",
            ),
        ).toBeTruthy();
        expect(screen.queryByText("Comentário ofensivo")).toBeNull();
        expect(screen.queryByText("Segunda denúncia da mesma avaliação")).toBeNull();
        expect(screen.getByText("Nenhuma denúncia ativa")).toBeTruthy();
        const [, patchInit] = fetchMock.mock.calls[1];
        expect(patchInit.method).toBe("PATCH");
        expect(JSON.parse(patchInit.body as string)).toEqual({ action: "ocultar" });
    });

    it("mostra erro da ação e mantém a denúncia disponível", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse([report]))
            .mockResolvedValueOnce(
                jsonResponse({ detail: "A avaliação já está oculta." }, 409),
            );
        vi.stubGlobal("fetch", fetchMock);

        renderPage();
        const keepButton = await screen.findByRole("button", {
            name: "Manter avaliação da denúncia 10",
        });
        fireEvent.click(keepButton);

        expect(
            await screen.findByText("A avaliação já está oculta."),
        ).toBeTruthy();
        expect(screen.getByText("Comentário ofensivo")).toBeTruthy();
        expect((keepButton as HTMLButtonElement).disabled).toBe(false);
    });

    it("bloqueia usuário autenticado sem papel admin sem consultar a API", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        renderPage("aluno");

        expect(screen.getByRole("heading", { name: "Acesso restrito" })).toBeTruthy();
        expect(
            screen.getByText(
                "Apenas administradores podem moderar avaliações denunciadas.",
            ),
        ).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("redireciona visitante não autenticado para o login", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        renderPage(null);

        expect(screen.getByRole("heading", { name: "Página de entrada" })).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
