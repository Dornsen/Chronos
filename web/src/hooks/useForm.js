import { useState } from 'react';

export function useForm({
  initialValues,
  validate,
  onSubmit,
  resetOnSuccess = false,
}) {
  const [values, setValues] = useState(initialValues);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);

  function setValue(name, value) {
    setValues((prev) => ({ ...prev, [name]: value }));
    setSaved(false);
  }

  function handleChange(e) {
    const {
      name, value, type, checked,
    } = e.target;
    setValue(name, type === 'checkbox' ? checked : value);
  }

  function toggleInList(name, item) {
    setValues((prev) => {
      const list = prev[name];
      return {
        ...prev,
        [name]: list.includes(item)
          ? list.filter((i) => i !== item)
          : [...list, item],
      };
    });
    setSaved(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaved(false);

    const errors = validate ? validate(values) : {};
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);

    try {
      await onSubmit(values);
      setSaved(true);
      if (resetOnSuccess) setValues(initialValues);
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.details || {});
    } finally {
      setSubmitting(false);
    }
  }

  return {
    values,
    setValues,
    setValue,
    handleChange,
    toggleInList,
    handleSubmit,
    error,
    fieldErrors,
    submitting,
    saved,
  };
}
