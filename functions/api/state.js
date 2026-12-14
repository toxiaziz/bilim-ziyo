export async function onRequestGet(context) {
  const row = await context.env.DB.prepare(
    "SELECT state_json, updated_at FROM app_state WHERE id = 'main'"
  ).first();

  return Response.json(row ? JSON.parse(row.state_json) : { ok: false, reason: "empty" }, {
    headers: {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function onRequestPost(context) {
  const body = await context.request.text();
  const parsed = JSON.parse(body);

  await context.env.DB.prepare(
    "INSERT INTO app_state (id, state_json, updated_at) VALUES ('main', ?, ?) " +
    "ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at"
  ).bind(JSON.stringify(parsed), new Date().toISOString()).run();

  return Response.json({ ok: true }, {
    headers: {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
