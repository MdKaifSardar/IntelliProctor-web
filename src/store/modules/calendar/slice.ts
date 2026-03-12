import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface CalendarEvent {
  id: string;
  title: string;
  date: string; // ISO date
  status: string;
  orgName: string;
}

interface CalendarState {
  events: CalendarEvent[];
  selectedDate: string | null;
  isLoading: boolean;
}

const initialState: CalendarState = {
  events: [],
  selectedDate: null,
  isLoading: false,
};

const calendarSlice = createSlice({
  name: "calendar",
  initialState,
  reducers: {
    setCalendarEvents(state, action: PayloadAction<CalendarEvent[]>) {
      state.events = action.payload;
    },
    selectDate(state, action: PayloadAction<string | null>) {
      state.selectedDate = action.payload;
    },
    setCalendarLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    clearCalendar(state) {
      state.events = [];
      state.selectedDate = null;
    },
  },
});

export const {
  setCalendarEvents,
  selectDate,
  setCalendarLoading,
  clearCalendar,
} = calendarSlice.actions;
export default calendarSlice.reducer;
