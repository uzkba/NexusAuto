import type { RouteObject } from "react-router-dom";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";

export const authRoutes: RouteObject[] = [
    { path: "/cadastro", element: <RegisterPage /> },
    { path: "/login", element: <LoginPage /> },
    { path: "/entrar", element: <LoginPage /> },
    { path: "/recuperar-senha", element: <ForgotPasswordPage /> },
    { path: "/redefinir-senha", element: <ResetPasswordPage /> },
];
