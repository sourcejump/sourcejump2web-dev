// Help page for a new player: what bunnyhopping and SourceJump are, and how to start bhopping.
import type { Metadata } from "next";
import { HelpGuide } from "@/features/help/HelpGuide";
import { PageView } from "@/ui/Page";

export const metadata: Metadata = {
  title: "Help",
  description:
    "What bunnyhopping and SourceJump are, how to strafe and gain speed, the styles, and how to start playing.",
};

export default function HelpPage() {
  return (
    <PageView className="help-guide">
      <HelpGuide />
    </PageView>
  );
}
