import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Bell, CreditCard, Puzzle, ShieldCheck, SlidersHorizontal, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { APP_NAME, Note } from "@/components/layout/Shared";
import { ProfileTab } from "./ProfileTab";
import { PreferencesTab } from "./PreferencesTab";
import { NotificationsTab } from "./NotificationsTab";
import { PrivacyTab } from "./PrivacyTab";
import { PlanTab } from "./PlanTab";
import { Section } from "./shared";

const TABS = [
  { value: "profile", label: "Profile", icon: User },
  { value: "preferences", label: "Preferences", icon: SlidersHorizontal },
  { value: "notifications", label: "Notifications", icon: Bell },
  { value: "privacy", label: "Privacy", icon: ShieldCheck },
  { value: "extension", label: "Extension", icon: Puzzle },
  { value: "plan", label: "Plan", icon: CreditCard },
] as const;

type Tab = (typeof TABS)[number]["value"];

function ExtensionTab() {
  return (
    <Section title="Browser extension" description="Optional. The only way websites can actually be blocked.">
      <ol className="list-decimal space-y-2 pl-5 text-sm">
        <li>Load the {APP_NAME} Focus Guard extension in a Chromium-based browser (Chrome, Edge, Brave) - it is not in a web store yet, so use "Load unpacked".</li>
        <li>Create an extension token on the Distractions page, then paste it and the server address into the extension's popup.</li>
        <li>Add the sites that pull you away to your distraction list and choose when they are blocked.</li>
      </ol>
      <Note className="mt-4">
        The extension blocks listed websites during focus sessions or schedules, and - only if you allow it in Privacy - reports
        minutes spent on those sites. Apps and offline activities on your list are for awareness only; nothing on your phone
        or computer is blocked outside the browser.
      </Note>
      <Button asChild variant="accent" className="mt-5">
        <Link to="/distractions">Manage tokens and distraction list</Link>
      </Button>
    </Section>
  );
}

export default function Settings() {
  const { tab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const active: Tab = (TABS.find((t) => t.value === tab)?.value ?? "profile") as Tab;
  if (tab && !TABS.some((t) => t.value === tab)) return <Navigate to="/settings" replace />;

  return (
    <div>
      <PageHeader title="Settings" description="Your account, how the app behaves, and your privacy." />
      <Tabs value={active} onValueChange={(v) => navigate(v === "profile" ? "/settings" : `/settings/${v}`)}>
        <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList aria-label="Settings sections" className="w-max">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                <t.icon aria-hidden /> {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="profile" className="focus-visible:outline-none"><ProfileTab /></TabsContent>
        <TabsContent value="preferences" className="focus-visible:outline-none"><PreferencesTab /></TabsContent>
        <TabsContent value="notifications" className="focus-visible:outline-none"><NotificationsTab /></TabsContent>
        <TabsContent value="privacy" className="focus-visible:outline-none"><PrivacyTab /></TabsContent>
        <TabsContent value="extension" className="focus-visible:outline-none"><ExtensionTab /></TabsContent>
        <TabsContent value="plan" className="focus-visible:outline-none"><PlanTab /></TabsContent>
      </Tabs>
    </div>
  );
}
