import { checkSession } from "@/lib/actions/auth/actions";
import { redirect } from "next/navigation";
import HubView from "./HubView";

export default async function HomePage() {
  // 1. Fetch session on the server
  const result = await checkSession();

  // 2. Security: If no session, redirect to login
  if (!result.success || !result.data) {
    redirect("/login");
  }

  // 3. Extract data for hydration
  const initialUser = {
    uid: result.data.uid,
    email: result.data.email,
    displayName: result.data.displayName || "",
  };

  const initialMemberships = result.data.orgMemberships.map((m) => ({
    orgId: m.orgId,
    orgName: m.orgName,
    role: m.role,
  }));

  // 4. Render the Client View with pre-fetched data
  return (
    <HubView 
      initialUser={initialUser} 
      initialMemberships={initialMemberships} 
    />
  );
}
