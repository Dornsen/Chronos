import { useNavigate } from 'react-router-dom';

import { confirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { validateDeleteAccount, validatePasswordChange } from '../utils/formValidation';
import { useForm } from './useForm';

export function usePasswordForm() {
  const { changePassword } = useAuth();

  return useForm({
    initialValues: { currentPassword: '', newPassword: '' },
    validate: validatePasswordChange,
    onSubmit: (values) => changePassword(values),
    resetOnSuccess: true,
  });
}

export function useDeleteAccountForm() {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();

  return useForm({
    initialValues: { password: '' },
    validate: validateDeleteAccount,
    onSubmit: async ({ password }) => {
      const ok = await confirmDialog({
        title: 'Delete your account?',
        text: 'Your calendars, events, notes and mood history will be gone for good.',
        confirmLabel: 'delete account',
      });
      if (!ok) return;

      await deleteAccount(password);
      navigate('/login', { replace: true });
    },
  });
}
