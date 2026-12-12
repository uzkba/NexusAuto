import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "../../../lib/api";
import { ContactCta } from "./ContactCta";

vi.mock("../../../lib/api", () => ({ apiFetch: vi.fn() }));

const instructorId = "11111111-1111-4111-8111-111111111111";
const apiFetchMock = vi.mocked(apiFetch);

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("ContactCta · registro de contato", () => {
    it("dispara o registro no clique sem alterar o CTA atual", async () => {
        apiFetchMock.mockResolvedValue({ ok: true, status: 201 } as Response);
        render(<ContactCta instructorId={instructorId} phone="83999990001" />);

        const cta = screen.getByRole("link", { name: /Ligar/ });
        cta.addEventListener("click", (event) => event.preventDefault());
        fireEvent.click(cta);

        await waitFor(() => {
            expect(apiFetchMock).toHaveBeenCalledWith(
                `/instrutores/${instructorId}/contato`,
                { method: "POST" },
            );
        });
        expect(cta.getAttribute("href")).toBe("tel:+5583999990001");
    });

    it("ignora falha do registro para não bloquear o contato", async () => {
        apiFetchMock.mockRejectedValue(new Error("Sem conexão"));
        render(<ContactCta instructorId={instructorId} phone="83999990001" />);

        const cta = screen.getByRole("link", { name: /Ligar/ });
        cta.addEventListener("click", (event) => event.preventDefault());
        fireEvent.click(cta);

        await waitFor(() => expect(apiFetchMock).toHaveBeenCalledTimes(1));
        expect(cta).toBeTruthy();
    });
});
