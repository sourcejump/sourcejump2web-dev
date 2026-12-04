// Shared page width and spacing for the beginner guide and command directory.
import { Page } from "@/ui/Page";

export default function HelpLayout({ children }: LayoutProps<"/help">) {
  return (
    <Page
      width="fill"
      className="mx-auto max-w-(--breakpoint-2xl) gap-5 px-4 py-5 lg:px-6 lg:py-6"
    >
      {children}
    </Page>
  );
}
