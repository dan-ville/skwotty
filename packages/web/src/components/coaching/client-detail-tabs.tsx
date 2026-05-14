import type { ClientDetail } from "@/lib/api/types"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { ProgramTab } from "./tabs/program-tab"
import { ProgressTab } from "./tabs/progress-tab"
import { HistoryTab } from "./tabs/history-tab"
import { NotesTab } from "./tabs/notes-tab"
import { SettingsTab } from "./tabs/settings-tab"

type TabKey = "program" | "progress" | "history" | "notes" | "settings"

const TABS: { key: TabKey; label: string }[] = [
  { key: "program", label: "Program" },
  { key: "progress", label: "Progress" },
  { key: "history", label: "History" },
  { key: "notes", label: "Notes" },
  { key: "settings", label: "Settings" },
]

export function ClientDetailTabs({
  detail,
  tab,
  onTabChange,
  selectedWorkoutId,
  onSelectWorkout,
}: {
  detail: ClientDetail
  tab: TabKey
  onTabChange: (next: TabKey) => void
  selectedWorkoutId: string | null
  onSelectWorkout: (id: string | null) => void
}) {
  return (
    <Tabs value={tab} onValueChange={(v) => onTabChange(v as TabKey)} className="mt-6">
      <TabsList className="flex flex-wrap gap-1 border-b border-zinc-800">
        {TABS.map((t) => (
          <TabsTrigger key={t.key} value={t.key}>{t.label}</TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="program" className="mt-4">
        <ProgramTab
          detail={detail}
          selectedWorkoutId={selectedWorkoutId}
          onSelectWorkout={onSelectWorkout}
        />
      </TabsContent>
      <TabsContent value="progress" className="mt-4">
        <ProgressTab />
      </TabsContent>
      <TabsContent value="history" className="mt-4">
        <HistoryTab detail={detail} />
      </TabsContent>
      <TabsContent value="notes" className="mt-4">
        <NotesTab detail={detail} />
      </TabsContent>
      <TabsContent value="settings" className="mt-4">
        <SettingsTab detail={detail} />
      </TabsContent>
    </Tabs>
  )
}

export type { TabKey }
