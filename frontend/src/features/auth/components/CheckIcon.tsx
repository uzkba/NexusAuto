export function CheckIcon({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 16 16"
            className={className}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d="M3 8.5l3.2 3L13 4.5" />
        </svg>
    );
}
