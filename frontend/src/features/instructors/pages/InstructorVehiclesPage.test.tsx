import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setAccessToken } from "../../../lib/api";
import type { AuthRole } from "../../auth/api";
import LoginPage from "../../auth/pages/LoginPage";
import { SessionContext, type SessionContextValue } from "../../auth/session";
import type { CategoryVehicleAlert, InstructorVehicle } from "../types";
import InstructorVehiclesPage from "./InstructorVehiclesPage";

const ALERT_B_MISSING_CARRO: CategoryVehicleAlert = {
    code: "missing_vehicle_for_category",
    category: "B",
    missing_vehicle_type: "carro",
    message:
        "Você declarou a categoria B, mas ainda não cadastrou nenhum veículo do tipo carro.",
};

const CAR_VEHICLE: InstructorVehicle = {
    id: 1,
    type: "carro",
    brand_model: "VW Polo 1.0",
    year: 2023,
    transmission: "manual",
    dual_control: true,
    category: "B",
};

const MOTO_VEHICLE: InstructorVehicle = {
    id: 2,
    type: "moto",
    brand_model: "Honda CG 160",
    year: 2022,
    transmission: "automatico",
    dual_control: false,
    category: "A",
};

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

function makeSession(role: AuthRole | null): SessionContextValue {
    return {
        user: role
            ? {
                  id: "instructor-uuid-1",
                  name: "Carlos Instrutor",
                  email: "carlos@example.com",
                  role,
              }
            : null,
        accessToken: role ? "access-token" : null,
        login: vi.fn(),
        logout: vi.fn(),
    };
}

function renderVehiclesPage(role: AuthRole | null = "instrutor") {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    const session = makeSession(role);

    return render(
        <QueryClientProvider client={queryClient}>
            <SessionContext.Provider value={session}>
                <MemoryRouter initialEntries={["/instrutor/veiculos"]}>
                    <Routes>
                        <Route
                            path="/instrutor/veiculos"
                            element={<InstructorVehiclesPage />}
                        />
                        <Route
                            path="/login"
                            element={<h1>Página de entrada</h1>}
                        />
                        <Route
                            path="/instrutores"
                            element={<h1>Busca de instrutores</h1>}
                        />
                        <Route
                            path="/instrutores/:id"
                            element={<h1>Perfil público</h1>}
                        />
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

describe("InstructorVehiclesPage (11.1 · CRUD de veículos do instrutor)", () => {
    it("redireciona visitante não autenticado para /login sem consultar a API", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage(null);

        expect(
            screen.getByRole("heading", { name: "Página de entrada" }),
        ).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("bloqueia usuário não instrutor com mensagem de acesso restrito sem consultar a API", () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("aluno");

        expect(
            screen.getByRole("heading", { name: "Acesso restrito" }),
        ).toBeTruthy();
        expect(
            screen.getByText("Apenas instrutores podem gerenciar veículos."),
        ).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("mostra estado de carregamento e depois estado vazio", async () => {
        let resolveRequest!: (response: Response) => void;
        const pendingRequest = new Promise<Response>((resolve) => {
            resolveRequest = resolve;
        });
        vi.stubGlobal("fetch", vi.fn().mockReturnValue(pendingRequest));

        renderVehiclesPage("instrutor");

        expect(screen.getByText("Carregando veículos...")).toBeTruthy();

        await act(async () => {
            resolveRequest(jsonResponse({ items: [] }));
            await pendingRequest;
        });

        expect(
            await screen.findByText("Nenhum veículo cadastrado ainda."),
        ).toBeTruthy();
    });

    it("mostra erro ao carregar e permite tentar novamente", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(
                jsonResponse({ detail: "Serviço indisponível." }, 500),
            )
            .mockResolvedValueOnce(jsonResponse({ items: [CAR_VEHICLE] }));
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");

        expect(
            await screen.findByText("Não foi possível carregar os veículos."),
        ).toBeTruthy();
        expect(screen.getByText("Serviço indisponível.")).toBeTruthy();

        fireEvent.click(
            screen.getByRole("button", { name: "Tentar novamente" }),
        );

        expect(await screen.findByText("VW Polo 1.0")).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("lista veículos cadastrados com tipo, modelo, ano, câmbio, duplo comando e categoria", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(
                jsonResponse({ items: [CAR_VEHICLE, MOTO_VEHICLE] }),
            );
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");

        expect(await screen.findByText("VW Polo 1.0")).toBeTruthy();
        expect(screen.getByText("Honda CG 160")).toBeTruthy();
        expect(
            screen.getByText("2023 · Manual · Duplo comando: Sim"),
        ).toBeTruthy();
        expect(
            screen.getByText("2022 · Automático · Duplo comando: Não"),
        ).toBeTruthy();
        expect(screen.getByLabelText("Categoria B")).toBeTruthy();
        expect(screen.getByLabelText("Categoria A")).toBeTruthy();
        expect(
            screen.getByRole("link", { name: "Meus veículos" }),
        ).toBeTruthy();
    });

    it("valida campos obrigatórios antes de enviar o cadastro", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(jsonResponse({ items: [] }));
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");
        await screen.findByText("Nenhum veículo cadastrado ainda.");

        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar veículo" }),
        );

        expect(
            screen.getByText("Informe o tipo de veículo (carro ou moto)."),
        ).toBeTruthy();
        expect(
            screen.getByText("Informe a marca e o modelo do veículo."),
        ).toBeTruthy();
        expect(screen.getByText("Informe o ano do veículo.")).toBeTruthy();
        expect(
            screen.getByText(
                "Informe o tipo de câmbio (manual ou automático).",
            ),
        ).toBeTruthy();
        expect(
            screen.getByText("Informe se o veículo possui duplo comando."),
        ).toBeTruthy();

        // Only the initial GET was called, no POST
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("cadastra veículo com sucesso, exibe categoria derivada e atualiza a lista", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ items: [] }))
            .mockResolvedValueOnce(jsonResponse(CAR_VEHICLE, 201))
            .mockResolvedValueOnce(jsonResponse({ items: [CAR_VEHICLE] }));
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");
        await screen.findByText("Nenhum veículo cadastrado ainda.");

        fireEvent.change(screen.getByLabelText(/Tipo/i), {
            target: { value: "carro" },
        });
        expect(screen.getByText("Categoria B")).toBeTruthy();

        fireEvent.change(screen.getByLabelText(/Marca\/Modelo/i), {
            target: { value: "VW Polo 1.0" },
        });
        fireEvent.change(screen.getByLabelText(/Ano/i), {
            target: { value: "2023" },
        });
        fireEvent.change(screen.getByLabelText(/Câmbio/i), {
            target: { value: "manual" },
        });
        fireEvent.click(screen.getByRole("radio", { name: "Sim" }));

        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar veículo" }),
        );

        expect(
            await screen.findByText("Veículo cadastrado com sucesso."),
        ).toBeTruthy();
        expect(await screen.findByText("VW Polo 1.0")).toBeTruthy();

        const [postUrl, postInit] = fetchMock.mock.calls[1];
        expect(String(postUrl)).toContain("/instrutores/me/veiculos");
        expect(postInit.method).toBe("POST");
        expect(JSON.parse(postInit.body as string)).toEqual({
            type: "carro",
            brand_model: "VW Polo 1.0",
            year: 2023,
            transmission: "manual",
            dual_control: true,
        });
    });

    it("exibe erros de validação 422 retornados pelo backend por campo", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ items: [] }))
            .mockResolvedValueOnce(
                jsonResponse(
                    {
                        errors: [
                            {
                                field: "brand_model",
                                message:
                                    "Modelo rejeitado pela validação do servidor.",
                            },
                            {
                                field: "year",
                                message: "Ano fora do intervalo permitido.",
                            },
                        ],
                    },
                    422,
                ),
            );
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");
        await screen.findByText("Nenhum veículo cadastrado ainda.");

        fireEvent.change(screen.getByLabelText(/Tipo/i), {
            target: { value: "moto" },
        });
        expect(screen.getByText("Categoria A")).toBeTruthy();

        fireEvent.change(screen.getByLabelText(/Marca\/Modelo/i), {
            target: { value: "Honda CG 160" },
        });
        fireEvent.change(screen.getByLabelText(/Ano/i), {
            target: { value: "2022" },
        });
        fireEvent.change(screen.getByLabelText(/Câmbio/i), {
            target: { value: "manual" },
        });
        fireEvent.click(screen.getByRole("radio", { name: "Não" }));

        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar veículo" }),
        );

        expect(
            await screen.findByText(
                "Modelo rejeitado pela validação do servidor.",
            ),
        ).toBeTruthy();
        expect(
            screen.getByText("Ano fora do intervalo permitido."),
        ).toBeTruthy();
    });

    it("edita veículo existente e atualiza a listagem", async () => {
        const updatedVehicle: InstructorVehicle = {
            ...CAR_VEHICLE,
            brand_model: "VW Polo Comfortline",
            year: 2024,
            transmission: "automatico",
            dual_control: false,
        };
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ items: [CAR_VEHICLE] }))
            .mockResolvedValueOnce(jsonResponse(updatedVehicle, 200))
            .mockResolvedValueOnce(jsonResponse({ items: [updatedVehicle] }));
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");
        await screen.findByText("VW Polo 1.0");

        fireEvent.click(
            screen.getByRole("button", { name: "Editar VW Polo 1.0" }),
        );

        expect(
            screen.getByRole("heading", { name: "Editar veículo" }),
        ).toBeTruthy();
        const brandInput = screen.getByLabelText(
            /Marca\/Modelo/i,
        ) as HTMLInputElement;
        expect(brandInput.value).toBe("VW Polo 1.0");
        expect(document.activeElement).toBe(brandInput);

        fireEvent.change(brandInput, {
            target: { value: "VW Polo Comfortline" },
        });
        fireEvent.change(screen.getByLabelText(/Ano/i), {
            target: { value: "2024" },
        });
        fireEvent.change(screen.getByLabelText(/Câmbio/i), {
            target: { value: "automatico" },
        });
        fireEvent.click(screen.getByRole("radio", { name: "Não" }));

        fireEvent.click(
            screen.getByRole("button", { name: "Salvar alterações" }),
        );

        expect(
            await screen.findByText("Veículo atualizado com sucesso."),
        ).toBeTruthy();
        expect(await screen.findByText("VW Polo Comfortline")).toBeTruthy();

        const [putUrl, putInit] = fetchMock.mock.calls[1];
        expect(String(putUrl)).toContain("/instrutores/me/veiculos/1");
        expect(putInit.method).toBe("PUT");
        expect(JSON.parse(putInit.body as string)).toEqual({
            type: "carro",
            brand_model: "VW Polo Comfortline",
            year: 2024,
            transmission: "automatico",
            dual_control: false,
        });
    });

    it("remove veículo somente após confirmação inline sem usar window.confirm", async () => {
        const confirmSpy = vi.spyOn(window, "confirm");
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ items: [CAR_VEHICLE] }))
            .mockResolvedValueOnce(new Response(null, { status: 204 }))
            .mockResolvedValueOnce(jsonResponse({ items: [] }));
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");
        await screen.findByText("VW Polo 1.0");

        fireEvent.click(
            screen.getByRole("button", { name: "Remover VW Polo 1.0" }),
        );
        expect(confirmSpy).not.toHaveBeenCalled();

        // Cancel first and ensure no DELETE request was fired
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
        expect(fetchMock).toHaveBeenCalledTimes(1);

        // Open inline confirmation again and confirm removal
        fireEvent.click(
            screen.getByRole("button", { name: "Remover VW Polo 1.0" }),
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Confirmar remoção" }),
        );

        expect(
            await screen.findByText("Veículo removido com sucesso."),
        ).toBeTruthy();
        await waitFor(() => {
            expect(
                screen.getByText("Nenhum veículo cadastrado ainda."),
            ).toBeTruthy();
        });

        const [deleteUrl, deleteInit] = fetchMock.mock.calls[1];
        expect(String(deleteUrl)).toContain("/instrutores/me/veiculos/1");
        expect(deleteInit.method).toBe("DELETE");
        expect(confirmSpy).not.toHaveBeenCalled();
    });

    it("mostra erro quando a remoção falha e mantém o veículo na lista", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(jsonResponse({ items: [CAR_VEHICLE] }))
            .mockResolvedValueOnce(
                jsonResponse({ detail: "Veículo não encontrado." }, 404),
            );
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");
        await screen.findByText("VW Polo 1.0");

        fireEvent.click(
            screen.getByRole("button", { name: "Remover VW Polo 1.0" }),
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Confirmar remoção" }),
        );

        expect(
            await screen.findByText("Veículo não encontrado."),
        ).toBeTruthy();
        expect(
            screen.getByText("2023 · Manual · Duplo comando: Sim"),
        ).toBeTruthy();
    });

    it("exibe atalho Gerenciar veículos na LoginPage para instrutor autenticado", () => {
        const session = makeSession("instrutor");
        render(
            <SessionContext.Provider value={session}>
                <MemoryRouter>
                    <LoginPage />
                </MemoryRouter>
            </SessionContext.Provider>,
        );

        const manageLink = screen.getByRole("link", {
            name: "Gerenciar veículos",
        });
        expect(manageLink.getAttribute("href")).toBe("/instrutor/veiculos");
        expect(
            screen.getByRole("link", { name: "Buscar instrutores" }),
        ).toBeTruthy();
    });
});

describe("InstructorVehiclesPage (11.2 · Validação categoria x veículos)", () => {
    it("exibe categorias declaradas, alerta para categoria B sem carro e pré-preenche o formulário pelo CTA", async () => {
        const fetchMock = vi.fn().mockResolvedValue(
            jsonResponse({
                items: [MOTO_VEHICLE],
                declared_categories: ["A", "B"],
                category_vehicle_alerts: [ALERT_B_MISSING_CARRO],
            }),
        );
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");

        expect(
            await screen.findByText(ALERT_B_MISSING_CARRO.message),
        ).toBeTruthy();
        expect(
            screen.getByText("Categorias declaradas no perfil:"),
        ).toBeTruthy();

        // Enter edit mode on moto first, then click quick-add CTA to verify it exits edit mode
        fireEvent.click(
            screen.getByRole("button", { name: "Editar Honda CG 160" }),
        );
        expect(
            screen.getByRole("heading", { name: "Editar veículo" }),
        ).toBeTruthy();

        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar carro" }),
        );

        expect(
            screen.getByRole("heading", { name: "Cadastrar veículo" }),
        ).toBeTruthy();
        const typeSelect = screen.getByLabelText(/Tipo/i) as HTMLSelectElement;
        expect(typeSelect.value).toBe("carro");

        const brandInput = screen.getByLabelText(
            /Marca\/Modelo/i,
        ) as HTMLInputElement;
        expect(brandInput.value).toBe("");
        expect(document.activeElement).toBe(brandInput);
    });

    it("remove o alerta em tempo real ao cadastrar o carro faltante e reexibe ao removê-lo", async () => {
        const fetchMock = vi
            .fn()
            // Initial load: category B declared, no carro -> alert active
            .mockResolvedValueOnce(
                jsonResponse({
                    items: [],
                    declared_categories: ["B"],
                    category_vehicle_alerts: [ALERT_B_MISSING_CARRO],
                }),
            )
            // POST carro
            .mockResolvedValueOnce(jsonResponse(CAR_VEHICLE, 201))
            // Refetch after POST: carro present -> alert cleared
            .mockResolvedValueOnce(
                jsonResponse({
                    items: [CAR_VEHICLE],
                    declared_categories: ["B"],
                    category_vehicle_alerts: [],
                }),
            )
            // DELETE carro
            .mockResolvedValueOnce(new Response(null, { status: 204 }))
            // Refetch after DELETE: no carro -> alert returns
            .mockResolvedValueOnce(
                jsonResponse({
                    items: [],
                    declared_categories: ["B"],
                    category_vehicle_alerts: [ALERT_B_MISSING_CARRO],
                }),
            );
        vi.stubGlobal("fetch", fetchMock);

        renderVehiclesPage("instrutor");

        // Alert is shown initially
        expect(
            await screen.findByText(ALERT_B_MISSING_CARRO.message),
        ).toBeTruthy();

        // Use quick CTA to pre-select carro and submit new carro
        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar carro" }),
        );
        fireEvent.change(screen.getByLabelText(/Marca\/Modelo/i), {
            target: { value: "VW Polo 1.0" },
        });
        fireEvent.change(screen.getByLabelText(/Ano/i), {
            target: { value: "2023" },
        });
        fireEvent.change(screen.getByLabelText(/Câmbio/i), {
            target: { value: "manual" },
        });
        fireEvent.click(screen.getByRole("radio", { name: "Sim" }));
        fireEvent.click(
            screen.getByRole("button", { name: "Cadastrar veículo" }),
        );

        // Alert clears once carro is created
        await waitFor(() => {
            expect(screen.queryByText(ALERT_B_MISSING_CARRO.message)).toBeNull();
        });
        expect(screen.getByText("VW Polo 1.0")).toBeTruthy();

        // Delete the only carro -> alert reappears immediately
        fireEvent.click(
            screen.getByRole("button", { name: "Remover VW Polo 1.0" }),
        );
        fireEvent.click(
            screen.getByRole("button", { name: "Confirmar remoção" }),
        );

        expect(
            await screen.findByText(ALERT_B_MISSING_CARRO.message),
        ).toBeTruthy();
    });
});
