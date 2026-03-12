import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface CandidateInfo {
  uid: string;
  email: string;
}

interface CandidateState {
  candidates: CandidateInfo[];
  isLoading: boolean;
  hasMore: boolean;
}

const initialState: CandidateState = {
  candidates: [],
  isLoading: false,
  hasMore: true,
};

const candidateSlice = createSlice({
  name: "candidate",
  initialState,
  reducers: {
    setCandidates(state, action: PayloadAction<CandidateInfo[]>) {
      state.candidates = action.payload;
    },
    appendCandidates(state, action: PayloadAction<CandidateInfo[]>) {
      state.candidates.push(...action.payload);
    },
    setCandidateLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setCandidateHasMore(state, action: PayloadAction<boolean>) {
      state.hasMore = action.payload;
    },
    clearCandidates(state) {
      state.candidates = [];
      state.hasMore = true;
    },
  },
});

export const {
  setCandidates,
  appendCandidates,
  setCandidateLoading,
  setCandidateHasMore,
  clearCandidates,
} = candidateSlice.actions;
export default candidateSlice.reducer;
