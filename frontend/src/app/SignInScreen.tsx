import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import {
  type MadeUpPerson,
  readSavedSignIn,
  type SignInSettings,
  signInAs,
  signInWithPassword,
} from "@/api/session";
import { Field, fieldProps } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const COULDNT_SIGN_IN = "Couldn't sign in. Check your connection and try again.";

/**
 * One panel in the middle of the page (2.8, 3.6): Supabase's email and password, or the local
 * stand-in's made-up people. With no settings, the backend couldn't be reached.
 */
export function SignInScreen({ settings }: { settings: SignInSettings | null }) {
  return (
    <main className="grid min-h-screen place-items-center px-6 py-10">
      <div className="w-[400px] rounded-panel bg-panel p-8">
        <p className="text-section font-semibold tracking-[-0.015em]">Accountable</p>
        <h1 className="mt-5 text-title font-semibold tracking-[-0.02em]">Sign in</h1>
        <div className="mt-6">
          {settings === null && <Unreachable />}
          {settings?.kind === "local" && <MadeUpPeople people={settings.people} />}
          {settings?.kind === "supabase" && <PasswordForm />}
        </div>
      </div>
    </main>
  );
}

function ErrorLine({ children }: { children: string }) {
  return (
    <p role="alert" className="text-[13px] text-rasp-ink">
      {children}
    </p>
  );
}

function Unreachable() {
  return (
    <div className="grid gap-4">
      <ErrorLine>Couldn't reach Accountable. Check that it's running, then try again.</ErrorLine>
      <Button variant="secondary" onClick={() => void readSavedSignIn()}>
        Try again
      </Button>
    </div>
  );
}

/** The local stand-in: click a made-up person to sign in as them. No password. */
function MadeUpPeople({ people }: { people: MadeUpPerson[] }) {
  const [signingIn, setSigningIn] = useState(false);
  const [failed, setFailed] = useState(false);

  async function choose(person: MadeUpPerson) {
    setSigningIn(true);
    setFailed(false);
    if ((await signInAs(person.id)) === "signed-in") return;
    setFailed(true);
    setSigningIn(false);
  }

  return (
    <div className="grid gap-3">
      <p className="text-ink-muted">
        This copy runs on this computer with made-up people. Choose who to sign in as.
      </p>
      <ul className="-mx-3 grid gap-1">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void choose(person)}
              className="grid w-full rounded-control px-3 py-2 text-left transition-colors hover:bg-page disabled:opacity-60"
            >
              <span>{person.name ?? person.email}</span>
              {person.name && <span className="text-small text-ink-muted">{person.email}</span>}
            </button>
          </li>
        ))}
      </ul>
      {failed && <ErrorLine>{COULDNT_SIGN_IN}</ErrorLine>}
    </div>
  );
}

type Credentials = { email: string; password: string };

/** Supabase Auth's email and password, which the browser's password manager can fill. */
function PasswordForm() {
  const uid = useId();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm<Credentials>({ defaultValues: { email: "", password: "" } });
  const errors = form.formState.errors;
  const signingIn = form.formState.isSubmitting;

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setFailure(null);
    const outcome = await signInWithPassword(email.trim(), password);
    if (outcome === "signed-in") return;
    if (outcome === "wrong-email-or-password") {
      form.setValue("password", "");
      setFailure("Wrong email or password.");
    } else {
      setFailure(COULDNT_SIGN_IN);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <Field id={`${uid}-email`} label="Email" error={errors.email?.message}>
        <Input
          {...fieldProps(`${uid}-email`, errors.email?.message)}
          type="email"
          autoComplete="username"
          {...form.register("email", {
            validate: (value) => value.trim() !== "" || "Enter your email.",
          })}
        />
      </Field>
      <Field id={`${uid}-password`} label="Password" error={errors.password?.message}>
        <Input
          {...fieldProps(`${uid}-password`, errors.password?.message)}
          type="password"
          autoComplete="current-password"
          {...form.register("password", { required: "Enter your password." })}
        />
      </Field>
      {failure && <ErrorLine>{failure}</ErrorLine>}
      <Button type="submit" disabled={signingIn} className="mt-2 w-full">
        {signingIn ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
