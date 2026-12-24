import { useId, useState, type FormEvent } from "react";
import { Button, IconButton, InputAdornment, TextField } from "@mui/material";
import { Eye, EyeOff } from "lucide-react";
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (collectEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(fa ? "نشانی ایمیل را بررسی کنید." : "Enter a valid email address.");
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError(fa ? "رمز عبور باید بین ۸ تا ۱۲۸ نویسه باشد." : "Use between 8 and 128 characters for your password.");
      return;
    }
    if (password !== confirmation) {
      setError(fa ? "رمز عبور و تکرار آن یکسان نیستند." : "The passwords do not match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ email: email.trim(), password, confirmation });
    } catch (failure) {
      setError(fieldErrorText(failure, "email", i18n) ?? fieldErrorText(failure, "password", i18n) ?? errorText(failure, i18n));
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
            <TextField id={`${id}-email`} fullWidth required autoFocus type="email" autoComplete="email" label={t("login.email.label")}
              value={email} onChange={(event) => setEmail(event.target.value)} slotProps={{ htmlInput: { dir: "ltr", maxLength: 254 } }} />
          </div>
        )}
        <div className="bd-field">
          <TextField id={`${id}-password`} fullWidth required autoFocus={!collectEmail}
            label={fa ? "رمز عبور جدید" : "New password"} type={show ? "text" : "password"} autoComplete="new-password"
            helperText={fa ? "حداقل ۸ نویسه" : "At least 8 characters"}
            value={password} onChange={(event) => setPassword(event.target.value)}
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
          <TextField id={`${id}-confirmation`} fullWidth required
            label={fa ? "تکرار رمز عبور" : "Confirm password"} type={show ? "text" : "password"} autoComplete="new-password"
            value={confirmation} onChange={(event) => setConfirmation(event.target.value)} slotProps={{ htmlInput: passwordInput }} />
        </div>
        {error && <p className="bd-alert" role="alert">{error}</p>}
        <Button type="submit" variant="contained" fullWidth disabled={busy}>
          {busy ? t("common.saving") : collectEmail ? fa ? "تکمیل و ادامه" : "Complete registration" : fa ? "تغییر رمز عبور" : "Reset password"}
        </Button>
      </form>
    </BandoraThemeProvider>
  );
}
