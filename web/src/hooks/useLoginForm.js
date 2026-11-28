import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { validateLogin } from "../utils/formValidation";
import { useForm } from "./useForm";

export function useLoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm({
    initialValues: { email: "", password: "", remember: true },
    validate: validateLogin,
    onSubmit: async (values) => {
      await login({ email: values.email.trim(), password: values.password });
      navigate("/", { replace: true });
    },
  });

  return {
    ...form,
    showPassword,
    toggleShowPassword: () => setShowPassword((v) => !v),
  };
}