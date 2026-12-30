export type MediaFolder =
  | "banners"
  | "ads"
  | "learn"
  | "festivals"
  | "wallet"
  | "documents"
  | "videos"
  | "avatars"
  | "general";

export type MediaKind = "image" | "video" | "document" | "audio" | "lottie";

export interface MediaLimitsConfig {
  maxImageMb: number;
  maxVideoMb: number;
  maxDocumentMb: number;
  maxAudioMb: number;
  maxLottieKb: number;
  maxImageWidthPx: number;
  maxImageHeightPx: number;
  totalQuotaGb: number;
  allowImages: boolean;
  allowVideos: boolean;
  allowDocuments: boolean;
  allowAudio: boolean;
  allowLottie: boolean;
  autoWebpHint: boolean;
}

export const DEFAULT_MEDIA_LIMITS: MediaLimitsConfig = {
  maxImageMb: 5,
  maxVideoMb: 25,
  maxDocumentMb: 10,
  maxAudioMb: 5,
  maxLottieKb: 512,
  maxImageWidthPx: 4096,
  maxImageHeightPx: 4096,
  totalQuotaGb: 5,
  allowImages: true,
  allowVideos: true,
  allowDocuments: true,
  allowAudio: true,
  allowLottie: true,
  autoWebpHint: true,
};

export const MEDIA_FOLDERS: Array<{ id: MediaFolder; label: string; hint: string }> = [
  { id: "banners", label: "Banners", hint: "Home & screen top banners, launch popups" },
  { id: "ads", label: "Ads & Sponsors", hint: "Sponsor images and Watch & Earn media" },
  { id: "learn", label: "Learn Academy", hint: "Lesson covers and PDF study guides" },
  { id: "festivals", label: "Festivals", hint: "Diwali, Holi & seasonal hero artwork" },
  { id: "wallet", label: "Wallet Skins", hint: "Debit/member card backgrounds (1.58:1)" },
  { id: "videos", label: "Videos", hint: "Short MP4/WebM promos & reward ads" },
  { id: "documents", label: "Documents", hint: "KFS templates & compliance PDFs" },
  { id: "avatars", label: "Avatars", hint: "Square profile & badge graphics" },
  { id: "general", label: "General", hint: "Shared assets & Lottie animations" },
];

export interface CropPreset {
  id: string;
  label: string;
  ratio: number | null; // null = free crop
  recommendedSize: string;
  usage: string;
}

export const CROP_PRESETS: CropPreset[] = [
  { id: "free", label: "Free", ratio: null, recommendedSize: "Custom", usage: "Any custom aspect ratio" },
  { id: "banner_16_9", label: "16:9", ratio: 16 / 9, recommendedSize: "1280×720", usage: "Banners, Learn covers, video posters" },
  { id: "strip_3_1", label: "3:1", ratio: 3 / 1, recommendedSize: "1200×400", usage: "Slim top strip banners" },
  { id: "wallet_card", label: "1.58:1", ratio: 1.586, recommendedSize: "1200×756", usage: "Wallet / Member Pass card skin" },
  { id: "native_4_3", label: "4:3", ratio: 4 / 3, recommendedSize: "1200×900", usage: "Native sponsor cards" },
  { id: "square", label: "1:1", ratio: 1, recommendedSize: "800×800", usage: "Icons, avatars, festival badges" },
  { id: "story", label: "9:16", ratio: 9 / 16, recommendedSize: "720×1280", usage: "Vertical popups & reels" },
];

export interface MediaAssetRecord {
  id: string;
  key: string;
  url: string;
  originalName: string;
  title: string;
  alt: string;
  folder: MediaFolder;
  kind: MediaKind;
  mimeType: string;
  ext: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  sha256: string;
  tags: string[];
  uploadedByUid: string;
  uploadedByEmail: string;
  createdAt: string;
  updatedAt: string;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 100 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}
