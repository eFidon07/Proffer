import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <EmptyState title="There is no page here" body="The link may be old or mistyped." action={<ButtonLink href="/">Go to the home page</ButtonLink>} />
    </main>
  );
}
