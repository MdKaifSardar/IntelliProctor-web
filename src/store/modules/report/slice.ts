import { createSlice } from "@reduxjs/toolkit";

interface ReportState {
  isLoading: boolean;
}

const initialState: ReportState = {
  isLoading: false,
};

const reportSlice = createSlice({
  name: "report",
  initialState,
  reducers: {
    setReportLoading(state, action) {
      state.isLoading = action.payload;
    },
  },
});

export const { setReportLoading } = reportSlice.actions;
export default reportSlice.reducer;
