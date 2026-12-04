import { useState } from "react";

import { useAuth } from "../context/AuthContext";
import { validateLogin } from "../utils/formValidation";
import { useForm } from "./useForm";
import { useTransitionNavigate } from "./useTransitionNavigate";

export function useLoginForm() {
  const { login } = useAuth();
  const navigate = useTransitionNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm({
    initialValues: { login: "", password: "", remember: true },
    validate: validateLogin,
    onSubmit: async (values) => {
      await login({ login: values.login.trim(), password: values.password });
      navigate("/", { replace: true });
    },
  });

  return {
    ...form,
    showPassword,
    toggleShowPassword: () => setShowPassword((v) => !v),
  };
}