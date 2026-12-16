import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/challenge")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { issuePowChallenge } = await import("@/lib/pow.server");
          return Response.json(await issuePowChallenge());
        } catch (error) {
          const message = error instanceof Error ? error.message : "Не удалось начать проверку безопасности. Обновите страницу и попробуйте ещё раз.";
          return Response.json({ message }, { status: 500 });
        }
      },
    },
  },
});
