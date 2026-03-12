import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Interview } from "@/lib/models/interview";

interface InterviewCreationState {
  interviews: Interview[];
  currentInterview: Interview | null;
  isLoading: boolean;
}

const initialState: InterviewCreationState = {
  interviews: [],
  currentInterview: null,
  isLoading: false,
};

const interviewCreationSlice = createSlice({
  name: "interviewCreation",
  initialState,
  reducers: {
    setInterviews(state, action: PayloadAction<Interview[]>) {
      state.interviews = action.payload;
    },
    setCurrentInterview(state, action: PayloadAction<Interview | null>) {
      state.currentInterview = action.payload;
    },
    setInterviewLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    clearInterviews(state) {
      state.interviews = [];
      state.currentInterview = null;
    },
  },
});

export const {
  setInterviews,
  setCurrentInterview,
  setInterviewLoading,
  clearInterviews,
} = interviewCreationSlice.actions;
export default interviewCreationSlice.reducer;
