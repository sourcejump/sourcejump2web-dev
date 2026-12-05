// What the site says at an address it doesn't have, including unknown players and removed posts.
import { ArrowLeft } from "lucide-react";
import { ButtonLink } from "@/ui/Button";
import styles from "./NotFoundMessage.module.css";

export function NotFoundMessage() {
  return (
    <section className="mx-auto my-auto flex max-w-sm flex-col items-center gap-3 text-center">
      <div aria-hidden className={styles.code}>
        404
      </div>
      <h1 className="font-display text-2xl font-bold sm:text-3xl">
        Page not found
      </h1>
      <p className="text-text-muted text-sm leading-relaxed text-pretty">
        Nothing is at this address. If you followed a link to a player, they may
        not have played on a SourceJump server yet.
      </p>
      <ButtonLink href="/" className="mt-2">
        <ArrowLeft aria-hidden />
        Go to the home page
      </ButtonLink>
    </section>
  );
}
