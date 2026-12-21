// The text of a post, filled in from the item: the title, the Resource
// Center description, a caption, the call to action, then the hashtags.
// Plain text: YouTube and Facebook show markdown symbols as typed.
export function composePost({
  title,
  body,
  caption,
  cta,
  hashtags,
}: {
  title: string;
  body: string | null;
  caption: string;
  cta: string | null;
  hashtags: string[];
}) {
  return [title.trim(), body?.trim(), caption.trim(), cta?.trim(), hashtags.join(" ")].filter(Boolean).join("\n\n");
}
