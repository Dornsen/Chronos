import { useState } from "react";

import { validateInvite } from "../utils/formValidation";
import { useForm } from "./useForm";

// Calendar sharing: email + role of the person being added.
// onInvite({ email, role }) → { calendar, emailSent }
export function useInviteForm(onInvite) {
  const [emailSent, setEmailSent] = useState(true);

  const form = useForm({
    initialValues: { email: "", role: "viewer" },
    validate: validateInvite,
    resetOnSuccess: true,
    onSubmit: async (values) => {
      const result = await onInvite({
        email: values.email.trim(),
        role: values.role,
      });
      setEmailSent(result?.emailSent !== false);
    },
  });

  return { ...form, emailSent };
}
