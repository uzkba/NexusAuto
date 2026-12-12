import type { Role } from "../api";

export interface Benefit {
    title: string;
    text: string;
    short: string;
}

export interface RoleContent {
    title: { lead: string; accent: string };
    subtitle: string;
    benefits: Benefit[];
    preview: { name: string; caption: string };
}

export const CONTENT: Record<Role, RoleContent> = {
    aluno: {
        title: {
            lead: "Sua próxima conquista começa ao volante.",
            accent: "Encontre seu instrutor.",
        },
        subtitle: "Conectamos alunos e instrutores de direção da sua cidade.",
        benefits: [
            {
                title: "Cadastro verificado",
                text: "Instrutores conferidos pela plataforma.",
                short: "Cadastro verificado",
            },
            {
                title: "Avaliações de alunos",
                text: "Veja a nota e os comentários antes de escolher.",
                short: "Avaliações",
            },
            {
                title: "Contato direto",
                text: "Combine as aulas direto com o instrutor.",
                short: "Contato direto",
            },
        ],
        preview: {
            name: "João Silva",
            caption: "É assim que os instrutores aparecem na busca.",
        },
    },
    instrutor: {
        title: {
            lead: "Seu trabalho merece ser encontrado.",
            accent: "Crie seu perfil.",
        },
        subtitle:
            "Apareça para alunos da sua cidade e receba contatos pelo seu perfil.",
        benefits: [
            {
                title: "Selo de verificação",
                text: "Mostre que o seu cadastro foi conferido.",
                short: "Selo verificado",
            },
            {
                title: "Perfil completo",
                text: "Categorias, veículos, cidades e disponibilidade em um só lugar.",
                short: "Perfil completo",
            },
            {
                title: "Contato direto",
                text: "Alunos falam com você sem intermediários.",
                short: "Contato de alunos",
            },
        ],
        preview: {
            name: "João Silva",
            caption: "É assim que seu perfil pode aparecer na busca.",
        },
    },
};
