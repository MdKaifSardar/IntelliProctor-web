import { configureStore } from "@reduxjs/toolkit";

import authReducer from "./modules/auth/slice";
import organizationReducer from "./modules/organization/slice";
import jobReducer from "./modules/job/slice";
import interviewCreationReducer from "./modules/interviewCreation/slice";
import recruitingMemberReducer from "./modules/recruitingMember/slice";
import inviteReducer from "./modules/invite/slice";
import candidateReducer from "./modules/candidate/slice";
import sessionReducer from "./modules/session/slice";
import reportReducer from "./modules/report/slice";
import notificationsReducer from "./modules/notifications/slice";
import calendarReducer from "./modules/calendar/slice";
import dashboardReducer from "./modules/dashboard/slice";
import themeReducer from "./modules/theme/slice";

export const makeStore = () =>
  configureStore({
    reducer: {
      auth: authReducer,
      organization: organizationReducer,
      job: jobReducer,
      interviewCreation: interviewCreationReducer,
      recruitingMember: recruitingMemberReducer,
      invite: inviteReducer,
      candidate: candidateReducer,
      session: sessionReducer,
      report: reportReducer,
      notifications: notificationsReducer,
      calendar: calendarReducer,
      dashboard: dashboardReducer,
      theme: themeReducer,
    },
    devTools: process.env.NODE_ENV !== "production",
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
