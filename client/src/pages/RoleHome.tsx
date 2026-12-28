import { Redirect } from "wouter";
import { useMe, Loading } from "@/components/Shell";

export default function RoleHome() {
  const me = useMe();
  if (me.isLoading) return <div className="p-8"><Loading /></div>;
  const a = me.data?.actor;
  if (!a) return <Redirect to="/login" />;
  if (a.kind === "member") return <Redirect to="/m" />;
  return <Redirect to={a.role === "owner" ? "/o" : "/s"} />;
}
