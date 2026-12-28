// Test stand-in for a host's independent record. Write each approved task and
// claim out in the test; anything else gets no proof.
export const approve = (...rules) => facts => {
  const rule = rules.find(r => r.id === facts.id);
  return rule ? { ...facts, ref: rule.ref ?? "policy", pin: rule.pin, engine: rule.engine,
    origin: rule.pin?.originalUser ? "user" : "policy", allowRoleOverride: true, revoked: false,
    expiresAt: Number.MAX_SAFE_INTEGER } : null;
};
