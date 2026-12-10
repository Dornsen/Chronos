import { useAuth } from '../context/AuthContext';
import { DEFAULT_REGION } from '../utils/constants';
import { validateProfile } from '../utils/formValidation';
import { useForm } from './useForm';

function fromUser(user) {
  return {
    name: user?.name ?? '',
    login: user?.login ?? '',
    region: user?.region ?? DEFAULT_REGION,
    avatar: user?.avatar ?? '',
  };
}

function buildProfilePatch(values, user) {
  const patch = {};

  const name = values.name.trim();
  if (name !== (user?.name ?? '')) patch.name = name;

  const login = values.login.trim().toLowerCase();
  if (login && login !== (user?.login ?? '')) patch.login = login;

  const region = values.region.trim().toUpperCase();
  if (region !== (user?.region ?? '')) patch.region = region;

  const avatar = values.avatar.trim();
  if (avatar !== (user?.avatar ?? '')) patch.avatar = avatar || null;

  return patch;
}

export function useProfileForm() {
  const { user, updateProfile } = useAuth();

  const form = useForm({
    initialValues: fromUser(user),
    validate: validateProfile,
    onSubmit: async (values) => {
      const patch = buildProfilePatch(values, user);
      if (Object.keys(patch).length === 0) return;

      const updated = await updateProfile(patch);
      form.setValues(fromUser(updated));
    },
  });

  const dirty = Object.keys(buildProfilePatch(form.values, user)).length > 0;

  return { ...form, user, dirty };
}
