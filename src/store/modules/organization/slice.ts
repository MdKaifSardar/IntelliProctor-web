import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface OrgMembership {
  orgId: string;
  orgName: string;
  role: string;
}

interface OrganizationState {
  currentOrgId: string | null;
  currentOrgName: string | null;
  currentRole: string | null;
  memberships: OrgMembership[];
  isLoading: boolean;
}

const initialState: OrganizationState = {
  currentOrgId: null,
  currentOrgName: null,
  currentRole: null,
  memberships: [],
  isLoading: false,
};

const organizationSlice = createSlice({
  name: "organization",
  initialState,
  reducers: {
    setMemberships(state, action: PayloadAction<OrgMembership[]>) {
      state.memberships = action.payload;
    },
    selectOrg(state, action: PayloadAction<OrgMembership>) {
      state.currentOrgId = action.payload.orgId;
      state.currentOrgName = action.payload.orgName;
      state.currentRole = action.payload.role;
    },
    clearOrg(state) {
      state.currentOrgId = null;
      state.currentOrgName = null;
      state.currentRole = null;
      state.memberships = [];
    },
    setOrgLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
  },
});

export const { setMemberships, selectOrg, clearOrg, setOrgLoading } =
  organizationSlice.actions;
export default organizationSlice.reducer;
