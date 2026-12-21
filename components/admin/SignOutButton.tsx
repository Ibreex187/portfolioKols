// A plain form that posts to the signOutOfAdmin server action. It is a Server
// Component and needs no client JavaScript.
import { signOutOfAdmin } from "@/app/admin/auth-actions";

export function SignOutButton() {
  return (
    <form action={signOutOfAdmin}>
      <button
        type="submit"
        className="inline-flex items-center justify-center rounded-md border border-foreground/20 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Sign out
      </button>
    </form>
  );
}
