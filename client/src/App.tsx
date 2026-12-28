import { Route, Switch } from "wouter";
import Protected from "./_core/Protected";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import RoleHome from "./pages/RoleHome";
import MemberHome from "./pages/MemberHome";
import MemberCheckin from "./pages/MemberCheckin";
import MemberAttendance from "./pages/MemberAttendance";
import MemberStreak from "./pages/MemberStreak";
import MemberRenew from "./pages/MemberRenew";
import MemberAddons from "./pages/MemberAddons";
import MemberSettings from "./pages/MemberSettings";
import OwnerDashboard from "./pages/OwnerDashboard";
import OwnerMembers from "./pages/OwnerMembers";
import OwnerFollowups from "./pages/OwnerFollowups";
import OwnerRenewals from "./pages/OwnerRenewals";
import OwnerPlans from "./pages/OwnerPlans";
import OwnerAddons from "./pages/OwnerAddons";
import OwnerStaff from "./pages/OwnerStaff";
import OwnerSettings from "./pages/OwnerSettings";
import OwnerAudit from "./pages/OwnerAudit";
import StaffDesk from "./pages/StaffDesk";

export default function App() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/login" component={Login} />
      <Route path="/signup" component={Signup} />
      <Route path="/app">
        <Protected><RoleHome /></Protected>
      </Route>
      <Route path="/m">
        <Protected><MemberHome /></Protected>
      </Route>
      <Route path="/m/checkin">
        <Protected><MemberCheckin /></Protected>
      </Route>
      <Route path="/m/attendance">
        <Protected><MemberAttendance /></Protected>
      </Route>
      <Route path="/m/streak">
        <Protected><MemberStreak /></Protected>
      </Route>
      <Route path="/m/renew">
        <Protected><MemberRenew /></Protected>
      </Route>
      <Route path="/m/addons">
        <Protected><MemberAddons /></Protected>
      </Route>
      <Route path="/m/settings">
        <Protected><MemberSettings /></Protected>
      </Route>
      <Route path="/o">
        <Protected><OwnerDashboard /></Protected>
      </Route>
      <Route path="/o/members">
        <Protected><OwnerMembers /></Protected>
      </Route>
      <Route path="/o/followups">
        <Protected><OwnerFollowups /></Protected>
      </Route>
      <Route path="/o/renewals">
        <Protected><OwnerRenewals /></Protected>
      </Route>
      <Route path="/o/plans">
        <Protected><OwnerPlans /></Protected>
      </Route>
      <Route path="/o/addons">
        <Protected><OwnerAddons /></Protected>
      </Route>
      <Route path="/o/staff">
        <Protected><OwnerStaff /></Protected>
      </Route>
      <Route path="/o/settings">
        <Protected><OwnerSettings /></Protected>
      </Route>
      <Route path="/o/audit">
        <Protected><OwnerAudit /></Protected>
      </Route>
      <Route path="/s">
        <Protected><StaffDesk /></Protected>
      </Route>
      <Route>{() => <div className="p-8">Not found</div>}</Route>
    </Switch>
  );
}
