import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import Link from "@/components/link";
import { BandoraThemeProvider } from "@/src/design-system/provider";
import { api, ApiClientError } from "@/src/lib/api-client";
import { errorText } from "@/src/lib/error-message";
import { useT } from "@/src/i18n";
import { CardSkeleton } from "@/components/features/bandora/panel/ui/states";

const categories = ["account", "learning", "subscription", "other"] as const;
const statuses = ["waiting", "answered", "closed"] as const;
const errorFor = (error: unknown, status: number) => error instanceof ApiClientError && error.status === status;

type Ticket = {
  id: string;
  subject: string;
  category: typeof categories[number];
  status: typeof statuses[number];
  createdAt: string;
};
type Page = { items: Ticket[]; nextCursor: string | null };
type Thread = Ticket & {
  messages: { id: string; author: "learner" | "support"; message: string; createdAt: string }[];
};

export function SupportTicketsPage({ admin = false }: { admin?: boolean }) {
  const { dir } = useT();
  return (
    <div dir={dir} className={admin ? "bd-learner p-4 sm:p-8" : undefined} data-palette={admin ? "cool" : undefined}>
      <BandoraThemeProvider><TicketWorkspace admin={admin} /></BandoraThemeProvider>
    </div>
  );
}

function TicketWorkspace({ admin }: { admin: boolean }) {
  const i18n = useT();
  const { t } = i18n;
  const [params, setParams] = useSearchParams();
  const selected = params.get("ticket");
  const base = admin ? "/api/admin/support/tickets" : "/api/support/tickets";
  const home = admin ? "/admin" : "/app/profile";
  const [status, setStatus] = useState(admin ? "waiting" : "");
  const [page, setPage] = useState<Page | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [refresh, setRefresh] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const filter = status ? "?status=" + encodeURIComponent(status) : "";
  const endpoint = base + filter;

  useEffect(() => {
    const controller = new AbortController();
    setFailure(null);
    setPage(null);
    api.get<Page>(endpoint, { signal: controller.signal, handleAuth: !admin })
      .then((value) => { if (!controller.signal.aborted) setPage(value); })
      .catch((error) => { if (!controller.signal.aborted) setFailure(error); });
    return () => controller.abort();
  }, [admin, endpoint, refresh]);

  async function more() {
    if (!page?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    setFailure(null);
    const separator = filter ? "&" : "?";
    try {
      const next = await api.get<Page>(endpoint + separator + "cursor=" + encodeURIComponent(page.nextCursor), { handleAuth: !admin });
      setPage((current) => current === page ? { ...next, items: [...page.items, ...next.items] } : current);
    } catch (error) {
      setFailure(error);
    } finally {
      setLoadingMore(false);
    }
  }

  if (admin && errorFor(failure, 401)) return <Navigate to="/admin/login" replace />;
  const heading = t(admin ? "support.inbox" : "support.title");
  const available = !errorFor(failure, 403);
  const reload = () => setRefresh((value) => value + 1);

  return (
    <Stack component="section" spacing={2} sx={{ maxWidth: 850, mx: "auto", minWidth: 0 }}>
      <Typography component="h1" variant="h1">{heading}</Typography>
      <Link href={home}>{t("support.back")}</Link>
      {admin && available ? <TextField select label={t("support.filter")} value={status} onChange={(event) => setStatus(event.target.value)} disabled={loadingMore}>
        <MenuItem value="">{t("support.all")}</MenuItem>
        {statuses.map((key) => <MenuItem key={key} value={key}>{t("support.status." + key)}</MenuItem>)}
      </TextField> : null}
      {failure ? <Alert severity="error" action={available ? <Button onClick={reload}>{t("support.retry")}</Button> : undefined}>{errorText(failure, i18n)}</Alert> : null}
      {!page && !failure ? <CardSkeleton /> : null}
      {selected && available ? <TicketThread key={selected} path={base + "/" + encodeURIComponent(selected)} admin={admin} onUpdate={reload} onClose={() => setParams({})} /> : null}
      {!admin && !selected && page ? <NewTicket path={base} onCreated={(id) => { setParams({ ticket: id }); reload(); }} /> : null}
      {page?.items.length === 0 ? <Typography>{t("support.empty")}</Typography> : null}
      {page?.items.length ? (
        <Stack component="ul" spacing={1} sx={{ listStyle: "none", m: 0, p: 0 }}>
          {page.items.map((row) => (
            <Box component="li" key={row.id}>
              <Link href={"?ticket=" + row.id} aria-current={selected === row.id ? "true" : undefined} className="block rounded border border-current p-3">
                <strong dir="auto" className="block break-words">{row.subject}</strong>
                <span>{t("support.category." + row.category)} · {t("support.status." + row.status)}</span>
              </Link>
            </Box>
          ))}
        </Stack>
      ) : null}
      {page?.nextCursor ? <Button disabled={loadingMore} onClick={() => void more()}>{t("support.more")}</Button> : null}
    </Stack>
  );
}

function NewTicket({ path, onCreated }: { path: string; onCreated: (id: string) => void }) {
  const i18n = useT();
  const { t } = i18n;
  const [category, setCategory] = useState<string>(categories[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const ticket = await api.post<Ticket>(path, { subject: form.get("subject"), category, message: form.get("message") });
      onCreated(ticket.id);
    } catch (failure) {
      setError(errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack component="form" spacing={2} onSubmit={submit}>
      <Typography component="h2" variant="h3">{t("support.new")}</Typography>
      <TextField name="subject" label={t("support.subject")} required slotProps={{ htmlInput: { minLength: 3, maxLength: 120, dir: "auto" } }} />
      <TextField select label={t("support.category")} value={category} onChange={(event) => setCategory(event.target.value)}>
        {categories.map((key) => <MenuItem key={key} value={key}>{t("support.category." + key)}</MenuItem>)}
      </TextField>
      <TextField name="message" label={t("support.message")} helperText={t("support.privacyHint")} required multiline minRows={4} slotProps={{ htmlInput: { minLength: 3, maxLength: 3000, dir: "auto" } }} />
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Button type="submit" variant="contained" disabled={busy}>{t("support.send")}</Button>
    </Stack>
  );
}

function TicketThread({ path, admin, onClose, onUpdate }: {
  path: string; admin: boolean; onClose: () => void; onUpdate: () => void;
}) {
  const i18n = useT();
  const { t, locale } = i18n;
  const [thread, setThread] = useState<Thread | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api.get<Thread>(path, { handleAuth: !admin, signal: controller.signal })
      .then((value) => { if (!controller.signal.aborted) setThread(value); })
      .catch((failure) => { if (!controller.signal.aborted) setError(errorText(failure, i18n)); });
    return () => controller.abort();
  }, [admin, i18n, path, reload]);

  async function save(status?: "closed" | "waiting") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (status) await api.put(path + "/status", { status }, { handleAuth: false });
      else {
        await api.post(path + "/replies", { message: reply }, { handleAuth: !admin });
        setReply("");
      }
      setReload((value) => value + 1);
      onUpdate();
    } catch (failure) {
      setError(errorText(failure, i18n));
    } finally {
      setBusy(false);
    }
  }

  const date = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" });
  return (
    <Stack component="section" spacing={2} sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2 }}>
      <Button onClick={onClose} sx={{ alignSelf: "start" }}>{t("support.toList")}</Button>
      {!thread && !error ? <CardSkeleton /> : null}
      {error ? <Alert severity="error" action={<Button onClick={() => setReload((value) => value + 1)}>{t("support.retry")}</Button>}>{error}</Alert> : null}
      {thread ? <>
        <Typography component="h2" variant="h3" dir="auto" sx={{ overflowWrap: "anywhere" }}>{thread.subject}</Typography>
        <Typography role="status">{t("support.status." + thread.status)}</Typography>
        <Typography variant="body2">{t("support.reference")} <bdi>{thread.id}</bdi></Typography>
        <Stack component="ol" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
          {thread.messages.map((entry) => (
            <Box component="li" key={entry.id} sx={{ p: 2, border: 1, borderColor: "divider", borderRadius: 2 }}>
              <Typography variant="body2">{t("support.author." + entry.author)} · <time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time></Typography>
              <Typography dir="auto" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{entry.message}</Typography>
            </Box>
          ))}
        </Stack>
        {thread.status !== "closed" ? (
          <Stack component="form" spacing={2} onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <TextField value={reply} onChange={(event) => setReply(event.target.value)} label={t("support.reply")} required multiline minRows={3} slotProps={{ htmlInput: { minLength: 3, maxLength: 3000, dir: "auto" } }} />
            <Button type="submit" variant="contained" disabled={busy || reply.trim().length < 3}>{t("support.sendReply")}</Button>
          </Stack>
        ) : null}
        {admin ? <Button type="button" variant="outlined" disabled={busy} onClick={() => void save(thread.status === "closed" ? "waiting" : "closed")}>
          {t(thread.status === "closed" ? "support.reopen" : "support.close")}
        </Button> : null}
      </> : null}
    </Stack>
  );
}
