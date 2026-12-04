import { useState } from "react";

import { useAuth } from "../context/AuthContext";
import { DEFAULT_REGION } from "../utils/constants";
import { validateRegister } from "../utils/formValidation";
import { useForm } from "./useForm";
import { useTransitionNavigate } from "./useTransitionNavigate";

export function useRegisterForm({ invite = null } = {}) {
  const { register } = useAuth();
  const navigate = useTransitionNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm({
    initialValues: {
      name: "",
      email: invite?.email ?? "",
      login: "",
      password: "",
      region: DEFAULT_REGION,
    },
    validate: validateRegister,
    onSubmit: async (values) => {
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        login: values.login.trim().toLowerCase(),
        password: values.password,
        region: values.region.trim().toUpperCase(),
      });
      navigate("/", { replace: true });
    },
  });

  return {
    ...form,
    showPassword,
    toggleShowPassword: () => setShowPassword((v) => !v),
  };
}