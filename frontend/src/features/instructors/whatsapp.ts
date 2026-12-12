export function normalizeBrazilianPhone(phone: string | null): string | null {
    if (!phone) return null;

    let digits = phone.replace(/\D/g, "");
    if (
        digits.startsWith("55") &&
        (digits.length === 12 || digits.length === 13)
    ) {
        digits = digits.slice(2);
    }

    return digits.length === 10 || digits.length === 11 ? digits : null;
}

export function buildWhatsAppUrl(
    phone: string | null,
    displayName: string,
): string | null {
    const localPhone = normalizeBrazilianPhone(phone);
    if (!localPhone) return null;

    const message = `Olá, ${displayName}! Encontrei seu perfil no NEXUS AUTO e gostaria de saber mais sobre as aulas.`;
    return `https://wa.me/55${localPhone}?text=${encodeURIComponent(message)}`;
}
