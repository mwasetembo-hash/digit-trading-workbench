import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/digits")({
  beforeLoad: () => {
    throw redirect({ to: "/", hash: "digit-studio" });
  },
});
