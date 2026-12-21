// The text of a post: the caption, the call to action, then the hashtags.
export function composePost(caption: string, cta: string | null, hashtags: string[]) {
  return [caption.trim(), cta?.trim(), hashtags.join(" ")].filter(Boolean).join("\n\n");
}
