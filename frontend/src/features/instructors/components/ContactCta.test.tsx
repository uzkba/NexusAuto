import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { apiFetch } from "../../../lib/api";
import type { AuthRole } from "../../auth/api";
import { SessionContext } from "../../auth/session";
import { ContactCta } from "./ContactCta";

vi.mock("../../../lib/api", () => ({ apiFetch: vi.fn() }));

const apiFetchMock = vi.mocked(apiFetch);
const INSTRUCTOR_ID = "11111111-1111-4111-8111-111111111111";
const DISPLAY_NAME = "Carlos Mendes";
const MESSAGE = `Olá, ${DISPLAY_NAME}! Encontrei seu perfil no NEXUS AUTO e gostaria de saber mais sobre as aulas.`;

interface RenderOptions {
    role?: AuthRole | null;
    phone?: string | null;
}

function renderContactCta({
    role = "aluno",
    phone = "83999990001",
}: RenderOptions = {}) {
    const user = role
        ? {
              id: "user-id",
              name: "Usuário Teste",
              email: "usuario@example.com",
              role,
          }
        : null;

    return render(
        <SessionContext.Provider
            value={{
                user,
                accessToken: user ? "token" : null,
                login: vi.fn(async () => {}),
                logout: vi.fn(async () => {}),
            }}
        >
            <MemoryRouter>
                <ContactCta
                    instructorId={INSTRUCTOR_ID}
                    displayName={DISPLAY_NAME}
                    phone={phone}
                />
            </MemoryRouter>
        </SessionContext.Provider>,
    );
}

beforeEach(() => {
    apiFetchMock.mockReset();
    apiFetchMock.mockResolvedValue({} as Response);
});

afterEach(() => {
    cleanup();
});

describe("BL09.1 · ContactCta", () => {
    it("mostra WhatsApp ao aluno com URL, mensagem e abertura segura em nova aba", () => {
        renderContactCta();

        const link = screen.getByRole("link", { name: "Chamar no WhatsApp" });
        expect(link).toHaveAttribute(
            "href",
            `https://wa.me/5583999990001?text=${encodeURIComponent(MESSAGE)}`,
        );
        expect(link).toHaveAttribute("target", "_blank");
        expect(link).toHaveAttribute("rel", "noopener noreferrer");
        expect(new URL(link.getAttribute("href")!).searchParams.get("text")).toBe(
            MESSAGE,
        );
    });

    it("oferece login ao visitante, sem exibir WhatsApp", () => {
        renderContactCta({ role: null });

        expect(
            screen.getByRole("link", { name: "Entre para ver o contato" }),
        ).toHaveAttribute("href", "/login");
        expect(
            screen.queryByRole("link", { name: "Chamar no WhatsApp" }),
        ).not.toBeInTheDocument();
    });

    it.each(["instrutor", "admin"] as const)(
        "não mostra WhatsApp nem login para o papel %s",
        (role) => {
            renderContactCta({ role });

            expect(
                screen.queryByRole("link", { name: "Chamar no WhatsApp" }),
            ).not.toBeInTheDocument();
            expect(
                screen.queryByRole("link", { name: "Entre para ver o contato" }),
            ).not.toBeInTheDocument();
        },
    );

    it.each([null, "", "123", "(83) 99999-00", "abc"])(
        "não mostra WhatsApp ao aluno com telefone inválido: %s",
        (phone) => {
            renderContactCta({ phone });

            expect(
                screen.queryByRole("link", { name: "Chamar no WhatsApp" }),
            ).not.toBeInTheDocument();
            expect(apiFetchMock).not.toHaveBeenCalled();
        },
    );

    it("normaliza telefone com DDI 55 sem duplicar o prefixo", () => {
        renderContactCta({ phone: "+55 (83) 99999-0001" });

        expect(
            screen.getByRole("link", { name: "Chamar no WhatsApp" }),
        ).toHaveAttribute(
            "href",
            `https://wa.me/5583999990001?text=${encodeURIComponent(MESSAGE)}`,
        );
    });

    it("aceita telefone local válido de 10 dígitos e remove a formatação", () => {
        renderContactCta({ phone: "(83) 3333-0001" });

        expect(
            screen.getByRole("link", { name: "Chamar no WhatsApp" }),
        ).toHaveAttribute(
            "href",
            `https://wa.me/558333330001?text=${encodeURIComponent(MESSAGE)}`,
        );
    });

    it("registra o contato do instrutor ao clicar", () => {
        renderContactCta();

        fireEvent.click(
            screen.getByRole("link", { name: "Chamar no WhatsApp" }),
        );

        expect(apiFetchMock).toHaveBeenCalledTimes(1);
        expect(apiFetchMock).toHaveBeenCalledWith(
            `/instrutores/${INSTRUCTOR_ID}/contato`,
            { method: "POST" },
        );
    });

    it("mantém a navegação nativa quando o registro do contato falha", () => {
        apiFetchMock.mockRejectedValueOnce(new Error("API indisponível"));
        renderContactCta();
        const link = screen.getByRole("link", { name: "Chamar no WhatsApp" });

        expect(fireEvent.click(link)).toBe(true);

        expect(apiFetchMock).toHaveBeenCalledTimes(1);
        expect(link).toHaveAttribute("target", "_blank");
        expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\//);
    });
});
