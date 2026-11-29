import { getActorContext } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameOrigin } from "@/lib/http/security";
import { updateProduction } from "@/lib/services/production-service";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActorContext();
  if (!actor) return Response.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  try {
    assertSameOrigin(request);
    const { id } = await params;
    const payload = await request.json();
    const questionnaire = updateProduction(getDb(), actor, id, payload);
    return Response.json({ questionnaire });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ error: error.message }, { status: 403 });
    if (error instanceof NotFoundError) return Response.json({ error: error.message }, { status: 404 });
    if (error instanceof ValidationError || error instanceof SyntaxError) {
      return Response.json({ error: "Dữ liệu hậu kỳ không hợp lệ." }, { status: 400 });
    }
    throw error;
  }
}
