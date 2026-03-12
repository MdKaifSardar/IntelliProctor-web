import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Notification } from "@/lib/models/notification";

interface NotificationsState {
  items: Notification[];
  unreadCount: number;
  isLoading: boolean;
  hasMore: boolean;
}

const initialState: NotificationsState = {
  items: [],
  unreadCount: 0,
  isLoading: false,
  hasMore: true,
};

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {
    setNotifications(state, action: PayloadAction<Notification[]>) {
      state.items = action.payload;
      state.unreadCount = action.payload.filter((n) => !n.read).length;
    },
    appendNotifications(state, action: PayloadAction<Notification[]>) {
      state.items.push(...action.payload);
      state.unreadCount = state.items.filter((n) => !n.read).length;
    },
    markAsRead(state, action: PayloadAction<string>) {
      const item = state.items.find((n) => n.id === action.payload);
      if (item) {
        item.read = true;
        state.unreadCount = state.items.filter((n) => !n.read).length;
      }
    },
    setNotifLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setNotifHasMore(state, action: PayloadAction<boolean>) {
      state.hasMore = action.payload;
    },
    clearNotifications(state) {
      state.items = [];
      state.unreadCount = 0;
      state.hasMore = true;
    },
  },
});

export const {
  setNotifications,
  appendNotifications,
  markAsRead,
  setNotifLoading,
  setNotifHasMore,
  clearNotifications,
} = notificationsSlice.actions;
export default notificationsSlice.reducer;
