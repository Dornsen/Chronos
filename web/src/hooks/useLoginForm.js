import { useState } from 'react';

import { useAuth } from '../context/AuthContext';
import { validateLogin } from '../utils/formValidation';
import { useForm } from './useForm';
import { useTransitionNavigate } from './useTransitionNavigate';

export function useLoginForm() {
  const { login } = useAuth();
  const navigate = useTransitionNavigate();
  const [showPassword, setShowPassword] = useState(false);
  // Login that got 403 "Email is not confirmed": shows the resend button.
  const [unverifiedLogin, setUnverifiedLogin] = useState(null);

  const form = useForm({
    initialValues: { login: '', password: '', remember: true },
    validate: validateLogin,
    onSubmit: async (values) => {
      setUnverifiedLogin(null);
      try {
        await login({ login: values.login.trim(), password: values.password });
      } catch (err) {
        if (err.status === 403) setUnverifiedLogin(values.login.trim());
        throw err;
      }
      navigate('/', { replace: true });
    },
  });

  return {
    ...form,
    unverifiedLogin,
    showPassword,
    toggleShowPassword: () => setShowPassword((v) => !v),
  };
}
