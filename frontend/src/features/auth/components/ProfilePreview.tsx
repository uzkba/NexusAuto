import type { Role } from "../api";
import avatarUrl from "../assets/instrutor-avatar.jpg";
import { CONTENT } from "./authContent";
import { CheckIcon } from "./CheckIcon";

function PinIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
            <circle cx="12" cy="10" r="2.5" />
        </svg>
    );
}

export function ProfilePreview({ role }: { role: Role }) {
    const { preview } = CONTENT[role];

    return (
        <figure aria-hidden>
            <div className="rounded-3xl bg-white p-5 text-ink shadow-[0_24px_50px_-14px_rgba(0,0,0,0.65)] ring-1 ring-white/20">
                <div className="flex items-start gap-4">
                    <div className="relative shrink-0">
                        <div className="h-16 w-16 overflow-hidden rounded-2xl bg-dark">
                            <img
                                src={avatarUrl}
                                alt=""
                                decoding="async"
                                className="h-full w-full origin-[50%_48%] scale-[2.1] object-cover object-[98%_center]"
                            />
                        </div>
                        <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-ok ring-2 ring-white">
                            <CheckIcon className="h-3 w-3 text-white" />
                        </span>
                    </div>

                    <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                            <p className="truncate text-base font-extrabold">
                                {preview.name}
                            </p>
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-dark px-2.5 py-1 text-[11px] font-bold text-white">
                                <span aria-hidden className="text-accent">
                                    ★
                                </span>
                                4,9{" "}
                                <span className="font-medium text-white/55">
                                    (23)
                                </span>
                            </span>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-soft">
                            <PinIcon />
                            Sua cidade · UF
                        </p>
                        <div className="mt-2.5 flex gap-1.5">
                            <span className="rounded-full bg-dark px-2.5 py-1 text-[11px] font-bold text-accent">
                                Categoria B
                            </span>
                            <span className="rounded-full bg-chip px-2.5 py-1 text-[11px] font-bold text-ink/80">
                                Carro
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <figcaption className="mt-5 text-center text-sm font-semibold text-white/85">
                {preview.caption}
            </figcaption>
        </figure>
    );
}
