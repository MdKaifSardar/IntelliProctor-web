import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Invite } from "@/lib/models/invite";

interface InviteState {
  invites: Invite[];
  isLoading: boolean;
}

const initialState: InviteState = {
  invites: [],
  isLoading: false,
};

const inviteSlice = createSlice({
  name: "invite",
  initialState,
  reducers: {
    setInvites(state, action: PayloadAction<Invite[]>) {
      state.invites = action.payload;
    },
    setInviteLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    clearInvites(state) {
      state.invites = [];
    },
  },
});

export const { setInvites, setInviteLoading, clearInvites } =
  inviteSlice.actions;
export default inviteSlice.reducer;
