import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { Member } from "@/lib/models/member";

interface RecruitingMemberState {
  members: Member[];
  isLoading: boolean;
}

const initialState: RecruitingMemberState = {
  members: [],
  isLoading: false,
};

const recruitingMemberSlice = createSlice({
  name: "recruitingMember",
  initialState,
  reducers: {
    setMembers(state, action: PayloadAction<Member[]>) {
      state.members = action.payload;
    },
    setMemberLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    clearMembers(state) {
      state.members = [];
    },
  },
});

export const { setMembers, setMemberLoading, clearMembers } =
  recruitingMemberSlice.actions;
export default recruitingMemberSlice.reducer;
