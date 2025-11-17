
import { LiveSession as GenAiLiveSession } from '@google/genai';

export type Mode = 'low-latency' | 'thinking' | 'search' | 'voice';
export type AIPersona = 'Male' | 'Female';

export interface Source {
  uri: string;
  title: string;
}

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
  sources?: Source[];
}

// Re-exporting for easier access in the app
export type LiveSession = GenAiLiveSession;
