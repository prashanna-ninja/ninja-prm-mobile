import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from "react-native";

import { useDeleteAccount } from "@/api/account.api";
import { AppHeader } from "@/components/app-header";
import { Screen } from "@/components/screen";
import { NotificationSettings } from "@/components/settings/notification-settings";
import { LINKS, SUPPORT_EMAIL } from "@/constants/links";
import { ApiError } from "@/lib/api-client";
import { ArrowLeft, ExternalLink, FileText, Mail, Moon, ShieldCheck, Sun, Trash } from "@/lib/icons";
import { initialsFromName } from "@/lib/format";
import { openWebPage } from "@/lib/open-link";
import { usePush } from "@/providers/push-provider";
import { useSession } from "@/providers/session-provider";
import { useTheme } from "@/providers/theme-provider";

export default function SettingsScreen() {
  const router = useRouter();
  const { data: session, signOut } = useSession();
  const { unregisterForSignOut } = usePush();
  const { theme, toggleTheme } = useTheme();

  const deleteAccount = useDeleteAccount();

  const user = session?.user;
  const version = Constants.expoConfig?.version ?? "—";

  // App Store 5.1.1(v): deletion the user finishes in the app. The server
  // cancels the subscription, deletes everything and emails a confirmation
  // (BACKEND-CHANGES §18). Two steps, because it can't be undone.
  const confirmDeleteAccount = () => {
    Alert.alert(
      "Delete your account?",
      "This permanently deletes your Ninja PRM account and all of its data: contacts, tasks, recordings, messages and integrations. Your subscription is cancelled straight away. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () =>
            Alert.alert(
              "Are you sure?",
              `${user?.email ?? "This account"} and everything in it will be gone for good.`,
              [
                { text: "Cancel", style: "cancel" },
                { text: "Delete account", style: "destructive", onPress: runDelete },
              ],
            ),
        },
      ],
    );
  };

  const runDelete = () => {
    deleteAccount.mutate(undefined, {
      onSuccess: async () => {
        // The server already removed this phone's push token with the
        // account; this only resets local push state. Then sign out locally
        // (clears the cookie, the query cache and drafts).
        await unregisterForSignOut();
        await signOut();
        Alert.alert(
          "Account deleted",
          "Your account and its data have been deleted. A confirmation is on its way to your email.",
        );
      },
      onError: (err) => {
        const message =
          err instanceof ApiError && err.status === 409
            ? err.message
            : `We couldn't delete your account. Nothing was changed. Try again, or email ${SUPPORT_EMAIL}.`;
        Alert.alert("Couldn't delete account", message);
      },
    });
  };

  const confirmSignOut = () => {
    Alert.alert("Sign out?", "You'll need a new sign-in link to get back in.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        // Drop this phone's push token FIRST, while the session can still
        // authorise it — otherwise the next person to sign in here would get
        // this account's texts.
        onPress: async () => {
          await unregisterForSignOut();
          await signOut();
        },
      },
    ]);
  };

  return (
    <Screen>
      <ScrollView contentContainerClassName="px-4 pb-10 gap-6">
        {/* Not a tab any more (2026-10-18) — reached from the gear on Home,
            so it needs a way back. replace, not back(): a hidden tab has no
            stack of its own to pop. */}
        <AppHeader
          title="Settings"
          left={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Home"
              onPress={() => router.replace("/")}
              hitSlop={10}
              className="h-10 w-10 items-center justify-center rounded-full border border-border active:opacity-70"
            >
              <ArrowLeft size={18} color="#52525B" strokeWidth={2} />
            </Pressable>
          }
        />

        <View className="flex-row items-center gap-3 rounded-lg border border-border bg-card p-4">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-primary-soft">
            <Text className="font-sans-semibold text-base text-primary-strong">
              {initialsFromName(user?.name ?? user?.email)}
            </Text>
          </View>
          <View className="min-w-0 flex-1">
            <Text
              numberOfLines={1}
              className="font-sans-medium text-[15px] text-card-foreground"
            >
              {user?.name || "Signed in"}
            </Text>
            <Text numberOfLines={1} className="font-sans text-sm text-muted-foreground">
              {user?.email ?? "—"}
            </Text>
          </View>
        </View>

        <Section title="Appearance">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            onPress={toggleTheme}
            className="flex-row items-center justify-between rounded-lg border border-border bg-card px-4 py-3.5 active:opacity-70"
          >
            <Text className="font-sans text-[15px] text-card-foreground">Theme</Text>
            <View className="flex-row items-center gap-2">
              <Text className="font-sans-medium text-sm capitalize text-muted-foreground">
                {theme}
              </Text>
              {theme === "dark" ? (
                <Moon size={16} color="#A1A1AA" strokeWidth={2} />
              ) : (
                <Sun size={16} color="#71717A" strokeWidth={2} />
              )}
            </View>
          </Pressable>
        </Section>

        <Section title="Notifications">
          <NotificationSettings />
        </Section>

        <Section title="Help & legal">
          <View className="overflow-hidden rounded-lg border border-border bg-card">
            <LinkRow
              label="Support"
              icon={<Mail size={16} color="#71717A" strokeWidth={2} />}
              onPress={() => void openWebPage(LINKS.support)}
            />
            <LinkRow
              label="Privacy Policy"
              icon={<ShieldCheck size={16} color="#71717A" strokeWidth={2} />}
              onPress={() => void openWebPage(LINKS.privacy)}
              divider
            />
            <LinkRow
              label="Terms of Service"
              icon={<FileText size={16} color="#71717A" strokeWidth={2} />}
              onPress={() => void openWebPage(LINKS.terms)}
              divider
            />
          </View>
        </Section>

        <Section title="Account">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            onPress={confirmSignOut}
            disabled={deleteAccount.isPending}
            className="items-center rounded-lg border border-border bg-card px-4 py-3.5 active:opacity-70"
          >
            <Text className="font-sans-medium text-[15px] text-destructive">
              Sign out
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Delete account"
            accessibilityHint="Permanently deletes your account and all of its data"
            onPress={confirmDeleteAccount}
            disabled={deleteAccount.isPending}
            className="flex-row items-center gap-3 rounded-lg border border-border bg-card px-4 py-3.5 active:opacity-70"
          >
            {deleteAccount.isPending ? (
              <ActivityIndicator size="small" color="#DC2626" />
            ) : (
              <Trash size={16} color="#DC2626" strokeWidth={2} />
            )}
            <View className="min-w-0 flex-1">
              <Text className="font-sans-medium text-[15px] text-destructive">
                {deleteAccount.isPending ? "Deleting account…" : "Delete account"}
              </Text>
              <Text className="font-sans text-xs text-muted-foreground">
                Permanently delete your account and data
              </Text>
            </View>
          </Pressable>
        </Section>

        <Text className="text-center font-sans text-xs text-muted-foreground">
          Ninja PRM {version}
        </Text>
      </ScrollView>
    </Screen>
  );
}

function LinkRow({
  label,
  icon,
  onPress,
  divider,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  divider?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      className={`flex-row items-center gap-3 px-4 py-3.5 active:opacity-70 ${
        divider ? "border-t border-border" : ""
      }`}
    >
      {icon}
      <Text className="flex-1 font-sans text-[15px] text-card-foreground">{label}</Text>
      <ExternalLink size={15} color="#A1A1AA" strokeWidth={2} />
    </Pressable>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-2">
      <Text className="font-sans-semibold text-xs uppercase tracking-wide text-muted-foreground">
        {title}
      </Text>
      {children}
    </View>
  );
}
