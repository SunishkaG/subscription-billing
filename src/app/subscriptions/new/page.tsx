import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { NewSubscriptionForm } from "@/components/NewSubscriptionForm";
import { getSessionUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function NewSubscriptionPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const users =
    user.role === "BILLING_ADMIN"
      ? await db.user.findMany({
          select: { id: true, name: true, email: true, role: true },
          orderBy: [{ role: "desc" }, { name: "asc" }],
        })
      : [user];

  return (
    <AppShell user={user}>
      <NewSubscriptionForm currentUser={user} users={users} />
    </AppShell>
  );
}
