// The account corner: the signed-in player's menu, or a sign-in button. Rendered per request.
import { signedInPlayer } from "@/features/auth/signedInPlayer";
import { AccountMenu } from "./AccountMenu";
import { SignInButton } from "./SignInButton";

/** `block` fills the side panel's width. */
export async function AccountArea({ block = false }: { block?: boolean }) {
  const me = await signedInPlayer();
  return me ? <AccountMenu me={me} /> : <SignInButton block={block} />;
}
