import type { ReactNode } from "react";

export function StaffWorkspace({
  navigation,
  children,
}: {
  navigation: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-5 lg:flex-row lg:gap-6 lg:px-6 lg:py-6">
      {navigation}
      {children}
    </div>
  );
}
