export const VIDEO_STATUSES = ["idea", "planning", "prepping", "finalizing", "posting", "posted"] as const;
export type VideoStatus = (typeof VIDEO_STATUSES)[number];
export const STATUS_LABELS: Record<VideoStatus, string> = {
  idea: "Idea",
  planning: "Planning",
  prepping: "Prepping",
  finalizing: "Finalizing",
  posting: "Posting",
  posted: "Posted",
};

export const PLATFORMS = ["youtube", "facebook", "instagram"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: "YouTube",
  facebook: "Facebook",
  instagram: "Instagram",
};
