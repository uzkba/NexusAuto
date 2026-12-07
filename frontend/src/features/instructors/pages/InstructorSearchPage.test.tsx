import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InstructorCard, InstructorSearchResult, Terrain } from "../types";
import { InstructorSearchPage } from "./InstructorSearchPage";

const TERRAINS: Terrain[] = [
    { id: 1, code: "urbano" },
    { id: 2, code: "rodovia" },
];

const PATOS = { ibge_code: 2510808, name: "Patos", uf: "PB" };

const PERFECT_CARD: InstructorCard = {
    id: "11111111-1111-4111-8111-111111111111",
    display_name: "Carlos Mendes",
    photo_url: null,
    cities: [PATOS],
    categories: ["A", "B"],
    terrains: ["urbano", "rodovia"],
    vehicle_types: ["carro", "moto"],
    rating_average: 4.9,
    rating_count: 23,
    compatibility: {
        score: 100,
        is_perfect_match: true,
        matched_criteria: 3,
        total_criteria: 3,
        tags: [
            {
                kind: "objective",
                code: "objective_highway_practice",
                label: "Atende seu objetivo de Prática em Rodovia",
            },
            {
                kind: "vehicle",
                code: "vehicle_match",
                label: "Possui o veículo de seu interesse",
            },
            {
                kind: "city",
                code: "city_match",
                label: "Atende na sua cidade",
            },
        ],
    },
};

const PARTIAL_CARD: InstructorCard = {
    id: "22222222-2222-4222-8222-222222222222",
    display_name: "Ana Souza",
    photo_url: null,
    cities: [PATOS],
    categories: ["B"],
    terrains: ["urbano"],
    vehicle_types: ["carro"],
    rating_average: 4.6,
    rating_count: 8,
    compatibility: {
        score: 70,
        is_perfect_match: false,
        matched_criteria: 2,
        total_criteria: 3,
        tags: [
            {
                kind: "vehicle",
                code: "vehicle_match",
                label: "Possui o veículo de seu interesse",
            },
            {
                kind: "city",
                code: "city_match",
                label: "Atende na sua cidade",
            },
        ],
    },
};

const PLAIN_CARD: InstructorCard = {
    id: "33333333-3333-4333-8333-333333333333",
    display_name: "Roberto Lima",
    photo_url: null,
    cities: [{ ibge_code: 2513406, name: "Santa Luzia", uf: "PB" }],
    categories: ["A"],
    terrains: ["rodovia"],
    vehicle_types: ["moto"],
    rating_average: null,
    rating_count: 0,
    compatibility: null,
};

function stubSearchFetch(
    handler: (url: string) => InstructorSearchResult,
) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/catalogo/terrenos")) {
            return {
                ok: true,
                status: 200,
                json: async () => TERRAINS,
            };
        }
        if (url.includes("/instrutores")) {
            return {
                ok: true,
                status: 200,
                json: async () => handler(url),
            };
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

function renderSearchPage() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={["/instrutores"]}>
                <InstructorSearchPage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("06.1 · busca personalizada e sugestões de compatibilidade", () => {
    it("exibe tags de compatibilidade, selo de match perfeito e legenda de ordenação sem banner", async () => {
        stubSearchFetch(() => ({
            items: [PERFECT_CARD],
            total: 1,
            page: 1,
            page_size: 12,
            default_city: PATOS,
            personalized: true,
            has_perfect_match: true,
            guidance_message: null,
        }));

        renderSearchPage();

        expect(await screen.findByText("Carlos Mendes")).toBeTruthy();
        expect(
            screen.getByText("Ordenados por compatibilidade com seu perfil"),
        ).toBeTruthy();
        expect(screen.getByText("Compatibilidade total")).toBeTruthy();
        expect(
            screen.getByText("Atende seu objetivo de Prática em Rodovia"),
        ).toBeTruthy();
        expect(
            screen.getByText("Possui o veículo de seu interesse"),
        ).toBeTruthy();
        expect(screen.getByText("Atende na sua cidade")).toBeTruthy();
        expect(
            screen.queryByText("Nenhuma correspondência perfeita encontrada"),
        ).toBeNull();
    });

    it("exibe banner de orientação sem match perfeito, mantém cards parciais e permite ampliar para o estado", async () => {
        const guidance =
            "Não encontramos um instrutor que atenda a todas as suas preferências ao mesmo tempo.";
        const fetchMock = stubSearchFetch((url) => {
            if (url.includes("uf=PB")) {
                return {
                    items: [PERFECT_CARD, PARTIAL_CARD],
                    total: 2,
                    page: 1,
                    page_size: 12,
                    default_city: null,
                    personalized: true,
                    has_perfect_match: true,
                    guidance_message: null,
                };
            }
            return {
                items: [PARTIAL_CARD],
                total: 1,
                page: 1,
                page_size: 12,
                default_city: PATOS,
                personalized: true,
                has_perfect_match: false,
                guidance_message: guidance,
            };
        });

        renderSearchPage();

        expect(await screen.findByText("Ana Souza")).toBeTruthy();
        const banner = screen.getByRole("status");
        expect(
            within(banner).getByText(
                "Nenhuma correspondência perfeita encontrada",
            ),
        ).toBeTruthy();
        expect(within(banner).getByText(guidance)).toBeTruthy();

        const prefsLink = within(banner).getByRole("link", {
            name: "Atualizar preferências",
        });
        expect(prefsLink.getAttribute("href")).toBe("/aluno/perfil");
        expect(
            screen.getByText("Possui o veículo de seu interesse"),
        ).toBeTruthy();

        fireEvent.click(
            within(banner).getByRole("button", { name: "Ver todo o estado" }),
        );

        await waitFor(() => {
            expect(
                fetchMock.mock.calls.some(([input]) =>
                    String(input).includes("uf=PB"),
                ),
            ).toBe(true);
        });
        expect(await screen.findByText("Carlos Mendes")).toBeTruthy();
        expect(
            screen.queryByText("Nenhuma correspondência perfeita encontrada"),
        ).toBeNull();
    });

    it("mantém busca não personalizada limpa sem badges de compatibilidade, legenda ou banner", async () => {
        stubSearchFetch(() => ({
            items: [PLAIN_CARD],
            total: 1,
            page: 1,
            page_size: 12,
            default_city: null,
            personalized: false,
            has_perfect_match: null,
            guidance_message: null,
        }));

        renderSearchPage();

        expect(await screen.findByText("Roberto Lima")).toBeTruthy();
        expect(
            screen.queryByLabelText("Compatibilidade com seu perfil"),
        ).toBeNull();
        expect(screen.queryByText("Compatibilidade total")).toBeNull();
        expect(
            screen.queryByText("Ordenados por compatibilidade com seu perfil"),
        ).toBeNull();
        expect(
            screen.queryByText("Nenhuma correspondência perfeita encontrada"),
        ).toBeNull();
    });

    it("exibe apenas SearchEmptyState quando total é zero sem duplicar o banner de compatibilidade", async () => {
        stubSearchFetch(() => ({
            items: [],
            total: 0,
            page: 1,
            page_size: 12,
            default_city: PATOS,
            personalized: true,
            has_perfect_match: false,
            guidance_message:
                "Não encontramos instrutores compatíveis com as suas preferências e os filtros atuais.",
        }));

        renderSearchPage();

        expect(
            await screen.findByText("Nenhum instrutor encontrado"),
        ).toBeTruthy();
        expect(
            screen.queryByText("Nenhuma correspondência perfeita encontrada"),
        ).toBeNull();
        expect(
            screen.queryByText("Ordenados por compatibilidade com seu perfil"),
        ).toBeNull();
    });
});
