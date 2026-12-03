import { useState, type FormEvent } from 'react';
import { buttonClass, Button, TextField } from '../../components/form';
import { useToast } from '../../components/toast';
import { useSession } from '../session/session';
import { useTestEmail } from './use-email-settings';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sends a short message with the saved settings, so a wrong setting shows up before anyone is added. */
export function TestEmail() {
  const session = useSession();
  const test = useTestEmail();
  const toast = useToast();
  const [to, setTo] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const address = to.trim();
    if (!EMAIL.test(address)) {
      setProblem('Enter the email address to send the test to.');
      return;
    }
    setProblem(undefined);
    setBusy(true);
    const outcome = await test(address);
    setBusy(false);
    if (outcome.ok) toast.success(`Test email sent to ${address}. Check that it arrived.`);
    else toast.error(`The test email could not be sent. ${outcome.message}`);
  };

  return (
    <section aria-labelledby="test-email" className="flex flex-col gap-3">
      <h2 id="test-email" className="text-lg font-semibold">
        Send a Test Email
      </h2>
      <form onSubmit={(e) => void submit(e)} className="flex max-w-xl flex-col gap-3" noValidate>
        <TextField
          label="Send the test to"
          hint={
            session.status === 'signed-in'
              ? 'Your address, or any address you can read.'
              : undefined
          }
          name="test-to"
          type="email"
          autoCapitalize="none"
          spellCheck={false}
          value={to}
          error={problem}
          onChange={(e) => {
            setTo(e.target.value);
          }}
        />
        <Button type="submit" busy={busy} className={`${buttonClass} self-start`}>
          {busy ? 'Sending…' : 'Send test email'}
        </Button>
      </form>
    </section>
  );
}
