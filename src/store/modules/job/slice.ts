import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Job } from "@/lib/models/job";

interface JobState {
  jobs: Job[];
  currentJob: Job | null;
  isLoading: boolean;
  hasMore: boolean;
}

const initialState: JobState = {
  jobs: [],
  currentJob: null,
  isLoading: false,
  hasMore: true,
};

const jobSlice = createSlice({
  name: "job",
  initialState,
  reducers: {
    setJobs(state, action: PayloadAction<Job[]>) {
      state.jobs = action.payload;
    },
    appendJobs(state, action: PayloadAction<Job[]>) {
      state.jobs.push(...action.payload);
    },
    setCurrentJob(state, action: PayloadAction<Job | null>) {
      state.currentJob = action.payload;
    },
    setJobLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setHasMore(state, action: PayloadAction<boolean>) {
      state.hasMore = action.payload;
    },
    clearJobs(state) {
      state.jobs = [];
      state.currentJob = null;
      state.hasMore = true;
    },
  },
});

export const {
  setJobs,
  appendJobs,
  setCurrentJob,
  setJobLoading,
  setHasMore,
  clearJobs,
} = jobSlice.actions;
export default jobSlice.reducer;
