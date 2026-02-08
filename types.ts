
export interface ApiKey {
  key: string;
  isValid: boolean | null; // null: unchecked, true: valid, false: invalid
}

export interface GenerationParams {
  mascotTypes: string[];
}

export interface GeneratedImage {
  prompt: string;
  dataUrl: string;
}
