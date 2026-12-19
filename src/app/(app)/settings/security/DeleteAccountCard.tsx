import { Button, Card, Field, Input } from "@/components/ui";
import { ConfirmSubmit } from "@/components/ui/client";
import type { Dictionary } from "@/lib/i18n";
import { deleteAccount, sendDeleteCode } from "./actions";

/**
 * "Delete account permanently": needs the typed email and either the current password or, for accounts
 * without one (Google or email-code sign-in), a one-time code sent to the email.
 */
export function DeleteAccountCard({ t }: { t: Dictionary }) {
  const ts = t.settings;
  return (
    <Card title={ts.deleteTitle} className="border-red-200">
      <p className="mb-4 text-sm text-ink-soft">{ts.deleteHelp}</p>
      <form action={deleteAccount} className="space-y-3">
        <Field label={ts.deleteEmail}><Input type="email" name="confirm_email" autoComplete="off" required /></Field>
        <Field label={ts.deletePassword}><Input type="password" name="password" autoComplete="current-password" /></Field>
        <Field label={ts.deleteCode} hint={ts.deleteCodeHelp}><Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} pattern="[0-9 ]*" /></Field>
        <ConfirmSubmit variant="danger" message={ts.deleteConfirm}>{ts.deleteButton}</ConfirmSubmit>
      </form>
      <form action={sendDeleteCode} className="mt-3">
        <Button type="submit" variant="secondary">{ts.deleteSendCode}</Button>
      </form>
    </Card>
  );
}
