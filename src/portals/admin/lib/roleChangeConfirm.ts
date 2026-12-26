/** The sentence an Admin sees before a login role changes: who, from what, to what. */
export function roleChangeQuestion(name: string, oldRole: string, newRole: string, label: (role: string) => string) {
  const warning = oldRole === "counselor" && newRole === "telecaller"
    ? "\n\nThis removes counselor access. To assign calls and keep counseling access, cancel and use Assign work."
    : "";
  return `Change the login role for ${name} from ${label(oldRole)} to ${label(newRole)}?${warning}`;
}

/**
 * Asks before every role change and saves only after a yes. Returns true when the change was sent.
 * Cancel sends nothing, so the person keeps their old role.
 */
export async function changeRoleWithConfirm(input: {
  name: string; role: string; newRole: string;
  label: (role: string) => string; ask: (question: string) => boolean | Promise<boolean>; save: (role: string) => Promise<unknown>;
}) {
  if (input.newRole === input.role) return false;
  if (!(await input.ask(roleChangeQuestion(input.name, input.role, input.newRole, input.label)))) return false;
  await input.save(input.newRole);
  return true;
}
