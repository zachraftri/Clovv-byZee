export function decodeJson(value, fallback = {}) {
  if (!value) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export async function writeAuditLog(connection, actorId, action, targetType, targetId, payload) {
  await connection.execute(
    `INSERT INTO audit_logs (actor_id, action, target_type, target_id, payload_json)
     VALUES (?, ?, ?, ?, ?)`,
    [actorId || null, action, targetType, String(targetId), JSON.stringify(payload)],
  );
}

export async function latestAuditPayload(executor, action, targetType, targetId) {
  const [rows] = await executor.execute(
    `SELECT payload_json FROM audit_logs
     WHERE action = ? AND target_type = ? AND target_id = ?
     ORDER BY id DESC LIMIT 1`,
    [action, targetType, String(targetId)],
  );
  return decodeJson(rows[0]?.payload_json);
}
