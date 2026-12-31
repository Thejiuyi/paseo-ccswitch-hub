import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import {
  Loading,
  ScrollView,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import { bridgeSettings } from "../shared/settings";
import { useHubTranslation } from "./i18n";

export function BridgeSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const { t } = useHubTranslation();
  const settings = useSettings(bridgeSettings);

  const styles = useMemo(() => {
    const sm = theme.fontSize?.sm ?? 13;
    return {
      root: {
        flex: 1,
        backgroundColor: theme.colors.surface0,
      },
      content: {
        padding: layout.compact ? 16 : 24,
        gap: layout.compact ? 14 : 18,
      },
      button: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      buttonText: {
        fontSize: sm,
        fontWeight: "500" as const,
        color: theme.colors.foreground,
      },
      errorText: {
        fontSize: sm,
        color: theme.colors.statusDanger,
      },
    };
  }, [theme, layout.compact]);

  if (settings.status === "loading") {
    return (
      <View style={styles.root}>
        <Loading />
      </View>
    );
  }

  if (settings.status === "error") {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <SettingsSection title={t("nav.hubTitle")}>
          <SettingsCard>
            <SettingsRow label={t("settings.loadError")} error={settings.error}>
              <Pressable
                accessibilityRole="button"
                style={styles.button}
                onPress={() => {
                  void settings.reload();
                }}
              >
                <Text style={styles.buttonText}>{t("settings.retry")}</Text>
              </Pressable>
            </SettingsRow>
          </SettingsCard>
        </SettingsSection>
      </ScrollView>
    );
  }

  if (settings.status === "invalid") {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content}>
        <SettingsSection title={t("nav.hubTitle")}>
          <SettingsCard>
            <SettingsRow label={t("settings.invalidSettings")} error={settings.error}>
              <Pressable
                accessibilityRole="button"
                style={styles.button}
                onPress={() => {
                  void settings.reset();
                }}
              >
                <Text style={styles.buttonText}>{t("settings.reset")}</Text>
              </Pressable>
            </SettingsRow>
          </SettingsCard>
        </SettingsSection>
      </ScrollView>
    );
  }

  const { values, revision, saving, saveError } = settings;
  const updateField = <K extends keyof typeof values>(key: K, value: (typeof values)[K]) => {
    void settings.save({ ...values, [key]: value }, revision);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <SettingsSection title={t("settings.sectionInterface")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("settings.showPillLabel")}
            hint={t("settings.showPillHint")}
            value={values.showComposerPill}
            disabled={saving}
            onValueChange={(next) => updateField("showComposerPill", next)}
          />
          <SettingsSwitch
            label={t("settings.showProxyLabel")}
            hint={t("settings.showProxyHint")}
            value={values.showProxyDetails}
            disabled={saving}
            onValueChange={(next) => updateField("showProxyDetails", next)}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t("settings.sectionCoordination")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("settings.autoReloadLabel")}
            hint={t("settings.autoReloadHint")}
            value={values.autoReloadSessionsOnSwitch}
            disabled={saving}
            onValueChange={(next) => updateField("autoReloadSessionsOnSwitch", next)}
          />
          <SettingsSwitch
            label={t("settings.agyEnvLabel")}
            hint={t("settings.agyEnvHint")}
            value={values.agyGatewayEnvFallback}
            disabled={saving}
            onValueChange={(next) => updateField("agyGatewayEnvFallback", next)}
          />
        </SettingsCard>
      </SettingsSection>

      {saveError ? <Text style={styles.errorText}>{saveError}</Text> : null}
    </ScrollView>
  );
}
