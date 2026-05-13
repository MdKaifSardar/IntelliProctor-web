export interface InterviewDetail {
  id: string;
  title: string;
  status: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  candidateCount: number;
  config: {
    active_modules: string[];
    detect_multiple_faces: boolean;
    forbidden_objects: string[];
    confidence_threshold: number;
    audio_enabled: boolean;
    noise_sensitivity: number;
    gaze_sensitivity: number;
    face_absence_timeout: number;
    alert_cooldown: number;
    risk_weights: {
      multiple_faces: number;
      no_face: number;
      gaze: number;
      audio: number;
    };
    time_limit_minutes: number;
    shuffle_options: boolean;
    blueprint?: { groupId: string; count: number }[];
  };
  bufferMinutes: number;
}

export interface SessionItem {
  id: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  riskScore: number | null;
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
  verifiedScore: number | null;
  maxScore: number | null;
  manualScore: number | null;
  hmDecision: string | null;
  createdAt: string | null;
  joinCode?: string;
}
