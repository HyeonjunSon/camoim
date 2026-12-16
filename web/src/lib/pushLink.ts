/**
 * The "post to open" field on the admin push composer takes whatever the admin pastes:
 * a site link (https://camoimapp.com/posts/<id>), a path, or the bare id.
 * Returns the 24-hex post id, '' for an empty field, or null when it is not a post reference.
 */
export function parsePostRef(input: string): string | null {
  const v = input.trim();
  if (!v) return '';
  if (/^[a-f0-9]{24}$/i.test(v)) return v.toLowerCase();
  const m = /\/posts\/([a-f0-9]{24})(?:[/?#]|$)/i.exec(v);
  return m ? m[1].toLowerCase() : null;
}
