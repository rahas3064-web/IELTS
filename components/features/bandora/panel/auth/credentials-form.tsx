import { useId, useRef, useState, type FormEvent } from "react";
import { Button, IconButton, InputAdornment, TextField } from "@mui/material";
import { Eye, EyeSlash as EyeOff } from "@/src/design-system/icons/phosphor";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { useT } from "@/src/i18n";
import { errorText, fieldErrorText } from "@/src/lib/error-message";

type Props = {
  collectEmail?: boolean;
  onSubmit: (credentials: { email: string; password: string; confirmation: string }) => Promise<void>;
};

export function CredentialsForm({ collectEmail = false, onSubmit }: Props) {
  const i18n = useT();
  const { locale, t } = i18n;
  const fa = locale === "fa";
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [show, setShow] = useState(false);
  const [fields, setFields] = useState<{ email?: string; password?: string; confirmation?: string }>({});
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const confirmationField = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const emailError = collectEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
      ? fa ? "نشانی ایمیل را بررسی کنید." : "Enter a valid email address." : undefined;
    const passwordError = password.length < 8 || password.length > 128
      ? fa ? "رمز عبور باید بین ۸ تا ۱۲۸ نویسه باشد." : "Use between 8 and 128 characters for your password." : undefined;
    const confirmationError = password !== confirmation
      ? fa ? "رمز عبور و تکرار آن یکسان نیستند." : "The passwords do not match." : undefined;
    setFields({ email: emailError, password: passwordError, confirmation: confirmationError });
    setError(null);
    if (emailError || passwordError || confirmationError) {
      (emailError ? emailInput : passwordError ? passwordField : confirmationField).current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ email: email.trim(), password, confirmation });
    } catch (failure) {
      const email = collectEmail ? fieldErrorText(failure, "email", i18n) : null;
      const password = fieldErrorText(failure, "password", i18n);
      const confirmation = fieldErrorText(failure, "confirmation", i18n);
      if (email || password || confirmation) {
        setFields({ email: email ?? undefined, password: password ?? undefined, confirmation: confirmation ?? undefined });
        (email ? emailInput : password ? passwordField : confirmationField).current?.focus();
      } else setError(errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  const passwordInput = { dir: "ltr" as const, minLength: 8, maxLength: 128 };
  const revealLabel = fa ? "نمایش رمز عبور" : "Show passwords";
  return (
    <BandoraThemeProvider>
      <form onSubmit={submit} aria-busy={busy} noValidate>
        {collectEmail && (
          <div className="bd-field">
            <TextField id={`${id}-email`} inputRef={emailInput} error={!!fields.email} helperText={fields.email} fullWidth required autoFocus type="email" autoComplete="email" label={t("login.email.label")}
              value={email} onChange={(event) => { setEmail(event.target.value); setFields({ ...fields, email: undefined }); }} slotProps={{ htmlInput: { dir: "ltr", maxLength: 254 } }} />
          </div>
        )}
        <div className="bd-field">
          <TextField id={`${id}-password`} inputRef={passwordField} error={!!fields.password} fullWidth required autoFocus={!collectEmail}
            label={fa ? "رمز عبور جدید" : "New password"} type={show ? "text" : "password"} autoComplete="new-password"
            helperText={fields.password ?? (fa ? "حداقل ۸ نویسه" : "At least 8 characters")}
            value={password} onChange={(event) => { setPassword(event.target.value); setFields({ ...fields, password: undefined, confirmation: undefined }); }}
            slotProps={{
              htmlInput: passwordInput,
              input: { endAdornment: (
                <InputAdornment position="end">
                  <IconButton type="button" aria-label={revealLabel} aria-pressed={show} onClick={() => setShow(!show)}>
                    {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
                  </IconButton>
                </InputAdornment>
              ) },
            }}
          />
        </div>
        <div className="bd-field">
          <TextField id={`${id}-confirmation`} inputRef={confirmationField} error={!!fields.confirmation} helperText={fields.confirmation} fullWidth required
            label={fa ? "تکرار رمز عبور" : "Confirm password"} type={show ? "text" : "password"} autoComplete="new-password"
            value={confirmation} onChange={(event) => { setConfirmation(event.target.value); setFields({ ...fields, confirmation: undefined }); }} slotProps={{ htmlInput: passwordInput }} />
        </div>
        {error && <p className="bd-error" role="alert">{error}</p>}
        <Button type="submit" variant="contained" fullWidth disabled={busy}>
          {busy ? t("common.saving") : collectEmail ? fa ? "تکمیل و ادامه" : "Complete registration" : fa ? "تغییر رمز عبور" : "Reset password"}
        </Button>
      </form>
    </BandoraThemeProvider>
  );
}
