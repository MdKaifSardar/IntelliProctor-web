import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Session } from "@/lib/models/session";

interface SessionState {
  sessions: Session[];
  currentSession: Session | null;
  isLoading: boolean;
  hasMore: boolean;
}

const initialState: SessionState = {
  sessions: [],
  currentSession: null,
  isLoading: false,
  hasMore: true,
};

const sessionSlice = createSlice({
  name: "session",
  initialState,
  reducers: {
    setSessions(state, action: PayloadAction<Session[]>) {
      state.sessions = action.payload;
    },
    appendSessions(state, action: PayloadAction<Session[]>) {
      state.sessions.push(...action.payload);
    },
    setCurrentSession(state, action: PayloadAction<Session | null>) {
      state.currentSession = action.payload;
    },
    setSessionLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setSessionHasMore(state, action: PayloadAction<boolean>) {
      state.hasMore = action.payload;
    },
    clearSessions(state) {
      state.sessions = [];
      state.currentSession = null;
      state.hasMore = true;
    },
  },
});

export const {
  setSessions,
  appendSessions,
  setCurrentSession,
  setSessionLoading,
  setSessionHasMore,
  clearSessions,
} = sessionSlice.actions;
export default sessionSlice.reducer;
