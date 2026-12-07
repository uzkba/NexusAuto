// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccreditationUploadOut } from "../accreditation";
import { AccreditationFileUpload } from "./AccreditationFileUpload";

const UPLOAD_PATH = "/instrutores/me/credenciamento/arquivo";
const MAX_BYTES = 5 * 1024 * 1024;

function makeResponse(status: number, body?: unknown) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
    };
}

function renderUpload(onUploaded?: (result: AccreditationUploadOut) => void) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    render(
        <QueryClientProvider client={client}>
            <AccreditationFileUpload onUploaded={onUploaded} />
        </QueryClientProvider>,
    );
}

function pdf(name = "credenciamento.pdf") {
    return new File(["%PDF-1.4 conteudo"], name, { type: "application/pdf" });
}

function choose(file: File) {
    fireEvent.change(screen.getByLabelText(/Documento de credenciamento/), {
        target: { files: [file] },
    });
}

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("Upload do documento de credenciamento", () => {
    it("rejeita formato inválido sem chamar a API", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        renderUpload();

        choose(new File(["texto"], "nota.txt", { type: "text/plain" }));

        expect(
            await screen.findByText("Formato inválido. Envie PDF, JPG ou PNG."),
        ).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejeita arquivo acima de 5MB sem chamar a API", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        renderUpload();

        choose(
            new File([new Uint8Array(MAX_BYTES + 1)], "grande.pdf", {
                type: "application/pdf",
            }),
        );

        expect(
            await screen.findByText("O arquivo excede o tamanho máximo de 5MB."),
        ).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("rejeita arquivo vazio sem chamar a API", async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        renderUpload();

        choose(new File([], "vazio.pdf", { type: "application/pdf" }));

        expect(await screen.findByText("O arquivo está vazio.")).toBeTruthy();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("envia via POST multipart, sem Content-Type manual, e mostra status Pendente", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValue(makeResponse(201, { id: 7, status: "pendente" }));
        vi.stubGlobal("fetch", fetchMock);
        const onUploaded = vi.fn();
        renderUpload(onUploaded);

        choose(pdf());

        expect(
            await screen.findByText("Documento enviado. Situação: Pendente."),
        ).toBeTruthy();

        const [url, init] = fetchMock.mock.calls[0];
        expect(String(url)).toContain(UPLOAD_PATH);
        expect(init.method).toBe("POST");
        // O browser precisa gerar o boundary do multipart sozinho.
        expect(init.headers["Content-Type"]).toBeUndefined();
        expect(init.body).toBeInstanceOf(FormData);
        const sent = (init.body as FormData).get("file") as File;
        expect(sent.name).toBe("credenciamento.pdf");
        expect(onUploaded).toHaveBeenCalledWith({ id: 7, status: "pendente" });
    });

    it("mostra a mensagem do campo quando o backend responde 422", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(
                makeResponse(422, {
                    detail: "Dados inválidos.",
                    errors: [
                        {
                            field: "file",
                            message: "Formato inválido. Envie PDF, JPG ou PNG.",
                        },
                    ],
                }),
            ),
        );
        renderUpload();

        choose(pdf()); // passa na validação do cliente; o servidor recusa o conteúdo

        expect(
            await screen.findByText("Formato inválido. Envie PDF, JPG ou PNG."),
        ).toBeTruthy();
        expect(screen.queryByText(/Documento enviado/)).toBeNull();
    });

    it("mostra o detail quando o armazenamento está indisponível (503)", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(
                makeResponse(503, {
                    detail: "Armazenamento de arquivos indisponível.",
                }),
            ),
        );
        renderUpload();

        choose(pdf());

        expect(
            await screen.findByText("Armazenamento de arquivos indisponível."),
        ).toBeTruthy();
    });

    it("mostra mensagem genérica em erro de rede", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockRejectedValue(new Error("Failed to fetch")),
        );
        renderUpload();

        choose(pdf());

        expect(
            await screen.findByText(
                "Não foi possível enviar o documento. Tente novamente.",
            ),
        ).toBeTruthy();
    });
});