import { SettingsContainer } from "@/features/settings/SettingsContainer";
import { useSettings } from "@/features/settings/SettingsContext";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import { PageContainer } from "@/components/PageContainer";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

const Settings = () => {
  useDocumentTitle("Settings");
  const { loadFailed, retryLoad } = useSettings();
  return (
    <PageContainer className="space-y-6 sm:space-y-8">
      <PageHeader
        title="Settings"
        description="Changes are saved as soon as you make them."
      />
      {loadFailed && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-4 text-sm text-muted-foreground sm:px-5"
        >
          Couldn't load your settings, so they can't be changed yet.
          <Button variant="outline" size="sm" onClick={retryLoad}>
            Retry
          </Button>
        </div>
      )}
      <SettingsContainer />
    </PageContainer>
  );
};

export default Settings;
