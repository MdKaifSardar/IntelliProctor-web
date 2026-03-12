import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface DashboardStats {
  totalJobs: number;
  activeInterviews: number;
  totalCandidates: number;
  flaggedCount: number;
}

interface DashboardState {
  stats: DashboardStats;
  isLoading: boolean;
}

const initialState: DashboardState = {
  stats: {
    totalJobs: 0,
    activeInterviews: 0,
    totalCandidates: 0,
    flaggedCount: 0,
  },
  isLoading: false,
};

const dashboardSlice = createSlice({
  name: "dashboard",
  initialState,
  reducers: {
    setDashboardStats(state, action: PayloadAction<DashboardStats>) {
      state.stats = action.payload;
    },
    setDashboardLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
  },
});

export const { setDashboardStats, setDashboardLoading } =
  dashboardSlice.actions;
export default dashboardSlice.reducer;
