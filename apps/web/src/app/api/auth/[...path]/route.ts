import type { NextRequest } from "next/server";
import { getNeonAuth } from "@/features/auth/services/neon-auth-server";

type Context = { params: Promise<{ path: string[] }> };

// Lazy initialization lets builds run without credentials. Missing runtime config fails closed.
async function handle(request: NextRequest, context: Context) {
  try {
    const handlers = getNeonAuth().handler();
    const method = request.method as keyof typeof handlers;
    const handler = handlers[method];
    if (!handler) return new Response(null, { status: 405 });
    const response = await handler(request, context);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return Response.json(
      { message: "Authentication is currently unavailable." },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
