import { BrowserRouter, Route, Routes } from "react-router-dom";
import DashboardLayout from "./layout/DashboardLayout";
import { AdminRoute, FallbackRedirect, MemberRoute, ProtectedRoute, TrainerRoute } from "./routes/routeGuards";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import Trainers from "./pages/Trainers";
import Plans from "./pages/Plans";
import Enrollments from "./pages/Enrollments";
import Payments from "./pages/Payments";
import Attendance from "./pages/Attendance";
import TrainerDashboard from "./pages/trainer/TrainerDashboard";
import TrainerMembers from "./pages/trainer/TrainerMembers";
import TrainerWorkouts from "./pages/trainer/TrainerWorkouts";
import TrainerDiets from "./pages/trainer/TrainerDiets";
import TrainerAttendance from "./pages/trainer/TrainerAttendance";
import TrainerProfile from "./pages/trainer/TrainerProfile";
import MemberDashboard from "./pages/member/MemberDashboard";
import MemberMembership from "./pages/member/MemberMembership";
import MemberWorkout from "./pages/member/MemberWorkout";
import MemberDiet from "./pages/member/MemberDiet";
import MemberAttendance from "./pages/member/MemberAttendance";
import MemberProgress from "./pages/member/MemberProgress";
import MemberProfile from "./pages/member/MemberProfile";
import Notifications from "./pages/Notifications";
import Engagement from "./pages/Engagement";
import Reports from "./pages/Reports";
import Retention from "./pages/Retention";
import Sessions from "./pages/Sessions";
import CoachChat from "./pages/CoachChat";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route element={<AdminRoute />}>
              <Route index element={<Dashboard />} />
              <Route path="members" element={<Members />} />
              <Route path="trainers" element={<Trainers />} />
              <Route path="plans" element={<Plans />} />
              <Route path="enrollments" element={<Enrollments />} />
              <Route path="payments" element={<Payments />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="sessions" element={<Sessions />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="engagement" element={<Engagement />} />
              <Route path="reports" element={<Reports />} />
              <Route path="retention" element={<Retention />} />
            </Route>
            <Route path="trainer" element={<TrainerRoute />}>
              <Route index element={<TrainerDashboard />} />
              <Route path="members" element={<TrainerMembers />} />
              <Route path="workouts" element={<TrainerWorkouts />} />
              <Route path="diets" element={<TrainerDiets />} />
              <Route path="attendance" element={<TrainerAttendance />} />
              <Route path="sessions" element={<Sessions />} />
              <Route path="chat" element={<CoachChat />} />
              <Route path="engagement" element={<Engagement />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="profile" element={<TrainerProfile />} />
            </Route>
            <Route path="member" element={<MemberRoute />}>
              <Route index element={<MemberDashboard />} />
              <Route path="membership" element={<MemberMembership />} />
              <Route path="workout" element={<MemberWorkout />} />
              <Route path="diet" element={<MemberDiet />} />
              <Route path="attendance" element={<MemberAttendance />} />
              <Route path="sessions" element={<Sessions />} />
              <Route path="chat" element={<CoachChat />} />
              <Route path="progress" element={<MemberProgress />} />
              <Route path="engagement" element={<Engagement />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="profile" element={<MemberProfile />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<FallbackRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
