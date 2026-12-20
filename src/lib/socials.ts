export const VIDEO_STATUSES = ["idea", "scripted", "filmed", "edited", "ready", "posted"] as const;
export type VideoStatus = (typeof VIDEO_STATUSES)[number];
export const STATUS_LABELS: Record<VideoStatus, string> = {
  idea: "Idea",
  scripted: "Scripted",
  filmed: "Filmed",
  edited: "Edited",
  ready: "Ready to post",
  posted: "Posted",
};

export const PLATFORMS = ["youtube", "facebook", "instagram"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: "YouTube",
  facebook: "Facebook",
  instagram: "Instagram",
};
